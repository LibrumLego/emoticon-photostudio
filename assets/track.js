// 안내 페이지(/guide/, /make/, /ogq/, /mini/, /animated/, /margin/, /still/, /large/) 익명 통계. 규칙은 index.html의 통계 코드와 같아요.
// 보내는 것: 방문 1회, go(page) 1회. 경로·출처 도메인·정해진 from 값만 가고 쿠키는 보내지 않아요.
(() => {
  const UMAMI = { website: 'c2701a57-300d-43ba-8bb2-024a4d6f359f', endpoint: 'https://gateway.umami.is/api/send', hosts: ['emoticonphoto.com'] };
  const BOT_UA = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|scrap|preview|facebookexternalhit|yeti|daumoa/i;
  const FROM_OK = ['threads', 'blog', 'cafe', 'insta', 'x', 'kakao', 'band', 'qr'];
  const PAGES = ['guide', 'make', 'ogq', 'mini', 'animated', 'margin', 'still', 'large'];
  function trackOn() {
    try {
      if (!UMAMI.hosts.includes(location.hostname)) return false;
      if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return false;
      if (new URLSearchParams(location.search).has('notrack')) return false;
      if (navigator.webdriver) return false;
      if (BOT_UA.test(navigator.userAgent || '')) return false;
      return true;
    } catch { return false; }
  }
  function trackUrl() {
    const f = (new URLSearchParams(location.search).get('from') || '').toLowerCase();
    return location.pathname + (FROM_OK.includes(f) ? '?from=' + f : '');
  }
  function trackRef() {
    try {
      const r = document.referrer;
      if (!r) return '';
      const o = new URL(r).origin;
      return o === location.origin || o === 'null' ? '' : o + '/';
    } catch { return ''; }
  }
  function send(name, data) {
    if (!trackOn()) return;
    try {
      const payload = { website: UMAMI.website, hostname: location.hostname, url: trackUrl(), title: document.title, language: navigator.language, screen: `${window.screen.width}x${window.screen.height}` };
      const ref = trackRef();
      if (ref) payload.referrer = ref;
      if (name) { payload.name = name; if (data) payload.data = data; }
      fetch(UMAMI.endpoint, { method: 'POST', keepalive: true, credentials: 'omit', headers: { 'Content-Type': 'application/json', 'x-umami-website-id': UMAMI.website, 'x-umami-hostname': location.hostname }, body: JSON.stringify({ type: 'event', payload }) }).catch(() => {});
    } catch {}
  }
  send();
  let went = false;
  document.addEventListener('click', e => {
    if (went) return;
    const a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    const h = a.getAttribute('href') || '';
    if (h !== '/' && !h.startsWith('/?')) return;
    const page = location.pathname.split('/')[1];
    if (!PAGES.includes(page)) return;
    went = true;
    send('go', { page });
  });
})();
