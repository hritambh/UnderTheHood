/* The ChatGPT prompt, in one place.

   Two things need it and they must not drift apart:
     - src/add.js builds it in the browser for the "Copy the prompt" button
     - scripts/build.mjs writes it to site/prompts/<track>.txt, which is what
       the "Open ChatGPT" link sends ChatGPT to read

   Why a file at all: the whole prompt is 60,000 characters, and ChatGPT's
   ?q= parameter gives out somewhere past 48,000 encoded. TOPIC_STYLE.md on
   its own encodes to about 45,000, so nothing like the real prompt fits in a
   URL. The link therefore carries a short brief and the address of the rest. */

import { TAG_GROUPS } from './validate.mjs';

/* Everything the model has to get right that a machine can check. These are
   the exact things validate.mjs looks for, said as instructions. */
export const HARD_RULES = [
  'Escape &lt; &gt; and &amp; inside every code block, or the page breaks.',
  'Wrap every <table> in <div class="table-wrap">...</div>.',
  'Wrap every <svg> in <div class="diagram">...</div>, and give the <svg> role="img" and an aria-label that says what it shows.',
  'Draw at least two diagrams as inline SVG. No <img>, no <iframe>, no embeds.',
  'Never hard-code a colour (no fill="#123456", no stroke:rgb(...)). Use the diagram classes so dark mode works.',
  'Sub-headings are <h4>. Never <h1>, <h2> or <h3>.',
  'No <script> tags and no inline onclick or other on... attributes.',
  'Every id="..." inside the topic must be unique, including SVG arrow-marker ids. Name them after the topic, like ah-rate-limiting.',
  'The revision section is one <ul> and nothing else: no headings, no tables, no ordered lists.',
  'The first section ends with a one-line summary in <p class="note">One-line version: ...</p>.',
];

/* order numbers this track has not used yet, as a short hint */
export function freeOrders(tr) {
  const used = {};
  (tr.orders || []).forEach(o => { used[o.order] = 1; });
  const free = [];
  for (let n = 10; n <= 400 && free.length < 6; n += 10) if (!used[n]) free.push(n);
  return free.length ? free : ['any number not in use'];
}

/* The prompt without the subject: what goes in the served file, and what the
   copied prompt carries under its subject line. */
export function promptBody(D, trackId, opts) {
  const o = opts || {};
  const tr = D.tracks.filter(t => t.id === trackId)[0];
  const out = [];

  out.push('## What to reply with');
  out.push('');
  out.push('Reply with the file and NOTHING else. No greeting, no explanation, no markdown');
  out.push('code fences around it. Your whole answer is pasted straight into a .html file.');
  out.push('');
  out.push('The file is HTML fragments, not a whole web page. It starts with a comment holding');
  out.push('the header fields, then each section is introduced by its own marker line:');
  out.push('');
  out.push('<!--');
  out.push('title: ');
  out.push('summary: ');
  out.push('category: ');
  out.push('order: ');
  out.push('related: ');
  out.push('tags: ');
  out.push('-->');
  out.push('');
  tr.sections.forEach(s => {
    out.push('<!-- section: ' + s[0] + ' -->');
    out.push('');
  });
  out.push('All ' + tr.sections.length + ' sections must be there, in that order, each with real content under it.');
  out.push('');
  out.push('## Rules a machine checks, so get these exactly right');
  out.push('');
  HARD_RULES.forEach((r, i) => out.push((i + 1) + '. ' + r));
  out.push('');
  out.push('Tags: three to seven, comma separated, each written group/Label. The groups are: ' +
    Object.keys(TAG_GROUPS).join(', ') + '. A tag with no group lands under General.');
  out.push('Reuse a tag from the list below before inventing a new one.');
  out.push('');
  out.push('related: is a comma separated list of file names of topics that already exist.');
  out.push('Only use ids from the "already taken" list below, or leave it empty.');
  out.push('');
  out.push('order: a number that no other topic in this track uses. Free numbers in this track: ' +
    freeOrders(tr).join(', ') + '.');
  out.push('');
  out.push('===================================================================');
  out.push('THE RULES EVERY TOPIC FOLLOWS  (TOPIC_STYLE.md)');
  out.push('===================================================================');
  out.push('');
  out.push(D.style);
  out.push('');
  out.push('===================================================================');
  out.push('THIS TRACK’S FORMAT  (formats/' + tr.id + '.md)');
  out.push('===================================================================');
  out.push('');
  out.push(tr.format);
  out.push('');
  out.push('===================================================================');
  out.push('TAGS ALREADY IN USE — reuse before inventing');
  out.push('===================================================================');
  out.push('');
  Object.keys(D.tagsByGroup).forEach(g => {
    out.push((g || 'general') + '/ — ' + D.tagsByGroup[g].join(', '));
  });
  out.push('');
  out.push('===================================================================');
  out.push('FILE NAMES ALREADY TAKEN — pick a different one');
  out.push('===================================================================');
  out.push('');
  out.push(D.ids.join(', '));
  out.push('');
  if (o.example !== false && tr.example) {
    out.push('===================================================================');
    out.push('A REAL TOPIC FROM THIS TRACK (' + tr.example.id + ') — copy its shape, not its subject');
    out.push('===================================================================');
    out.push('');
    out.push(tr.example.text);
    out.push('');
  }
  out.push('===================================================================');
  return out.join('\n');
}

export function subjectLine(D, trackId, subject) {
  const tr = D.tracks.filter(t => t.id === trackId)[0];
  return [
    'You are writing ONE topic page for a static learning site called UnderTheHood.',
    '',
    'SUBJECT: ' + subject,
    'TRACK: ' + tr.title + '  (the file goes in content/topics/' + tr.id + '/)',
    '',
  ].join('\n');
}

/* The whole thing, for the clipboard. */
export function promptFull(D, trackId, subject, opts) {
  return subjectLine(D, trackId, subject) + promptBody(D, trackId, opts) +
    '\n\nNow write the file for: ' + subject;
}

/* What the "Open ChatGPT" link puts in ?q=. The rules are too big for a URL,
   so this is a brief that points at the file holding them. It tells ChatGPT
   to stop rather than guess if it cannot open that page: a topic written
   without the rules fails the checks anyway, and a clear refusal is easier to
   act on than a plausible wrong answer. */
export function chatBrief(D, trackId, subject, rulesUrl) {
  const tr = D.tracks.filter(t => t.id === trackId)[0];
  return [
    'You are writing ONE topic page for a static learning site called UnderTheHood.',
    '',
    'SUBJECT: ' + subject,
    'TRACK: ' + tr.title + '  (the file goes in content/topics/' + tr.id + '/)',
    '',
    'First open this page and read all of it. It holds the format, the rules, the tags',
    'and file names already in use, and a real topic from this track as an example:',
    '',
    rulesUrl,
    '',
    'Then follow it exactly and write the file for: ' + subject,
    '',
    'Reply with the file and NOTHING else: no greeting, no explanation, no markdown code',
    'fences around it. Your whole answer gets pasted straight into a .html file.',
    '',
    'If you cannot open that page, say so and stop. Do not guess the format: a topic',
    'written without those rules is rejected by the site and wastes both our time.',
  ].join('\n');
}
