/* Edit the topic you are reading, from the page itself.

   The reading page is already the topic: every section on screen is one
   section of content/topics/<track>/<id>.html. So instead of a second place
   to go and a copy to keep in step, edit mode turns the page you are on into
   the editor. Add a note between two paragraphs, rewrite a section's HTML and
   watch the section below it change, fix the title or the tags -- then review
   and commit, through the same /api/publish the add page uses.

   Nothing here holds a GitHub token. The browser sends the publish key, the
   function holds the token, and the function re-runs the checks against its
   own content/ before it commits anything.

   Loaded on demand: app.js imports it only when someone asks to edit, so a
   reader never fetches a byte of it.

   ./edit-data.js is written by scripts/build.mjs, not kept in src/ -- it is
   the ids, tags and section lists of the site as it was built, which is the
   only way the same checks the build runs can run in here. */

import { checkPaste, splitTopic, joinTopic, headerLines, topBlocks, slugify } from './validate.js';
import DATA from './edit-data.js';

var LS_KEY = 'sd-hub-publish-key';
var DRAFT = 'sd-hub-edit-';

var S = null;                  /* the whole edit session, or null when closed */

/* ---------- small helpers ---------- */

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function el(tag, cls, html) {
  var n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
}
function all(sel, root) {
  return Array.prototype.slice.call((root || document).querySelectorAll(sel));
}
function store(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
function fetchStored(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function forget(k) { try { localStorage.removeItem(k); } catch (e) {} }

/* The build says which file it means because it is reading fifty of them.
   Here there is one topic on the screen, so that prefix is noise. */
function tidy(s) {
  return String(s).replace(/^(?:[a-z0-9-]+\/)?[a-z0-9-]+\.html(?:,\s*|:\s*)/i, '');
}

/* ---------- the working copy ---------- */

/* A header line keeps the text it arrived as until somebody changes it, so a
   header nobody touched is written back character for character. */
function headText() {
  return '<!--' + S.lines.map(function (l) {
    if (!l.changed) return l.raw;
    return l.key + ':' + (l.value ? ' ' + l.value : '');
  }).join('\n') + '-->';
}

function fileText() {
  S.cut.head = headText();
  return joinTopic(S.cut);
}

function partOf(key) {
  for (var i = 0; i < S.cut.parts.length; i++) if (S.cut.parts[i].key === key) return S.cut.parts[i];
  return null;
}

function metaLine(key) {
  for (var i = 0; i < S.lines.length; i++) if (S.lines[i].key === key) return S.lines[i];
  return null;
}
function metaValue(key) {
  var l = metaLine(key);
  return l ? l.value : '';
}
function setMeta(key, value) {
  var l = metaLine(key);
  if (!l) {
    /* a header that never had this line: add it after the last one that has
       a key, so it does not land outside the comment */
    l = { key: key, value: '', raw: key + ':' };
    var at = 0;
    for (var i = 0; i < S.lines.length; i++) if (S.lines[i].key) at = i + 1;
    S.lines.splice(at, 0, l);
  }
  if (l.value === value) return false;
  l.value = value;
  l.changed = true;
  return true;
}

function changedSections() {
  var was = {};
  S.baseCut.parts.forEach(function (p) { was[p.key] = p.html; });
  return S.cut.parts.filter(function (p) { return was[p.key] !== p.html; }).map(function (p) { return p.key; });
}
/* Which header fields differ from what is published. Worked out by comparing
   the values, not by trusting the "somebody typed here" flag: a draft picked
   up after a reload has no flags, and that is exactly when the bar has to say
   the title changed. */
function headerFields() {
  var was = {}, now = {}, keys = {};
  S.baseLines.forEach(function (l) { if (l.key) { was[l.key] = l.value; keys[l.key] = 1; } });
  S.lines.forEach(function (l) { if (l.key) { now[l.key] = l.value; keys[l.key] = 1; } });
  return Object.keys(keys).filter(function (k) { return (was[k] || '') !== (now[k] || ''); });
}
function dirty() { return fileText() !== S.base; }

function noteHtml(text) {
  return String(text).trim().split(/\n{2,}/).map(function (para) {
    return '<p class="note">' + esc(para.trim()).replace(/\n/g, '<br>') + '</p>';
  }).join('\n');
}

/* ---------- drafts ----------
   A tab that is closed mid-sentence should not lose the sentence. The working
   copy is kept in this browser under the topic's own name and picked up next
   time edit mode opens. */
var saveTimer = null;
function saveDraft() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(function () {
    var text = fileText();
    if (text === S.base) forget(DRAFT + S.o.id);
    else store(DRAFT + S.o.id, JSON.stringify({ at: Date.now(), text: text }));
    paintBar();
  }, 400);
}

function readDraft(id, base) {
  var raw = fetchStored(DRAFT + id);
  if (!raw) return null;
  try {
    var d = JSON.parse(raw);
    if (!d || typeof d.text !== 'string' || d.text === base) return null;
    return d;
  } catch (e) { return null; }
}

function ago(ms) {
  var s = Math.round((Date.now() - ms) / 1000);
  if (s < 90) return 'a moment ago';
  if (s < 5400) return Math.round(s / 60) + ' minutes ago';
  if (s < 86400) return Math.round(s / 3600) + ' hours ago';
  return Math.round(s / 86400) + ' days ago';
}

/* ---------- rendering one section ---------- */

function secEl(key) { return document.getElementById('s-' + key); }

function renderSection(key) {
  var d = secEl(key);
  if (!d) return;
  var body = d.querySelector('.sec-body');
  if (!body) return;
  body.innerHTML = partOf(key).html;
  S.o.render(body);
  decorate(key, body);
  markChanged(key);
}

function markChanged(key) {
  var d = secEl(key);
  if (!d) return;
  var was = null;
  S.baseCut.parts.forEach(function (p) { if (p.key === key) was = p.html; });
  if (was !== partOf(key).html) d.setAttribute('data-ed-changed', '');
  else d.removeAttribute('data-ed-changed');
}

/* The "+ note here" strips, one between every pair of blocks, and the row of
   buttons under the section. The Nth strip matches the Nth block of the
   section's source, which is what makes a note land where it looks like it
   will. */
function decorate(key, body) {
  var kids = Array.prototype.slice.call(body.children);

  function strip(at) {
    var row = el('div', 'ed-ins');
    var b = el('button', 'ed-ins-btn', '+ note here');
    b.type = 'button';
    b.addEventListener('click', function () { noteForm(key, at, row); });
    row.appendChild(b);
    return row;
  }

  body.insertBefore(strip(-1), kids[0] || null);
  kids.forEach(function (child, i) {
    body.insertBefore(strip(i), child.nextSibling);
  });

  var acts = el('div', 'ed-acts');
  var src = el('button', 'ed-btn', 'Edit the HTML');
  src.type = 'button';
  src.addEventListener('click', function () { srcForm(key); });
  var note = el('button', 'ed-btn', 'Add a note at the end');
  note.type = 'button';
  note.addEventListener('click', function () {
    var strips = all('.ed-ins', body);
    var last = strips[strips.length - 1];
    if (last) { last.scrollIntoView({ block: 'center', behavior: 'smooth' }); last.querySelector('button').click(); }
  });
  var undo = el('button', 'ed-btn ed-undo', 'Undo my changes here');
  undo.type = 'button';
  undo.addEventListener('click', function () {
    S.baseCut.parts.forEach(function (p) { if (p.key === key) partOf(key).html = p.html; });
    var box = secEl(key).querySelector('.ed-src');
    if (box) box.remove();
    renderSection(key);
    saveDraft();
  });
  acts.appendChild(src);
  acts.appendChild(note);
  acts.appendChild(undo);
  body.appendChild(acts);
}

/* ---------- adding a note ---------- */

function closeForms() {
  all('.ed-ins.open').forEach(function (row) {
    var key = row.getAttribute('data-key'), at = row.getAttribute('data-at');
    row.classList.remove('open');
    row.innerHTML = '';
    var b = el('button', 'ed-ins-btn', '+ note here');
    b.type = 'button';
    b.addEventListener('click', function () { noteForm(key, Number(at), row); });
    row.appendChild(b);
  });
}

function noteForm(key, at, row) {
  closeForms();
  row.classList.add('open');
  row.setAttribute('data-key', key);
  row.setAttribute('data-at', String(at));
  row.innerHTML = '';

  var f = el('form', 'ed-note');
  f.innerHTML =
    '<textarea rows="3" spellcheck="true" placeholder="What is missing here?"></textarea>' +
    '<div class="ed-note-row">' +
      '<button type="submit" class="ed-btn ed-go">Add the note</button>' +
      '<button type="button" class="ed-btn ed-cancel">Cancel</button>' +
      '<span class="ed-dim">Plain text. A blank line starts a second note box.</span>' +
    '</div>';
  row.appendChild(f);

  var ta = f.querySelector('textarea');
  ta.focus();
  f.querySelector('.ed-cancel').addEventListener('click', closeForms);
  ta.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { e.stopPropagation(); closeForms(); }
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event('submit', { cancelable: true })); }
  });

  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var text = ta.value.trim();
    if (!text) { ta.focus(); return; }
    var part = partOf(key);
    var blocks = topBlocks(part.html);
    var note = noteHtml(text);
    if (at < 0 || !blocks.length) {
      var top = blocks.length ? blocks[0].start : part.html.length;
      part.html = part.html.slice(0, top) + note + '\n\n' + part.html.slice(top);
    } else {
      var end = blocks[Math.min(at, blocks.length - 1)].end;
      part.html = part.html.slice(0, end) + '\n' + note + part.html.slice(end);
    }
    renderSection(key);
    saveDraft();
  });
}

