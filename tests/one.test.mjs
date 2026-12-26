// 그림 한 장만 올렸을 때: 어느 종류로 볼지, 시트인지 그림 하나인지, 한 장으로 본 그림을 규격 크기로 맞출 수 있는지
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { html, declSource, fnSource } from './harness.mjs';

const ctx = vm.createContext({ Uint8Array, Uint8ClampedArray });
vm.runInContext([
  "let kind = 'still', isSample = false, isSheet = false, items = [];",
  'const K = () => KINDS[kind];',
  // 캔버스 대신 그림 함수(bmp.at)를 그대로 읽어요. 줄여 읽을 때는 구역마다 9곳을 봐서 하나라도 불투명하면 그 색을 써요
  `function readPx(bmp, sx, sy, sw, sh, w, h) {
    const d = new Uint8ClampedArray(w * h * 4), fx = sw / w, fy = sh / h, near = [.5, .17, .83];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let c = [0, 0, 0, 0];
      for (const a of near) for (const b of near) if (c[3] <= 8) c = bmp.at(Math.floor(sx + (x + b) * fx), Math.floor(sy + (y + a) * fy)) || c;
      d.set(c, (y * w + x) * 4);
    }
    return d;
  }`,
  declSource('KINDS'), declSource('fitsKind'), declSource('colorGap'), declSource('canFix'), declSource('sheetSizes'), declSource('lone'), declSource('setNeeds'),
  ...['sheetOf', 'kindFor', 'loneKind', 'inkTest', 'isOneDrawing', 'looksTiled', 'setIssues'].map(fnSource),
  `globalThis.o = { KINDS, kindFor, loneKind, isOneDrawing, looksTiled, canFix, sheetSizes, setIssues, setNeeds,
    set: v => { ({ kind = kind, items = items, isSample = false, isSheet = false } = v); } };`,
].join('\n'), ctx, { filename: 'index.html#one' });
const o = ctx.o;
const plain = v => JSON.parse(JSON.stringify(v));

// 그림 만들기: 원(테두리 색이 다른 얼굴)을 놓은 캔버스
const INK = [60, 40, 40, 255], SKIN = [250, 200, 80, 255];
const disc = (cx, cy, r, line = r * .06, fill = SKIN) => (x, y) => { const d = Math.hypot(x - cx, y - cy); return d > r ? null : d > r - line ? INK : fill; };
const art = (width, height, shapes, bg = null) => ({ width, height, at: (x, y) => { for (const s of shapes) { const c = s(x, y); if (c) return c; } return bg; } });
const grid = (cols, rows, cw, ch, bg = null, fill = .44, extra = []) => {
  const face = disc(cw / 2, ch / 2, Math.min(cw, ch) * fill); // 칸마다 같은 얼굴
  return art(cols * cw, rows * ch, [...extra, (x, y) => face(x % cw, y % ch)], bg);
};
const WHITE = [255, 255, 255, 255];

test('loneKind: 규격에 가까운 크기면 그 종류, 아니면 고른 종류, 고른 적이 없으면 멈춰있는', () => {
  const cases = [
    ['mini', 361, 360, 'png', false, 'still', [360, 360], '한 줄 어긋난 멈춰있는'],
    ['mini', 361, 360, 'webp', false, 'anim', [360, 360], 'WebP면 움직이는'],
    ['mini', 182, 181, 'png', true, 'mini', [180, 180], '고른 종류가 가까우면 그대로'],
    ['mini', 182, 181, 'webp', false, 'animmini', [180, 180], 'WebP면 움직이는 미니'],
    ['still', 541, 299, 'png', true, 'large', [540, 300], '큰 이모티콘 가로형'],
    ['mini', 1000, 1000, 'png', false, 'still', undefined, '고른 적이 없으면 멈춰있는'],
    ['mini', 1000, 1000, 'webp', false, 'anim', undefined, '고른 적 없는 WebP는 움직이는'],
    ['mini', 1000, 1000, 'png', true, 'mini', undefined, '미니를 골랐으면 미니'],
    ['mini', 1000, 1000, 'webp', true, 'animmini', undefined, '미니 + WebP는 움직이는 미니'],
    ['large', 1000, 1000, 'webp', true, 'large', undefined, '큰 이모티콘은 WebP를 받아요'],
    ['mini', 512, 512, 'png', false, 'still', undefined, '512px은 540px에 가깝다고 보지 않아요'],
  ];
  for (const [cur, w, h, ext, picked, key, near, why] of cases)
    assert.deepEqual(plain(o.loneKind(cur, w, h, ext, picked)), near ? { key, near } : { key }, `${cur} ${w}×${h} ${ext}: ${why}`);
});

test('loneKind 가까운 크기의 경계는 3%예요', () => {
  assert.equal(o.loneKind('mini', 370, 360, 'png', false).near?.[0], 360); // 2.8%
  assert.equal(o.loneKind('mini', 371, 360, 'png', false).near, undefined); // 3.1%
});

