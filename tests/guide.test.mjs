// /guide/ 페이지의 규격 수치가 KINDS와 같은지, 스크립트·외부 출처가 없는지, JSON-LD와 RSS 피드가 맞는지 확인해요
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCore } from './harness.mjs';

const { KINDS } = loadCore();
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const page = read('guide/index.html');
const kbText = kb => kb >= 1024 ? `${kb / 1024}MB` : `${kb}KB`;
const body = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
const ldBlocks = html => [...html.matchAll(/<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/g)].map(m => JSON.parse(m[1]));

test('규격표의 수치가 KINDS와 같아요', () => {
  const table = body.slice(body.indexOf('<table'), body.indexOf('</table>'));
  const rows = Object.fromEntries([...table.matchAll(/<tr><th scope="row">([^<]+)<\/th>([\s\S]*?)<\/tr>/g)].map(m => [m[1], m[2]]));
  for (const k of Object.values(KINDS)) {
    const row = rows[k.name];
    assert.ok(row, `${k.name} 행`);
    assert.ok(row.includes(`${k.need}개`), `${k.name} 개수`);
    assert.ok(row.includes(`${kbText(k.maxKB)} 이하`), `${k.name} 용량`);
    for (const [w, h] of k.dims) assert.ok(row.includes(`${w}×${h}`), `${k.name} 크기 ${w}×${h}`);
    if (k.motion) {
      assert.ok(row.includes(`WebP ${k.motion.min}개 이상`), `${k.name} 움직이는 WebP 개수`);
      assert.ok(row.includes(`${k.motion.maxFrames}프레임 이하`), `${k.name} 프레임 상한`);
    } else {
      assert.ok(row.includes('PNG') && !row.includes('WebP'), `${k.name} 형식`);
    }
  }
  assert.ok(body.includes('1080×1260'), '미니 시트 크기');
});

test('종류별 섹션과 FAQ에도 같은 수치가 있어요', () => {
  for (const id of ['mini', 'animmini', 'still', 'anim', 'large']) {
    const k = KINDS[id];
    const sec = body.slice(body.indexOf(`<h3 id="${id}">`)).split('<h3')[1];
    assert.ok(sec.includes(`${k.need}개`), `${id} 개수`);
    assert.ok(sec.includes(`${kbText(k.maxKB)} 이하`), `${id} 용량`);
    for (const [w, h] of k.dims) assert.ok(sec.includes(`${w}×${h}px`), `${id} ${w}×${h}`);
  }
  const faq = body.slice(body.indexOf('id="faq"'));
  for (const s of ['180×180px', '360×360px', '540×540px', '100KB', '500KB', '150KB', '650KB', '1MB', '24프레임 이하', '18프레임 이하', '3개 이상']) assert.ok(faq.includes(s), `FAQ ${s}`);
  assert.deepEqual([...new Set(page.match(/\d*\s?[dp]pi/gi))], ['72dpi'], '안내서에 있는 72dpi만 써요');
});

test('프레임 기준과 출처, 비공식 고지를 표시해요', () => {
  assert.ok(body.includes('움직이는 이모티콘과 큰 이모티콘은 24프레임 이하, 움직이는 미니는 18프레임 이하'));
  for (const p of ['guide', 'animated']) assert.ok(!read(p + '/index.html').includes('직접 읽지 못했어요'), p + ': 옛 단서 문구가 없어요');
  assert.ok(body.includes('카카오 이모티콘 스튜디오가 공개한 안내서(2026년 12월 기준), 바뀔 수 있어요'));
  assert.ok(body.includes('비공식'));
  assert.ok(page.includes('카카오와 관련 없는 개인 도구예요'));
  assert.ok(!/공식 (도구|검수 서비스)입니다|카카오 공식/.test(page));
});

test('head: title·description·canonical, 서비스 이름에는 카카오를 넣지 않아요', () => {
  const title = page.match(/<title>([^<]+)<\/title>/)[1];
  assert.ok(title.includes('카카오톡 이모티콘 규격') && title.includes('(비공식)'));
  const desc = page.match(/name="description" content="([^"]+)"/)[1];
  assert.ok(desc.length <= 120, `description ${desc.length}자`);
  assert.ok(page.includes('<link rel="canonical" href="https://emoticonphoto.com/guide/">'));
  assert.ok(page.includes('<meta property="og:site_name" content="이모티콘 사진관">'));
  assert.ok(page.includes('type="application/rss+xml"'));
  assert.ok(page.includes("manifest-src 'self'"));
  assert.ok(page.includes('카카오톡 이모티콘 제안 전 점검 · 비공식 개인 도구'));
});

