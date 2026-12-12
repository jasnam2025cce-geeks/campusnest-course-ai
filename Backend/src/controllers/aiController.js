import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import Assignment from '../models/Assignment.js';
import Attachment from '../models/Attachment.js';
import DocumentChunk from '../models/DocumentChunk.js';
import AiRequest from '../models/AiRequest.js';
import AppError from '../utils/AppError.js';
import { sanitizeText } from '../utils/sanitizeOutput.js';
import { emitToWorkspace } from '../sockets/socketGateway.js';

const require = createRequire(import.meta.url);
const { PDFParse } = require('pdf-parse');

function chunkText(rawText, maxChunkSize = 750, overlap = 100) {
  const normalized = rawText
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!normalized) return []; 

  const chunks = [];
  let start = 0;

  while (start < normalized.length) {
    let end = Math.min(normalized.length, start + maxChunkSize);

    if (end < normalized.length) {
      const windowStart = Math.max(start + Math.floor(maxChunkSize * 0.55), start + 1);
      const slice = normalized.slice(windowStart, end);
      const breakMatch = slice.match(/.*(?:[.!?](?=\s|\n)|\n)/s);
      if (breakMatch) {
        end = windowStart + breakMatch[0].length;
      } else {
        const lastSpace = normalized.lastIndexOf(' ', end);
        if (lastSpace > start + 80) {
          end = lastSpace;
        }
      }
    }

    const piece = normalized.slice(start, end).replace(/\s+/g, ' ').trim();
    if (piece) {
      chunks.push(piece);
    }

    if (end >= normalized.length) break;

    let nextStart = Math.max(start + 1, end - overlap);
    if (nextStart < normalized.length && nextStart > 0 && !/\s/.test(normalized[nextStart - 1])) {
      const nextSpace = normalized.indexOf(' ', nextStart);
      if (nextSpace !== -1 && nextSpace < end) {
        nextStart = nextSpace + 1;
      }
    }
    start = nextStart > start ? nextStart : end;
  }

  return chunks;
}

function formatCleanExcerpt(text, maxLen = 240) {
  let clean = text.replace(/\s+/g, ' ').trim();
  const firstBoundary = clean.search(/[.!?]\s+/);
  if (firstBoundary > 0 && firstBoundary < 60 && /^[a-z]/.test(clean)) {
    clean = clean.slice(firstBoundary + 2).trim();
  }
  if (clean.length <= maxLen) return clean;

  const cut = clean.slice(0, maxLen);
  const sentenceMatches = [...cut.matchAll(/[.!?](?=\s|$)/g)];
  if (sentenceMatches.length > 0) {
    const lastSentenceEnd = sentenceMatches[sentenceMatches.length - 1].index + 1;
    if (lastSentenceEnd >= Math.floor(maxLen * 0.45)) {
      return cut.slice(0, lastSentenceEnd).trim();
    }
  }

  const lastSpace = cut.lastIndexOf(' ');
  const trimmed = (lastSpace > 40 ? cut.slice(0, lastSpace) : cut)
    .replace(/[,;:\-]+$/, '')
    .trim();
  return `${trimmed}...`;
}

async function extractAttachmentText(attachment) {
  if (attachment.mimeType === 'text/plain') {
    const localMatch = attachment.publicId?.match(/^local\/([^/]+)\/(.+)$/);
    if (localMatch) {
      const fullPath = path.resolve(
        process.cwd(),
        'uploads',
        localMatch[1],
        localMatch[2]
      );
      return fs.readFile(fullPath, 'utf8');
    }

    const res = await fetch(attachment.fileUrl);
    if (!res.ok) {
      throw new AppError('Could not fetch attachment content for indexing', 502, 'FETCH_FAILED');
    }
    return res.text();
  }

  if (attachment.mimeType === 'application/pdf') {
    const localMatch = attachment.publicId?.match(/^local\/([^/]+)\/(.+)$/);
    let buffer;
    if (localMatch) {
      const fullPath = path.resolve(
        process.cwd(),
        'uploads',
        localMatch[1],
        localMatch[2]
      );
      buffer = await fs.readFile(fullPath);
    } else {
      const res = await fetch(attachment.fileUrl);
      if (!res.ok) {
        throw new AppError('Could not fetch PDF for indexing', 502, 'FETCH_FAILED');
      }
      buffer = Buffer.from(await res.arrayBuffer());
    }

    const parser = new PDFParse({ data: buffer });
    try {
      const parsed = await parser.getText();
      return parsed?.text || '';
    } finally {
      if (typeof parser.destroy === 'function') {
        await parser.destroy();
      }
    }
  }

  throw new AppError(
    'Only TXT and PDF attachments can be indexed for RAG Q&A',
    400,
    'UNINDEXABLE_MIME'
  );
}

