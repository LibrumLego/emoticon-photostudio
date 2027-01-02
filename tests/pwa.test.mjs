// 설치·오프라인(PWA) 약속을 코드로 지키는지 확인해요: 서비스 워커의 요청 범위, 캐시 목록, VERSION, 매니페스트, CSP
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { root, html } from './harness.mjs';
import { precacheList, expectedVersion, readSw, fileOf, htmlPages, sharedUrl, SHARED } from './pwa-version.mjs';

const origin = 'https://emoticonphoto.com';
const PAGES = ['index.html', 'mini/index.html', 'animated/index.html', 'guide/index.html', 'margin/index.html', 'still/index.html', 'large/index.html', 'make/index.html', 'ogq/index.html', 'terms/index.html', 'privacy/index.html', '404.html'];

// 워커 안에서는 '/mini/'처럼 줄인 주소도 되니, 가짜 Request도 사이트 주소를 붙여요
class SwRequest extends Request { constructor(u, o) { super(new URL(u.url || u, origin), o); } }
// 가짜 self·caches·fetch로 sw.js를 실행해요
function loadSw({ network }) {
  const listeners = {};
  let skipped = 0;
  const store = new Map();
  const keyOf = r => (typeof r === 'string' ? r : r.url);
  const cache = {
    match: async req => store.get(keyOf(req))?.clone(),
    put: async (req, res) => { store.set(keyOf(req), res); },
  };
  const caches = { open: async () => cache, keys: async () => [], delete: async () => true };
  const self = { location: { origin }, addEventListener: (t, f) => { listeners[t] = f; }, skipWaiting: async () => { skipped++; }, clients: { claim: async () => {} } };
  const ctx = vm.createContext({ self, caches, fetch: async req => network(req), Request: SwRequest, Response, URL, Promise, Error, TypeError });
  vm.runInContext(readSw(), ctx, { filename: 'sw.js' });
  const run = (url, { method = 'GET', mode = 'cors' } = {}) => {
    let responded;
    listeners.fetch({ request: { url, method, mode, headers: new Headers() }, respondWith: p => { responded = Promise.resolve(p); } });
    return responded;
  };
  const install = () => { let done; listeners.install({ waitUntil: p => { done = p; } }); return done; };
  return { run, store, install, skipped: () => skipped };
}
// sw.js는 ok이고 type === 'basic'일 때만 캐시하므로, 그렇게 보이는 가짜 응답을 써요
const basic = (body, status = 200) => ({
  ok: status >= 200 && status < 300, status, type: 'basic', redirected: false,
  clone() { return this; }, text: async () => body,
});