/* ---------- editing a section's HTML ---------- */

function srcForm(key) {
  var d = secEl(key);
  if (!d) return;
  var open = d.querySelector('.ed-src');
  if (open) { open.remove(); return; }
  d.open = true;

  var part = partOf(key);
  var orig = part.html;
  var lead = /^[ \t]*\n/.exec(orig);
  var tail = /\n[ \t\n]*$/.exec(orig);

  var box = el('div', 'ed-src');
  box.innerHTML =
    '<div class="ed-src-head">' +
      '<strong>The HTML of this section</strong>' +
      '<span class="ed-dim ed-src-msg"></span>' +
      '<button type="button" class="ed-btn ed-src-revert">Back to published</button>' +
      '<button type="button" class="ed-btn ed-src-close">Close</button>' +
    '</div>' +
    '<textarea spellcheck="false"></textarea>' +
    '<p class="ed-dim ed-src-foot">The section below changes as you type. Nothing is committed until you review it.</p>';

  var ta = box.querySelector('textarea');
  ta.value = orig.replace(/^\s*\n/, '').replace(/\s+$/, '');
  var started = ta.value;

  function grow() {
    ta.style.height = 'auto';
    /* never past 45% of the screen: the section it is drawing sits right
       below, and watching that change as you type is the whole point */
    ta.style.height = Math.min(Math.max(ta.scrollHeight + 2, 160), Math.round(window.innerHeight * 0.45)) + 'px';
  }

  var t = null;
  ta.addEventListener('input', function () {
    clearTimeout(t);
    grow();
    t = setTimeout(function () {
      /* untouched means untouched: put the original text back rather than a
         re-spaced copy of it, so the commit shows only what really moved */
      part.html = ta.value === started ? orig
        : (lead ? lead[0] : '\n') + ta.value.replace(/\s+$/, '') + (tail ? tail[0] : '\n');
      box.querySelector('.ed-src-msg').textContent = ta.value === started ? '' : 'changed';
      var keep = box.parentNode;
      renderSection(key);
      /* renderSection rebuilds the section body; the editor box sits above it
         and is untouched, so the caret stays where it was */
      if (!keep.contains(box)) keep.insertBefore(box, keep.querySelector('.sec-body'));
      saveDraft();
    }, 260);
  });

  box.querySelector('.ed-src-close').addEventListener('click', function () { box.remove(); });
  box.querySelector('.ed-src-revert').addEventListener('click', function () {
    ta.value = orig.replace(/^\s*\n/, '').replace(/\s+$/, '');
    part.html = orig;
    box.querySelector('.ed-src-msg').textContent = '';
    grow();
    var keep = box.parentNode;
    renderSection(key);
    if (!keep.contains(box)) keep.insertBefore(box, keep.querySelector('.sec-body'));
    saveDraft();
  });

  d.insertBefore(box, d.querySelector('.sec-body'));
  grow();
  ta.focus();
}

