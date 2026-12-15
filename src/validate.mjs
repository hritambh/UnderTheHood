/* The topic rules, in one place.

   Both the build and the "Add a topic" page in the browser run these, so a
   paste that passes in the browser is a paste the build will accept. Nothing
   in here touches the file system or the DOM, on purpose: scripts/build.mjs
   imports it directly, and the build also copies it to site/assets/ so the
   add page can import it as a module.

   The rules themselves live in TOPIC_STYLE.md and formats/<track>.md. This
   file only checks the ones a machine can check. */

/* ---- tags ----
   A tag is a free label that cuts across tracks: a company, a tool, a theme.
   Written in a topic header as "tags: company/Netflix, tech/Kafka, Caching".
   The part before the "/" is the group it shows under on the tags page; with
   no group a tag lands under General. The slug comes from the label alone, so
   "company/Netflix" and a plain "Netflix" are the same tag. */
export const TAG_GROUPS = {
  company: 'Companies',
  tech: 'Tech and tools',
  concept: 'Concepts',
  role: 'Roles and interviews',
  scale: 'Scale and numbers',
};

export const slugify = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export function parseTag(raw) {
  const text = String(raw).trim();
  if (!text) return null;
  const i = text.indexOf('/');
  const group = i > 0 ? slugify(text.slice(0, i)) : '';
  const label = (i >= 0 ? text.slice(i + 1) : text).trim().replace(/\s+/g, ' ');
  const id = slugify(label);
  if (!label || !id) return null;
  return { group, label, slug: id };
}

/* ---- turning HTML back into words ---- */
export const noSvg = html => String(html).replace(/<svg[\s\S]*?<\/svg>/gi, ' ');

/* A tabbed code block ships the same solution in two languages, but a reader
   only ever sees one tab. Counting both would inflate the reading time by a
   whole extra copy of the code, so keep the first <pre> of each group. */
export const oneLang = html => String(html).replace(
  /<div class="code-tabs">([\s\S]*?)<\/div>/gi,
  (whole, inner) => {
    const first = inner.match(/<pre[\s\S]*?<\/pre>/i);
    return first ? first[0] : ' ';
  });

export const plain = html => String(html)
  .replace(/<\/?(strong|em|code|b|i|span|sup|sub)\b[^>]*>/gi, '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').trim();

/* ---- length and visual budget (TOPIC_STYLE.md part 7) ---- */
export const MAX_SECTION_WORDS = 400;  // prose only; code and diagram text don't count
export const MIN_DIAGRAMS = 2;

/* tags per topic (TOPIC_STYLE.md part 4a) */
export const MIN_TAGS = 3;
export const MAX_TAGS = 7;

/* Header field sizes (TOPIC_STYLE.md part 4). The guide calls title, summary
   and category required and gives each a size, but only title's presence was
   ever checked. These are the sizes the 56 hand-written topics actually sit
   in, with headroom: titles run 4-50 characters, summaries 136-289, and
   categories one to three words. A summary is not decoration -- it is the
   card on the home page, the line under the page heading, the page's meta
   description and a field in the search index -- so an empty or rambling one
   shows up in four places. */
export const MAX_TITLE_CHARS = 60;
export const MIN_SUMMARY_CHARS = 60;
export const MAX_SUMMARY_CHARS = 350;
export const MAX_CATEGORY_WORDS = 3;

/* Aim for about 2,500 words: a 12 to 13 minute read. The number is a
   suggestion and nothing more. It never fails a build and never has to be
   satisfied: a subject that needs more room takes it, and writing is never
   trimmed to land under a count. The note below is information, not an
   instruction, and only fires far enough past the target to be worth a glance.
   system-design's deepDives holds 2-4 sub-dives, so it gets more room again. */
export const BUDGET = {
  'system-design': { target: 'about 2,500', max: 3600, sections: { deepDives: 650 } },
  /* These two tracks answer a cluster of interview questions in one topic
     ("Future vs CompletableFuture" is four questions; "Binary Search on
     Answer" is six problems). Squeezing that into 2,500 words makes it
     unclear, which defeats the point, so they get more room. */
  'languages': { target: 'about 3,500', max: 5200, sections: {} },
  'dsa': { target: 'about 3,000', max: 5000, sections: { walkthrough: 600, code: 700 } },
  /* security's interview section carries three sub-parts (questions,
     follow-ups, where it fits), so it needs more than one section's room. */
  'security': { target: 'about 2,800', max: 4000, sections: { interview: 560 } },
  /* core-concepts' interview section also carries three sub-parts. */
  'core-concepts': { target: 'about 2,500', max: 3600, sections: { interview: 560 } },
};
export const DEFAULT_BUDGET = { target: 'about 2,500', max: 3600, sections: {} };
export const budgetFor = track => BUDGET[track] || DEFAULT_BUDGET;

