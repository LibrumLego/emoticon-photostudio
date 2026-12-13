import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequest } from '../functions/api/feedback.js';

const home = 'https://emoticonphoto.com';
const example = { topic: '오류 제보', message: '  전송 확인 🐰\n다음 줄  ' };

test('운영 피드백은 미리보기·개발 보관함과 분리해요', () => {
  const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url)));
  const inbox = config => config.kv_namespaces.find(entry => entry.binding === 'FEEDBACK').id;
  const production = inbox(config.env.production);
  assert.ok(production);
  assert.notEqual(production, inbox(config.env.preview));
  assert.notEqual(production, inbox(config));
});

function submit({ origin = home, host = home, ip = '192.0.2.1', method = 'POST',
  type = 'application/json', path = '/api/feedback', data = example, raw, put, notice = '' } = {}) {
  const request = new Request(host + path, {
    method, headers: { Origin: origin, 'Content-Type': type, 'CF-Connecting-IP': ip, 'X-Feedback-Notice': notice },
    body: method === 'POST' ? raw ?? JSON.stringify(data) : undefined
  });
  return onRequest({ request, env: { FEEDBACK: { put } } });
}

test('피드백 전용 경로만 함수로 연결하고 공개 조회를 막아요', async () => {
  const routes = JSON.parse(readFileSync(new URL('../_routes.json', import.meta.url)));
  assert.deepEqual(routes.include, ['/api/feedback']);
  for (const method of ['GET', 'OPTIONS', 'HEAD', 'DELETE']) {
    const res = await submit({ method });
    assert.equal(res.status, 405);
    assert.equal(res.headers.get('Allow'), 'POST');
    assert.equal(res.headers.get('Cache-Control'), 'no-store');
  }
});

test('메일 안내를 포함한 버전만 발송 대상으로 표시해요', async () => {
  for (const notice of ['email-v1', '', 'unknown']) {
    const writes = [];
    const res = await submit({ notice, ip: '192.0.2.5', put: (...args) => writes.push(args) });
    assert.equal(res.status, 201);
    assert.deepEqual(writes[0][2].metadata, notice === 'email-v1' ? { notice } : undefined);
    assert.equal(writes[0][2].expirationTtl, 90 * 86400);
  }
});

test('같은 출처의 JSON에서 주제와 1~180자 글만 받아요', async () => {
  const writes = [];
  for (const [options, status] of [
    [{ origin: 'https://example.org' }, 403],
    [{ origin: 'https://example.org', host: 'https://example.org' }, 403],
    [{ origin: 'null' }, 403], [{ type: 'text/plain' }, 415],
    [{ path: '/api/feedback?anything' }, 400], [{ raw: '{' }, 400],
    [{ raw: ' '.repeat(2048) + JSON.stringify(example) }, 400],
    [{ data: { ...example, filename: 'something.png' } }, 400],
    [{ data: { ...example, topic: 'other' } }, 400],
    ...['', '  \n', '\x00', '\ud800', '가'.repeat(181), 1, [], null].map(message =>
      [{ data: { ...example, message } }, 400])
  ]) {
    const res = await submit({ ...options, put: (...args) => writes.push(args) });
    assert.equal(res.status, status);
    assert.deepEqual(await res.json(), { ok: false });
  }
  assert.equal(writes.length, 0);
});

test('비공개 저장에 성공해야 접수하며 주제·글·시각만 90일간 보관해요', async () => {
  const writes = [];
  const preview = 'https://preview.emoticon-photostudio.pages.dev';
  for (const [origin, data] of [[home, example], [preview, { topic: '좋았어요', message: '별' }],
    [home, { topic: '개선 제안', message: '가'.repeat(180) }]]) {
    const res = await submit({ ip: '192.0.2.2', origin, host: origin, data, put: (...args) => writes.push(args) });
    assert.equal(res.status, 201);
    assert.deepEqual(await res.json(), { ok: true });
    const [key, body, opts] = writes.at(-1);
    const actual = JSON.parse(body);
    assert.ok(key.startsWith('feedback:' + actual.createdAt + ':'));
    assert.equal(new Date(actual.createdAt).toISOString(), actual.createdAt);
    assert.deepEqual(actual, { createdAt: actual.createdAt, topic: data.topic, message: data.message.trim() });
    assert.deepEqual(opts, { expirationTtl: 90 * 86400 });
  }
  assert.equal(new Set(writes.map(([key]) => key)).size, 3);
  const failed = await submit({ put: async () => { throw new Error('private'); } });
  assert.equal(failed.status, 503);
  assert.deepEqual(await failed.json(), { ok: false });
});

test('한 주소에서 짧은 시간에 다섯 번 보내면 마지막 접수를 제한해요', async () => {
  let count = 0;
  const send = ip => submit({ ip, put: () => count++ });
  for (let i = 0; i < 5; i++) {
    assert.equal((await send('192.0.2.3')).status, i < 4 ? 201 : 429);
  }
  assert.equal((await send('192.0.2.4')).status, 201);
  assert.equal(count, 5);
});