test('실행 스크립트는 같은 출처 track.js뿐이고 외부 출처가 없어요', () => {
  assert.deepEqual([...page.matchAll(/<script\b([^>]*)>/gi)].map(m => m[1].trim()).filter(a => a !== 'type="application/ld+json"' && a !== 'src="/assets/track.js" defer'), []);  // 같은 출처 통계 스크립트(assets/track.js)만 허용
  assert.deepEqual([...page.matchAll(/(?:src|href)="(https?:[^"]+)"/g)].map(m => m[1])
    .filter(u => !u.startsWith('https://emoticonphoto.com/') && !u.startsWith('https://github.com/LibrumLego/')), []);
});

test('JSON-LD가 파싱되고 Article·BreadcrumbList만 있어요 (FAQPage 없음)', () => {
  for (const [p, url] of [['guide/index.html', 'guide'], ['mini/index.html', 'mini'], ['animated/index.html', 'animated'], ['margin/index.html', 'margin'], ['still/index.html', 'still'], ['large/index.html', 'large']]) {
    const html = read(p);
    const blocks = ldBlocks(html);
    assert.equal(blocks.length, 1, p);
    const types = blocks[0]['@graph'].map(n => n['@type']);
    assert.deepEqual(types, ['Article', 'BreadcrumbList'], p);
    assert.ok(!/FAQPage/.test(html), `${p} FAQPage 금지`);
    const [a, b] = blocks[0]['@graph'];
    assert.equal(a.inLanguage, 'ko');
    assert.equal(a.datePublished, { margin: '2026-12-12', still: '2026-12-20', large: '2026-12-20' }[url] || '2026-12-11');
    assert.ok(a.dateModified >= a.datePublished);
    assert.equal(a.publisher['@type'], 'Organization');
    assert.equal(a.publisher.name, '이모티콘 사진관');
    assert.equal(a.mainEntityOfPage, `https://emoticonphoto.com/${url}/`);
    assert.deepEqual(b.itemListElement.map(i => i.position), [1, 2]);
    assert.equal(b.itemListElement[1].item, `https://emoticonphoto.com/${url}/`);
    assert.ok(html.includes('<link rel="alternate" type="application/rss+xml"'), `${p} RSS 링크`);
    assert.ok(html.includes('<a href="/guide/">규격 정리</a>'), `${p} footer 링크`);
  }
});

test('mini·animated·still·large 제목에는 카카오를 넣지 않고 description은 120자 이하예요', () => {
  for (const p of ['mini/index.html', 'animated/index.html', 'still/index.html', 'large/index.html']) {
    const html = read(p);
    assert.ok(!/<title>[^<]*카카오/.test(html), p);
    assert.ok(html.match(/name="description" content="([^"]+)"/)[1].length <= 120, p);
  }
  assert.ok(read('mini/index.html').includes('<title>미니 이모티콘 사이즈·규격(180×180·42개)과 시트 검수·분할'));
  assert.ok(read('animated/index.html').includes('<title>움직이는 이모티콘 프레임 수·사이즈·용량: WebP 점검'));
  assert.ok(!/<title>[^<]*카카오/.test(read('index.html')), '홈 제목에 카카오 없음');
});

test('feed.xml이 RSS 2.0이고 항목 주소가 sitemap에 있어요', () => {
  const feed = read('feed.xml');
  assert.ok(feed.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.match(feed, /<rss version="2.0"/);
  // 태그 짝 맞춤(자체 닫힘 제외)
  const stack = [];
  for (const m of feed.matchAll(/<(\/?)([A-Za-z:]+)[^>]*?(\/?)>/g)) {
    if (m[3] || m[0].startsWith('<?')) continue;
    if (m[1]) assert.equal(stack.pop(), m[2], '태그 짝'); else stack.push(m[2]);
  }
  assert.deepEqual(stack, []);
  const items = [...feed.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => m[1]);
  assert.equal(items.length, 6);
  const sitemap = read('sitemap.xml');
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  const links = items.map(i => i.match(/<link>([^<]+)<\/link>/)[1]);
  assert.deepEqual(links, ['https://emoticonphoto.com/guide/', 'https://emoticonphoto.com/mini/', 'https://emoticonphoto.com/animated/', 'https://emoticonphoto.com/margin/', 'https://emoticonphoto.com/still/', 'https://emoticonphoto.com/large/']);
  for (const [i, it] of items.entries()) {
    assert.ok(locs.includes(links[i]), links[i]);
    assert.ok(it.includes(`<guid isPermaLink="true">${links[i]}</guid>`));
    const d = it.match(/<pubDate>([^<]+)<\/pubDate>/)[1];
    assert.match(d, /^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} [+-]\d{4}$/);
    assert.ok(!Number.isNaN(Date.parse(d)));
    assert.ok(/<title>[^<]+<\/title>/.test(it) && /<description>[^<]+<\/description>/.test(it));
    assert.ok(read(links[i].replace('https://emoticonphoto.com/', '') + 'index.html').includes(it.match(/<title>([^<]+)<\/title>/)[1].slice(0, 12)), '피드 제목이 페이지와 비슷해요');
  }
  assert.ok(locs.includes('https://emoticonphoto.com/guide/'));
  assert.match(read('_headers'), /\/feed\.xml\n\s+Content-Type: application\/rss\+xml; charset=utf-8/);
  const redirects = read('_redirects').split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => l.trim().split(/\s+/)[0]);
  assert.equal(redirects.some(f => f === '/feed.xml' || f === '/guide' || f === '/guide/*' || f === '/guide/'), false, '_redirects가 막지 않아요');
});

