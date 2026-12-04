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
import { checkPaste, slugify } from './validate.js';
import { promptFull, promptChoose, chatBrief, chatBriefChoose } from './prompt.js';

var D = window.ADD_DATA || {};
var LS_KEY = 'sd-hub-publish-key';
var LS_TRACK = 'sd-hub-add-track';

var $ = function (id) { return document.getElementById(id); };
var save = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
var load = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
var drop = function (k) { try { localStorage.removeItem(k); } catch (e) {} };

var trackById = {};
(D.tracks || []).forEach(function (tr) { trackById[tr.id] = tr; });

/* ---------- step 1: the prompt ---------- */

/* The prompt itself is built in src/prompt.mjs, because scripts/build.mjs
   writes the same text to site/prompts/<track>.txt and the two must not
   drift. Here we only decide which track and subject go into it. */

/* The dropdown's first option. TOPIC_STYLE.md says the track is decided by
   eleven questions, not by asking, so this is the default: ChatGPT answers
   them and writes its choice into the header as a "track:" line. */
var AUTO = '';

function subject() {
  return $('subject').value.trim() || '(say what the topic is about here)';
}

function chosenTrack() {
  return $('track').value;
}

function promptFor() {
  if (chosenTrack() === AUTO) {
    return 'You are writing ONE topic page for UnderTheHood.\n\nSUBJECT: ' + subject() +
      '\n\n' + promptChoose(D) + '\n\nNow write the file for: ' + subject();
  }
  return promptFull(D, chosenTrack(), subject(), { example: $('withExample').checked });
}

/* ChatGPT gives out somewhere past 48,000 encoded characters in ?q=, and the
   real prompt is 60,000 before encoding, so it cannot travel in the URL. The
   link sends a short brief plus the address of the rules instead. */
var CHAT = 'https://chatgpt.com/?temporary-chat=true&q=';

function rulesUrl() {
  return new URL('prompts/' + (chosenTrack() || 'choose') + '.txt', location.href).href;
}

function chatHref() {
  var brief = chosenTrack() === AUTO
    ? chatBriefChoose(subject(), rulesUrl())
    : chatBrief(D, chosenTrack(), subject(), rulesUrl());
  return CHAT + encodeURIComponent(brief);
}

/* The link keeps a real href so a phone can hand it to the ChatGPT app, the
   same way the Discuss button on a topic page does. On desktop it opens in a
   new tab, so the subject you typed is still here when you come back with
   ChatGPT's answer; on a phone it gets no target, or the OS keeps it in the
   browser instead of passing it to the app. */
var onPhone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');

function updateChatLink() {
  var a = $('openChat');
  a.href = chatHref();
  if (!onPhone) a.target = '_blank';
}

/* ---------- step 2: the checks ---------- */

var lastCheck = null;

/* ChatGPT writes its choice of track into the header as a "track:" line.
   Read it back out, so the file is checked against the twelve sections of
   the track it was actually written for. */
function trackFromPaste(raw) {
  var head = String(raw).match(/^\s*<!--([\s\S]*?)-->/);
  if (!head) return null;
  var m = head[1].match(/^[ \t]*track:[ \t]*([a-z0-9-]+)[ \t]*$/mi);
  return m ? (trackById[m[1].toLowerCase()] || null) : null;
}

/* ...and take it out again before committing, because the folder the file
   goes in already says which track it is, and no other topic carries one. */
function stripTrackLine(raw) {
  var head = String(raw).match(/^\s*<!--([\s\S]*?)-->/);
  if (!head) return raw;
  var cleaned = head[0].replace(/^[ \t]*track:[ \t]*[a-z0-9-]*[ \t]*\r?\n/mi, '');
  return cleaned + String(raw).slice(head[0].length);
}

