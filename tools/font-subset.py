"""사이트 글꼴(Sajingwan Sans)을 만들어요.

Pretendard Variable 1.3.9(OFL)에서 index.html에 나오는 글자만 남긴 파일이에요.
OFL의 예약 이름(Reserved Font Name: Pretendard) 때문에 고친 글꼴은 이름을 바꿔야 해서,
글꼴 이름 표의 이름(1·3·4·6·16·17·21·22·25와 인스턴스 이름)만 Sajingwan Sans로 바꾸고
저작권(0)·상표(7)·라이선스(13·14) 문구는 그대로 둬요.

이 파일에 없는 글자(올린 파일 이름 등)는 assets/fonts/pretendard-1.3.9/의 원본 조각
(고치지 않은 Pretendard Variable dynamic-subset)으로 그려져서 모양이 같아요.
화면 문구를 많이 바꿨다면 다시 만들어요. 안 만들어도 원본 조각이 대신 그려요.

usage: python tools/font-subset.py <PretendardVariable.woff2 (v1.3.9)>
필요: pip install fonttools brotli
결과: assets/fonts/sajingwan-sans-<해시8>.woff2 를 만들고, index.html의 주소를 새 파일 이름으로 바꿔요.
"""
import hashlib, html, io, os, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(ROOT, "index.html")
OUTDIR = os.path.join(ROOT, "assets", "fonts")
FAMILY, PS = "Sajingwan Sans", "SajingwanSans"
RENAME_IDS = {1, 3, 4, 6, 16, 17, 21, 22, 25}


def strip_comments(text):
    """화면에 안 나오는 주석(HTML·CSS·JS)은 빼요. 'image/*'나 'https://'처럼 주석이 아닌 건 남겨요.
    혹시 화면 글자를 잘못 빼도 그 글자는 원본 조각으로 같은 모양으로 그려져요."""
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    text = re.sub(r"(?:^|(?<=[\s;{}(),]))/\*.*?\*/", "", text, flags=re.S | re.M)
    return re.sub(r"(?m)(?:^|(?<=[\s;{}(),]))//[^\n]*", "", text)


def site_chars(text):
    """index.html에서 화면에 나올 수 있는 글자를 모아요 (주석은 빼고, HTML 엔티티와 JS의 \\uXXXX도 풀어서)."""
    text = strip_comments(text)
    chars = set(html.unescape(text))
    for m in re.finditer(r"\\u\{([0-9a-fA-F]+)\}|\\u([0-9a-fA-F]{4})", text):
        chars.add(chr(int(m.group(1) or m.group(2), 16)))
    chars |= {chr(c) for c in range(0x20, 0x7F)}  # 파일 이름·숫자에 흔한 기본 라틴 글자는 전부
    chars |= set("\u00a0\u2060\u00b7\u00d7\u2026\u2019\u201c\u201d\u2192\u203a")
    return {c for c in chars if ord(c) >= 0x20 and not 0xD800 <= ord(c) <= 0xDFFF}


def rename(font):
    for rec in font["name"].names:
        if rec.nameID in RENAME_IDS or rec.nameID >= 256:
            s = rec.toUnicode()
            t = s.replace("Pretendard Variable", FAMILY).replace("PretendardVariable", PS).replace("Pretendard", FAMILY)
            if rec.nameID == 3: t = t + ";subset"
            if t != s: rec.string = t
    left = [r.nameID for r in font["name"].names if r.nameID in RENAME_IDS and "Pretendard" in r.toUnicode()]
    assert not left, f"예약 이름이 남았어요: {left}"


def main(src):
    text = open(INDEX, encoding="utf-8").read()
    chars = site_chars(text)
    font = TTFont(src)
    have = set(map(chr, font.getBestCmap()))
    keep = sorted(chars & have)
    opts = subset.Options()
    opts.layout_features = ["*"]
    opts.name_IDs = ["*"]
    opts.name_languages = ["*"]
    opts.name_legacy = True
    opts.notdef_outline = True
    opts.glyph_names = False
    opts.flavor = "woff2"
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=[ord(c) for c in keep])
    sub.subset(font)
    rename(font)
    buf = io.BytesIO(); font.flavor = "woff2"; font.save(buf); data = buf.getvalue()
    name = f"sajingwan-sans-{hashlib.sha256(data).hexdigest()[:8]}.woff2"
    os.makedirs(OUTDIR, exist_ok=True)
    for old in os.listdir(OUTDIR):
        if old.startswith("sajingwan-sans-") and old.endswith(".woff2") and old != name:
            os.remove(os.path.join(OUTDIR, old))
    open(os.path.join(OUTDIR, name), "wb").write(data)
    new = re.sub(r"/assets/fonts/sajingwan-sans-[0-9a-f]{8}\.woff2", "/assets/fonts/" + name, text)
    if new != text:
        open(INDEX, "w", encoding="utf-8", newline="").write(new)
    missing = sorted(c for c in chars - have if ord(c) > 0x7F)
    print(f"{name}  {len(data):,} bytes  글자 {len(keep)}개 (한글 {sum(1 for c in keep if 0xAC00 <= ord(c) <= 0xD7A3)}개)")
    if missing: print("원본 글꼴에 없어서 시스템 글꼴로 그려지는 글자:", "".join(missing)[:80])


if __name__ == "__main__":
    if len(sys.argv) != 2: sys.exit(__doc__)
    main(sys.argv[1])
