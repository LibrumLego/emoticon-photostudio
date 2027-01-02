# 이모티콘 사진관

카카오톡 이모티콘 PNG·WebP를 제안하기 전에 점검하는 무료 웹 도구예요. 이미지는 서버로 전송되지 않고 브라우저 안에서만 처리돼요.

**사이트:** https://emoticonphoto.com/ · 예시 바로 보기: https://emoticonphoto.com/?demo

## 기능
- **피드백 알림** — 메일 안내가 있는 화면에서 받은 주제·글·접수 시각을 운영자 Gmail에 10분마다 모아 보내요. 메일 사본은 운영자가 별도 관리해요. 발송 방법과 재시도 기준은 [알림 설정](.github/feedback-alerts/README.md)에 있어요.
- **피드백** — 상단과 하단, 검사 후 한 탭에서 한 번 뜨는 안내에서 열어요. 보내기를 눌러야 주제와 글(180자 이내)을 같은 출처의 `/api/feedback`으로 보내요. 파일이나 검사 결과는 첨부하지 않아요. 글은 통계나 브라우저 저장소에 남기지 않아요.
- **접수 확인** — Cloudflare 대시보드의 Workers KV에서 운영용 `photo-feedback`의 키를 열면 접수 일시(UTC), 주제, 글을 볼 수 있어요. 90일 뒤 자동 만료되며 공개 조회 경로는 없어요. Pages의 `FEEDBACK` 바인딩은 미리보기에서 별도 `photo-feedback-preview`를 사용해요. 접수 함수는 같은 IP의 반복 전송을 인스턴스별로 분당 4회까지 허용해요.
- **규격 검수:** 개수, 크기, 용량, 형식, 빈칸, 투명 배경(흰색·둥근 네모 판 포함), 움직이는 WebP의 개수와 프레임 수를 확인해요. 그림 뒤에는 투명 표시용 바둑판 무늬가 깔려요. 이것이 규격 위반이고 빨강으로 표시해요.
- **그림 한 장부터:** 세트가 아니어도, 크기가 규격과 달라도 한 장만 올리면 대화방에서 보이는 모습을 밝은 방과 어두운 방에서 맨 먼저 보여 줘요. 크기가 다르면 아래 「크기 맞춰 받기」로 받을 그림을 그대로 보여 줘요. 규격과 3% 안쪽으로 가까우면 그 종류로, 아니면 고른 종류로 보고, 종류를 고른 적이 없으면 멈춰있는으로 봐요(`loneKind`). 개수와 움직이는 WebP 수는 위반으로 세지 않고 참고로만 보여 줘요. 1080×1080px처럼 360px 칸 시트와 크기가 같은 PNG는 그림이 칸 경계를 넘어 이어지면 한 장으로 보고(`isOneDrawing`, 32칸이면 늘 시트예요), 안내 줄의 버튼으로 나눠 보기와 한 장 보기를 바꿀 수 있어요. 이때 쓰려고 올린 파일을 탭 메모리에 들고 있다가 다음 파일을 올리면 버려요.
- **크기 맞춰 받기:** 크기만 틀린 정지 그림(PNG·정지 WebP)을 규격 크기의 PNG로 다시 만들어 내려받아요. 그림이 규격 안에 들어가면 줄이지 않고 비어 있는 가장자리만 잘라 내거나 투명하게 채우고, 그림이 더 크면 비율대로 줄여요. 작은 그림은 흐려지지 않게 키우지 않아요. 큰 이모티콘은 세 크기 중 비율이 가장 가까운 크기로 맞춰요. 칸 상세에서 한 장씩, 결과 화면 위 버튼으로 여러 장을 ZIP 하나로 받을 수 있어요(이름은 올린 파일 이름 그대로, 확장자만 .png). 움직이는 WebP는 PNG로 바꾸면 움직임이 사라져서 맞추지 않고 이유를 알려 줘요. 올린 원본과 검사 결과는 바꾸지 않으니, 받은 파일로 원본을 바꿔 다시 올리면 이전 검사와 비교돼요. 통계에는 받았다는 사실과 종류·파일 개수 구간만 보내요(`fix`).
- **한 장으로 모으기:** 검사한 이모티콘을 하늘색 대화방 배경에 모두 모은 PNG 한 장을 만들어요. 스레드나 인스타그램에 바로 올릴 그림이에요. 폭은 1080px이고 비율은 1.91:1부터 4:5까지예요(`collagePlan`). 결과 화면 위 버튼을 누르면 그림을 먼저 보여 주고, 거기서 받거나 기기의 공유 창으로 넘겨요(파일 공유를 지원하는 휴대폰·태블릿에서만 공유하기가 보여요). 두 칸 이상일 때만 버튼이 나와요. 빈칸, 열 수 없는 파일, 여러 장에 섞인 시트 크기 파일은 빼고, 움직이는 이모티콘은 검사에 쓰는 한 장면만 넣어요. 그림마다 가로세로 비율을 지켜서 칸에 맞추고, 작은 원본은 흐려지지 않게 1.6배까지만 키워요. 그림 아래에는 「이모티콘 사진관」을 작게 넣어요. 그림은 탭 메모리에서만 만들고 창을 닫으면 지워요. 통계에는 받거나 공유했다는 사실과 종류만 보내요(`collage`).
- **앱 안에서 열었을 때:** 카카오톡·네이버 앱처럼 앱 안에 뜬 브라우저는 여기서 만든 파일(blob)을 저장하지 못하는 경우가 많아요([카카오 데브톡 운영자 답변, 2025-10-14](https://devtalk.kakao.com/t/topic/146696)). 브라우저 정보(User-Agent)로 앱 안인지 보고, 올리기 전과 받을 파일이 있을 때 다른 브라우저로 여는 버튼과 주소 복사를 보여 줘요(한 장만 올렸으면 대화방 모습이 먼저 보이게, 받기를 누른 다음에요). 저장됐는지 알 수 없어서 ‘받았어요’ 대신 ‘만들었어요’라고 해요. 카카오톡은 카카오톡 주소, 이름을 아는 안드로이드 앱은 크롬을 부르는 주소로 열고, 그 밖의 앱은 주소 복사만 보여 줘요. 이 확인은 화면 안내에만 쓰고 보내지 않아요.
- **보기 점검(참고):** 다크모드에서 묻히는 그림과 가장자리 여백을 참고로 보여 줘요. 안내서의 규격이 아니라서 빨강으로 세지 않아요.
- **종류별 안내:** 종류를 고르면 첫 화면의 규격 요약, 세부 안내, 파일 선택창의 허용 형식이 그 종류에 맞게 바뀌고, 결과 화면 접수증에서도 접어서 볼 수 있어요. 예시도 고른 종류의 규격(42/35/32/24/16개)으로 나와요. 움직이는 종류(움직이는 미니·움직이는·큰)는 고르면 공개 미리보기 WebP 한 장을 불러오고, 예시를 실행하면 그 종류에 필요한 공개 WebP만 불러와요.
- **잘못 올려도 친절하게:** 파일 크기가 다른 종류의 규격과 맞으면 종류를 바꿔서 검사하고 알려 줘요. 크기가 같은 종류(미니와 움직이는 미니, 멈춰있는과 움직이는)는 WebP가 3개 이상이거나 한 장만 올린 파일이 WebP면 움직이는 쪽으로 바꿔요(`kindFor`). 단일 파일이 비어 있거나 열리지 않거나, 형식이 다르거나, 한도(가로·세로 4096px, 20MB)를 넘거나, 크기가 틀린 시트로 보이면(`looksTiled`) 이전 결과를 그대로 두고 오류만 보여 줘요. 화면 어디에나 끌어다 놓을 수 있어요.
- **실제 크기·비슷한 짝:** 실제 채팅 크기로 줄인 모습을 먼저 보고, 24px로 줄였을 때 가장 비슷해 보이는 짝 8개를 참고로 확인해요.
- **테마 갤러리:** 카카오톡을 참고한 색 견본 12종에서 같은 대화를 비교해요. 내 대화방에는 직접 고른 배경 사진과 말풍선 색을 적용할 수 있어요. 사진은 현재 페이지에서만 사용해요.
- **인쇄·PDF:** 접수증과 칸 목록, 실제 크기·비슷한 짝을 한 번에 출력해요. 결과가 나타나는 중에 눌러도 모든 칸이 또렷하게 찍히고, 다크모드 띠와 말풍선 색은 브라우저의 배경 인쇄 설정과 상관없이 남아요.
- **키보드:** 화면 탭(규격 검수·실제 크기·비슷한 짝·테마 갤러리)은 좌우 화살표·Home·End로 옮길 수 있어요.

## 지원 종류
| 종류 | 개수 | 크기 | 용량 | 형식 |
|---|---|---|---|---|
| 미니 | 42 | 180×180 | 100KB | PNG |
| 움직이는 미니 | 35 | 180×180 | 500KB | WebP 3개 이상(실제로 움직여야 해요) + PNG, 18프레임 이하 |
| 멈춰있는 | 32 | 360×360 | 150KB | PNG |
| 움직이는 | 24 | 360×360 | 650KB | WebP 3개 이상(실제로 움직여야 해요) + PNG, 24프레임 이하 |
| 큰 이모티콘 | 16 | 540×540 / 540×300 / 300×540 | 1MB | WebP 3개 이상 + PNG, 24프레임 이하 |
| 네이버 OGQ 스티커 (`/ogq/`) | 24 (+ 메인 1·탭 1) | 740×640 (메인 240×240, 탭 96×74) | 1MB | PNG, 투명 배경, RGB, 72dpi 이상 |

규격은 카카오 이모티콘 스튜디오가 공개한 안내서를 바탕으로 했어요(2026년 12월 기준). 규격은 바뀔 수 있어요. 다섯 종류 페이지(`emoticonstudio.kakao.com/guide/image/` 아래 `still-mini`·`animated-mini`·`still`·`animated`·`big`)를 2026-12-23에 모두 확인했고, 프레임 기준은 움직이는·큰 24, 움직이는 미니 18이에요. 네이버 OGQ 스티커(`/ogq/`) 규격은 OGQ 크리에이터 스튜디오 공식 가이드(가이드 날짜 2026-09-08)를 2027-01-02에 확인했어요.

카카오·네이버·OGQ와 무관한 개인 도구예요. 공식 검수가 아니에요. 카카오톡은 (주)카카오의 상표예요.

## 파일 구조
- `index.html`은 홈과 검사 도구, `guide/index.html`은 다섯 종류 규격을 한 번에 정리한 글(`tests/guide.test.mjs`가 `KINDS`와 같은지 확인해요), `mini/index.html`은 미니 시트 검수·분할 가이드예요. `margin/index.html`은 글씨 잘림·여백·다크모드 확인법 가이드예요(`tests/guide.test.mjs`가 확인해요). `animated/index.html`은 움직이는·움직이는 미니·큰 이모티콘 WebP 점검 가이드예요(규격 수치는 `KINDS`와 같아야 하고 `tests/animated.test.mjs`가 확인해요). `still/index.html`은 멈춰있는 이모티콘(360×360·32개·150KB PNG, 360px 시트) 가이드, `large/index.html`은 큰 이모티콘(세 가지 크기·16개·1MB) 가이드예요(`tests/guide.test.mjs`가 `KINDS`와 같은지 확인해요). `make/index.html`은 처음 만드는 사람을 위한 만들기 순서 7단계예요. 순서·심사 기간·이름 글자 수·아이콘 크기는 스튜디오 작가 안내서(`emoticonstudio.kakao.com/guide`)와 운영 원칙(`/guideline`)을 2026-12-27에 읽고 적었어요. 안내서가 바뀌면 이 페이지도 같이 고쳐요. 두 페이지의 예시 그림은 사진관 데모에서 뽑은 자체 제작 그림(`assets/samples/`, `assets/motion/v3/`)이에요.
- `ogq/index.html`, `assets/ogq.js`, `assets/ogq.css`는 네이버 OGQ 스티커 전용 페이지예요. 크기가 다른 그림을 투명 여백을 자르고 740×640px 24개로 맞추며, 흰 테두리·단색 배경 지우기·24칸(6×4·4×6) 시트 나누기·메인(240×240)·탭(96×74) ZIP 받기와 제출 전 점검을 모두 브라우저 메모리에서만 처리해요. 아래에 OGQ 규격·반려 사유·AI 표시 규칙·카카오와의 차이·FAQ를 정리했어요(`tests/ogq.test.mjs`가 확인해요).
- `feed.xml`은 가이드·OGQ 여덟 페이지(`/guide/`·`/mini/`·`/animated/`·`/margin/`·`/still/`·`/large/`·`/make/`·`/ogq/`)의 RSS 2.0 피드예요(네이버 서치어드바이저 RSS 제출용). 가이드를 추가·고치면 항목과 `pubDate`를 같이 고치고, `sitemap.xml`의 lastmod도 맞춰요.
- `terms/index.html`은 이용약관, `privacy/index.html`은 개인정보 처리방침이에요(시행일 2026-12-01). 통계 항목을 바꾸면 이 둘과 아래 "익명 통계"를 함께 고쳐요.
- `404.html`은 Cloudflare Pages에서 일치하는 경로가 없을 때 보여 주는 404 페이지예요. 가이드와 404는 `assets/guide.css`를 같이 쓰고 스크립트 없이 열려요.
- `assets/motion/v3/`에는 사진관 친구들 8프레임 WebP 예시가 있어요(움직이는 미니 9개, 움직이는 9개, 큰 5개). 정지 그림과 동작의 원화는 `index.html`의 `drawFriend`와 `renderSample`에서 만들어요. 긴 캐시 때문에 그림을 교체할 때는 새 파일명을 `motionId`에 반영해요. 큰 1번은 `large-01-wag.webp`예요. 폴더 버전이 바뀌면 CSP 허용 경로도 같이 바꿔요.
- `.well-known/security.txt`는 보안 문의 연락처예요. `Expires`(2027-11-30)가 지나기 전에 날짜를 새로 바꿔요.
- `sw.js`, `manifest.webmanifest`, `assets/icons/`는 설치·오프라인 지원(PWA)이에요. 아이콘은 `favicon.svg`를 렌더링해서 만든 PNG예요.
- `7a8f3f1ff9dba6cfa4b8b25c5794a2f5.txt`는 IndexNow(네이버·Bing 등에 새 주소를 바로 알리는 방식) 소유 확인 키예요. 지우지 마세요. 페이지를 추가·크게 바꾸면 `sitemap.xml`의 lastmod를 그날로 고치고, 배포 뒤 아래처럼 알려요(구글은 IndexNow를 쓰지 않아 서치콘솔 sitemap으로 알려요).
  ```bash
  for ep in https://searchadvisor.naver.com/indexnow https://api.indexnow.org/indexnow; do curl -s -o /dev/null -w "%{http_code} $ep
" -X POST "$ep" -H "Content-Type: application/json; charset=utf-8" -d '{"host":"emoticonphoto.com","key":"7a8f3f1ff9dba6cfa4b8b25c5794a2f5","keyLocation":"https://emoticonphoto.com/7a8f3f1ff9dba6cfa4b8b25c5794a2f5.txt","urlList":["https://emoticonphoto.com/","https://emoticonphoto.com/mini/","https://emoticonphoto.com/animated/","https://emoticonphoto.com/guide/","https://emoticonphoto.com/margin/","https://emoticonphoto.com/still/","https://emoticonphoto.com/large/","https://emoticonphoto.com/make/","https://emoticonphoto.com/ogq/"]}'; done
  ```
- `_redirects`는 사이트에 쓰지 않는 저장소 파일(문서, `tests/`, `docs/`, 설정 파일)이 공개 주소에서 열리지 않게 해요. 루트에 새 내부 파일을 추가하면 여기에도 추가해요.

## 개발 메모
- **보안:** CSP의 `connect-src`는 익명 통계용 `https://gateway.umami.is`와 공개 예시 `https://emoticonphoto.com/assets/motion/v3/`, 피드백 `https://emoticonphoto.com/api/feedback`만 허용해요. 예시 요청은 동일 출처에서만 실행하고 쿠키·리퍼러를 보내지 않아요. 로컬에서 움직이는 예시를 테스트할 때는 정식 호스트를 로컬 테스트 서버로 매핑하거나 테스트 응답의 예시 허용 경로를 로컬 서버로 지정해요. 올린 파일과 검사 결과는 기기 안에서만 처리해요. 서비스 워커(`sw.js`)의 요청은 서비스 워커 자체의 CSP(`_headers`)를 따르고, 같은 출처의 GET만 다뤄요.
- **글꼴:** 모두 이 사이트에서 받아요(외부 CDN 요청 없음, CSP `font-src 'self'`). 첫 화면은 `assets/fonts/sajingwan-sans-<해시>.woff2` 하나(약 125KB)만 받아요. Pretendard Variable v1.3.9에서 홈에 나오는 글자만 남긴 OFL 수정본이라 예약 이름 때문에 이름을 Sajingwan Sans로 바꿨어요. 거기 없는 글자(올린 파일 이름 등)는 고치지 않은 원본 dynamic-subset 조각(`assets/fonts/pretendard-1.3.9/`, 원본 SRI `sha384-GIdEBaqGN9mNkDkMkzMHW8EKUqtpPIe/sLj1X7DIrnc9uPtLROJgmuDlh+3rBw0j` CSS와 같은 규칙)이 필요한 것만 받아 그려요. 홈 문구를 많이 바꾸면 `python tools/font-subset.py <PretendardVariable.woff2>`로 다시 만들어요(파일 이름과 `index.html` 주소가 바뀌어요, 인라인 스크립트는 그대로). 라이선스는 `assets/fonts/OFL.txt`, 바꾼 내용은 `assets/fonts/FONTLOG.txt`.
- **예시 그림 글자**는 웹폰트가 받아진 뒤 그려요. 폰트가 막혀도 2초 뒤 시스템 글꼴로 그려요.
- **움직이는 예시 WebP**를 다시 만들 때는 각 예시를 8장면 PNG로 렌더링하고, 공유 128색 팔레트 + 무손실 VP8L로 묶어 `assets/motion/v3/종류-번호.webp`로 넣어요(로컬 `qa/encode-motion.py` 방식).
- **인라인 스크립트를 고치면** `index.html`의 CSP `script-src` 해시를 다시 맞춰요. 아래 명령의 결과를 `'sha256-…'` 자리에 넣어요.
  ```bash
  node -e "const s=require('fs').readFileSync('index.html','utf8');const m=s.match(/<script>([\s\S]*?)<\/script>/);console.log('sha256-'+require('crypto').createHash('sha256').update(m[1].replace(/\r\n/g,'\n')).digest('base64'))"
  ```
  HTML은 줄바꿈을 LF로 바꿔서 읽으니, 해시도 CRLF를 LF로 바꾼 글자로 계산해야 해요(`replace(/\r\n/g,'\n')`).
- **오프라인·설치(PWA):** `sw.js`가 사이트 자체의 공개 파일(홈·가이드·약관·방침·404·CSS·아이콘)만 브라우저 Cache Storage에 담아요. 올린 파일·파일 이름·검사 결과·배경 사진은 캐시하지 않고, 다른 출처(통계)와 GET이 아닌 요청은 건드리지 않아요. 페이지 탐색은 네트워크 우선이라 온라인이면 항상 최신 규격으로 검사하고, 끊겼을 때만 캐시를 써요. 새 버전의 워커는 열린 탭이 모두 닫힌 뒤에 바뀌어요(`skipWaiting`을 쓰면 배포 직후 다시 여는 화면이 가끔 멈춰서 뺐어요). 움직이는 예시 WebP(`assets/motion/v3/`)와 글꼴(`assets/fonts/`)은 처음 받을 때 담아 두는 런타임 캐시예요.
  - **VERSION 올리기:** `index.html`, `mini/`·`animated/`·`guide/`·`margin/`·`still/`·`large/`·`make/`·`terms/`·`privacy/`의 HTML, `404.html`, `assets/guide.css`, 아이콘, `manifest.webmanifest`, `favicon.svg`, `apple-touch-icon.png`, 또는 `sw.js`의 `PRECACHE` 목록을 바꾸면 VERSION을 올려요. 계산은 `node tests/pwa-version.mjs`(값 출력), `node tests/pwa-version.mjs --write`(sw.js에 반영)이고, 어긋나면 `npm test`가 실패해요. 안내 페이지가 함께 쓰는 `assets/guide.css`와 `assets/track.js`는 주소 뒤에 내용 해시(`?v=`)를 붙여요. 옛 파일을 저장해 둔 방문자도 새 페이지를 새 스타일로 보게 하려는 거예요. `--write`가 HTML과 `PRECACHE`의 주소까지 같이 고쳐요.
  - **서비스 워커 끄기(킬 스위치):** 문제가 생기면 `sw.js`를 아래 내용으로 바꿔 배포해요. 브라우저가 새 `sw.js`를 받으면 캐시를 모두 지우고 등록을 해제해요(`sw.js`는 `no-cache`라 바로 반영돼요). 그 뒤 `index.html`의 등록 코드도 지워요.
    ```js
    self.addEventListener('install', () => self.skipWaiting());
    self.addEventListener('activate', event => {
      event.waitUntil((async () => {
        for (const name of await caches.keys()) await caches.delete(name);
        await self.registration.unregister();
        for (const c of await self.clients.matchAll()) c.navigate(c.url);
      })());
    });
    ```
- **테스트 이미지**는 `qa/`나 `_test/`에 두고 커밋하지 않아요(`.gitignore`에 있어요).
- **자동 테스트:** `npm test`(Node 22 이상, 설치할 패키지 없음). `tests/`가 `index.html`의 인라인 스크립트에서 판정·통계 함수를 그대로 꺼내 검사해요. 헤더·WebP 프레임·시트 경계, 칸 판정 경계값, 통계 항목과 요청 0건 조건, CSP 해시, README 규격표 일치를 확인해요. 테스트 이미지는 코드로 합성해서 개인 이미지가 필요 없어요. push와 PR마다 GitHub Actions에서도 실행돼요. 설계 배경은 `docs/CASE_STUDY.md`에 있어요.

## 익명 통계 (Umami Cloud)
방문 수와 기능 사용 횟수만 익명으로 세요. 파일 이름, 이미지, 배경 사진, 크기·용량 숫자, 검사 결과는 보내지 않아요.
- **보내는 것:** 방문 및 이벤트에는 페이지 경로(예시 링크는 `?demo`, 홍보 링크는 허용된 `?from=` 값만 포함), 호스트, 페이지 제목, 브라우저 언어, 화면 해상도가 포함돼요. 방문 외에 `upload`(종류, 파일 개수 구간 1·2-10·11-50·51+, 시트 여부, 종류 자동 전환 여부 — `/ogq/` 업로드는 `kind: 'ogq'`), `sample`(종류), `tab`(실제 크기·비슷한 짝 또는 테마 갤러리), `print`, `zip`(시트 낱장 ZIP 내려받기, 종류), `fix`(크기 맞춘 PNG 내려받기, 종류와 파일 개수 구간, 종류·구간별 첫 1회), `collage`(세트를 모은 그림 한 장 받기·공유, 종류, 종류별 첫 1회, 예시는 세지 않음), `share`(주소 복사), `guide`(사용법·종류별 안내·체크리스트 펼치기), `contact`(문의 링크 클릭), `filter`(검정 배경 또는 표시가 있는 칸만 켜기), `skin`(대화방 색 견본·밝기·직접 고르기·배경 사진 적용), `scene`(대화 상황 전환), `go`(안내·OGQ 페이지에서 검사 화면으로 가는 링크 클릭, `page`는 `guide`·`make`·`ogq`·`mini`·`animated`·`margin`·`still`·`large`, 페이지당 첫 1회) — `tab`·`zip`·`fix`·`collage`·`share`·`guide`·`contact`·`filter`·`skin`·`scene`은 페이지를 열 때마다 항목당 첫 1회만 보내요.
- **안 보내는 경우:** 로컬이나 파일로 연 경우, 브라우저의 Do Not Track 또는 Global Privacy Control이 켜진 경우, 주소에 `?notrack`이 있는 경우, 자동화 브라우저(`navigator.webdriver`)이거나 User-Agent가 검색·미리보기 봇·헤드리스 브라우저인 경우(`BOT_UA`). 카카오톡·네이버·다음·스레드 앱 안 브라우저는 사람으로 세요(테스트로 확인)
- **운영자 자기 방문 제외:** 주소 끝에 `?notrack`을 붙이면 그 주소로 연 페이지에서는 보내지 않아요.
- 보내는 주소는 `https://gateway.umami.is/api/send` 하나예요. 외부 추적 스크립트는 넣지 않아요.
- 요청에는 이 사이트의 Umami 사이트 ID(`website`, `x-umami-website-id` 헤더)와 호스트 헤더가 함께 가고, 쿠키는 보내지 않아요(`credentials: 'omit'`). 이벤트 값은 모두 고정 영어 코드(`mini`·`animmini`·`still`·`anim`·`large`, `look`·`themes`, `howto`·`spec`·`checklist`, `night`·`only_bad`, `preset`·`tone`·`color`·`photo`, `couple`·`group`·`work`)로 보내요.
- **안내·OGQ 페이지 통계:** `/guide/`·`/mini/`·`/animated/`·`/margin/`·`/still/`·`/large/`·`/make/`·`/ogq/`는 `assets/track.js`가 같은 규칙(호스트 제한·DNT·GPC·`?notrack`·webdriver·`BOT_UA`)으로 방문 1회와 `go` 1회만 보내요. `/ogq/`는 실제 파일 업로드 시 `assets/ogq.js`가 허용된 `upload`(`kind: 'ogq'`, 파일 개수 구간, 시트 여부, `switched: false`)만 추가로 보내요. 이 페이지들의 CSP는 `script-src 'self'`, `connect-src https://gateway.umami.is`예요. `terms`·`privacy`·404는 세지 않아요.
- **유입 사이트(referrer):** 다른 출처에서 왔을 때만 `document.referrer`의 출처(`https://example.com/`)만 `referrer`로 보내요. 경로와 검색어는 버려요. 같은 출처면 보내지 않아요.
- **홍보 링크 출처 표시(`?from=`):** 정해진 값 `threads`·`blog`·`cafe`·`insta`·`x`·`kakao`·`band`·`qr`만 `url`에 `?from=값`으로 남겨요(대소문자는 소문자로 바꿔요). 다른 값과 다른 쿼리는 버리고 원래 쿼리 문자열은 보내지 않아요. 값을 늘릴 때는 `index.html`의 `FROM_OK`, `assets/track.js`, 이 목록, 테스트를 함께 고쳐요. 예시 링크:
  - `https://emoticonphoto.com/?from=threads`
  - `https://emoticonphoto.com/mini/?from=blog`
  - `https://emoticonphoto.com/animated/?from=cafe`
  - `https://emoticonphoto.com/guide/?from=qr`
