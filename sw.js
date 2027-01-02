// 오프라인에서도 사이트를 열기 위한 서비스 워커예요.
// 사이트 자체의 공개 파일만 캐시해요. 올린 파일·파일 이름·검사 결과·배경 사진은 이 파일을 거치지 않아요.
// 캐시 목록 파일을 바꾸면 VERSION을 올려요: node tests/pwa-version.mjs --write
const VERSION = '95a2ae93';
const CACHE = `photostudio-${VERSION}`;
// 주소에 버전·해시가 있어 내용이 바뀌지 않는 파일(예시 WebP, 글꼴)은 처음 받을 때 담아 두고 캐시에서 꺼내요
const RUNTIME_PREFIXES = ['/assets/motion/v3/', '/assets/fonts/'];
const PRECACHE = [
  '/',
  '/mini/',
  '/animated/',
  '/guide/',
  '/margin/',
  '/still/',
  '/large/',
  '/make/',
  '/ogq/',
  '/terms/',
  '/privacy/',
  '/404.html',
  '/assets/guide.css?v=2102fd18',
  '/assets/track.js?v=3f1624f3',
  '/assets/ogq.css?v=1f7f47b5',
  '/assets/ogq.js?v=b7a024c3',
  '/favicon.svg',
  '/apple-touch-icon.png',
  '/manifest.webmanifest',
  '/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png',
  '/assets/icons/icon-maskable-512.png',
];

// 리다이렉트를 거친 응답은 탐색 요청에 돌려줄 수 없어서 본문만 새 응답으로 감싸요
async function clean(res) {
  if (!res.redirected) return res;
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers });
}

// 캐시 키는 쿼리 없이 경로만 써요 (/?demo, /?notrack도 / 하나로)
function keyOf(url) {
  let p = url.pathname;
  if (p === '/index.html') p = '/';
  else if (p.endsWith('/index.html')) p = p.slice(0, -'index.html'.length);
  return new Request(url.origin + p);
}

async function put(key, res) {
  if (res && res.ok && res.type === 'basic') {
    const c = await caches.open(CACHE);
    await c.put(key, (await clean(res)).clone());
  }
}

// skipWaiting을 쓰지 않아요. 바로 끼어들면, 그 순간 페이지를 다시 여는 사람의 요청이 끝나는 워커에 걸려서 화면이 멈춰요(크롬에서 재현).
// 새 워커는 열린 탭이 없을 때 바뀌어요. 페이지는 늘 네트워크에서 먼저 받아서, 기다리는 동안에도 최신 화면이 보여요
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(PRECACHE.map(async path => {
      const res = await fetch(new Request(path, { cache: 'reload' }));
      if (!res.ok || res.type !== 'basic') throw new Error(`precache ${path}`);
      await c.put(new Request(self.location.origin + path), await clean(res));
    }));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});

async function navigate(request, url) {
  const key = keyOf(url);
  try {
    const res = await fetch(request);
    await put(key, res.clone());
    return res;
  } catch {
    const c = await caches.open(CACHE);
    let hit = await c.match(key);
    if (!hit && !url.pathname.endsWith('/') && !url.pathname.includes('.')) hit = await c.match(new Request(url.origin + url.pathname + '/'));
    return hit || (await c.match(new Request(url.origin + '/404.html'))) || Response.error();
  }
}

async function runtimeFirst(request) {
  const c = await caches.open(CACHE);
  const hit = await c.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  await put(request, res.clone());
  return res;
}

async function revalidate(request) {
  const c = await caches.open(CACHE);
  const hit = await c.match(request);
  const net = fetch(request).then(async res => { await put(request, res.clone()); return res; });
  if (hit) { net.catch(() => {}); return hit; }
  return net;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  let url;
  try { url = new URL(request.url); } catch { return; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return; // blob:·data: 등은 그대로 통과
  if (url.origin !== self.location.origin) return; // 다른 출처(통계)도 그대로 통과
  if (request.headers.has('range')) return;
  if (request.mode === 'navigate') event.respondWith(navigate(request, url));
  else if (RUNTIME_PREFIXES.some(p => url.pathname.startsWith(p))) event.respondWith(runtimeFirst(request));
  else event.respondWith(revalidate(request).catch(() => Response.error()));
});
