import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Sparkles, Upload, Database, MessageSquare, Trash2, Eye, X } from 'lucide-react';
import axiosClient from '../api/axiosClient';
import { useWorkspaceSocket } from '../context/SocketContext';
import AppShell from '../components/layout/AppShell';

function renderInlineFormatting(text) {
  const segments = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  return segments.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

function renderFormattedAnswer(answer) {
  if (!answer || typeof answer !== 'string') return null;

  const lines = answer.replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let paragraphLines = [];
  let listItems = [];

  const flushParagraph = () => {
    if (paragraphLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paragraphLines.join(' ') });
      paragraphLines = [];
    }
  };

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push({ type: 'list', items: listItems });
      listItems = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    const bulletMatch = line.match(/^(?:[-*\u2022]|\d+[.)])\s+(.+)$/);
    if (bulletMatch) {
      flushParagraph();
      listItems.push(bulletMatch[1]);
    } else {
      flushList();
      paragraphLines.push(line);
    }
  }

  flushParagraph();
  flushList();

  return blocks.map((block, idx) => {
    if (block.type === 'list') {
      return (
        <ul key={idx} className="list-disc pl-5 space-y-1.5 text-slate-200">
          {block.items.map((item, itemIdx) => (
            <li key={itemIdx}>{renderInlineFormatting(item)}</li>
          ))}
        </ul>
      );
    }

    return (
      <p key={idx} className="text-slate-200 leading-relaxed">
        {renderInlineFormatting(block.text)}
      </p>
    );
  });
}

