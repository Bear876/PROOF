import dns from 'dns/promises';
import net from 'net';
import crypto from 'crypto';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

export interface ProofRequest {
  body?: unknown;
  method?: string;
}

export interface ProofResponse {
  status: (code: number) => ProofResponse;
  json: (payload: unknown) => unknown;
}

let cachedAiClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  if (!cachedAiClient || cachedApiKey !== apiKey) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedApiKey = apiKey;
  }
  return cachedAiClient;
}

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/csv',
]);

function isPrivateOrBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  const lower = ip.toLowerCase();
  if (
    lower === '::1' ||
    lower === '::' ||
    lower.startsWith('fe80:') ||
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    lower.startsWith('::ffff:127.') ||
    lower.startsWith('::ffff:10.') ||
    lower.startsWith('::ffff:192.168.') ||
    lower.startsWith('::ffff:169.254.')
  ) {
    return true;
  }
  return false;
}

async function validatePublicUrl(rawUrl: string): Promise<{ parsed?: URL; error?: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { error: 'Please enter a valid web address starting with https:// or http://.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { error: 'Only http:// and https:// web links are supported.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return { error: 'Private or local network URLs cannot be fetched.' };
  }

  if (net.isIP(host)) {
    if (isPrivateOrBlockedIp(host)) {
      return { error: 'Private or loopback IP addresses cannot be fetched.' };
    }
    return { parsed };
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records || records.length === 0) {
      return { error: `Domain "${host}" could not be resolved.` };
    }
    for (const rec of records) {
      if (isPrivateOrBlockedIp(rec.address)) {
        return { error: 'This web address resolves to a private network and cannot be fetched.' };
      }
    }
  } catch {
    return { error: `Domain "${host}" could not be reached or resolved.` };
  }

  return { parsed };
}

function stripHtmlToText(html: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : '';

  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    title,
    text: cleaned.slice(0, 8000),
  };
}

async function fetchSafePublicUrl(rawUrl: string): Promise<{
  ok: boolean;
  finalUrl: string;
  title?: string;
  text?: string;
  note: string;
}> {
  const check = await validatePublicUrl(rawUrl);
  if (!check.parsed) {
    return {
      ok: false,
      finalUrl: rawUrl,
      note: check.error || 'Invalid URL.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);

  try {
    const response = await fetch(check.parsed.toString(), {
      method: 'GET',
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; PROOF-Verification-Bot/1.0)',
        Accept: 'text/html, text/plain, application/xhtml+xml;q=0.9',
      },
    });

    const finalUrl = response.url || check.parsed.toString();
    const finalCheck = await validatePublicUrl(finalUrl);
    if (!finalCheck.parsed) {
      return {
        ok: false,
        finalUrl,
        note: 'Redirect target points to an unsupported or private address.',
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        finalUrl,
        note: `The webpage could not be read directly (HTTP ${response.status}). Verification will rely on web search instead.`,
      };
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/') && !contentType.includes('html') && !contentType.includes('json')) {
      return {
        ok: false,
        finalUrl,
        note: `Unsupported webpage content type (${contentType || 'unknown'}). Upload the file directly if it is a PDF or image.`,
      };
    }

    const rawBody = (await response.text()).slice(0, 350000);
    if (contentType.includes('html')) {
      const { title, text } = stripHtmlToText(rawBody);
      if (text.length < 40) {
        return {
          ok: false,
          finalUrl,
          title,
          note: 'The webpage returned very little readable text (it may require JavaScript or sign-in). Verification will rely on web search.',
        };
      }
      return {
        ok: true,
        finalUrl,
        title,
        text,
        note: `Fetched readable text directly from ${new URL(finalUrl).hostname}.`,
      };
    }

    return {
      ok: true,
      finalUrl,
      title: finalUrl,
      text: rawBody.slice(0, 8000),
      note: `Fetched text directly from ${new URL(finalUrl).hostname}.`,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      finalUrl: check.parsed.toString(),
      note: isTimeout
        ? 'The webpage timed out before responding. Verification will proceed using web search.'
        : 'The webpage could not be reached directly. Verification will proceed using web search.',
    };
  } finally {
    clearTimeout(timer);
  }
}

