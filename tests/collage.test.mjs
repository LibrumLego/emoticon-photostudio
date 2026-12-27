// 한 장으로 모으기: 놓을 자리(2~100개), 모을 칸, 통계는 받거나 공유한 뒤에만, 창을 닫으면 지우기, 안내 문구
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { html, script, readme, declSource, fnSource, loadCore } from './harness.mjs';

const ctx = vm.createContext({});
vm.runInContext([
  "let kind = 'still';",
  'const K = () => KINDS[kind];',
  ...['KINDS', 'COLLAGE', 'canCollage', 'MAX_FILES'].map(declSource), fnSource('sheetOf'), fnSource('collagePlan'),
  'globalThis.c = { COLLAGE, KINDS, MAX_FILES, canCollage, collagePlan, setKind: k => { kind = k; } };',
].join('\n'), ctx, { filename: 'index.html#collage' });
const { COLLAGE, KINDS, MAX_FILES, canCollage, collagePlan, setKind } = ctx.c;
const privacy = readFileSync(new URL('../privacy/index.html', import.meta.url), 'utf8');
const product = readFileSync(new URL('../PRODUCT.md', import.meta.url), 'utf8');

// 같은 높이에 있는 자리끼리 묶은 줄
function rowsOf(p) {
  const rows = new Map();
  for (const [x, y] of p.spots) rows.set(y, [...(rows.get(y) || []), x]);
  return [...rows];
}

test('2개부터 100개까지 개수가 맞고, 넘치거나 겹치지 않고, 올린 순서대로 놓여요', () => {
  assert.equal(MAX_FILES, 100);
  for (const side of [180, 360, 540]) for (let n = 2; n <= MAX_FILES; n++) {
    const p = collagePlan(n, side), at = `${n}개·원본 ${side}px`;
    assert.equal(p.spots.length, n, at);
    assert.equal(p.w, 1080, at);
    const nameTop = p.h - COLLAGE.foot; // 이 아래는 사진관 이름 자리예요
    for (const [x, y] of p.spots) {
      assert.ok(Number.isInteger(x) && Number.isInteger(y), `${at}: 정수 자리(반 픽셀에 놓으면 흐려져요)`);
      assert.ok(x >= 24 && x + p.cell <= p.w - 24 && y >= 24 && y + p.cell <= nameTop, `${at}: 화면 안 (${x}, ${y})`);
    }
    const rows = rowsOf(p);
    rows.forEach(([y, xs], r) => {
      if (r) assert.ok(y - rows[r - 1][0] >= p.cell, `${at}: 줄끼리 안 겹침`);
      xs.forEach((x, i) => { if (i) assert.ok(x - xs[i - 1] >= p.cell, `${at}: 칸끼리 안 겹침, 왼쪽부터`); });
      assert.ok(Math.abs(xs[0] - (p.w - xs.at(-1) - p.cell)) <= 1, `${at}: ${r + 1}번째 줄이 가운데`);
    });
    const counts = rows.map(([, xs]) => xs.length);
    assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, `${at}: 줄마다 개수가 고르게 (${counts})`);
  }
});

test('비율은 인스타그램 글이 받는 1.91:1부터 4:5 안이고, 작은 원본은 1.6배까지만 키워요', () => {
  for (const side of [180, 360, 540]) for (let n = 2; n <= MAX_FILES; n++) {
    const p = collagePlan(n, side), ratio = p.w / p.h;
    assert.ok(ratio >= .8 && ratio <= 1.91, `${n}개·${side}px: ${p.w}×${p.h}`);
    assert.ok(p.cell <= Math.round(side * 1.6), `${n}개·${side}px: 칸 ${p.cell}px`);
  }
});