function buildSmartFallbackSummary(assignment) {
  const lines = assignment.description
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const objectiveLine =
    lines.find((l) => /^objective:/i.test(l)) || lines[0] || assignment.title;

  const cleanedObjective = objectiveLine.replace(/^objective:\s*/i, '').trim();
  const objectiveWithPunctuation = /[.!?]$/.test(cleanedObjective)
    ? cleanedObjective
    : `${cleanedObjective}.`;

  const bulletItems = lines
    .filter((l) => /^(\d+\.|-|\*|\u2022)\s+/.test(l))
    .map((l) => l.replace(/^(\d+\.|-|\*|\u2022)\s+/, '').trim());

  const summary = `${assignment.title} focuses on ${objectiveWithPunctuation} Ensure all listed deliverables, grading criteria, and reference chapters are addressed before submission.`;

  const keyPoints =
    bulletItems.length > 0
      ? bulletItems.slice(0, 4)
      : lines.slice(1, 5);

  return {
    summary: sanitizeText(summary),
    keyPoints: keyPoints.map(sanitizeText),
    model: 'extractive-fallback',
    tokensUsed: 0,
  };
}

function parseGeminiSummaryResponse(rawText) {
  const cleaned = sanitizeText(rawText);
  const lines = cleaned.split(/\r?\n/).map((l) => l.trim());

  const deliverablesHeadingIdx = lines.findIndex((l) =>
    /^(?:\*{0,2})?(?:key\s+deliverables|deliverables|key\s+points)(?:\*{0,2})?\s*:?/i.test(l)
  );

  let summaryText = '';
  let keyPoints = [];

  if (deliverablesHeadingIdx !== -1) {
    const summaryLines = lines
      .slice(0, deliverablesHeadingIdx)
      .map((l) => l.replace(/^(?:\*{0,2})?summary(?:\*{0,2})?\s*:\s*/i, '').trim())
      .filter(Boolean);
    summaryText = summaryLines.join(' ').trim();

    keyPoints = lines
      .slice(deliverablesHeadingIdx + 1)
      .filter((l) => /^(\d+[.)]|[-*\u2022])\s+/.test(l))
      .map((l) =>
        l
          .replace(/^(\d+[.)]|[-*\u2022])\s+/, '')
          .replace(/\*\*(.*?)\*\*/g, '$1')
          .trim()
      )
      .filter(Boolean)
      .slice(0, 5);
  }

  if (!summaryText) {
    const bulletLines = lines.filter((l) => /^(\d+[.)]|[-*\u2022])\s+/.test(l));
    const proseLines = lines
      .filter((l) => l && !/^(\d+[.)]|[-*\u2022])\s+/.test(l))
      .map((l) => l.replace(/^(?:\*{0,2})?summary(?:\*{0,2})?\s*:\s*/i, '').trim());

    summaryText = (proseLines.join(' ') || cleaned).trim();
    if (bulletLines.length > 0) {
      keyPoints = bulletLines
        .map((l) =>
          l
            .replace(/^(\d+[.)]|[-*\u2022])\s+/, '')
            .replace(/\*\*(.*?)\*\*/g, '$1')
            .trim()
        )
        .filter(Boolean)
        .slice(0, 5);
    }
  }

  if (keyPoints.length === 0) {
    keyPoints = summaryText
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4);
  }

  return {
    summary: summaryText.replace(/\*\*(.*?)\*\*/g, '$1').trim(),
    keyPoints,
  };
}

async function callGeminiEndpoint(endpointUrl, model, prompt) {
  const response = await fetch(endpointUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
    }),
  });

  let data = null;
  try {
    data = await response.json();
  } catch (parseErr) {
    console.error('[AI] Failed to parse Gemini JSON response:', {
      model,
      status: response.status,
      error: parseErr.message,
    });
    return { ok: false, status: response.status };
  }

  if (!response.ok) {
    const safeUrl = endpointUrl.split('?')[0];
    console.error('[AI] Gemini API request failed:', {
      model,
      endpoint: safeUrl,
      status: response.status,
      code: data?.error?.status || data?.error?.code,
      message: data?.error?.message || 'Unknown Gemini API error',
    });
    return { ok: false, status: response.status };
  }

  const candidate = data?.candidates?.[0];
  const rawText = candidate?.content?.parts
    ?.map((part) => part?.text)
    .filter(Boolean)
    .join('\n')
    .trim();

  if (!rawText) {
    console.error('[AI] Gemini API returned empty candidate text:', {
      model,
      finishReason: candidate?.finishReason || 'UNKNOWN',
      promptFeedback: data?.promptFeedback || null,
    });
    return { ok: false, status: response.status };
  }

  return {
    ok: true,
    text: sanitizeText(rawText),
    model,
    tokensUsed: data?.usageMetadata?.totalTokenCount || 0,
  };
}