/* ---------- the title, summary, tags and the rest ---------- */

/* The page is the preview, so the heading, the line under it, the eyebrow and
   the tag chips are drawn from the header rather than left as the build wrote
   them. Called when a field is typed into, and again when the working copy is
   thrown away -- which is where leaving it out showed, as the old title sat
   there after everything else had gone back. */
function paintHeader() {
  var art = S.o.article;
  var h1 = art.querySelector('h1');
  if (h1) h1.textContent = metaValue('title');
  var intro = art.querySelector('.topic-intro');
  if (intro) intro.textContent = metaValue('summary');
  var eyebrow = art.querySelector('.eyebrow');
  if (eyebrow) {
    var cat = metaValue('category');
    eyebrow.textContent = S.o.trackTitle + (cat ? ' · ' + cat : '') + ' · ' + S.o.minutes + ' min read';
  }
  var tagBox = art.querySelector('.topic-tags');
  if (tagBox) {
    tagBox.innerHTML = metaValue('tags').split(',').map(function (one) {
      var label = one.indexOf('/') >= 0 ? one.slice(one.indexOf('/') + 1) : one;
      label = label.trim();
      return label
        ? '<a class="tag" href="' + esc(S.o.root) + 'tags.html#t-' + esc(slugify(label)) + '">' + esc(label) + '</a>'
        : '';
    }).join('');
  }
}

