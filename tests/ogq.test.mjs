// /ogq/ 페이지의 맞춤·배경 지우기·유사도·ZIP·인앱 안내·통계·CSP·규격 문서를 확인해요
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { root, png, gif, webpLossless, webpLossy } from './harness.mjs';

const ogqHtml = readFileSync(root + 'ogq/index.html', 'utf8').replace(/\r\n/g, '\n');
const ogqJs = readFileSync(root + 'assets/ogq.js', 'utf8').replace(/\r\n/g, '\n');
const ogqCss = readFileSync(root + 'assets/ogq.css', 'utf8').replace(/\r\n/g, '\n');

function extractFn(src, name) {
  const re = new RegExp(`^  (?:async )?function ${name}\\(`, 'm');
  const hit = re.exec(src);
  if (!hit) throw new Error(`function ${name}을 찾지 못했어요`);
  let i = hit.index + hit[0].length, paren = 1;
  while (paren) { const c = src[i++]; if (c === '(') paren++; else if (c === ')') paren--; }
  i = src.indexOf('{', i);
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}' && --depth === 0) return src.slice(hit.index, j + 1);
  }
  throw new Error(`function ${name} 끝을 찾지 못했어요`);
}

function extractDecl(src, name) {
  const re = new RegExp(`^  const ${name}\\s*=`, 'm');
  const hit = re.exec(src);
  if (!hit) throw new Error(`const ${name}을 찾지 못했어요`);
  let depth = 0;
  for (let j = hit.index; j < src.length; j++) {
    const c = src[j];
    if (c === '{' || c === '[' || c === '(') depth++;
    else if (c === '}' || c === ']' || c === ')') depth--;
    else if (c === ';' && depth === 0) return src.slice(hit.index, j + 1);
  }
  throw new Error(`const ${name} 끝을 찾지 못했어요`);
}

function loadOgqCore() {
  const consts = ['OGQ', 'MAX_FILES', 'MAX_BYTES', 'MAX_SIDE', 'ALLOWED_EXT', 'FROM_OK', 'fileBand', 'extOf', 'sortNatural', 'CRC_TABLE', 'crc32', 'APPS'];
  const fns = ['imageDims', 'matchesFileType', 'inkBoxData', 'removeEdgeBgData', 'ogqFitPlan', 'isOpaqueBgData', 'similarPairs', 'defaultSheetGrid', 'buildZip', 'inAppName', 'outsideUrl', 'outsideHref'];
  const code = [
    ...consts.map(n => extractDecl(ogqJs, n)),
    ...fns.map(n => extractFn(ogqJs, n)),
    `globalThis.core = { ${[...consts, ...fns].join(', ')} };`,
  ].join('\n');
  const ctx = vm.createContext({ Uint8Array, Uint8ClampedArray, Uint32Array, Int32Array, DataView, TextEncoder, Blob, Map, Math, URLSearchParams, String, Array, Number, Boolean });
  vm.runInContext(code, ctx, { filename: 'assets/ogq.js#core' });
  return ctx.core;
}

function loadOgqTracker({ hostname = 'emoticonphoto.com', search = '', pathname = '/ogq/', referrer = '', dnt = null, gpc = false, ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', webdriver = false } = {}) {
  const sent = [];
  const consts = ['UMAMI', 'BOT_UA', 'FROM_OK', 'fileBand'];
  const fns = ['trackOn', 'trackUrl', 'trackRef', 'trackUpload'];
  const code = [
    ...consts.map(n => extractDecl(ogqJs, n)),
    ...fns.map(n => extractFn(ogqJs, n)),
    'globalThis.t = { trackOn, trackUpload };',
  ].join('\n');
  const ctx = vm.createContext({
    location: { hostname, search, pathname, origin: 'https://' + hostname },
    navigator: { doNotTrack: dnt, globalPrivacyControl: gpc, language: 'ko-KR', userAgent: ua, webdriver },
    document: { title: '네이버 OGQ 스티커 만들기', referrer },
    window: { screen: { width: 1280, height: 800 } },
    URLSearchParams, URL, JSON, Boolean,
    fetch: (url, init) => { sent.push({ url, init, body: JSON.parse(init.body) }); return Promise.resolve(); },
  });
  vm.runInContext(code, ctx, { filename: 'assets/ogq.js#track' });
  return { ...ctx.t, sent };
}

const core = loadOgqCore();

// 간단한 합성 JPEG 헤더 (SOF0)
function jpegHeader(w, h) {
  return new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x04, 0x00, 0x00,
    0xff, 0xc0, 0x00, 0x0b, 0x08,
    (h >> 8) & 255, h & 255,
    (w >> 8) & 255, w & 255,
    0x03, 0x01, 0x11, 0x00,
  ]).buffer;
}

