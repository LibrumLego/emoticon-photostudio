import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../.github/feedback-alerts/worker.js';

const now = Date.parse('2026-12-13T00:05:00Z');
test('공개 주소 없이 운영 보관함만 5분마다 확인하고 알림 기록은 분리해요', () => {
  const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
  const site = read('../wrangler.jsonc');
  const config = read('../.github/feedback-alerts/wrangler.jsonc');
  const id = (where, name) => where.kv_namespaces.find(k => k.binding === name).id;
  assert.equal(id(config, 'INBOX'), id(site.env.production, 'FEEDBACK'));
  assert.notEqual(id(config, 'ALERTS'), id(config, 'INBOX'));
  assert.notEqual(id(config, 'ALERTS'), id(site.env.preview, 'FEEDBACK'));
  assert.equal(config.workers_dev, false);
  assert.equal(config.preview_urls, false);
  assert.deepEqual(config.triggers.crons, ['*/5 * * * *']);
});

const key = (offset, id) => 'feedback:' + new Date(now + offset).toISOString() + ':00000000-0000-4000-a000-' + String(id).padStart(12, '0');
function fixture(keys = []) {
  let sent = null;
  const emails = [];
  const env = {
    OWNER_EMAIL: 'owner@example.org',
    INBOX: {
      async list({ prefix, cursor }) {
        const matches = keys.filter(k => k.startsWith(prefix));
        const start = Number(cursor ?? 0);
        return {
          keys: matches.slice(start, start + 1).map(name => ({ name })),
          cursor: String(start + 1),
          list_complete: start + 1 >= matches.length
        };
      },
      get() { assert.fail('Never read feedback content'); }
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

test('자정 전후와 여러 페이지의 의견을 묶고 비공개 글과 키는 알림에 넣지 않아요', async () => {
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
