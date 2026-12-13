const origins = new Set([
  'https://emoticonphoto.com',
  'https://preview.emoticon-photostudio.pages.dev'
]);
const topics = new Set(['개선 제안', '오류 제보', '좋았어요']);
const maxBytes = 2048;
const retention = 90 * 86400;

function reply(status) {
  const headers = {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'"
  };
  if (status === 405) headers.Allow = 'POST';
  return Response.json({ ok: status === 201 }, { status, headers });
}

// Keep even chunked requests bounded before decoding JSON.
async function readBody(request) {
  const bytes = new Uint8Array(maxBytes);
  let length = 0;
  for await (const part of request.body) {
    if (length + part.length > maxBytes) return null;
    bytes.set(part, length);
    length += part.length;
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, length)));
}

// Best-effort burst control per worker. No address is written to the inbox.
const recent = new Map();
let salt;
async function tooFrequent(address) {
  salt ??= crypto.randomUUID();
  const bytes = new TextEncoder().encode(salt + address);
  const fingerprint = await crypto.subtle.digest('SHA-256', bytes);
  const key = new DataView(fingerprint).getBigUint64(0);
  const now = Date.now();
  for (const [oldKey, limit] of recent) {
    if (limit.until > now) break;
    recent.delete(oldKey);
  }
  const limit = recent.get(key);
  if (limit) return ++limit.count > 4;
  if (recent.size >= 1024) return true;
  recent.set(key, { until: now + 60000, count: 1 });
  return false;
}

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return reply(405);
  const url = new URL(request.url);
  if (!origins.has(url.origin) || request.headers.get('Origin') !== url.origin) return reply(403);
  if (url.search || url.pathname !== '/api/feedback') return reply(400);
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get('Content-Type'))) return reply(415);
  if (Number(request.headers.get('Content-Length')) > maxBytes) return reply(413);

  let data;
  try {
    data = await readBody(request);
  } catch {
    return reply(400);
  }
  if (!data || Object.keys(data).length !== 2 || !topics.has(data.topic) ||
      typeof data.message !== 'string' || data.message.length > 180 ||
      !data.message.trim() || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ud800-\udfff]/u.test(data.message)) return reply(400);
  if (await tooFrequent(request.headers.get('CF-Connecting-IP'))) return reply(429);

  const createdAt = new Date().toISOString();
  // Older open tabs and offline copies only showed the original KV notice.
  const options = { expirationTtl: retention };
  if (request.headers.get('X-Feedback-Notice') === 'email-v1') {
    options.metadata = { notice: 'email-v1' };
  }
  try {
    await env.FEEDBACK.put('feedback:' + createdAt + ':' + crypto.randomUUID(),
      JSON.stringify({ createdAt, topic: data.topic, message: data.message.trim() }),
      options);
  } catch {
    return reply(503);
  }
  return reply(201);
}