test('ogqFitPlan: 투명 여백을 자르고 740×640 안에 비율대로 되도록 크게 맞춰요', () => {
  const plan = core.ogqFitPlan([20, 40, 219, 239], 740, 640, 14, 0);
  assert.equal(plan.sw, 200);
  assert.equal(plan.sh, 200);
  assert.equal(plan.dh, 612);
  assert.equal(plan.dw, 612);
  assert.equal(plan.dx, 64);
  assert.equal(plan.dy, 14);
  assert.equal(plan.upscaled, true, '200px → 612px 확대는 흐림 참고 표시');

  // 흰 테두리(10px)를 켜면 테두리가 잘리지 않게 24px 여유를 남겨요
  const withStroke = core.ogqFitPlan([0, 0, 999, 999], 740, 640, 14, 10);
  assert.ok(withStroke.dx >= 24 && withStroke.dy >= 24);
  assert.ok(withStroke.dx + withStroke.dw <= 740 - 24);
  assert.ok(withStroke.dy + withStroke.dh <= 640 - 24);
  assert.equal(withStroke.upscaled, false, '큰 원본 축소는 확대 경고 없음');

  // 빈 그림이면 null
  assert.equal(core.ogqFitPlan(null, 740, 640, 14, 0), null);
});

test('removeEdgeBgData: 흰 배경 가장자리만 투명하게 지우고 이미 투명한 그림은 건드리지 않아요', () => {
  const w = 20, h = 20;
  // 흰 배경(255,255,255,255) 가운데에 8×8 파란 사각형
  const solid = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = (y * w + x) * 4;
    const inside = x >= 6 && x <= 13 && y >= 6 && y <= 13;
    solid.set(inside ? [20, 90, 220, 255] : [255, 255, 255, 255], p);
  }
  assert.equal(core.isOpaqueBgData(solid, w, h), true);
  const res = core.removeEdgeBgData(solid, w, h);
  assert.equal(res.removed, true);
  assert.equal(res.data[3], 0, '모서리는 투명');
  assert.equal(res.data[(10 * w + 10) * 4 + 3], 255, '가운데 그림은 유지');
  assert.equal(core.isOpaqueBgData(res.data, w, h), false);

  // 이미 투명 배경인 그림은 그대로 둬요
  const transp = new Uint8ClampedArray(w * h * 4);
  transp.set([255, 255, 255, 255], (10 * w + 10) * 4);
  const res2 = core.removeEdgeBgData(transp, w, h);
  assert.equal(res2.removed, false);
  assert.equal(res2.data[(10 * w + 10) * 4 + 3], 255);
});

