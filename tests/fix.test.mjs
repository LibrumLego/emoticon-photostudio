// 크기 맞춰 받기: 맞출 크기·그릴 자리 계산, 그림 영역, 받는 파일 이름, 맞출 수 있는 칸, ZIP 이름 표시
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { html, readme, declSource, fnSource, canvasOf } from './harness.mjs';

const ctx = vm.createContext({ TextEncoder, Blob, Uint8Array, Uint32Array, DataView });
vm.runInContext([
  "let kind = 'still';",
  'const K = () => KINDS[kind];',
  declSource('KINDS'), declSource('CRC_TABLE'), declSource('crc32'), declSource('canFix'),
  fnSource('sheetOf'), fnSource('buildZip'), fnSource('inkBox'), fnSource('fitPlan'), fnSource('fitHow'), fnSource('fixNames'), fnSource('fixDownload'),
  'globalThis.f = { KINDS, canFix, sheetOf, buildZip, inkBox, fitPlan, fitHow, fixNames, setKind: k => { kind = k; } };',
].join('\n'), ctx, { filename: 'index.html#fix' });
const f = ctx.f;
const dims = k => f.KINDS[k].dims;
const plain = o => JSON.parse(JSON.stringify(o));

// 계획대로 그렸을 때 그림 영역이 결과 캔버스 안에 다 들어가는지
function inside(p, box) {
  if (p.mode === 'scale') return p.dx >= 0 && p.dy >= 0 && p.dx + p.dw <= p.tw && p.dy + p.dh <= p.th;
  const [x0, y0, x1, y1] = box;
  return x0 + p.dx >= 0 && y0 + p.dy >= 0 && x1 + p.dx <= p.tw - 1 && y1 + p.dy <= p.th - 1;
}

test('한 줄 남은 캔버스는 줄이지 않고 비어 있는 줄만 잘라요', () => {
  const right = f.fitPlan(dims('still'), 361, 360, [0, 0, 359, 359]);
  assert.deepEqual(plain(right), { w: 361, h: 360, tw: 360, th: 360, mode: 'trim', dx: 0, dy: 0, dw: 361, dh: 360 });
  // 빈 줄이 왼쪽이면 한 칸 당겨서 그림이 그대로 남아요
  const left = f.fitPlan(dims('still'), 361, 360, [1, 0, 360, 359]);
  assert.equal(left.mode, 'trim');
  assert.equal(left.dx, -1);
  assert.ok(inside(left, [1, 0, 360, 359]));
});

test('그림이 규격보다 크면 비율대로 줄여요 (두 배로 그린 파일, 끝까지 찬 361px)', () => {
  assert.deepEqual(plain(f.fitPlan(dims('still'), 720, 720, [0, 0, 719, 719])), { w: 720, h: 720, tw: 360, th: 360, mode: 'scale', dx: 0, dy: 0, dw: 360, dh: 360 });
  const full = f.fitPlan(dims('still'), 361, 360, [0, 0, 360, 359]);
  assert.equal(full.mode, 'scale');
  assert.equal(full.dw, 360);
  assert.equal(full.dh, 359);
  assert.ok(inside(full));
  assert.match(f.fitHow(full), /360×359px로 줄여 360×360px에 넣고, 남는 곳은 투명하게/);
  assert.equal(f.fitHow(f.fitPlan(dims('still'), 700, 700, [0, 0, 699, 699])), '그림이 커서 비율대로 360×360px로 줄여요.');
});

test('작은 그림은 키우지 않고 가운데에 둬요', () => {
  const p = f.fitPlan(dims('still'), 300, 300, [0, 0, 299, 299]);
  assert.deepEqual(plain(p), { w: 300, h: 300, tw: 360, th: 360, mode: 'pad', dx: 30, dy: 30, dw: 300, dh: 300 });
  assert.match(f.fitHow(p), /키우지 않고/);
  // 미니는 180×180으로 맞춰요
  assert.equal(f.fitPlan(dims('mini'), 181, 180, [0, 0, 179, 179]).tw, 180);
});

test('가운데로 옮기다 그림이 잘리면 잘리지 않는 쪽으로 밀어요', () => {
  // 400×400 캔버스 왼쪽 위 구석에만 그림이 있어요
  const p = f.fitPlan(dims('still'), 400, 400, [0, 0, 50, 50]);
  assert.equal(p.mode, 'trim');
  assert.deepEqual([p.dx, p.dy], [0, 0]);
  const q = f.fitPlan(dims('still'), 400, 400, [349, 349, 399, 399]);
  assert.ok(inside(q, [349, 349, 399, 399]));
});

test('큰 이모티콘은 비율이 가장 가까운 크기로 맞춰요', () => {
  const pick = (w, h, box = [0, 0, w - 1, h - 1]) => { const p = f.fitPlan(dims('large'), w, h, box); return `${p.tw}×${p.th}`; };
  assert.equal(pick(1080, 600), '540×300');
  assert.equal(pick(600, 1080), '300×540');
  assert.equal(pick(1000, 1000), '540×540');
  assert.equal(pick(541, 300), '540×300');
  assert.equal(pick(300, 541, [0, 0, 299, 539]), '300×540');
  const wide = f.fitPlan(dims('large'), 1080, 600, [0, 0, 1079, 599]);
  assert.deepEqual([wide.mode, wide.dw, wide.dh, wide.dx, wide.dy], ['scale', 540, 300, 0, 0]);
  const tall = f.fitPlan(dims('large'), 300, 541, [0, 0, 299, 539]);
  assert.deepEqual([tall.mode, tall.dy], ['trim', 0]);
});

