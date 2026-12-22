// 파일 헤더 해석, 형식 확인, 시트 분할, 움직이는 WebP 판정
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCore, png, gif, webpLossless, webpLossy, webpAnimated } from './harness.mjs';

const core = loadCore();
const dv = buf => new DataView(buf);
const plain = v => JSON.parse(JSON.stringify(v)); // vm 안의 배열·객체를 비교 가능한 값으로 바꿔요

test('imageDims: 형식별 헤더에서 가로·세로를 읽어요', () => {
  assert.deepEqual(plain(core.imageDims(dv(png(1080, 1260)))), [1080, 1260]);
  assert.deepEqual(plain(core.imageDims(dv(gif(180, 180)))), [180, 180]);
  assert.deepEqual(plain(core.imageDims(dv(webpLossless(360, 360)))), [360, 360]);
  assert.deepEqual(plain(core.imageDims(dv(webpLossy(540, 300)))), [540, 300]);
  assert.deepEqual(plain(core.imageDims(dv(webpAnimated(300, 540, 2)))), [300, 540]);
});

test('imageDims: 모르는 형식이나 잘린 헤더는 null이에요', () => {
  assert.equal(core.imageDims(dv(new Uint8Array(64).buffer)), null);
  assert.equal(core.imageDims(dv(png(10, 10).slice(0, 20))), null);
});

test('matchesFileType: 확장자와 실제 내용이 같아야 해요', () => {
  assert.equal(core.matchesFileType(dv(png(1, 1)), 'png'), true);
  assert.equal(core.matchesFileType(dv(webpLossless(1, 1)), 'webp'), true);
  assert.equal(core.matchesFileType(dv(webpLossless(1, 1)), 'png'), false, 'WebP 내용에 .png 이름');
  assert.equal(core.matchesFileType(dv(png(1, 1)), 'webp'), false, 'PNG 내용에 .webp 이름');
  assert.equal(core.matchesFileType(dv(gif(1, 1)), 'gif'), false, '지원하지 않는 형식');
  assert.equal(core.matchesFileType(dv(new Uint8Array(0).buffer), 'png'), false, '빈 파일');
});

test('webpInfo: 정지 WebP는 움직이지 않는 1프레임이에요', () => {
  assert.deepEqual(plain(core.webpInfo(webpLossless(360, 360))), { animated: false, frames: 1 });
  assert.deepEqual(plain(core.webpInfo(webpLossy(360, 360))), { animated: false, frames: 1 });
});

test('webpInfo: 다중 프레임 WebP의 프레임 수를 세요', () => {
  assert.deepEqual(plain(core.webpInfo(webpAnimated(360, 360, 8))), { animated: true, frames: 8 });
  assert.deepEqual(plain(core.webpInfo(webpAnimated(360, 360, 24))), { animated: true, frames: 24 });
  assert.deepEqual(plain(core.webpInfo(webpAnimated(360, 360, 25))), { animated: true, frames: 25 });
});

test('webpInfo: 움직임 표시가 있어도 1프레임이면 움직이는 WebP로 세지 않아요 (회귀)', () => {
  assert.deepEqual(plain(core.webpInfo(webpAnimated(360, 360, 1))), { animated: false, frames: 1 });
});

test('webpInfo: ANIM 청크나 VP8X 표시 중 하나만 있어도 움직임으로 봐요', () => {
  assert.equal(core.webpInfo(webpAnimated(360, 360, 3, { anim: false })).animated, true);
  assert.equal(core.webpInfo(webpAnimated(360, 360, 3, { animFlag: false })).animated, true);
  assert.equal(core.webpInfo(webpAnimated(360, 360, 3, { anim: false, animFlag: false })).animated, false);
});

test('webpInfo: 홀수 길이 청크의 채움 바이트를 건너뛰어요', () => {
  assert.equal(core.webpInfo(webpAnimated(360, 360, 5, { oddPad: true })).frames, 5);
});

