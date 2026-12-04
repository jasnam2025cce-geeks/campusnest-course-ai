import fs from 'node:fs/promises';
import path from 'node:path';
import Assignment from '../models/Assignment.js';
import Attachment from '../models/Attachment.js';
import DocumentChunk from '../models/DocumentChunk.js';
import AiRequest from '../models/AiRequest.js';
import AppError from '../utils/AppError.js';
import { sanitizeText } from '../utils/sanitizeOutput.js';

function chunkText(rawText, chunkSize = 700, overlap = 100) {
  const cleaned = rawText.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];

  const chunks = [];
  let start = 0;
  while (start < cleaned.length) {
    const end = Math.min(cleaned.length, start + chunkSize);
    chunks.push(cleaned.slice(start, end).trim());
    if (end >= cleaned.length) break;
    start = Math.max(0, end - overlap);
  }
  return chunks;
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

    const rawAscii = buffer.toString('latin1');
    const textRuns = rawAscii.match(/[A-Za-z0-9.,;:!?()[\]\-_/'"@\s]{20,}/g) || [];
    return textRuns.join(' ');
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

  const bulletItems = lines
    .filter((l) => /^(\d+\.|-|\*)\s+/.test(l))
    .map((l) => l.replace(/^(\d+\.|-|\*)\s+/, '').trim());

  const summary = `${assignment.title} focuses on ${objectiveLine.replace(/^objective:\s*/i, '')} Ensure all listed deliverables, grading criteria, and reference chapters are addressed before submission.`;

  const keyPoints =
    bullet