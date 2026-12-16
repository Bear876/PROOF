import type { IncomingMessage, ServerResponse } from 'http';
import { handleInvestigate, type ProofRequest, type ProofResponse } from '../../lib/proofService.js';

const MAX_BODY_BYTES = 12 * 1024 * 1024;

type VercelLikeReq = IncomingMessage & {
  body?: unknown;
};

type VercelLikeRes = ServerResponse & {
  status?: (code: number) => VercelLikeRes;
  json?: (payload: unknown) => void;
};

function createProofResponse(res: VercelLikeRes): ProofResponse {
  const adapter: ProofResponse = {
    status(code: number) {
      res.statusCode = code;
      return adapter;
    },
    json(payload: unknown) {
      if (!res.headersSent) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      if (!res.writableEnded) {
        res.end(JSON.stringify(payload));
      }
      return adapter;
    },
  };
  return adapter;
}

async function readJsonBody(req: VercelLikeReq): Promise<unknown> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      const trimmed = req.body.trim();
      return trimmed ? JSON.parse(trimmed) : {};
    }
    if (Buffer.isBuffer(req.body)) {
      const text = req.body.toString('utf8').trim();
      return text ? JSON.parse(text) : {};
    }
    return req.body;
  }

  if (req.readableEnded) {
    return {};
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(new Error('Request payload exceeds the 12 MB limit.'));
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON request body.'));
      }
    });

    req.on('error', (err) => {
      reject(err);
    });
  });
}

export default async function handler(req: VercelLikeReq, res: VercelLikeRes) {
  const proofRes = createProofResponse(res);

  try {
    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    if (req.method !== 'POST') {
      proofRes.status(405).json({ error: 'Method not allowed. Use POST.' });
      return;
    }

    const parsedBody = await readJsonBody(req);
    const proofReq: ProofRequest = {
      method: req.method,
      body: parsedBody,
    };

    await handleInvestigate(proofReq, proofRes);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    if (!res.writableEnded) {
      const statusCode =
        message.includes('limit') ? 413 : message.includes('Invalid JSON') ? 400 : 500;
      proofRes.status(statusCode).json({ error: `Verification service error: ${message}` });
    }
  }
}
