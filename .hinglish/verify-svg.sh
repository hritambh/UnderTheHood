#!/bin/bash
# Final gate for the diagram-text pass. Baseline is the commit before it started.
cd /Users/hritambh/Documents/UnderTheHood
BASE=${1:-b60b1f8}
echo "=== 1. structure: only captions and aria-labels may have changed (vs $BASE) ==="
fail=0
for f in content/topics/*/*.html; do
  out=$(python3 .hinglish/svgtext.py "$f" "$BASE" 2>&1) || { echo "$out"; fail=1; }
done
[ $fail -eq 0 ] && echo "  all 36 topics: structure intact"
echo
echo "=== 2. width: no caption overruns its box ==="
python3 .hinglish/svgfit.py | tail -3
echo
echo "=== 3. build ==="
npm run build 2>&1 | grep -E "Note:|Built"
echo
echo "=== 4. are the aria-labels actually Hinglish now? ==="
python3 -c "
import glob,io,re
hin=eng=0
for f in sorted(glob.glob('content/topics/*/*.html')):
    for a in re.findall(r'aria-label=\"([^\"]*)\"', io.open(f,encoding='utf-8').read()):
        if len(a) < 25: continue
        (hin := hin) ; 
        if re.search(r'\b(hai|hain|karta|karte|ka|ki|ke|se|me|jo|par)\b', a): hin+=1
        else: eng+=1
print(f'  {hin} aria-labels read Hinglish, {eng} still English')
"