function detailsForm() {
  var art = S.o.article;
  var open = art.querySelector('.ed-head');
  if (open) { open.remove(); return; }

  var box = el('div', 'ed-head');
  var known = (DATA.tags || []).map(function (t) {
    return '<option value="' + esc(t.group ? t.group + '/' + t.label : t.label) + '">';
  }).join('');
  var ids = (DATA.ids || []).map(function (i) { return '<option value="' + esc(i) + '">'; }).join('');

  box.innerHTML =
    '<div class="ed-src-head"><strong>Title, summary and tags</strong>' +
      '<span class="ed-dim">The header of the file. It feeds the card, the search index and this page.</span>' +
      '<button type="button" class="ed-btn ed-head-close">Close</button></div>' +
    '<div class="ed-grid">' +
      '<label class="ed-f"><span>Title</span><input id="edTitle" type="text" maxlength="90"></label>' +
      '<label class="ed-f"><span>Category</span><input id="edCat" type="text"></label>' +
      '<label class="ed-f"><span>Order in the track</span><input id="edOrder" type="number" min="1" step="1"></label>' +
      '<label class="ed-f ed-wide"><span>Summary <small class="ed-dim" id="edSumN"></small></span><textarea id="edSum" rows="3"></textarea></label>' +
      '<label class="ed-f ed-wide"><span>Tags <small class="ed-dim">three to seven, comma separated, written group/Label</small></span>' +
        '<input id="edTags" type="text" list="edTagList"><datalist id="edTagList">' + known + '</datalist></label>' +
      '<label class="ed-f ed-wide"><span>Related topics <small class="ed-dim">file names, comma separated</small></span>' +
        '<input id="edRel" type="text" list="edIdList"><datalist id="edIdList">' + ids + '</datalist></label>' +
    '</div>';

  var intro = art.querySelector('.topic-intro');
  art.insertBefore(box, intro ? intro.nextSibling : art.firstChild);

  var f = {
    title: box.querySelector('#edTitle'), cat: box.querySelector('#edCat'),
    order: box.querySelector('#edOrder'), sum: box.querySelector('#edSum'),
    tags: box.querySelector('#edTags'), rel: box.querySelector('#edRel'),
  };
  f.title.value = metaValue('title');
  f.cat.value = metaValue('category');
  f.order.value = metaValue('order');
  f.sum.value = metaValue('summary');
  f.tags.value = metaValue('tags');
  f.rel.value = metaValue('related');

  function countSummary() {
    var n = f.sum.value.trim().length;
    box.querySelector('#edSumN').textContent = n + ' characters' + (n && (n < 60 || n > 350) ? ' — aim for 60 to 350' : '');
  }
  countSummary();

  function apply() {
    setMeta('title', f.title.value.trim());
    setMeta('category', f.cat.value.trim());
    setMeta('order', f.order.value.trim());
    setMeta('summary', f.sum.value.trim().replace(/\s*\n\s*/g, ' '));
    setMeta('tags', f.tags.value.trim());
    setMeta('related', f.rel.value.trim());
    paintHeader();
    countSummary();
    saveDraft();
  }

  Object.keys(f).forEach(function (k) {
    var t = null;
    f[k].addEventListener('input', function () { clearTimeout(t); t = setTimeout(apply, 220); });
  });
  box.querySelector('.ed-head-close').addEventListener('click', function () { box.remove(); });
  f.title.focus();
}

/* ---------- the bar along the bottom ---------- */

function paintBar() {
  if (!S || !S.bar) return;
  var secs = changedSections(), head = headerFields();
  var bits = [];
  if (head.length) bits.push(head.length === 1 ? 'the ' + head[0] : head.length + ' header fields');
  if (secs.length) bits.push(secs.length === 1 ? '1 section' : secs.length + ' sections');
  S.bar.querySelector('.ed-what').textContent = bits.length ? 'changed: ' + bits.join(' and ') : 'nothing changed yet';
  S.bar.setAttribute('data-dirty', dirty() ? 'yes' : 'no');
  paintDraftNote();
}

function makeBar() {
  var bar = el('div', 'editbar');
  bar.id = 'editBar';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Editing this topic');
  bar.innerHTML =
    '<span class="ed-mark" aria-hidden="true"></span>' +
    '<strong class="ed-title">Editing</strong>' +
    '<span class="ed-what ed-dim"></span>' +
    '<span class="ed-restored" hidden></span>' +
    '<span class="ed-draftnote" hidden></span>' +
    '<button type="button" class="ed-btn ed-details">Title &amp; tags</button>' +
    '<button type="button" class="ed-btn ed-go ed-review">Review &amp; publish</button>' +
    '<button type="button" class="ed-btn ed-leave">Done</button>';
  document.body.appendChild(bar);

  bar.querySelector('.ed-details').addEventListener('click', detailsForm);
  bar.querySelector('.ed-review').addEventListener('click', review);
  bar.querySelector('.ed-leave').addEventListener('click', function () { close(); });
  return bar;
}

/* ---------- review and publish ---------- */

function sheet(title) {
  var back = el('div', 'ed-sheet');
  back.innerHTML =
    '<div class="ed-sheet-in" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<div class="ed-sheet-head"><h2>' + esc(title) + '</h2>' +
      '<button type="button" class="ed-btn ed-sheet-x" aria-label="Close">Close</button></div>' +
      '<div class="ed-sheet-body"></div>' +
    '</div>';
  function shut() {
    back.remove();
    document.removeEventListener('keydown', onKey, true);
    S.sheet = null;
  }
  function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); shut(); } }
  back.querySelector('.ed-sheet-x').addEventListener('click', shut);
  back.addEventListener('click', function (e) { if (e.target === back) shut(); });
  document.addEventListener('keydown', onKey, true);
  document.body.appendChild(back);
  S.sheet = back;
  return back.querySelector('.ed-sheet-body');
}

function pill(s, cls) { return '<span class="add-pill ' + (cls || '') + '">' + esc(s) + '</span>'; }
function li(s) { return '<li>' + esc(tidy(s)) + '</li>'; }

