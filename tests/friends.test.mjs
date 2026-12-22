import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { declSource, fnSource, loadCore } from './harness.mjs';

const core = loadCore();
const { sampleSpecs, motionId, scenes } = vm.runInNewContext([
  ...['reactions', 'sampleOrder', 'sampleMotion', 'sampleNumber', 'SCENES'].map(declSource),
  fnSource('miniSpecs'), fnSource('sampleSpecs'), fnSource('motionId'), '({ sampleSpecs, motionId, scenes: SCENES })',
].join('\n'));

for (const [kind, moving] of Object.entries({ mini: 0, animmini: 9, still: 0, anim: 9, large: 5 })) {
  test(`${kind} 예시의 포즈, 개수, 움직이는 파일과 규격이 일치해요`, () => {
    const specs = sampleSpecs(kind);
    const k = core.KINDS[kind];
    assert.equal(specs.length, k.need);
    assert.equal(new Set(specs.map(s => s.id)).size, k.need);
    assert.equal(specs.filter(s => s.motion).length, moving);
    core.setKind(kind);
    specs.forEach(({ w, h, id, motion, frames }, i) => {
      assert.ok(id >= 0 && id < core.KINDS.mini.need);
      assert.ok(core.dimOk(w, h));
      if (!motion) return;
      const name = motionId(kind, i) + '.webp';
      const bytes = readFileSync(new URL('../assets/motion/v3/' + name, import.meta.url));
      const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      assert.deepEqual([...core.imageDims(new DataView(data))], [w, h], name);
      assert.deepEqual({ ...core.webpInfo(data) }, { animated: true, frames }, name);
      assert.ok(frames <= k.motion.maxFrames && data.byteLength <= k.maxKB * 1024, name);
    });
  });
}

test('대화 답장에 쓰는 포즈는 모든 종류의 예시에 있어요', () => {
  for (const kind of Object.keys(core.KINDS)) {
    const ids = sampleSpecs(kind).map(s => s.id);
    for (const [, text, pose] of Object.values(scenes).flat()) {
      if (pose !== undefined || !text) assert.ok(ids.includes(pose), kind + ' ' + pose);
    }
  }
});