function classifyDomainType(
  domain: string
): 'official' | 'primary_data' | 'fact_check' | 'news' | 'web' {
  const d = domain.toLowerCase();
  if (
    d.includes('bls.gov') ||
    d.includes('cdc.gov') ||
    d.includes('census.gov') ||
    d.includes('doi.org') ||
    d.includes('openalex.org') ||
    d.includes('pubmed.') ||
    d.includes('ncbi.nlm.nih.gov') ||
    d.includes('nature.com') ||
    d.includes('science.org') ||
    d.includes('nejm.org') ||
    d.includes('thelancet.com') ||
    d.includes('arxiv.org')
  ) {
    return 'primary_data';
  }
  if (
    d.endsWith('.gov') ||
    d.endsWith('.edu') ||
    d.endsWith('.mil') ||
    d.includes('who.int') ||
    d.includes('un.org') ||
    d.includes('europa.eu')
  ) {
    return 'official';
  }
  if (
    d.includes('snopes.com') ||
    d.includes('factcheck.org') ||
    d.includes('politifact.com') ||
    d.includes('fullfact.org') ||
    d.includes('leadstories.com')
  ) {
    return 'fact_check';
  }
  if (
    d.includes('apnews.com') ||
    d.includes('reuters.com') ||
    d.includes('bbc.') ||
    d.includes('npr.org') ||
    d.includes('pbs.org') ||
    d.includes('nytimes.com') ||
    d.includes('washingtonpost.com') ||
    d.includes('wsj.com') ||
    d.includes('theguardian.com') ||
    d.includes('bloomberg.com') ||
    d.includes('ft.com')
  ) {
    return 'news';
  }
  return 'web';
}

interface RetrievedSourceItem {
  id: string;
  title: string;
  url: string;
  domain: string;
  sourceType: 'official' | 'primary_data' | 'fact_check' | 'news' | 'web';
  snippet: string;
}

function getSourceTrustRank(source: RetrievedSourceItem): number {
  if (source.domain.includes('wikipedia.org')) return 1;
  if (source.sourceType === 'official' || source.sourceType === 'primary_data') return 5;
  if (source.sourceType === 'fact_check') return 4;
  if (source.sourceType === 'news') return 3;
  return 2;
}

const investigationCache = new Map<string, { expiresAt: number; payload: unknown }>();
const inFlightRequests = new Map<string, Promise<unknown>>();
const CACHE_TTL_MS = 30 * 60 * 1000;

let searchGroundingCooldownUntil = 0;
let hydrogenCooldownUntil = 0;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableQuotaOrDemandError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('temporarily unavailable') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED')
  );
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');
}

