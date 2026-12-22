// index.html의 인라인 스크립트에서 이름으로 선언을 꺼내 Node vm에서 실행해요.
// 운영 코드를 바꾸지 않고, 배포되는 바로 그 코드를 검사하기 위한 장치예요.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

export const root = fileURLToPath(new URL('..', import.meta.url));
export const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
export const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');

// 실행 스크립트는 속성 없는 <script> 하나뿐이에요 (JSON-LD는 type이 붙어 있어요)
const m = html.match(/<script>([\s\S]*?)<\/script>/);
if (!m) throw new Error('index.html에서 인라인 <script>를 찾지 못했어요');
export const script = m[1];

// `function name(` 또는 `async function name(`부터 짝이 맞는 닫는 중괄호까지
export function fnSource(name) {
  const re = new RegExp(`^(?:async )?function ${name}\\(`, 'm');
  const hit = re.exec(script);
  if (!hit) throw new Error(`function ${name}을 찾지 못했어요`);
  let i = hit.index + hit[0].length, paren = 1;
  while (paren) { const c = script[i++]; if (c === '(') paren++; else if (c === ')') paren--; }
  i = script.indexOf('{', i);
  let depth = 0;
  for (let j = i; j < script.length; j++) {
    if (script[j] === '{') depth++;
    else if (script[j] === '}' && --depth === 0) return script.slice(hit.index, j + 1);
  }
  throw new Error(`function ${name}의 끝을 찾지 못했어요`);
}

// `const name =` / `let name =` 선언을 괄호가 닫히고 `;`로 끝나는 줄까지
export function declSource(name) {
  const re = new RegExp(`^(?:const|let) ${name}\\s*=`, 'm');
  const hit = re.exec(script);
  if (!hit) throw new Error(`${name} 선언을 찾지 못했어요`);
  let depth = 0;
  for (let j = hit.index; j < script.length; j++) {
    const c = script[j];
    if (c === '{' || c === '[' || c === '(') depth++;
    else if (c === '}' || c === ']' || c === ')') depth--;
    else if (c === ';' && depth === 0) return script.slice(hit.index, j + 1);
  }
  throw new Error(`${name} 선언의 끝을 찾지 못했어요`);
}

// 판정 로직만 담은 샌드박스. DOM은 없고, 종류(kind)는 setKind로 바꿔요
export function loadCore() {
  const consts = ['KINDS', 'dimOk', 'fitsKind', 'MAX_FILES', 'DARK_L', '_hist', '_q', '_rowMin', 'fileBand', 'VIOLATION', 'NOTE'];
  const fns = ['sheetOf', 'kindFor', 'imageDims', 'matchesFileType', 'webpInfo', 'plateOf', 'inspect'];
  const code = [
    "let kind = 'mini';",
    'const K = () => KINDS[kind];',
    ...consts.map(declSource),
    ...fns.map(fnSource),
    `globalThis.core = { ${[...consts.filter(c => !c.startsWith('_')), ...fns].join(', ')}, setKind: k => { kind = k; } };`,
  ].join('\n');
  const ctx = vm.createContext({});
  vm.runInContext(code, ctx, { filename: 'index.html#core' });
  return ctx.core;
}

// 통계 코드만 담은 샌드박스. location·navigator·fetch를 가짜로 넣고 보낸 요청을 모아요
export function loadTracker({ hostname = 'emoticonphoto.com', search = '', pathname = '/', referrer = '', dnt = null, gpc = false, ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', webdriver = false } = {}) {
  const sent = [];
  const ctx = vm.createContext({
    location: { hostname, search, pathname, origin: 'https://' + hostname },
    navigator: { doNotTrack: dnt, globalPrivacyControl: gpc, language: 'ko-KR', userAgent: ua, webdriver },
    document: { title: '이모티콘 사진관', referrer },
    window: { screen: { width: 1280, height: 800 } },
    URLSearchParams,
    URL,
    JSON,
    fetch: (url, init) => { sent.push({ url, init, body: JSON.parse(init.body) }); return Promise.resolve(); },
  });
  const code = [declSource('UMAMI'), declSource('BOT_UA'), declSource('FROM_OK'), declSource('onceSeen'), fnSource('trackOn'), fnSource('trackUrl'), fnSource('trackRef'), fnSource('track'), fnSource('trackOnce'),
    'globalThis.t = { trackOn, track, trackOnce };'].join('\n');
  vm.runInContext(code, ctx, { filename: 'index.html#track' });
  return { ...ctx.t, sent };
}

// ---------- 합성 이미지 (개인 이미지 없이 코드로 만들어요) ----------
export function canvasOf(w, h, paint) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = paint(x, y);
    if (px) data.set(px, (y * w + x) * 4);
  }
  return { width: w, height: h, getContext: () => ({ getImageData: () => ({ data }) }) };
}
export const disc = (cx, cy, r, rgba) => (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r ? rgba : null;

// 검사기에 넣을 항목. 기본값은 미니 규격을 통과하는 칸이에요
export const item = (canvas, extra = {}) => ({ type: 'png', w: canvas.width, h: canvas.height, kb: 40, canvas, animated: false, frames: 1, ...extra });

// ---------- 합성 파일 헤더 ----------
const ascii = s => [...s].map(c => c.charCodeAt(0));
const u32le = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
const u32be = v => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const u24le = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255];
const chunk = (tag, body) => [...ascii(tag), ...u32le(body.length), ...body, ...(body.length & 1 ? [0] : [])];
const riff = chunks => { const body = [...ascii('WEBP'), ...chunks.flat()]; return new Uint8Array([...ascii('RIFF'), ...u32le(body.length), ...body]).buffer; };

export const png = (w, h) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...u32be(13), ...ascii('IHDR'), ...u32be(w), ...u32be(h), 8, 6, 0, 0, 0]).buffer;
export const gif = (w, h) => new Uint8Array([...ascii('GIF89a'), w & 255, w >> 8, h & 255, h >> 8, 0, 0, 0]).buffer;
const vp8lBody = (w, h) => [0x2f, ...u32le((w - 1) | ((h - 1) << 14)), 0, 0, 0, 0];
export const webpLossless = (w, h) => riff([chunk('VP8L', vp8lBody(w, h))]);
export const webpLossy = (w, h) => riff([chunk('VP8 ', [0, 0, 0, 0x9d, 0x01, 0x2a, w & 255, w >> 8, h & 255, h >> 8, 0, 0])]);
// VP8X + ANIM + ANMF×frames. animFlag=false면 VP8X의 움직임 표시를 끄고, anim=false면 ANIM 청크를 빼요
export function webpAnimated(w, h, frames, { animFlag = true, anim = true, oddPad = false } = {}) {
  const vp8x = chunk('VP8X', [animFlag ? 0x12 : 0x10, 0, 0, 0, ...u24le(w - 1), ...u24le(h - 1)]);
  const anmf = () => chunk('ANMF', [...u24le(0), ...u24le(0), ...u24le(w - 1), ...u24le(h - 1), ...u24le(100), 0, ...chunk('VP8L', vp8lBody(w, h)), ...(oddPad ? [7] : [])]);
  return riff([vp8x, ...(anim ? [chunk('ANIM', [0, 0, 0, 0, 0, 0])] : []), ...Array.from({ length: frames }, anmf)]);
}