test('모든 페이지 footer에 /guide/ 링크가 있어요', () => {
  for (const p of ['index.html', 'terms/index.html', 'privacy/index.html', '404.html']) assert.ok(read(p).includes('<a href="/guide/">규격 정리</a>'), p);
});

test('/margin/ 페이지: 제목·설명 길이, 수치, 고지, 스크립트 없음', () => {
  const m = read('margin/index.html');
  const mb = m.slice(m.indexOf('<main'), m.indexOf('</main>'));
  assert.ok(m.includes('<title>이모티콘 글씨 잘림·여백·다크모드 확인법: 작게 봐도 읽히는지 점검 | 이모티콘 사진관</title>'));
  assert.ok(!/<title>[^<]*카카오/.test(m));
  assert.ok(m.match(/name="description" content="([^"]+)"/)[1].length <= 80);
  for (const k of ['og:description', 'twitter:description']) assert.ok(m.match(new RegExp(`${k}" content="([^"]+)"`))[1].length <= 60, k);
  assert.ok(m.includes('<link rel="canonical" href="https://emoticonphoto.com/margin/">'));
  assert.ok(m.includes('<meta property="og:url" content="https://emoticonphoto.com/margin/">'));
  assert.ok(m.includes('https://emoticonphoto.com/assets/og/margin.png?v=1'));
  assert.ok(readFileSync(new URL('../assets/og/margin.png', import.meta.url)).length > 1000);
  assert.ok(m.includes('카카오와 관련 없는 개인 도구예요') && mb.includes('비공식') && mb.includes('공식 심사 기준이 아니에요'));
  assert.ok(mb.includes('카카오 이모티콘 스튜디오가 공개한 안내서(2026년 12월 기준), 바뀔 수 있어요'));
  assert.ok(mb.includes('확인일 2026-12-23, 글 작성 2026-12-12'));
  for (const h of ['왜 끝에 닿으면 문제가 되나요', "사진관의 ‘여백’ 표시 보는 법", '글자는 작게 봐도 읽혀야 해요', '다크모드에서 글자 테두리', '움직이는 이모티콘은 마지막 장면 기준', '제안 전 점검 순서', '자주 묻는 질문']) assert.ok(mb.includes(`>${h}`), h);
  assert.ok(mb.includes('<ol>') && mb.includes('href="/guide/"') && mb.includes('href="/mini/"') && mb.includes('href="/?demo"'));
  // 규격 수치는 KINDS와 같아요
  for (const k of [KINDS.mini, KINDS.large]) for (const [w, h] of k.dims) assert.ok(mb.includes(`${w}×${h}px`), `${k.name} ${w}×${h}`);
  assert.ok(mb.includes('360×360px') && KINDS.still.dims[0].join('×') === '360×360');
  for (const s of ['180×180px', '360×360px', '540×540px', '540×300px', '300×540px']) assert.ok(mb.includes(s), s);
  // 안내문은 앱의 문구와 같아요
  const app = read('index.html');
  for (const s of ['그림이 끝에 닿아요', '잘려 보이지 않는지 확인해 보세요', '그림이 칸 끝에 닿아요', '이어 붙이는 연결 칸이면 괜찮아요']) assert.ok(app.includes(s) && mb.includes(s), s);
  assert.ok(app.includes('touch > (w + h) / 18'));
  assert.ok(!/dpi|ppi|FAQPage/i.test(m));
  assert.ok(read('guide/index.html').includes('href="/margin/"') && read('mini/index.html').includes('href="/margin/"'));
});

