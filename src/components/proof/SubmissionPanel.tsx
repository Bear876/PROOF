import React, { useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  Link2,
  Loader2,
  MessageSquareText,
  Search,
  Upload,
} from 'lucide-react';
import type { InvestigationReport, SubmissionMode } from '../../types/proof';

const SUPPORTED_IMAGE_EXT = /\.(png|jpe?g|webp|gif)$/i;
const SUPPORTED_DOC_EXT = /\.(pdf|txt|md|csv)$/i;
const MAX_FILE_BYTES = 6 * 1024 * 1024;

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not preview the selected image.'));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read the selected document.'));
    reader.readAsText(file);
  });
}

export const SubmissionPanel: React.FC<{
  onComplete: (report: InvestigationReport) => void;
}> = ({ onComplete }) => {
  const [mode, setMode] = useState<SubmissionMode>('text');
  const [textInput, setTextInput] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | undefined>(undefined);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleModeChange = (next: SubmissionMode) => {
    setMode(next);
    setErrorMsg(null);
    setSelectedFile(null);
    setImagePreviewUrl(undefined);
  };

  const handleFilePick = async (file: File | null) => {
    setErrorMsg(null);
    if (!file) return;

    if (file.size > MAX_FILE_BYTES) {
      setErrorMsg('File is larger than 6 MB. Please upload a smaller file.');
      return;
    }

    if (mode === 'image') {
      const validMime = file.type.startsWith('image/');
      if (!validMime && !SUPPORTED_IMAGE_EXT.test(file.name)) {
        setErrorMsg('Unsupported image format. Please choose a PNG, JPG, WEBP, or GIF file.');
        return;
      }
      setSelectedFile(file);
      try {
        const preview = await readFileAsDataUrl(file);
        setImagePreviewUrl(preview);
      } catch {
        setImagePreviewUrl(undefined);
      }
      return;
    }

    if (mode === 'document') {
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      const isPlain =
        file.type.startsWith('text/') || SUPPORTED_DOC_EXT.test(file.name);
      if (!isPdf && !isPlain) {
        setErrorMsg(
          `Unsupported document "${file.name}". Supported documents are PDF, TXT, MD, and CSV.`
        );
        return;
      }
      setSelectedFile(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setErrorMsg(null);

    const payload: Record<string, unknown> = { mode };

    if (mode === 'text') {
      if (textInput.trim().length < 8) {
        setErrorMsg('Please paste a claim, post, or announcement (at least a few words).');
        return;
      }
      payload.text = textInput.trim();
    } else if (mode === 'url') {
      if (!urlInput.trim()) {
        setErrorMsg('Please enter a web link starting with https:// or http://.');
        return;
      }
      payload.url = urlInput.trim();
      if (textInput.trim()) payload.text = textInput.trim();
    } else if (mode === 'image') {
      if (!selectedFile) {
        setErrorMsg('Please choose a screenshot or photo to investigate.');
        return;
      }
    } else if (mode === 'document') {
      if (!selectedFile) {
        setErrorMsg('Please choose a PDF, TXT, MD, or CSV document to investigate.');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'image' && selectedFile) {
        payload.fileName = selectedFile.name;
        payload.mimeType = selectedFile.type || 'image/png';
        payload.fileBase64 = await readFileAsBase64(selectedFile);
        if (textInput.trim()) payload.text = textInput.trim();
      } else if (mode === 'document' && selectedFile) {
        payload.fileName = selectedFile.name;
        const isPdf =
          selectedFile.type === 'application/pdf' || /\.pdf$/i.test(selectedFile.name);
        if (isPdf) {
          payload.mimeType = 'application/pdf';
          payload.fileBase64 = await readFileAsBase64(selectedFile);
        } else {
          payload.mimeType = selectedFile.type || 'text/plain';
          payload.plainTextDocument = await readFileAsText(selectedFile);
        }
        if (textInput.trim()) payload.text = textInput.trim();
      }

      const res = await fetch('/api/proof/investigate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const rawText = await res.text();
      let data: (InvestigationReport & { error?: string }) | null = null;
      try {
        data = JSON.parse(rawText) as InvestigationReport & { error?: string };
      } catch {
        // Handle non-JSON responses such as 404/502 HTML or plain-text error pages
      }

      if (!res.ok || !data) {
        const plainSnippet = rawText
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 140);
        setErrorMsg(
          data?.error ||
            (res.status === 404
              ? 'Verification API route (/api/proof/investigate) was not found on this deployment.'
              : plainSnippet
                ? `Verification service error (HTTP ${res.status}): ${plainSnippet}`
                : `Verification service returned an unexpected response (HTTP ${res.status}).`)
        );
        return;
      }

      onComplete({
        ...data,
        filePreviewDataUrl: imagePreviewUrl,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Something went wrong while checking.');
    } finally {
      setLoading(false);
    }
  };

  const tabs: Array<{ id: SubmissionMode; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'text', label: 'Text or Claim', icon: MessageSquareText },
    { id: 'url', label: 'Web Link', icon: Link2 },
    { id: 'image', label: 'Screenshot or Photo', icon: ImageIcon },
    { id: 'document', label: 'Document', icon: FileText },
  ];

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      {/* Mode Selector */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-100 pb-4">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleModeChange(tab.id)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Inputs */}
      <div className="mt-5 space-y-4">
        {mode === 'text' && (
          <div>
            <label className="block text-sm font-medium text-slate-800">
              Paste a post, quote, headline, or announcement
            </label>
            <textarea
              rows={4}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder='Example: "NASA confirmed today that a solar storm will knock out global power grids for two weeks next month."'
              className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none"
            />
          </div>
        )}

        {mode === 'url' && (
          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-slate-800">
                Enter the article or announcement link
              </label>
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://example.com/news-story"
                className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Optional: Which specific claim on this page are you unsure about?
              </label>
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Leave blank to inspect the whole page"
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
              />
            </div>
          </div>
        )}

        {(mode === 'image' || mode === 'document') && (
          <div className="space-y-3">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center transition-colors hover:border-sky-500 hover:bg-sky-50/40">
              <Upload className="h-6 w-6 text-sky-600" />
              <span className="mt-2 text-sm font-semibold text-slate-800">
                {selectedFile
                  ? `Selected: ${selectedFile.name}`
                  : mode === 'image'
                    ? 'Choose a screenshot or photo (PNG, JPG, WEBP)'
                    : 'Choose a document (PDF, TXT, MD, CSV)'}
              </span>
              <span className="mt-1 text-xs text-slate-500">Maximum size 6 MB</span>
              <input
                type="file"
                accept={
                  mode === 'image'
                    ? 'image/png,image/jpeg,image/webp,image/gif'
                    : '.pdf,.txt,.md,.csv,application/pdf,text/plain,text/markdown,text/csv'
                }
                onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
                className="hidden"
              />
            </label>

            {imagePreviewUrl && (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2">
                <img
                  src={imagePreviewUrl}
                  alt="Uploaded preview"
                  className="mx-auto max-h-56 rounded-lg object-contain"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Optional: Add the caption or claim shared with this file
              </label>
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="e.g. Someone posted this saying classes were canceled today"
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {errorMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500">
            PROOF separates factual claims from opinions and cites retrieved web sources.
          </p>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Checking Sources...
              </>
            ) : (
              <>
                <Search className="h-4 w-4" />
                Verify with Evidence
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
};
