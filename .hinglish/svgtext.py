# -*- coding: utf-8 -*-
"""Prove that an SVG edit changed ONLY caption text and aria-label values.
   usage: python3 .hinglish/svgtext.py <file> [baseline-ref]
   Everything else -- geometry, ids, classes, element order, counts, and the
   whole non-SVG body of the topic -- must be byte-identical."""
import io, re, sys, subprocess

path = sys.argv[1]
ref  = sys.argv[2] if len(sys.argv) > 2 else 'HEAD'
old = subprocess.run(['git','show',f'{ref}:{path}'],capture_output=True,text=True).stdout
new = io.open(path, encoding='utf-8').read()
if not old: sys.exit(f'no baseline for {path} at {ref}')

def skeleton(s):
    """blank out the only things allowed to change"""
    s = re.sub(r'(<text[^>]*>)(.*?)(</text>)', r'\1@\3', s)
    s = re.sub(r'aria-label="[^"]*"', 'aria-label="@"', s)
    return s

a, b = skeleton(old), skeleton(new)
if a != b:
    # find the first differing line to make the failure readable
    la, lb = a.split('\n'), b.split('\n')
    for i,(x,y) in enumerate(zip(la,lb)):
        if x != y:
            print(f'  {path}: STRUCTURE CHANGED at line {i+1}')
            print(f'    was: {x.strip()[:150]}')
            print(f'    now: {y.strip()[:150]}')
            sys.exit(1)
    print(f'  {path}: STRUCTURE CHANGED (line count {len(la)} -> {len(lb)})'); sys.exit(1)

# and nothing outside the diagrams moved
strip = lambda s: re.sub(r'<svg[\s\S]*?</svg>', '@SVG@', s)
if strip(old) != strip(new):
    print(f'  {path}: text outside the diagrams changed'); sys.exit(1)

n_t = len(re.findall(r'<text[^>]*>', new)); n_a = len(re.findall(r'aria-label="', new))
changed = sum(1 for x,y in zip(re.findall(r'<text[^>]*>(.*?)</text>', old),
                               re.findall(r'<text[^>]*>(.*?)</text>', new)) if x != y)
print(f'  {path.split("/")[-1]:<34} OK  ({changed} of {n_t} captions changed, {n_a} aria-labels)')
