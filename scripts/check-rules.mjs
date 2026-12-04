#!/usr/bin/env node
/* Does src/validate.mjs still catch what it is supposed to catch?

   The build already runs these rules over every topic, so it tells us a good
   file passes. It cannot tell us a bad file fails: nobody commits a broken
   topic to find out. So this takes a real topic, breaks it one way at a time,
   and checks the complaint comes back. The add page in the browser runs this
   very module, so a check that quietly stops working would let a bad paste
   through to the deploy.

   Usage:  npm run check  */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPaste } from '../src/validate.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const hub = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'hub.json'), 'utf8'));
const trackById = Object.fromEntries(hub.tracks.map(t => [t.id, t]));

/* every topic on the site, so "related:" and "this id is taken" can be checked */
const idTrack = {};
for (const tr of hub.tracks) {
  const dir = path.join(ROOT, 'content', 'topics', tr.id);
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.html')) idTrack[f.slice(0, -5)] = tr.id;
}
const ids = Object.keys(idTrack);

let pass = 0, fail = 0;
const ok = (good, what) => { if (good) pass++; else { fail++; console.error('  FAILED: ' + what); } };

/* a file that is already on the site must come back clean */
const sampleId = 'realtime-communication';
const sampleTrack = idTrack[sampleId];
if (!sampleTrack) {
  console.error(`check-rules.mjs needs content/topics/*/${sampleId}.html to exist. Point it at another topic.`);
  process.exit(1);
}
const good = fs.readFileSync(path.join(ROOT, 'content', 'topics', sampleTrack, sampleId + '.html'), 'utf8');
const track = trackById[sampleTrack];
const ctx = id => ({ id: id || 'a-name-not-in-use', track, knownIds: ids, idTrack, tags: [], orders: [] });

ok(checkPaste(good, ctx()).problems.length === 0, 'a real topic should pass');

/* break it one way at a time; each one has to be reported */
const inWhy = extra => good.replace('<!-- section: why -->', '<!-- section: why -->\n' + extra);
const cases = [
  ['no title', good.replace(/^title:.*$/m, 'title:'), /needs a "title:" line/],
  ['unknown section', good.replace('<!-- section: what -->', '<!-- section: nope -->'), /unknown section "nope"/],
  ['the same section twice', good + '\n<!-- section: what -->\n<p>again</p>', /appears twice/],
  ['a <script> tag', inWhy('<script>alert(1)</script>'), /<script> tag/],
  ['an unknown tag group', good.replace(/^tags:.*$/m, 'tags: colour/Blue'), /unknown group/],
  ['the same tag twice', good.replace(/^tags:.*$/m, 'tags: tech/Redis, tech/Redis'), /listed twice/],
  ['a related topic that does not exist', good.replace(/^related:.*$/m, 'related: no-such-topic'), /does not exist/],
  ['content before the first section', '<!--\ntitle: X\n-->\n<p>loose</p>\n<!-- section: what -->\n<p>a</p>', /content before the first/],
  ['an order that is not a number', good.replace(/^order:.*$/m, 'order: soon'), /"order:" must be a number/],
];
for (const [what, text, want] of cases) {
  const r = checkPaste(text, ctx());
  ok(r.problems.some(p => want.test(p)), `${what} should be a problem, got ${JSON.stringify(r.problems)}`);
}

/* these are style notes: they warn, they do not stop the build */
const soft = [
  ['a table with no wrapper', inWhy('<table><tr><td>x</td></tr></table>'), /table-wrap/],
  ['an <h2>', inWhy('<h2>Nope</h2>'), /use <h4>/],
  ['an <img>', inWhy('<img src="x.png">'), /images and embeds/],
  ['an inline onclick', inWhy('<p onclick="x()">hi</p>'), /inline event handlers/],
  ['a hard-coded colour', inWhy('<p style="color:#ff0000">red</p>'), /hard-coded colour/],
  ['an <svg> with no wrapper', inWhy('<svg role="img" aria-label="x"><rect/></svg>'), /wrap every <svg>/],
  ['a formal word', inWhy('<p>We utilize it.</p>'), /formal words/],
  ['Hindi left in the prose', inWhy('<p>Yeh cache hai.</p>'), /Hindi found/],
  ['a repeated id', inWhy('<p id="dup">a</p><p id="dup">b</p>'), /is used 2 times/],
  ['too many tags', good.replace(/^tags:.*$/m, 'tags: tech/Redis, tech/Kafka, tech/Java, concept/Caching, concept/Scaling, concept/Queues, role/Interview, company/Vymo'), /8 tags\. Keep it to 7/],
  ['too few tags', good.replace(/^tags:.*$/m, 'tags: tech/Redis, concept/Caching'), /only 2 tags/],
  ['no summary', good.replace(/^summary:.*$/m, 'summary:'), /no "summary:" line/],
  ['a one-word summary', good.replace(/^summary:.*$/m, 'summary: Caching.'), /summary is only \d+ characters/],
  ['a rambling summary', good.replace(/^summary:.*$/m, 'summary: ' + 'words and more words '.repeat(30)), /summary is \d+ characters/],
  ['an over-long title', good.replace(/^title:.*$/m, 'title: ' + 'A Very Long Title Indeed '.repeat(4)), /title is \d+ characters/],
  ['a sentence as a category', good.replace(/^category:.*$/m, 'category: Things About Caching And Other Matters'), /category is \d+ words/],
  ['a code-tabs group with one block', inWhy('<div class="code-tabs"><pre data-lang="Java"><code>x</code></pre></div>'), /needs at least two <pre>/],
  ['a data-lang block outside a group', inWhy('<pre data-lang="Java"><code>x</code></pre>'), /must sit inside a <div class="code-tabs">/],
];
for (const [what, text, want] of soft) {
  const r = checkPaste(text, ctx());
  ok(r.notes.some(n => want.test(n)), `${what} should be a note, got ${JSON.stringify(r.notes)}`);
}

/* and the two the add page adds on top, because it knows the whole site */
ok(checkPaste(good, ctx(Object.keys(idTrack)[0])).problems.some(p => /already exists in/.test(p)),
  'a file name that is taken should be refused');
ok(checkPaste(good, { ...ctx(), orders: [{ id: 'something-else', order: 10 }] })
  .notes.some(n => /order 10 is already used/.test(n)), 'a repeated order number should be a note');
ok(checkPaste(good.replace(/^tags:.*$/m, 'tags: tech/redis'), { ...ctx(), tags: [{ slug: 'redis', label: 'Redis', group: 'tech' }] })
  .notes.some(n => /is spelt "Redis"/.test(n)), 'a tag spelt two ways should be a note');

console.log(fail
  ? `check-rules: ${pass} passed, ${fail} FAILED`
  : `check-rules: all ${pass} checks pass. The rules in src/validate.mjs still fire.`);
process.exit(fail ? 1 : 0);