async function generateWithGemini(prompt, fallbackHandler) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = (process.env.GEMINI_CHAT_MODEL || 'gemini-3.5-flash-lite').trim();

  if (!apiKey) {
    console.warn('[AI] GEMINI_API_KEY is not configured; using extractive fallback.');
    return fallbackHandler();
  }

  const primaryEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  try {
    let primaryResult = await callGeminiEndpoint(primaryEndpoint, model, prompt);
    if (primaryResult.ok) {
      return primaryResult;
    }

    if (primaryResult.status === 429 || primaryResult.status === 503) {
      await new Promise((resolve) => setTimeout(resolve, 900));
      primaryResult = await callGeminiEndpoint(primaryEndpoint, model, prompt);
      if (primaryResult.ok) {
        return primaryResult;
      }
    }

    if (apiKey.startsWith('AQ.') && (primaryResult.status === 401 || primaryResult.status === 403)) {
      const vertexEndpoint = `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent?key=${apiKey}`;
      const vertexResult = await callGeminiEndpoint(vertexEndpoint, model, prompt);
      if (vertexResult.ok) {
        return vertexResult;
      }
    }

    console.warn(`[AI] Falling back to extractive mode after Gemini failure (model=${model}).`);
    return fallbackHandler();
  } catch (err) {
    console.error('[AI] Gemini fetch threw an error:', {
      model,
      message: err.message,
    });
    return fallbackHandler();
  }
}

export async function summarizeAssignment(req, res, next) {
  try {
    const { assignmentId, forceRefresh = false } = req.body;

    const assignment = await Assignment.findOne({
      _id: assignmentId,
      workspaceId: req.user.workspaceId,
    });

    if (!assignment) {
      return next(new AppError('Assignment not found in your workspace', 404, 'NOT_FOUND'));
    }

    if (!forceRefresh && assignment.aiSummary?.summary) {
      return res.status(200).json({
        success: true,
        cached: true,
        data: assignment.aiSummary,
      });
    }

    const prompt = [
      'Summarize this course assignment clearly for students.',
      'Respond using this exact structure:',
      'Summary: <3-5 concise sentences explaining the goal and scope>',
      'Key Deliverables:',
      '- <deliverable or requirement 1>',
      '- <deliverable or requirement 2>',
      '- <deliverable or requirement 3>',
      '',
      `Title: ${assignment.title}`,
      `Description: ${assignment.description}`,
    ].join('\n');

    const aiResult = await generateWithGemini(prompt, () =>
      buildSmartFallbackSummary(assignment)
    );

    const parsed =
      aiResult.model === 'extractive-fallback'
        ? {
            summary: sanitizeText(aiResult.summary),
            keyPoints: Array.isArray(aiResult.keyPoints) ? aiResult.keyPoints : [],
          }
        : parseGeminiSummaryResponse(aiResult.text);

    const cleanSummary = sanitizeText(parsed.summary || aiResult.text || assignment.title);
    const keyPoints = parsed.keyPoints;

    assignment.aiSummary = {
      summary: cleanSummary,
      keyPoints,
      generatedAt: new Date(),
    };
    await assignment.save();

    await AiRequest.create({
      type: 'summary',
      userId: req.user._id,
      workspaceId: req.user.workspaceId,
      assignmentId: assignment._id,
      promptText: prompt.slice(0, 4000),
      responseText: cleanSummary,
      model: aiResult.model,
      tokensUsed: aiResult.tokensUsed,
    });

    emitToWorkspace(req.user.workspaceId, 'assignment:summarized', {
      assignmentId: assignment._id,
      aiSummary: assignment.aiSummary,
      actorId: req.user._id,
    });

    res.status(200).json({
      success: true,
      cached: false,
      data: assignment.aiSummary,
    });
  } catch (err) {
    next(err);
  }
}