function review() {
  if (S.sheet) S.sheet.remove();
  closeForms();
  var body = sheet('Review and publish');

  var text = fileText();
  var tr = DATA.trackById[S.o.trackId];
  if (!tr) {
    body.innerHTML = '<p class="ed-bad">This page says it is in the "' + esc(S.o.trackId) +
      '" track, and this build has no such track. Rebuild the site and try again.</p>';
    return;
  }

  /* the same checks the build runs, from the same module, minus this topic's
     own name and order -- rewriting a topic is not a clash with itself */
  var idTrack = {};
  Object.keys(DATA.idTrack || {}).forEach(function (k) { if (k !== S.o.id) idTrack[k] = DATA.idTrack[k]; });
  var r = checkPaste(text, {
    id: S.o.id,
    track: tr,
    knownIds: DATA.ids,
    idTrack: idTrack,
    tags: DATA.tags,
    orders: (tr.orders || []).filter(function (o) { return o.id !== S.o.id; }),
  });

  var secs = changedSections(), head = headerFields();
  var what = '';
  if (!dirty()) {
    what = '<p class="ed-idle">Nothing has changed. Close this, make an edit, and come back.</p>';
  } else {
    what = '<ul class="ed-what-list">' +
      (head.length ? '<li><strong>Header</strong> — ' + esc(head.join(', ')) + '</li>' : '') +
      secs.map(function (k) {
        var d = secEl(k);
        var label = d ? d.querySelector('.sec-title').textContent : k;
        return '<li><strong>' + esc(label) + '</strong> <span class="ed-dim">' + esc(k) + '</span></li>';
      }).join('') + '</ul>';
  }

  var checks = '<div class="add-stats">' +
    pill(r.words + ' words') + pill('about ' + r.minutes + ' min') +
    pill(r.diagrams + (r.diagrams === 1 ? ' diagram' : ' diagrams'), r.diagrams < 2 ? 'warn' : '') +
    pill(Object.keys(r.topic ? r.topic.sections : {}).length + ' of ' + tr.sections.length + ' sections',
      r.topic && Object.keys(r.topic.sections).length < tr.sections.length ? 'warn' : '') +
    '</div>';
  if (r.problems.length) {
    checks += '<h3 class="add-bad">' + r.problems.length + (r.problems.length === 1 ? ' problem' : ' problems') +
      ' — the build would stop on these</h3><ul class="add-list bad">' + r.problems.map(li).join('') + '</ul>';
  } else {
    checks += '<h3 class="add-good">No problems. This file would build.</h3>';
  }
  if (r.notes.length) {
    checks += '<h3 class="add-warn">' + r.notes.length + (r.notes.length === 1 ? ' note' : ' notes') +
      ' — style only, these do not block</h3><ul class="add-list warn">' + r.notes.map(li).join('') + '</ul>';
  }

  body.innerHTML =
    '<h3 class="ed-h">What you changed</h3>' + what +
    '<h3 class="ed-h">The checks</h3>' + checks +
    '<details class="ed-file"><summary>See the whole file as it would be committed</summary><pre></pre></details>' +
    '<h3 class="ed-h">Commit it</h3>' +
    '<p class="ed-dim">Either way this commits <code>content/topics/' + esc(S.o.trackId) + '/' + esc(S.o.id) +
      '.html</code>. <strong>Save as draft</strong> puts it on <code>' + esc(draftBranchName()) +
      '</code>, where Vercel builds a preview and the live site does not move. ' +
      '<strong>Publish to main</strong> changes the live site.</p>' +
    '<div class="ed-key">' +
      '<label class="ed-f"><span>Publish key</span><input id="edKey" type="password" autocomplete="off" spellcheck="false"></label>' +
      '<label class="ed-check"><input type="checkbox" id="edRemember"> Remember it in this browser</label>' +
    '</div>' +
    '<div class="ed-pub-row">' +
      '<button type="button" class="ed-btn ed-save-draft">Save as draft</button>' +
      '<button type="button" class="ed-btn ed-go ed-publish">Publish to main</button>' +
      '<span class="ed-dim ed-whynot"></span></div>' +
    '<div class="ed-draftbox" hidden></div>' +
    '<div class="ed-result" id="edResult"></div>';

  body.querySelector('.ed-file pre').textContent = text;

  var keyIn = body.querySelector('#edKey');
  var remember = body.querySelector('#edRemember');
  var saved = fetchStored(LS_KEY);
  if (saved) { keyIn.value = saved; remember.checked = true; }
  remember.addEventListener('change', function () {
    if (remember.checked && keyIn.value.trim()) store(LS_KEY, keyIn.value.trim());
    else forget(LS_KEY);
  });
  keyIn.addEventListener('change', function () {
    if (remember.checked && keyIn.value.trim()) store(LS_KEY, keyIn.value.trim());
  });

  var btn = body.querySelector('.ed-publish');
  var save = body.querySelector('.ed-save-draft');
  var why = body.querySelector('.ed-whynot');
  var out = body.querySelector('#edResult');

  /* Each button is measured against the thing it would write over, and those
     are two different files: the live one, and the draft branch's -- which is
     a copy of the live one until the first draft is saved. Measuring the
     draft button against the live file would leave it lit with nothing new
     to put on the branch. */
  var draftTarget = S.draftBase !== null ? S.draftBase : S.base;
  var newForLive = dirty();
  var newForDraft = text !== draftTarget;
  btn.disabled = !(newForLive && !r.problems.length);
  save.disabled = !(newForDraft && !r.problems.length);
  if (save.disabled && !r.problems.length && S.draftBase !== null) {
    save.title = 'The draft branch already has exactly this.';
  }
  why.textContent = r.problems.length
    ? 'Fix the problems above first.'
    : (!newForLive && !newForDraft ? 'Nothing to commit.' : '');

  btn.addEventListener('click', function () { publish(text, btn, out, keyIn, 'main'); });
  save.addEventListener('click', function () { publish(text, save, out, keyIn, 'draft'); });
  paintDraftBox(body, text, keyIn, out);
}

