import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, FileWarning, ImageOff, Trash2, X } from 'lucide-react';
import { SAMPLE_INVESTIGATIONS } from './data/sampleInvestigations';
import type { InvestigationReport } from './types/proof';
import { SubmissionPanel } from './components/proof/SubmissionPanel';
import { ReportView } from './components/proof/ReportView';

const HISTORY_STORAGE_KEY = 'proof_investigations_v1';

type ViewMode = 'home' | 'demos' | 'report';

function loadSavedReports(): InvestigationReport[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as InvestigationReport[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function App() {
  const [view, setView] = useState<ViewMode>('home');
  const [demos, setDemos] = useState<InvestigationReport[]>(SAMPLE_INVESTIGATIONS);
  const [savedReports, setSavedReports] = useState<InvestigationReport[]>(loadSavedReports);
  const [activeReport, setActiveReport] = useState<InvestigationReport | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(savedReports.slice(0, 10)));
    } catch {
      // Ignore storage quota limits
    }
  }, [savedReports]);

  const handleOpenReport = (report: InvestigationReport) => {
    setActiveReport(report);
    setView('report');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNewReport = (report: InvestigationReport) => {
    setSavedReports((prev) => [report, ...prev.filter((r) => r.id !== report.id)].slice(0, 10));
    handleOpenReport(report);
  };

  const handleUpdateReport = (updated: InvestigationReport) => {
    setActiveReport(updated);
    if (updated.isDemo) {
      setDemos((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    } else {
      setSavedReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    }
  };

  const handleRemoveReport = (id: string) => {
    setSavedReports((prev) => prev.filter((r) => r.id !== id));
    if (activeReport && !activeReport.isDemo && activeReport.id === id) {
      setActiveReport(null);
      if (view === 'report') setView('home');
    }
  };

  const handleClearRecentReports = () => {
    setSavedReports([]);
    try {
      localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    if (activeReport && !activeReport.isDemo) {
      setActiveReport(null);
      if (view === 'report') setView('home');
    }
  };

  const demoIcons = [FileWarning, CheckCircle2, ImageOff];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => setView('home')}
            className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap font-display text-lg font-bold tracking-tight text-slate-900"
          >
            <img src="/logo.svg" alt="" className="h-7 w-7 rounded-lg" />
            <span>PROOF</span>
          </button>

          <nav className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setView('home')}
              className={`whitespace-nowrap border-b-2 py-1 text-sm font-medium transition-colors ${
                view === 'home'
                  ? 'border-sky-600 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              Verify
            </button>
            <button
              type="button"
              onClick={() => setView('demos')}
              className={`whitespace-nowrap border-b-2 py-1 text-sm font-medium transition-colors ${
                view === 'demos'
                  ? 'border-sky-600 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              Sample Cases
            </button>
            {activeReport && (
              <button
                type="button"
                onClick={() => setView('report')}
                className={`whitespace-nowrap border-b-2 py-1 text-sm font-medium transition-colors ${
                  view === 'report'
                    ? 'border-sky-600 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                Current Report
              </button>
            )}
          </nav>

          <div className="hidden shrink-0 sm:block">
            <button
              type="button"
              onClick={() => {
                setView('home');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="whitespace-nowrap rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700"
            >
              New Check
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        {view === 'home' && (
          <div className="space-y-12">
            {/* Friendly Hero + Immediate Submission Box */}
            <section className="space-y-6">
              <div className="max-w-2xl space-y-3">
                <p className="text-sm font-medium text-sky-700">
                  Trust should be earned through evidence, not confidence.
                </p>
                <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.12]">
                  Don&apos;t just believe it. Verify it.
                </h1>
                <p className="text-base leading-relaxed text-slate-600">
                  Paste a questionable post, drop in a link, or upload a screenshot or document.
                  PROOF pulls out the factual claims, checks real sources, and shows you what holds
                  up and what does not.
                </p>
              </div>

              <SubmissionPanel onComplete={handleNewReport} />
            </section>

            {/* 3 Documented Sample Scenarios */}
            <section className="space-y-4 border-t border-slate-200 pt-10">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    Try a documented example
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    See how PROOF checks announcements, statistics, and viral images using real
                    sources.
                  </p>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                {demos.map((demo, idx) => {
                  const Icon = demoIcons[idx % demoIcons.length];
                  return (
                    <button
                      key={demo.id}
                      type="button"
                      onClick={() => handleOpenReport(demo)}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-sky-400"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-sky-700">
                            {demo.categoryLabel}
                          </span>
                          <Icon className="h-4 w-4 text-slate-400" />
                        </div>
                        <h3 className="mt-2 font-display text-base font-bold text-slate-900">
                          {demo.title}
                        </h3>
                        <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                          {demo.submittedSummary}
                        </p>
                      </div>
                      <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-sky-700">
                        Inspect Investigation
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Recent User Checks (if any) */}
            {savedReports.length > 0 && (
              <section className="space-y-3 border-t border-slate-200 pt-8">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Your Recent Checks
                  </h2>
                  <button
                    type="button"
                    onClick={handleClearRecentReports}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear All
                  </button>
                </div>
                <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
                  {savedReports.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50"
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenReport(r)}
                        className="flex min-w-0 flex-1 items-center justify-between gap-4 text-left"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-slate-900">
                            {r.title}
                          </div>
                          <div className="truncate text-xs text-slate-500">{r.submittedSummary}</div>
                        </div>
                        <span className="shrink-0 text-xs font-semibold text-sky-700">Open</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveReport(r.id)}
                        aria-label={`Remove ${r.title}`}
                        title="Remove check"
                        className="shrink-0 rounded-md p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {view === 'demos' && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
                Documented Sample Investigations
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Open any scenario below to inspect extracted claims, primary sources, evidence maps,
                and run a live web check.
              </p>
            </div>
            <div className="grid gap-5 md:grid-cols-3">
              {demos.map((demo) => (
                <button
                  key={demo.id}
                  type="button"
                  onClick={() => handleOpenReport(demo)}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 text-left transition-colors hover:border-sky-400"
                >
                  <div>
                    <div className="text-xs font-semibold text-sky-700">{demo.categoryLabel}</div>
                    <h2 className="mt-2 font-display text-lg font-bold text-slate-900">
                      {demo.title}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      {demo.headlineSummary}
                    </p>
                  </div>
                  <span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-sky-700">
                    Open Full Report
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {view === 'report' && activeReport && (
          <ReportView
            report={activeReport}
            onBackHome={() => setView('home')}
            onUpdateReport={handleUpdateReport}
          />
        )}
      </main>
    </div>
  );
}

export default App;