test('다른 출처 GET, GET이 아닌 요청, blob·data 요청은 건드리지 않아요', () => {
  const sw = loadSw({ network: async () => basic('x') });
  for (const url of ['https://gateway.umami.is/api/send', 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/x.woff2', 'blob:https://emoticonphoto.com/1234', 'data:image/png;base64,AAAA']) {
    assert.equal(sw.run(url), undefined, `${url} 통과`);
  }
  assert.equal(sw.run('https://gateway.umami.is/api/send', { method: 'POST' }), undefined);
  assert.equal(sw.run(origin + '/api', { method: 'POST' }), undefined);
  assert.equal(sw.run(origin + '/', { method: 'POST', mode: 'navigate' }), undefined);
  assert.notEqual(sw.run(origin + '/assets/guide.css'), undefined, '같은 출처 GET은 처리해요');
});

test('같은 출처 탐색은 네트워크 우선이고, 실패하면 캐시와 404로 대신해요', async () => {
  let online = true;
  const sw = loadSw({ network: async req => { if (!online) throw new TypeError('offline'); return basic('network:' + new URL(req.url).pathname); } });
  assert.equal(await (await sw.run(origin + '/?demo', { mode: 'navigate' })).text(), 'network:/', '온라인이면 네트워크 응답');
  assert.ok(sw.store.has(origin + '/'), '쿼리 없는 / 키로 캐시');
  assert.equal([...sw.store.keys()].some(k => k.includes('?')), false, '캐시 키에 쿼리가 없어요');
  online = false;
  assert.equal(await (await sw.run(origin + '/?notrack', { mode: 'navigate' })).text(), 'network:/', '오프라인이면 캐시한 /');
  sw.store.set(origin + '/404.html', basic('404-cache'));
  assert.equal(await (await sw.run(origin + '/nope', { mode: 'navigate' })).text(), '404-cache', '없는 경로는 캐시된 404');
});

test('온라인이면 캐시가 아니라 항상 새 네트워크 응답을 써요', async () => {
  let n = 0;
  const sw = loadSw({ network: async () => basic('v' + ++n) });
  assert.equal(await (await sw.run(origin + '/', { mode: 'navigate' })).text(), 'v1');
  assert.equal(await (await sw.run(origin + '/', { mode: 'navigate' })).text(), 'v2');
});

test('새 워커는 바로 끼어들지 않아요: 페이지를 다시 여는 순간에 바뀌면 그 요청이 멈춰요', async () => {
  const sw = loadSw({ network: async () => basic('x') });
  await sw.install();
  assert.equal(sw.skipped(), 0, 'install에서 skipWaiting을 부르지 않아요');
  assert.deepEqual([...sw.store.keys()], precacheList().map(p => origin + p), '설치할 때 목록을 모두 담아요');
});

test('ok가 아닌 응답은 캐시하지 않아요', async () => {
  const sw = loadSw({ network: async () => basic('x', 404) });
  await sw.run(origin + '/nope', { mode: 'navigate' });
  assert.equal(sw.store.size, 0);
});

test('precache 목록은 같은 출처 공개 파일뿐이에요', () => {
  const expected = ['/', '/mini/', '/animated/', '/guide/', '/margin/', '/still/', '/large/', '/make/', '/ogq/', '/terms/', '/privacy/', '/404.html', ...SHARED.map(sharedUrl), '/favicon.svg', '/apple-touch-icon.png',
    '/manifest.webmanifest', '/assets/icons/icon-192.png', '/assets/icons/icon-512.png', '/assets/icons/icon-maskable-512.png'];
  assert.deepEqual(precacheList(), expected);
  for (const p of precacheList()) assert.ok(p.startsWith('/') && !p.startsWith('//') && !p.includes('://'), p);
  assert.equal(precacheList().some(p => p.includes('og.png') || p.includes('motion')), false, 'og.png와 예시 WebP는 미리 담지 않아요');
});

// 옛 파일을 가지고 있는 방문자도 새 페이지를 새 스타일로 봐야 해요: 내용이 바뀌면 주소도 바뀌어요
test('안내 페이지의 공용 CSS·통계 스크립트 주소에 내용 해시가 붙어요 (어긋나면 node tests/pwa-version.mjs --write)', async () => {
  const [css, js, ogqCss, ogqJs] = SHARED.map(sharedUrl);
  assert.deepEqual(htmlPages().map(p => fileOf(p).slice(root.length)).sort(), [...PAGES].sort(), 'HTML은 모두 캐시 목록에 있어요');
  for (const p of PAGES) {
    const used = [...readFileSync(root + p, 'utf8').matchAll(/(?:href|src)="(\/assets\/(?:guide\.css|track\.js|ogq\.css|ogq\.js)[^"]*)"/g)].map(m => m[1]);
    const want = p === 'index.html' ? [] : /^(terms|privacy|404)/.test(p) ? [css] : p === 'ogq/index.html' ? [css, ogqCss, ogqJs, js] : [css, js];
    assert.deepEqual(used, want, p);
  }
  const sw = loadSw({ network: async req => basic('new:' + req.url) });
  sw.store.set(origin + SHARED[0] + '?v=00000000', basic('old'));
  assert.equal(await (await sw.run(origin + css)).text(), 'new:' + origin + css, '옛 스타일이 저장돼 있어도 새 주소는 네트워크에서 받아요');
});

test('VERSION이 캐시 목록 파일 내용과 맞아요 (어긋나면 node tests/pwa-version.mjs --write)', () => {
  const v = readSw().match(/const VERSION = '([^']+)'/)[1];
  assert.equal(v, expectedVersion(), 'precache 파일을 바꿨다면 VERSION을 올려요');
  assert.match(readSw(), /const CACHE = `[^`]*\$\{VERSION\}`/);
});

function pngSize(path) {
  const b = readFileSync(path);
  assert.equal(b.subarray(1, 4).toString(), 'PNG');
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

test('매니페스트 필수 항목과 아이콘 파일이 맞아요', () => {
  const m = JSON.parse(readFileSync(root + 'manifest.webmanifest', 'utf8'));
  assert.equal(m.name, '이모티콘 사진관');
  assert.equal(m.short_name, '사진관');
  assert.ok(m.description);
  assert.equal(m.lang, 'ko');
  assert.equal(m.start_url, '/');
  assert.equal(m.scope, '/');
  assert.equal(m.display, 'standalone');
  assert.equal(m.background_color, '#fffaf0');
  assert.equal(m.theme_color, '#107456');
  assert.deepEqual(m.icons.map(i => [i.sizes, i.purpose]), [['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']]);
  for (const i of m.icons) {
    const f = root + i.src.slice(1);
    assert.ok(existsSync(f), i.src);
    assert.equal(i.type, 'image/png');
    const n = Number(i.sizes.split('x')[0]);
    assert.deepEqual(pngSize(f), [n, n], i.src);
    assert.ok(precacheList().includes(i.src), `${i.src}는 precache에 있어요`);
  }
});

test('모든 HTML이 매니페스트와 theme-color를 연결하고 CSP가 manifest-src를 허용해요', () => {
  for (const p of PAGES) {
    const t = readFileSync(root + p, 'utf8');
    const csp = t.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
    const dir = Object.fromEntries(csp.split(';').map(s => s.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
    assert.deepEqual(dir['manifest-src'], ["'self'"], p);
    assert.ok(t.includes('<link rel="manifest" href="/manifest.webmanifest">'), p);
    assert.equal(t.match(/<meta name="theme-color" content="#107456">/g)?.length, 1, p);
    if (p === 'index.html') {
      assert.deepEqual(dir['worker-src'], ["'self'"]);
      assert.deepEqual(dir['connect-src'], ['https://gateway.umami.is', 'https://emoticonphoto.com/assets/motion/v3/', 'https://emoticonphoto.com/api/feedback'], 'connect-src 그대로');
    } else {
      assert.equal(dir['worker-src'], undefined, `${p}는 워커를 등록하지 않아요`);
    }
  }
});

test('서비스 워커는 https 또는 로컬에서만 등록하고, 설치 버튼은 통계를 보내지 않아요', () => {
  assert.match(html, /location\.protocol === 'https:' \|\| location\.hostname === 'localhost' \|\| location\.hostname === '127\.0\.0\.1'/);
  assert.ok(html.includes("register('/sw.js')"));
  assert.match(html, /id="installBtn" type="button" hidden/);
  const i = html.indexOf('// 한 번 연 뒤에는 오프라인');
  assert.ok(i > 0);
  assert.equal(/track(Once)?\(/.test(html.slice(i, html.indexOf('</script>', i))), false);
});

test('_headers가 sw.js와 매니페스트를 설정하고 _redirects가 막지 않아요', () => {
  const h = readFileSync(root + '_headers', 'utf8').replace(/\r\n/g, '\n'); // Windows 체크아웃(CRLF)에서도 같게
  assert.match(h, /\/sw\.js\n\s+Cache-Control: no-cache\n\s+Content-Security-Policy: default-src 'self'/);
  assert.match(h, /\/manifest\.webmanifest\n\s+Content-Type: application\/manifest\+json/);
  const r = readFileSync(root + '_redirects', 'utf8').split(/\r?\n/).filter(l => l.trim() && !l.startsWith('#')).map(l => l.trim().split(/\s+/)[0]);
  for (const p of ['/sw.js', '/manifest.webmanifest', '/assets/icons/icon-192.png']) {
    assert.equal(r.some(from => from === p || (from.endsWith('*') && p.startsWith(from.slice(0, -1)))), false, p);
  }
});
