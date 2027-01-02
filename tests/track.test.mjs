// 안내 페이지(/guide/, /make/, /mini/, /animated/, /margin/, /still/, /large/)용 assets/track.js: 방문 1회와 go 1회, 보내지 않는 조건, CSP
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { root, readme } from './harness.mjs';

const src = readFileSync(root + 'assets/track.js', 'utf8');
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

function load({ hostname = 'emoticonphoto.com', search = '', pathname = '/mini/', referrer = '', dnt = null, gpc = false, ua = UA, webdriver = false } = {}) {
  const sent = [];
  let onClick;
  const ctx = vm.createContext({
    location: { hostname, search, pathname, origin: 'https://' + hostname },
    navigator: { doNotTrack: dnt, globalPrivacyControl: gpc, language: 'ko-KR', userAgent: ua, webdriver },
    document: { title: '안내', referrer, addEventListener: (t, f) => { if (t === 'click') onClick = f; } },
    window: { screen: { width: 390, height: 844 } },
    URLSearchParams, URL, JSON,
    fetch: (url, init) => { sent.push({ url, init, body: JSON.parse(init.body) }); return Promise.resolve(); },
  });
  vm.runInContext(src, ctx, { filename: 'assets/track.js' });
  const click = href => onClick({ target: { closest: () => (href === null ? null : { getAttribute: () => href }) } });
  return { sent, click };
}

for (const [label, env] of [
  ['로컬', { hostname: 'localhost' }],
  ['Do Not Track', { dnt: '1' }],
  ['Global Privacy Control', { gpc: true }],
  ['?notrack', { search: '?notrack' }],
  ['navigator.webdriver', { webdriver: true }],
  ['Googlebot', { ua: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' }],
  ['헤드리스 Chrome', { ua: 'Mozilla/5.0 HeadlessChrome/131.0.0.0 Safari/537.36' }],
]) {
  test(`안내 페이지: ${label}에서는 요청 0건이에요 (방문·go 모두)`, () => {
    const t = load(env);
    t.click('/');
    t.click('/?demo');
    assert.equal(t.sent.length, 0);
  });
}

test('안내 페이지: 방문은 정확히 1건, 쿠키 없이 고정 항목만 보내요', () => {
  const t = load({ search: '?from=Threads&q=secret', referrer: 'https://m.search.naver.com/search.naver?query=%EB%82%B4%ED%8C%8C%EC%9D%BC' });
  assert.equal(t.sent.length, 1);
  const { url, init, body } = t.sent[0];
  assert.equal(url, 'https://gateway.umami.is/api/send');
  assert.equal(init.credentials, 'omit');
  assert.equal(init.keepalive, true);
  assert.deepEqual(Object.keys(body.payload).sort(), ['hostname', 'language', 'referrer', 'screen', 'title', 'url', 'website']);
  assert.equal(body.payload.url, '/mini/?from=threads');
  assert.equal(body.payload.referrer, 'https://m.search.naver.com/');
  assert.equal(JSON.stringify(body).includes('secret') || JSON.stringify(body).includes('query'), false);
});

test('안내 페이지: 같은 출처 referrer와 허용되지 않은 from은 보내지 않아요', () => {
  const t = load({ search: '?from=evil&x=1', referrer: 'https://emoticonphoto.com/' });
  assert.equal(t.sent.length, 1);
  assert.equal('referrer' in t.sent[0].body.payload, false);
  assert.equal(t.sent[0].body.payload.url, '/mini/');
});

test('안내 페이지: 검사 링크 첫 클릭에만 go(page)를 한 번 보내요', () => {
  const t = load({ pathname: '/animated/' });
  t.click('/mini/');            // 다른 안내 페이지 링크
  t.click('https://x.com/');
  t.click(null);
  assert.equal(t.sent.length, 1);
  t.click('/?demo=anim');
  t.click('/');
  assert.equal(t.sent.length, 2);
  assert.equal(t.sent[1].body.payload.name, 'go');
  assert.deepEqual(t.sent[1].body.payload.data, { page: 'animated' });
  assert.equal(t.sent[1].init.keepalive, true);
});

test('안내 페이지: / 로 시작하는 홈 링크도 go로 세고, 안내가 아닌 경로는 세지 않아요', () => {
  const a = load({ pathname: '/guide/' });
  a.click('/');
  assert.deepEqual(a.sent[1].body.payload.data, { page: 'guide' });
  const m = load({ pathname: '/make/' });
  m.click('https://emoticonstudio.kakao.com/');
  assert.equal(m.sent.length, 1, '바깥 링크는 세지 않아요');
  m.click('/');
  assert.deepEqual(m.sent[1].body.payload.data, { page: 'make' });
  const o = load({ pathname: '/ogq/' });
  o.click('/');
  assert.deepEqual(o.sent[1].body.payload.data, { page: 'ogq' });
  const b = load({ pathname: '/privacy/' });
  b.click('/');
  assert.equal(b.sent.length, 1);
});

test('안내·OGQ 페이지 여덟 곳이 track.js를 불러오고 CSP가 script-src self·통계 주소만 열어요', () => {
  for (const p of ['guide', 'make', 'ogq', 'mini', 'animated', 'margin', 'still', 'large']) {
    const t = readFileSync(`${root}${p}/index.html`, 'utf8');
    assert.equal(t.match(/<script src="\/assets\/track\.js\?v=[0-9a-f]{8}" defer><\/script>/g)?.length, 1, p);
    const csp = t.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
    const dir = Object.fromEntries(csp.split(';').map(s => s.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
    assert.deepEqual(dir['script-src'], ["'self'"], p);
    assert.deepEqual(dir['connect-src'], ['https://gateway.umami.is'], p);
    assert.deepEqual(dir['default-src'], ["'none'"], p);
    assert.equal(dir['worker-src'], undefined, p);
  }
  for (const p of ['terms', 'privacy']) assert.equal(readFileSync(`${root}${p}/index.html`, 'utf8').includes('track.js'), false, `${p}는 세지 않아요`);
});

test('go 이벤트와 from 허용 목록이 README·방침·코드에 같이 적혀 있어요', () => {
  const privacy = readFileSync(root + 'privacy/index.html', 'utf8');
  assert.ok(readme.includes('`go`') && privacy.includes('go'), 'go 이벤트 문서');
  const list = ['threads', 'blog', 'cafe', 'insta', 'x', 'kakao', 'band', 'qr'];
  assert.ok(src.includes(`const FROM_OK = ${JSON.stringify(list).replace(/"/g, "'").replace(/,/g, ', ')};`));
  for (const v of list) assert.ok(readme.includes('`' + v + '`'), `README에 from=${v}`);
  assert.ok(readme.includes('https://emoticonphoto.com/?from=threads') && readme.includes('https://emoticonphoto.com/mini/?from=blog'));
});