// /still/·/large/: 종류 하나를 다루는 가이드. 수치는 KINDS와 같고, 출처·확인일·비공식 고지를 표시해요
for (const [dir, id, ogAlt] of [['still', 'still', '멈춰있는'], ['large', 'large', '큰 이모티콘']]) {
  test(`/${dir}/ 페이지: 수치가 KINDS와 같고 출처·고지·링크가 있어요`, () => {
    const h = read(`${dir}/index.html`);
    const mb = h.slice(h.indexOf('<main'), h.indexOf('</main>'));
    const k = KINDS[id];
    const table = mb.slice(mb.indexOf('<table'), mb.indexOf('</table>'));
    assert.ok(table.includes(`${k.need}개`), '개수');
    assert.ok(table.includes(`${kbText(k.maxKB)} 이하`), '용량');
    for (const [w, h2] of k.dims) assert.ok(table.includes(`${w}×${h2}px`), `${w}×${h2}`);
    if (k.motion) {
      assert.ok(table.includes(`${k.motion.min}개 이상`) && table.includes(`${k.motion.maxFrames}프레임 이하`), '움직이는 WebP·프레임');
      assert.ok(table.includes('WebP') && table.includes('PNG'));
    } else {
      assert.ok(table.includes('PNG') && !table.includes('WebP'), '형식은 PNG만');
    }
    const faq = mb.slice(mb.indexOf('id="faq"'));
    assert.ok(faq.includes(`${k.need}개`) && faq.includes(`${kbText(k.maxKB)} 이하`), 'FAQ 수치');
    for (const [w, h2] of k.dims) assert.ok(faq.includes(`${w}×${h2}px`), `FAQ ${w}×${h2}`);
    // 출처·확인일·비공식 고지
    assert.ok(mb.includes('카카오 이모티콘 스튜디오가 공개한 안내서(2026년 12월 기준), 바뀔 수 있어요'));
    assert.ok(mb.includes('확인일 2026-12-23, 글 작성 2026-12-20'));
    assert.ok(mb.includes('비공식') && h.includes('카카오와 관련 없는 개인 도구예요'));
    assert.ok(!/공식 (도구|검수 서비스)입니다|카카오 공식|dpi|ppi|FAQPage/i.test(h));
    // head
    assert.ok(h.includes(`<link rel="canonical" href="https://emoticonphoto.com/${dir}/">`));
    assert.ok(h.includes(`<meta property="og:url" content="https://emoticonphoto.com/${dir}/">`));
    assert.ok(h.includes(`https://emoticonphoto.com/assets/og/${dir}.png?v=1`));
    assert.ok(h.match(/og:image:alt" content="([^"]+)"/)[1].includes(ogAlt));
    const og = readFileSync(new URL(`../assets/og/${dir}.png`, import.meta.url));
    assert.equal(og.subarray(1, 4).toString(), 'PNG');
    assert.deepEqual([og.readUInt32BE(16), og.readUInt32BE(20)], [1200, 630]);
    for (const key of ['og:description', 'twitter:description']) assert.ok(h.match(new RegExp(`${key}" content="([^"]+)"`))[1].length <= 60, key);
    // 스크립트는 track.js뿐, 외부 출처 없음, 그림은 같은 출처 파일
    assert.deepEqual([...h.matchAll(/<script\b([^>]*)>/gi)].map(m => m[1].trim()).filter(a => a !== 'type="application/ld+json"' && a !== 'src="/assets/track.js" defer'), []);
    assert.deepEqual([...h.matchAll(/(?:src|href)="(https?:[^"]+)"/g)].map(m => m[1]).filter(u => !u.startsWith('https://emoticonphoto.com/') && !u.startsWith('https://github.com/LibrumLego/')), []);
    const figs = [...mb.matchAll(/<figure[\s\S]*?<\/figure>/g)].map(m => m[0]).join('');
    const srcs = [...figs.matchAll(/<img src="([^"]+)"/g)].map(m => m[1]);
    assert.ok(srcs.length >= 3, '비교 그림');
    for (const src of srcs) {
      assert.ok(/^\/assets\/(samples|motion\/v3)\//.test(src), `자체 예시 그림만 써요: ${src}`);
      assert.ok(readFileSync(new URL('..' + src, import.meta.url)).length > 1000, src);
    }
    assert.ok(!/\sstyle=|<style/.test(mb), 'CSP style-src self: 인라인 스타일 없음');
    // 이어지는 링크
    for (const href of ['/guide/', `/?demo=${id}`, '/animated/']) assert.ok(mb.includes(`href="${href}"`), href);
  });
}

test('홈 규격표·규격 정리·움직이는 가이드가 새 가이드로 이어져요', () => {
  const home = read('index.html');
  assert.ok(home.includes('<a class="spec-guide" href="/still/">') && home.includes('<a class="spec-guide" href="/large/">'));
  assert.ok(body.includes('href="/still/"') && body.includes('href="/large/"'));
  assert.ok(read('animated/index.html').includes('href="/large/"'));
  const locs = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  for (const u of ['still', 'large']) assert.ok(locs.includes(`https://emoticonphoto.com/${u}/`), u);
  // 예시 그림은 사진관이 직접 만든 같은 출처 파일이에요 (멈춰있는 예시 PNG는 규격 안)
  const png = readFileSync(new URL('../assets/samples/still-02.png', import.meta.url));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [360, 360]);
  assert.ok(png.length / 1024 <= KINDS.still.maxKB);
});
