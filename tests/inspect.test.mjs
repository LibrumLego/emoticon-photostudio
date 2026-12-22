// 칸 하나의 판정: 규격 위반(형식·크기·용량·빈칸·프레임·배경 판)과 참고(다크·여백)
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCore, canvasOf, disc, item } from './harness.mjs';

const core = loadCore();
const S = 180;
const peach = [255, 200, 160, 255], black = [20, 20, 20, 255], white = [255, 255, 255, 255];
const check = (it, k = 'mini') => { core.setKind(k); return core.inspect(it); };
const flagged = p => Object.keys(p).filter(k => p[k]).sort();

// 칸 가운데 지름 120px 원: 투명 배경 위 정상 그림
const ok = canvasOf(S, S, disc(90, 90, 60, peach));

test('정상 그림은 아무 표시도 없어요', () => {
  assert.deepEqual(flagged(check(item(ok))), []);
});

test('빈칸은 규격 위반이에요', () => {
  const p = check(item(canvasOf(S, S, () => null)));
  assert.equal(p.blank, true);
  assert.equal(p.square, false);
});

test('배경을 꽉 채운 칸은 투명 배경 아님으로 잡아요', () => {
  assert.equal(check(item(canvasOf(S, S, () => white))).square, true);
});

test('가장자리에서 떨어진 흰 네모 판도 잡아요', () => {
  const plate = canvasOf(S, S, (x, y) => (x >= 10 && x < 170 && y >= 10 && y < 170 ? white : null));
  assert.equal(check(item(plate)).square, true);
});

test('칸을 거의 채우는 원 판은 잡고, 캐릭터 크기 원은 넘어가요', () => {
  assert.equal(check(item(canvasOf(S, S, disc(90, 90, 85, white)))).square, true);
  assert.equal(check(item(ok)).square, false);
});

test('두꺼운 어두운 실루엣은 다크모드 참고로 표시해요', () => {
  const p = check(item(canvasOf(S, S, disc(90, 90, 60, black))));
  assert.equal(p.dark, true);
  assert.equal(p.square, false);
});

test('얇은 검은 외곽선은 다크모드 참고에 걸리지 않아요', () => {
  const outlined = canvasOf(S, S, (x, y) => {
    const d = Math.hypot(x - 90, y - 90);
    return d <= 60 ? (d > 57 ? black : peach) : null;
  });
  assert.equal(check(item(outlined)).dark, false);
});

test('칸 끝에 닿는 그림은 여백 참고로 표시해요', () => {
  const p = check(item(canvasOf(S, S, disc(0, 90, 60, peach))));
  assert.equal(p.margin, true);
  assert.equal(p.square, false);
});

test('참고 항목(dark·margin)은 규격 위반 목록에 들어가지 않아요', () => {
  assert.deepEqual([...core.NOTE].sort(), ['dark', 'margin']);
  for (const k of core.NOTE) assert.equal(core.VIOLATION.includes(k), false, k);
});

test('크기: 규격과 같으면 통과, 1px만 달라도 위반이에요', () => {
  assert.equal(check(item(ok, { w: 180, h: 180 })).size, false);
  assert.equal(check(item(ok, { w: 181, h: 180 })).size, true);
  assert.equal(check(item(ok, { w: 179, h: 180 })).size, true);
});

test('용량: 상한과 같으면 통과, 넘으면 위반이에요 (종류별)', () => {
  const cases = { mini: 100, animmini: 500, still: 150, anim: 650, large: 1024 };
  for (const [k, max] of Object.entries(cases)) {
    const [w, h] = core.KINDS[k].dims[0];
    const it = { ...item(ok), w, h };
    assert.equal(check({ ...it, kb: max }, k).weight, false, `${k} ${max}KB`);
    assert.equal(check({ ...it, kb: max + 0.01 }, k).weight, true, `${k} ${max}KB 초과`);
  }
});

test('형식: 미니·멈춰있는은 PNG만, 움직이는 미니·움직이는·큰은 WebP와 PNG를 받아요', () => {
  assert.equal(check(item(ok, { type: 'webp' }), 'mini').type, true);
  assert.equal(check(item(ok, { type: 'webp' }), 'animmini').type, false);
  assert.equal(check(item(ok), 'animmini').type, false);
  assert.equal(check(item(ok, { type: 'webp', w: 360, h: 360 }), 'still').type, true);
  assert.equal(check(item(ok, { type: 'webp', w: 360, h: 360 }), 'anim').type, false);
  assert.equal(check(item(ok, { type: 'png', w: 540, h: 540 }), 'large').type, false);
  assert.equal(check(item(ok, { type: 'gif', w: 360, h: 360 }), 'anim').type, true);
});

test('프레임: 움직이는·큰은 24프레임, 움직이는 미니는 18프레임까지 통과하고 하나만 넘어도 위반이에요', () => {
  for (const [k, max] of [['anim', 24], ['large', 24], ['animmini', 18]]) {
    const [w, h] = core.KINDS[k].dims[0], moving = f => item(ok, { type: 'webp', w, h, animated: true, frames: f });
    assert.equal(check(moving(max), k).frames, false, `${k} ${max}프레임`);
    assert.equal(check(moving(max + 1), k).frames, true, `${k} ${max + 1}프레임`);
  }
  assert.equal(check(item(ok, { w: 360, h: 360 }), 'anim').frames, undefined, '정지 이미지는 프레임을 보지 않아요');
});

test('열리지 않은 파일은 열기 실패만 표시하고 픽셀 검사를 하지 않아요', () => {
  const p = check({ type: 'png', w: 0, h: 0, kb: 1, canvas: null, broken: true });
  assert.deepEqual(flagged(p), ['open']);
});