/* ---- word lists ---- */
export const FORMAL_WORDS = /\b(utili[sz]e[sd]?|utili[sz]ing|leverag(?:e|es|ed|ing)|facilitat\w+|subsequently|consequently|furthermore|moreover|thus|hence|therefore|whereas|aforementioned|in order to|prior to|with respect to|numerous|commenc\w+|thereby|wherein|plethora|myriad|paradigm|seamless(?:ly)?|delv(?:e|es|ed|ing)|pivotal|paramount|compris\w+|ascertain\w*|elucidat\w+|necessitat\w+|pertaining|albeit|whilst|nonetheless|nevertheless|approximately|sufficient(?:ly)?|obtain(?:s|ed|ing)?|mitigat\w+|additionally|regarding|endeavou?r\w*)\b/gi;

/* Topics are written in English. These are Hindi words in Roman script that
   are not also English words, so one of them in a topic means a sentence
   slipped back into Hinglish. The site was written that way for a while and
   has been moved back; see "Language: plain English" in TOPIC_STYLE.md. */
export const HINDI_WORDS = /\b(hai|hain|hota|hoti|hote|hona|karta|karti|karte|karna|karne|karo|karoge|kiya|kiye|jaata|jaati|jaate|rehta|rehti|rehte|nahi|nahin|kyunki|kyun|kaise|kaisa|matlab|isliye|saath|liye|wala|wali|wale|thoda|thodi|zyada|bahut|chahiye|sakta|sakti|sakte|lekin|phir|abhi|yahan|wahan|tera|tere|teri|tujhe|apna|apni|apne|dono|agar|warna|taaki|hoga|hogi|honge|milta|milti|dekho|socho|jaise|waise|pehle|andar|bina|wapas|khud|sirf|aur|magar|toh|koi|kuch|har|yeh|woh|cheez|baat|jagah|wajah|tareeka|hissa|farak|sawaal|jawab|khaali|bekaar|waqt|aasaan|mushkil|galat|sahi|chhota|bada|jaldi|bas|likho|likhna|banao|dekho|socho|chalo|lagao|rakho|daalo|samjho|mehnga|sasta|dheema|tez|bhaari|zinda|bharosa|gayab|ginti|sakht|ijazat|surakshit|naya|nayi|naye|hata|hatao|hataya|peeche|aage|phenk|phenka|bahar|baar|chaar|teen|nichod|pehla|pehli|ginta|chalta|chalti|badal|badla|pakad|puraana|purana)\b/gi;

/* ---- cut one topic file into its parts ----
   A header comment with "key: value" lines, then sections split by
   <!-- section: key --> marker lines. Nothing here judges the file: it only
   says where the pieces start and stop, so parseTopic below and the in-page
   editor read the same file the same way. Returns null if there is no header.

   parts is a list, not a map, so a key used twice survives this step and
   parseTopic can still complain about it. */
export function splitTopic(raw) {
  const text = String(raw).replace(/\r\n/g, '\n');
  const head = text.match(/^\s*<!--([\s\S]*?)-->/);
  if (!head) return null;
  const body = text.slice(head[0].length);
  /* The marker line itself is kept, and each section's html keeps the blank
     lines it came with. head + stray + every mark + every html is the file
     again, character for character, so publishing a topic whose text nobody
     touched is a commit with nothing in it -- and an edit to one section
     shows up in the diff as that section alone. */
  const re = /^[ \t]*<!--\s*section:\s*([A-Za-z0-9_-]+)\s*-->[ \t]*$/gm;
  const marks = [];
  let m;
  while ((m = re.exec(body))) marks.push({ key: m[1], at: m.index, end: re.lastIndex, mark: m[0] });
  const parts = marks.map((x, i) => ({
    key: x.key,
    mark: x.mark,
    html: body.slice(x.end, i + 1 < marks.length ? marks[i + 1].at : body.length),
  }));
  return {
    head: head[0],
    headInner: head[1],
    stray: marks.length ? body.slice(0, marks[0].at) : body,
    parts,
  };
}

/* splitTopic in reverse. Give it back what splitTopic gave you and you get
   the same file; change one part's html and only that part moves. */
export function joinTopic(cut) {
  return cut.head + cut.stray + cut.parts.map(p => p.mark + p.html).join('');
}

