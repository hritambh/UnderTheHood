# -*- coding: utf-8 -*-
"""Splice new Hinglish prose over a topic, keeping code and diagrams byte-identical.
   usage: python3 /tmp/hing.py <topic-file> <new-prose-file>
   The prose file uses __PRE0__.. and __SVG0__.. where the originals go."""
import io, re, sys, subprocess
path, prose_file = sys.argv[1], sys.argv[2]
old = io.open(path, encoding='utf-8').read()
PRES = re.findall(r'<pre>[\s\S]*?</pre>', old)
SVGS = re.findall(r'<div class="diagram">[\s\S]*?</div>', old)
doc = io.open(prose_file, encoding='utf-8').read()
for i, p in enumerate(PRES): doc = doc.replace('__PRE%d__' % i, p)
for i, s in enumerate(SVGS): doc = doc.replace('__SVG%d__' % i, s)
left = re.findall(r'__(?:PRE|SVG)\d+__', doc)
if left: sys.exit('LEFTOVER placeholder(s): %s (file has %d pre, %d svg)' % (set(left), len(PRES), len(SVGS)))
io.open(path, 'w', encoding='utf-8').write(doc)

# prove the guard held, against git HEAD
head = subprocess.run(['git','show','HEAD:'+path], capture_output=True, text=True).stdout
new = io.open(path, encoding='utf-8').read()
bad = []
for name, pat in [('diagrams', r'<div class="diagram">[\s\S]*?</div>'),
                  ('code', r'<pre>[\s\S]*?</pre>'),
                  ('sections', r'<!-- section: \w+ -->'),
                  ('svg coords', r'(?:x|y|x1|y1|x2|y2|cx|cy|r|width|height|viewBox|d)="[^"]*"'),
                  ('marker ids', r'marker id="[^"]+"'),
                  ('aria', r'aria-label="[^"]*"')]:
    if re.findall(head, pat) if False else re.findall(pat, head) != re.findall(pat, new): bad.append(name)
for k in ('title','category','order','related'):
    a = re.search(r'^%s: (.*)$' % k, head, re.M)
    b = re.search(r'^%s: (.*)$' % k, new, re.M)
    if (a.group(1) if a else None) != (b.group(1) if b else None): bad.append('header '+k)
print(('  %-34s' % path.split('/')[-1]) + ('OK' if not bad else 'CHANGED: ' + ', '.join(bad)))