function extractRetryHint(message: string): string {
  const retryMatch = message.match(/retry in\s+([0-9]+(?:\.[0-9]+)?s)/i);
  if (retryMatch) {
    return `API quota reached. Please wait about ${retryMatch[1]} and try again.`;
  }
  if (message.includes('limit: 0')) {
    return 'This Gemini API key currently has zero remaining free-tier quota for this model/tool. Check your project quota or try again later.';
  }
  return 'API quota reached. Please wait a minute and retry, or inspect the sample cases below.';
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function hasKeywordOverlap(text: string, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const lower = text.toLowerCase();
  let matches = 0;
  for (const token of tokens) {
    if (lower.includes(token.toLowerCase())) matches++;
  }
  return tokens.length === 1 ? matches >= 1 : matches >= 2;
}

async function fetchGoogleNewsSources(
  cleanedQuery: string,
  trustedDomainsOnly = false
): Promise<RetrievedSourceItem[]> {
  if (cleanedQuery.length < 3) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2200);

  const searchQuery = trustedDomainsOnly
    ? `(${cleanedQuery}) (site:.gov OR site:.edu OR site:apnews.com OR site:reuters.com OR site:bbc.com OR site:npr.org OR site:pbs.org OR site:factcheck.org OR site:snopes.com OR site:politifact.com OR site:who.int)`
    : cleanedQuery;

  try {
    const endpoint = `https://news.google.com/rss/search?q=${encodeURIComponent(
      searchQuery
    )}&hl=en-US&gl=US&ceid=US:en`;
    const response = await fetch(endpoint, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'PROOF-Verification-Bot/1.0 (https://localhost)',
        Accept: 'application/rss+xml, application/xml, text/xml',
      },
    });
    if (!response.ok) return [];
    const xml = (await response.text()).slice(0, 120000);
    const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
    const out: RetrievedSourceItem[] = [];

    for (const itemXml of items.slice(0, 4)) {
      const titleMatch = itemXml.match(/<title>([\s\S]*?)<\/title>/i);
      const linkMatch = itemXml.match(/<link>([\s\S]*?)<\/link>/i);
      const pubMatch = itemXml.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
      const sourceMatch = itemXml.match(/<source[^>]*url="([^"]+)"[^>]*>([\s\S]*?)<\/source>/i);

      const rawLink = linkMatch ? decodeXmlEntities(linkMatch[1]) : '';
      if (!rawLink.startsWith('http')) continue;

      const title = titleMatch ? decodeXmlEntities(titleMatch[1]) : 'News report';
      const publisherDomain = sourceMatch?.[1]
        ? (() => {
            try {
              return new URL(sourceMatch[1]).hostname.replace(/^www\./, '');
            } catch {
              return 'news.google.com';
            }
          })()
        : 'news.google.com';
      const publisherName = sourceMatch?.[2] ? decodeXmlEntities(sourceMatch[2]) : publisherDomain;
      const pubDate = pubMatch ? decodeXmlEntities(pubMatch[1]) : '';

      out.push({
        id: `${trustedDomainsOnly ? 'tnews' : 'gnews'}-${out.length}`,
        title,
        url: rawLink,
        domain: publisherDomain,
        sourceType: classifyDomainType(publisherDomain),
        snippet: pubDate ? `${publisherName} (${pubDate})` : publisherName,
      });
    }
    return out;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchOpenAlexSources(
  cleanedQuery: string,
  tokens: string[]
): Promise<RetrievedSourceItem[]> {
  if (cleanedQuery.length < 3) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);

  try {
    const endpoint = `https://api.openalex.org/works?search=${encodeURIComponent(
      cleanedQuery
    )}&per-page=3&select=id,title,publication_year,doi,primary_location`;
    const response = await fetch(endpoint, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'PROOF-Verification-Bot/1.0 (https://localhost)',
        Accept: 'application/json',
      },
    });
    if (!response.ok) return [];
    const data = (await response.json()) as {
      results?: Array<{
        id?: string;
        title?: string;
        publication_year?: number;
        doi?: string | null;
        primary_location?: {
          landing_page_url?: string | null;
          source?: { display_name?: string | null } | null;
        } | null;
      }>;
    };

    const out: RetrievedSourceItem[] = [];
    for (const work of data.results ?? []) {
      const title = work.title?.trim();
      if (!title || !hasKeywordOverlap(title, tokens)) continue;
      const targetUrl =
        work.primary_location?.landing_page_url || work.doi || work.id || '';
      if (!targetUrl.startsWith('http')) continue;

      let domain = 'openalex.org';
      try {
        domain = new URL(targetUrl).hostname.replace(/^www\./, '');
      } catch {
        // fallback
      }
      const journal = work.primary_location?.source?.display_name;
      const year = work.publication_year ? ` (${work.publication_year})` : '';
      out.push({
        id: `oa-${out.length}`,
        title,
        url: targetUrl,
        domain,
        sourceType: classifyDomainType(domain) === 'official' ? 'official' : 'primary_data',
        snippet: journal
          ? `Peer-reviewed / scholarly record: ${journal}${year}`
          : `Scholarly research record${year}`,
      });
    }
    return out.slice(0, 2);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFederalRegisterSources(
  cleanedQuery: string,
  tokens: string[]
): Promise<RetrievedSourceItem[]> {
  if (cleanedQuery.length < 3) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);

  try {
    const endpoint = `https://www.federalregister.gov/api/v1/documents.json?conditions%5Bterm%5D=${encodeURIComponent(
      cleanedQuery
    )}&per_page=2`;
    const response = await fetch(endpoint, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'PROOF-Verification-Bot/1.0 (https://localhost)',
        Accept: 'application/json',
      },
    });
    if (!response.ok) return [];
    const data = (await response.json()) as {
      results?: Array<{
        title?: string;
        html_url?: string;
        publication_date?: string;
        agencies?: Array<{ name?: string }>;
      }>;
    };

    const out: RetrievedSourceItem[] = [];
    for (const doc of data.results ?? []) {
      const title = doc.title?.trim();
      const url = doc.html_url;
      if (!title || !url || !hasKeywordOverlap(title, tokens)) continue;
      const agencyNames = (doc.agencies ?? [])
        .map((a) => a.name)
        .filter(Boolean)
        .join(', ');
      out.push({
        id: `fed-${out.length}`,
        title,
        url,
        domain: 'federalregister.gov',
        sourceType: 'official',
        snippet: `Official U.S. Federal Register${agencyNames ? ` (${agencyNames})` : ''}${
          doc.publication_date ? ` - ${doc.publication_date}` : ''
        }`,
      });
    }
    return out;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchWikipediaSources(
  cleanedQuery: string,
  tokens: string[]
): Promise<RetrievedSourceItem[]> {
  if (cleanedQuery.length < 3) return [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1800);

  try {
    const endpoint = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      cleanedQuery
    )}&srlimit=2&format=json`;
    const response = await fetch(endpoint, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'PROOF-Verification-Bot/1.0 (https://localhost)',
        Accept: 'application/json',
      },
    });
    if (!response.ok) return [];
    const data = (await response.json()) as {
      query?: { search?: Array<{ title: string; snippet?: string }> };
    };
    const results = data.query?.search ?? [];
    return results
      .filter((item) =>
        hasKeywordOverlap(`${item.title} ${item.snippet || ''}`, tokens.slice(0, 4))
      )
      .map((item, idx) => {
        const cleanSnippet = (item.snippet || '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/&quot;/g, '"')
          .replace(/&amp;/g, '&')
          .replace(/\s+/g, ' ')
          .trim();
        const wikiUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(
          item.title.replace(/ /g, '_')
        )}`;
        return {
          id: `wiki-${idx}`,
          title: `${item.title} (Wikipedia)`,
          url: wikiUrl,
          domain: 'en.wikipedia.org',
          sourceType: 'web',
          snippet: cleanSnippet || 'Public reference article retrieved during search.',
        };
      });
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFastWebSources(queryText: string): Promise<RetrievedSourceItem[]> {
  const stopWords = new Set([
    'that',
    'this',
    'with',
    'from',
    'they',
    'their',
    'there',
    'about',
    'which',
    'what',
    'when',
    'where',
    'were',
    'have',
    'been',
    'said',
    'says',
    'today',
    'really',
    'true',
    'false',
  ]);
  const tokens = queryText
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter((w) => w.length > 2 && !stopWords.has(w.toLowerCase()));

  const queryTokens = (tokens.length > 0 ? tokens : queryText.split(/\s+/)).slice(0, 8);
  const cleanedQuery = queryTokens.join(' ');

  const [trustedNews, generalNews, openAlex, fedReg, wiki] = await Promise.all([
    fetchGoogleNewsSources(cleanedQuery, true),
    fetchGoogleNewsSources(cleanedQuery, false),
    fetchOpenAlexSources(cleanedQuery, queryTokens),
    fetchFederalRegisterSources(cleanedQuery, queryTokens),
    fetchWikipediaSources(cleanedQuery, queryTokens),
  ]);

  const seenUrls = new Set<string>();
  const higherTier: RetrievedSourceItem[] = [];

  for (const item of [...fedReg, ...openAlex, ...trustedNews, ...generalNews]) {
    if (!seenUrls.has(item.url)) {
      seenUrls.add(item.url);
      higherTier.push(item);
    }
  }

  higherTier.sort((a, b) => getSourceTrustRank(b) - getSourceTrustRank(a));

  if (higherTier.length < 3) {
    for (const w of wiki) {
      if (!seenUrls.has(w.url)) {
        seenUrls.add(w.url);
        higherTier.push(w);
      }
      if (higherTier.length >= 4) break;
    }
  }

  return higherTier.slice(0, 5);
}