test('imageDims·matchesFileType·sortNatural·similarPairs·defaultSheetGrid가 정확해요', () => {
  assert.deepEqual([...core.imageDims(new DataView(png(740, 640)))], [740, 640]);
  assert.deepEqual([...core.imageDims(new DataView(gif(240, 240)))], [240, 240]);
  assert.deepEqual([...core.imageDims(new DataView(webpLossless(360, 360)))], [360, 360]);
  assert.deepEqual([...core.imageDims(new DataView(webpLossy(540, 300)))], [540, 300]);
  assert.deepEqual([...core.imageDims(new DataView(jpegHeader(1200, 800)))], [1200, 800]);
  assert.equal(core.matchesFileType(new DataView(png(10, 10)), 'png'), true);
  assert.equal(core.matchesFileType(new DataView(jpegHeader(10, 10)), 'jpg'), true);
  assert.equal(core.matchesFileType(new DataView(jpegHeader(10, 10)), 'png'), false);

  const sorted = [...core.sortNatural([{ name: '10.png' }, { name: '2.png' }, { name: '1.png' }])].map(x => x.name);
  assert.deepEqual(sorted, ['1.png', '2.png', '10.png']);

  const a = new Float32Array(576).fill(100);
  const b = new Float32Array(576).fill(105);
  const c = new Float32Array(576).fill(240);
  const pairs = core.similarPairs([a, b, c]);
  assert.equal(pairs.length, 1);
  assert.deepEqual([pairs[0].i, pairs[0].j], [0, 1]);

  assert.deepEqual([...core.defaultSheetGrid(1800, 1200)], [6, 4]);
  assert.deepEqual([...core.defaultSheetGrid(1200, 1800)], [4, 6]);
});

test('buildZip: main.png, tab.png, 01.png~24.png를 올바른 ZIP으로 묶어요', async () => {
  const entries = [
    { name: 'main.png', data: new Uint8Array([1, 2, 3, 4]) },
    { name: 'tab.png', data: new Uint8Array([5, 6]) },
    { name: '01.png', data: new Uint8Array([7, 8, 9]) },
  ];
  const blob = core.buildZip(entries);
  const buf = new Uint8Array(await blob.arrayBuffer());
  const dv = new DataView(buf.buffer);
  assert.equal(dv.getUint32(0, true), 0x04034b50, 'Local File Header');
  const eocdOff = buf.length - 22;
  assert.equal(dv.getUint32(eocdOff, true), 0x06054b50, 'EOCD');
  assert.equal(dv.getUint16(eocdOff + 8, true), 3, '파일 3개');
  const txt = new TextDecoder().decode(buf);
  assert.ok(txt.includes('main.png') && txt.includes('tab.png') && txt.includes('01.png'));
});

test('인앱 브라우저 감지가 네이버·카카오톡·일반 브라우저를 구분해요', () => {
  assert.equal(core.inAppName('Mozilla/5.0 Mobile NAVER(inapp; search)', false), '네이버 앱');
  assert.equal(core.inAppName('Mozilla/5.0 KAKAOTALK 10.8.0', false), '카카오톡');
  assert.equal(core.inAppName('Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36', false), '');
  assert.ok(core.outsideHref('Android', '카카오톡', 'https://emoticonphoto.com/ogq/').startsWith('kakaotalk://web/openExternal?url='));
});

