/* The "Add a topic" page.

   Three steps, no build tools and no server:
     1. pick a track, copy a prompt, paste it into ChatGPT with your subject
     2. paste what ChatGPT gives back; this page runs the same checks the
        build runs, so you see the problems before anything is committed
     3. publish, which commits the file to GitHub; Vercel deploys the push

   The data the page needs (tracks, the ids and tags already in use, the rule
   files) is baked into assets/add-data.js by scripts/build.mjs, so the prompt
   can never drift from the real rules. The checks come from the very module
   the build uses, assets/validate.mjs. */

/* Served as .js, not .mjs: some static servers send .mjs as a download and
   the browser then refuses to run it. The <script> tag's type="module" is
   what makes it a module, not the extension. */
import { checkPaste, slugify, TAG_GROUPS } from './validate.js';

var D = window.ADD_DATA || {};
var LS_TOKEN = 'sd-hub-gh-token';
var LS_TRACK = 'sd-hub-add-track';

var $ = function (id) { return document.getElementById(id); };
var save = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
var load = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
var drop = function (k) { try { localStorage.removeItem(k); } catch (e) {} };

var trackById = {};
(D.tracks || []).forEach(function (tr) { trackById[tr.id] = tr; });

/* ---------- step 1: the prompt ---------- */

/* Everything the model has to get right that a machine can check. These are
   the exact things validate.mjs looks for, said as instructions. */