// 캔버스 대신 그린 자리와 크기만 적어서 확인해요
async function drawn(sizes) {
  const calls = [], texts = [];
  const pen = { fillRect() {}, fillText: (...a) => texts.push(a) };
  const box = vm.createContext({ setTimeout, Promise, put: at => calls.push([...at]), document: { fonts: { load: async () => [] }, createElement: () => ({ getContext: () => pen, toBlob: ok => ok({}) }) } });
  vm.runInContext([
    'const FONT = "sans-serif";', 'const drawSmooth = (x, src, ...at) => put(at);',
    declSource('COLLAGE'), fnSource('collagePlan'), fnSource('collageBlob'), 'globalThis.collageBlob = collageBlob; globalThis.plan = collagePlan;',
  ].join('\n'), box);
  await box.collageBlob(sizes.map(([w, h]) => ({ w, h, canvas: {} })));
  return { calls, texts, plan: box.plan(sizes.length, Math.max(...sizes.flat())) };
}

test('그림마다 칸에 맞춰서, 크기가 틀린 큰 그림이 섞여도 나머지가 작아지지 않아요', async () => {
  const one = await drawn([...Array(31).fill([360, 360]), [1000, 1000]]);
  assert.equal(one.calls.length, 32);
  one.calls.forEach(([, , w, h], i) => assert.deepEqual([w, h], [one.plan.cell, one.plan.cell], `${i + 1}번째 그림이 칸을 채움`));
  // 큰 이모티콘의 세 크기는 서로의 비율을 지켜요
  const large = await drawn([[540, 540], [540, 300], [300, 540], [540, 540]]), c = large.plan.cell;
  assert.deepEqual(large.calls.map(([, , w, h]) => [w, h]), [[c, c], [c, Math.round(c * 300 / 540)], [Math.round(c * 300 / 540), c], [c, c]]);
  // 작은 그림은 1.6배까지만 키우고, 모두 자기 칸 안 가운데에 있어요
  const small = await drawn([[360, 360], [100, 100], [360, 360], [700, 500]]);
  assert.deepEqual(small.calls[1].slice(2), [160, 160]);
  for (const { calls, plan } of [one, large, small]) calls.forEach(([x, y, w, h], i) => {
    const [sx, sy] = plan.spots[i];
    assert.ok(x >= sx && y >= sy && x + w <= sx + plan.cell && y + h <= sy + plan.cell, `${i + 1}번째가 자기 칸 안`);
    assert.ok(Math.abs(x + w / 2 - sx - plan.cell / 2) <= 1 && Math.abs(y + h / 2 - sy - plan.cell / 2) <= 1, `${i + 1}번째가 칸 가운데`);
  });
  assert.deepEqual(one.texts.map(t => t[0]), ['이모티콘 사진관']);
});

test('제안 개수대로 올리면 이모티콘이 충분히 크게 보여요', () => {
  for (const [key, k] of Object.entries(KINDS)) {
    const p = collagePlan(k.need, Math.max(...k.dims.flat()));
    assert.ok(p.cell >= 140, `${key} ${k.need}개: 칸 ${p.cell}px`);
  }
});

test('열렸고 그림이 있는 칸만 모아요', () => {
  const ok = { canvas: {}, w: 360, h: 360, problems: {} };
  setKind('still');
  assert.equal(canCollage(ok), true);
  assert.equal(canCollage({ ...ok, w: 300, h: 200, problems: { size: true } }), true, '크기가 틀려도 모아요');
  assert.equal(canCollage({ ...ok, problems: { square: true } }), true, '배경이 칠해져 있어도 모아요');
  assert.equal(canCollage({ ...ok, animated: true }), true, '움직이는 그림은 한 장면');
  assert.equal(canCollage({ ...ok, canvas: null, broken: true, problems: { open: true } }), false, '열 수 없는 파일');
  assert.equal(canCollage({ ...ok, problems: { blank: true } }), false, '빈칸');
  assert.equal(canCollage({ ...ok, w: 1440, h: 2880 }), false, '여러 장에 섞인 시트');
  setKind('mini');
  assert.equal(canCollage({ ...ok, w: 1080, h: 1260 }), false, '여러 장에 섞인 미니 시트');
  assert.equal(canCollage({ ...ok, w: 180, h: 180 }), true);
});

