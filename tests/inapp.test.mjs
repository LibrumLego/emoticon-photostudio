// 앱 안에서 열었을 때: 앱 알아보기, 다른 브라우저로 여는 주소, 저장됐다고 말하지 않기
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { html, readme, script, declSource, fnSource } from './harness.mjs';

const ctx = vm.createContext({ URLSearchParams, encodeURIComponent });
vm.runInContext([
  declSource('FROM_OK'), declSource('APPS'), fnSource('inAppName'), fnSource('outsideUrl'), fnSource('outsideHref'),
  'globalThis.a = { inAppName, outsideUrl, outsideHref };',
].join('\n'), ctx, { filename: 'index.html#inapp' });
const { inAppName, outsideUrl, outsideHref } = ctx.a;

const AND = 'Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36';
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const UA = {
  kakaoAnd: AND + ' KAKAOTALK/25.10.0 (INAPP)',
  kakaoIos: IOS + ' Mobile/15E148 Safari/604.1 KAKAOTALK 25.10.0',
  naverAnd: AND + ' NAVER(inapp; search; 2000; 12.10.1)',
  naverBlog: AND + ' NAVER(inapp; blog; 100; 8.9.1)',
  naverIos: IOS + ' Version/18.1 Mobile/15E148 Safari/604.1 NAVER(inapp; search; 2000; 12.10.1; 15PRO)',
  instaAnd: AND + ' Instagram 360.0.0.0 Android',
  threadsAnd: AND + ' Barcelona 360.0.0.0 Android',
  otherAnd: AND,
  otherIos: IOS + ' Mobile/15E148',
};
const PLAIN = {
  chromeAnd: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
  safari: IOS + ' Version/18.1 Mobile/15E148 Safari/604.1',
  chromeIos: IOS + ' CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  whale: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Whale/4.29.282.14 Safari/537.36',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
};

test('앱 안이면 앱 이름을 알려 주고, 이름을 모르는 앱은 이 앱이라고 해요', () => {
  const want = { kakaoAnd: '카카오톡', kakaoIos: '카카오톡', naverAnd: '네이버 앱', naverBlog: '네이버 앱', naverIos: '네이버 앱', instaAnd: '인스타그램', threadsAnd: '스레드', otherAnd: '이 앱', otherIos: '이 앱' };
  for (const [k, name] of Object.entries(want)) assert.equal(inAppName(UA[k], false), name, k);
});

test('일반 브라우저와 홈 화면에 설치한 사진관에서는 안내하지 않아요', () => {
  for (const [k, ua] of Object.entries(PLAIN)) assert.equal(inAppName(ua, false), '', k);
  assert.equal(inAppName(UA.otherIos, true), '', '아이폰 홈 화면 앱은 User-Agent에 Safari가 없어요');
  assert.equal(inAppName('', false), '');
});

test('다른 브라우저로 열 주소에는 정해진 from 값만 남아요', () => {
  const at = search => outsideUrl({ origin: 'https://emoticonphoto.com', pathname: '/', search });
  assert.equal(at('?demo&from=blog'), 'https://emoticonphoto.com/?from=blog');
  assert.equal(at('?from=KAKAO&name=secret.png'), 'https://emoticonphoto.com/?from=kakao');
  assert.equal(at('?from=other&q=1'), 'https://emoticonphoto.com/');
  assert.equal(at(''), 'https://emoticonphoto.com/');
});

test('카카오톡은 카카오톡 주소, 이름을 아는 안드로이드 앱은 크롬 주소, 나머지는 주소 복사만', () => {
  const url = 'https://emoticonphoto.com/?from=kakao', enc = encodeURIComponent(url);
  for (const k of ['kakaoAnd', 'kakaoIos']) assert.equal(outsideHref(UA[k], '카카오톡', url), 'kakaotalk://web/openExternal?url=' + enc);
  const intent = `intent://emoticonphoto.com/?from=kakao#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${enc};end`;
  for (const [k, app] of [['naverAnd', '네이버 앱'], ['instaAnd', '인스타그램'], ['threadsAnd', '스레드']]) assert.equal(outsideHref(UA[k], app, url), intent, k);
  // 앱이 이 주소를 모르면 오류 화면으로 넘어가 버릴 수 있어서, 확실하지 않으면 링크를 주지 않아요
  for (const [k, app] of [['naverIos', '네이버 앱'], ['otherAnd', '이 앱'], ['otherIos', '이 앱']]) assert.equal(outsideHref(UA[k], app, url), '', k);
});

test('앱 안에서는 받았다고 말하지 않고, 안내는 처음에 숨겨져 있어요', () => {
  const fix = fnSource('fixDownload');
  assert.match(fix, /\$\{inApp \? '만들었어요' : '받았어요'\}/);
  assert.match(fix, /inApp \? ' ' \+ maybeSaved\(\)/);
  assert.match(script, /if \(inApp\) \{ \$\('#fixNote'\)\.textContent = `낱장 PNG/);
  assert.match(html, /class="fix-box in-app" id="inAppIntake" hidden/);
  assert.match(html, /class="fix-box in-app" id="inAppDesk" hidden/);
  assert.match(readme, /\*\*앱 안에서 열었을 때:\*\*/);
  // 앱 이름은 화면 안내에만 써요. 통계 함수에는 들어가지 않아요
  assert.doesNotMatch(fnSource('track') + fnSource('trackUrl') + fnSource('trackRef'), /inApp|APPS/);
  for (const call of script.match(/\btrack(?:Once)?\([^;]*;/g)) assert.doesNotMatch(call, /inApp/);
});
