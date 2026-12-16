import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  HelpCircle,
  Loader2,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type {
  ClaimVerdict,
  InvestigationReport,
  VerificationStatus,
} from '../../types/proof';

const STATUS_META: Record<
  VerificationStatus,
  {
    label: string;
    boxClass: string;
    badgeClass: string;
    icon: React.FC<{ className?: string }>;
  }
> = {
  supported: {
    label: 'Supported by Sources',
    boxClass: 'border-emerald-200 bg-emerald-50/70',
    badgeClass: 'text-emerald-800',
    icon: CheckCircle2,
  },
  contradicted: {
    label: 'Contradicted by Evidence',
    boxClass: 'border-rose-200 bg-rose-50/70',
    badgeClass: 'text-rose-800',
    icon: XCircle,
  },
  misleading_context: {
    label: 'Misleading Context',
    boxClass: 'border-amber-300 bg-amber-50/70',
    badgeClass: 'text-amber-900',
    icon: AlertTriangle,
  },
  missing_evidence: {
    label: 'Missing Corroborating Evidence',
    boxClass: 'border-slate-300 bg-slate-100/80',
    badgeClass: 'text-slate-800',
    icon: HelpCircle,
  },
  inconclusive: {
    label: 'Inconclusive / Mixed Evidence',
    boxClass: 'border-sky-200 bg-sky-50/70',
    badgeClass: 'text-sky-900',
    icon: HelpCircle,
  },
};

const CLAIM_VERDICT_LABELS: Record<ClaimVerdict, { label: string; color: string }> = {
  corroborated: { label: 'Corroborated', color: 'text-emerald-700' },
  contradicted: { label: 'Contradicted', color: 'text-rose-700' },
  misleading_context: { label: 'Missing / Distorted Context', color: 'text-amber-700' },
  missing_evidence: { label: 'Missing Evidence (Unverified)', color: 'text-slate-600' },
  opinion_not_checkable: { label: 'Opinion / Value Judgment', color: 'text-sky-700' },
};

const RELATIONSHIP_LABELS: Record<string, { label: string; color: string }> = {
  matches: { label: 'Matches primary record', color: 'text-emerald-700' },
  conflicts: { label: 'Conflicts with primary record', color: 'text-rose-700' },
  missing_context: { label: 'Leaves out key context', color: 'text-amber-700' },
  unverified: { label: 'No primary record found', color: 'text-slate-600' },
};

const SOURCE_TYPE_LABELS: Record<string, string> = {
  official: 'Official Record',
  primary_data: 'Research / Data',
  fact_check: 'Fact-Check',
  news: 'Wire / News',
  web: 'Web Reference',
};