test('360px 배수 캔버스에 그린 그림 하나는 나누지 않아요', () => {
  assert.equal(o.isOneDrawing(art(1080, 1080, [disc(540, 540, 480)]), 3, 3), true, '꽉 찬 얼굴');
  assert.equal(o.isOneDrawing(art(1080, 1080, [disc(540, 540, 480)], WHITE), 3, 3), true, '흰 배경을 칠한 그림');
  assert.equal(o.isOneDrawing(art(1440, 1440, [disc(720, 720, 600, 8, null)]), 4, 4), true, '속이 빈 선 그림');
  assert.equal(o.isOneDrawing(art(720, 720, [disc(360, 360, 300)]), 2, 2), true, '720×720');
  assert.equal(o.isOneDrawing(art(1080, 1080, [disc(180, 180, 90)]), 3, 3), true, '한 칸에만 있는 그림');
  // 얼굴 둘레에 작은 장식이 따로 떨어져 있어도 하나예요
  assert.equal(o.isOneDrawing(art(1080, 1080, [disc(540, 540, 330), ...[[120, 120], [960, 120], [120, 960], [960, 960]].map(([x, y]) => disc(x, y, 60))]), 3, 3), true, '장식 네 개');
  // 배경까지 빈틈없이 칠한 그림(왼쪽에서 오른쪽으로 색이 바뀌어요)
  assert.equal(o.isOneDrawing({ width: 1080, height: 1080, at: x => [x / 6, 120, 200, 255] }, 3, 3), true, '배경이 있는 장면');
});

test('칸마다 떨어진 그림은 시트예요 (칠한 배경, 안내선이 있어도)', () => {
  assert.equal(o.isOneDrawing(grid(3, 3, 360, 360), 3, 3), false, '투명 배경');
  assert.equal(o.isOneDrawing(grid(4, 3, 360, 360, WHITE), 4, 3), false, '흰 배경');
  assert.equal(o.isOneDrawing(grid(4, 4, 360, 360, null, .49), 4, 4), false, '칸 끝까지 그린 시트');
  const line = (x, y) => (x > 7 && x % 360 < 6 || x % 360 > 353 && x < 1073 || y > 7 && y % 360 < 6 || y % 360 > 353 && y < 1073) ? [255, 0, 0, 255] : null;
  assert.equal(o.isOneDrawing(grid(3, 3, 360, 360, null, .4, [line]), 3, 3), false, '12px 굵기 안내선');
  // 옆 칸으로 조금 넘어간 그림이 하나 있어도 시트예요
  assert.equal(o.isOneDrawing(grid(3, 3, 360, 360, null, .4, [disc(360, 180, 60)]), 3, 3), false, '한 곳만 넘어간 시트');
});

test('크기가 틀린 시트는 알아보고, 그림 하나는 시트로 보지 않아요', () => {
  assert.equal(o.looksTiled(grid(6, 7, 200, 200)), true, '1200×1400 미니 시트');
  assert.equal(o.looksTiled(grid(8, 4, 370, 370, WHITE)), true, '흰 배경 32칸');
  assert.equal(o.looksTiled(art(1000, 1000, [disc(500, 500, 430)])), false, '얼굴 하나');
  // 테두리 없는 얼굴: 눈썹 둘, 눈 둘, 입 하나는 가로 세 줄 세로 세 줄이지만 시트가 아니에요
  assert.equal(o.looksTiled(art(1000, 1000, [[250, 300], [750, 300], [250, 450], [750, 450], [500, 700]].map(([x, y]) => disc(x, y, 60)))), false, '눈코입만 있는 그림');
  assert.equal(o.looksTiled(art(1000, 1000, [])), false, '빈 그림');
  assert.equal(o.sheetSizes(), '미니 시트는 1080×1260px, 멈춰있는 시트는 칸마다 360×360px');
});

test('한 장으로 본 그림은 시트 크기여도 규격 크기로 맞출 수 있어요', () => {
  o.set({ kind: 'still' });
  const it = v => ({ type: 'png', w: 1080, h: 1080, canvas: {}, problems: { size: true }, ...v });
  assert.equal(o.canFix(it({ one: true })), true);
  assert.equal(o.canFix(it({})), false, '여러 파일에 섞인 시트는 그대로 빼요');
  assert.match(fnSource('sayProblem'), /size: !it\.one && sheetOf\(/, '한 장으로 본 그림에는 시트 안내 대신 크기 안내가 나와요');
});

test('한 장이면 개수를 위반으로 세지 않아요. 예시와 시트, 두 장부터는 그대로 세요', () => {
  const one = [{ type: 'png' }];
  o.set({ kind: 'still', items: one });
  assert.deepEqual(plain(o.setIssues()), []);
  o.set({ kind: 'anim', items: one });
  assert.deepEqual(plain(o.setIssues()), [], '움직이는 WebP 수도 세지 않아요');
  o.set({ kind: 'still', items: [...one, ...one] });
  assert.deepEqual(plain(o.setIssues()), ['개수 30개 더 필요해요']);
  o.set({ kind: 'still', items: one, isSheet: true });
  assert.deepEqual(plain(o.setIssues()), ['개수 31개 더 필요해요']);
  assert.equal(o.setNeeds(o.KINDS.still), '32개');
  assert.equal(o.setNeeds(o.KINDS.animmini), '35개(움직이는 WebP 3개 이상)');
});

test('한 장 화면: 인쇄에는 빼고, 올린 파일은 통계로 보내지 않아요', () => {
  const print = html.slice(html.indexOf('@media print{'));
  assert.match(print.slice(0, 900), /\.one-chat,/);
  for (const name of ['drawOne', 'fitShown', 'drawNote', 'isOneDrawing', 'looksTiled', 'readPx', 'inkTest']) assert.doesNotMatch(fnSource(name), /track|fetch|localStorage|sessionStorage|console\./, name);
  // 같은 파일을 시트·한 장으로 바꿔 보는 건 올린 횟수로 세지 않아요
  assert.match(fnSource('ingest'), /const up = sample \|\| as \? null/);
});
