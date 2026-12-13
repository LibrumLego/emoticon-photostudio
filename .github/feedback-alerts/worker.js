// Scheduled only. Read the keys, never the contents of a feedback submission.
const day = 86400000;
const stateKey = 'sent-v1';
const inbox = 'https://dash.cloudflare.com/?to=/:account/workers/kv/namespaces';

async function feedbackKeys(store, date) {
  const prefix = 'feedback:' + new Date(date).toISOString().slice(0, 10) + 'T';
  const names = [];
  let cursor;
  do {
    const page = await store.list({ prefix, cursor });
    for (const { name } of page.keys) {
      if (/^feedback:\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z:[a-f0-9-]{36}$/.test(name)) {
        names.push(name);
      }
    }
    if (page.list_complete) break;
    cursor = page.cursor;
    if (!cursor) throw new Error('Missing feedback cursor');
  } while (cursor);
  return names;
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
    const pending = [...new Set([...yesterday, ...today])]
      .filter(name => name.slice(9, 33) >= since && !sent.has(name)).sort();
    if (!pending.length) return;

    const last = Date.parse(pending.at(-1).slice(9, 33));
    const localTime = new Date(last + 9 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
    await env.MAIL.send({
      from: { name: '이모티콘 사진관', email: 'feedback@emoticonphoto.com' },
      to: env.OWNER_EMAIL,
      subject: '[이모티콘 사진관] 새 피드백 ' + pending.length + '건이 도착했어요',
      text: [
        '새 피드백이 ' + pending.length + '건 있어요.',
        '마지막 접수 시각은 ' + localTime + ' (한국 시간)입니다.',
        '',
        '아래 링크에서 Cloudflare에 로그인한 뒤 photo-feedback을 열어 주세요.',
        inbox,
        '',
        '개인정보 보호를 위해 작성한 글은 알림에 포함하지 않아요.'
      ].join('\n')
    });
    for (const name of pending) sent.add(name);
    await env.ALERTS.put(stateKey, JSON.stringify([...sent]), { expirationTtl: 2 * 86400 });
  }
};
