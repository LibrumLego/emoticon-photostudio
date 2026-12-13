// Scheduled only. Only read new submissions made with the email notice.
const day = 86400000;
const stateKey = 'sent-v1';
const inbox = 'https://dash.cloudflare.com/?to=/:account/workers/kv/namespaces';

async function feedbackKeys(store, date) {
  const prefix = 'feedback:' + new Date(date).toISOString().slice(0, 10) + 'T';
  const keys = [];
  let cursor;
  do {
    const page = await store.list({ prefix, cursor });
    for (const { name, metadata } of page.keys) {
      if (/^feedback:\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z:[a-f0-9-]{36}$/.test(name)) {
        keys.push([name, metadata?.notice === 'email-v1']);
      }
    }
    if (page.list_complete) break;
    cursor = page.cursor;
    if (!cursor) throw new Error('Missing feedback cursor');
  } while (cursor);
  return keys;
}

function localTime(key) {
  const time = Date.parse(key.slice(9, 33));
  return new Date(time + 9 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
}

export default {
  async scheduled({ scheduledTime }, env) {
    // Overlap days so that a late KV update or an interrupted send can be retried.
    const [today, yesterday, previous] = await Promise.all([
      feedbackKeys(env.INBOX, scheduledTime),
      feedbackKeys(env.INBOX, scheduledTime - day),
      env.ALERTS.get(stateKey, 'json')
    ]);
    const since = new Date(scheduledTime - day).toISOString();
    const sent = new Set((previous ?? []).filter(name => name.slice(9, 33) >= since));
    const notices = new Map([...yesterday, ...today]);
    const pending = [...notices.keys()]
      .filter(name => name.slice(9, 33) >= since && !sent.has(name)).sort().slice(0, 50);
    if (!pending.length) return;

    const allowed = pending.filter(name => notices.get(name));
    const records = allowed.length ? await env.INBOX.get(allowed, 'json') : new Map();
    const included = [];
    const sections = [];
    for (const name of pending) {
      if (!notices.get(name)) {
        sections.push(localTime(name) + ' · 이전 화면에서 접수된 의견은 보관함에서 확인해 주세요.');
      } else {
        const record = records.get(name);
        // Listing may see a new key before its value is available. Retry on the next tick.
        if (!record || record.createdAt !== name.slice(9, 33) ||
            !['개선 제안', '오류 제보', '좋았어요'].includes(record.topic) ||
            typeof record.message !== 'string' || !record.message.trim() || record.message.length > 180) continue;
        const body = record.message.replace(/\r\n?/g, '\n').split('\n').map(line => '│ ' + line).join('\n');
        sections.push(record.topic + ' · ' + localTime(name) + '\n' + body);
      }
      included.push(name);
    }
    if (!included.length) return;
    await env.MAIL.send({
      from: { name: '이모티콘 사진관', email: 'feedback@emoticonphoto.com' },
      to: env.OWNER_EMAIL,
      subject: '[이모티콘 사진관] 새 피드백 ' + included.length + '건 · ' + localTime(included.at(-1)),
      text: [
        ...sections,
        '접수 시각은 한국 시간 기준입니다.\n비공개 보관함 · photo-feedback\n' + inbox
      ].join('\n\n')
    });
    for (const name of included) sent.add(name);
    await env.ALERTS.put(stateKey, JSON.stringify([...sent]), { expirationTtl: 2 * 86400 });
  }
};