function exportMarkdown(report: InvestigationReport) {
  const lines = [
    `# PROOF Verification Report: ${report.title}`,
    `Assessment: ${(STATUS_META[report.overallStatus] ?? STATUS_META.inconclusive).label}`,
    `Checked: ${new Date(report.createdAt).toLocaleString()}`,
    '',
    '## Summary',
    report.headlineSummary,
    report.whyThisMatters,
    '',
    '## Extracted Content',
    report.extractedText,
    '',
    '## Claims Evaluated (Fact vs. Opinion)',
    ...report.claims.map(
      (c, i) =>
        `${i + 1}. [${c.kind.toUpperCase()} | ${(CLAIM_VERDICT_LABELS[c.verdict] ?? CLAIM_VERDICT_LABELS.missing_evidence).label}] ${c.claimText}\n   ${c.explanation}`
    ),
    '',
    '## Source Trace',
    ...report.sourceTrace.map(
      (t) => `- ${t.stageLabel} (${t.dateOrTimeframe}): ${t.description}${t.sourceUrl ? ` [${t.sourceUrl}]` : ''}`
    ),
    '',
    '## Retrieved Sources',
    ...(report.sources.length > 0
      ? report.sources.map((s) => `- ${s.title} (${s.domain}): ${s.url}`)
      : ['- No corroborating public web sources were retrieved.']),
    '',
    '## Uncertainties & Limitations',
    ...report.uncertainties.map((u) => `- ${u}`),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `proof-report-${report.id}.md`;
  a.click();
  URL.revokeObjectURL(url);
}

export const ReportView: React.FC<{
  report: InvestigationReport;
  onBackHome: () => void;
  onUpdateReport: (updated: InvestigationReport) => void;
}> = ({ report, onBackHome, onUpdateReport }) => {
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);

  const meta = STATUS_META[report.overallStatus] ?? STATUS_META.inconclusive;
  const StatusIcon = meta.icon;
  const sourceById = new Map(report.sources.map((s) => [s.id, s]));

  const handleRerunLiveSearch = async () => {
    if (liveLoading) return;
    setLiveLoading(true);
    setLiveError(null);
    try {
      const res = await fetch('/api/proof/investigate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'text',
          text: `${report.submittedSummary}\n\nExtracted text:\n${report.extractedText}`,
          bypassCache: true,
          useDeepSearch: true,
        }),
      });
      const rawText = await res.text();
      let data: (InvestigationReport & { error?: string }) | null = null;
      try {
        data = JSON.parse(rawText) as InvestigationReport & { error?: string };
      } catch {
        // Handle non-JSON responses cleanly
      }

      if (!res.ok || !data) {
        const plainSnippet = rawText
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 140);
        setLiveError(
          data?.error ||
            (res.status === 404
              ? 'Verification API route (/api/proof/investigate) was not found on this deployment.'
              : plainSnippet
                ? `Live search error (HTTP ${res.status}): ${plainSnippet}`
                : `Live search returned an unexpected response (HTTP ${res.status}).`)
        );
        return;
      }
      onUpdateReport({
        ...data,
        id: report.id,
        isDemo: report.isDemo,
        demoNumber: report.demoNumber,
        categoryLabel: `${report.categoryLabel} (Live Search Updated)`,
        filePreviewDataUrl: report.filePreviewDataUrl,
      });
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Network error during live verification.');
    } finally {
      setLiveLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={liveLoading}
            onClick={handleRerunLiveSearch}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
          >
            {liveLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-600" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5 text-sky-600" />
            )}
            {liveLoading ? 'Searching Live Web...' : 'Run Live Web Search'}
          </button>

          <button
            type="button"
            onClick={() => exportMarkdown(report)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Download Report
          </button>
        </div>
      </div>

      {liveError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {liveError}
        </div>
      )}

      {/* Overall Transparent Assessment */}
      <section className={`rounded-2xl border p-6 ${meta.boxClass}`}>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span className="font-medium">{report.categoryLabel}</span>
          <span aria-hidden="true">/</span>
          <span className="capitalize">{report.submissionMode} check</span>
        </div>

        <div className="mt-3 flex items-center gap-2.5">
          <StatusIcon className={`h-6 w-6 shrink-0 ${meta.badgeClass}`} />
          <span className={`font-display text-xl font-bold ${meta.badgeClass}`}>
            {meta.label}
          </span>
        </div>

        <h1 className="mt-2 font-display text-2xl font-bold text-slate-900">{report.title}</h1>
        <p className="mt-2 text-base leading-relaxed text-slate-800">{report.headlineSummary}</p>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{report.whyThisMatters}</p>
      </section>

      {/* 1. Submitted & Extracted Content */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-display text-base font-bold text-slate-900">
          1. What Was Submitted &amp; Extracted
        </h2>
        {report.urlFetchNote && (
          <p className="mt-2 rounded-lg bg-slate-100 px-3.5 py-2 text-xs text-slate-700">
            Link check: {report.urlFetchNote}
          </p>
        )}
        {report.filePreviewDataUrl && (
          <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-3">
            <img
              src={report.filePreviewDataUrl}
              alt={report.fileName || 'Submitted screenshot'}
              className="mx-auto max-h-64 rounded-lg object-contain"
            />
          </div>
        )}
        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800">
          {report.extractedText}
        </div>
        {report.mediaForensicsNote && (
          <div className="mt-3 flex items-start gap-2 text-xs text-slate-600">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>{report.mediaForensicsNote}</span>
          </div>
        )}
      </section>

      {/* 2. Claims Checked: Fact vs Opinion */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-display text-base font-bold text-slate-900">
          2. Claims Checked (Fact vs. Opinion)
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Each statement is separated into checkable facts versus opinions, and missing evidence is
          kept distinct from contradicted claims.
        </p>

        <div className="mt-4 divide-y divide-slate-100">
          {report.claims.map((claim) => {
            const vMeta =
              CLAIM_VERDICT_LABELS[claim.verdict] ?? CLAIM_VERDICT_LABELS.missing_evidence;
            return (
              <div key={claim.id} className="py-4 first:pt-1 last:pb-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-700">
                    {claim.kind === 'factual' ? 'Factual Claim' : 'Opinion / Interpretation'}
                  </span>
                  <span aria-hidden="true">/</span>
                  <span className={`font-semibold ${vMeta.color}`}>{vMeta.label}</span>
                </div>
                <p className="mt-1.5 text-sm font-semibold text-slate-900">
                  &ldquo;{claim.claimText}&rdquo;
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {claim.explanation}
                </p>

                {claim.sourceIds.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-3 text-xs">
                    {claim.sourceIds.map((sid) => {
                      const src = sourceById.get(sid);
                      if (!src) return null;
                      return (
                        <a
                          key={sid}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-sky-700 hover:underline"
                        >
                          {src.domain}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Evidence Map & Source Trace */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="font-display text-base font-bold text-slate-900">
            3. Evidence Map (Claim vs. Context)
          </h2>
          <div className="mt-4 space-y-4">
            {report.evidenceMap.map((item) => {
              const rel = RELATIONSHIP_LABELS[item.relationship] ?? RELATIONSHIP_LABELS.unverified;
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm"
                >
                  <div className={`text-xs font-semibold ${rel.color}`}>{rel.label}</div>
                  <div className="mt-1.5 text-slate-900">
                    <span className="font-medium text-slate-500">Submitted: </span>
                    {item.submittedPoint}
                  </div>
                  <div className="mt-1.5 text-slate-700">
                    <span className="font-medium text-slate-500">Primary record: </span>
                    {item.primarySourceFinding}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="font-display text-base font-bold text-slate-900">
            4. Source Trace Timeline
          </h2>
          <div className="mt-4 space-y-4">
            {report.sourceTrace.map((step, idx) => (
              <div key={step.id} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-100 font-mono text-xs font-semibold text-sky-800">
                    {idx + 1}
                  </span>
                  {idx < report.sourceTrace.length - 1 && (
                    <span className="mt-1 h-full w-px bg-slate-200" />
                  )}
                </div>
                <div className="pb-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900">{step.stageLabel}</span>
                    <span aria-hidden="true">/</span>
                    <span className="font-mono text-slate-500">{step.dateOrTimeframe}</span>
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">
                    {step.description}
                  </p>
                  {step.sourceUrl && (
                    <a
                      href={step.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:underline"
                    >
                      Inspect reference
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* 5. Sources & Transparent Uncertainties */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <h2 className="font-display text-base font-bold text-slate-900">
            Retrieved Sources ({report.sources.length})
          </h2>
          {report.sources.length === 0 ? (
            <p className="mt-3 text-sm text-slate-600">
              No corroborating or contradicting public web sources were retrieved for this check.
              Treat this claim as unverified rather than confirmed or disproven.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {report.sources.map((src) => (
                <div key={src.id} className="py-3 first:pt-1 last:pb-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 hover:underline"
                    >
                      {src.title}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <span className="font-mono text-xs text-slate-500">
                      {SOURCE_TYPE_LABELS[src.sourceType] || 'Web'} / {src.domain}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{src.snippet}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <h2 className="font-display text-base font-bold text-slate-900">
            What Remains Uncertain
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-600">
            {report.uncertainties.map((u, idx) => (
              <li key={idx}>{u}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
};