var HARD_RULES = [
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

function promptFor() {
  var tr = trackById[$('track').value];
  var subject = $('subject').value.trim() || '(say what the topic is about here)';
  var withExample = $('withExample').checked;
  var out = [];

  out.push('You are writing ONE topic page for a static learning site called UnderTheHood.');
  out.push('');
  out.push('SUBJECT: ' + subject);
  out.push('TRACK: ' + tr.title + '  (the file goes in content/topics/' + tr.id + '/)');
  out.push('');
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
  tr.sections.forEach(function (s) {
    out.push('<!-- section: ' + s[0] + ' -->');
    out.push('');
  });
  out.push('All ' + tr.sections.length + ' sections must be there, in that order, each with real content under it.');
  out.push('');
  out.push('## Rules a machine checks, so get these exactly right');
  out.push('');
  HARD_RULES.forEach(function (r, i) { out.push((i + 1) + '. ' + r); });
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
  Object.keys(D.tagsByGroup).forEach(function (g) {
    out.push((g || 'general') + '/ — ' + D.tagsByGroup[g].join(', '));
  });
  out.push('');
  out.push('===================================================================');
  out.push('FILE NAMES ALREADY TAKEN — pick a different one');
  out.push('===================================================================');
  out.push('');
  out.push(D.ids.join(', '));
  out.push('');
  if (withExample && tr.example) {
    out.push('===================================================================');
    out.push('A REAL TOPIC FROM THIS TRACK (' + tr.example.id + ') — copy its shape, not its subject');
    out.push('===================================================================');
    out.push('');
    out.push(tr.example.text);
    out.push('');
  }
  out.push('===================================================================');
  out.push('');
  out.push('Now write the file for: ' + subject);
  return out.join('\n');
}

/* order numbers this track has not used yet, as a short hint */
function freeOrders(tr) {
  var used = {};
  (tr.orders || []).forEach(function (o) { used[o.order] = 1; });
  var free = [];
  for (var n = 10; n <= 400 && free.length < 6; n += 10) if (!used[n]) free.push(n);
  return free.length ? free : ['any number not in use'];
}

/* ---------- step 2: the checks ---------- */

var lastCheck = null;

function check() {
  var tr = trackById[$('track').value];
  var raw = $('paste').value;
  var box = $('results');

  if (!raw.trim()) {
    lastCheck = null;
    box.innerHTML = '<p class="add-idle">Paste the file above and the checks run here, the same ones the build runs.</p>';
    setReady(false);
    return;
  }

  /* if the file name box is empty, suggest one from the title line */
  if (!$('fileName').value.trim()) {
    var m = raw.match(/^\s*<!--[\s\S]*?\btitle:\s*(.+)$/m);
    if (m) $('fileName').value = slugify(m[1]);
  }

  var id = $('fileName').value.trim();
  var r = checkPaste(raw, {
    id: id,
    track: tr,
    knownIds: D.ids,
    idTrack: D.idTrack,
    tags: D.tags,
    orders: tr.orders,
  });
  lastCheck = { r: r, id: id, track: tr, raw: raw };

  var html = '';
  html += '<div class="add-stats">' +
    pill(r.words + ' words') +
    pill('about ' + r.minutes + ' min') +
    pill(r.diagrams + (r.diagrams === 1 ? ' diagram' : ' diagrams'), r.diagrams < 2 ? 'warn' : '') +
    pill(Object.keys(r.topic ? r.topic.sections : {}).length + ' of ' + tr.sections.length + ' sections',
      r.topic && Object.keys(r.topic.sections).length < tr.sections.length ? 'warn' : '') +
    '</div>';

  if (r.problems.length) {
    html += '<h3 class="add-bad">' + r.problems.length + (r.problems.length === 1 ? ' problem' : ' problems') +
      ' — the build would stop on these</h3><ul class="add-list bad">' +
      r.problems.map(li).join('') + '</ul>';
  } else {
    html += '<h3 class="add-good">No problems. This file would build.</h3>';
  }
  if (r.notes.length) {
    html += '<h3 class="add-warn">' + r.notes.length + (r.notes.length === 1 ? ' note' : ' notes') +
      ' — style only, these do not block</h3><ul class="add-list warn">' +
      r.notes.map(li).join('') + '</ul>';
  }
  /* the sections look like another track's */
  var guess = otherTrack(raw, tr);
  if (guess) html += '<p class="add-hint">These section names look like the <strong>' + esc(guess.title) +
    '</strong> track, not ' + esc(tr.title) + '. Change the track above if that is where it belongs.</p>';

  box.innerHTML = html;
  setReady(!r.problems.length && !!id);
}

/* Every track ends with interview and revision, so a shared key proves
   nothing. Count how many of the pasted section names each track knows, and
   only speak up if another track knows more of them than the chosen one. */
function otherTrack(raw, tr) {
  var keys = {};
  var re = /^[ \t]*<!--\s*section:\s*([A-Za-z0-9_-]+)\s*-->[ \t]*$/gm, m;
  while ((m = re.exec(raw))) keys[m[1]] = 1;
  var list = Object.keys(keys);
  if (!list.length) return null;

  var score = function (t) {
    var own = t.sections.map(function (s) { return s[0]; });
    return list.filter(function (k) { return own.indexOf(k) >= 0; }).length;
  };
  var mine = score(tr), best = null;
  D.tracks.forEach(function (t) {
    if (t.id === tr.id) return;
    var n = score(t);
    if (n > mine && (!best || n > best.n)) best = { track: t, n: n };
  });
  return best ? best.track : null;
}

var esc = function (s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
};
/* The build says which file it means, because it is reading fifty of them.
   Here there is only the one on the screen, so that prefix is just noise. */
var tidy = function (s) {
  return String(s).replace(/^(?:[a-z0-9-]+\/)?[a-z0-9-]+\.html(?:,\s*|:\s*)/i, '');
};
var li = function (s) { return '<li>' + esc(tidy(s)) + '</li>'; };
var pill = function (s, cls) { return '<span class="add-pill ' + (cls || '') + '">' + esc(s) + '</span>'; };

function setReady(ok) {
  var btn = $('publish');
  btn.disabled = !ok;
  var why = '';
  if (!ok) {
    if (!$('paste').value.trim()) why = 'Paste a topic file first.';
    else if (lastCheck && lastCheck.r.problems.length) why = 'Fix the problems above first.';
    else if (!$('fileName').value.trim()) why = 'Give the file a name first.';
    else why = 'Not ready yet.';
  }
  $('whyNot').textContent = why;
}

/* ---------- step 3: publish ---------- */

function b64(str) {
  var bytes = new TextEncoder().encode(str);
  var s = '';
  for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

function api(path, token, opt) {
  var o = opt || {};
  return fetch('https://api.github.com/repos/' + D.repo + '/contents/' + path + (o.query || ''), {
    method: o.method || 'GET',
    headers: {
      'Authorization': 'Bearer ' + token,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    body: o.body ? JSON.stringify(o.body) : undefined,
  });
}

async function publish() {
  if (!lastCheck) return;
  var token = $('token').value.trim();
  if (!token) { say('Paste a GitHub token first.', 'bad'); $('token').focus(); return; }

  var path = 'content/topics/' + lastCheck.track.id + '/' + lastCheck.id + '.html';
  var btn = $('publish');
  btn.disabled = true;
  say('Checking GitHub…', '');

  try {
    /* a file that is already there needs its sha, or GitHub refuses the write */
    var sha = null;
    var head = await api(path, token, { query: '?ref=' + encodeURIComponent(D.branch) });
    if (head.status === 200) sha = (await head.json()).sha;
    else if (head.status === 401) { say('GitHub says that token is not valid. Check it and try again.', 'bad'); btn.disabled = false; return; }
    else if (head.status !== 404) {
      var e1 = await head.json().catch(function () { return {}; });
      say('GitHub said ' + head.status + ': ' + (e1.message || 'could not read the repo') +
        '. The token needs Contents: Read and write on ' + D.repo + '.', 'bad');
      btn.disabled = false; return;
    }

    say(sha ? 'Updating the file…' : 'Committing the new file…', '');
    var put = await api(path, token, {
      method: 'PUT',
      body: {
        message: (sha ? 'Update ' : 'Add ') + lastCheck.r.topic.title,
        content: b64(lastCheck.raw.replace(/\r\n/g, '\n').replace(/\s*$/, '\n')),
        branch: D.branch,
        sha: sha || undefined,
      },
    });
    var body = await put.json().catch(function () { return {}; });
    if (!put.ok) {
      say('GitHub refused the commit (' + put.status + '): ' + (body.message || 'no reason given') +
        '. The token needs Contents: Read and write on ' + D.repo + '.', 'bad');
      btn.disabled = false; return;
    }

    var url = (body.commit && body.commit.html_url) || '';
    say('Committed to ' + D.branch + '. Vercel is building now — this usually takes a minute.' +
      (url ? ' <a href="' + url + '" rel="noopener" target="_blank">See the commit</a>' : ''), 'good');
    watchForLive(lastCheck.id);
  } catch (err) {
    say('Could not reach GitHub: ' + (err && err.message ? err.message : err), 'bad');
    btn.disabled = false;
  }
}

/* The page sits on the same site it is publishing to, so it can simply ask
   for the new topic page until the deploy serves it. */
function watchForLive(id) {
  var tries = 0;
  var tick = function () {
    tries++;
    fetch('topics/' + id + '.html', { method: 'HEAD', cache: 'no-store' })
      .then(function (r) {
        if (r.ok) {
          say('It is live: <a href="topics/' + id + '.html">open the topic</a>. ' +
            'It is on the home page and its track’s revise page too.', 'good');
          $('publish').disabled = false;
          return;
        }
        if (tries < 30) setTimeout(tick, 6000);
        else say('Committed, but the page is still not up after three minutes. ' +
          'Check the Vercel build — a file that breaks the format fails the build and the old site stays up.', 'warn');
      })
      .catch(function () { if (tries < 30) setTimeout(tick, 6000); });
  };
  setTimeout(tick, 8000);
}

function say(html, cls) {
  var box = $('publishResult');
  box.className = 'add-result ' + (cls || '');
  box.innerHTML = html;
}

/* ---------- wiring ---------- */

function fillTracks() {
  var sel = $('track');
  sel.innerHTML = D.tracks.map(function (tr) {
    return '<option value="' + tr.id + '">' + esc(tr.title) + '</option>';
  }).join('');
  var saved = load(LS_TRACK);
  if (saved && trackById[saved]) sel.value = saved;
  showTrack();
}

function showTrack() {
  var tr = trackById[$('track').value];
  $('trackNote').innerHTML = esc(tr.description) + ' <span class="add-dim">' + tr.sections.length +
    ' sections: ' + esc(tr.sections.map(function (s) { return s[0]; }).join(', ')) + '</span>';
  $('exampleNote').textContent = tr.example
    ? 'Adds ' + tr.example.id + ' to the prompt as a worked example. It makes the shape much more reliable, and makes the prompt longer.'
    : 'This track has no topics yet, so there is no example to send.';
  $('withExample').disabled = !tr.example;
  if (!tr.example) $('withExample').checked = false;
}

function copyPrompt() {
  var text = promptFor();
  var done = function () {
    var b = $('copyPrompt');
    var was = b.textContent;
    b.textContent = 'Copied — now paste it into ChatGPT';
    setTimeout(function () { b.textContent = was; }, 2600);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
  } else fallbackCopy(text, done);
  $('promptSize').textContent = Math.round(text.length / 1000) + 'k characters';
}

function fallbackCopy(text, done) {
  var ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:-1000px';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); done(); } catch (e) {}
  document.body.removeChild(ta);
}

function init() {
  if (!D.tracks) return;
  fillTracks();

  $('track').addEventListener('change', function () {
    save(LS_TRACK, $('track').value);
    showTrack();
    if ($('paste').value.trim()) check();
  });
  $('copyPrompt').addEventListener('click', copyPrompt);
  $('showPrompt').addEventListener('click', function () {
    var pre = $('promptPeek');
    var open = pre.hasAttribute('hidden');
    if (open) { pre.textContent = promptFor(); pre.removeAttribute('hidden'); }
    else pre.setAttribute('hidden', '');
    this.textContent = open ? 'Hide the prompt' : 'Show the prompt';
    this.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  var t = null;
  $('paste').addEventListener('input', function () {
    clearTimeout(t);
    t = setTimeout(check, 250);
  });
  $('fileName').addEventListener('input', function () {
    this.value = this.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-');
    clearTimeout(t);
    t = setTimeout(check, 250);
  });

  var saved = load(LS_TOKEN);
  if (saved) { $('token').value = saved; $('remember').checked = true; }
  $('token').addEventListener('change', function () {
    if ($('remember').checked && this.value.trim()) save(LS_TOKEN, this.value.trim());
  });
  $('remember').addEventListener('change', function () {
    if (this.checked && $('token').value.trim()) save(LS_TOKEN, $('token').value.trim());
    else drop(LS_TOKEN);
  });
  $('forget').addEventListener('click', function () {
    drop(LS_TOKEN);
    $('token').value = '';
    $('remember').checked = false;
    say('Token forgotten on this device.', '');
  });
  $('publish').addEventListener('click', publish);

  check();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