test('webpInfo: WebP가 아니거나 너무 짧으면 null이에요', () => {
  assert.equal(core.webpInfo(png(10, 10)), null);
  assert.equal(core.webpInfo(new Uint8Array(8).buffer), null);
});

test('sheetOf: 미니는 6×7 시트(1080×1260)만 시트로 받아요', () => {
  const mini = core.KINDS.mini;
  assert.deepEqual(plain(core.sheetOf(mini, 1080, 1260)), [6, 7]);
  assert.equal(core.sheetOf(mini, 1080, 1261), null, '1px 바깥');
  assert.equal(core.sheetOf(mini, 1260, 1080), null, '가로·세로 뒤바뀜');
  assert.equal(core.sheetOf(mini, 180, 180), null, '낱장은 시트가 아니에요');
});

test('sheetOf: 멈춰있는 이모티콘은 360px 배수 시트를 받아요', () => {
  const still = core.KINDS.still;
  assert.deepEqual(plain(core.sheetOf(still, 720, 360)), [2, 1]);
  assert.deepEqual(plain(core.sheetOf(still, 1440, 2880)), [4, 8]);
  assert.equal(core.sheetOf(still, 360, 360), null);
  assert.equal(core.sheetOf(still, 721, 360), null);
  assert.equal(core.sheetOf(core.KINDS.anim, 720, 360), null, '움직이는 이모티콘은 시트를 받지 않아요');
});

test('fitsKind: 크기만으로 종류를 맞혀요 (자동 전환의 근거)', () => {
  assert.equal(core.fitsKind('mini', 180, 180, false), true);
  assert.equal(core.fitsKind('still', 180, 180, false), false);
  assert.equal(core.fitsKind('large', 540, 300, false), true);
  assert.equal(core.fitsKind('large', 300, 540, false), true);
  assert.equal(core.fitsKind('large', 541, 540, false), false);
  assert.equal(core.fitsKind('mini', 1080, 1260, true), true);
  assert.equal(core.fitsKind('mini', 1080, 1260, false), false);
});

test('kindFor: 크기가 같은 두 종류는 WebP가 있는지로 골라요', () => {
  const png = n => Array(n).fill('png'), webp = n => Array(n).fill('webp');
  const cases = [
    ['mini', 180, 180, png(42), 'mini', '맞는 종류는 그대로'],
    ['mini', 180, 180, [...png(32), ...webp(3)], 'animmini', '제안 최소 개수만큼 WebP가 있어요'],
    ['mini', 180, 180, [...png(40), ...webp(2)], 'mini', '한두 개 섞인 WebP는 「형식」으로 알려 줘요'],
    ['mini', 180, 180, ['webp'], 'animmini', '한 장만 올린 WebP'],
    ['still', 360, 360, [...png(21), ...webp(3)], 'anim', '첫 파일이 PNG여도 움직이는 종류'],
    ['still', 360, 360, [...png(31), 'webp'], 'still', '한 개 섞인 WebP'],
    ['mini', 360, 360, [...png(21), ...webp(3)], 'anim', '크기도 형식도 달라요'],
    ['still', 180, 180, png(42), 'mini', 'PNG만 있으면 미니'],
    ['still', 180, 180, [...png(5), ...webp(30)], 'animmini', '첫 파일이 PNG여도 움직이는 미니'],
    ['animmini', 180, 180, png(42), 'animmini', '움직이는 종류를 골랐으면 그대로'],
    ['animmini', 1080, 1260, ['png'], 'mini', '시트는 미니만 받아요'],
    ['mini', 540, 300, ['webp'], 'large', '큰 이모티콘 가로형'],
    ['mini', 1080, 1260, ['webp'], '', 'WebP 시트는 없어요'],
    ['mini', 100, 100, ['png'], '', '맞는 종류가 없어요'],
  ];
  for (const [cur, w, h, exts, want, why] of cases) assert.equal(core.kindFor(cur, w, h, exts), want, `${cur} ${w}×${h}: ${why}`);
});
