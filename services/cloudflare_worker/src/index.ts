import { parsePhoneNumberFromString } from 'libphonenumber-js/max';

interface Env {
  DB: D1Database;
  RECORDS: R2Bucket;
  JWT_HS256_SECRET: string;
  PHONE_HMAC_SECRET: string;
  LAPTOP_SYNC_TOKEN: string;
  ALLOWED_ORIGINS?: string;
  APP_ENV?: string;
}
type Role = 'operator' | 'admin';
interface Claims { sub: string; role: Role; exp: number; iat?: number; }
interface Envelope {
  version: 1;
  algorithm: 'AES-256-GCM+RSA-OAEP-256' | string;
  ciphertext: string;
  wrappedKeys: Record<string, string>;
}
interface ReserveBody { recordId: string; phoneNumber: string; encryptedEnvelope: Envelope; }
const encoder = new TextEncoder();
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}
function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
  return Uint8Array.from(atob(padded), character => character.charCodeAt(0));
}
async function verifyJwt(request: Request, env: Env): Promise<Claims | null> {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token || !env.JWT_HS256_SECRET) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const key = await crypto.subtle.importKey(
      'raw', encoder.encode(env.JWT_HS256_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'],
    );
    const signatureValid = await crypto.subtle.verify(
      'HMAC', key, decodeBase64Url(parts[2]), encoder.encode(`${parts[0]}.${parts[1]}`),
    );
    if (!signatureValid) return null;
    const header = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[0]))) as { alg?: string };
    const claims = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[1]))) as Claims;
    if (header.alg !== 'HS256' || !claims.sub || !['operator', 'admin'].includes(claims.role)) return null;
    if (!Number.isFinite(claims.exp) || claims.exp <= Math.floor(Date.now() / 1000)) return null;
    return claims;
  } catch {
    return null;
  }
}
async function fingerprintPhone(e164: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = await crypto.subtle.sign('HMAC', key, encoder.encode(e164));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
function normalizeIndianPhone(input: string): string | null {
  // Strict metadata-based validation. Local landline numbers without their STD code are rejected.
  const parsed = parsePhoneNumberFromString(input, 'IN');
  if (!parsed || parsed.country !== 'IN' || !parsed.isValid()) return null;
  const type = parsed.getType();
  if (type && !['MOBILE', 'FIXED_LINE', 'FIXED_LINE_OR_MOBILE'].includes(type)) return null;
  return parsed.number;
}
function corsHeaders(request: Request, env: Env): Headers {
  const origin = request.headers.get('Origin') || '';
  const allowlist = (env.ALLOWED_ORIGINS || '').split(',').map(item => item.trim()).filter(Boolean);
  const headers = new Headers({
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization,Content-Type,X-Laptop-Sync-Token',
    'Access-Control-Max-Age': '600',
  });
  if (allowlist.includes(origin)) headers.set('Access-Control-Allow-Origin', origin);
  return headers;
}
async function requireClaims(request: Request, env: Env, role: Role): Promise<Claims | Response> {
  const claims = await verifyJwt(request, env);
  if (!claims || (role === 'admin' && claims.role !== 'admin') || (role === 'operator' && claims.role !== 'operator')) {
    return json({ error: 'unauthorized' }, 401);
  }
  return claims;
}
function laptopAuthorized(request: Request, env: Env): boolean {
  const provided = request.headers.get('X-Laptop-Sync-Token') || '';
  return Boolean(env.LAPTOP_SYNC_TOKEN) && provided.length > 0 && provided === env.LAPTOP_SYNC_TOKEN;
}
async function reserveRecord(request: Request, env: Env, claims: Claims): Promise<Response> {
  let body: ReserveBody;
  try { body = await request.json() as ReserveBody; } catch { return json({ error: 'invalid_json' }, 400); }
  if (!body || !uuidPattern.test(body.recordId || '') || typeof body.phoneNumber !== 'string' || body.phoneNumber.length > 40) {
    return json({ error: 'invalid_request' }, 400);
  }
  const envelope = body.encryptedEnvelope;
  if (!envelope || envelope.version !== 1 || typeof envelope.ciphertext !== 'string' || envelope.ciphertext.length > 2_000_000 ||
      !envelope.wrappedKeys || Object.keys(envelope.wrappedKeys).length < 2 ||
      Object.values(envelope.wrappedKeys).some(value => typeof value !== 'string' || value.length > 8192)) {
    return json({ error: 'valid_multi_recipient_envelope_required' }, 400);
  }
  if (!env.PHONE_HMAC_SECRET || env.PHONE_HMAC_SECRET.length < 32) return json({ error: 'server_configuration_error' }, 503);
  const e164 = normalizeIndianPhone(body.phoneNumber);
  if (!e164) return json({ error: 'invalid_indian_phone_number' }, 422);
  const hmac = await fingerprintPhone(e164, env.PHONE_HMAC_SECRET);
  const now = new Date();
  const acceptedAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
  const objectKey = `records/${body.recordId}.json`;

  // D1 primary-key uniqueness is the cross-operator race-safe duplicate guard.
  try {
    await env.DB.prepare(`INSERT INTO phone_registry
      (phone_hmac, record_id, operator_id, status, r2_object_key, accepted_at, operator_access_expires_at, created_at, updated_at)
      VALUES (?, ?, ?, 'reserved', ?, ?, ?, ?, ?)`)
      .bind(hmac, body.recordId, claims.sub, objectKey, acceptedAt, expiresAt, acceptedAt, acceptedAt).run();
  } catch {
    // A retry using the same record UUID is idempotent (e.g. the first response was lost).
    try {
      const existing = await env.DB.prepare(`SELECT phone_hmac, operator_id, status, accepted_at,
        operator_access_expires_at, r2_object_key FROM phone_registry WHERE record_id=?`)
        .bind(body.recordId).first<{ phone_hmac: string; operator_id: string; status: string; accepted_at: string; operator_access_expires_at: string; r2_object_key: string | null }>();
      if (existing && existing.phone_hmac === hmac && existing.operator_id === claims.sub) {
        if (existing.status === 'reserved') {
          const existingObject = await env.RECORDS.get(existing.r2_object_key || objectKey);
          if (!existingObject) {
            await env.RECORDS.put(objectKey, JSON.stringify(envelope), {
              httpMetadata: { contentType: 'application/json', cacheControl: 'no-store' },
              customMetadata: { recordId: body.recordId, operatorId: claims.sub },
            });
          }
          await env.DB.prepare(`UPDATE phone_registry SET status='uploaded', r2_object_key=?, updated_at=? WHERE record_id=?`)
            .bind(objectKey, new Date().toISOString(), body.recordId).run();
        }
        return json({ recordId: body.recordId, status: existing.status === 'reserved' ? 'uploaded' : existing.status,
          acceptedAt: existing.accepted_at, operatorAccessExpiresAt: existing.operator_access_expires_at }, 200);
      }
      const duplicate = await env.DB.prepare(`SELECT record_id FROM phone_registry WHERE phone_hmac=?`).bind(hmac).first();
      if (duplicate) return json({ error: 'duplicate_phone_number' }, 409);
      return json({ error: 'registry_unavailable' }, 503);
    } catch {
      return json({ error: 'registry_unavailable' }, 503);
    }
  }

  try {
    await env.RECORDS.put(objectKey, JSON.stringify(envelope), {
      httpMetadata: { contentType: 'application/json', cacheControl: 'no-store' },
      customMetadata: { recordId: body.recordId, operatorId: claims.sub },
    });
    await env.DB.prepare(`UPDATE phone_registry SET status='uploaded', updated_at=? WHERE record_id=?`)
      .bind(new Date().toISOString(), body.recordId).run();
  } catch {
    // Remove any partial object and reservation, making a safe retry possible.
    try { await env.RECORDS.delete(objectKey); } catch { /* orphan sweep handles failures */ }
    try { await env.DB.prepare(`DELETE FROM phone_registry WHERE record_id=? AND status='reserved'`).bind(body.recordId).run(); } catch { /* reconciliation required */ }
    return json({ error: 'encrypted_upload_failed_retry_same_record_id' }, 503);
  }
  return json({ recordId: body.recordId, status: 'uploaded', acceptedAt, operatorAccessExpiresAt: expiresAt }, 201);
}
async function getOperatorRecent(env: Env, claims: Claims): Promise<Response> {
  const now = new Date().toISOString();
  const rows = await env.DB.prepare(`SELECT record_id, r2_object_key, accepted_at, operator_access_expires_at
    FROM phone_registry
    WHERE operator_id=? AND status IN ('uploaded','committed')
      AND operator_access_expires_at > ? AND r2_object_key IS NOT NULL
    ORDER BY accepted_at DESC LIMIT 200`).bind(claims.sub, now).all<{
      record_id: string; r2_object_key: string; accepted_at: string; operator_access_expires_at: string;
    }>();
  const items = [];
  for (const row of rows.results || []) {
    const object = await env.RECORDS.get(row.r2_object_key);
    if (object) items.push({
      recordId: row.record_id, acceptedAt: row.accepted_at,
      expiresAt: row.operator_access_expires_at, encryptedEnvelope: await object.json(),
    });
  }
  return json({ items });
}
async function getLaptopPending(env: Env): Promise<Response> {
  const rows = await env.DB.prepare(`SELECT record_id, r2_object_key, operator_id, accepted_at, operator_access_expires_at
    FROM phone_registry WHERE status='uploaded' AND laptop_acknowledged_at IS NULL
    ORDER BY created_at LIMIT 100`).all<{
      record_id: string; r2_object_key: string; operator_id: string;
      accepted_at: string; operator_access_expires_at: string;
    }>();
  const items = [];
  for (const row of rows.results || []) {
    const object = await env.RECORDS.get(row.r2_object_key);
    if (object) items.push({
      recordId: row.record_id, operatorId: row.operator_id, acceptedAt: row.accepted_at,
      operatorAccessExpiresAt: row.operator_access_expires_at, encryptedEnvelope: await object.json(),
    });
  }
  return json({ items });
}
async function acknowledgeLaptop(request: Request, env: Env): Promise<Response> {
  let body: { recordIds?: string[] };
  try { body = await request.json() as { recordIds?: string[] }; } catch { return json({ error: 'invalid_json' }, 400); }
  const ids = [...new Set((body.recordIds || []).filter(id => uuidPattern.test(id)))].slice(0, 100);
  const now = new Date().toISOString();
  let acknowledged = 0;
  for (const id of ids) {
    const row = await env.DB.prepare(`SELECT r2_object_key, operator_access_expires_at
      FROM phone_registry WHERE record_id=?`).bind(id).first<{ r2_object_key: string | null; operator_access_expires_at: string }>();
    if (!row) continue;
    await env.DB.prepare(`UPDATE phone_registry SET laptop_acknowledged_at=?, status='committed', updated_at=? WHERE record_id=?`)
      .bind(now, now, id).run();
    if (row.operator_access_expires_at <= now && row.r2_object_key) {
      await env.RECORDS.delete(row.r2_object_key);
      await env.DB.prepare(`UPDATE phone_registry SET r2_object_key=NULL, updated_at=? WHERE record_id=?`).bind(now, id).run();
    }
    acknowledged++;
  }
  return json({ acknowledged });
}
async function cleanupExpired(env: Env): Promise<Response> {
  const now = new Date().toISOString();
  const rows = await env.DB.prepare(`SELECT record_id, r2_object_key FROM phone_registry
    WHERE laptop_acknowledged_at IS NOT NULL AND operator_access_expires_at <= ? AND r2_object_key IS NOT NULL LIMIT 500`)
    .bind(now).all<{ record_id: string; r2_object_key: string }>();
  for (const row of rows.results || []) {
    await env.RECORDS.delete(row.r2_object_key);
    await env.DB.prepare(`UPDATE phone_registry SET r2_object_key=NULL, updated_at=? WHERE record_id=?`).bind(now, row.record_id).run();
  }
  return json({ cleaned: rows.results?.length || 0 });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const headers = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const url = new URL(request.url);
    let response: Response;
    try {
      if (url.pathname === '/health' && request.method === 'GET') {
        response = json({ ok: true, service: 'field-survey-api', environment: env.APP_ENV || 'unknown' });
      } else if (url.pathname === '/v1/records' && request.method === 'POST') {
        const claims = await requireClaims(request, env, 'operator');
        response = claims instanceof Response ? claims : await reserveRecord(request, env, claims);
      } else if (url.pathname === '/v1/operator/recent-records' && request.method === 'GET') {
        const claims = await requireClaims(request, env, 'operator');
        response = claims instanceof Response ? claims : await getOperatorRecent(env, claims);
      } else if (url.pathname === '/internal/sync/pending' && request.method === 'GET') {
        response = laptopAuthorized(request, env) ? await getLaptopPending(env) : json({ error: 'unauthorized' }, 401);
      } else if (url.pathname === '/internal/sync/ack' && request.method === 'POST') {
        response = laptopAuthorized(request, env) ? await acknowledgeLaptop(request, env) : json({ error: 'unauthorized' }, 401);
      } else if (url.pathname === '/internal/cleanup' && request.method === 'POST') {
        response = laptopAuthorized(request, env) ? await cleanupExpired(env) : json({ error: 'unauthorized' }, 401);
      } else {
        response = json({ error: 'not_found' }, 404);
      }
    } catch {
      // Do not include request bodies, phone numbers, tokens or R2 payloads in logs.
      response = json({ error: 'internal_error' }, 500);
    }
    headers.forEach((value, key) => response.headers.set(key, value));
    return response;
  },
};