/* ---- the top-level blocks of one section ----
   A section is a run of blocks: a <p>, a <ul>, a <div class="diagram">, a
   <pre>. This walks the tags and returns where each outermost one starts and
   stops, so the in-page editor can put a note between two of them instead of
   only at the end. The Nth block here is the Nth element child the browser
   renders, which is what makes "add a note right here" land where it looks
   like it will.

   Quoted attribute values are stepped over whole, so a ">" inside one does
   not end a tag early. Inside <pre> the topic rules already require &lt; and
   &gt;, and an <svg> closes its own tags, so depth counting carries through
   both. */
const VOID_TAGS = /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i;

export function topBlocks(html) {
  const text = String(html);
  const re = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)(\/?)>/g;
  const out = [];
  const stack = [];
  let start = -1, m;
  const close = at => { out.push({ start, end: at }); start = -1; };

  while ((m = re.exec(text))) {
    if (start < 0) start = m.index;

    if (m[0].slice(0, 4) === '<!--') {
      if (!stack.length) close(re.lastIndex);
      continue;
    }

    if (m[1]) {
      /* An end tag pops back to the matching start tag and throws away
         whatever was left open inside it. That is what a browser does, and it
         is what makes an <svg> full of <rect ...> written without a closing
         slash finish where </svg> says it does, instead of swallowing the
         rest of the section. An end tag that matches nothing is ignored. */
      const name = m[1].toLowerCase();
      let at = -1;
      for (let i = stack.length - 1; i >= 0; i--) if (stack[i] === name) { at = i; break; }
      if (at < 0) continue;
      stack.length = at;
      if (!stack.length) close(re.lastIndex);
      continue;
    }

    const name = m[2].toLowerCase();
    if (m[4] === '/' || VOID_TAGS.test(name)) {
      if (!stack.length) close(re.lastIndex);
      continue;
    }
    /* <p> cannot hold another <p>: a second one ends the first */
    if (name === 'p' && stack[stack.length - 1] === 'p') {
      stack.pop();
      if (!stack.length) { out.push({ start, end: m.index }); start = m.index; }
    }
    stack.push(name);
  }
  /* a tag nobody closed: keep what is left as one last block rather than
     losing it */
  if (start >= 0) out.push({ start, end: text.length });
  return out;
}

/* The header's "key: value" lines, in the order they were written, with any
   line that is not one kept as it stands. Editing a value and writing the
   lines back out leaves the rest of the header exactly as it was. */
export function headerLines(headInner) {
  return String(headInner).split('\n').map(line => {
    const i = line.indexOf(':');
    if (i <= 0 || !/^[ \t]*[A-Za-z][A-Za-z0-9_-]*[ \t]*$/.test(line.slice(0, i))) return { raw: line };
    return { key: line.slice(0, i).trim().toLowerCase(), value: line.slice(i + 1).trim(), raw: line };
  });
}

/* ---- read one topic file ----
   Returns the topic and the problems found while reading it; a problem means
   the build would stop. */
export function parseTopic(id, raw, sectionKeys) {
  const problems = [];
  const bad = msg => problems.push(msg);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) bad('file name must use only small letters, digits and dashes');

  const cut = splitTopic(raw);
  if (!cut) {
    bad('must start with a <!-- ... --> header holding title, summary, category, order, related');
    return { topic: null, problems };
  }

  const meta = {};
  for (const line of cut.headInner.split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  if (!meta.title) bad('header needs a "title:" line');
  if (meta.order && !Number.isFinite(Number(meta.order))) bad('"order:" must be a number');

  const tags = [];
  const seenTags = new Set();
  for (const one of (meta.tags || '').split(',')) {
    if (!one.trim()) continue;
    const tag = parseTag(one);
    if (!tag) { bad(`tag "${one.trim()}" has no letters or digits in it`); continue; }
    if (tag.group && !TAG_GROUPS[tag.group]) {
      bad(`tag "${one.trim()}" uses an unknown group "${tag.group}". Groups: ${Object.keys(TAG_GROUPS).join(', ')}`);
      continue;
    }
    if (tag.label.length > 40) { bad(`tag "${tag.label}" is too long; keep a tag under 40 letters`); continue; }
    if (seenTags.has(tag.slug)) { bad(`tag "${tag.label}" is listed twice`); continue; }
    seenTags.add(tag.slug);
    tags.push(tag);
  }

  if (cut.stray.trim()) bad('found content before the first "<!-- section: ... -->" line');
  const sections = {};
  for (const part of cut.parts) {
    const key = part.key, html = part.html.trim();
    if (!sectionKeys.includes(key)) { bad(`unknown section "${key}". Use one of: ${sectionKeys.join(', ')}`); continue; }
    if (key in sections) { bad(`section "${key}" appears twice`); continue; }
    if (/<script\b/i.test(html)) { bad(`section "${key}" has a <script> tag, which is not allowed`); continue; }
    if (html) sections[key] = html;
  }
  if (!Object.keys(sections).length) bad('has no sections');

  return {
    topic: {
      id,
      title: meta.title || id,
      summary: meta.summary || '',
      category: meta.category || '',
      order: meta.order ? Number(meta.order) : 999,
      prerequisites: (meta.related || '').split(',').map(s => s.trim()).filter(Boolean),
      /* A topic lives in exactly one track: the folder it sits in. "alsoIn:"
         lets it be shown under other tracks as well, the way a tag cuts across
         them. Ids only here; the build checks they exist, because only it has
         read content/hub.json. */
      alsoIn: (meta.alsoin || '').split(',').map(s => s.trim()).filter(Boolean),
      tags,
      sections,
    },
    problems,
  };
}

