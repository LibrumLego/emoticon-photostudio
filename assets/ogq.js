// 네이버 OGQ 스티커 만들기 도구 (/ogq/).
// 업로드한 그림, 파일 이름, 처리 결과는 모두 이 탭의 메모리에서만 다루고 서버로 보내지 않아요.
(() => {
  /* ===== 규격 및 상한 (OGQ 크리에이터 스튜디오 공식 가이드 2026-09-08, 2027-01-02 확인) ===== */
  const OGQ = {
    need: 24,
    sticker: { w: 740, h: 640, pad: 14, stroke: 10 },
    main: { w: 240, h: 240, pad: 8, stroke: 4 },
    tab: { w: 96, h: 74, pad: 4, stroke: 2 },
    maxKB: 1024,
    upscaleWarn: 1.35,
    similarMaxDiff: 22,
  };
  const MAX_FILES = 100;
  const MAX_BYTES = 20 * 1024 * 1024;
  const MAX_SIDE = 4096;
  const ALLOWED_EXT = ['png', 'webp', 'jpg', 'jpeg'];

  /* ===== 익명 통계 (허용된 upload 이벤트만, 로컬·DNT·GPC·notrack·봇은 0건) ===== */
  const UMAMI = { website: 'c2701a57-300d-43ba-8bb2-024a4d6f359f', endpoint: 'https://gateway.umami.is/api/send', hosts: ['emoticonphoto.com'] };
  const BOT_UA = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|scrap|preview|facebookexternalhit|yeti|daumoa/i;
  const FROM_OK = ['threads', 'blog', 'cafe', 'insta', 'x', 'kakao', 'band', 'qr'];
  const fileBand = n => (n <= 1 ? '1' : n <= 10 ? '2-10' : n <= 50 ? '11-50' : '51+');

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
  function trackUpload(count, sheet) {
    if (!trackOn()) return;
    try {
      const payload = {
        website: UMAMI.website,
        hostname: location.hostname,
        url: trackUrl(),
        title: document.title,
        language: navigator.language,
        screen: `${window.screen.width}x${window.screen.height}`,
        name: 'upload',
        data: { kind: 'ogq', files: fileBand(count), sheet: Boolean(sheet), switched: false },
      };
      const ref = trackRef();
      if (ref) payload.referrer = ref;
      fetch(UMAMI.endpoint, {
        method: 'POST',
        keepalive: true,
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json', 'x-umami-website-id': UMAMI.website, 'x-umami-hostname': location.hostname },
        body: JSON.stringify({ type: 'event', payload }),
      }).catch(() => {});
    } catch {}
  }

  /* ===== 순수 유틸 (파일 헤더, 정렬, 맞춤, 배경 지우기, 유사도, ZIP, 인앱 브라우저) ===== */
  const extOf = name => (String(name || '').split('.').pop() || '').toLowerCase();
  const sortNatural = list => [...list].sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));
  const kbText = kb => (kb >= 1024 ? `${(kb / 1024).toFixed(2)}MB` : `${kb < 10 ? kb.toFixed(1) : Math.round(kb)}KB`);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function imageDims(dv) {
    const n = dv.byteLength;
    const s = o => String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
    if (n >= 24 && dv.getUint32(0) === 0x89504e47) return [dv.getUint32(16), dv.getUint32(20)];
    if (n >= 10 && s(0) === 'GIF8') return [dv.getUint16(6, true), dv.getUint16(8, true)];
    if (n >= 30 && s(0) === 'RIFF' && s(8) === 'WEBP') {
      const tag = s(12);
      if (tag === 'VP8X') return [1 + dv.getUint8(24) + (dv.getUint8(25) << 8) + (dv.getUint8(26) << 16), 1 + dv.getUint8(27) + (dv.getUint8(28) << 8) + (dv.getUint8(29) << 16)];
      if (tag === 'VP8 ') return [dv.getUint16(26, true) & 0x3fff, dv.getUint16(28, true) & 0x3fff];
      if (tag === 'VP8L') { const v = dv.getUint32(21, true); return [(v & 0x3fff) + 1, ((v >>> 14) & 0x3fff) + 1]; }
    }
    if (n >= 4 && dv.getUint8(0) === 0xff && dv.getUint8(1) === 0xd8) {
      let o = 2;
      while (o + 4 < n) {
        if (dv.getUint8(o) !== 0xff) { o++; continue; }
        while (o < n && dv.getUint8(o) === 0xff) o++;
        if (o >= n) break;
        const m = dv.getUint8(o++);
        if (m === 0xd9 || m === 0xda) break;
        if (m >= 0xd0 && m <= 0xd8) continue;
        if (o + 2 > n) break;
        const len = dv.getUint16(o);
        if (len < 2 || o + len > n) break;
        const isSof = (m >= 0xc0 && m <= 0xc3) || (m >= 0xc5 && m <= 0xc7) || (m >= 0xc9 && m <= 0xcb) || (m >= 0xcd && m <= 0xcf);
        if (isSof && len >= 7) return [dv.getUint16(o + 5), dv.getUint16(o + 3)];
        o += len;
      }
    }
    return null;
  }

  function matchesFileType(header, ext) {
    if (ext === 'png') return header.byteLength >= 8 && header.getUint32(0) === 0x89504e47 && header.getUint32(4) === 0x0d0a1a0a;
    if (ext === 'webp') return header.byteLength >= 12 && header.getUint32(0) === 0x52494646 && header.getUint32(8) === 0x57454250;
    if (ext === 'jpg' || ext === 'jpeg') return header.byteLength >= 3 && header.getUint8(0) === 0xff && header.getUint8(1) === 0xd8 && header.getUint8(2) === 0xff;
    return false;
  }

  async function tooBig(file, header) {
    if (file.size > MAX_BYTES) return true;
    const dv = header || new DataView(await file.slice(0, 65536).arrayBuffer());
    const dims = imageDims(dv);
    return !!dims && (dims[0] > MAX_SIDE || dims[1] > MAX_SIDE);
  }

  // 그림이 있는(alpha > 8) 영역 [x0, y0, x1, y1]. 빈 그림이면 null
  function inkBoxData(data, w, h) {
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0, p = 3; y < h; y++) {
      for (let x = 0; x < w; x++, p += 4) {
        if (data[p] <= 8) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
      }
    }
    return x1 < 0 ? null : [x0, y0, x1, y1];
  }

  // 단색 배경이면 가장자리부터 이어진 배경만 투명하게 지워요. 이미 투명한 가장자리가 절반 넘으면 건드리지 않아요.
  function removeEdgeBgData(data, w, h, tol = 54) {
    const out = new Uint8ClampedArray(data);
    const border = [];
    for (let x = 0; x < w; x++) { border.push(x, (h - 1) * w + x); }
    for (let y = 1; y < h - 1; y++) { border.push(y * w, y * w + w - 1); }
    let opaqueCount = 0;
    const buckets = new Map();
    for (let i = 0; i < border.length; i++) {
      const p = border[i] * 4;
      if (out[p + 3] <= 8) continue;
      opaqueCount++;
      const key = ((out[p] >> 4) << 8) | ((out[p + 1] >> 4) << 4) | (out[p + 2] >> 4);
      const cur = buckets.get(key) || [0, 0, 0, 0];
      cur[0]++; cur[1] += out[p]; cur[2] += out[p + 1]; cur[3] += out[p + 2];
      buckets.set(key, cur);
    }
    if (!opaqueCount || opaqueCount * 2 < border.length) return { data: out, removed: false };
    let best = null;
    for (const v of buckets.values()) if (!best || v[0] > best[0]) best = v;
    const br = best[1] / best[0], bg = best[2] / best[0], bb = best[3] / best[0];
    const dist = p => Math.abs(out[p] - br) + Math.abs(out[p + 1] - bg) + Math.abs(out[p + 2] - bb);

    const n = w * h;
    const visited = new Uint8Array(n);
    const queue = new Int32Array(n);
    let head = 0, tail = 0;
    const seed = idx => {
      if (visited[idx]) return;
      const p = idx * 4;
      if (out[p + 3] <= 8 || dist(p) <= tol) { visited[idx] = 1; queue[tail++] = idx; }
    };
    for (let i = 0; i < border.length; i++) seed(border[i]);
    if (!tail) return { data: out, removed: false };

    let cleared = 0;
    while (head < tail) {
      const idx = queue[head++];
      const p = idx * 4;
      if (out[p + 3] > 0) { out[p + 3] = 0; cleared++; }
      const x = idx % w, y = (idx - x) / w;
      if (x > 0) seed(idx - 1);
      if (x < w - 1) seed(idx + 1);
      if (y > 0) seed(idx - w);
      if (y < h - 1) seed(idx + w);
    }
    // 배경 바로 옆 1px 경계는 배경색에 가까울수록 부드럽게 빼서 흰 잔선을 줄여요
    const softMax = tol * 1.45, softMin = tol * 0.5;
    for (let idx = 0; idx < n; idx++) {
      if (visited[idx]) continue;
      const p = idx * 4;
      if (out[p + 3] <= 8) continue;
      const x = idx % w, y = (idx - x) / w;
      const touches = (x > 0 && visited[idx - 1]) || (x < w - 1 && visited[idx + 1]) || (y > 0 && visited[idx - w]) || (y < h - 1 && visited[idx + w]);
      if (!touches) continue;
      const d = dist(p);
      if (d < softMax) {
        const keep = Math.max(0, Math.min(1, (d - softMin) / (softMax - softMin)));
        out[p + 3] = Math.round(out[p + 3] * keep);
      }
    }
    return { data: out, removed: cleared > 0 };
  }

  // 투명 여백을 자르고 목표 크기(tw×th) 안에 되도록 크게 맞춰요 (흰 테두리 여유 포함)
  function ogqFitPlan(box, tw, th, pad = 14, stroke = 0) {
    if (!box) return null;
    const [x0, y0, x1, y1] = box;
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    const margin = pad + stroke;
    const availW = Math.max(1, tw - margin * 2);
    const availH = Math.max(1, th - margin * 2);
    const scale = Math.min(availW / bw, availH / bh);
    const dw = Math.max(1, Math.round(bw * scale));
    const dh = Math.max(1, Math.round(bh * scale));
    const dx = Math.round((tw - dw) / 2);
    const dy = Math.round((th - dh) / 2);
    return { sx: x0, sy: y0, sw: bw, sh: bh, dx, dy, dw, dh, tw, th, scale, upscaled: scale > OGQ.upscaleWarn };
  }

  // 가장자리 불투명 비율과 전체 채움 비율로 배경이 칠해져 있는지 확인해요
  function isOpaqueBgData(data, w, h) {
    let ink = 0, edgeTotal = 0, edgeOpaque = 0;
    const band = Math.max(2, Math.round(Math.min(w, h) / 60));
    for (let y = 0, p = 3; y < h; y++) {
      const yEdge = y < band || y >= h - band;
      for (let x = 0; x < w; x++, p += 4) {
        const on = data[p] > 8;
        if (on) ink++;
        if (yEdge || x < band || x >= w - band) { edgeTotal++; if (on) edgeOpaque++; }
      }
    }
    if (ink === 0) return false;
    return ink / (w * h) > 0.94 || (edgeTotal > 0 && edgeOpaque / edgeTotal >= 0.72);
  }

  // 24×24 밝기 썸네일로 비슷한 그림 짝을 찾아요 (참고 정보)
  function similarPairs(thumbs, maxDiff = OGQ.similarMaxDiff, limit = 6) {
    const pairs = [];
    for (let i = 0; i < thumbs.length; i++) {
      const a = thumbs[i]; if (!a) continue;
      for (let j = i + 1; j < thumbs.length; j++) {
        const b = thumbs[j]; if (!b) continue;
        let sum = 0;
        for (let k = 0; k < a.length; k++) sum += Math.abs(a[k] - b[k]);
        const diff = sum / a.length;
        if (diff <= maxDiff) pairs.push({ i, j, diff });
      }
    }
    pairs.sort((a, b) => a.diff - b.diff);
    return pairs.slice(0, limit);
  }

  // 한 장을 24칸 시트로 나눌 때 기본 방향을 추천해요
  function defaultSheetGrid(w, h) {
    return w >= h ? [6, 4] : [4, 6];
  }

  // 무압축(STORE) ZIP 생성 — 브라우저 안에서만 묶고 UTF-8 파일 이름을 지원해요
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();
  const crc32 = u8 => { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function buildZip(entries) {
    const te = new TextEncoder(), parts = [], cd = [];
    let off = 0, cdSize = 0;
    for (const { name, data } of entries) {
      const nb = te.encode(name), crc = crc32(data), len = data.length, utf8 = nb.length !== name.length ? 0x0800 : 0;
      const lh = new Uint8Array(30 + nb.length), lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, utf8, true); lv.setUint16(12, 0x5421, true);
      lv.setUint32(14, crc, true); lv.setUint32(18, len, true); lv.setUint32(22, len, true); lv.setUint16(26, nb.length, true);
      lh.set(nb, 30); parts.push(lh, data);
      const ch = new Uint8Array(46 + nb.length), cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, utf8, true); cv.setUint16(14, 0x5421, true);
      cv.setUint32(16, crc, true); cv.setUint32(20, len, true); cv.setUint32(24, len, true); cv.setUint16(28, nb.length, true); cv.setUint32(42, off, true);
      ch.set(nb, 46); cd.push(ch); cdSize += ch.length; off += lh.length + len;
    }
    const eocd = new Uint8Array(22), ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true); ev.setUint32(16, off, true);
    return new Blob([...parts, ...cd, eocd], { type: 'application/zip' });
  }

  /* ===== 앱 안 브라우저 안내 (홈과 같은 기준) ===== */
  const APPS = [[/KAKAOTALK/i, '카카오톡'], [/\bNAVER\b/, '네이버 앱'], [/Instagram/, '인스타그램'], [/Barcelona/, '스레드'], [/FBAN|FBAV/, '페이스북']];
  function inAppName(ua, standalone) {
    const app = APPS.find(([re]) => re.test(ua));
    if (app) return app[1];
    const webview = /; wv\)/.test(ua) || (/iPhone|iPad|iPod/.test(ua) && !/Safari\//.test(ua));
    return webview && !standalone ? '이 앱' : '';
  }
  function outsideUrl(loc) {
    const f = (new URLSearchParams(loc.search).get('from') || '').toLowerCase();
    return loc.origin + loc.pathname + (FROM_OK.includes(f) ? '?from=' + f : '');
  }
  function outsideHref(ua, app, url) {
    if (app === '카카오톡') return 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url);
    if (app && app !== '이 앱' && /Android/.test(ua)) return 'intent://' + url.replace(/^https?:\/\//, '') + '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(url) + ';end';
    return '';
  }

  /* ===== 브라우저 UI 및 캔버스 처리 ===== */
  if (typeof document === 'undefined') return;
  const $ = sel => document.querySelector(sel);
  const el = {
    picker: $('#ogqPicker'),
    drop: $('#ogqDrop'),
    pickBtn: $('#ogqPickBtn'),
    demoBtn: $('#ogqDemoBtn'),
    inApp: $('#ogqInApp'),
    inAppDesk: $('#ogqInAppDesk'),
    err: $('#ogqErr'),
    sheetBar: $('#ogqSheetBar'),
    desk: $('#ogqDesk'),
    outline: $('#ogqOutline'),
    cutout: $('#ogqCutout'),
    dark: $('#ogqDark'),
    addBtn: $('#ogqAddBtn'),
    replaceBtn: $('#ogqReplaceBtn'),
    clearBtn: $('#ogqClearBtn'),
    zipBtn: $('#ogqZipBtn'),
    status: $('#ogqStatus'),
    checks: $('#ogqChecks'),
    similarNote: $('#ogqSimilarNote'),
    mainImg: $('#ogqMainImg'),
    tabImg: $('#ogqTabImg'),
    mainMeta: $('#ogqMainMeta'),
    tabMeta: $('#ogqTabMeta'),
    mainSelect: $('#ogqMainSelect'),
    tabSelect: $('#ogqTabSelect'),
    metaCards: $('#ogqMetaCards'),
    grid: $('#ogqGrid'),
    countBadge: $('#ogqCountBadge'),
    veil: $('#ogqVeil'),
  };
  if (!el.picker || !el.grid) return;

  const inApp = inAppName(navigator.userAgent || '', navigator.standalone === true);
  const maybeSaved = () => `${inApp} 안에서는 ZIP 저장이 안 됐을 수 있어요. 파일이 안 보이면 위 안내대로 크롬이나 사파리에서 받아 주세요.`;

  let items = []; // { id, name, rawCanvas, w, h, outCanvas, outBlob, outUrl, kb, blank, opaqueBg, upscaled, scale, thumb }
  let nextId = 1;
  let mainIdx = 0;
  let tabIdx = 0;
  let opts = { outline: false, cutout: false, dark: false };
  let isDemo = false;
  let singleSource = null; // { canvas, name, mode: 'one' | '6x4' | '4x6' }
  let requestId = 0;
  let pickMode = 'replace'; // 'replace' | 'append'
  let busyZip = false;
  let mainUrl = '', tabUrl = '';
  let mainBlob = null, tabBlob = null;

  function showErr(msg) {
    el.err.textContent = msg || '';
    el.err.hidden = !msg;
  }
  function setStatus(msg) {
    el.status.textContent = msg || '';
    el.status.hidden = !msg;
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch {
      const ta = Object.assign(document.createElement('textarea'), { value: text });
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    }
  }
  function renderInApp() {
    if (!inApp) return;
    const url = outsideUrl(location), href = outsideHref(navigator.userAgent || '', inApp, url);
    const fill = (box, text) => {
      box.innerHTML = `<p>${esc(inApp)} 안에서는 만든 ZIP이 저장되지 않을 수 있어요. ${esc(text)}</p>`
        + '<div class="ogq-inapp-act">'
        + (href ? `<a class="ogq-btn ogq-btn-line" href="${esc(href)}">다른 브라우저로 열기</a>` : '')
        + `<button class="ogq-btn ${href ? 'ogq-btn-ghost' : 'ogq-btn-line'}" type="button">주소 복사</button>`
        + '</div>';
      const btn = box.querySelector('button');
      btn.onclick = async () => { btn.textContent = (await copyText(url)) ? '복사했어요. 크롬·사파리에 붙여 넣어 주세요' : '주소 복사 실패'; };
    };
    fill(el.inApp, '미리 보기는 여기서도 돼요. ZIP을 받으려면 크롬이나 사파리로 열어 주세요.');
    fill(el.inAppDesk, '크롬이나 사파리로 열고 그림을 다시 올려 주세요. 올린 그림은 저장하지 않아서 따라가지 않아요.');
    el.inApp.hidden = false;
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function canvasToBlob(cv) {
    return new Promise((ok, no) => cv.toBlob(b => (b ? ok(b) : no(new Error('toBlob'))), 'image/png'));
  }
  function saveBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function drawSmooth(ctx, src, sx, sy, sw, sh, dx, dy, dw, dh) {
    let cur = src;
    if (sx !== 0 || sy !== 0 || sw !== src.width || sh !== src.height) {
      cur = makeCanvas(sw, sh);
      cur.getContext('2d').drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh);
    }
    while (cur.width / 2 >= dw && cur.height / 2 >= dh) {
      const next = makeCanvas(Math.max(1, Math.round(cur.width / 2)), Math.max(1, Math.round(cur.height / 2)));
      const nx = next.getContext('2d');
      nx.imageSmoothingQuality = 'high';
      nx.drawImage(cur, 0, 0, next.width, next.height);
      cur = next;
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(cur, 0, 0, cur.width, cur.height, dx, dy, dw, dh);
  }

  // 부드러운 원형 흰 테두리 (다중 각도 실루엣 스탬프)
  function applyWhiteOutline(fg, r) {
    const w = fg.width, h = fg.height;
    const sil = makeCanvas(w, h);
    const sx = sil.getContext('2d');
    sx.drawImage(fg, 0, 0);
    sx.globalCompositeOperation = 'source-in';
    sx.fillStyle = '#ffffff';
    sx.fillRect(0, 0, w, h);

    const out = makeCanvas(w, h);
    const ox = out.getContext('2d');
    const rings = r >= 5 ? [[r, 24], [r * 0.52, 12]] : [[r, 16]];
    for (const [rad, steps] of rings) {
      for (let i = 0; i < steps; i++) {
        const a = (Math.PI * 2 * i) / steps;
        ox.drawImage(sil, Math.cos(a) * rad, Math.sin(a) * rad);
      }
    }
    ox.drawImage(fg, 0, 0);
    return out;
  }

  function prepareSource(rawCanvas, cutout) {
    const w = rawCanvas.width, h = rawCanvas.height;
    const ctx = rawCanvas.getContext('2d', { willReadFrequently: true });
    const img = ctx.getImageData(0, 0, w, h);
    if (!cutout) return { canvas: rawCanvas, data: img.data, w, h };
    const { data, removed } = removeEdgeBgData(img.data, w, h);
    if (!removed) return { canvas: rawCanvas, data: img.data, w, h };
    const clean = makeCanvas(w, h);
    clean.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0);
    return { canvas: clean, data, w, h };
  }

  function renderSpec(prep, spec, outline) {
    const box = inkBoxData(prep.data, prep.w, prep.h);
    const out = makeCanvas(spec.w, spec.h);
    if (!box) return { canvas: out, blank: true, opaqueBg: false, upscaled: false, scale: 1 };
    const stroke = outline ? spec.stroke : 0;
    const plan = ogqFitPlan(box, spec.w, spec.h, spec.pad, stroke);
    const fg = makeCanvas(spec.w, spec.h);
    drawSmooth(fg.getContext('2d'), prep.canvas, plan.sx, plan.sy, plan.sw, plan.sh, plan.dx, plan.dy, plan.dw, plan.dh);
    const finalCanvas = outline ? applyWhiteOutline(fg, stroke) : fg;
    const opaqueBg = isOpaqueBgData(prep.data, prep.w, prep.h);
    return { canvas: finalCanvas, blank: false, opaqueBg, upscaled: plan.upscaled, scale: plan.scale };
  }

  function computeThumb(cv) {
    const S = 24, t = makeCanvas(S, S);
    const x = t.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, S, S);
    const r = S / Math.max(cv.width, cv.height);
    x.drawImage(cv, (S - cv.width * r) / 2, (S - cv.height * r) / 2, cv.width * r, cv.height * r);
    const d = x.getImageData(0, 0, S, S).data;
    const v = new Float32Array(S * S);
    for (let i = 0; i < v.length; i++) v[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    return v;
  }

  function revokeItemUrls(list) {
    for (const it of list) {
      if (it.outUrl && it.outUrl.startsWith('blob:')) URL.revokeObjectURL(it.outUrl);
    }
  }
  function revokeMetaUrls() {
    if (mainUrl && mainUrl.startsWith('blob:')) URL.revokeObjectURL(mainUrl);
    if (tabUrl && tabUrl.startsWith('blob:')) URL.revokeObjectURL(tabUrl);
    mainUrl = ''; tabUrl = ''; mainBlob = null; tabBlob = null;
  }

  async function processAll(ver) {
    for (const it of items) {
      const prep = prepareSource(it.rawCanvas, opts.cutout);
      const res = renderSpec(prep, OGQ.sticker, opts.outline);
      const blob = await canvasToBlob(res.canvas);
      if (ver !== requestId) return;
      if (it.outUrl && it.outUrl.startsWith('blob:')) URL.revokeObjectURL(it.outUrl);
      it.prep = prep;
      it.outCanvas = res.canvas;
      it.outBlob = blob;
      it.outUrl = URL.createObjectURL(blob);
      it.kb = blob.size / 1024;
      it.blank = res.blank;
      it.opaqueBg = res.opaqueBg;
      it.upscaled = res.upscaled;
      it.scale = res.scale;
      it.thumb = res.blank ? null : computeThumb(res.canvas);
    }
    await renderMeta(ver);
    if (ver !== requestId) return;
    renderDesk();
  }

  async function renderMeta(ver) {
    revokeMetaUrls();
    if (!items.length) return;
    mainIdx = Math.max(0, Math.min(items.length - 1, mainIdx));
    tabIdx = Math.max(0, Math.min(items.length - 1, tabIdx));
    const mItem = items[mainIdx], tItem = items[tabIdx];
    const mPrep = mItem.prep || prepareSource(mItem.rawCanvas, opts.cutout);
    const tPrep = tItem.prep || prepareSource(tItem.rawCanvas, opts.cutout);
    const mRes = renderSpec(mPrep, OGQ.main, opts.outline);
    const tRes = renderSpec(tPrep, OGQ.tab, opts.outline);
    const [mb, tb] = await Promise.all([canvasToBlob(mRes.canvas), canvasToBlob(tRes.canvas)]);
    if (ver !== requestId) return;
    mainBlob = mb; tabBlob = tb;
    mainUrl = URL.createObjectURL(mb);
    tabUrl = URL.createObjectURL(tb);
    el.mainImg.src = mainUrl;
    el.tabImg.src = tabUrl;
    el.mainMeta.textContent = `${mainIdx + 1}번 · 240×240px · ${kbText(mb.size / 1024)}`;
    el.tabMeta.textContent = `${tabIdx + 1}번 · 96×74px · ${kbText(tb.size / 1024)}`;
  }

  function renderSelects() {
    const fill = (sel, cur) => {
      sel.innerHTML = '';
      items.forEach((it, idx) => {
        const opt = document.createElement('option');
        opt.value = String(idx);
        opt.textContent = `${String(idx + 1).padStart(2, '0')}번 (${it.name})`;
        if (idx === cur) opt.selected = true;
        sel.appendChild(opt);
      });
    };
    fill(el.mainSelect, mainIdx);
    fill(el.tabSelect, tabIdx);
  }

  function renderSheetBar() {
    if (!singleSource) { el.sheetBar.hidden = true; el.sheetBar.innerHTML = ''; return; }
    el.sheetBar.hidden = false;
    const mode = singleSource.mode;
    el.sheetBar.innerHTML = '<span class="ogq-sheet-label">큰 그림 한 장을 올렸어요. 24칸으로 나눌까요?</span>'
      + '<div class="ogq-sheet-btns">'
      + `<button type="button" class="ogq-pill${mode === 'one' ? ' is-on' : ''}" data-sheet="one" aria-pressed="${mode === 'one'}">한 장으로 쓰기</button>`
      + `<button type="button" class="ogq-pill${mode === '6x4' ? ' is-on' : ''}" data-sheet="6x4" aria-pressed="${mode === '6x4'}">6×4 (24칸) 나누기</button>`
      + `<button type="button" class="ogq-pill${mode === '4x6' ? ' is-on' : ''}" data-sheet="4x6" aria-pressed="${mode === '4x6'}">4×6 (24칸) 나누기</button>`
      + '</div>';
  }

  function renderDesk() {
    const has = items.length > 0;
    el.desk.hidden = !has;
    el.drop.classList.toggle('is-compact', has);
    if (!has) {
      el.inAppDesk.hidden = true;
      renderSheetBar();
      return;
    }
    el.inAppDesk.hidden = !inApp;
    el.desk.classList.toggle('is-dark', opts.dark);
    el.outline.setAttribute('aria-pressed', String(opts.outline));
    el.cutout.setAttribute('aria-pressed', String(opts.cutout));
    el.dark.setAttribute('aria-pressed', String(opts.dark));
    el.outline.classList.toggle('is-on', opts.outline);
    el.cutout.classList.toggle('is-on', opts.cutout);
    el.dark.classList.toggle('is-on', opts.dark);

    const exportList = items.slice(0, OGQ.need);
    const exportCount = exportList.length;
    el.countBadge.textContent = `${items.length} / ${OGQ.need}개` + (isDemo ? ' · 예시' : '');
    el.zipBtn.textContent = busyZip
      ? 'ZIP 만드는 중…'
      : `ZIP 한 번에 받기 (메인·탭 + ${exportCount}개)`;

    // 점검 항목 계산
    const countDiff = OGQ.need - items.length;
    const overKB = exportList.filter(it => it.kb > OGQ.maxKB);
    const maxKB = Math.max(0, ...exportList.map(it => it.kb), mainBlob ? mainBlob.size / 1024 : 0, tabBlob ? tabBlob.size / 1024 : 0);
    const blanks = exportList.filter(it => it.blank);
    const opaqueList = exportList.filter(it => it.opaqueBg);
    const upscaledList = exportList.filter(it => it.upscaled);
    const pairs = similarPairs(exportList.map(it => it.thumb));
    const similarSet = new Set();
    for (const p of pairs) { similarSet.add(p.i); similarSet.add(p.j); }

    const row = (label, state, val, sub) =>
      `<li class="ogq-chk is-${state}"><span class="ogq-chk-k">${esc(label)}</span><strong class="ogq-chk-v">${esc(val)}</strong>${sub ? `<span class="ogq-chk-s">${esc(sub)}</span>` : ''}</li>`;

    el.checks.innerHTML = [
      row('스티커 개수', countDiff === 0 ? 'ok' : 'bad', `${items.length} / ${OGQ.need}개`,
        countDiff > 0 ? `${countDiff}개 더 필요해요` : countDiff < 0 ? `${-countDiff}개 많아요 (앞 24개만 ZIP에 들어가요)` : '24개 딱 맞아요'),
      row('파일 용량', overKB.length === 0 && maxKB <= OGQ.maxKB ? 'ok' : 'bad', `최대 ${kbText(maxKB)}`,
        overKB.length ? `${overKB.length}개가 1MB를 넘어요` : '모두 1MB 이하예요'),
      row('빈 그림', blanks.length === 0 ? 'ok' : 'bad', blanks.length ? `${blanks.length}개` : '없음',
        blanks.length ? '빈 칸을 지우거나 다른 그림으로 채워 주세요' : ''),
      row('투명 배경', opaqueList.length === 0 ? 'ok' : 'bad', opaqueList.length ? `${opaqueList.length}개 확인` : '통과',
        opaqueList.length ? (opts.cutout ? '배경이 남아 있는 그림이 있어요' : '위 「배경 지우기」를 켜 보세요') : ''),
      row('비슷한 그림 (참고)', pairs.length === 0 ? 'ok' : 'note', pairs.length ? `${pairs.length}짝` : '없음',
        pairs.length ? pairs.slice(0, 3).map(p => `${p.i + 1}·${p.j + 1}번`).join(', ') : '24개가 서로 구분돼요'),
      row('작은 원본 확대 (참고)', upscaledList.length === 0 ? 'ok' : 'note', upscaledList.length ? `${upscaledList.length}개` : '없음',
        upscaledList.length ? '740×640으로 키워서 살짝 흐릴 수 있어요' : ''),
    ].join('');

    if (pairs.length) {
      el.similarNote.textContent = `참고: ${pairs.map(p => `${p.i + 1}번과 ${p.j + 1}번`).join(', ')} 그림이 서로 비슷해 보여요. OGQ는 비슷한 그림 반복으로 반려될 수 있어요.`;
      el.similarNote.hidden = false;
    } else {
      el.similarNote.hidden = true;
    }

    renderSelects();
    renderSheetBar();

    // 카드 그리드 그리기 (파일 이름은 textContent로 일반 텍스트 표시)
    el.grid.innerHTML = '';
    const frag = document.createDocumentFragment();
    items.forEach((it, idx) => {
      const card = document.createElement('article');
      card.className = 'ogq-card' + (idx >= OGQ.need ? ' is-extra' : '');
      card.dataset.idx = String(idx);

      const head = document.createElement('div');
      head.className = 'ogq-card-head';
      const no = document.createElement('span');
      no.className = 'ogq-no';
      no.textContent = String(idx + 1).padStart(2, '0');
      head.appendChild(no);

      const badges = document.createElement('div');
      badges.className = 'ogq-badges';
      if (idx === mainIdx) {
        const b = document.createElement('span'); b.className = 'ogq-tag is-role'; b.textContent = '메인'; badges.appendChild(b);
      }
      if (idx === tabIdx) {
        const b = document.createElement('span'); b.className = 'ogq-tag is-role'; b.textContent = '탭'; badges.appendChild(b);
      }
      if (idx >= OGQ.need) {
        const b = document.createElement('span'); b.className = 'ogq-tag is-bad'; b.textContent = '24개 초과'; badges.appendChild(b);
      }
      head.appendChild(badges);

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'ogq-del';
      del.dataset.act = 'del';
      del.dataset.idx = String(idx);
      del.setAttribute('aria-label', `${idx + 1}번 그림 빼기`);
      del.textContent = '×';
      head.appendChild(del);
      card.appendChild(head);

      const stage = document.createElement('div');
      stage.className = 'ogq-stage';
      const img = document.createElement('img');
      img.src = it.outUrl;
      img.width = 740;
      img.height = 640;
      img.decoding = 'async';
      img.alt = `${idx + 1}번 스티커 미리보기`;
      stage.appendChild(img);
      card.appendChild(stage);

      const marks = document.createElement('div');
      marks.className = 'ogq-marks';
      const addMark = (text, cls) => {
        const m = document.createElement('span'); m.className = 'ogq-tag ' + cls; m.textContent = text; marks.appendChild(m);
      };
      if (it.blank) addMark('빈 그림', 'is-bad');
      if (it.kb > OGQ.maxKB) addMark('1MB 초과', 'is-bad');
      if (it.opaqueBg) addMark('배경', 'is-bad');
      if (similarSet.has(idx)) addMark('비슷함', 'is-note');
      if (it.upscaled) addMark(`${it.scale.toFixed(1)}배 확대`, 'is-note');
      if (!marks.childNodes.length) addMark('통과', 'is-ok');
      card.appendChild(marks);

      const info = document.createElement('div');
      info.className = 'ogq-card-meta';
      const fname = document.createElement('span');
      fname.className = 'ogq-fname';
      fname.textContent = it.name;
      fname.title = it.name;
      const sz = document.createElement('span');
      sz.className = 'ogq-fsize';
      sz.textContent = `${kbText(it.kb)}`;
      info.append(fname, sz);
      card.appendChild(info);

      const acts = document.createElement('div');
      acts.className = 'ogq-card-acts';
      const btnM = document.createElement('button');
      btnM.type = 'button'; btnM.className = 'ogq-mini-btn' + (idx === mainIdx ? ' is-on' : '');
      btnM.dataset.act = 'main'; btnM.dataset.idx = String(idx);
      btnM.textContent = '메인';
      btnM.setAttribute('aria-pressed', String(idx === mainIdx));
      const btnT = document.createElement('button');
      btnT.type = 'button'; btnT.className = 'ogq-mini-btn' + (idx === tabIdx ? ' is-on' : '');
      btnT.dataset.act = 'tab'; btnT.dataset.idx = String(idx);
      btnT.textContent = '탭';
      btnT.setAttribute('aria-pressed', String(idx === tabIdx));
      acts.append(btnM, btnT);
      card.appendChild(acts);

      frag.appendChild(card);
    });
    el.grid.appendChild(frag);
  }

  function sliceSheetToItems(srcCanvas, baseName, cols, rows) {
    const cw = srcCanvas.width / cols, ch = srcCanvas.height / rows;
    const out = [];
    const cleanBase = baseName.replace(/\.[^.]*$/, '') || 'sheet';
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c + 1;
        const cell = makeCanvas(Math.max(1, Math.round(cw)), Math.max(1, Math.round(ch)));
        cell.getContext('2d').drawImage(srcCanvas, c * cw, r * ch, cw, ch, 0, 0, cell.width, cell.height);
        out.push({ id: nextId++, name: `${cleanBase}-${String(idx).padStart(2, '0')}.png`, rawCanvas: cell, w: cell.width, h: cell.height });
      }
    }
    return out;
  }

  async function decodeFileToCanvas(file) {
    const bmp = await createImageBitmap(file);
    try {
      const c = makeCanvas(bmp.width, bmp.height);
      c.getContext('2d').drawImage(bmp, 0, 0);
      return c;
    } finally {
      bmp.close();
    }
  }

  async function ingestFiles(fileList, append) {
    const ver = ++requestId;
    showErr('');
    const files = sortNatural([...fileList]);
    if (!files.length) return;
    const baseCount = append ? items.length : 0;
    if (baseCount + files.length > MAX_FILES) {
      showErr(`한 번에 최대 ${MAX_FILES}개까지 올릴 수 있어요. 나눠서 정리해 주세요.`);
      return;
    }

    // 단일 파일 오류는 이전 결과를 보존한 채 안내만 보여 줘요 (AGENTS.md 기준)
    if (files.length === 1) {
      const f = files[0], ext = extOf(f.name);
      if (!f.size) { showErr('빈 파일이에요. 그림이 들어 있는 PNG·WebP·JPG 파일을 올려 주세요.'); return; }
      if (!ALLOWED_EXT.includes(ext)) { showErr('지원하지 않는 파일 형식이에요. PNG, WebP 또는 JPG 파일을 올려 주세요.'); return; }
      let header;
      try { header = new DataView(await f.slice(0, 65536).arrayBuffer()); }
      catch { if (ver === requestId) showErr('파일을 읽지 못했어요. 다시 시도해 주세요.'); return; }
      if (ver !== requestId) return;
      if (!matchesFileType(header, ext)) { showErr('파일 내용이 형식과 달라요. PNG, WebP 또는 JPG 파일인지 확인해 주세요.'); return; }
      if (await tooBig(f, header)) { showErr(`이미지가 불러오기 한도를 넘었어요. 가로·세로 ${MAX_SIDE}px, 20MB 이하로 줄여 주세요.`); return; }
      let raw;
      try { raw = await decodeFileToCanvas(f); }
      catch { if (ver === requestId) showErr('이미지를 열지 못했어요. 손상되지 않은 파일인지 확인해 주세요.'); return; }
      if (ver !== requestId) return;

      const looksSheet = !append && raw.width >= 1000 && raw.height >= 700 && (Math.abs(raw.width / raw.height - 6 / 4) < 0.25 || Math.abs(raw.width / raw.height - 4 / 6) < 0.25);
      const grid = defaultSheetGrid(raw.width, raw.height);
      const mode = looksSheet ? `${grid[0]}x${grid[1]}` : 'one';
      const created = looksSheet
        ? sliceSheetToItems(raw, f.name, grid[0], grid[1])
        : [{ id: nextId++, name: f.name, rawCanvas: raw, w: raw.width, h: raw.height }];

      if (append) {
        singleSource = null;
        items.push(...created);
      } else {
        revokeItemUrls(items);
        items = created;
        mainIdx = 0; tabIdx = 0;
        singleSource = { canvas: raw, name: f.name, mode };
      }
      isDemo = false;
      setStatus(looksSheet ? `큰 그림 한 장을 ${grid[0]}×${grid[1]} (24칸)으로 나눴어요. 한 장으로 쓰려면 위 버튼을 눌러 주세요.` : '');
      trackUpload(files.length, looksSheet);
      await processAll(ver);
      return;
    }

    // 여러 파일 업로드
    const loaded = [];
    let skipped = 0;
    for (const f of files) {
      const ext = extOf(f.name);
      if (!f.size || !ALLOWED_EXT.includes(ext)) { skipped++; continue; }
      let header;
      try { header = new DataView(await f.slice(0, 65536).arrayBuffer()); }
      catch { skipped++; continue; }
      if (ver !== requestId) return;
      if (!matchesFileType(header, ext) || await tooBig(f, header)) { skipped++; continue; }
      try {
        const raw = await decodeFileToCanvas(f);
        if (ver !== requestId) return;
        loaded.push({ id: nextId++, name: f.name, rawCanvas: raw, w: raw.width, h: raw.height });
      } catch { skipped++; }
    }
    if (ver !== requestId) return;
    if (!loaded.length) {
      showErr('열 수 있는 그림이 없어요. PNG, WebP 또는 JPG 파일(가로·세로 4096px, 20MB 이하)인지 확인해 주세요.');
      return;
    }
    if (append) {
      singleSource = null;
      items.push(...loaded);
    } else {
      revokeItemUrls(items);
      items = loaded;
      mainIdx = 0; tabIdx = 0;
      singleSource = null;
    }
    isDemo = false;
    setStatus(skipped ? `${loaded.length}개를 불러왔어요. 열 수 없거나 한도를 넘은 파일 ${skipped}개는 건너뛰었어요.` : '');
    trackUpload(loaded.length, false);
    await processAll(ver);
  }

  async function loadDemo() {
    const ver = ++requestId;
    showErr('');
    setStatus('예시 그림 24개를 불러오는 중…');
    try {
      const img = await new Promise((ok, no) => {
        const im = new Image();
        im.onload = () => ok(im);
        im.onerror = () => no(new Error('demo'));
        im.src = '/assets/samples/ogq-demo.png';
      });
      if (ver !== requestId) return;
      const sheet = makeCanvas(img.naturalWidth, img.naturalHeight);
      sheet.getContext('2d').drawImage(img, 0, 0);
      revokeItemUrls(items);
      items = sliceSheetToItems(sheet, '예시', 6, 4);
      mainIdx = 0; tabIdx = 0;
      singleSource = null;
      isDemo = true;
      setStatus('사진관이 직접 만든 예시 24개예요. 흰 테두리와 어두운 배경을 켜고 ZIP 받기를 바로 눌러 볼 수 있어요.');
      await processAll(ver);
    } catch {
      if (ver === requestId) {
        setStatus('');
        showErr('예시 그림을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
      }
    }
  }

  async function switchSheetMode(mode) {
    if (!singleSource || singleSource.mode === mode) return;
    const ver = ++requestId;
    singleSource.mode = mode;
    revokeItemUrls(items);
    if (mode === 'one') {
      items = [{ id: nextId++, name: singleSource.name, rawCanvas: singleSource.canvas, w: singleSource.canvas.width, h: singleSource.canvas.height }];
      setStatus('그림 한 장으로 바꿨어요.');
    } else {
      const [cols, rows] = mode === '6x4' ? [6, 4] : [4, 6];
      items = sliceSheetToItems(singleSource.canvas, singleSource.name, cols, rows);
      setStatus(`${cols}×${rows} (24칸)으로 나눴어요.`);
    }
    mainIdx = 0; tabIdx = 0;
    await processAll(ver);
  }

  async function downloadZip() {
    if (busyZip || !items.length) return;
    busyZip = true;
    const ver = requestId;
    el.zipBtn.setAttribute('aria-disabled', 'true');
    el.zipBtn.textContent = 'ZIP 만드는 중…';
    try {
      const exportList = items.slice(0, OGQ.need);
      if (!mainBlob || !tabBlob) await renderMeta(ver);
      if (ver !== requestId) return;
      const entries = [
        { name: 'main.png', data: new Uint8Array(await mainBlob.arrayBuffer()) },
        { name: 'tab.png', data: new Uint8Array(await tabBlob.arrayBuffer()) },
      ];
      for (let i = 0; i < exportList.length; i++) {
        entries.push({
          name: `${String(i + 1).padStart(2, '0')}.png`,
          data: new Uint8Array(await exportList[i].outBlob.arrayBuffer()),
        });
      }
      const zip = buildZip(entries);
      saveBlob(zip, `ogq-stickers-${exportList.length}.zip`);
      const note = exportList.length < OGQ.need
        ? ` (OGQ 제출에는 24개가 필요해요)`
        : '';
      setStatus(`main.png, tab.png, 01.png~${String(exportList.length).padStart(2, '0')}.png를 ZIP으로 ${inApp ? '만들었어요' : '받았어요'}.${note}` + (inApp ? ' ' + maybeSaved() : ''));
    } catch {
      if (ver === requestId) showErr('ZIP을 만들지 못했어요. 다시 시도해 주세요.');
    } finally {
      busyZip = false;
      el.zipBtn.removeAttribute('aria-disabled');
      if (ver === requestId) renderDesk();
    }
  }

  /* ===== 이벤트 연결 ===== */
  renderInApp();

  el.pickBtn.onclick = () => { pickMode = 'replace'; el.picker.value = ''; el.picker.click(); };
  el.addBtn.onclick = () => { pickMode = 'append'; el.picker.value = ''; el.picker.click(); };
  el.replaceBtn.onclick = () => { pickMode = 'replace'; el.picker.value = ''; el.picker.click(); };
  el.demoBtn.onclick = () => loadDemo();
  el.clearBtn.onclick = () => {
    ++requestId;
    revokeItemUrls(items);
    revokeMetaUrls();
    items = [];
    singleSource = null;
    isDemo = false;
    showErr('');
    setStatus('');
    renderDesk();
    el.pickBtn.focus();
  };
  el.picker.onchange = () => {
    if (el.picker.files && el.picker.files.length) ingestFiles(el.picker.files, pickMode === 'append');
  };

  const toggleOption = async key => {
    opts[key] = !opts[key];
    if (key === 'dark') { renderDesk(); return; }
    const ver = ++requestId;
    await processAll(ver);
  };
  el.outline.onclick = () => toggleOption('outline');
  el.cutout.onclick = () => toggleOption('cutout');
  el.dark.onclick = () => toggleOption('dark');
  el.zipBtn.onclick = () => downloadZip();

  el.mainSelect.onchange = async () => {
    mainIdx = Number(el.mainSelect.value) || 0;
    const ver = ++requestId;
    await renderMeta(ver);
    if (ver === requestId) renderDesk();
  };
  el.tabSelect.onchange = async () => {
    tabIdx = Number(el.tabSelect.value) || 0;
    const ver = ++requestId;
    await renderMeta(ver);
    if (ver === requestId) renderDesk();
  };

  el.sheetBar.onclick = e => {
    const btn = e.target.closest('[data-sheet]');
    if (btn) switchSheetMode(btn.dataset.sheet);
  };

  el.grid.onclick = async e => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const idx = Number(btn.dataset.idx);
    const act = btn.dataset.act;
    if (act === 'main') {
      mainIdx = idx;
      const ver = ++requestId;
      await renderMeta(ver);
      if (ver === requestId) renderDesk();
    } else if (act === 'tab') {
      tabIdx = idx;
      const ver = ++requestId;
      await renderMeta(ver);
      if (ver === requestId) renderDesk();
    } else if (act === 'del') {
      const removed = items.splice(idx, 1);
      revokeItemUrls(removed);
      singleSource = null;
      if (mainIdx >= items.length) mainIdx = Math.max(0, items.length - 1);
      else if (idx < mainIdx) mainIdx--;
      if (tabIdx >= items.length) tabIdx = Math.max(0, items.length - 1);
      else if (idx < tabIdx) tabIdx--;
      const ver = ++requestId;
      if (items.length) await renderMeta(ver);
      else revokeMetaUrls();
      if (ver === requestId) renderDesk();
    }
  };

  // 페이지 어디에나 파일 끌어다 놓기 (이미 그림이 있으면 이어서 추가)
  let dragDepth = 0;
  window.addEventListener('dragenter', e => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepth++;
    el.veil.classList.add('is-on');
  });
  window.addEventListener('dragover', e => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
  });
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) el.veil.classList.remove('is-on');
  });
  window.addEventListener('drop', e => {
    e.preventDefault();
    dragDepth = 0;
    el.veil.classList.remove('is-on');
    if (e.dataTransfer?.files?.length) ingestFiles(e.dataTransfer.files, items.length > 0 && !isDemo);
  });
})();
