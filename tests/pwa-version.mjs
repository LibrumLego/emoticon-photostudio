// sw.js의 VERSION을 캐시 목록 파일 내용으로 계산해요.
//   node tests/pwa-version.mjs          계산 값 출력
//   node tests/pwa-version.mjs --write  공용 파일 주소의 ?v=와 sw.js의 VERSION을 계산 값으로 고침
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
export const swPath = root + 'sw.js';
export const readSw = () => readFileSync(swPath, 'utf8');

export function precacheList(sw = readSw()) {
  const body = sw.match(/const PRECACHE = \[([\s\S]*?)\];/)[1];
  return [...body.matchAll(/'([^']+)'/g)].map(m => m[1]);
}
export function fileOf(path) {
  const p = path.split('?')[0], rel = p.endsWith('/') ? p + 'index.html' : p;
  return root + rel.slice(1);
}
// 안내 페이지가 함께 쓰는 파일이에요. 주소에 내용 해시(?v=)를 붙여서, 내용이 바뀌면 브라우저와 서비스 워커에 남은 옛 파일 대신 새 파일을 받아요
export const SHARED = ['/assets/guide.css', '/assets/track.js', '/assets/ogq.css', '/assets/ogq.js'];
export const htmlPages = (sw = readSw()) => precacheList(sw).filter(p => p.endsWith('/') || p.endsWith('.html'));
export function sharedUrl(path) {
  const text = readFileSync(fileOf(path), 'utf8').replace(/\r\n/g, '\n');
  return `${path}?v=${createHash('sha256').update(text).digest('hex').slice(0, 8)}`;
}
function stampShared() {
  for (const file of [...htmlPages().map(fileOf), swPath]) {
    const before = readFileSync(file, 'utf8');
    const after = SHARED.reduce((s, p) => s.replace(new RegExp(p.replace('.', '\\.') + `(\\?v=[0-9a-f]*)?(?=["'])`, 'g'), sharedUrl(p)), before);
    if (after !== before) writeFileSync(file, after);
  }
}
export function expectedVersion(sw = readSw()) {
  const h = createHash('sha256');
  for (const path of precacheList(sw)) {
    let buf = readFileSync(fileOf(path));
    if (/\.(html|css|svg|webmanifest|js)$/.test(fileOf(path))) buf = Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'));
    h.update(path + '\0').update(buf).update('\0');
  }
  return h.digest('hex').slice(0, 8);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--write')) stampShared();
  const v = expectedVersion();
  if (process.argv.includes('--write')) {
    writeFileSync(swPath, readSw().replace(/const VERSION = '[^']*';/, `const VERSION = '${v}';`));
  }
  console.log(v);
}