test('여러 크기를 돌려도 그림은 결과 안에 다 들어가고 비율이 유지돼요', () => {
  for (const k of ['mini', 'still', 'large']) {
    for (const [w, h] of [[1, 1], [179, 181], [361, 360], [359, 361], [500, 200], [200, 500], [4096, 4096], [4096, 17], [541, 540], [17, 4096]]) {
      for (const box of [[0, 0, w - 1, h - 1], [Math.floor(w / 3), Math.floor(h / 3), Math.floor(w / 2), Math.floor(h / 2)]]) {
        const p = f.fitPlan(dims(k), w, h, box);
        assert.ok(dims(k).some(([a, b]) => a === p.tw && b === p.th), `${k} ${w}×${h}`);
        assert.ok(inside(p, box), `${k} ${w}×${h} ${p.mode}`);
        // 줄일 때는 두 변에 같은 배율을 쓰고, 반올림 차이(0.5px)만 있어요. 아주 얇은 그림도 1px 아래로 사라지지 않아요
        const s = Math.min(p.tw / w, p.th / h);
        if (p.mode === 'scale') assert.ok(p.dw >= 1 && p.dh >= 1 && Math.abs(p.dw - Math.max(1, w * s)) <= 0.5 && Math.abs(p.dh - Math.max(1, h * s)) <= 0.5, `${k} ${w}×${h} 비율`);
        else assert.ok(p.dw === w && p.dh === h, '줄이지 않으면 원래 크기 그대로 그려요');
      }
    }
  }
});

test('그림 영역은 조금이라도 불투명한 픽셀까지 포함해요', () => {
  const faint = [10, 10, 10, 1];
  const cv = canvasOf(20, 10, (x, y) => (x === 3 && y === 2) || (x === 15 && y === 7) ? faint : null);
  assert.deepEqual(plain(f.inkBox(cv)), [3, 2, 15, 7]);
  assert.equal(f.inkBox(canvasOf(5, 5, () => null)), null);
});

test('받는 파일 이름은 올린 이름 그대로 .png이고, 겹치면 번호를 붙여요', () => {
  const names = f.fixNames([{ label: '토끼_03.png', no: 1 }, { label: '토끼_03.webp', no: 2 }, { label: 'B.PNG', no: 3 }, { label: '.png', no: 4 }, { label: 'b.png', no: 5 }]);
  assert.deepEqual(plain(names), ['토끼_03.png', '토끼_03 (2).png', 'B.png', '04.png', 'b (2).png']);
});

test('맞춰 받을 수 있는 칸은 크기만 틀린 정지 그림이에요', () => {
  f.setKind('still');
  const it = (extra, problems = { size: true }) => ({ type: 'png', w: 361, h: 360, canvas: {}, animated: false, broken: false, problems, ...extra });
  assert.equal(f.canFix(it({})), true);
  assert.equal(f.canFix(it({ type: 'webp' })), true);
  assert.equal(f.canFix(it({}, { size: false })), false, '크기가 맞으면 필요 없어요');
  assert.equal(f.canFix(it({ type: 'webp', animated: true })), false, '움직이는 WebP는 움직임이 사라져서 빼요');
  assert.equal(f.canFix(it({}, { size: true, blank: true })), false, '빈칸은 맞춰도 빈칸이에요');
  assert.equal(f.canFix(it({ broken: true, canvas: null })), false);
  assert.equal(f.canFix(it({ type: 'gif' })), false);
  f.setKind('mini');
  assert.equal(f.canFix(it({ w: 1080, h: 1260 })), false, '여러 파일에 섞인 시트는 낱장으로 줄이면 안 돼요');
  f.setKind('still');
});

test('ZIP 안의 한글 이름에는 UTF-8 표시를 켜고, 영문 이름은 예전과 같아요', async () => {
  const data = new Uint8Array([1, 2, 3]);
  const flags = async name => {
    const b = new Uint8Array(await f.buildZip([{ name, data }]).arrayBuffer());
    const dv = new DataView(b.buffer), cd = 30 + new TextEncoder().encode(name).length + data.length;
    assert.equal(dv.getUint32(0, true), 0x04034b50);
    assert.equal(dv.getUint32(cd, true), 0x02014b50);
    return [dv.getUint16(6, true), dv.getUint16(cd + 8, true)];
  };
  assert.deepEqual(await flags('토끼_03.png'), [0x0800, 0x0800]);
  assert.deepEqual(await flags('01.png'), [0, 0]);
});

test('크기 맞춰 받기는 받은 뒤에만 종류·파일 개수 구간을 세고 화면·README·방침에 안내가 있어요', () => {
  const src = fnSource('fixDownload');
  const calls = [...src.matchAll(/\btrack(Once)?\(/g)];
  assert.equal(calls.length, 1, 'fix 통계는 한 곳에서만');
  assert.match(src, /trackOnce\('fix:' \+ kind \+ ':' \+ band, 'fix', \{ kind, files: band \}\)/);
  assert.match(src, /const band = fileBand\(list\.length\)/);
  // 만들기에 실패하거나 도중에 새 파일을 올리면 세지 않아요: 저장한 뒤, catch 앞에서만
  const at = calls[0].index;
  assert.ok(src.indexOf('if (ver !== itemsVer) return;') < at && src.indexOf('saveBlob(') < at && at < src.indexOf('} catch'));
  assert.match(readme, /`fix`\(크기 맞춘 PNG 내려받기, 종류와 파일 개수 구간/);
  assert.match(readFileSync(new URL('../privacy/index.html', import.meta.url), 'utf8'), /fix\(종류, 파일 개수 구간\)/);
  assert.match(html, /id="fixBtn"[^>]*hidden/);
  assert.match(html, /id="fixNote" role="status" hidden/);
  assert.match(html, /파일 검수, 시트 분할, 크기 맞추기, ZIP 만들기/);
  assert.match(readme, /\*\*크기 맞춰 받기:\*\*/);
});