function draftBranchName() { return S.draftBranch || ('draft/' + S.o.id); }

/* Rebuild the review sheet and hand back its new result box. */
function redrawSheet() {
  review();
  return document.getElementById('edResult');
}

/* The panel in the review sheet for a draft that is already on its branch:
   what is there, where to read it, and the two things you can do with it. */
function paintDraftBox(body, text, keyIn, out) {
  var box = body.querySelector('.ed-draftbox');
  if (!box) return;
  if (S.draftBase === null) { box.hidden = true; box.innerHTML = ''; return; }

  var behind = text !== S.draftBase;
  box.hidden = false;
  box.innerHTML =
    '<h4 class="ed-h">There is a draft on <code>' + esc(draftBranchName()) + '</code></h4>' +
    (draftLinks() ? '<p class="ed-dim">' + draftLinks() + '</p>' : '') +
    (behind
      ? '<p class="ed-warn-line">This page is not the same as that draft. ' +
        '<strong>Publishing the draft commits what is on the branch</strong>, not what you are looking at. ' +
        '<button type="button" class="ed-link ed-loaddraft2">Load the draft into this page</button> first if you want them to match.</p>'
      : '<p class="ed-dim">This page and that draft are the same.</p>') +
    '<div class="ed-pub-row">' +
      '<button type="button" class="ed-btn ed-go ed-promote">Publish the draft to main</button>' +
      '<button type="button" class="ed-btn ed-discard">Throw the draft away</button>' +
    '</div>';

  var load = box.querySelector('.ed-loaddraft2');
  if (load) load.addEventListener('click', loadDraftBranch);
  var pro = box.querySelector('.ed-promote');
  pro.addEventListener('click', function () { publish(text, pro, out, keyIn, 'promote'); });
  var del = box.querySelector('.ed-discard');
  del.addEventListener('click', function () {
    if (del.dataset.sure !== 'yes') {
      del.dataset.sure = 'yes';
      del.textContent = 'Really throw it away?';
      del.classList.add('ed-danger');
      return;
    }
    publish(text, del, out, keyIn, 'discard');
  });
}

function say(box, html, cls) {
  box.className = 'ed-result ' + (cls || '');
  box.innerHTML = html;
}

/* Everything the working copy needs to forget once `next` is what the live
   file holds. */
function rebaseline(next) {
  S.base = next;
  S.baseCut = splitTopic(S.base);
  S.baseLines = headerLines(S.baseCut.headInner);
  S.lines.forEach(function (l) { l.changed = false; l.raw = l.key ? l.key + ':' + (l.value ? ' ' + l.value : '') : l.raw; });
  S.cut.parts.forEach(function (p) { markChanged(p.key); });
}

/* One door for all four things you can do from the review sheet: commit to
   the live branch, commit to the draft branch, put the draft on the live
   branch, throw the draft away. The endpoint decides what each one means --
   in particular a promote reads its own bytes off the branch, so `text` here
   is only ever used for a commit this page is actually making. */
