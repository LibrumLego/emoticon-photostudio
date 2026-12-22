// 규격 수치가 코드(KINDS)와 README 표에서 같은지 확인해요 (AGENTS.md: 값 일치)
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCore, readme } from './harness.mjs';

const { KINDS } = loadCore();
const rows = Object.fromEntries(readme.split('\n')
  .filter(l => /^\| (미니|움직이는 미니|멈춰있는|움직이는|큰 이모티콘) \|/.test(l))
  .map(l => l.split('|').slice(1, -1).map(s => s.trim()))
  .map(([name, need, dims, cap, type]) => [name, { need: +need, dims, cap, type }]));

for (const [key, k] of Object.entries(KINDS)) {
  test(`${k.name}: README 표와 코드의 규격이 같아요`, () => {
    const r = rows[k.name];
    assert.ok(r, `README 표에 ${k.name} 줄이 있어요`);
    assert.equal(r.need, k.need, '개수');
    assert.equal(r.dims, k.dims.map(d => d.join('×')).join(' / '), '크기');
    assert.equal(r.cap, k.maxKB >= 1024 ? `${k.maxKB / 1024}MB` : `${k.maxKB}KB`, '용량');
    for (const t of k.types) assert.ok(r.type.toLowerCase().includes(t), `형식 ${t}`);
    if (k.motion) {
      assert.ok(r.type.includes(`${k.motion.min}개 이상`), '움직이는 WebP 최소 개수');
      assert.ok(r.type.includes(`${k.motion.maxFrames}프레임 이하`), '프레임 상한');
    }
  });
}

test('예시 개수는 42·35·32·24·16이에요', () => {
  assert.deepEqual(Object.values(KINDS).map(k => k.need), [42, 35, 32, 24, 16]);
});

test('미니 시트는 6×7칸이 180px 낱장 42개와 맞아요', () => {
  const [cols, rows] = KINDS.mini.grid, [w, h] = KINDS.mini.dims[0];
  assert.equal(cols * rows, KINDS.mini.need);
  assert.deepEqual([cols * w, rows * h], [1080, 1260]);
});
