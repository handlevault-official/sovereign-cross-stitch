import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const STANDARD_BOOKLET_SHEETS = 9;
const PER_SHEET_PRICE_USD = 2.49;
const BUNDLE_PRICE_USD = 22.41; // ~₱1,299 PHP equivalent
const KOFI_PROFILE_URL = 'https://ko-fi.com/handlevaultofficial';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const ORDERS_FILE = path.resolve(DATA_DIR, 'kofi-orders.json');
const CREATOR_AUTH_FILE = path.resolve(DATA_DIR, 'creator-auth.json');

if (
  !ORDERS_FILE.startsWith(DATA_DIR + path.sep) ||
  !CREATOR_AUTH_FILE.startsWith(DATA_DIR + path.sep)
) {
  throw new Error('Unsafe storage path configuration');
}

interface KofiOrderRecord {
  unlockCode: string;
  kofiTransactionId: string;
  messageId: string;
  email: string;
  fromName: string;
  amountUsd: number;
  currency: string;
  unlockAll: boolean;
  sheets: number[];
  source: 'kofi-webhook' | 'creator-manual';
  createdAt: string;
}

interface CreatorAuthRecord {
  salt: string;
  hash: string;
  claimedAt: string;
}

interface KofiWebhookData {
  verification_token?: unknown;
  message_id?: unknown;
  timestamp?: unknown;
  type?: unknown;
  from_name?: unknown;
  message?: unknown;
  amount?: unknown;
  email?: unknown;
  currency?: unknown;
  kofi_transaction_id?: unknown;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function atomicWriteJson(targetFile: string, data: unknown): void {
  ensureDataDir();
  if (!targetFile.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Unsafe target file path');
  }
  const tmpFile = path.resolve(
    DATA_DIR,
    `${path.basename(targetFile)}.${crypto.randomBytes(6).toString('hex')}.tmp`
  );
  if (!tmpFile.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Unsafe temporary file path');
  }
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, targetFile);
}

function loadOrdersFromDisk(): KofiOrderRecord[] {
  try {
    if (!fs.existsSync(ORDERS_FILE)) return [];
    const raw = fs.readFileSync(ORDERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as KofiOrderRecord[]) : [];
  } catch {
    return [];
  }
}