async function publish(text, btn, box, keyIn, how) {
  var key = keyIn.value.trim();
  if (!key) { say(box, 'Enter the publish key first.', 'bad'); keyIn.focus(); return; }
  var isDraft = how === 'draft', isPromote = how === 'promote', isDiscard = how === 'discard';
  var was = btn.textContent;
  btn.disabled = true;
  say(box,
    isDiscard ? 'Throwing the draft away…'
      : isPromote ? 'Putting the draft on main…'
        : isDraft ? 'Saving it to the draft branch…'
          : 'Sending it to the site’s own publisher…', '');

  var payload = { track: S.o.trackId, id: S.o.id };
  if (isDiscard) { payload.draft = true; payload.discard = true; }
  else if (isPromote) { payload.promote = true; }
  else if (isDraft) {
    payload.draft = true;
    payload.content = text;
    /* measured against the branch, not the live file */
    payload.base = S.draftBase !== null ? S.draftBase : S.base;
  } else {
    payload.content = text;
    payload.base = S.base;
  }

  try {
    var r = await fetch(S.o.root + 'api/publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Publish-Key': key },
      body: JSON.stringify(payload),
    });
    var b = await r.json().catch(function () { return {}; });

    if (r.status === 401) { say(box, 'That publish key is wrong.', 'bad'); btn.disabled = false; btn.textContent = was; return; }
    if (r.status === 409) {
      say(box, esc(b.error || 'This topic has changed since the page loaded.') +
        (b.draft
          ? '<p>Close this and use <em>load it here</em> on the editing bar to carry on from that draft, ' +
            'or throw it away below. Nothing has been committed.</p>'
          : '<p>Reload the page to start from what is in the repository now. ' +
            'Your draft is kept in this browser, so copy anything you want to keep out of ' +
            '<em>See the whole file</em> above first.</p>'), 'bad');
      btn.disabled = false;
      btn.textContent = was;
      /* the 409 just told us a draft is there; let the bar say so */
      if (b.draft && S.draftBase === null) {
        S.draftBranch = b.branch || '';
        S.draftUrl = b.branchUrl || '';
        S.draftPreview = b.preview || '';
        findDraft().then(function (d) {
          if (!S || !d) return;
          S.draftBase = d.content.replace(/\r\n/g, '\n');
          paintBar();
        });
      }
      return;
    }
    if (!r.ok) {
      var extra = (b.problems && b.problems.length)
        ? '<ul class="add-list bad">' + b.problems.map(li).join('') + '</ul>' : '';
      say(box, esc(b.error || ('The publisher said ' + r.status + '.')) + extra, 'bad');
      btn.disabled = false;
      btn.textContent = was;
      return;
    }

    var notes = (b.notes && b.notes.length) ? '<ul class="add-list warn">' + b.notes.map(li).join('') + '</ul>' : '';
    var commitLink = b.commit ? ' <a href="' + esc(b.commit) + '" rel="noopener" target="_blank">See the commit</a>' : '';

    if (isDiscard) {
      S.draftBase = null;
      paintBar();
      /* the panel this button sat in no longer applies, so redraw the sheet
         first -- review() throws the old result box away with it */
      say(redrawSheet(), 'The draft branch is gone. Nothing live changed.', 'good');
      return;
    }

    if (isDraft) {
      /* The live file has not moved, so the working copy is still unsaved
         against it -- that is the point of a draft. Only the branch baseline
         moves. The local copy stays too: it is still the only place this work
         exists for THIS browser if the branch is later thrown away. */
      S.draftBase = text;
      S.draftBranch = b.branch || S.draftBranch;
      S.draftUrl = b.branchUrl || S.draftUrl;
      S.draftPreview = b.preview || '';
      paintBar();
      box = redrawSheet();
      say(box, 'Saved to <code>' + esc(b.branch) + '</code>' +
        (b.madeBranch ? ' (new branch)' : '') + '. The live site has not changed.' +
        '<p>Vercel builds a preview from that branch; it usually takes a minute. ' +
        (draftLinks() || 'The preview link is in your Vercel dashboard — see <code>preview</code> in <code>content/hub.json</code> to have it shown here.') +
        '</p>' + commitLink + notes, 'good');
      return;
    }

    if (isPromote) {
      /* what went live is what was on the branch */
      var went = S.draftBase;
      S.draftBase = null;
      rebaseline(went);
      if (fileText() === S.base) forget(DRAFT + S.o.id);
      paintBar();
      say(box, 'The draft is on main. Vercel is building — this usually takes a minute.' +
        commitLink + (b.leftover ? '<p>' + esc(b.leftover) + '</p>' : '') + notes, 'good');
      watch(box, btn);
      return;
    }

    /* committed straight to the live branch: the local copy has served its purpose */
    forget(DRAFT + S.o.id);
    rebaseline(text);
    paintBar();

    say(box, 'Committed ' + esc(b.path) + ' on ' + esc(b.branch) +
      '. Vercel is building — this usually takes a minute.' + commitLink + notes, 'good');
    watch(box, btn);
  } catch (err) {
    say(box, 'Could not reach the publisher: ' + esc(err && err.message ? err.message : err), 'bad');
    btn.disabled = false;
    btn.textContent = was;
  }
}

/* The page is on the site it just published to, so it can simply ask for
   itself until the new deploy answers. */
function watch(box, btn) {
  var want = S.base;
  var tries = 0;
  var tick = function () {
    tries++;
    fetch(S.o.root + 'source/' + S.o.id + '.txt', { cache: 'no-store' })
      .then(function (res) { return res.ok ? res.text() : null; })
      .then(function (live) {
        if (live !== null && live.replace(/\s+$/, '') === want.replace(/\s+$/, '')) {
          say(box, 'It is live. <button type="button" class="ed-btn ed-go" id="edReload">Reload the page</button> ' +
            'to read the new version.', 'good');
          var rl = document.getElementById('edReload');
          if (rl) rl.addEventListener('click', function () { S.leaving = true; location.reload(); });
          return;
        }
        if (tries < 30) setTimeout(tick, 6000);
        else say(box, 'Committed, but the new page is still not up after three minutes. ' +
          'Check the Vercel build — a file that breaks the format fails the build and the site that is up stays up.', 'warn');
      })
      .catch(function () { if (tries < 30) setTimeout(tick, 6000); });
  };
  setTimeout(tick, 8000);
}

/* ---------- the draft branch ---------- */

/* Is there a draft of this topic waiting on its branch? Asked on the way in,
   so the editor can offer to carry on from it instead of quietly committing
   over it. Needs the publish key, which the author's browser already has --
   the pencil does not even show without one. Any failure is silence: not
   knowing about a draft must never stop someone editing. */
async function findDraft() {
  var key = fetchStored(LS_KEY);
  if (!key) return null;
  try {
    var r = await fetch(S.o.root + 'api/publish?track=' + encodeURIComponent(S.o.trackId) +
      '&id=' + encodeURIComponent(S.o.id), {
      headers: { 'X-Publish-Key': key }, cache: 'no-store',
    });
    if (!r.ok) return null;
    var b = await r.json();
    return b && b.exists ? b : null;
  } catch (e) { return null; }
}