/* ---- the checks one topic has to pass ----
   t      a topic from parseTopic, with t.track.id and t.track.sections set
   ctx    { file, knownIds }  knownIds is every topic id on the site, so a
          "related:" line can be checked without reading the other files.
   Returns the hard problems (the build stops) and the soft notes (it warns). */
export function checkTopic(t, ctx) {
  const problems = [], notes = [];
  const file = ctx.file;
  const knownIds = ctx.knownIds || new Set();

  const missing = t.track.sections.map(s => s[0]).filter(k => !t.sections[k]);
  if (missing.length) notes.push(`${file}: missing sections: ${missing.join(', ')}`);
  for (const r of t.prerequisites) if (!knownIds.has(r)) problems.push(`${file}: related topic "${r}" does not exist`);

  /* "alsoIn:" cross-lists a topic under another track. The track ids are only
     known once hub.json has been read, so this runs when the caller passes
     them; the add page and the editor do, as the build does. */
  if (ctx.trackIds) {
    const seenAlso = new Set();
    for (const a of (t.alsoIn || [])) {
      if (!ctx.trackIds.has(a)) problems.push(`${file}: "alsoIn:" names a track "${a}" that does not exist. Tracks: ${[...ctx.trackIds].join(', ')}`);
      else if (a === t.track.id) problems.push(`${file}: "alsoIn:" names "${a}", which is the track this topic already lives in`);
      else if (seenAlso.has(a)) problems.push(`${file}: "alsoIn:" names "${a}" twice`);
      seenAlso.add(a);
    }
  }
  if (t.title && t.title.length > MAX_TITLE_CHARS) {
    notes.push(`${file}: the title is ${t.title.length} characters. Keep it under ${MAX_TITLE_CHARS} or it crowds the card (TOPIC_STYLE.md part 4)`);
  }

  if (!t.summary) {
    notes.push(`${file}: header has no "summary:" line. It is the card on the home page, the line under the heading, the page description and a search field, so four places go blank without it`);
  } else if (t.summary.length < MIN_SUMMARY_CHARS) {
    notes.push(`${file}: the summary is only ${t.summary.length} characters. One or two sentences saying what the thing is (TOPIC_STYLE.md part 4)`);
  } else if (t.summary.length > MAX_SUMMARY_CHARS) {
    notes.push(`${file}: the summary is ${t.summary.length} characters. One or two sentences; past about ${MAX_SUMMARY_CHARS} it stops fitting the card (TOPIC_STYLE.md part 4)`);
  }

  if (!t.category) notes.push(`${file}: header has no "category:" line`);
  else if (t.category.split(/\s+/).filter(Boolean).length > MAX_CATEGORY_WORDS) {
    notes.push(`${file}: the category is ${t.category.split(/\s+/).filter(Boolean).length} words. One to three, like "Performance" or "Messaging" (TOPIC_STYLE.md part 4)`);
  }
  /* Three to seven (TOPIC_STYLE.md part 4a): fewer and the topic is hard to
     find, more and every tag stops meaning anything. Worth checking rather
     than trusting, now that a topic can arrive from a model instead of being
     written by hand. */
  if (!t.tags.length) notes.push(`${file}: header has no "tags:" line, so this topic cannot be found on the tags page`);
  else if (t.tags.length < MIN_TAGS) notes.push(`${file}: only ${t.tags.length} ${t.tags.length === 1 ? 'tag' : 'tags'}. A topic needs ${MIN_TAGS} to ${MAX_TAGS}, or it is hard to find (TOPIC_STYLE.md part 4a)`);
  else if (t.tags.length > MAX_TAGS) notes.push(`${file}: ${t.tags.length} tags. Keep it to ${MAX_TAGS}: tag what the topic is about, not everything it mentions, or every tag stops meaning anything (TOPIC_STYLE.md part 4a). Drop ${t.tags.length - MAX_TAGS}: ${t.tags.map(x => x.label).join(', ')}`);

  /* style checks from TOPIC_STYLE.md (code blocks are skipped) */
  const ids = {};
  const formal = {};
  for (const html of Object.values(t.sections)) {
    const prose = html.replace(/<pre[\s\S]*?<\/pre>/gi, ' ').replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<code>[\s\S]*?<\/code>/gi, ' ').replace(/<[^>]+>/g, ' ');
    for (const m of prose.matchAll(FORMAL_WORDS)) formal[m[0].toLowerCase()] = (formal[m[0].toLowerCase()] || 0) + 1;
  }
  if (Object.keys(formal).length) {
    notes.push(`${file}: formal words found, use plain ones (see "Writing style" in TOPIC_STYLE.md): ${Object.entries(formal).map(([w, n]) => `${w} ×${n}`).join(', ')}`);
  }

  /* Hindi left over from when the site was written in Hinglish. The header
     summary and the comments inside code blocks are read too, so they are
     checked with the prose. */
  const hindi = {};
  const countHindi = text => {
    for (const m of String(text).matchAll(HINDI_WORDS)) {
      hindi[m[0].toLowerCase()] = (hindi[m[0].toLowerCase()] || 0) + 1;
    }
  };
  countHindi(t.summary);
  for (const html of Object.values(t.sections)) {
    countHindi(html.replace(/<pre[\s\S]*?<\/pre>/gi, ' ').replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<code>[\s\S]*?<\/code>/gi, ' ').replace(/<[^>]+>/g, ' '));
    for (const blk of html.matchAll(/<pre[^>]*><code>([\s\S]*?)<\/code><\/pre>/gi)) {
      for (const line of blk[1].split('\n')) {
        const c = /(?:\/\/|--|#)\s*(.*)$/.exec(line);
        if (c) countHindi(c[1]);
      }
    }
    /* diagram captions and labels are prose too */
    for (const svg of html.matchAll(/<svg[\s\S]*?<\/svg>/gi)) {
      for (const txt of svg[0].matchAll(/<text[^>]*>([\s\S]*?)<\/text>/gi)) countHindi(txt[1]);
      for (const al of svg[0].matchAll(/aria-label="([^"]*)"/gi)) countHindi(al[1]);
    }
  }
  if (Object.keys(hindi).length) {
    const top = Object.entries(hindi).sort((a, b) => b[1] - a[1]).slice(0, 8);
    notes.push(`${file}: Hindi found; topics are written in English (see "Language: plain English" in TOPIC_STYLE.md): ${top.map(([w, n]) => `${w} ×${n}`).join(', ')}`);
  }

  /* length and visuals: keep topics readable in one sitting (TOPIC_STYLE.md part 7) */
  const all = Object.values(t.sections).join(' ');
  const topicWords = plain(oneLang(noSvg(all))).split(/\s+/).filter(Boolean).length;
  const budget = budgetFor(t.track.id);
  if (topicWords > budget.max) {
    notes.push(`${file}: ${topicWords} words, about a ${Math.round(topicWords / 200)} minute read. The target is ${budget.target}, which is a suggestion, not a limit. Nothing to fix if the subject earns it`);
  }
  const long = [];
  const diagrams = (all.match(/class="diagram"/g) || []).length;
  if (diagrams < MIN_DIAGRAMS) {
    notes.push(`${file}: ${diagrams === 0 ? 'no diagrams' : 'only 1 diagram'}. A topic needs at least ${MIN_DIAGRAMS}; turn the longest explanation into one (TOPIC_STYLE.md part 7)`);
  }

  for (const [key, html] of Object.entries(t.sections)) {
    const at = `${file}, section "${key}"`;
    const secWords = plain(noSvg(html).replace(/<pre[\s\S]*?<\/pre>/gi, ' '))
      .split(/\s+/).filter(Boolean).length;
    const secMax = budget.sections[key] || MAX_SECTION_WORDS;
    if (secWords > secMax) long.push(`${key} ${secWords}`);
    if ((html.match(/<p>/g) || []).length >= 4 && !/<(ul|ol|table|pre|svg|h4)\b/i.test(html)) {
      notes.push(`${at}: four or more paragraphs with no list, table, diagram or code. Break it up or draw it (TOPIC_STYLE.md part 7)`);
    }
    const h = html.replace(/<pre[\s\S]*?<\/pre>/gi, '');
    if (/<h[1-3]\b/i.test(h)) notes.push(`${at}: use <h4> for sub-headings, not h1, h2 or h3`);
    if (/<[a-z][^>]*\son[a-z]+\s*=/i.test(h)) notes.push(`${at}: inline event handlers (onclick and similar) are not allowed`);
    if (/<(img|iframe|object|embed)\b/i.test(h)) notes.push(`${at}: images and embeds are not allowed; draw diagrams as SVG`);
    if (/(fill|stroke|color)\s*[=:]\s*["']?\s*(#[0-9a-f]{3,8}\b|rgb|hsl)/i.test(h)) notes.push(`${at}: hard-coded colour found; use the diagram classes so dark mode works`);
    if ((h.match(/<table\b/gi) || []).length > (h.match(/class="table-wrap"/g) || []).length) notes.push(`${at}: wrap every <table> in <div class="table-wrap">`);
    /* a tabbed code block: one <div class="code-tabs"> holding one <pre data-lang="..."> per language */
    for (const grp of html.matchAll(/<div class="code-tabs">([\s\S]*?)<\/div>/gi)) {
      const langs = [...grp[1].matchAll(/<pre\s[^>]*data-lang="([^"]*)"/gi)].map(m => m[1]);
      const pres = (grp[1].match(/<pre\b/gi) || []).length;
      if (pres < 2) notes.push(`${at}: a <div class="code-tabs"> needs at least two <pre> blocks, one per language`);
      if (langs.length < pres) notes.push(`${at}: every <pre> inside <div class="code-tabs"> needs a data-lang, like data-lang="Java"`);
      const seen = new Set();
      for (const l of langs) {
        if (seen.has(l)) notes.push(`${at}: data-lang="${l}" is used twice in one <div class="code-tabs">`);
        seen.add(l);
      }
    }
    /* a data-lang <pre> outside a group would render as a stray tab-less block */
    const loose = html.replace(/<div class="code-tabs">[\s\S]*?<\/div>\s*<\/div>|<div class="code-tabs">[\s\S]*?<\/div>/gi, ' ');
    if (/<pre\s[^>]*data-lang=/i.test(loose)) notes.push(`${at}: a <pre data-lang="..."> must sit inside a <div class="code-tabs">`);
    if ((h.match(/<svg\b/gi) || []).length > (h.match(/class="diagram"/g) || []).length) notes.push(`${at}: wrap every <svg> in <div class="diagram">`);
    if (/<svg\b(?![^>]*aria-label)/i.test(h)) notes.push(`${at}: the <svg> needs role="img" and an aria-label`);
    for (const m of h.matchAll(/<[a-z][^>]*\sid="([^"]+)"/gi)) (ids[m[1]] ||= []).push(key);
  }
  if (long.length) {
    notes.push(`${file}: long sections (${long.join(', ')}). Sections usually sit near 150 words. A suggestion, not a limit`);
  }
  for (const [id, where] of Object.entries(ids)) {
    if (where.length > 1) notes.push(`${file}: id "${id}" is used ${where.length} times (sections: ${[...new Set(where)].join(', ')}); ids must be unique in a topic`);
  }
  if (t.sections.revision && /<(h4|details|ol|table)\b/i.test(t.sections.revision)) {
    notes.push(`${file}: revision must be only one summary list (see "The revision section" in TOPIC_STYLE.md)`);
  }

  return { problems, notes };
}

/* ---- everything at once, for the add page ----
   Reads the pasted file, then runs the same checks the build runs. The extra
   checks here are the ones the build gets for free by reading every file:
   an id that is already taken, an order another topic in the track uses, and
   a tag spelt differently somewhere else. */
export function checkPaste(raw, ctx) {
  const sectionKeys = ctx.track.sections.map(s => s[0]);
  const id = String(ctx.id || '').trim();
  const out = { problems: [], notes: [], topic: null, words: 0, minutes: 0, diagrams: 0 };

  if (!id) { out.problems.push('give the topic a file name, for example rate-limiting'); return out; }

  const read = parseTopic(id, raw, sectionKeys);
  out.problems.push(...read.problems.map(p => `${id}.html: ${p}`));
  if (!read.topic) return out;

  const t = read.topic;
  t.track = ctx.track;
  out.topic = t;

  const where = ctx.idTrack && ctx.idTrack[id];
  if (where) out.problems.push(`${id}.html already exists in ${where}/. A topic file name must be unique across all tracks`);

  const run = checkTopic(t, { file: `${ctx.track.id}/${id}.html`, knownIds: new Set(ctx.knownIds || []) });
  out.problems.push(...run.problems);
  out.notes.push(...run.notes);

  const clash = (ctx.orders || []).find(o => Number(o.order) === Number(t.order));
  if (clash) out.notes.push(`order ${t.order} is already used by ${clash.id} in this track; give each topic its own number`);

  for (const tag of t.tags) {
    const known = (ctx.tags || []).find(x => x.slug === tag.slug);
    if (!known) continue;
    if (known.label !== tag.label) out.notes.push(`tag "${tag.label}" is spelt "${known.label}" elsewhere on the site; use one spelling`);
    else if (known.group !== tag.group) out.notes.push(`tag "${tag.label}" is in group "${known.group || 'general'}" elsewhere; use one group`);
  }

  const all = Object.values(t.sections).join(' ');
  out.words = plain(oneLang(noSvg(all))).split(/\s+/).filter(Boolean).length;
  out.minutes = Math.max(1, Math.round(out.words / 200));
  out.diagrams = (all.match(/class="diagram"/g) || []).length;
  return out;
}

/* ---- attachments ----
   A topic can carry things that are not prose: a photo of the rough work you
   did while reading it, and a video worth watching alongside it. They live in
   content/attachments/<topic id>/, keyed by the id alone, because an id is
   unique across every track -- so moving a topic to another track never
   orphans them.

   Nothing here goes inside a section's HTML. That matters: TOPIC_STYLE.md
   part 9 still forbids an <img> or an <iframe> in a topic file, and checkTopic
   still flags one. The author writes a FILE NAME or a URL; the build is what
   emits the markup. So the rule about what you may write in a topic is
   unchanged, and a topic file still holds nothing but text you typed.

   An image's caption is its file name: dashes become spaces and the case is
   kept, so "Why-the-DP-table-fills-row-by-row.png" reads back as
   "Why the DP table fills row by row". One thing to keep in step instead of
   two, and renaming the file renames the caption. */

/* SVG is deliberately not here. It is a document, not a picture: it can carry
   <script>, and it would be served from this site's own origin. */
export const ATTACH_TYPES = [
  { ext: 'png',  mime: 'image/png',  magic: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { ext: 'jpg',  mime: 'image/jpeg', magic: [0xff, 0xd8, 0xff] },
  { ext: 'gif',  mime: 'image/gif',  magic: [0x47, 0x49, 0x46, 0x38] },
  { ext: 'webp', mime: 'image/webp', magic: [0x52, 0x49, 0x46, 0x46], also: { at: 8, bytes: [0x57, 0x45, 0x42, 0x50] } },
];
export const ATTACH_EXTS = ATTACH_TYPES.map(t => t.ext).concat('jpeg');
/* after the browser has shrunk it. A phone photo lands around 150-300 KB at
   1600px wide, so this is headroom, not a target. The repo is public and git
   keeps every version of a binary for ever, which is the real reason for a cap. */
export const MAX_ATTACH_BYTES = 700 * 1024;
export const MAX_CAPTION_CHARS = 90;
export const VIDEOS_FILE = 'videos.txt';

const isImageName = n => /\.([a-z0-9]+)$/i.test(n) && ATTACH_EXTS.includes(n.split('.').pop().toLowerCase());

/* What kind of picture these bytes really are, whatever the caller called the
   file. The name a browser sends is a claim; this is the evidence. Returns the
   extension to save it under, or null if it is not a picture we allow. */
export function sniffImage(bytes) {
  const b = bytes;
  if (!b || b.length < 12) return null;
  for (const t of ATTACH_TYPES) {
    if (!t.magic.every((x, i) => b[i] === x)) continue;
    if (t.also && !t.also.bytes.every((x, i) => b[t.also.at + i] === x)) continue;
    return t.ext;
  }
  return null;
}

export const captionFromFile = name =>
  String(name).replace(/\.[a-z0-9]+$/i, '').split('-').join(' ').trim();

/* A caption becomes a file name, and that file name is built HERE and on the
   server, never taken from the browser: it is the only thing standing between
   a caption and a path like "../../api/publish.js". */
export function fileFromCaption(caption, ext) {
  const stem = String(caption || '')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    /* An apostrophe is dropped, not turned into a dash. The caption is read
       back out of the file name, so "Kadane's Explained" has to come back as
       "Kadanes Explained" and not as "Kadane s Explained". */
    .replace(/['‘’ʼ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_CAPTION_CHARS);
  return (stem || 'note') + '.' + String(ext).toLowerCase();
}

/* The id out of any shape of YouTube link, or null. An id is 11 characters of
   [A-Za-z0-9_-]; anything else is a typo worth stopping for. */
export function youtubeId(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  let u;
  try { u = new URL(s.includes('://') ? s : 'https://' + s); } catch (e) { return null; }
  const host = u.hostname.replace(/^www\./, '');
  let id = '';
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v') || '';
    else {
      const m = /^\/(?:embed|v|shorts|live)\/([^/?#]+)/.exec(u.pathname);
      id = m ? m[1] : '';
    }
  } else return null;
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

/* Where a video starts, as whole seconds: "90", "1m30s", "2:15". */
export function youtubeStart(raw) {
  const s = String(raw || '').trim();
  if (!s) return 0;
  let m = /^(\d+)$/.exec(s);
  if (m) return Number(m[1]);
  m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(s);
  if (m && (m[1] || m[2] || m[3])) return (+(m[1] || 0)) * 3600 + (+(m[2] || 0)) * 60 + (+(m[3] || 0));
  m = /^(?:(\d+):)?(\d+):(\d+)$/.exec(s);
  if (m) return (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]);
  return -1;
}

/* One video per line:
     <url or id> | <caption> | <section key> | <start>
   Everything after the url is optional. A "#" line is a comment. The section
   key, when given, also drops a player at the end of that section; without one
   the video only shows in the panel. */
export function parseVideos(text, ctx) {
  const c = ctx || {};
  const where = c.file || VIDEOS_FILE;
  const keys = c.sectionKeys ? new Set(c.sectionKeys) : null;
  const videos = [], problems = [];
  const seen = new Set();
  String(text).split(/\r?\n/).forEach((raw, n) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const at = `${where}, line ${n + 1}`;
    const bits = line.split('|').map(x => x.trim());
    const vid = youtubeId(bits[0]);
    if (!vid) {
      problems.push(`${at}: "${bits[0]}" is not a YouTube link. Use the address from the browser, or a bare 11-character video id`);
      return;
    }
    if (seen.has(vid)) { problems.push(`${at}: this video is already listed above`); return; }
    seen.add(vid);
    const caption = (bits[1] || '').slice(0, MAX_CAPTION_CHARS);
    const section = bits[2] || '';
    if (section && keys && !keys.has(section)) {
      problems.push(`${at}: there is no section "${section}" in this topic's track. Sections: ${[...keys].join(', ')}`);
      return;
    }
    const start = youtubeStart(bits[3] || '');
    if (start < 0) { problems.push(`${at}: "${bits[3]}" is not a time. Use seconds, 1m30s, or 2:15`); return; }
    videos.push({ id: vid, caption, section, start });
  });
  return { videos, problems };
}

/* Turn one topic's attachment folder into what the page needs. `entries` is
   the plain list of file names in it, and `videosText` the contents of
   videos.txt if it is there -- so this stays free of the file system and the
   add page can run it too. */
export function readAttachments(entries, videosText, ctx) {
  const c = ctx || {};
  const problems = [], notes = [];
  const names = (entries || []).filter(n => n !== VIDEOS_FILE && !n.startsWith('.'));
  const images = [];
  for (const name of names.slice().sort((a, b) => a.localeCompare(b))) {
    if (!isImageName(name)) {
      problems.push(`${c.file || 'attachments'}/${name}: only ${ATTACH_EXTS.join(', ')} and ${VIDEOS_FILE} belong in an attachments folder`);
      continue;
    }
    images.push({ file: name, caption: captionFromFile(name) });
  }
  const vids = videosText == null
    ? { videos: [], problems: [] }
    : parseVideos(videosText, { file: `${c.file || 'attachments'}/${VIDEOS_FILE}`, sectionKeys: c.sectionKeys });
  problems.push(...vids.problems);
  return { images, videos: vids.videos, problems, notes };
}

/* Take one video out of a videos.txt, found by its id. The rest of the file
   comes back untouched -- comments, blank lines and the order of what is left
   -- because this runs against a file a person wrote by hand, and rewriting
   their comments away would be a rude way to answer "unlink this one". */
export function removeVideoLine(text, videoId) {
  const want = String(videoId || '');
  if (!/^[A-Za-z0-9_-]{11}$/.test(want)) return { text: String(text), removed: false };
  let removed = false;
  const kept = String(text).split(/\r?\n/).filter(raw => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return true;
    if (youtubeId(line.split('|')[0]) !== want) return true;
    removed = true;
    return false;
  });
  /* a file that is now nothing but comments and blank lines has no videos
     left in it; say so, so the caller can delete it rather than leave a
     stub behind */
  const empty = !kept.some(l => l.trim() && !l.trim().startsWith('#'));
  return { text: kept.join('\n').replace(/\s*$/, '') + '\n', removed, empty };
}