function extractJsonObject<T>(rawText: string): T | null {
  const trimmed = rawText.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const unwrapObject = (val: unknown): T | null => {
    if (Array.isArray(val)) {
      const firstObj = val.find((item) => item && typeof item === 'object' && !Array.isArray(item));
      return firstObj ? (firstObj as T) : null;
    }
    if (val && typeof val === 'object') {
      return val as T;
    }
    return null;
  };

  try {
    return unwrapObject(JSON.parse(unfenced));
  } catch {
    const firstBrace = unfenced.indexOf('{');
    const lastBrace = unfenced.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return unwrapObject(JSON.parse(unfenced.slice(firstBrace, lastBrace + 1)));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function toCleanString(value: unknown, fallback = ''): string {
  if (typeof value === 'string') {
    return value.trim() || fallback;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    const candidate =
      record.text ??
      record.description ??
      record.message ??
      record.note ??
      record.summary ??
      record.reason ??
      record.gap ??
      record.label ??
      record.title;
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }
  return fallback;
}

async function runCompactVerification(
  baseParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>,
  promptText: string,
  searchContextForFallback: string,
  fetchedUrlSource: RetrievedSourceItem | undefined,
  preferDeepSearch: boolean
) {
  const now = Date.now();
  const canUseSearchGrounding = now >= searchGroundingCooldownUntil;
  const canUseHydrogen = now >= hydrogenCooldownUntil;

  type Attempt = {
    model: string;
    thinkingLevel: ThinkingLevel;
    useSearchTool: boolean;
    delayMs: number;
  };

  const attempts: Attempt[] = [];
  if (preferDeepSearch && canUseSearchGrounding && canUseHydrogen) {
    attempts.push({
      model: 'gemini-4-hydrogen',
      thinkingLevel: ThinkingLevel.LOW,
      useSearchTool: true,
      delayMs: 0,
    });
    attempts.push({
      model: 'gemini-3.5-flash-lite',
      thinkingLevel: ThinkingLevel.MINIMAL,
      useSearchTool: false,
      delayMs: 150,
    });
  } else {
    attempts.push({
      model: 'gemini-3.5-flash-lite',
      thinkingLevel: ThinkingLevel.MINIMAL,
      useSearchTool: false,
      delayMs: 0,
    });
    if (canUseHydrogen) {
      attempts.push({
        model: 'gemini-4-hydrogen',
        thinkingLevel: ThinkingLevel.LOW,
        useSearchTool: false,
        delayMs: 150,
      });
    }
  }

  let lastError: unknown;
  let fastSources: RetrievedSourceItem[] | null = null;

  for (const attempt of attempts) {
    if (attempt.delayMs > 0) await sleep(attempt.delayMs);

    let extraSourceText = '';
    if (!attempt.useSearchTool) {
      if (!fastSources) {
        const retrieved = await fetchFastWebSources(searchContextForFallback);
        fastSources = [...(fetchedUrlSource ? [fetchedUrlSource] : []), ...retrieved];
      }
      if (fastSources.length > 0) {
        extraSourceText = `\n\nRetrieved web sources (use ONLY if directly relevant; otherwise mark missing_evidence):\n${fastSources
          .map((s) => `- ${s.title} [${s.domain}] (${s.url}): ${s.snippet}`)
          .join('\n')}`;
      }
    }

    try {
      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: attempt.model,
        contents: {
          parts: [...baseParts, { text: `${promptText}${extraSourceText}` }],
        },
        config: {
          systemInstruction:
            'You are PROOF. Check claims carefully. Separate facts from opinions, distinguish missing evidence from contradicted evidence, only cite retrieved sources if they directly confirm or refute the claim, never claim an image is authentic from pixels alone, never use em or en dashes, keep explanations under 20 words, max 3 items per list, and output valid JSON only.',
          ...(attempt.useSearchTool
            ? { tools: [{ googleSearch: {} }] }
            : { responseMimeType: 'application/json' }),
          thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
        },
      });
      return {
        response,
        fallbackSources: fastSources ?? (fetchedUrlSource ? [fetchedUrlSource] : []),
        usedSearchTool: attempt.useSearchTool,
      };
    } catch (err) {
      lastError = err;
      if (isQuotaError(err)) {
        if (attempt.useSearchTool) {
          searchGroundingCooldownUntil = Date.now() + 2 * 60 * 1000;
        } else if (attempt.model === 'gemini-4-hydrogen') {
          hydrogenCooldownUntil = Date.now() + 2 * 60 * 1000;
        }
      } else if (isRetryableQuotaOrDemandError(err) && attempt.model === 'gemini-4-hydrogen') {
        hydrogenCooldownUntil = Date.now() + 60 * 1000;
      }

      if (!isRetryableQuotaOrDemandError(err)) {
        throw err;
      }
    }
  }

  throw lastError;
}