function draftLinks(sep) {
  var bits = [];
  if (S.draftPreview) bits.push('<a href="' + esc(S.draftPreview) + '" target="_blank" rel="noopener">read the preview</a>');
  if (S.draftUrl) bits.push('<a href="' + esc(S.draftUrl) + '" target="_blank" rel="noopener">see the branch</a>');
  return bits.join(sep || ' &middot; ');
}

function paintDraftNote() {
  if (!S || !S.bar) return;
  var note = S.bar.querySelector('.ed-draftnote');
  if (!note) return;
  if (S.draftBase === null) { note.hidden = true; note.innerHTML = ''; return; }
  var same = fileText() === S.draftBase;
  note.hidden = false;
  note.innerHTML = same
    ? 'saved as a draft &middot; ' + draftLinks()
    : 'a draft is waiting on ' + esc(S.draftBranch) +
      ' <button type="button" class="ed-link ed-loaddraft">load it here</button>';
  var load = note.querySelector('.ed-loaddraft');
  if (load) load.addEventListener('click', loadDraftBranch);
}

/* Replace the working copy with what is on the draft branch. */
function loadDraftBranch() {
  if (!S || S.draftBase === null) return;
  var cut = splitTopic(S.draftBase);
  if (!cut) return;
  closeForms();
  if (S.sheet) { S.sheet.remove(); S.sheet = null; }
  S.cut = cut;
  S.lines = headerLines(cut.headInner);
  var box = S.o.article.querySelector('.ed-head');
  if (box) box.remove();
  all('.ed-src', S.o.article).forEach(function (n) { n.remove(); });
  S.cut.parts.forEach(function (p) { renderSection(p.key); });
  paintHeader();
  saveDraft();
  paintBar();
}

/* ---------- opening and closing ---------- */

function beforeUnload(e) {
  if (!S || S.leaving || !dirty()) return;
  e.preventDefault();
  e.returnValue = '';
  return '';
}

export function isOpen() { return !!S; }

export function close() {
  if (!S) return;
  var keys = S.cut.parts.map(function (p) { return p.key; });
  var o = S.o;
  if (S.sheet) S.sheet.remove();
  all('.ed-head, .ed-src', o.article).forEach(function (n) { n.remove(); });
  if (S.bar) S.bar.remove();
  window.removeEventListener('beforeunload', beforeUnload);
  document.documentElement.removeAttribute('data-editing');

  /* leave the page showing the working copy, chrome gone */
  keys.forEach(function (key) {
    var d = secEl(key);
    if (!d) return;
    var body = d.querySelector('.sec-body');
    if (!body) return;
    body.innerHTML = partOf(key).html;
    o.render(body);
    d.removeAttribute('data-ed-changed');
  });
  S = null;
  if (o.onClose) o.onClose();
}

export async function open(opts) {
  if (S) { review(); return; }
  if (opts.quiet) opts.quiet();

  var res = await fetch(opts.root + 'source/' + opts.id + '.txt', { cache: 'no-store' });
  if (!res.ok) throw new Error('Could not read the source of this topic (' + res.status + ').');
  var base = (await res.text()).replace(/\r\n/g, '\n');
  if (!splitTopic(base)) throw new Error('The source of this topic has no header, so it cannot be edited here.');

  var draft = readDraft(opts.id, base);
  var text = draft ? draft.text : base;
  var cut = splitTopic(text);
  if (!cut) { draft = null; text = base; cut = splitTopic(base); }

  S = {
    o: opts,
    base: base,
    baseCut: splitTopic(base),
    cut: cut,
    lines: headerLines(cut.headInner),
    baseLines: headerLines(splitTopic(base).headInner),
    sheet: null,
    leaving: false,
    /* What this topic's draft branch holds, once we know. null means we have
       not looked or there is nothing there. It is a SECOND baseline: the
       draft branch and the live branch move apart, so a draft commit is
       measured against the branch and a live commit against the live file. */
    draftBase: null,
    draftBranch: '',
    draftUrl: '',
    draftPreview: '',
  };

  document.documentElement.setAttribute('data-editing', '');
  S.bar = makeBar();
  window.addEventListener('beforeunload', beforeUnload);

  S.cut.parts.forEach(function (p) { renderSection(p.key); });

  if (draft) {
    paintHeader();
    var note = S.bar.querySelector('.ed-restored');
    note.hidden = false;
    note.innerHTML = 'picked up where you left off (' + esc(ago(draft.at)) + ') ' +
      '<button type="button" class="ed-link">start again</button>';
    note.querySelector('button').addEventListener('click', function () {
      forget(DRAFT + S.o.id);
      S.cut = splitTopic(S.base);
      S.lines = headerLines(S.cut.headInner);
      S.baseLines = headerLines(S.cut.headInner);
      var box = S.o.article.querySelector('.ed-head');
      if (box) box.remove();
      all('.ed-src', S.o.article).forEach(function (n) { n.remove(); });
      S.cut.parts.forEach(function (p) { renderSection(p.key); });
      paintHeader();
      note.hidden = true;
      paintBar();
    });
  }
  paintBar();

  findDraft().then(function (d) {
    if (!S || !d) return;
    S.draftBase = d.content.replace(/\r\n/g, '\n');
    S.draftBranch = d.branch || '';
    S.draftUrl = d.branchUrl || '';
    S.draftPreview = d.preview || '';
    paintBar();
  });
}
