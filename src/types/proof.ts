export type SubmissionMode = 'text' | 'url' | 'image' | 'document';

export type VerificationStatus =
  | 'supported'
  | 'contradicted'
  | 'misleading_context'
  | 'missing_evidence'
  | 'inconclusive';

export type ClaimKind = 'factual' | 'opinion';

export type ClaimVerdict =
  | 'corroborated'
  | 'contradicted'
  | 'misleading_context'
  | 'missing_evidence'
  | 'opinion_not_checkable';

export interface RetrievedSource {
  id: string;
  title: string;
  url: string;
  domain: string;
  sourceType: 'official' | 'primary_data' | 'fact_check' | 'news' | 'web';
  snippet: string;
}

export interface ExtractedClaim {
  id: string;
  claimText: string;
  kind: ClaimKind;
  verdict: ClaimVerdict;
  explanation: string;
  sourceIds: string[];
}

export interface EvidenceMapPair {
  id: string;
  submittedPoint: string;
  primarySourceFinding: string;
  relationship: 'matches' | 'conflicts' | 'missing_context' | 'unverified';
  sourceTitle?: string;
}

export interface TraceStep {
  id: string;
  stageLabel: string;
  dateOrTimeframe: string;
  description: string;
  sourceUrl?: string;
}

export interface InvestigationReport {
  id: string;
  title: string;
  categoryLabel: string;
  isDemo: boolean;
  demoNumber?: number;
  submissionMode: SubmissionMode;
  submittedSummary: string;
  submittedUrl?: string;
  urlFetchNote?: string;
  fileName?: string;
  filePreviewDataUrl?: string;
  extractedText: string;
  overallStatus: VerificationStatus;
  headlineSummary: string;
  whyThisMatters: string;
  claims: ExtractedClaim[];
  evidenceMap: EvidenceMapPair[];
  sourceTrace: TraceStep[];
  sources: RetrievedSource[];
  uncertainties: string[];
  mediaForensicsNote?: string;
  createdAt: string;
}
