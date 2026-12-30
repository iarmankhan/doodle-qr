"""Decodes the codes from matrices.js with ZXing and checks their fixed parts against segno. Run by `npm test`."""
import json, sys, segno, zxingcpp
from PIL import Image, ImageDraw

def fixed(version, mask):
    """Modules of a code that do not depend on its text, according to another encoder."""
    a, b = ([list(r) for r in segno.make(t, version=version, error="L", mask=mask, boost_error=False, micro=False).matrix] for t in ("0", "~" * 9))
    n = len(a); last = n - 7
    spots = {(x, y) for y in range(n) for x in range(n) if x == 6 or y == 6 or (x < 9 and y < 9) or (x >= n - 8 and y < 9) or (x < 9 and y >= n - 8)}
    if version > 6: spots |= {(x, y) for y in range(6) for x in range(n - 11, n - 8)} | {(y, x) for y in range(6) for x in range(n - 11, n - 8)}
    if version > 1:
        near = [6, last] if version < 7 else [6, (6 + last) // 2, last]
        spots |= {(cx + i, cy + j) for cx in near for cy in near if (cx, cy) not in ((6, 6), (6, last), (last, 6)) for i in range(-2, 3) for j in range(-2, 3)}
    assert all(a[y][x] == b[y][x] for x, y in spots)
    return {(x, y): a[y][x] for x, y in spots}

bad = 0
for c in json.load(sys.stdin):
    m = c["matrix"]; n = len(m); s = 12
    im = Image.new("L", ((n + 8) * s,) * 2, 255); d = ImageDraw.Draw(im)
    for y in range(n):
        for x in range(n):
            if m[y][x]: d.rectangle([(x+4)*s, (y+4)*s, (x+5)*s-1, (y+5)*s-1], 0)
    got = [r.text for r in zxingcpp.read_barcodes(im)]
    want = c["text"]
    wrong = sum(m[y][x] != v for (x, y), v in fixed(c["version"], c["mask"]).items())
    ok = len(got) == 1 and (got[0] == want or got[0].lower() == want.lower()) and not wrong and not c["moved"]
    bad += not ok
    print(f'{"ok  " if ok else "FAIL"} v{c["version"]:<2} spend={c["spend"]} free={c["free"]:4} match={c["match"]:.0%} fixed-wrong={wrong} moved={c["moved"]} {got[:1]}')
print(f"{bad} bad")
sys.exit(bool(bad))
