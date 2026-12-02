# -*- coding: utf-8 -*-
"""Estimate whether each <text> still fits inside the box it sits in.
   usage: python3 .hinglish/svgfit.py [files...]   (default: all topics)
   Calibrated against the English originals: anything it flags is text that
   is wider, relative to its box, than the worst case that already shipped."""
import glob, io, re, sys, html

# rendered width per character, from the stylesheet: .lbl is 600 13px, .sub is 12px
PX = {'lbl': 7.05, 'sub': 6.15, '': 6.6}
def width(s, cls):
    s = re.sub(r'<[^>]+>', '', s)
    s = html.unescape(s)
    k = 'lbl' if 'lbl' in cls else ('sub' if 'sub' in cls else '')
    narrow = sum(1 for c in s if c in 'ilj.,:;\'1 ()')
    return (len(s) - narrow) * PX[k] + narrow * PX[k] * 0.52

def check(path):
    s = io.open(path, encoding='utf-8').read()
    out = []
    for svg in re.findall(r'<svg[\s\S]*?</svg>', s):
        rects = [(float(m.group(1)), float(m.group(2)), float(m.group(3)), float(m.group(4)))
                 for m in re.finditer(r'<rect[^>]*?x="([-\d.]+)"[^>]*?y="([-\d.]+)"[^>]*?width="([-\d.]+)"[^>]*?height="([-\d.]+)"', svg)]
        for m in re.finditer(r'<text([^>]*)>(.*?)</text>', svg):
            attrs, body = m.group(1), m.group(2)
            xm = re.search(r'\bx="([-\d.]+)"', attrs); ym = re.search(r'\by="([-\d.]+)"', attrs)
            if not xm or not ym: continue
            x, y = float(xm.group(1)), float(ym.group(1))
            cls = (re.search(r'class="([^"]*)"', attrs) or re.match('','')).group(1) if re.search(r'class="([^"]*)"', attrs) else ''
            anch = 'middle' if 'middle' in attrs else ('end' if 'text-anchor="end"' in attrs else 'start')
            w = width(body, cls)
            box = None
            for rx, ry, rw, rh in rects:
                if rx <= x <= rx + rw and ry - 4 <= y <= ry + rh + 4:
                    if box is None or rw < box[2]: box = (rx, ry, rw, rh)
            if not box: continue
            rx, ry, rw, rh = box
            left  = x - w/2 if anch=='middle' else (x - w if anch=='end' else x)
            right = x + w/2 if anch=='middle' else (x if anch=='end' else x + w)
            over = max(rx - left, right - (rx + rw), 0)
            if over > 0:
                out.append((round(over), round(w), round(rw), re.sub(r'<[^>]+>','',body)[:52]))
    return out

files = sys.argv[1:] or sorted(glob.glob('content/topics/*/*.html'))
worst = 0; flagged = 0
for f in files:
    r = check(f)
    for over, w, rw, txt in r:
        flagged += 1; worst = max(worst, over)
        print(f'  {f.replace("content/topics/","")}: +{over}px  (text {w}px in a {rw}px box)  {txt!r}')
print(f'{flagged} captions estimated to overrun their box; worst {worst}px')
