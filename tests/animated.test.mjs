// /animated/ 가이드의 규격 수치가 KINDS와 같은지, 스크립트·외부 출처가 없는지 확인해요
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCore } from './harness.mjs';

const { KINDS } = loadCore();
const page = readFileSync(new URL('../animated/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const kbText = kb => kb >= 1024 ? `${kb / 1024}MB` : `${kb}KB`;

test('가이드의 규격 수치가 KINDS와 같아요', () => {
  for (const key of ['anim', 'large']) {
    const k = KINDS[key];
    assert.ok(page.includes(`${k.need}개`), `${k.name} 개수`);
    assert.ok(page.includes(`${kbText(k.maxKB)} 이하`), `${k.name} 용량`);
    for (const [w, h] of k.dims) assert.ok(page.includes(`${w}×${h}`), `${k.name} 크기 ${w}×${h}`);
    assert.ok(page.includes(`${k.motion.min}개 이상`), '움직이는 WebP 최소 개수');
    assert.ok(page.includes(`${k.motion.maxFrames}프레임 이하`), '프레임 상한');
  }
});

test('24프레임 근거와 출처를 표시해요', () => {
  assert.ok(page.includes('큰 이모티콘 페이지의 값을 같이 적용'));
  assert.ok(page.includes('카카오 이모티콘 스튜디오가 공개한 안내서(2026년 11월 기준)'));
});

test('title·description 길이, canonical, 스크립트 없음', () => {
  const desc = page.match(/name="description" content="([^"]+)"/)[1];
  assert.ok(desc.length <= 120, `description ${desc.length}자`);
  assert.ok(page.includes('<link rel="canonical" href="https://emoticonphoto.com/animated/">'));
  assert.deepEqual([...page.matchAll(/<script([^>]*)>/gi)].map(m => m[1].trim()).filter(a => a !== 'type="application/ld+json"'), [], '실행 스크립트 없음(JSON-LD만)');
  assert.ok(!/<title>[^<]*카카오/.test(page), '제목에 카카오를 넣지 않아요');
  assert.ok(page.includes("manifest-src 'self'"));
  assert.deepEqual([...page.matchAll(/(?:src|href)="(https?:[^"]+)"/g)].map(m => m[1])
    .filter(u => !u.startsWith('https://emoticonphoto.com/') && !u.startsWith('https://github.com/LibrumLego/')), []);
});