function loadCreatorAuthFromDisk(): CreatorAuthRecord | null {
  try {
    if (!fs.existsSync(CREATOR_AUTH_FILE)) return null;
    const raw = fs.readFileSync(CREATOR_AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw) as CreatorAuthRecord;
    if (parsed && typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

const orders: KofiOrderRecord[] = loadOrdersFromDisk();

// Active in-memory Bearer sessions for authenticated creator actions
const creatorSessions = new Map<string, number>();
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function constantTimeStringMatch(expected: string, provided: string): boolean {
  const hashA = crypto.createHash('sha256').update(expected).digest();
  const hashB = crypto.createHash('sha256').update(provided).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashPasscode(passcode: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPasscodeRecord(passcode: string, record: CreatorAuthRecord): boolean {
  const derived = crypto.scryptSync(passcode, record.salt, 64);
  const stored = Buffer.from(record.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function generateUnlockCode(): string {
  const p1 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const p2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const p3 = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `KOFI-${p1}-${p2}-${p3}`;
}

function parseSheetsFromMessage(message: string, paidSheetSlots: number): number[] {
  const explicitMatches: number[] = [];
  const tagMatch =
    message.match(/\[SHEETS?:([0-9,\s]+)\]/i) || message.match(/sheets?\s*[:#]?\s*([0-9,\s]+)/i);
  if (tagMatch && tagMatch[1]) {
    for (const part of tagMatch[1].split(/[,\s]+/)) {
      const n = Number.parseInt(part.trim(), 10);
      if (Number.isInteger(n) && n >= 1 && n <= STANDARD_BOOKLET_SHEETS && !explicitMatches.includes(n)) {
        explicitMatches.push(n);
      }
    }
  }

  if (explicitMatches.length > 0) {
    return explicitMatches.slice(0, paidSheetSlots).sort((a, b) => a - b);
  }

  const defaults: number[] = [];
  for (let i = 1; i <= Math.min(STANDARD_BOOKLET_SHEETS, paidSheetSlots); i++) {
    defaults.push(i);
  }
  return defaults;
}

function aggregateBuyerEntitlement(order: KofiOrderRecord): {
  unlockAll: boolean;
  sheets: number[];
} {
  if (!order.email) {
    return { unlockAll: order.unlockAll, sheets: order.sheets };
  }
  const sameBuyerOrders = orders.filter((o) => o.email === order.email);
  const sheetSet = new Set<number>();
  let unlockAll = false;
  for (const item of sameBuyerOrders) {
    if (item.unlockAll) unlockAll = true;
    for (const s of item.sheets) sheetSet.add(s);
  }
  const sheets = Array.from(sheetSet).sort((a, b) => a - b);
  if (sheets.length >= STANDARD_BOOKLET_SHEETS) unlockAll = true;
  return { unlockAll, sheets };
}

// Per-IP sliding window rate limiter
const rateBuckets = new Map<string, number[]>();
function isRateLimited(ip: string, limit = 15, windowMs = 60_000): boolean {
  const now = Date.now();
  const prev = rateBuckets.get(ip) ?? [];
  const fresh = prev.filter((ts) => now - ts < windowMs);
  if (fresh.length >= limit) {
    rateBuckets.set(ip, fresh);
    return true;
  }
  fresh.push(now);
  rateBuckets.set(ip, fresh);
  return false;
}

function normalizeEmail(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function normalizeName(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function normalizeCode(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toUpperCase() : '';
}

function requireCreatorAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Creator authentication required.' });
    return;
  }
  const expiresAt = creatorSessions.get(token);
  if (!expiresAt || expiresAt < Date.now()) {
    creatorSessions.delete(token);
    res.status(401).json({ error: 'Creator session expired. Please sign in again.' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = (process.env.ALLOWED_ORIGIN || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));

  // Public non-secret Ko-fi integration status
  app.get('/api/kofi/status', (_req, res) => {
    const verificationTokenConfigured = Boolean(
      process.env.KOFI_VERIFICATION_TOKEN && process.env.KOFI_VERIFICATION_TOKEN.trim().length > 0
    );
    res.json({
      webhookConfigured: verificationTokenConfigured,
      webhookPath: '/api/kofi-webhook',
      kofiProfileUrl: KOFI_PROFILE_URL,
      perSheetUsd: PER_SHEET_PRICE_USD,
      bundleUsd: BUNDLE_PRICE_USD,
      totalStandardSheets: STANDARD_BOOKLET_SHEETS,
    });
  });

  // ======================================================
  // CREATOR PORTAL AUTH & MANUAL CODE ISSUANCE
  // ======================================================
  app.get('/api/creator/status', (_req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const savedAuth = loadCreatorAuthFromDisk();
    res.json({
      requiresInitialSetup: !envPasscode && !savedAuth,
      envPasscodeConfigured: Boolean(envPasscode),
    });
  });

  // First-run one-time creator passcode bootstrap when ADMIN_PASSCODE is unset
  app.post('/api/creator/setup', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(`creator-setup:${clientIp}`, 10)) {
      res.status(429).json({ error: 'Too many requests. Please wait a minute.' });
      return;
    }

    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode) {
      res.status(409).json({ error: 'ADMIN_PASSCODE is already configured in environment secrets.' });
      return;
    }

    if (loadCreatorAuthFromDisk()) {
      res.status(409).json({ error: 'Creator passcode has already been claimed.' });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 6 || passcode.length > 128) {
      res.status(400).json({ error: 'Passcode must be between 6 and 128 characters.' });
      return;
    }

    const hashed = hashPasscode(passcode);
    atomicWriteJson(CREATOR_AUTH_FILE, {
      salt: hashed.salt,
      hash: hashed.hash,
      claimedAt: new Date().toISOString(),
    });

    const token = crypto.randomBytes(32).toString('hex');
    creatorSessions.set(token, Date.now() + SESSION_TTL_MS);
    res.status(201).json({ token });
  });

  app.post('/api/creator/login', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(`creator-login:${clientIp}`, 10)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a minute.' });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode) {
      res.status(400).json({ error: 'Passcode is required.' });
      return;
    }

    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode) {
      if (!constantTimeStringMatch(envPasscode, passcode)) {
        res.status(401).json({ error: 'Invalid creator passcode.' });
        return;
      }
    } else {
      const savedAuth = loadCreatorAuthFromDisk();
      if (!savedAuth) {
        res.status(409).json({ error: 'Creator passcode has not been set up yet.' });
        return;
      }
      if (!verifyPasscodeRecord(passcode, savedAuth)) {
        res.status(401).json({ error: 'Invalid creator passcode.' });
        return;
      }
    }

    const token = crypto.randomBytes(32).toString('hex');
    creatorSessions.set(token, Date.now() + SESSION_TTL_MS);
    res.json({ token });
  });

  app.post('/api/creator/logout', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (token) creatorSessions.delete(token);
    res.json({ ok: true });
  });

  app.get('/api/creator/orders', requireCreatorAuth, (_req, res) => {
    res.json({
      orders: orders.map((o) => ({
        unlockCode: o.unlockCode,
        kofiTransactionId: o.kofiTransactionId,
        email: o.email,
        fromName: o.fromName,
        amountUsd: o.amountUsd,
        unlockAll: o.unlockAll,
        sheets: o.sheets,
        source: o.source || 'kofi-webhook',
        createdAt: o.createdAt,
      })),
    });
  });

  app.post('/api/creator/issue-code', requireCreatorAuth, (req, res) => {
    const fromNameRaw = typeof req.body?.fromName === 'string' ? req.body.fromName.trim() : '';
    const fromName = fromNameRaw ? fromNameRaw.slice(0, 80) : 'Manual Buyer';
    const email = normalizeEmail(req.body?.email);
    const unlockAll = Boolean(req.body?.unlockAll);

    let sheets: number[] = [];
    if (unlockAll) {
      sheets = Array.from({ length: STANDARD_BOOKLET_SHEETS }, (_, i) => i + 1);
    } else if (Array.isArray(req.body?.sheets)) {
      const unique = new Set<number>();
      for (const s of req.body.sheets) {
        const n = Number(s);
        if (Number.isInteger(n) && n >= 1 && n <= STANDARD_BOOKLET_SHEETS) {
          unique.add(n);
        }
      }
      sheets = Array.from(unique).sort((a, b) => a - b);
    }

    if (!unlockAll && sheets.length === 0) {
      res.status(400).json({ error: 'Select at least one sheet (1–9) or enable Unlock All.' });
      return;
    }

    const computedUsd = unlockAll
      ? BUNDLE_PRICE_USD
      : Number((sheets.length * PER_SHEET_PRICE_USD).toFixed(2));
    const txId =
      typeof req.body?.transactionId === 'string' && req.body.transactionId.trim()
        ? req.body.transactionId.trim().slice(0, 80)
        : `MANUAL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    const record: KofiOrderRecord = {
      unlockCode: generateUnlockCode(),
      kofiTransactionId: txId,
      messageId: txId,
      email,
      fromName,
      amountUsd: computedUsd,
      currency: 'USD',
      unlockAll: unlockAll || sheets.length >= STANDARD_BOOKLET_SHEETS,
      sheets,
      source: 'creator-manual',
      createdAt: new Date().toISOString(),
    };

    orders.unshift(record);
    atomicWriteJson(ORDERS_FILE, orders);

    res.status(201).json({
      order: {
        unlockCode: record.unlockCode,
        kofiTransactionId: record.kofiTransactionId,
        email: record.email,
        fromName: record.fromName,
        amountUsd: record.amountUsd,
        unlockAll: record.unlockAll,
        sheets: record.sheets,
        source: record.source,
        createdAt: record.createdAt,
      },
    });
  });

  // ======================================================
  // OFFICIAL KO-FI WEBHOOK & BUYER CODE ENDPOINTS
  // ======================================================
  app.post('/api/kofi-webhook', (req, res) => {
    const expectedToken = (process.env.KOFI_VERIFICATION_TOKEN || '').trim();
    if (!expectedToken) {
      res.status(503).json({ error: 'KOFI_VERIFICATION_TOKEN is not configured on the server.' });
      return;
    }

    let payload: KofiWebhookData | null = null;
    try {
      if (req.body && typeof req.body.data === 'string') {
        payload = JSON.parse(req.body.data) as KofiWebhookData;
      } else if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
        payload = req.body as KofiWebhookData;
      }
    } catch {
      res.status(400).json({ error: 'Malformed Ko-fi webhook payload.' });
      return;
    }

    if (!payload || typeof payload.verification_token !== 'string') {
      res.status(401).json({ error: 'Missing Ko-fi verification token.' });
      return;
    }

    if (!constantTimeStringMatch(expectedToken, payload.verification_token.trim())) {
      res.status(401).json({ error: 'Invalid Ko-fi verification token.' });
      return;
    }

    const txId =
      typeof payload.kofi_transaction_id === 'string' && payload.kofi_transaction_id.trim()
        ? payload.kofi_transaction_id.trim()
        : typeof payload.message_id === 'string' && payload.message_id.trim()
        ? payload.message_id.trim()
        : crypto.randomUUID();

    const existing = orders.find((o) => o.kofiTransactionId === txId);
    if (existing) {
      res.status(200).json({ received: true, unlockCode: existing.unlockCode });
      return;
    }

    const amountParsed = Number.parseFloat(String(payload.amount ?? '0'));
    const amountUsd = Number.isFinite(amountParsed) ? Math.max(0, amountParsed) : 0;
    const currency = typeof payload.currency === 'string' ? payload.currency.toUpperCase() : 'USD';
    const message = typeof payload.message === 'string' ? payload.message : '';

    if (amountUsd < PER_SHEET_PRICE_USD - 0.05) {
      res.status(200).json({ received: true, ignored: 'Amount below minimum single-sheet unlock price' });
      return;
    }

    const unlockAll = amountUsd >= BUNDLE_PRICE_USD - 0.05;
    const paidSheetSlots = unlockAll
      ? STANDARD_BOOKLET_SHEETS
      : Math.max(1, Math.min(STANDARD_BOOKLET_SHEETS, Math.floor((amountUsd + 0.05) / PER_SHEET_PRICE_USD)));

    const sheets = unlockAll
      ? Array.from({ length: STANDARD_BOOKLET_SHEETS }, (_, i) => i + 1)
      : parseSheetsFromMessage(message, paidSheetSlots);

    const record: KofiOrderRecord = {
      unlockCode: generateUnlockCode(),
      kofiTransactionId: txId,
      messageId: typeof payload.message_id === 'string' ? payload.message_id : txId,
      email: normalizeEmail(payload.email),
      fromName: typeof payload.from_name === 'string' ? payload.from_name.trim().slice(0, 80) : 'Supporter',
      amountUsd,
      currency,
      unlockAll,
      sheets,
      source: 'kofi-webhook',
      createdAt:
        typeof payload.timestamp === 'string' && payload.timestamp.trim()
          ? payload.timestamp
          : new Date().toISOString(),
    };

    orders.unshift(record);
    atomicWriteJson(ORDERS_FILE, orders);

    res.status(200).json({
      received: true,
      unlockCode: record.unlockCode,
      unlockAll: record.unlockAll,
      sheets: record.sheets,
    });
  });

  app.post('/api/kofi/request-code', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(`request-code:${clientIp}`, 15)) {
      res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
      return;
    }

    const email = normalizeEmail(req.body?.email);
    const fromName = normalizeName(req.body?.fromName);
    const txId = typeof req.body?.transactionId === 'string' ? req.body.transactionId.trim() : '';

    if (!txId && (!email || !fromName)) {
      res.status(400).json({
        error: 'Enter your Ko-fi Transaction ID, OR both your Ko-fi Email and Display Name.',
      });
      return;
    }

    const matched = txId
      ? orders.find((o) => o.kofiTransactionId.toLowerCase() === txId.toLowerCase())
      : orders.find(
          (o) => o.email && o.email === email && o.fromName.toLowerCase() === fromName
        );

    if (!matched) {
      res.status(404).json({
        found: false,
        error: 'No confirmed payment matched yet. Verify your details or wait for Ko-fi confirmation.',
      });
      return;
    }

    const entitlement = aggregateBuyerEntitlement(matched);
    res.json({
      found: true,
      unlockCode: matched.unlockCode,
      unlockAll: entitlement.unlockAll,
      sheets: entitlement.sheets,
      amountUsd: matched.amountUsd,
      createdAt: matched.createdAt,
    });
  });

  app.post('/api/kofi/verify-code', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(`verify-code:${clientIp}`, 15)) {
      res.status(429).json({ error: 'Too many verification attempts. Please wait a minute.' });
      return;
    }

    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!rawCode) {
      res.status(400).json({ valid: false, error: 'Unlock code or Ko-fi transaction ID is required.' });
      return;
    }

    const upperCode = normalizeCode(rawCode);
    const matched = orders.find(
      (o) =>
        o.unlockCode.toUpperCase() === upperCode ||
        o.kofiTransactionId.toLowerCase() === rawCode.toLowerCase()
    );

    if (!matched) {
      res.status(404).json({
        valid: false,
        error: 'Invalid or unrecognized Ko-fi unlock code.',
      });
      return;
    }

    const entitlement = aggregateBuyerEntitlement(matched);
    res.json({
      valid: true,
      unlockCode: matched.unlockCode,
      unlockAll: entitlement.unlockAll,
      sheets: entitlement.sheets,
      amountUsd: matched.amountUsd,
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sovereign Cross Stitch server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
