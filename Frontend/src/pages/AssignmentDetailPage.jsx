import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Sparkles, Upload, Database, MessageSquare, Trash2 } from 'lucide-react';
import axiosClient from '../api/axiosClient';
import AppShell from '../components/layout/AppShell';

export default function AssignmentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [assignment, setAssignment] = useState(null);
  const [attachments, setAttachments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [summaryLoading, setSummaryLoading] = useState(false);
  const [fileToUpload, setFileToUpload] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [indexingId, setIndexingId] = useState('');

  const [question, setQuestion] = useState('');
  const [ragAnswer, setRagAnswer] = useState(null);
  const [askingRag, setAskingRag] = useState(false);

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
    if (!fileToUpload) return;

    setUploading(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('file', fileToUpload);
      const res = await axiosClient.post(`/assignments/${id}/attachments`, formData);
      setAttachments((prev) => [res.data?.data, ...prev]);
      setFileToUpload(null);
      e.target.reset();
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
            type="file"
            accept=".png,.jpg,.jpeg,.pdf,.txt,image/png,image/jpeg,application/pdf,text/plain"
            onChange={(e) => setFileToUpload(e.target.files?.[0] || null)}
            className="text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-amber-300 hover:file:bg-slate-700"
          />
          <button
            type="submit"
            disabled={!fileToUpload || uploading}
            className="rounded-lg bg-slate-800 border border-slate-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-40"
          >
            {uploading ? 'Uploading...' : 'Upload File (≤ 5 MB)'}
          </button>
        </form>

        {attachments.length === 0 ? (
          <p className="text-xs text-slate-400">No files attached yet.</p>
        ) : (
          <div className="space-y-2">
            {attachments.map((att) => (
              <div
                key={att._id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-medium text-white">{att.originalName}</span>
                  <span className="ml-2 text-slate-400">
                    ({Math.ceil(att.sizeBytes / 1024)} KB • {att.mimeType})
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {att.indexedAt ? (
                    <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                      Indexed for RAG
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={indexingId === att._id}
                      onClick={() => handleIndexAttachment(att._id)}
                      className="inline-flex items-center gap-1 rounded bg-indigo-950 border border-indigo-500/30 px-2.5 py-1 text-indigo-200 hover:bg-indigo-900"
                    >
                      <Database className="h-3 w-3" />
                      {indexingId === att._id ? 'Indexing...' : 'Index for RAG'}
                    </button>
                  )}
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

        {ragAnswer && (
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 text-sm text-slate-200 space-y-2">
            <p className="whitespace-pre-line">{ragAnswer.answer}</p>
            {Array.isArray(ragAnswer.sources) && ragAnswer.sources.length > 0 && (
              <div className="pt-2 border-t border-slate-800 text-xs text-slate-400">
                <span className="font-semibold text-slate-300">Sources: </span>
                {ragAnswer.sources.map((src, i) => (
                  <span key={i} className="mr-2">
                    [Chunk #{src.chunkIndex}]
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}