function check() {
  var raw = $('paste').value;
  var box = $('results');
  var picked = chosenTrack();
  var fromFile = raw.trim() ? trackFromPaste(raw) : null;
  /* what the author chose wins; otherwise what ChatGPT said it wrote */
  var tr = trackById[picked] || fromFile;

  if (!raw.trim()) {
    lastCheck = null;
    box.innerHTML = '<p class="add-idle">Paste the file above and the checks run here, the same ones the build runs.</p>';
    setReady(false);
    return;
  }

  if (!tr) {
    lastCheck = null;
    box.innerHTML = '<p class="add-hint">This file has no <code>track:</code> line in its header, ' +
      'so there is no way to tell which twelve sections to check it against. ' +
      'Pick the track above, or add a <code>track:</code> line to the header.</p>';
    setReady(false);
    return;
  }

  /* if the file name box is empty, suggest one from the title line */
  if (!$('fileName').value.trim()) {
    var m = raw.match(/^\s*<!--[\s\S]*?\btitle:\s*(.+)$/m);
    if (m) $('fileName').value = slugify(m[1]);
  }

  var id = $('fileName').value.trim();
  var r = checkPaste(stripTrackLine(raw), {
    id: id,
    track: tr,
    knownIds: D.ids,
    idTrack: D.idTrack,
    tags: D.tags,
    orders: tr.orders,
  });
  lastCheck = { r: r, id: id, track: tr, raw: stripTrackLine(raw) };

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
  if (!trackById[picked] && fromFile) {
    html = '<p class="add-hint">ChatGPT put this in <strong>' + esc(tr.title) +
      '</strong>. It will be committed to <code>content/topics/' + esc(tr.id) +
      '/</code>. Pick a track above to overrule it.</p>' + html;
  }

  /* the sections look like another track's */
  var guess = otherTrack(stripTrackLine(raw), tr);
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

/* The GitHub token is not here and never was in the browser: it is a Vercel
   environment variable that only /api/publish can read. What goes over the
   wire from here is the publish key, which works on this one endpoint, grants
   nothing on GitHub, and can be changed without touching the token. */
async function publish() {
  if (!lastCheck) return;
  var key = $('token').value.trim();
  if (!key) { say('Enter the publish key first.', 'bad'); $('token').focus(); return; }

  var btn = $('publish');
  btn.disabled = true;
  say('Sending it to the site\u2019s own publisher\u2026', '');

  try {
    var r = await fetch('api/publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Publish-Key': key },
      body: JSON.stringify({
        track: lastCheck.track.id,
        id: lastCheck.id,
        content: lastCheck.raw,
      }),
    });
    var body = await r.json().catch(function () { return {}; });

    if (r.status === 401) { say('That publish key is wrong.', 'bad'); btn.disabled = false; return; }
    if (r.status === 503) { say(esc(body.error || 'Publishing is not set up on this deployment.'), 'bad'); btn.disabled = false; return; }
    if (!r.ok) {
      var extra = (body.problems && body.problems.length)
        ? '<ul class="add-list bad">' + body.problems.map(li).join('') + '</ul>'
        : '';
      say(esc(body.error || ('The publisher said ' + r.status + '.')) + extra, 'bad');
      btn.disabled = false; return;
    }

    say((body.updated ? 'Updated' : 'Committed') + ' ' + esc(body.path) + ' on ' + esc(body.branch) +
      '. Vercel is building now \u2014 this usually takes a minute.' +
      (body.commit ? ' <a href="' + esc(body.commit) + '" rel="noopener" target="_blank">See the commit</a>' : ''), 'good');
    watchForLive(lastCheck.id);
  } catch (err) {
    say('Could not reach the publisher: ' + esc(err && err.message ? err.message : err), 'bad');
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
            'It is on the home page and its track\u2019s revise page too.', 'good');
          $('publish').disabled = false;
          return;
        }
        if (tries < 30) setTimeout(tick, 6000);
        else say('Committed, but the page is still not up after three minutes. ' +
          'Check the Vercel build \u2014 a file that breaks the format fails the build and the old site stays up.', 'warn');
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
  sel.innerHTML = '<option value="">Let ChatGPT work it out</option>' +
    D.tracks.map(function (tr) {
      return '<option value="' + tr.id + '">' + esc(tr.title) + '</option>';
    }).join('');
  var saved = load(LS_TRACK);
  if (saved !== null && (saved === AUTO || trackById[saved])) sel.value = saved;
  showTrack();
}

function showTrack() {
  var tr = trackById[chosenTrack()];
  if (!tr) {
    $('trackNote').innerHTML = 'ChatGPT answers the eleven questions in ' +
      '<span class="add-dim">TOPIC_STYLE.md</span> and writes its choice into the header. ' +
      'It gets all eleven formats to read, so this prompt is about twice the size. ' +
      'Pick a track yourself if you already know where the topic belongs.';
    $('exampleNote').textContent = 'The all-tracks rules file always carries one worked example.';
    $('withExample').disabled = true;
    return;
  }
  $('trackNote').innerHTML = esc(tr.description) + ' <span class="add-dim">' + tr.sections.length +
    ' sections: ' + esc(tr.sections.map(function (s) { return s[0]; }).join(', ')) + '</span>';
  $('exampleNote').textContent = tr.example
    ? 'Adds ' + tr.example.id + ' to the copied prompt as a worked example. It makes the shape much more reliable, and makes the prompt longer. The ChatGPT link always sends the example, since a link costs nothing to make longer.'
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
  updateChatLink();

  $('track').addEventListener('change', function () {
    save(LS_TRACK, $('track').value);
    showTrack();
    updateChatLink();
    if ($('paste').value.trim()) check();
  });
  /* the subject goes in the link, so rebuild it as it is typed */
  $('subject').addEventListener('input', updateChatLink);

  /* Opening ChatGPT also copies the whole prompt, quietly. If ChatGPT cannot
     reach the rules page it is told to stop, and then the full prompt is
     already on the clipboard to paste instead. */
  $('openChat').addEventListener('click', function () {
    var text = promptFor();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(function () {});
    }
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

  var saved = load(LS_KEY);
  if (saved) { $('token').value = saved; $('remember').checked = true; }
  $('token').addEventListener('change', function () {
    if ($('remember').checked && this.value.trim()) save(LS_KEY, this.value.trim());
  });
  $('remember').addEventListener('change', function () {
    if (this.checked && $('token').value.trim()) save(LS_KEY, $('token').value.trim());
    else drop(LS_KEY);
  });
  $('forget').addEventListener('click', function () {
    drop(LS_KEY);
    $('token').value = '';
    $('remember').checked = false;
    say('Publish key forgotten on this device.', '');
  });
  $('publish').addEventListener('click', publish);

  check();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