export async function handleInvestigate(req: ProofRequest, res: ProofResponse) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in environment secrets.',
      });
      return;
    }

    const {
      mode,
      text,
      url,
      fileName,
      mimeType,
      fileBase64,
      plainTextDocument,
      bypassCache,
      useDeepSearch,
    } = (req.body || {}) as {
      mode?: 'text' | 'url' | 'image' | 'document';
      text?: string;
      url?: string;
      fileName?: string;
      mimeType?: string;
      fileBase64?: string;
      plainTextDocument?: string;
      bypassCache?: boolean;
      useDeepSearch?: boolean;
    };

    if (!mode || !['text', 'url', 'image', 'document'].includes(mode)) {
      res.status(400).json({ error: 'Choose a valid input type: text, url, image, or document.' });
      return;
    }

    const normalizedText = (text || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const normalizedUrl = (url || '').trim();
    const contentDigest = crypto
      .createHash('sha256')
      .update(`${mode}:${normalizedText}:${normalizedUrl}:${fileBase64 || plainTextDocument || ''}`)
      .digest('hex')
      .slice(0, 24);
    const cacheKey = !bypassCache ? `check:${contentDigest}` : null;

    if (cacheKey) {
      const cached = investigationCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        res.json(cached.payload);
        return;
      }
      const pending = inFlightRequests.get(cacheKey);
      if (pending) {
        const sharedResult = await pending;
        res.json(sharedResult);
        return;
      }
    }

    let extractedInputContext = '';
    let urlFetchNote: string | undefined;
    let submittedUrl: string | undefined;
    let fetchedUrlSource: RetrievedSourceItem | undefined;
    const multimodalParts: Array<
      { text: string } | { inlineData: { mimeType: string; data: string } }
    > = [];

    if (mode === 'text') {
      if (!text || text.trim().length < 8) {
        res.status(400).json({ error: 'Please paste a claim, post, or announcement to check.' });
        return;
      }
      extractedInputContext = text.trim().slice(0, 1800);
    } else if (mode === 'url') {
      if (!url || !url.trim()) {
        res.status(400).json({ error: 'Please enter a web link starting with https:// or http://.' });
        return;
      }
      const fetched = await fetchSafePublicUrl(url.trim());
      if (!fetched.ok && fetched.note.includes('valid web address')) {
        res.status(400).json({ error: fetched.note });
        return;
      }
      if (!fetched.ok && (fetched.note.includes('Private') || fetched.note.includes('loopback'))) {
        res.status(400).json({ error: fetched.note });
        return;
      }
      submittedUrl = fetched.finalUrl;
      urlFetchNote = fetched.note;
      if (fetched.ok && fetched.text) {
        const domain = new URL(fetched.finalUrl).hostname.replace(/^www\./, '');
        fetchedUrlSource = {
          id: 'src-url',
          title: fetched.title || domain,
          url: fetched.finalUrl,
          domain,
          sourceType: classifyDomainType(domain),
          snippet: fetched.text.slice(0, 220),
        };
      }
      extractedInputContext = [
        `URL: ${fetched.finalUrl}`,
        fetched.title ? `Title: ${fetched.title}` : '',
        fetched.text ? `Page Text:\n${fetched.text.slice(0, 1800)}` : '',
        text?.trim() ? `Note: ${text.trim().slice(0, 400)}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');
    } else if (mode === 'image') {
      const normalizedMime = (mimeType || '').toLowerCase();
      if (!ALLOWED_IMAGE_MIMES.has(normalizedMime)) {
        res.status(400).json({
          error: `Unsupported image format "${mimeType || 'unknown'}". Please upload PNG, JPG, WEBP, or GIF.`,
        });
        return;
      }
      if (!fileBase64 || fileBase64.length > 9_000_000) {
        res.status(400).json({ error: 'Image is missing or exceeds the 6 MB upload limit.' });
        return;
      }
      multimodalParts.push({
        inlineData: {
          mimeType: normalizedMime === 'image/jpg' ? 'image/jpeg' : normalizedMime,
          data: fileBase64,
        },
      });
      extractedInputContext = text?.trim()
        ? `Image (${fileName || 'image'}): ${text.trim().slice(0, 500)}`
        : `Uploaded image (${fileName || 'screenshot.png'}). Extract text and verify claims.`;
    } else if (mode === 'document') {
      const normalizedMime = (mimeType || '').toLowerCase();
      if (normalizedMime === 'application/pdf') {
        if (!fileBase64 || fileBase64.length > 9_000_000) {
          res.status(400).json({ error: 'PDF is missing or exceeds the 6 MB upload limit.' });
          return;
        }
        multimodalParts.push({
          inlineData: {
            mimeType: 'application/pdf',
            data: fileBase64,
          },
        });
        extractedInputContext = text?.trim()
          ? `PDF (${fileName || 'document.pdf'}). Note: ${text.trim().slice(0, 500)}`
          : `Uploaded PDF (${fileName || 'document.pdf'}). Extract text and verify claims.`;
      } else if (
        ALLOWED_DOC_MIMES.has(normalizedMime) ||
        (fileName && /\.(txt|md|csv)$/i.test(fileName))
      ) {
        if (!plainTextDocument || !plainTextDocument.trim()) {
          res.status(400).json({ error: 'The uploaded text document appears to be empty.' });
          return;
        }
        extractedInputContext = `Document (${fileName || 'notes.txt'}):\n${plainTextDocument.slice(0, 1800)}${
          text?.trim() ? `\n\nNote: ${text.trim().slice(0, 400)}` : ''
        }`;
      } else {
        res.status(400).json({
          error: `Unsupported file format "${fileName || mimeType || 'unknown'}". Supported documents are PDF, TXT, MD, and CSV.`,
        });
        return;
      }
    }

    const promptText = `Verify this submission and return ONE JSON object only:

${extractedInputContext}${urlFetchNote ? `\nFetch note: ${urlFetchNote}` : ''}

Schema:
{
  "title": "4-8 word title",
  "categoryLabel": "Live Check",
  "extractedText": "verbatim OCR or key extracted claim",
  "overallStatus": "supported | contradicted | misleading_context | missing_evidence | inconclusive",
  "headlineSummary": "1-2 plain sentences of what sources show",
  "whyThisMatters": "1 sentence on key context or limit",
  "mediaForensicsNote": "optional note for image/doc",
  "claims": [{"claimText": "...", "kind": "factual | opinion", "verdict": "corroborated | contradicted | misleading_context | missing_evidence | opinion_not_checkable", "explanation": "short reason"}],
  "evidenceMap": [{"submittedPoint": "...", "primarySourceFinding": "...", "relationship": "matches | conflicts | missing_context | unverified", "sourceTitle": "..."}],
  "sourceTrace": [{"stageLabel": "...", "dateOrTimeframe": "...", "description": "..."}],
  "uncertainties": ["explicit gaps or search limits"]
}`;

    const executeTask = async () => {
      const preferDeepSearch =
        Boolean(useDeepSearch) ||
        mode === 'image' ||
        (mode === 'document' && mimeType === 'application/pdf');
      const { response, fallbackSources, usedSearchTool } = await runCompactVerification(
        multimodalParts,
        promptText,
        text || url || extractedInputContext,
        fetchedUrlSource,
        preferDeepSearch
      );

      const rawText = (response.text ?? '').trim();
      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];

      const seenUrls = new Set<string>();
      const retrievedSources: RetrievedSourceItem[] = [];

      for (const chunk of rawChunks) {
        const uri = chunk.web?.uri;
        const title = chunk.web?.title;
        if (!uri || seenUrls.has(uri)) continue;
        try {
          const parsedUri = new URL(uri);
          if (parsedUri.protocol !== 'http:' && parsedUri.protocol !== 'https:') continue;
          seenUrls.add(uri);
          const domain = parsedUri.hostname.replace(/^www\./, '');
          retrievedSources.push({
            id: `src-${retrievedSources.length}`,
            title: (title || domain).trim(),
            url: uri,
            domain,
            sourceType: classifyDomainType(domain),
            snippet: 'Retrieved from live web search.',
          });
        } catch {
          // Ignore malformed URIs
        }
        if (retrievedSources.length >= 5) break;
      }

      if (retrievedSources.length === 0 && fallbackSources.length > 0) {
        for (const fb of fallbackSources) {
          if (!seenUrls.has(fb.url)) {
            seenUrls.add(fb.url);
            retrievedSources.push({
              ...fb,
              id: `src-${retrievedSources.length}`,
            });
          }
          if (retrievedSources.length >= 5) break;
        }
      }

      const parsed = extractJsonObject<Record<string, unknown>>(rawText);

      const hasSources = retrievedSources.length > 0;
      const allSourceIds = retrievedSources.map((s) => s.id);

      const allowedStatuses = new Set([
        'supported',
        'contradicted',
        'misleading_context',
        'missing_evidence',
        'inconclusive',
      ]);
      const rawOverallStatus = toCleanString(parsed?.overallStatus).toLowerCase();
      const validParsedStatus = allowedStatuses.has(rawOverallStatus)
        ? (rawOverallStatus as
            | 'supported'
            | 'contradicted'
            | 'misleading_context'
            | 'missing_evidence'
            | 'inconclusive')
        : undefined;

      const safeStatus = !parsed
        ? hasSources
          ? 'inconclusive'
          : 'missing_evidence'
        : !hasSources &&
            (validParsedStatus === 'supported' || validParsedStatus === 'contradicted')
          ? 'missing_evidence'
          : validParsedStatus || (hasSources ? 'inconclusive' : 'missing_evidence');

      const rawUncertainties = parsed?.uncertainties;
      const normalizedUncertainties = (
        Array.isArray(rawUncertainties)
          ? rawUncertainties
          : typeof rawUncertainties === 'string'
            ? [rawUncertainties]
            : []
      )
        .map((item) => toCleanString(item))
        .filter((item) => item.length > 0);

      const uncertainties =
        normalizedUncertainties.length > 0
          ? normalizedUncertainties
          : ['Automated checks may miss private portals, paywalled archives, or offline records.'];

      if (
        !usedSearchTool &&
        !uncertainties.some((u) => String(u).toLowerCase().includes('live web search'))
      ) {
        uncertainties.push(
          'Checked via official records, peer-reviewed research, fact-checkers, and news sources; use Run Live Web Search for broader web grounding.'
        );
      }

      const allowedVerdicts = new Set([
        'corroborated',
        'contradicted',
        'misleading_context',
        'missing_evidence',
        'opinion_not_checkable',
      ]);
      const rawClaims = Array.isArray(parsed?.claims) ? parsed.claims : [];
      const normalizedClaims = rawClaims
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .slice(0, 3)
        .map((c, idx) => {
          const kind =
            toCleanString(c.kind).toLowerCase() === 'opinion'
              ? ('opinion' as const)
              : ('factual' as const);
          const rawVerdict = toCleanString(c.verdict).toLowerCase();
          const baseVerdict = allowedVerdicts.has(rawVerdict)
            ? (rawVerdict as
                | 'corroborated'
                | 'contradicted'
                | 'misleading_context'
                | 'missing_evidence'
                | 'opinion_not_checkable')
            : kind === 'opinion'
              ? ('opinion_not_checkable' as const)
              : ('missing_evidence' as const);
          const safeVerdict =
            !hasSources && (baseVerdict === 'corroborated' || baseVerdict === 'contradicted')
              ? ('missing_evidence' as const)
              : baseVerdict;
          return {
            id: `cl-${Date.now()}-${idx}`,
            claimText: toCleanString(c.claimText, 'Extracted statement'),
            kind,
            verdict: safeVerdict,
            explanation: toCleanString(
              c.explanation,
              'Review the linked sources and gaps for full context.'
            ),
            sourceIds:
              kind === 'factual' && safeVerdict !== 'missing_evidence'
                ? allSourceIds.slice(0, 3)
                : [],
          };
        });

      const allowedRelationships = new Set([
        'matches',
        'conflicts',
        'missing_context',
        'unverified',
      ]);
      const rawEvidenceMap = Array.isArray(parsed?.evidenceMap) ? parsed.evidenceMap : [];
      const normalizedEvidenceMap = rawEvidenceMap
        .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
        .slice(0, 3)
        .map((m, idx) => {
          const rawRel = toCleanString(m.relationship).toLowerCase();
          const relationship = allowedRelationships.has(rawRel)
            ? (rawRel as 'matches' | 'conflicts' | 'missing_context' | 'unverified')
            : 'unverified';
          return {
            id: `em-${Date.now()}-${idx}`,
            submittedPoint: toCleanString(m.submittedPoint, 'Submitted point'),
            primarySourceFinding: toCleanString(
              m.primarySourceFinding,
              'See retrieved sources below.'
            ),
            relationship,
            sourceTitle: toCleanString(m.sourceTitle) || undefined,
          };
        });

      const rawSourceTrace = Array.isArray(parsed?.sourceTrace) ? parsed.sourceTrace : [];
      const normalizedSourceTrace = rawSourceTrace
        .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
        .slice(0, 3)
        .map((t, idx) => ({
          id: `tr-${Date.now()}-${idx}`,
          stageLabel: toCleanString(t.stageLabel, `Stage ${idx + 1}`),
          dateOrTimeframe: toCleanString(t.dateOrTimeframe, 'Recent'),
          description: toCleanString(t.description, 'Source comparison logged.'),
          sourceUrl: retrievedSources[idx]?.url,
        }));

      const titleStr = toCleanString(parsed?.title, 'Verification Check');
      const categoryStr = toCleanString(parsed?.categoryLabel, 'Live Check');
      const extractedTextStr = toCleanString(parsed?.extractedText, extractedInputContext);
      const headlineSummaryStr = toCleanString(
        parsed?.headlineSummary,
        rawText && !parsed
          ? rawText.slice(0, 320)
          : 'Evidence review finished. Review retrieved sources and gaps below.'
      );
      const whyThisMattersStr = toCleanString(
        parsed?.whyThisMatters,
        'Compare the extracted claims directly against the linked sources before trusting or sharing.'
      );
      const mediaForensicsStr =
        mode === 'image' || mode === 'document'
          ? toCleanString(
              parsed?.mediaForensicsNote,
              'Visual appearance alone never confirms authenticity. Always rely on primary source corroboration.'
            )
          : undefined;

      return {
        id: `inv-${Date.now()}`,
        title: titleStr,
        categoryLabel: categoryStr,
        isDemo: false,
        submissionMode: mode,
        submittedSummary: (text || url || fileName || extractedInputContext).slice(0, 220),
        submittedUrl,
        urlFetchNote,
        fileName,
        extractedText: extractedTextStr,
        overallStatus: safeStatus,
        headlineSummary: headlineSummaryStr,
        whyThisMatters: whyThisMattersStr,
        mediaForensicsNote: mediaForensicsStr,
        claims: normalizedClaims,
        evidenceMap: normalizedEvidenceMap,
        sourceTrace: normalizedSourceTrace,
        sources: retrievedSources,
        uncertainties,
        createdAt: new Date().toISOString(),
      };
    };

    const promise = executeTask();
    if (cacheKey) {
      inFlightRequests.set(cacheKey, promise);
    }

    let report: unknown;
    try {
      report = await promise;
    } finally {
      if (cacheKey) {
        inFlightRequests.delete(cacheKey);
      }
    }

    if (cacheKey) {
      if (investigationCache.size > 50) {
        const oldestKey = investigationCache.keys().next().value;
        if (oldestKey) investigationCache.delete(oldestKey);
      }
      investigationCache.set(cacheKey, {
        expiresAt: Date.now() + CACHE_TTL_MS,
        payload: report,
      });
    }

    res.json(report);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    if (message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
      res.status(403).json({
        error: 'Invalid or missing GEMINI_API_KEY in environment secrets.',
      });
      return;
    }
    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      res.status(429).json({
        error: extractRetryHint(message),
      });
      return;
    }
    if (isRetryableQuotaOrDemandError(err)) {
      res.status(503).json({
        error: 'The verification model is temporarily busy. Please try again in a few seconds.',
      });
      return;
    }
    res.status(500).json({ error: `Verification could not finish: ${message}` });
  }
}