export async function indexAttachmentForRag(req, res, next) {
  try {
    const attachment = await Attachment.findOne({
      _id: req.params.id,
      workspaceId: req.user.workspaceId,
    });

    if (!attachment) {
      return next(new AppError('Attachment not found in your workspace', 404, 'NOT_FOUND'));
    }

    const extracted = await extractAttachmentText(attachment);
    const chunks = chunkText(extracted);

    if (chunks.length === 0) {
      return next(
        new AppError('No extractable text found in this attachment', 400, 'EMPTY_DOCUMENT')
      );
    }

    await DocumentChunk.deleteMany({
      attachmentId: attachment._id,
      workspaceId: req.user.workspaceId,
    });

    const docsToInsert = chunks.map((text, idx) => ({
      attachmentId: attachment._id,
      workspaceId: req.user.workspaceId,
      chunkIndex: idx,
      text: sanitizeText(text),
      tokenCount: Math.ceil(text.length / 4),
      vectorId: `${req.user.workspaceId}_${attachment._id}_${idx}`,
    }));

    await DocumentChunk.insertMany(docsToInsert);

    attachment.indexedAt = new Date();
    await attachment.save();

    emitToWorkspace(req.user.workspaceId, 'attachment:indexed', {
      attachmentId: attachment._id,
      assignmentId: attachment.assignmentId,
      indexedAt: attachment.indexedAt,
      chunksIndexed: docsToInsert.length,
      actorId: req.user._id,
    });

    res.status(200).json({
      success: true,
      data: {
        attachmentId: attachment._id,
        chunksIndexed: docsToInsert.length,
        indexedAt: attachment.indexedAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function askWorkspaceRag(req, res, next) {
  try {
    const { question, assignmentId } = req.body;
    const cleanQuestion = sanitizeText(question);

    const chunkFilter = { workspaceId: req.user.workspaceId };
    if (assignmentId) {
      const matchingAttachments = await Attachment.find({
        assignmentId,
        workspaceId: req.user.workspaceId,
      }).select('_id');
      chunkFilter.attachmentId = { $in: matchingAttachments.map((a) => a._id) };
    }

    const chunks = await DocumentChunk.find(chunkFilter)
      .sort({ attachmentId: 1, chunkIndex: 1 })
      .limit(200);

    if (chunks.length === 0) {
      return res.status(200).json({
        success: true,
        data: {
          answer:
            'No indexed course documents were found in your workspace yet. Upload a TXT or PDF attachment and index it first.',
          sources: [],
        },
      });
    }

    const keywords = cleanQuestion
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 2);

    const scored = chunks
      .map((chunk) => {
        const lower = chunk.text.toLowerCase();
        const score = keywords.reduce(
          (acc, word) => acc + (lower.includes(word) ? 1 : 0),
          0
        );
        return { chunk, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);

    const topChunks = scored.filter((item) => item.score > 0).length
      ? scored.filter((item) => item.score > 0)
      : scored.slice(0, 2);

    const attachmentIds = [...new Set(topChunks.map((item) => item.chunk.attachmentId))];
    const attachmentDocs = await Attachment.find({
      _id: { $in: attachmentIds },
      workspaceId: req.user.workspaceId,
    }).select('_id originalName');
    const attachmentNameMap = new Map(
      attachmentDocs.map((att) => [String(att._id), att.originalName])
    );

    const contextBlock = topChunks
      .map((item, index) => {
        const docName = attachmentNameMap.get(String(item.chunk.attachmentId)) || 'Document';
        return `[Source ${index + 1} | ${docName} | Chunk ${item.chunk.chunkIndex}]: ${item.chunk.text}`;
      })
      .join('\n\n');

    const prompt = [
      "Answer the student's question clearly, concisely, and in reader-friendly paragraphs using ONLY the workspace document context below.",
      'Use bullet points when listing steps or items. If the answer is not in the context, state that clearly.',
      '',
      `Context:\n${contextBlock}`,
      '',
      `Question: ${cleanQuestion}`,
    ].join('\n');

    const aiResult = await generateWithGemini(prompt, () => ({
      text: [
        'Relevant excerpts from your workspace documents (extractive fallback):',
        '',
        ...topChunks.map(
          (item) => `\u2022 ${formatCleanExcerpt(item.chunk.text, 240)}`
        ),
      ].join('\n'),
      model: 'extractive-fallback',
      tokensUsed: 0,
    }));
    const cleanAnswer = sanitizeText(aiResult.text);

    await AiRequest.create({
      type: 'rag_query',
      userId: req.user._id,
      workspaceId: req.user.workspaceId,
      assignmentId: assignmentId || null,
      promptText: cleanQuestion,
      responseText: cleanAnswer,
      model: aiResult.model,
      tokensUsed: aiResult.tokensUsed,
    });

    res.status(200).json({
      success: true,
      data: {
        answer: cleanAnswer,
        model: aiResult.model,
        sources: topChunks.map((item) => ({
          attachmentId: item.chunk.attachmentId,
          fileName: attachmentNameMap.get(String(item.chunk.attachmentId)) || 'Attachment',
          chunkIndex: item.chunk.chunkIndex,
          preview: formatCleanExcerpt(item.chunk.text, 180),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}