export default function AssignmentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { socket } = useWorkspaceSocket();
  const fileInputRef = useRef(null);

  const [assignment, setAssignment] = useState(null);
  const [attachments, setAttachments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [summaryLoading, setSummaryLoading] = useState(false);
  const [fileToUpload, setFileToUpload] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadNotice, setUploadNotice] = useState('');
  const [indexingId, setIndexingId] = useState('');
  const [deletingAttachmentId, setDeletingAttachmentId] = useState('');

  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerLoading, setViewerLoading] = useState(false);
  const [viewerError, setViewerError] = useState('');
  const [viewerDoc, setViewerDoc] = useState(null);

  const [question, setQuestion] = useState('');
  const [ragAnswer, setRagAnswer] = useState(null);
  const [askingRag, setAskingRag] = useState(false);

  const revokeViewerUrl = useCallback((doc) => {
    if (doc?.objectUrl) {
      URL.revokeObjectURL(doc.objectUrl);
    }
  }, []);

  const closeViewer = useCallback(() => {
    setViewerOpen(false);
    setViewerError('');
    setViewerLoading(false);
    setViewerDoc((prev) => {
      revokeViewerUrl(prev);
      return null;
    });
  }, [revokeViewerUrl]);

  useEffect(() => {
    return () => {
      setViewerDoc((prev) => {
        revokeViewerUrl(prev);
        return null;
      });
    };
  }, [revokeViewerUrl]);

  useEffect(() => {
    if (!viewerOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        closeViewer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewerOpen, closeViewer]);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [assignRes, attachRes] = await Promise.all([
        axiosClient.get(`/assignments/${id}`),
        axiosClient.get(`/assignments/${id}/attachments`),
      ]);
      setAssignment(assignRes.data?.data || null);
      setAttachments(attachRes.data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load assignment');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    if (!socket || !id) return undefined;

    const handleAssignmentUpdated = ({ assignment: updated }) => {
      if (!updated || updated._id !== id) return;
      setAssignment((prev) => (prev ? { ...prev, ...updated } : updated));
    };

    const handleAssignmentSummarized = ({ assignmentId, aiSummary }) => {
      if (assignmentId !== id) return;
      setAssignment((prev) => (prev ? { ...prev, aiSummary } : prev));
    };

    const handleAssignmentDeleted = ({ assignmentId }) => {
      if (assignmentId !== id) return;
      navigate('/assignments', { replace: true });
    };

    const handleAttachmentCreated = ({ attachment, assignmentId }) => {
      if (!attachment?._id || assignmentId !== id) return;
      setAttachments((prev) =>
        prev.some((att) => att._id === attachment._id) ? prev : [attachment, ...prev]
      );
    };

    const handleAttachmentIndexed = ({ attachmentId, assignmentId, indexedAt }) => {
      if (assignmentId !== id) return;
      setAttachments((prev) =>
        prev.map((att) => (att._id === attachmentId ? { ...att, indexedAt } : att))
      );
    };

    const handleAttachmentDeleted = ({ attachmentId, assignmentId }) => {
      if (assignmentId !== id) return;
      setAttachments((prev) => prev.filter((att) => att._id !== attachmentId));
      setViewerDoc((prev) => {
        if (prev?._id === attachmentId) {
          revokeViewerUrl(prev);
          setViewerOpen(false);
          return null;
        }
        return prev;
      });
    };

    socket.on('assignment:updated', handleAssignmentUpdated);
    socket.on('assignment:summarized', handleAssignmentSummarized);
    socket.on('assignment:deleted', handleAssignmentDeleted);
    socket.on('attachment:created', handleAttachmentCreated);
    socket.on('attachment:indexed', handleAttachmentIndexed);
    socket.on('attachment:deleted', handleAttachmentDeleted);

    return () => {
      socket.off('assignment:updated', handleAssignmentUpdated);
      socket.off('assignment:summarized', handleAssignmentSummarized);
      socket.off('assignment:deleted', handleAssignmentDeleted);
      socket.off('attachment:created', handleAttachmentCreated);
      socket.off('attachment:indexed', handleAttachmentIndexed);
      socket.off('attachment:deleted', handleAttachmentDeleted);
    };
  }, [socket, id, navigate, revokeViewerUrl]);

  const handleOpenAttachment = async (att) => {
    setViewerDoc((prev) => {
      revokeViewerUrl(prev);
      return {
        _id: att._id,
        originalName: att.originalName,
        mimeType: att.mimeType,
        sizeBytes: att.sizeBytes,
        textContent: '',
        objectUrl: '',
      };
    });
    setViewerError('');
    setViewerLoading(true);
    setViewerOpen(true);

    try {
      const res = await axiosClient.get(`/assignments/${id}/attachments/${att._id}/content`, {
        responseType: 'blob',
      });
      const blob = res.data;
      const mimeType = blob.type || att.mimeType;

      if (mimeType === 'text/plain') {
        const textContent = await blob.text();
        setViewerDoc({
          _id: att._id,
          originalName: att.originalName,
          mimeType,
          sizeBytes: att.sizeBytes,
          textContent,
          objectUrl: '',
        });
      } else {
        const objectUrl = URL.createObjectURL(blob);
        setViewerDoc({
          _id: att._id,
          originalName: att.originalName,
          mimeType,
          sizeBytes: att.sizeBytes,
          textContent: '',
          objectUrl,
        });
      }
    } catch (err) {
      setViewerError(err.response?.data?.message || 'Unable to load file preview in viewer.');
    } finally {
      setViewerLoading(false);
    }
  };

  const handleStatusChange = async (newStatus) => {
    try {
      const res = await axiosClient.patch(`/assignments/${id}`, { status: newStatus });
      setAssignment((prev) => ({ ...prev, ...res.data?.data }));
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update status');
    }
  };

  const handleDelete = async () => {
    try {
      await axiosClient.delete(`/assignments/${id}`);
      navigate('/assignments', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Could not delete assignment');
    }
  };

  const handleSummarize = async (forceRefresh = false) => {
    setSummaryLoading(true);
    setError('');
    try {
      const res = await axiosClient.post('/ai/summarize', {
        assignmentId: id,
        forceRefresh,
      });
      setAssignment((prev) => ({ ...prev, aiSummary: res.data?.data }));
    } catch (err) {
      setError(err.response?.data?.message || 'Could not generate AI summary');
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleFileUpload = async (e) => {
    e.preventDefault();
    if (!fileToUpload || uploading) return;

    setUploading(true);
    setError('');
    setUploadNotice('');
    try {
      const formData = new FormData();
      formData.append('file', fileToUpload);
      const res = await axiosClient.post(`/assignments/${id}/attachments`, formData);
      const created = res.data?.data;
      if (created?._id) {
        setAttachments((prev) =>
          prev.some((att) => att._id === created._id) ? prev : [created, ...prev]
        );
      }
      if (res.data?.duplicate) {
        setUploadNotice(
          res.data?.message || `${created?.originalName || 'File'} is already attached.`
        );
      }
      setFileToUpload(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (err) {
      setError(err.response?.data?.message || 'File upload failed (max 5 MB: PNG, JPEG, PDF, TXT)');
    } finally {
      setUploading(false);
    }
  };

  const handleIndexAttachment = async (attachmentId) => {
    setIndexingId(attachmentId);
    setError('');
    try {
      const res = await axiosClient.post(`/ai/attachments/${attachmentId}/index`);
      setAttachments((prev) =>
        prev.map((att) =>
          att._id === attachmentId ? { ...att, indexedAt: res.data?.data?.indexedAt } : att
        )
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Could not index attachment');
    } finally {
      setIndexingId('');
    }
  };

  const handleDeleteAttachment = async (attachmentId) => {
    setDeletingAttachmentId(attachmentId);
    setError('');
    try {
      await axiosClient.delete(`/assignments/${id}/attachments/${attachmentId}`);
      setAttachments((prev) => prev.filter((att) => att._id !== attachmentId));
    } catch (err) {
      setError(err.response?.data?.message || 'Could not remove attachment');
    } finally {
      setDeletingAttachmentId('');
    }
  };

  const handleAskRag = async (e) => {
    e.preventDefault();
    if (!question.trim()) return;
    setAskingRag(true);
    setError('');
    try {
      const res = await axiosClient.post('/ai/ask', {
        question: question.trim(),
        assignmentId: id,
      });
      setRagAnswer(res.data?.data || null);
    } catch (err) {
      setError(err.response?.data?.message || 'RAG question failed');
    } finally {
      setAskingRag(false);
    }
  };

  if (loading) {
    return (
      <AppShell>
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-sm text-slate-400">
          Loading assignment details...
        </div>
      </AppShell>
    );
  }

  if (!assignment) {
    return (
      <AppShell>
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-6 text-sm text-rose-200">
          {error || 'Assignment not found.'}
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      {error && (
        <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-950/50 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 mb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="text-xs font-mono uppercase text-amber-300">
              Priority: {assignment.priority}
            </span>
            <h1 className="mt-1 text-2xl font-bold text-white">{assignment.title}</h1>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={assignment.status}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-white"
            >
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="done">Done</option>
            </select>
            <button
              type="button"
              onClick={handleDelete}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-950/40 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-900/50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        </div>

        <p className="mt-4 text-sm text-slate-300 whitespace-pre-line">{assignment.description}</p>
      </div>

      {/* AI Summary Card */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-300" />
            AI Assignment Summary
          </h2>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={summaryLoading}
              onClick={() => handleSummarize(false)}
              className="rounded-lg bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
            >
              {summaryLoading ? 'Summarizing...' : 'Summarize'}
            </button>
            {assignment.aiSummary?.summary && (
              <button
                type="button"
                disabled={summaryLoading}
                onClick={() => handleSummarize(true)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
              >
                Regenerate
              </button>
            )}
          </div>
        </div>

        {assignment.aiSummary?.summary ? (
          <div className="text-sm text-slate-300 space-y-2">
            <p>{assignment.aiSummary.summary}</p>
            {Array.isArray(assignment.aiSummary.keyPoints) &&
              assignment.aiSummary.keyPoints.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-slate-400 space-y-1">
                  {assignment.aiSummary.keyPoints.map((pt, idx) => (
                    <li key={idx}>{pt}</li>
                  ))}
                </ul>
              )}
          </div>
        ) : (
          <p className="text-xs text-slate-400">
            Click Summarize to generate a concise student overview and deliverables breakdown.
          </p>
        )}
      </div>

      {/* Attachments & RAG Indexing */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 mb-6">
        <h2 className="text-base font-semibold text-white flex items-center gap-2 mb-3">
          <Upload className="h-4 w-4 text-amber-300" />
          Attachments & Document Indexing
        </h2>

        <form onSubmit={handleFileUpload} className="flex flex-wrap items-center gap-3 mb-4">
          <input
            ref={fileInputRef}
            type="file"
            disabled={uploading}
            accept=".png,.jpg,.jpeg,.pdf,.txt,image/png,image/jpeg,application/pdf,text/plain"
            onChange={(e) => {
              setUploadNotice('');
              setFileToUpload(e.target.files?.[0] || null);
            }}
            className="text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-amber-300 hover:file:bg-slate-700"
          />
          <button
            type="submit"
            disabled={!fileToUpload || uploading}
            className="rounded-lg bg-slate-800 border border-slate-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-40"
          >
            {uploading ? 'Uploading...' : 'Upload File (\u2264 5 MB)'}
          </button>
        </form>

        {uploadNotice && (
          <p className="mb-3 text-xs text-amber-300">{uploadNotice}</p>
        )}

        {attachments.length === 0 ? (
          <p className="text-xs text-slate-400">No files attached yet.</p>
        ) : (
          <div className="space-y-2">
            {attachments.map((att) => (
              <div
                key={att._id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenAttachment(att)}
                    className="font-medium text-amber-300 hover:text-amber-200 hover:underline text-left break-all cursor-pointer"
                    title="View file in app"
                  >
                    {att.originalName}
                  </button>
                  <span className="text-slate-400 shrink-0">
                    ({Math.ceil(att.sizeBytes / 1024)} KB &bull; {att.mimeType})
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleOpenAttachment(att)}
                    className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-200 hover:bg-slate-800 transition"
                  >
                    <Eye className="h-3 w-3 text-amber-300" />
                    View
                  </button>

                  {att.indexedAt ? (
                    <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                      Indexed for RAG
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={indexingId === att._id || deletingAttachmentId === att._id}
                      onClick={() => handleIndexAttachment(att._id)}
                      className="inline-flex items-center gap-1 rounded bg-indigo-950 border border-indigo-500/30 px-2.5 py-1 text-indigo-200 hover:bg-indigo-900 disabled:opacity-50"
                    >
                      <Database className="h-3 w-3" />
                      {indexingId === att._id ? 'Indexing...' : 'Index for RAG'}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={deletingAttachmentId === att._id || indexingId === att._id}
                    onClick={() => handleDeleteAttachment(att._id)}
                    aria-label={`Remove ${att.originalName}`}
                    className="inline-flex items-center gap-1 rounded border border-rose-500/30 bg-rose-950/40 px-2.5 py-1 text-rose-300 hover:bg-rose-900/50 disabled:opacity-50 transition"
                  >
                    <Trash2 className="h-3 w-3" />
                    {deletingAttachmentId === att._id ? 'Removing...' : 'Remove'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Workspace RAG Q&A */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
        <h2 className="text-base font-semibold text-white flex items-center gap-2 mb-3">
          <MessageSquare className="h-4 w-4 text-amber-300" />
          Ask Course Documents (RAG Q&A)
        </h2>

        <form onSubmit={handleAskRag} className="flex gap-2 mb-4">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question grounded in your indexed workspace files..."
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={askingRag || !question.trim()}
            className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
          >
            {askingRag ? 'Asking...' : 'Ask AI'}
          </button>
        </form>

        {askingRag && (
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs text-slate-400 animate-pulse">
            Searching indexed course documents and synthesizing answer...
          </div>
        )}

        {!askingRag && ragAnswer && (
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-5 text-sm text-slate-200 space-y-4">
            <div className="space-y-3 leading-relaxed">
              {renderFormattedAnswer(ragAnswer.answer)}
            </div>
            {Array.isArray(ragAnswer.sources) && ragAnswer.sources.length > 0 && (
              <div className="pt-3 border-t border-slate-800/90 space-y-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Sources Referenced ({ragAnswer.sources.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ragAnswer.sources.map((src, i) => (
                    <div
                      key={`${src.attachmentId || 'src'}-${src.chunkIndex}-${i}`}
                      className="rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-1.5 font-medium text-white">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0" />
                        <span className="truncate">{src.fileName || 'Document'}</span>
                        <span className="text-slate-400 shrink-0">
                          &bull; Chunk #{src.chunkIndex}
                        </span>
                      </div>
                      {src.preview && (
                        <p className="mt-1 text-[11px] text-slate-400 line-clamp-2">
                          {src.preview}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* In-App Document Reader Modal */}
      {viewerOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={closeViewer}
        >
          <div
            className="w-full max-w-4xl max-h-[88vh] rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5 bg-slate-950/70">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-white truncate">
                  {viewerDoc?.originalName || 'Document Viewer'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  {viewerDoc?.mimeType || ''}
                  {viewerDoc?.sizeBytes ? ` • ${Math.ceil(viewerDoc.sizeBytes / 1024)} KB` : ''}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {viewerDoc?.objectUrl && (
                  <a
                    href={viewerDoc.objectUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition"
                  >
                    Open in Tab
                  </a>
                )}
                <button
                  type="button"
                  onClick={closeViewer}
                  aria-label="Close document viewer"
                  className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700 hover:text-white transition"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-5 bg-slate-950/50">
              {viewerLoading && (
                <div className="py-16 text-center text-xs text-slate-400">
                  Loading document preview...
                </div>
              )}

              {!viewerLoading && viewerError && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-950/50 p-4 text-xs text-rose-200">
                  {viewerError}
                </div>
              )}

              {!viewerLoading && !viewerError && viewerDoc?.mimeType === 'text/plain' && (
                <pre className="whitespace-pre-wrap break-words rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs sm:text-sm leading-relaxed text-slate-200 font-mono">
                  {viewerDoc.textContent || '(Empty text file)'}
                </pre>
              )}

              {!viewerLoading &&
                !viewerError &&
                viewerDoc?.mimeType === 'application/pdf' &&
                viewerDoc?.objectUrl && (
                  <iframe
                    src={viewerDoc.objectUrl}
                    title={viewerDoc.originalName}
                    className="w-full h-[68vh] rounded-xl border border-slate-800 bg-white"
                  />
                )}

              {!viewerLoading &&
                !viewerError &&
                (viewerDoc?.mimeType === 'image/png' ||
                  viewerDoc?.mimeType === 'image/jpeg') &&
                viewerDoc?.objectUrl && (
                  <div className="flex items-center justify-center">
                    <img
                      src={viewerDoc.objectUrl}
                      alt={viewerDoc.originalName}
                      className="max-h-[68vh] max-w-full rounded-xl border border-slate-800 object-contain bg-slate-950"
                    />
                  </div>
                )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}