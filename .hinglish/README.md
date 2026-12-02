# hing.py

Splices new prose over a topic while keeping its code blocks and diagrams
byte-identical, then diffs the result against git to prove nothing moved.

    python3 .hinglish/hing.py <topic-file> <new-prose-file>

The prose file uses `__PRE0__`, `__PRE1__`… for each `<pre>…</pre>` and
`__SVG0__`, `__SVG1__`… for each `<div class="diagram">…</div>`, in document
order. It prints `OK`, or names what changed.

Written for the Hinglish language pass. Reusable for any pass that rewrites
words and must not touch the pictures. The writing rules themselves live in
`TOPIC_STYLE.md` part 8 — deliberately not copied here, so there is no second
copy to drift.
