import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../.github/feedback-alerts/worker.js';

const now = Date.parse('2026-12-13T00:05:00Z');
test('공개 주소 없이 운영 보관함만 10분마다 확인하고 알림 기록은 분리해요', () => {
  const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
  const site = read('../wrangler.jsonc');
  const config = read('../.github/feedback-alerts/wrangler.jsonc');
  const id = (where, name) => where.kv_namespaces.find(k => k.binding === name).id;
  assert.equal(id(config, 'INBOX'), id(site.env.production, 'FEEDBACK'));
  assert.notEqual(id(config, 'ALERTS'), id(config, 'INBOX'));
  assert.notEqual(id(config, 'ALERTS'), id(site.env.preview, 'FEEDBACK'));
  assert.equal(config.workers_dev, false);
  assert.equal(config.preview_urls, false);
  assert.deepEqual(config.triggers.crons, ['*/10 * * * *']);
});

const key = (offset, id) => 'feedback:' + new Date(now + offset).toISOString() + ':00000000-0000-4000-a000-' + String(id).padStart(12, '0');
function fixture(keys = [], records = new Map()) {
  let sent = null;
  const emails = [];
  const env = {
    OWNER_EMAIL: 'owner@example.org',
    INBOX: {
      async list({ prefix, cursor }) {
        const matches = keys.filter(k => k.startsWith(prefix));
        const start = Number(cursor ?? 0);
        return {
          keys: matches.slice(start, start + 1).map(name => ({
            name, metadata: records.has(name) ? { notice: 'email-v1' } : undefined
          })),
          cursor: String(start + 1),
          list_complete: start + 1 >= matches.length
        };
      },
      async get(names, type) {
        assert.equal(type, 'json');
        assert.ok(names.length && names.length <= 50);
        assert.ok(names.every(name => records.has(name)));
        return new Map(names.map(name => [name, records.get(name)]));
      }
    },
    ALERTS: {
      async get(k, type) {
        assert.equal(k, 'sent-v1');
        assert.equal(type, 'json');
        return JSON.parse(sent);
      },
      async put(k, value, options) {
        assert.equal(k, 'sent-v1');
        assert.equal(options.expirationTtl, 172800);
        sent = value;
      }
    },
    MAIL: { async send(email) { emails.push(email); } }
  };
  return { env, emails, run: (scheduledTime = now) => worker.scheduled({ scheduledTime }, env) };
}

test('새 접수가 없거나 잘못된 키만 있으면 메일을 보내지 않아요', async () => {
  const f = fixture(['feedback:2026-12-13Tinvalid', key(-86400001, 1)]);
  await f.run();
  assert.deepEqual(f.emails, []);
  assert.equal(worker.fetch, undefined);
});

test('자정 전후의 이전 버전 의견은 본문과 키 없이 알리고 중복을 막아요', async () => {
  const keys = [key(-360000, 1), key(-5000, 2), key(-5000, 3)];
  const f = fixture(keys);
  await f.run();
  await f.run(now + 300000);
  assert.equal(f.emails.length, 1);
  const [message] = f.emails;
  assert.equal(message.to, f.env.OWNER_EMAIL);
  assert.match(message.subject, /3건/);
  assert.match(message.text, /2026-12-13 09:04/);
  assert.match(message.text, /photo-feedback/);
  assert.doesNotMatch(JSON.stringify(message), /feedback:|00000000-/);
  keys.push(key(-60000, 4));
  await f.run(now + 600000);
  assert.equal(f.emails.length, 2);
  assert.match(f.emails[1].subject, /1건/);
});

test('새 의견의 주제와 본문은 운영자에게만 일반 텍스트로 보내고 누락된 값은 재시도해요', async () => {
  const first = key(-30000, 1), second = key(-20000, 2), third = key(-10000, 3);
  const records = new Map([
    [first, { createdAt: first.slice(9, 33), topic: '개선 제안', message: '줄바꿈 🐰\r\nBcc: test@example.org\n<b>문자</b>' }],
    [second, null],
    [third, { createdAt: third.slice(9, 33), topic: '오류 제보', message: '가'.repeat(180) }]
  ]);
  const f = fixture([first, second, third], records);
  await f.run();
  const [mail] = f.emails;
  assert.deepEqual(Object.keys(mail).sort(), ['from','subject','text','to']);
  assert.equal(mail.to, f.env.OWNER_EMAIL);
  assert.equal(mail.from.email, 'feedback@emoticonphoto.com');
  assert.match(mail.subject, /2건/);
  assert.doesNotMatch(mail.subject, /Bcc|줄바꿈/);
  assert.ok(mail.text.includes('개선 제안 · 2026-12-13 09:04\n│ 줄바꿈 🐰\n│ Bcc: test@example.org\n│ <b>문자</b>'));
  assert.ok(mail.text.includes('가'.repeat(180)));
  assert.doesNotMatch(mail.text, /00000000-/);
  records.set(second, { createdAt: second.slice(9, 33), topic: '좋았어요', message: '감사합니다' });
  await f.run(now + 300000);
  assert.match(f.emails[1].text, /감사합니다/);
  assert.doesNotMatch(f.emails[1].text, /줄바꿈|오류 제보/);
  await f.run(now + 600000);
  assert.equal(f.emails.length, 2);
});

test('메일 전송이 실패하면 접수 내역은 그대로 두고 다음 주기에 다시 보내요', async () => {
  const f = fixture([key(-1000, 1)]);
  const send = f.env.MAIL.send;
  f.env.MAIL.send = async () => { throw new Error('offline'); };
  await assert.rejects(f.run(), /offline/);
  f.env.MAIL.send = send;
  await f.run(now + 300000);
  await f.run(now + 600000);
  assert.equal(f.emails.length, 1);
});