test('받거나 공유한 뒤에만 종류 하나를 세고, 예시로 눌러 본 것은 세지 않아요', () => {
  const used = fnSource('collageUsed');
  assert.equal([...script.matchAll(/'collage', \{/g)].length, 1, 'collage 통계는 한 곳에서만');
  assert.match(used, /if \(!isSample\) trackOnce\('collage:' \+ kind, 'collage', \{ kind \}\)/);
  // 부르는 곳은 받기와 공유하기 두 군데뿐이고, 저장하거나 공유가 끝난 다음이에요(공유 창을 그냥 닫으면 세지 않아요)
  assert.equal([...script.matchAll(/collageUsed\(\)/g)].length, 3);
  assert.match(script, /saveBlob\(collageFile, collageFile\.name\);\s*collageUsed\(\);/);
  assert.match(script, /await navigator\.share\(\{ files: \[collageFile\] \}\); collageUsed\(\);/);
  for (const name of ['openCollage', 'collageBlob', 'collagePlan']) assert.doesNotMatch(fnSource(name), /\btrack(Once)?\(|collageUsed/, `${name}에서는 세지 않아요`);
});

test('그림은 이 기기에서만 만들고, 파일 이름에 올린 이름을 넣지 않고, 창을 닫으면 지워요', () => {
  const code = ['collageBlob', 'openCollage', 'closeCollage', 'collageUsed'].map(fnSource).join('\n');
  assert.doesNotMatch(code, /fetch\(|\.label/);
  assert.match(code, /`emoticon-\$\{kind\}-set-\$\{n\}\.png`/);
  assert.match(script, /collageBox\.addEventListener\('close', \(\) => \{[\s\S]{0,60}?URL\.revokeObjectURL\(img\.src\);\s*img\.remove\(\);\s*collageFile = null;/);
  // 만드는 사이에 다른 파일을 올리면 옛 그림을 띄우지 않아요. 창이 열려 있을 때 새로 올리면 창을 닫아요
  assert.match(fnSource('openCollage'), /await collageBlob\(list\);[\s\S]*?await img\.decode\(\)[^\n]*\n\s*if \(ver !== itemsVer\) return URL\.revokeObjectURL\(img\.src\);[\s\S]*?showModal/);
  assert.match(fnSource('beginRequest'), /if \(\$\('#collage'\)\?\.open\) \$\('#collage'\)\.close\(\);/);
});

test('그림 한 장만 올렸으면 버튼이 없고, 앱 안에서는 받았다고 말하지 않아요', () => {
  assert.match(html, /id="collageBtn"[^>]*hidden/);
  assert.match(declSource('syncCollage'), /items\.filter\(canCollage\)\.length < 2/);
  assert.match(html, /class="fix-box in-app" id="inAppCollage" hidden/);
  assert.match(html, /id="collageShare" hidden/);
  assert.match(html, /id="collageNote" role="status"/);
  assert.match(script, /inApp \? `그림을 만들었어요\. \$\{maybeSaved\(\)\}` : '그림을 받았어요\.'/);
});

test('그림에는 사진관 이름만 들어가고, README·방침·제품 문서에 적혀 있어요', () => {
  assert.equal(COLLAGE.name, '이모티콘 사진관');
  assert.equal([...fnSource('collageBlob').matchAll(/fillText\(/g)].length, 1, '글자는 이름 하나뿐');
  assert.match(readme, /\*\*한 장으로 모으기:\*\*/);
  assert.match(readme, /`collage`\(세트를 모은 그림 한 장 받기·공유, 종류, 종류별 첫 1회, 예시는 세지 않음\)/);
  assert.match(privacy, /collage\(종류\)/);
  assert.match(privacy, /공유하기를 누르면 기기의 공유 창이 열리고/);
  assert.match(product, /한 장으로 모으기/);
  assert.match(html, /<summary>이모티콘 세트를 그림 한 장으로 모을 수 있나요\?<\/summary>/);
  assert.match(html, /ZIP 만들기, 한 장으로 모으기, 대화방 배경 미리보기는 모두 이 브라우저 메모리 안에서만/);
  assert.equal(loadCore().fileBand(2), '2-10'); // 두 장부터가 세트예요
});
