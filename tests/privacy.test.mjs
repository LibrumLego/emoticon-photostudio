// 개인정보 약속을 코드로 지키는지 확인해요: 외부 전송 경로, 통계 항목, 보내지 않는 조건, CSP
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { script, html, readme, loadTracker, loadCore } from './harness.mjs';

test('네트워크 요청은 통계, 공개 예시 WebP, 직접 보낸 피드백만 허용해요', () => {
  const calls = [...script.matchAll(/\bfetch\(([^,)]+)/g)].map(m => m[1].trim());
  assert.deepEqual(calls.sort(), ["'/api/feedback'", 'UMAMI.endpoint', '`/assets/motion/v3/${id}.webp`'].sort());
  for (const api of ['XMLHttpRequest', 'sendBeacon', 'WebSocket', 'EventSource', 'importScripts']) {
    assert.equal(script.includes(api), false, `${api}를 쓰지 않아요`);
  }
});

test('브라우저 저장소와 콘솔에 아무것도 남기지 않아요', () => {
  for (const api of ['localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'console.']) {
    assert.equal(script.includes(api), false, `${api}를 쓰지 않아요`);
  }
});

test('통계 이벤트 값은 README에 적힌 항목만 보내요', () => {
  const allowed = { upload: ['files', 'kind', 'sheet', 'switched'], sample: ['kind'], tab: ['tab'], zip: ['kind'], fix: ['files', 'kind'], collage: ['kind'], guide: ['part'],
    filter: ['filter'], skin: ['mode'], scene: ['scene'], print: [], share: [], contact: [] };
  const calls = [...script.matchAll(/\b(track|trackOnce)\(([^;]*?)\)\s*[;}]/g)];
  assert.ok(calls.length >= 10, `track 호출 ${calls.length}개`);
  const seen = new Set();
  for (const [, fn, args] of calls) {
    if (fn === 'track' && args === 'name, data') continue; // trackOnce 안의 전달
    if (fn === 'track' && args === '') continue;          // 방문
    const name = (fn === 'trackOnce' ? args.split(',')[1] : args.split(',')[0]).trim().replace(/'/g, '');
    assert.ok(name in allowed, `알 수 없는 이벤트 ${name}`);
    seen.add(name);
    const obj = args.match(/\{([^}]*)\}/);
    const keys = obj ? obj[1].split(',').map(s => s.split(':')[0].trim()).filter(Boolean).sort() : [];
    assert.deepEqual(keys, allowed[name], `${name} 이벤트 항목`);
  }
  assert.deepEqual([...seen].sort(), Object.keys(allowed).sort());
});

test('업로드 이벤트의 파일 수는 구간으로만 보내요', () => {
  const { fileBand } = loadCore();
  assert.deepEqual([1, 2, 10, 11, 50, 51, 100].map(fileBand), ['1', '2-10', '2-10', '11-50', '11-50', '51+', '51+']);
});

