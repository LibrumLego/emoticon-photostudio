import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { declSource, fnSource, loadCore } from './harness.mjs';

const core = loadCore();
const sampleSpecs = vm.runInNewContext([
  ...['reactions', 'sampleOrder', 'sampleMotion'].map(declSource),
  fnSource('miniSpecs'), fnSource('sampleSpecs'), 'sampleSpecs',
].join('\n'));

for (const [kind, moving] of Object.entries({ mini: 0, still: 0, anim: 9, large: 5 })) {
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
      const name = kind + '-' + String(i + 1).padStart(2, '0') + '.webp';
      const bytes = readFileSync(new URL('../assets/motion/v3/' + name, import.meta.url));
      const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      assert.deepEqual([...core.imageDims(new DataView(data))], [w, h], name);
      assert.deepEqual({ ...core.webpInfo(data) }, { animated: true, frames }, name);
      assert.ok(frames <= k.motion.maxFrames && data.byteLength <= k.maxKB * 1024, name);
    });
  });
}