test('개인정보 약속: 저장소·콘솔·외부 전송이 없고 허용된 upload 통계만 보내요', () => {
  for (const api of ['localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'console.', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'EventSource']) {
    assert.equal(ogqJs.includes(api), false, `${api} 금지`);
  }
  const fetches = [...ogqJs.matchAll(/\bfetch\(([^,)]+)/g)].map(m => m[1].trim());
  assert.deepEqual(fetches, ['UMAMI.endpoint']);

  // 운영 호스트에서만 허용된 항목(kind, files, sheet, switched)만 전송
  const t = loadOgqTracker({ search: '?from=blog&secret=my_file.png', referrer: 'https://blog.naver.com/post/123' });
  t.trackUpload(24, false);
  assert.equal(t.sent.length, 1);
  const { url, init, body } = t.sent[0];
  assert.equal(url, 'https://gateway.umami.is/api/send');
  assert.equal(init.credentials, 'omit');
  assert.equal(body.payload.name, 'upload');
  assert.deepEqual(body.payload.data, { kind: 'ogq', files: '11-50', sheet: false, switched: false });
  assert.equal(body.payload.url, '/ogq/?from=blog');
  assert.equal(body.payload.referrer, 'https://blog.naver.com/');
  assert.equal(JSON.stringify(body).includes('secret') || JSON.stringify(body).includes('my_file'), false);

  // 로컬·DNT·GPC·notrack·자동화·봇에서는 0건
  for (const env of [
    { hostname: 'localhost' },
    { hostname: '127.0.0.1' },
    { hostname: '' },
    { dnt: '1' },
    { gpc: true },
    { search: '?notrack' },
    { webdriver: true },
    { ua: 'Mozilla/5.0 HeadlessChrome/131.0.0.0' },
    { ua: 'Mozilla/5.0 (compatible; Yeti/1.1)' },
  ]) {
    const s = loadOgqTracker(env);
    s.trackUpload(24, true);
    assert.equal(s.sent.length, 0, JSON.stringify(env));
  }
});

test('/ogq/ HTML·CSP·규격·출처·예시·OG 이미지가 기준과 맞아요', () => {
  const csp = ogqHtml.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  const dir = Object.fromEntries(csp.split(';').map(s => s.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
  assert.deepEqual(dir['default-src'], ["'none'"]);
  assert.deepEqual(dir['script-src'], ["'self'"]);
  assert.deepEqual(dir['style-src'], ["'self'"]);
  assert.deepEqual(dir['img-src'], ["'self'", 'blob:', 'data:']);
  assert.deepEqual(dir['connect-src'], ['https://gateway.umami.is']);
  assert.deepEqual(dir['manifest-src'], ["'self'"]);
  assert.equal(dir['worker-src'], undefined);
  assert.ok(!/\sstyle=|<style/.test(ogqHtml), '인라인 스타일 금지');
  assert.ok(!/\.style\./.test(ogqJs), 'JS에서도 인라인 스타일 조작 금지');

  // 스크립트는 ogq.js + track.js + JSON-LD만
  const scripts = [...ogqHtml.matchAll(/<script\b([^>]*)>/gi)].map(m => m[1].trim())
    .filter(a => a !== 'type="application/ld+json"' && !/^src="\/assets\/(?:ogq|track)\.js\?v=[0-9a-f]{8}" defer$/.test(a));
  assert.deepEqual(scripts, []);

  // 메타 길이 및 비공식 표시
  const title = ogqHtml.match(/<title>([^<]+)<\/title>/)[1];
  assert.ok(title.includes('OGQ') && title.includes('(비공식)'));
  assert.ok(ogqHtml.match(/name="description" content="([^"]+)"/)[1].length <= 120);
  for (const k of ['og:description', 'twitter:description']) {
    assert.ok(ogqHtml.match(new RegExp(`${k}" content="([^"]+)"`))[1].length <= 60, k);
  }
  assert.ok(ogqHtml.includes('<link rel="canonical" href="https://emoticonphoto.com/ogq/">'));
  assert.ok(!/FAQPage/.test(ogqHtml));

  // 공식 규격 수치·AI 표시·심사 기간·출처·확인일·비공식 고지
  const main = ogqHtml.slice(ogqHtml.indexOf('<main'), ogqHtml.indexOf('</main>'));
  for (const s of ['740×640', '240×240', '96×74', '24개', '1MB 이하', '72dpi 이상', '−10%p', '−30%p', '15일', '5~7일', '2026-09-08', '2027-01-02', '비공식 개인 도구', 'https://creators.ogq.me/', 'https://sixth-maple-b6a.notion.site/e5ad43730a0d82fc91fd8177ae0536a5', 'https://sixth-maple-b6a.notion.site/OGQ-4ebd43730a0d82a69fd9811d7486cdcd']) {
    assert.ok(main.includes(s), `본문에 ${s} 포함`);
  }

  // 예시 시트 PNG 존재 및 6×4 크기
  const demo = readFileSync(root + 'assets/samples/ogq-demo.png');
  assert.equal(demo.subarray(1, 4).toString(), 'PNG');
  assert.deepEqual([demo.readUInt32BE(16), demo.readUInt32BE(20)], [2160, 1440]);

  // OG 이미지 1200×630 PNG 확인
  assert.ok(existsSync(root + 'assets/og/ogq.png'), 'assets/og/ogq.png 존재');
  const og = readFileSync(root + 'assets/og/ogq.png');
  assert.deepEqual([og.subarray(1, 4).toString(), og.readUInt32BE(16), og.readUInt32BE(20)], ['PNG', 1200, 630]);

  // CSS 파일 비어 있지 않음
  assert.ok(ogqCss.length > 500);
});