for (const [label, env] of [
  ['로컬', { hostname: 'localhost' }],
  ['파일로 연 경우', { hostname: '' }],
  ['Do Not Track', { dnt: '1' }],
  ['Global Privacy Control', { gpc: true }],
  ['?notrack', { search: '?notrack' }],
  ['자동화 브라우저(navigator.webdriver)', { webdriver: true }],
  ['헤드리스 Chrome', { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36' }],
  ['Googlebot', { ua: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' }],
  ['네이버 Yeti', { ua: 'Mozilla/5.0 (compatible; Yeti/1.1; +https://naver.me/spd)' }],
  ['Daum 검색 봇', { ua: 'Mozilla/5.0 (compatible; Daum/4.1; +http://cs.daum.net/faq/15/4118.html?faqId=28966) Daumoa' }],
  ['카카오톡 링크 미리보기', { ua: 'facebookexternalhit/1.1; kakaotalk-scrap/1.0' }],
  ['Lighthouse', { ua: 'Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 Chrome-Lighthouse' }],
]) {
  test(`${label}에서는 요청을 0건 보내요`, () => {
    const t = loadTracker(env);
    t.track();
    t.track('upload', { kind: 'mini', files: '1', sheet: false, switched: false });
    t.trackOnce('share', 'share');
    assert.equal(t.sent.length, 0);
  });
}

// 봇 거르기가 실제 사람의 브라우저까지 막으면 안 돼요 (특히 국내 앱 안 브라우저)
for (const [label, ua] of [
  ['아이폰 사파리', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'],
  ['안드로이드 크롬', 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'],
  ['카카오톡 앱 안 브라우저', 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 KAKAOTALK 10.8.0'],
  ['네이버 앱', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 NAVER(inapp; search; 2000; 12.10.0)'],
  ['다음 앱', 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 DaumApps/8.1.0'],
  ['스레드·인스타 앱 안 브라우저', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Barcelona 360.0.0 Instagram 360.0.0'],
  ['PC 엣지', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'],
]) {
  test(`${label}는 사람으로 세요`, () => {
    const t = loadTracker({ ua });
    t.track();
    assert.equal(t.sent.length, 1);
  });
}

test('운영 주소에서는 쿠키 없이 고정 항목만 보내고, 원래 쿼리 문자열은 버려요', () => {
  const t = loadTracker({ search: '?utm_source=x&q=%EB%82%B4%ED%8C%8C%EC%9D%BC.png', pathname: '/mini/' });
  t.track('upload', { kind: 'mini', files: '2-10', sheet: true, switched: false });
  assert.equal(t.sent.length, 1);
  const { url, init, body } = t.sent[0];
  assert.equal(url, 'https://gateway.umami.is/api/send');
  assert.equal(init.credentials, 'omit');
  assert.deepEqual(Object.keys(body.payload).sort(), ['data', 'hostname', 'language', 'name', 'screen', 'title', 'url', 'website']);
  assert.equal(body.payload.url, '/mini/', '쿼리 문자열을 보내지 않아요');
  assert.equal(JSON.stringify(body).includes('png'), false);
});

test('예시 링크(?demo)는 demo 표시만 남겨요', () => {
  const t = loadTracker({ search: '?demo&q=secret' });
  t.track();
  assert.equal(t.sent[0].body.payload.url, '/?demo');
});

test('trackOnce는 페이지마다 항목당 한 번만 보내요', () => {
  const t = loadTracker();
  t.trackOnce('share', 'share');
  t.trackOnce('share', 'share');
  assert.equal(t.sent.length, 1);
});

test('CSP의 스크립트 해시가 현재 인라인 스크립트와 맞아요 (README 절차)', () => {
  const hash = 'sha256-' + createHash('sha256').update(script.replace(/\r\n/g, '\n')).digest('base64');
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(csp, new RegExp(`script-src '${hash.replace(/[+/]/g, '\\$&')}'`), `기대 해시 ${hash}`);
  assert.ok(readme.includes("replace(/\\r\\n/g,'\\n')"), 'README의 해시 절차가 그대로 있어요');
});

test('CSP는 통계, 공개 예시, 피드백 접수 경로만 허용해요', () => {
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  const dir = Object.fromEntries(csp.split(';').map(s => s.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
  assert.deepEqual(dir['default-src'], ["'none'"]);
  assert.deepEqual(dir['connect-src'].sort(), ['https://emoticonphoto.com/assets/motion/v3/', 'https://emoticonphoto.com/api/feedback', 'https://gateway.umami.is'].sort());
  assert.deepEqual(dir['object-src'], ["'none'"]);
  assert.equal(dir['script-src'].length, 1, '인라인 스크립트 해시 하나만 허용해요');
});

test('유입 사이트는 출처(도메인)만 보내고, 같은 출처면 보내지 않아요', () => {
  const t = loadTracker({ referrer: 'https://www.google.com/search?q=%EB%82%B4%ED%8C%8C%EC%9D%BC&x=1' });
  t.track();
  assert.equal(t.sent[0].body.payload.referrer, 'https://www.google.com/');
  assert.equal(JSON.stringify(t.sent[0].body).includes('search'), false);
  for (const referrer of ['https://emoticonphoto.com/mini/?a=1', '', 'not a url']) {
    const s = loadTracker({ referrer });
    s.track();
    assert.equal('referrer' in s.sent[0].body.payload, false, `referrer "${referrer}"는 보내지 않아요`);
  }
});

test('?from은 정해진 값만 남기고 나머지 쿼리는 버려요', () => {
  const url = search => { const t = loadTracker({ search, pathname: '/mini/' }); t.track(); return t.sent[0].body.payload.url; };
  assert.equal(url('?from=threads'), '/mini/?from=threads');
  assert.equal(url('?from=BLOG&utm_source=x&q=secret'), '/mini/?from=blog');
  assert.equal(url('?demo&from=qr'), '/mini/?demo&from=qr');
  assert.equal(url('?from=evil'), '/mini/');
  assert.equal(url('?from=threads2'), '/mini/');
  assert.equal(url('?from='), '/mini/');
  assert.equal(url('?from=a%20b&token=1'), '/mini/');
  const t = loadTracker({ search: '?from=cafe&utm=zzz&q=secret.png' });
  t.track();
  const raw = JSON.stringify(t.sent[0].body);
  assert.equal(raw.includes('zzz') || raw.includes('secret'), false, '원래 쿼리 문자열은 보내지 않아요');
});
