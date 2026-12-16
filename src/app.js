/* Small script shared by every page. The pages are plain HTML and readable
   without it; this adds progress tracking, search, theme, grid/list view,
   reading mode, reading helpers and reading a topic out loud. */
(function () {
  'use strict';

  var LS_PROGRESS = 'sd-hub-progress-v1';
  var LS_THEME = 'sd-hub-theme';
  var LS_LAST = 'sd-hub-last';
  var LS_VIEW = 'sd-hub-view';
  var LS_READING = 'sd-hub-reading';
  var LS_READ_INT = 'sd-hub-reading-intensity';
  var LS_SIDEBAR = 'sd-hub-sidebar';
  var LS_SCROLL_ON = 'sd-hub-autoscroll';
  var LS_SCROLL_SPEED = 'sd-hub-autoscroll-speed';
  var LS_CODE_LANG = 'sd-hub-code-lang';
  /* anything that has to be rebuilt when the reader switches language */
  var codeLangHooks = [];
  function onCodeLang(fn) { codeLangHooks.push(fn); }
  var LABEL = { not: 'Not started', progress: 'In progress', done: 'Completed' };

  function load(key, fallback) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }
  function $(id) { return document.getElementById(id); }
  /* clipboard, with the old-browser fallback in one place */
  function copyText(text, done) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) {}
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();
  }
  function all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ---------- code blocks ----------
     A topic can ship the same solution in more than one language. The file
     holds them as plain <pre data-lang="..."> blocks inside one wrapper, so
     with no JavaScript the reader simply gets both, one after the other.
     Here they become tabs, and the language picked is remembered across every
     code block on the site: choose Java once and you keep getting Java. */

  function addCopy(host, source) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'copy-btn';
    btn.textContent = 'Copy';
    btn.addEventListener('click', function () {
      copyText(typeof source === 'function' ? source() : source.textContent, function () {
        btn.textContent = 'Copied';
        setTimeout(function () { btn.textContent = 'Copy'; }, 1400);
      });
    });
    if (!host.classList.contains('code-wrap') && !host.classList.contains('code-tabs')) {
      var wrap = document.createElement('div');
      wrap.className = 'code-wrap';
      host.parentNode.insertBefore(wrap, host);
      wrap.appendChild(host);
      host = wrap;
    }
    host.appendChild(btn);
    return btn;
  }

  function setupCodeTabs(root) {
    var groups = all('.code-tabs', root);
    if (!groups.length) return;

    function show(group, lang) {
      var pres = all('pre', group), hit = false;
      pres.forEach(function (pre) {
        if (pre.getAttribute('data-lang') === lang) hit = true;
      });
      if (!hit) lang = pres.length ? pres[0].getAttribute('data-lang') : null;
      pres.forEach(function (pre) {
        var on = pre.getAttribute('data-lang') === lang;
        if (on) pre.removeAttribute('hidden'); else pre.setAttribute('hidden', '');
      });
      all('.code-tab', group).forEach(function (tab) {
        var on = tab.getAttribute('data-lang') === lang;
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
        tab.tabIndex = on ? 0 : -1;
      });
    }

    function showAll(lang) {
      save(LS_CODE_LANG, lang);
      groups.forEach(function (g) { show(g, lang); });
      /* the ChatGPT hand-off sends the visible tab, so it has to be redone */
      codeLangHooks.forEach(function (fn) { try { fn(lang); } catch (e) {} });
    }

    var want = load(LS_CODE_LANG, null);

    groups.forEach(function (group) {
      var pres = all('pre', group);
      if (pres.length < 2) return;             // nothing to switch between

      var bar = document.createElement('div');
      bar.className = 'code-tabbar';
      bar.setAttribute('role', 'tablist');
      pres.forEach(function (pre) {
        var lang = pre.getAttribute('data-lang') || 'Code';
        var tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'code-tab';
        tab.setAttribute('role', 'tab');
        tab.setAttribute('data-lang', lang);
        tab.textContent = lang;
        tab.addEventListener('click', function () { showAll(lang); });
        tab.addEventListener('keydown', function (e) {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          var tabs = all('.code-tab', bar);
          var i = tabs.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : -1);
          var next = tabs[(i + tabs.length) % tabs.length];
          if (next) { showAll(next.getAttribute('data-lang')); next.focus(); }
          e.preventDefault();
        });
        bar.appendChild(tab);
      });
      group.insertBefore(bar, group.firstChild);

      addCopy(group, function () {
        var on = group.querySelector('pre:not([hidden])');
        return on ? on.textContent : '';
      });

      show(group, want || pres[0].getAttribute('data-lang'));
    });
  }

  /* the search index keeps the original text; lower-case copies are made once, for matching */
  var indexReady = false;
  function prepIndex() {
    if (indexReady || !window.HUB_INDEX) return;
    indexReady = true;
    window.HUB_INDEX.forEach(function (t) {
      t._title = t.title.toLowerCase();
      t._tags = (t.tags || []).map(function (x) { return x.label.toLowerCase(); });
      t._meta = ((t.track || '') + ' ' + (t.category || '') + ' ' + (t.summary || '') + ' ' + t._tags.join(' ')).toLowerCase();
      t.sections.forEach(function (s) { s._text = s.text.toLowerCase(); });
    });
  }

  var progress = load(LS_PROGRESS, {}) || {};
  function statusOf(id) { return progress[id] || 'not'; }
  function setStatus(id, s) { progress[id] = s; save(LS_PROGRESS, progress); paint(); }

  /* ---------- theme ---------- */
  var themeBtn = $('themeBtn');
  if (themeBtn) themeBtn.addEventListener('click', function () {
    var root = document.documentElement;
    var now = root.getAttribute('data-theme') ||
      (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    var next = now === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem(LS_THEME, next); } catch (e) {}
  });

  /* ---------- reading mode: a warm tint with adjustable strength ---------- */
  var readBtn = $('readBtn');
  if (readBtn) (function () {
    var root = document.documentElement;
    var panel = $('readPanel'), onBox = $('readOn'), range = $('readRange'), val = $('readVal');
    function stored() {
      var on = false, v = 50;
      try {
        on = localStorage.getItem(LS_READING) === '1';
        var n = parseInt(localStorage.getItem(LS_READ_INT), 10);
        if (n >= 10 && n <= 100) v = n;
      } catch (e) {}
      return { on: on, v: v };
    }
    function apply(on, v) {
      if (on) root.setAttribute('data-reading', ''); else root.removeAttribute('data-reading');
      root.style.setProperty('--read-intensity', v / 100);
      onBox.checked = on;
      range.value = v;
      val.textContent = v + '%';
    }
    function store(on, v) {
      try { localStorage.setItem(LS_READING, on ? '1' : '0'); localStorage.setItem(LS_READ_INT, String(v)); } catch (e) {}
      apply(on, v);
    }
    function open(show) {
      panel.hidden = !show;
      readBtn.setAttribute('aria-expanded', String(show));
    }
    var s = stored();
    apply(s.on, s.v);
    readBtn.addEventListener('click', function () { open(panel.hidden); });
    onBox.addEventListener('change', function () { store(onBox.checked, Number(range.value)); });
    // moving the slider turns reading mode on, so the change is visible
    range.addEventListener('input', function () { store(true, Number(range.value)); });
    document.addEventListener('click', function (e) {
      if (!panel.hidden && !e.target.closest('.reading')) open(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !panel.hidden) { open(false); readBtn.focus(); }
    });
    window.addEventListener('storage', function (e) {
      if (e.key === LS_READING || e.key === LS_READ_INT) { var x = stored(); apply(x.on, x.v); }
    });
  })();

  /* ---------- auto scroll: creep the page down at a speed the reader picks ----------
     Scrolling by hand never stops it: the reader can run ahead or drop back and
     it carries on creeping from wherever they land. Only a double tap (or a
     double click), the switch, or Escape stops it. Both the switch and the
     speed are remembered, so it carries straight on to the next page. At the
     bottom it waits instead of switching off, and picks up again when a folded
     section opens and makes the page taller. */
  var scrollBtn = $('scrollBtn');
  if (scrollBtn) (function () {
    var root = document.documentElement;
    var range = $('scrollRange'), val = $('scrollVal'), stopBtn = $('scrollStop');
    var MIN = 10, MAX = 200;
    var speed = 40;       // pixels a second
    var raf = 0, last = 0, carry = 0;
    var TAP_GAP = 350, TAP_NEAR = 40, TAP_SLOP = 10;   // double tap: ms, px apart, px of drift

    function stored() {
      var on = false;
      try {
        on = localStorage.getItem(LS_SCROLL_ON) === '1';
        var n = parseInt(localStorage.getItem(LS_SCROLL_SPEED), 10);
        if (n >= MIN && n <= MAX) speed = n;
      } catch (e) {}
      return on;
    }
    function remember(on) {
      try {
        localStorage.setItem(LS_SCROLL_ON, on ? '1' : '0');
        localStorage.setItem(LS_SCROLL_SPEED, String(speed));
      } catch (e) {}
    }
    function paintSpeed() {
      range.value = speed;
      val.textContent = speed + ' px/s';
    }
    /* One frame. We keep the leftover fraction of a pixel, so even the slowest
       speed keeps moving instead of rounding down to nothing every frame. */
    function step(now) {
      raf = requestAnimationFrame(step);
      var dt = (now - last) / 1000;
      last = now;
      if (dt <= 0) return;
      if (dt > 0.25) dt = 0.25;        // the tab was in the background
      carry += speed * dt;
      var px = Math.floor(carry);
      if (px < 1) return;
      carry -= px;
      // 'instant' matters: the page sets scroll-behavior:smooth, which would fight this.
      // At the bottom this moves nothing, and we keep running: a section opening
      // below makes the page taller, and then there is somewhere to go again.
      window.scrollBy({ top: px, left: 0, behavior: 'instant' });
    }
    function start(save) {
      if (save) remember(true);
      scrollBtn.setAttribute('aria-pressed', 'true');
      root.setAttribute('data-autoscroll', '');
      if (raf) return;
      carry = 0;
      last = window.performance ? performance.now() : Date.now();
      raf = requestAnimationFrame(step);
    }
    function stop(save) {
      if (save) remember(false);
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      root.removeAttribute('data-autoscroll');
      scrollBtn.setAttribute('aria-pressed', 'false');
    }

    var wasOn = stored();
    paintSpeed();
    if (wasOn) start(false);        // it was still running when the last page was left

    scrollBtn.addEventListener('click', function () {
      if (raf) stop(true); else start(true);
    });
    stopBtn.addEventListener('click', function () { stop(true); });
    /* The bar is only on screen while it is running, so the slider never has to
       start it; it just changes the speed under the reader's finger. */
    range.addEventListener('input', function () {
      speed = Number(range.value);
      paintSpeed();
      remember(true);
    });

    /* Stopping is a deliberate double tap, nothing else. Scrolling by hand is
       how the reader keeps up or drops back, so neither direction switches it
       off; the loop just carries on from wherever they left the page. A control
       is left alone, so double clicking the slider or a button does not stop it. */
    function isAControl(el) {
      return !!(el && el.closest && el.closest(
        'input,textarea,select,button,a,summary,label,[contenteditable],.read-panel,.autobar'));
    }
    document.addEventListener('dblclick', function (e) {
      if (raf && !isAControl(e.target)) stop(true);
    });

    /* The same thing by finger. A tap only counts if it did not drag, so a swipe
       through the page is never half of a double tap. */
    var tapAt = 0, tapX = 0, tapY = 0, fromX = 0, fromY = 0, dragged = true;
    window.addEventListener('touchstart', function (e) {
      dragged = !e.touches || e.touches.length !== 1;
      if (dragged) return;
      fromX = e.touches[0].clientX;
      fromY = e.touches[0].clientY;
    }, { passive: true });
    window.addEventListener('touchmove', function (e) {
      if (dragged || !e.touches || e.touches.length !== 1) return;
      if (Math.abs(e.touches[0].clientX - fromX) > TAP_SLOP ||
          Math.abs(e.touches[0].clientY - fromY) > TAP_SLOP) dragged = true;
    }, { passive: true });
    window.addEventListener('touchend', function (e) {
      if (dragged) { tapAt = 0; return; }          // that was a swipe
      var now = Date.now();
      var near = Math.abs(fromX - tapX) < TAP_NEAR && Math.abs(fromY - tapY) < TAP_NEAR;
      if (tapAt && now - tapAt < TAP_GAP && near) {
        tapAt = 0;
        if (raf && !isAControl(e.target)) stop(true);
        return;
      }
      tapAt = now; tapX = fromX; tapY = fromY;
    }, { passive: true });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && raf) stop(true);
    });
    window.addEventListener('storage', function (e) {
      if (e.key === LS_SCROLL_SPEED) {
        var v = parseInt(e.newValue, 10);
        if (v >= MIN && v <= MAX) { speed = v; paintSpeed(); }
      } else if (e.key === LS_SCROLL_ON) {
        if (e.newValue === '1') start(false); else stop(false);
      }
    });
  })();

  /* ---------- global search with suggestions (every page) ---------- */
  var gInput = $('gsearch');
  if (gInput) (function () {
    var list = $('gsearchList');
    var root = document.body.getAttribute('data-root') || '';
    var rows = [], active = -1, loading = false;

    // the index is big, so pages other than home only load it when the search is used
    function withIndex(cb) {
      if (window.HUB_INDEX) { prepIndex(); return cb(); }
      if (loading) return;
      loading = true;
      var s = document.createElement('script');
      s.src = root + 'assets/search-index.js?v=' + (document.body.getAttribute('data-v') || '');
      s.onload = function () { prepIndex(); cb(); };
      s.onerror = function () { loading = false; };
      document.head.appendChild(s);
    }

    /* "tag:kafka" looks only at the tags; a plain word looks everywhere */
    function tagQuery(q) {
      var m = /^(?:tags?:|#)\s*(.+)$/.exec(q);
      return m ? m[1].trim() : '';
    }
    function findTags(q) {
      var only = tagQuery(q), word = only || q;
      if (!word) return [];
      return (window.HUB_TAGS || []).map(function (x) {
        var at = x.label.toLowerCase().indexOf(word);
        if (at < 0) return null;
        return { tag: x, score: (at === 0 ? 1000 : 900) + Math.min(x.n, 50), at: at, q: word };
      }).filter(Boolean).sort(function (a, b) { return b.score - a.score; }).slice(0, only ? 8 : 3);
    }

    function find(q) {
      var topics = [], inside = [];
      var tags = findTags(q);
      if (tagQuery(q)) return tags;                                        // "tag:" means tags and nothing else
      window.HUB_INDEX.forEach(function (t) {
        var i = t._title.indexOf(q), score = -1;
        var onTag = t._tags.some(function (x) { return x.indexOf(q) === 0; });
        if (i === 0) score = 100;                                          // title starts with it
        else if (i > 0 && /[^a-z0-9]/.test(t._title.charAt(i - 1))) score = 80;  // a word in the title starts with it
        else if (i > 0) score = 60;
        else if (onTag) score = 50;                                        // one of its tags starts with it
        else if (t._meta.indexOf(q) >= 0) score = 40;                      // track, category or summary
        if (score >= 0) topics.push({ score: score, t: t });
        // how often the word appears decides which topics come first
        var count = 0, hits = [];
        t.sections.forEach(function (s) {
          var at = s._text.indexOf(q);
          if (at < 0) return;
          count += s._text.split(q).length - 1;
          if (hits.length < 2) hits.push({ t: t, s: s, at: at });
        });
        if (hits.length) inside.push({ count: count, hits: hits });
      });
      topics.sort(function (a, b) { return b.score - a.score; });
      inside.sort(function (a, b) { return b.count - a.count; });
      var first = inside.map(function (x) { return x.hits[0]; });
      var second = inside.filter(function (x) { return x.hits[1]; }).map(function (x) { return x.hits[1]; });
      return tags.concat(topics.slice(0, 5), first, second).slice(0, 8 + tags.length);
    }

    // text with the matching part wrapped in <mark>
    function marked(text, q) {
      var frag = document.createDocumentFragment();
      var at = text.toLowerCase().indexOf(q);
      if (at < 0) { frag.append(text); return frag; }
      var m = document.createElement('mark');
      m.textContent = text.slice(at, at + q.length);
      frag.append(text.slice(0, at), m, text.slice(at + q.length));
      return frag;
    }
    function snippet(text, at, q) {
      var start = Math.max(0, at - 45), end = Math.min(text.length, at + q.length + 75);
      var s = text.slice(start, end);
      if (start > 0) s = '…' + s.slice(s.indexOf(' ') + 1);
      if (end < text.length) s = s.slice(0, s.lastIndexOf(' ')) + '…';
      return s;
    }

    function open(show) {
      list.hidden = !show;
      gInput.setAttribute('aria-expanded', String(show));
      if (!show) { active = -1; gInput.removeAttribute('aria-activedescendant'); }
    }
    function setActive(n) {
      if (!rows.length) return;
      active = (n + rows.length) % rows.length;
      rows.forEach(function (a, i) {
        a.parentNode.classList.toggle('active', i === active);
        a.parentNode.setAttribute('aria-selected', String(i === active));
      });
      gInput.setAttribute('aria-activedescendant', rows[active].parentNode.id);
      rows[active].parentNode.scrollIntoView({ block: 'nearest' });
    }
    function render() {
      var q = gInput.value.trim().toLowerCase();
      list.textContent = '';
      rows = [];
      active = -1;
      if (q.length < 2) return open(false);
      var res = find(q);
      if (!res.length) {
        var none = document.createElement('li');
        none.className = 'gs-empty';
        none.textContent = 'No topic or tag matches “' + gInput.value.trim() + '”.';
        list.appendChild(none);
      }
      res.forEach(function (r, n) {
        var li = document.createElement('li');
        li.id = 'gs-' + n;
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', 'false');
        var a = document.createElement('a');
        a.tabIndex = -1;
        var title = document.createElement('span');
        title.className = 'gs-title';
        var sub = document.createElement('span');
        sub.className = 'gs-sub';
        if (r.tag) {
          li.classList.add('gs-tag');
          a.href = root + 'tags.html#t-' + r.tag.slug;
          title.appendChild(marked(r.tag.label, r.q));
          sub.textContent = 'Tag · ' + r.tag.group + ' · ' + r.tag.n + (r.tag.n === 1 ? ' topic' : ' topics');
        } else {
          a.href = root + 'topics/' + r.t.id + '.html' + (r.s ? '#s-' + r.s.key : '');
          title.appendChild(marked(r.t.title, q));
          sub.textContent = r.s ? 'In: ' + r.s.label : [r.t.track, r.t.category].filter(Boolean).join(' · ');
        }
        a.appendChild(title);
        a.appendChild(sub);
        if (r.s) {
          var snip = document.createElement('span');
          snip.className = 'gs-snip';
          snip.appendChild(marked(snippet(r.s.text, r.at, q), q));
          a.appendChild(snip);
        }
        a.addEventListener('click', function () { open(false); gInput.blur(); });
        li.appendChild(a);
        list.appendChild(li);
        rows.push(a);
      });
      open(true);
    }
    function update() {
      if (gInput.value.trim().length < 2) return open(false);
      withIndex(render);
    }

    gInput.addEventListener('input', update);
    gInput.addEventListener('focus', update);
    gInput.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (list.hidden) update(); else setActive(active + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (!list.hidden) setActive(active - 1); }
      else if (e.key === 'Enter') {
        var go = rows[active >= 0 ? active : 0];
        if (go && !list.hidden) { e.preventDefault(); go.click(); }
      }
      else if (e.key === 'Escape') {
        if (!list.hidden) open(false);
        else { gInput.value = ''; gInput.blur(); }
      }
    });
    document.addEventListener('click', function (e) {
      if (!list.hidden && !e.target.closest('.gsearch')) open(false);
    });
    document.addEventListener('keydown', function (e) {
      var typing = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName || '');
      var slash = e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey;
      var cmdK = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k';
      if (slash || cmdK) { e.preventDefault(); gInput.focus(); gInput.select(); }
    });
  })();

  /* ---------- things that depend on progress ---------- */
  var painters = [];
  function paint() {
    all('[data-dot]').forEach(function (d) { d.className = 'dot ' + statusOf(d.getAttribute('data-dot')); });
    painters.forEach(function (fn) { fn(); });
  }
  // keep several open tabs in step
  window.addEventListener('storage', function (e) {
    if (e.key === LS_PROGRESS) { progress = load(LS_PROGRESS, {}) || {}; paint(); }
  });

  /* ---------- listen: read a page out loud ----------
       The browser's own speech engine does the talking, so there are no audio
       files, no keys and nothing to pay for. The work here is turning a page
       into something worth listening to:
         - diagrams are read from their aria-label, because on this site a
           diagram replaces prose rather than decorating it, so skipping one
           would drop real content;
         - tables are read row by row as "heading: value", which is how these
           topics carry their numbers;
         - code blocks are announced and skipped. SQL read aloud is noise.
       Each sentence is its own utterance. That keeps pause and skip responsive,
       and keeps Chrome from cutting off long ones. */
  function setupListen(opt) {
    var synth = window.speechSynthesis;
    var listenBtn = $('listenBtn');
    if (!listenBtn || !synth || !('SpeechSynthesisUtterance' in window)) return;
    (function () {
      var article = opt.article, secs = opt.secs, id = opt.id;
      var WORD = opt.word || 'Section';
      var root = document.documentElement;
      var toggleBtn = $('playToggle'), prevBtn = $('playPrev'), nextBtn = $('playNext');
      var stopBtn = $('playStop'), whereEl = $('playWhere');
      var rateEl = $('playRate'), rateVal = $('playRateVal'), voiceSel = $('playVoice');
      var LS_LISTEN = 'sd-hub-listen', LS_LISTEN_AT = 'sd-hub-listen-at';
      var MINR = 0.7, MAXR = 1.8, LONG = 190;
      var chunks = [], idx = -1, gen = 0;
      var playing = false, held = false;
      var rate = 1, voiceId = '', voices = [];
      var markEl = null, markSec = -1, followUntil = 0, utterAt = 0;

      var CFGV = 2;
      var cfg = load(LS_LISTEN, {});
      if (typeof cfg.rate === 'number' && cfg.rate >= MINR && cfg.rate <= MAXR) rate = cfg.rate;
      /* Version 1 defaulted to the first local voice, which on a Mac can be a
         novelty one. Drop a v1 choice so the ranking above gets a say; anything
         chosen since is kept. */
      if (cfg.v === CFGV && typeof cfg.voice === 'string') voiceId = cfg.voice;
      function saveCfg() { save(LS_LISTEN, { v: CFGV, rate: rate, voice: voiceId }); }

      /* ---- turning markup into something speakable ---- */

      var UNITS = { KB: 'kilobytes', MB: 'megabytes', GB: 'gigabytes', TB: 'terabytes', PB: 'petabytes' };

      function say(t) {
        return String(t)
          .replace(/×/g, ' times ')
          .replace(/÷/g, ' divided by ')
          .replace(/→/g, ' to ')
          .replace(/−/g, ' minus ')
          .replace(/≈/g, ' about ')
          .replace(/[—–]/g, ', ')
          .replace(/…/g, '. ')
          .replace(/₹/g, ' rupees ')
          .replace(/[“”‘’]/g, "'")
          .replace(/[✓✔]/g, ' yes ')
          .replace(/(\d)\s*\/\s*s\b/g, '$1 per second')
          .replace(/(\d)\s*(KB|MB|GB|TB|PB)\b/g, function (m, n, u) { return n + ' ' + UNITS[u]; })
          .replace(/(\d)\s*ms\b/g, '$1 milliseconds')
          .replace(/(\d)\s+s\b/g, '$1 seconds')
          .replace(/(\d)m\b/g, '$1 million')
          .replace(/(\d)bn\b/g, '$1 billion')
          .replace(/\b(\d[\d,]*)\s*:\s*(\d[\d,]*)\b/g, '$1 to $2')
          .replace(/\s+/g, ' ')
          .trim();
      }
      /* An identifier read letter by letter is painful, so loosen it up first. */
      function codeSay(t) {
        return ' ' + String(t).replace(/[{}`]/g, '').replace(/_/g, ' ')
          .replace(/\//g, ' slash ').replace(/-/g, ' ') + ' ';
      }
      function textOf(el) {
        var out = '';
        Array.prototype.slice.call(el.childNodes).forEach(function (n) {
          if (n.nodeType === 3) { out += n.nodeValue; return; }
          if (n.nodeType !== 1) return;
          var tag = n.tagName.toLowerCase();
          if (tag === 'svg' || tag === 'button') return;
          if (tag === 'sup') { out += ' to the power ' + n.textContent + ' '; return; }
          if (tag === 'code') { out += codeSay(n.textContent); return; }
          out += textOf(n);
        });
        return out;
      }
      /* One sentence per utterance, and a very long one broken at a comma. */
      function cut(t) {
        var out = [], parts = [];
        if (!t) return out;
        t.replace(/([.!?])\s+/g, '$1\u0001').split('\u0001').forEach(function (p) {
          p = p.trim();
          while (p.length > LONG) {
            var at = p.lastIndexOf(', ', LONG);
            if (at < 60) at = p.lastIndexOf(' ', LONG);
            if (at < 40) break;
            parts.push(p.slice(0, at + 1).trim());
            p = p.slice(at + 1).trim();
          }
          if (p) parts.push(p);
        });
        /* Pack short sentences back together up to the same cap. One utterance
           per full stop makes the engine stop dead at every one of them; giving
           it a paragraph's worth lets it carry the phrasing across, which is
           most of what makes it sound stilted. The highlight is per block, so
           nothing is lost by grouping. */
        var buf = '';
        parts.forEach(function (p) {
          if (!buf) { buf = p; return; }
          if (buf.length + 1 + p.length <= LONG) { buf += ' ' + p; return; }
          out.push(buf);
          buf = p;
        });
        if (buf) out.push(buf);
        return out;
      }

      function push(el, sec, text) { if (text) chunks.push({ el: el, sec: sec, text: text }); }

      /* the blocks of one section, in reading order, without their nested parts */
      function blocksOf(box) {
        if (!box) return [];
        var list = all('p, h4, ul, ol, pre, table, .diagram, div.note, .code-tabs', box);
        return list.filter(function (el) {
          for (var i = 0; i < list.length; i++) {
            if (list[i] !== el && list[i].contains(el)) return false;
          }
          return true;
        });
      }
      function addTable(tbl, sec) {
        var rows = all('tr', tbl);
        if (!rows.length) return;
        var head = all('th', rows[0]).map(function (th) { return say(textOf(th)); });
        push(rows[0], sec, 'Table.');
        rows.forEach(function (tr) {
          var cells = all('td', tr);
          if (!cells.length) return;
          var line = cells.map(function (td, n) {
            var v = say(textOf(td));
            return head[n] ? head[n] + ': ' + v : v;
          }).join('. ');
          cut(line).forEach(function (s) { push(tr, sec, s); });
        });
      }
      function addBlock(el, sec) {
        var tag = el.tagName.toLowerCase();
        if (el.classList.contains('diagram')) {
          var svg = el.querySelector('svg');
          var label = svg ? (svg.getAttribute('aria-label') || '') : '';
          if (!label) return;
          cut(say('Diagram: ' + label)).forEach(function (s) { push(el, sec, s); });
          return;
        }
        if (el.classList.contains('code-tabs')) { push(el, sec, 'Code block, on the screen.'); return; }
        if (tag === 'pre') { push(el.parentNode || el, sec, 'Code block, on the screen.'); return; }
        if (tag === 'table') { addTable(el, sec); return; }
        if (tag === 'ul' || tag === 'ol') {
          all('li', el).forEach(function (li) {
            if (li.parentNode !== el) return;
            cut(say(textOf(li))).forEach(function (s) { push(li, sec, s); });
          });
          return;
        }
        cut(say(textOf(el))).forEach(function (s) { push(el, sec, s); });
      }
      function build() {
        chunks = [];
        var h1 = article.querySelector('h1');
        var intro = article.querySelector('.topic-intro');
        if (h1) push(h1, null, say(h1.textContent));
        if (intro) cut(say(textOf(intro))).forEach(function (s) { push(intro, null, s); });
        secs.forEach(function (d, n) {
          var sum = d.querySelector('summary');
          var title = d.querySelector('.sec-title');
          push(sum, d, WORD + ' ' + (n + 1) + '. ' + say(title ? title.textContent : ''));
          blocksOf(d.querySelector('.sec-body')).forEach(function (el) { addBlock(el, d); });
        });
      }

      /* ---- following along on screen ---- */

      function openSec(d) { if (d && !d.open) opt.open(d); }
      function mark(el) {
        if (markEl === el) return;
        if (markEl) markEl.classList.remove('speaking');
        markEl = el;
        if (markEl) markEl.classList.add('speaking');
      }
      function follow(el) {
        if (!el || Date.now() < followUntil) return;   // the reader just scrolled; leave them alone
        var r = el.getBoundingClientRect();
        if (r.top > 120 && r.bottom < window.innerHeight - 150) return;
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      function paintWhere() {
        var c = chunks[idx];
        var n = c && c.sec ? secs.indexOf(c.sec) + 1 : 0;
        whereEl.textContent = n ? WORD + ' ' + n + ' of ' + secs.length : 'Intro';
      }
      function paintRate() {
        rateEl.value = rate;
        rateVal.textContent = rate.toFixed(1) + '×';
      }

      /* ---- where we got to, per topic ---- */

      function remember() {
        var c = chunks[idx], n = c && c.sec ? secs.indexOf(c.sec) : -1;
        if (n === markSec) return;              // only write when the section changes
        markSec = n;
        var at = load(LS_LISTEN_AT, {});
        at[id] = idx;
        save(LS_LISTEN_AT, at);
      }
      function forget() {
        var at = load(LS_LISTEN_AT, {});
        delete at[id];
        save(LS_LISTEN_AT, at);
        markSec = -1;
      }
      function savedIdx() {
        var at = load(LS_LISTEN_AT, {})[id];
        return (typeof at === 'number' && at > 0 && at < chunks.length) ? at : 0;
      }

      /* ---- voices ---- */

      function voiceById(vid) {
        for (var i = 0; i < voices.length; i++) {
          if ((voices[i].voiceURI || voices[i].name) === vid) return voices[i];
        }
        return null;
      }
      /* macOS ships a pile of novelty voices (Bubbles, Zarvox, Bad News). They
         stay in the list, at the bottom, but are never picked for you. */
      var JOKE = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|junior|organ|pipe organ|princess|superstar|trinoids|whisper|wobble|zarvox|grandma|grandpa|eddy|flo|reed|rocko|sandy|shelley|kathy|ralph|fred|bruce|agnes|victoria)\b/i;
      var PLAIN = /^(samantha|daniel|karen|moira|tessa|rishi|alex|ava|allison|susan|tom|serena|fiona|nicky|aaron|zoe|evan|joelle|nathan|noelle)\b/i;
      var TIER = ['novelty', '', '', 'online', 'enhanced', 'natural'];

      /* How human a voice is likely to sound. It goes on the name the engine
         reports, so it is a guess, but a reliable one. */
      function isEn(v) { return /^en/i.test(v.lang) ? 1 : 0; }
      function grade(v) {
        var n = v.name || '';
        if (/natural|neural/i.test(n)) return 5;      // Edge's free neural voices
        if (/premium|enhanced/i.test(n)) return 4;    // the macOS extra downloads
        if (/^google/i.test(n)) return 3;             // Chrome's online voices
        if (PLAIN.test(n)) return 2;                  // the decent built-in ones
        if (JOKE.test(n)) return 0;
        return 1;
      }
      function fillVoices() {
        var allV = synth.getVoices() || [];
        if (!allV.length) return;
        /* English and Hindi both, because the topics are Hinglish: an English
           voice mangles the Hindi and a Hindi one mangles "PostgreSQL", so the
           reader picks whichever they can live with. English still wins ties,
           since most of what is on the page is English technical vocabulary. */
        var useful = allV.filter(function (v) { return /^(en|hi)/i.test(v.lang); });
        voices = (useful.length ? useful : allV).slice().sort(function (a, b) {
          return grade(b) - grade(a) || isEn(b) - isEn(a) || a.name.localeCompare(b.name);
        });
        voiceSel.textContent = '';
        voices.forEach(function (v) {
          var o = document.createElement('option');
          var tier = TIER[grade(v)];
          o.value = v.voiceURI || v.name;
          o.textContent = v.name.replace(/\s*\(.*\)$/, '').replace(/^(Microsoft|Google)\s+/, '') +
            (isEn(v) ? '' : ' · Hindi') + (tier ? ' · ' + tier : '');
          voiceSel.appendChild(o);
        });
        if (!voiceById(voiceId)) {
          // the best there is, and never a novelty voice unless nothing else exists
          var ok = voices.filter(function (v) { return grade(v) >= 2; });
          var best = ok.filter(isEn)[0] || ok[0] || voices[0];
          voiceId = best ? (best.voiceURI || best.name) : '';
        }
        voiceSel.value = voiceId;
      }
      fillVoices();
      // Chrome fills the list asynchronously, so it is usually empty on the first ask
      if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', fillVoices);
      else synth.onvoiceschanged = fillVoices;

      /* ---- playing ---- */

      function speakAt(i) {
        if (i < 0) i = 0;
        if (i >= chunks.length) return finishAll();
        var mine = ++gen;
        idx = i;
        remember();
        var c = chunks[i];
        openSec(c.sec);
        mark(c.el);
        follow(c.el);
        paintWhere();
        var u = new SpeechSynthesisUtterance(c.text);
        u.rate = rate;
        var v = voiceById(voiceId);
        if (v) { u.voice = v; u.lang = v.lang; }
        u.onend = function () {
          if (mine !== gen || !playing || held) return;
          speakAt(idx + 1);
        };
        u.onerror = function (e) {
          if (mine !== gen || !playing || held) return;
          if (e && (e.error === 'interrupted' || e.error === 'canceled')) return;
          speakAt(idx + 1);              // one bad sentence should not end the session
        };
        utterAt = Date.now();
        synth.speak(u);
      }
      function start(from) {
        if (!chunks.length) build();
        if (!chunks.length) return;
        // listening and auto scroll would both be moving the page
        var ss = $('scrollStop');
        if (ss && root.hasAttribute('data-autoscroll')) ss.click();
        playing = true;
        held = false;
        root.setAttribute('data-listen', 'on');
        listenBtn.setAttribute('aria-pressed', 'true');
        toggleBtn.setAttribute('aria-label', 'Pause');
        gen++;
        synth.cancel();
        speakAt(typeof from === 'number' ? from : savedIdx());
      }
      /* pause() is unreliable on Android and iOS, so holding drops the current
         sentence and playing starts it again. One sentence repeated is a far
         smaller annoyance than a pause that never resumes. */
      function hold() {
        held = true;
        gen++;
        synth.cancel();
        root.setAttribute('data-listen', 'hold');
        toggleBtn.setAttribute('aria-label', 'Play');
      }
      function unhold() {
        held = false;
        root.setAttribute('data-listen', 'on');
        toggleBtn.setAttribute('aria-label', 'Pause');
        speakAt(idx < 0 ? 0 : idx);
      }
      function stop() {
        playing = false;
        held = false;
        gen++;
        synth.cancel();
        root.removeAttribute('data-listen');
        listenBtn.setAttribute('aria-pressed', 'false');
        mark(null);
      }
      function finishAll() { stop(); forget(); }

      function secStart(sec) {
        for (var i = 0; i < chunks.length; i++) if (chunks[i].sec === sec) return i;
        return 0;
      }
      /* Back goes to the top of the section you are in, unless you are already
         there, in which case it goes to the one before. Same as any music player. */
      function jump(dir) {
        var c = chunks[idx] || chunks[0];
        if (!c) return;
        var cur = c.sec ? secs.indexOf(c.sec) : -1, target;
        if (dir < 0) {
          var top = c.sec ? secStart(c.sec) : 0;
          target = idx > top + 1 ? top : (cur <= 0 ? 0 : secStart(secs[cur - 1]));
        } else {
          if (cur + 1 >= secs.length) return finishAll();
          target = secStart(secs[cur + 1]);
        }
        gen++;
        synth.cancel();
        held = false;
        root.setAttribute('data-listen', 'on');
        toggleBtn.setAttribute('aria-label', 'Pause');
        speakAt(target);
      }

      /* ---- wiring ---- */

      paintRate();
      listenBtn.addEventListener('click', function () { if (playing) stop(); else start(); });
      toggleBtn.addEventListener('click', function () {
        if (!playing) return start();
        if (held) unhold(); else hold();
      });
      stopBtn.addEventListener('click', function () { stop(); });
      prevBtn.addEventListener('click', function () { jump(-1); });
      nextBtn.addEventListener('click', function () { jump(1); });

      /* A new speed only reaches the engine on the next sentence, so the current
         one is restarted at the new speed. */
      rateEl.addEventListener('input', function () {
        rate = Number(rateEl.value);
        paintRate();
        saveCfg();
      });
      rateEl.addEventListener('change', function () {
        if (playing && !held) { gen++; synth.cancel(); speakAt(idx); }
      });
      voiceSel.addEventListener('change', function () {
        voiceId = voiceSel.value;
        saveCfg();
        if (playing && !held) { gen++; synth.cancel(); speakAt(idx); }
      });

      // turning auto scroll on while listening stops the listening instead
      var sBtn = $('scrollBtn');
      if (sBtn) sBtn.addEventListener('click', function () {
        if (playing && root.hasAttribute('data-autoscroll')) stop();
      });

      // scrolling by hand means "I want to look at something": stop following for a bit
      ['wheel', 'touchmove'].forEach(function (type) {
        window.addEventListener(type, function () {
          if (playing) followUntil = Date.now() + 6000;
        }, { passive: true });
      });

      document.addEventListener('keydown', function (e) {
        var t = e.target;
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
        if (e.key === 'l' || e.key === 'L') { if (playing) stop(); else start(); }
        else if (e.key === 'Escape' && playing) stop();
      });

      /* Chrome stops a single utterance after about 15 seconds. Sentences are
         short enough that it almost never bites; this catches the long ones. */
      setInterval(function () {
        if (!playing || held || !synth.speaking) return;
        if (Date.now() - utterAt < 10000) return;
        synth.pause();
        synth.resume();
      }, 4000);

      // the engine lives outside the page, so it keeps talking unless we stop it
      window.addEventListener('pagehide', function () { synth.cancel(); });
      window.addEventListener('beforeunload', function () { synth.cancel(); });
    })();
  }


  /* ---------- interactive diagrams ----------
     The diagrams are hand-written SVG inside the topic files and they stay
     that way: nothing here changes the markup. It works out which arrow
     touches which box from the coordinates already in the file, then lets the
     reader hover a box to see only what it connects to, or walk the flow one
     connection at a time. A diagram too small to be confusing is left alone,
     and with no JavaScript it is exactly the picture it always was. */
  /* ---------- Stepped diagrams ----------
     An algorithm is a process, and one still picture of it is a poor
     substitute. A diagram marked data-steps holds a <g class="step"> per
     moment; this shows one at a time with a player, so the reader watches the
     thing happen instead of reading a caption about it.

     With no JavaScript the CSS shows only the first step, and the <svg>'s
     aria-label still describes the whole sequence, so nothing is lost that
     was not already a picture. */
  function setupSteps(root) {
    all('.diagram[data-steps]', root || document).forEach(function (wrap) {
      if (wrap.hasAttribute('data-steps-on')) return;
      var steps = all('.step', wrap);
      if (steps.length < 2) return;
      wrap.setAttribute('data-steps-on', '');

      var at = 0, timer = null;
      var labels = steps.map(function (g) { return g.getAttribute('data-label') || ''; });

      var bar = document.createElement('div');
      bar.className = 'dia-bar';
      var play = document.createElement('button');
      var prev = document.createElement('button');
      var where = document.createElement('span');
      var next = document.createElement('button');
      var note = document.createElement('span');
      play.type = prev.type = next.type = 'button';
      prev.className = next.className = 'dia-btn';
      play.className = 'dia-btn dia-play';
      where.className = 'dia-where';
      note.className = 'dia-tip dia-step-note';
      prev.textContent = '\u2039'; next.textContent = '\u203a';
      prev.setAttribute('aria-label', 'Previous step');
      next.setAttribute('aria-label', 'Next step');
      bar.appendChild(play); bar.appendChild(prev); bar.appendChild(where);
      bar.appendChild(next); bar.appendChild(note);
      wrap.appendChild(bar);

      function paint() {
        /* "inline", not "": clearing the inline style hands the element back
           to the CSS rule that hides every frame after the first, and the
           diagram goes blank from step two onward. */
        steps.forEach(function (g, i) { g.style.display = i === at ? 'inline' : 'none'; });
        where.textContent = 'Step ' + (at + 1) + ' of ' + steps.length;
        note.textContent = labels[at];
        play.textContent = timer ? '\u275a\u275a' : '\u25b6';
        play.setAttribute('aria-label', timer ? 'Pause' : 'Play the steps');
      }
      function go(d) {
        at = (at + d + steps.length) % steps.length;
        paint();
      }
      function stop() { if (timer) { clearInterval(timer); timer = null; } paint(); }
      function start() {
        if (timer) return stop();
        /* from the top if it is sitting on the last step */
        if (at === steps.length - 1) at = -1;
        timer = setInterval(function () {
          if (at === steps.length - 1) { stop(); return; }
          go(1);
        }, 1100);
        go(1);
      }

      play.addEventListener('click', start);
      prev.addEventListener('click', function () { stop(); go(-1); });
      next.addEventListener('click', function () { stop(); go(1); });
      /* arrow keys once the player has focus, and never while a field is typed in */
      wrap.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft') { stop(); go(-1); e.preventDefault(); }
        else if (e.key === 'ArrowRight') { stop(); go(1); e.preventDefault(); }
      });
      /* stop when it scrolls out of sight, so a page of players is not all running */
      if (window.IntersectionObserver) {
        new IntersectionObserver(function (es) {
          es.forEach(function (en) { if (!en.isIntersecting && timer) stop(); });
        }, { threshold: 0 }).observe(wrap);
      }
      paint();
    });
  }

  function setupDiagrams(root) {
    var TOUCH = 34;        // how close an arrow end has to be to count as touching a box
    var INBOX = 8;         // a label this close to a box belongs to it
    var NEARLINE = 46;     // a loose label this close to an arrow belongs to that arrow

    function num(el, a) { return parseFloat(el.getAttribute(a)) || 0; }
    function geomOf(el) {
      if (el.tagName.toLowerCase() === 'circle') {
        var r = num(el, 'r');
        return { x: num(el, 'cx') - r, y: num(el, 'cy') - r, w: 2 * r, h: 2 * r };
      }
      return { x: num(el, 'x'), y: num(el, 'y'), w: num(el, 'width'), h: num(el, 'height') };
    }
    /* Both ends of a connector, straight from the attributes. For a path the
       first and last pair of numbers in "d" are its start and finish, which
       holds for the M/L/C/Q shapes these diagrams use. */
    function endsOf(el) {
      if (el.tagName.toLowerCase() === 'line') {
        return [[num(el, 'x1'), num(el, 'y1')], [num(el, 'x2'), num(el, 'y2')]];
      }
      var n = (el.getAttribute('d') || '').match(/-?\d*\.?\d+/g);
      if (!n || n.length < 4) return null;
      return [[+n[0], +n[1]], [+n[n.length - 2], +n[n.length - 1]]];
    }
    function gap(p, g) {
      var dx = Math.max(g.x - p[0], 0, p[0] - (g.x + g.w));
      var dy = Math.max(g.y - p[1], 0, p[1] - (g.y + g.h));
      return Math.sqrt(dx * dx + dy * dy);
    }
    function nearestBox(p, boxes, limit) {
      var best = -1, bd = limit;
      boxes.forEach(function (b, i) {
        var d = gap(p, b.geo);
        if (d <= bd) { bd = d; best = i; }
      });
      return best;
    }

    all('.diagram', root || document).forEach(function (wrap) {
      if (wrap.hasAttribute('data-dia')) return;
      /* a stepped diagram tells its own story; it gets setupSteps instead */
      if (wrap.hasAttribute('data-steps')) return;
      var svg = wrap.querySelector('svg');
      if (!svg) return;

      var boxes = all('rect.box, circle.box', svg).map(function (el) {
        return { el: el, geo: geomOf(el), conns: [] };
      });
      var rawConns = all('line.arr, path.arr', svg).filter(function (el) {
        return !(el.parentNode && el.parentNode.tagName &&
                 el.parentNode.tagName.toLowerCase() === 'defs');
      });
      if (boxes.length < 3 || rawConns.length < 2) return;

      // keep only the arrows that actually land on a box
      var conns = [];
      rawConns.forEach(function (el) {
        var e = endsOf(el);
        if (!e) return;
        var a = nearestBox(e[0], boxes, TOUCH), b = nearestBox(e[1], boxes, TOUCH);
        if (a < 0 && b < 0) return;
        conns.push({ el: el, a: a, b: b, mid: [(e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2] });
      });
      if (conns.length < 2) return;
      conns.forEach(function (c, i) {
        if (c.a >= 0) boxes[c.a].conns.push(i);
        if (c.b >= 0 && c.b !== c.a) boxes[c.b].conns.push(i);
      });
      // if the geometry did not resolve into a real little network, leave it alone
      if (boxes.filter(function (b) { return b.conns.length; }).length < 3) return;

      /* Every label belongs to the box it sits in, or failing that to the
         arrow it sits beside. A caption that belongs to neither is part of the
         diagram as a whole and never dims, so the picture still reads. */
      var texts = all('text', svg).map(function (el) {
        var p = [num(el, 'x'), num(el, 'y')];
        var box = nearestBox(p, boxes, INBOX);
        var conn = -1;
        if (box < 0) {
          var bd = NEARLINE;
          conns.forEach(function (c, i) {
            var d = Math.sqrt(Math.pow(c.mid[0] - p[0], 2) + Math.pow(c.mid[1] - p[1], 2));
            if (d <= bd) { bd = d; conn = i; }
          });
        }
        return { el: el, box: box, conn: conn };
      });

      var stepAt = -1, pinned = -1;

      function flag(el, on) {
        if (on) el.classList.remove('dia-dim'); else el.classList.add('dia-dim');
      }
      function lit(el, on) {
        if (on) el.classList.add('dia-lit'); else el.classList.remove('dia-lit');
      }
      function show(keepBoxes, keepConns) {
        var kb = {}, kc = {};
        keepBoxes.forEach(function (i) { if (i >= 0) kb[i] = 1; });
        keepConns.forEach(function (i) { if (i >= 0) kc[i] = 1; });
        boxes.forEach(function (b, i) { flag(b.el, kb[i]); });
        conns.forEach(function (c, i) { flag(c.el, kc[i]); });
        texts.forEach(function (t) {
          flag(t.el, t.box >= 0 ? kb[t.box] : (t.conn >= 0 ? kc[t.conn] : 1));
        });
        wrap.setAttribute('data-dia-on', '');
      }
      function clear() {
        boxes.forEach(function (b) { flag(b.el, 1); lit(b.el, 0); });
        conns.forEach(function (c) { flag(c.el, 1); lit(c.el, 0); });
        texts.forEach(function (t) { flag(t.el, 1); });
        wrap.removeAttribute('data-dia-on');
      }
      function focusBox(i) {
        var kb = [i], kc = [];
        boxes[i].conns.forEach(function (ci) {
          kc.push(ci);
          kb.push(conns[ci].a, conns[ci].b);
        });
        clear();
        show(kb, kc);
        lit(boxes[i].el, 1);
      }
      function showStep(n) {
        var c = conns[n];
        clear();
        show([c.a, c.b], [n]);
        lit(c.el, 1);
      }

      // controls
      var bar = document.createElement('div');
      bar.className = 'dia-bar';
      var prev = document.createElement('button');
      var where = document.createElement('span');
      var next = document.createElement('button');
      var reset = document.createElement('button');
      var tip = document.createElement('span');
      prev.type = next.type = reset.type = 'button';
      prev.className = next.className = 'dia-btn';
      reset.className = 'dia-btn dia-reset';
      where.className = 'dia-where';
      tip.className = 'dia-tip';
      prev.textContent = '‹'; next.textContent = '›';
      prev.setAttribute('aria-label', 'Previous connection');
      next.setAttribute('aria-label', 'Next connection');
      reset.textContent = 'Show all';
      tip.textContent = 'hover a box to see what it touches';
      bar.appendChild(prev); bar.appendChild(where); bar.appendChild(next);
      bar.appendChild(reset); bar.appendChild(tip);
      wrap.appendChild(bar);

      function paintBar() {
        where.textContent = stepAt < 0 ? 'Step the flow'
          : 'Step ' + (stepAt + 1) + ' of ' + conns.length;
        reset.disabled = stepAt < 0 && pinned < 0;
      }
      function goStep(d) {
        pinned = -1;
        stepAt = stepAt < 0 ? (d > 0 ? 0 : conns.length - 1)
                            : (stepAt + d + conns.length) % conns.length;
        showStep(stepAt);
        paintBar();
      }
      prev.addEventListener('click', function () { goStep(-1); });
      next.addEventListener('click', function () { goStep(1); });
      reset.addEventListener('click', function () {
        stepAt = -1; pinned = -1; clear(); paintBar();
      });

      boxes.forEach(function (b, i) {
        b.el.addEventListener('mouseenter', function () {
          if (stepAt < 0 && pinned < 0) focusBox(i);
        });
        b.el.addEventListener('mouseleave', function () {
          if (stepAt < 0 && pinned < 0) clear();
        });
        // a tap has no hover, so it pins instead
        b.el.addEventListener('click', function (e) {
          e.stopPropagation();
          stepAt = -1;
          if (pinned === i) { pinned = -1; clear(); } else { pinned = i; focusBox(i); }
          paintBar();
        });
      });
      svg.addEventListener('click', function () {
        if (pinned >= 0) { pinned = -1; clear(); paintBar(); }
      });

      wrap.setAttribute('data-dia', '');
      paintBar();
    });
  }

  var page = document.body.getAttribute('data-page');

  /* =================== TAGS ===================
       The tags page is the cross-track way in. Tracks say what to read next;
       tags say "everything that touches Netflix", and that answer is usually
       spread over three tracks. Picking more than one tag narrows to the
       topics carrying all of them, so Netflix + Caching is a short list. */
  if (page === 'tags') {
    var tgCards = all('#tagResults .topic-card');
    var tgEls = all('.tag-pick');
    var tgFilter = $('tagFilter');
    var tgClear = $('tagClear');
    var tgHead = $('tagHead');
    var tgNoTag = $('noTag');
    var tgNoTopic = $('noTagTopic');
    var tgPicked = [];

    function tgLabel(id) {
      var el = document.querySelector('.tag-pick[data-tag="' + id + '"]');
      return el ? el.firstChild.textContent : id;
    }
    function tgRead() {
      var m = /^#t-(.+)$/.exec(location.hash || '');
      tgPicked = m ? decodeURIComponent(m[1]).split('+').filter(Boolean) : [];
      // drop a tag the site no longer has, so an old link still works
      tgPicked = tgPicked.filter(function (id) { return document.querySelector('.tag-pick[data-tag="' + id + '"]'); });
    }
    function tgWrite() {
      var url = tgPicked.length ? '#t-' + tgPicked.join('+') : location.pathname + location.search;
      try { history.replaceState(null, '', url); }
      catch (e) { location.hash = tgPicked.length ? 't-' + tgPicked.join('+') : ''; }
    }

    function tgApply() {
      var q = tgFilter ? tgFilter.value.trim().toLowerCase() : '';
      var tagsShown = 0;
      tgEls.forEach(function (el) {
        var on = tgPicked.indexOf(el.getAttribute('data-tag')) >= 0;
        el.setAttribute('aria-pressed', String(on));
        el.hidden = !(on || !q || el.getAttribute('data-label').indexOf(q) >= 0);
        if (!el.hidden) tagsShown++;
      });
      all('.tag-group').forEach(function (g) {
        g.hidden = !all('.tag-pick', g).some(function (el) { return !el.hidden; });
      });
      if (tgNoTag) tgNoTag.hidden = tagsShown > 0;
      if (tgClear) tgClear.hidden = !tgPicked.length;

      var shown = 0;
      tgCards.forEach(function (c) {
        var own = (c.getAttribute('data-tags') || '').split(' ');
        var ok = tgPicked.every(function (id) { return own.indexOf(id) >= 0; });
        c.hidden = !ok;
        if (ok) shown++;
      });
      var names = tgPicked.map(tgLabel);
      if (tgHead) tgHead.textContent = tgPicked.length
        ? shown + (shown === 1 ? ' topic' : ' topics') + ' tagged ' + names.join(' + ')
        : 'All ' + tgCards.length + ' topics';
      if (tgNoTopic) {
        tgNoTopic.hidden = shown > 0;
        tgNoTopic.textContent = 'No topic carries all of ' + names.join(' + ') + '. Try one tag at a time.';
      }
    }

    tgEls.forEach(function (el) {
      el.addEventListener('click', function (e) {
        e.preventDefault();
        var id = el.getAttribute('data-tag');
        var at = tgPicked.indexOf(id);
        if (at >= 0) tgPicked.splice(at, 1); else tgPicked.push(id);
        tgWrite();
        tgApply();
      });
    });
    if (tgFilter) {
      tgFilter.addEventListener('input', tgApply);
      tgFilter.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { tgFilter.value = ''; tgApply(); }
      });
    }
    if (tgClear) tgClear.addEventListener('click', function () {
      tgPicked = [];
      tgWrite();
      tgApply();
    });
    window.addEventListener('hashchange', function () { tgRead(); tgApply(); });

    tgCards.forEach(function (c) {
      var sel = c.querySelector('select');
      if (sel) sel.addEventListener('change', function () { setStatus(c.getAttribute('data-id'), sel.value); });
    });
    painters.push(function () {
      tgCards.forEach(function (c) {
        var sel = c.querySelector('select');
        if (sel) sel.value = statusOf(c.getAttribute('data-id'));
      });
    });

    tgRead();
    tgApply();
  }

  /* =================== HOME =================== */
  if (page === 'home') {
    var docRoot = document.documentElement;
    var cards = all('.topic-card');
    var tracks = all('.track');
    var search = $('search');
    var filter = 'all';
    var selected = null;   // the track whose topics are showing, or null for the tiles
    var index = {};
    prepIndex();
    (window.HUB_INDEX || []).forEach(function (t) { index[t.id] = t; });
    function isDone(c) { return statusOf(c.getAttribute('data-id')) === 'done'; }

    var last = load(LS_LAST, null);
    var cont = $('continue');
    if (cont && last && last.id && index[last.id]) {
      cont.href = 'topics/' + last.id + '.html';
      cont.textContent = 'Continue: ' + index[last.id].title + ' →';
      cont.hidden = false;
    }

    /* The home page shows only the track tiles. Picking a track (#t-<id>) shows its topics. */
    function route() {
      var m = /^#t-(.+)$/.exec(location.hash || '');
      var target = m ? document.getElementById('track-' + m[1]) : null;
      selected = target && target.classList.contains('track') ? target : null;
      if (selected) docRoot.setAttribute('data-home', 'list'); else docRoot.removeAttribute('data-home');
      tracks.forEach(function (tr) { tr.classList.toggle('is-selected', tr === selected); });
      all('.track-nav a').forEach(function (a) {
        if (selected && a.getAttribute('href') === '#t-' + selected.id.replace(/^track-/, '')) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
      if (search) search.value = '';
      paint();
      // start at the top of the list, not wherever the browser jumped to
      if (selected) window.scrollTo({ top: 0, behavior: 'instant' });
    }
    var allLink = $('allTracks');
    if (allLink) allLink.addEventListener('click', function (e) {
      e.preventDefault();
      try { history.pushState(null, '', location.pathname + location.search); } catch (err) { location.hash = ''; }
      route();
      window.scrollTo(0, 0);
    });
    window.addEventListener('hashchange', route);
    window.addEventListener('popstate', route);

    /* tiles and track headers: how much of each track is done */
    painters.push(function () {
      cards.forEach(function (c) { c.querySelector('select').value = statusOf(c.getAttribute('data-id')); });
      all('.track-tile[data-track]').forEach(function (tile) {
        var sec = document.getElementById('track-' + tile.getAttribute('data-track'));
        var inside = sec ? all('.topic-card', sec) : [];
        if (!inside.length) return;
        var d = inside.filter(isDone).length;
        tile.querySelector('.tile-bar span').style.width = (d / inside.length * 100) + '%';
        tile.querySelector('.tile-done').textContent = d + ' of ' + inside.length + ' completed';
      });
      tracks.forEach(function (tr) {
        var inside = all('.topic-card', tr);
        var cnt = tr.querySelector('.track-count');
        if (!cnt || !inside.length) return;
        var d = inside.filter(isDone).length;
        cnt.textContent = inside.length + (inside.length === 1 ? ' topic' : ' topics') + (d ? ' · ' + d + ' completed' : '');
      });
    });

    /* the topics of the picked track: progress, status filter, text filter */
    painters.push(function () {
      var nm = $('noMatch');
      if (!search) return;
      var inside = selected ? all('.topic-card', selected) : [];
      var total = inside.length;
      all('.controls, .progress-row').forEach(function (x) { x.hidden = !total; });
      if (!total) { nm.hidden = true; return; }

      var done = 0, prog = 0;
      inside.forEach(function (c) {
        var s = statusOf(c.getAttribute('data-id'));
        if (s === 'done') done++; else if (s === 'progress') prog++;
      });
      $('barDone').style.width = (done / total * 100) + '%';
      $('barProg').style.width = (prog / total * 100) + '%';
      $('progressText').textContent = done + ' of ' + total + ' completed, ' + prog + ' in progress';

      var q = search.value.trim().toLowerCase();
      var shown = 0;
      inside.forEach(function (c) {
        var id = c.getAttribute('data-id');
        var hitsEl = c.querySelector('.hits');
        hitsEl.hidden = true; hitsEl.textContent = '';
        var ok = filter === 'all' || statusOf(id) === filter;
        if (ok && q) {
          var hits = ((index[id] || {}).sections || []).filter(function (s) { return s._text.indexOf(q) >= 0; });
          ok = c.getAttribute('data-text').indexOf(q) >= 0 || hits.length > 0;
          if (hits.length) {
            hitsEl.append('Found in:');
            hits.slice(0, 4).forEach(function (s) {
              var a = document.createElement('a');
              a.href = 'topics/' + id + '.html#s-' + s.key;
              a.textContent = s.label;
              hitsEl.appendChild(a);
            });
            if (hits.length > 4) hitsEl.append('+' + (hits.length - 4) + ' more');
            hitsEl.hidden = false;
          }
        }
        c.hidden = !ok;
        if (ok) shown++;
      });
      nm.hidden = shown > 0;
      if (!shown) nm.textContent = q
        ? 'No topics here match “' + search.value.trim() + '”. Try another word, or use the search box at the top to look in every track.'
        : 'No topics with this status in this track yet.';
    });

    /* grid / list view */
    var viewBtns = all('.view-btn');
    function setView(v) {
      if (v === 'list') docRoot.setAttribute('data-view', 'list');
      else docRoot.removeAttribute('data-view');
      viewBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === v)); });
    }
    viewBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-view');
        setView(v);
        try { localStorage.setItem(LS_VIEW, v); } catch (e) {}
      });
    });
    setView(docRoot.getAttribute('data-view') === 'list' ? 'list' : 'grid');

    if (search) {
      search.addEventListener('input', paint);
      all('.chip').forEach(function (chip) {
        chip.addEventListener('click', function () {
          filter = chip.getAttribute('data-filter');
          all('.chip').forEach(function (x) { x.setAttribute('aria-pressed', String(x === chip)); });
          paint();
        });
      });
      cards.forEach(function (c) {
        var sel = c.querySelector('select');
        sel.addEventListener('change', function () { setStatus(c.getAttribute('data-id'), sel.value); });
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && e.target === search) { search.value = ''; paint(); }
      });
    }
    route();
  }

  /* =================== TOPIC =================== */
  if (page === 'topic') {
    var id = document.body.getAttribute('data-topic');
    var article = $('article');
    var secs = all('details.sec', article);
    var statusBtns = all('.status-btn', article);
    var finish = $('finishBtn');

    save(LS_LAST, { id: id });

    statusBtns.forEach(function (b) {
      b.addEventListener('click', function () { setStatus(id, b.getAttribute('data-s')); });
    });
    finish.addEventListener('click', function () {
      setStatus(id, statusOf(id) === 'done' ? 'progress' : 'done');
    });
    painters.push(function () {
      var s = statusOf(id);
      statusBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-s') === s)); });
      finish.setAttribute('aria-pressed', String(s === 'done'));
      finish.textContent = s === 'done' ? '✓ ' + LABEL.done : 'Mark as completed';
    });

    /* Folded sections open by themselves as the reader scrolls to them.
       A section the reader folded by hand stays folded until they open it again. */
    var closedByHand = {};
    var autoPausedUntil = 0;    // set while a jump to a section is still scrolling
    var scrolled = false;
    var lastY = window.scrollY;
    function pauseAuto() { autoPausedUntil = Date.now() + 2000; }
    function resumeAuto() { autoPausedUntil = 0; }
    function autoOpen() {
      var y = window.scrollY, dy = y - lastY;
      lastY = y;
      if (!dy || Date.now() < autoPausedUntil) return;
      var d, r, n;
      if (dy > 0) {
        // Scrolling down. A folded section whose title is on screen, or about to come up from
        // below, opens downwards. Nothing above it moves. Measured one at a time, in page
        // order, because opening one pushes the next ones down and out of range.
        for (n = 0; n < secs.length; n++) {
          d = secs[n];
          if (d.open || closedByHand[d.id]) continue;
          r = d.getBoundingClientRect();
          if (r.top >= -5 && r.top < window.innerHeight + 120) {
            d.classList.add('auto-open');
            d.open = true;
          }
        }
      } else {
        // Scrolling up. A folded section just above the screen, or in its upper part, opens
        // upwards: the page is moved by the height it gained, so what the reader is looking at
        // stays where it is and they scroll up into the end of that section, as on a page that
        // was never folded. Bottom-most first, so only the nearest one opens.
        for (n = secs.length - 1; n >= 0; n--) {
          d = secs[n];
          if (d.open || closedByHand[d.id]) continue;
          r = d.getBoundingClientRect();
          if (r.bottom > -150 && r.top < window.innerHeight * 0.6) {
            d.classList.add('auto-open');
            d.open = true;
            window.scrollBy({ top: d.getBoundingClientRect().height - r.height, left: 0, behavior: 'instant' });
            lastY = window.scrollY;   // that move was ours, not the reader's
          }
        }
      }
    }
    secs.forEach(function (d) {
      d.querySelector('summary').addEventListener('click', function () {
        // the click toggles the section first; then we note what the reader chose
        setTimeout(function () {
          if (d.open) delete closedByHand[d.id]; else closedByHand[d.id] = true;
        }, 0);
      });
    });
    // any real input from the reader ends the pause straight away
    ['wheel', 'touchmove', 'keydown'].forEach(function (type) {
      window.addEventListener(type, resumeAuto, { passive: true });
    });
    window.addEventListener('scrollend', resumeAuto);

    all('[data-all]', article).forEach(function (b) {
      b.addEventListener('click', function () {
        var open = b.getAttribute('data-all') === 'open';
        secs.forEach(function (d) {
          d.open = open;
          if (open) delete closedByHand[d.id]; else closedByHand[d.id] = true;
        });
      });
    });

    /* jump to a section: open it first, then scroll */
    function goTo(hash, smooth) {
      var target = hash && document.getElementById(hash.slice(1));
      if (!target || target.tagName !== 'DETAILS') return false;
      target.open = true;
      delete closedByHand[target.id];
      pauseAuto();   // don't open the sections the jump passes over, or the target would move
      target.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
      return true;
    }
    all('#sideSecs a').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var hash = a.getAttribute('href');
        if (goTo(hash, true)) {
          e.preventDefault();
          try { history.replaceState(null, '', hash); } catch (err) {}
        }
      });
    });
    window.addEventListener('hashchange', function () { goTo(location.hash, false); });
    if (location.hash) goTo(location.hash, false);

    /* hide or show the sidebar (wide screens only; saved in the browser) */
    var sideBtn = $('sideBtn');
    if (sideBtn) (function () {
      var root = document.documentElement;
      function paintSide() {
        var off = root.getAttribute('data-side') === 'off';
        var label = off ? 'Show sidebar' : 'Hide sidebar';
        sideBtn.setAttribute('aria-expanded', String(!off));
        sideBtn.setAttribute('aria-label', label);
        sideBtn.title = label + ' ( [ )';
      }
      function setSide(off, keep) {
        // the text re-flows when the column changes width, so hold on to the block being read
        var mark = null, was = 0;
        if (keep && window.scrollY > 0) {
          var blocks = all('.sec-body > *, details.sec > summary', article);
          for (var i = 0; i < blocks.length; i++) {
            var r = blocks[i].getBoundingClientRect();
            if (r.height && r.bottom > 70) { mark = blocks[i]; was = r.top; break; }
          }
        }
        if (off) root.setAttribute('data-side', 'off'); else root.removeAttribute('data-side');
        paintSide();
        if (mark) {
          var moved = mark.getBoundingClientRect().top - was;
          if (Math.abs(moved) > 1) { pauseAuto(); window.scrollBy({ top: moved, behavior: 'instant' }); }
        }
      }
      function toggleSide() {
        var off = root.getAttribute('data-side') !== 'off';
        try { localStorage.setItem(LS_SIDEBAR, off ? '0' : '1'); } catch (e) {}
        setSide(off, true);
      }
      paintSide();
      sideBtn.addEventListener('click', toggleSide);
      document.addEventListener('keydown', function (e) {
        if (e.key !== '[' || e.metaKey || e.ctrlKey || e.altKey) return;
        var t = e.target;
        if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
        if (!sideBtn.offsetParent) return;   // narrow screen: there is no sidebar to toggle
        toggleSide();
      });
      window.addEventListener('storage', function (e) {
        if (e.key === LS_SIDEBAR) setSide(e.newValue === '0', false);
      });
    })();

    /* reading bar + highlight the section being read */
    var bar = $('readbar');
    var links = {};
    all('#sideSecs a').forEach(function (a) { links[a.getAttribute('href').slice(1)] = a; });
    var ticking = false;
    function onScroll() {
      ticking = false;
      if (scrolled) { scrolled = false; autoOpen(); }
      var max = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.width = (max > 0 ? Math.min(100, window.scrollY / max * 100) : 0) + '%';
      var current = null;
      secs.forEach(function (d) { if (d.getBoundingClientRect().top <= 140) current = d.id; });
      Object.keys(links).forEach(function (k) {
        if (k === current) links[k].setAttribute('aria-current', 'true');
        else links[k].removeAttribute('aria-current');
      });
    }
    function requestTick() { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }
    window.addEventListener('scroll', function () { scrolled = true; requestTick(); }, { passive: true });
    window.addEventListener('resize', requestTick);
    secs.forEach(function (d) { d.addEventListener('toggle', requestTick); });
    onScroll();

    /* language tabs on a code block that ships more than one language */
    setupCodeTabs(article);

    /* copy buttons on code blocks. A tab group gets one button, and it copies
       whichever tab is showing. */
    all('.sec-body pre', article).forEach(function (pre) {
      if (pre.closest && pre.closest('.code-tabs')) return;   // handled by the group
      addCopy(pre, pre);
    });

    setupListen({
      article: article, secs: secs, id: id, word: 'Section',
      open: function (d) {
        delete closedByHand[d.id];
        pauseAuto();              // don't let the jump drag other sections open
        d.open = true;
      }
    });

    /* =================== EDIT THIS TOPIC ===================
       For the author, not the reader. The page you are reading IS the topic
       file, so the quickest way to add the thing you just noticed was missing
       is to add it here and commit.

       The editor is fetched only when someone asks for it, so a reader never
       downloads it. The pencil shows up on its own once this browser has a
       publish key stored; without one you get in by pressing E or by putting
       ?edit on the address, the same way /add.html is reached by typing it. */
    (function () {
      var editBtn = $('editBtn');
      if (!editBtn) return;
      var hasKey = false;
      try { hasKey = !!localStorage.getItem('sd-hub-publish-key'); } catch (e) {}
      var asked = /(?:^|[?&])edit(?:=|&|$)/.test(location.search);
      if (hasKey || asked) editBtn.hidden = false;

      var mod = null, busy = false;

      /* editing with the page reading itself aloud, or creeping down the
         screen under you, is nobody's idea of a good time */
      function quiet() {
        var sb = $('scrollBtn');
        if (sb && sb.getAttribute('aria-pressed') === 'true') sb.click();
        var lb = $('listenBtn');
        if (lb && lb.getAttribute('aria-pressed') === 'true') lb.click();
      }

      /* the editor replaces a section's HTML as you type, so the diagrams,
         language tabs and copy buttons in it have to be built again */
      function render(root) {
        setupCodeTabs(root);
        all('pre', root).forEach(function (pre) {
          if (pre.closest && pre.closest('.code-tabs')) return;
          addCopy(pre, pre);
        });
        setupDiagrams(root);
        setupSteps(root);
      }

      function paintBtn(on) {
        editBtn.hidden = false;
        editBtn.setAttribute('aria-pressed', String(!!on));
        editBtn.title = (on ? 'Stop editing' : 'Edit this topic') + ' (E)';
        editBtn.setAttribute('aria-label', on ? 'Stop editing this topic' : 'Edit this topic');
      }

      function fail(err) {
        var msg = (err && err.message) ? err.message : String(err);
        var box = document.createElement('p');
        box.className = 'ed-load-error';
        box.textContent = 'Could not open the editor: ' + msg;
        article.insertBefore(box, article.firstChild);
        setTimeout(function () { box.remove(); }, 9000);
      }

      function toggle() {
        if (busy) return;
        if (mod && mod.isOpen()) { mod.close(); return; }
        busy = true;
        editBtn.disabled = true;
        var root = document.body.getAttribute('data-root') || '';
        var v = document.body.getAttribute('data-v') || '';
        import(root + 'assets/edit.js' + (v ? '?v=' + v : ''))
          .then(function (m) {
            mod = m;
            return m.open({
              id: id,
              trackId: document.body.getAttribute('data-track') || '',
              trackTitle: (article.querySelector('.back') || {}).textContent
                ? article.querySelector('.back').textContent.replace(/^\u2039\s*/, '') : '',
              minutes: (/(\d+) min read/.exec((article.querySelector('.eyebrow') || {}).textContent || '') || [, '1'])[1],
              root: root,
              article: article,
              render: render,
              quiet: quiet,
              onClose: function () { paintBtn(false); }
            });
          })
          .then(function () { paintBtn(true); })
          .catch(fail)
          .then(function () { busy = false; editBtn.disabled = false; });
      }

      editBtn.addEventListener('click', toggle);
      document.addEventListener('keydown', function (e) {
        if (e.key !== 'e' && e.key !== 'E') return;
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        var t = e.target;
        if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
        if (mod && mod.isOpen()) return;   // leave edit mode with the button, not a stray keypress
        e.preventDefault();
        toggle();
      });
      if (asked) toggle();
    })();

    /* =================== ROUGH WORK AND VIDEOS ===================
       A topic can carry two things that are not prose: a picture of the rough
       work you did while reading it, and a video worth watching beside it.
       Both live in content/attachments/<topic id>/ and are committed like
       everything else here, so they follow you to every device. This site is
       public, so they follow everyone else there too.

       The panel is the reader's half: the clip in the top bar, or I. The half
       underneath it -- adding things -- only appears for a browser that
       already holds a publish key, the same gate the pencil uses. */
    (function () {
      var panel = $('atPanel'), btn = $('atBtn');
      if (!panel || !btn) return;
      var root = document.body.getAttribute('data-root') || '';
      var nTag = $('atN'), emptyBox = $('atEmpty');
      var shotSec = $('atShots'), shotList = $('atShotList');
      var vidSec = $('atVids'), vidList = $('atVidList');
      var addBox = $('atAdd'), say = $('atSay'), drop = $('atDrop'), fileIn = $('atFile');
      var pend = $('atPend'), pendImg = $('atPendImg'), capIn = $('atCap');
      var saveBtn = $('atSave'), cancelBtn = $('atCancel');
      var urlIn = $('atUrl'), vidBtn = $('atAddVid');
      var pad = $('skPad');
      var count = parseInt(document.body.getAttribute('data-attach'), 10) || 0;

      var key = '';
      try { key = localStorage.getItem('sd-hub-publish-key') || ''; } catch (e) {}

      /* The key lives in one browser, so a laptop that has it says nothing
         about the iPad you are reading on. Putting ?key on the address is how
         you say "this is me" on a device that has never held it -- the same
         idea as the pencil's ?edit, and the only route a phone has, since
         pressing E needs a keyboard. ?key asks for the key and stops there;
         ?edit opens the whole editor as well, which is more than you want
         when all you came to do is unlock the sketchpad. */
      var mine = !!key || /(?:^|[?&])(key|edit)(?:=|&|$)/.test(location.search);

      /* a reader with nothing to look at never gets the button */
      if (count || mine) btn.hidden = false;
      if (addBox && mine) addBox.hidden = false;
      if (key) panel.classList.add('atp-mine');
      paintN();
      if (mine && !key) askForKey();

      /* ---- the key, on a device that has never had it ----
         Storing it is all this does; the endpoint is what decides whether it
         is right. We ask it first anyway, because being told now beats being
         told after you have drawn something. Where there is nothing to ask
         -- a local preview with no function behind it -- it is taken on
         trust, and a wrong key fails later the way it always did. */
      function askForKey() {
        var box = $('atKey'), input = $('atKeyIn'), go = $('atKeyGo'), note = $('atKeySay');
        if (!box || !input || !go) return;
        box.hidden = false;
        addBox.classList.add('atp-locked');
        /* ?key is typed on purpose and means one thing, so land with the
           field in front of you. Leaving it inside a drawer you have to know
           to open is the same as not being there: you arrive, nothing on the
           page has changed, and the feature looks missing all over again. */
        if (/(?:^|[?&])key(?:=|&|$)/.test(location.search)) {
          open(true);
          try { input.focus(); } catch (e) {}
        }
        function keep(v) {
          try { localStorage.setItem('sd-hub-publish-key', v); } catch (e) {}
          location.reload();
        }
        go.addEventListener('click', function () {
          var v = input.value.trim();
          if (!v) { input.focus(); return; }
          go.disabled = true;
          go.textContent = '…';
          note.hidden = true;
          var track = document.body.getAttribute('data-track') || '';
          fetch(root + 'api/publish?track=' + encodeURIComponent(track) + '&id=' + encodeURIComponent(id), {
            headers: { 'x-publish-key': v },
          }).then(function (r) {
            if (r.status === 401 || r.status === 403) {
              go.disabled = false;
              go.textContent = 'Unlock';
              note.hidden = false;
              note.className = 'atp-say bad';
              note.textContent = 'That key was not accepted.';
              input.select();
              return;
            }
            keep(v);
          }).catch(function () { keep(v); });
        });
        input.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); go.click(); }
        });
      }

      function paintN() {
        if (!nTag) return;
        nTag.hidden = !count;
        nTag.textContent = String(count);
      }

      /* ---- open and close ---- */
      var lastFocus = null;
      function open(on) {
        panel.hidden = !on;
        btn.setAttribute('aria-pressed', String(!!on));
        if (on) {
          lastFocus = document.activeElement;
          /* A hidden drawer has no layout, so loading="lazy" does not save a
             reader anything: browsers fetch the pictures anyway. Holding the
             address in data-src until the drawer is opened does. Nothing is
             lost with JavaScript off, because without it the drawer cannot be
             opened at all -- and the <a> around each picture is a real link
             to the full-size file either way. */
          all('img[data-src]', panel).forEach(function (im) {
            im.src = im.getAttribute('data-src');
            im.removeAttribute('data-src');
          });
          var first = panel.querySelector('button, a, input');
          if (first) first.focus();
        } else {
          stopAll();
          if (lastFocus && lastFocus.focus) lastFocus.focus();
          lastFocus = null;
        }
      }
      /* a video left playing behind a closed drawer is a voice from nowhere */
      function stopAll() {
        all('.atp iframe', document).forEach(function (f) {
          var card = f.closest('.ytcard');
          f.remove();
          if (card) card.insertBefore(playButton(card), card.firstChild);
        });
      }

      btn.addEventListener('click', function () { open(panel.hidden); });
      if ($('atClose')) $('atClose').addEventListener('click', function () { open(false); });
      document.addEventListener('keydown', function (e) {
        var t = e.target;
        var typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
        if (pad && !pad.hidden) return;   /* the sketchpad owns the keyboard while it is up */
        if (e.key === 'Escape' && !panel.hidden) { open(false); return; }
        if (e.key !== 'i' && e.key !== 'I') return;
        if (e.metaKey || e.ctrlKey || e.altKey || typing) return;
        if (btn.hidden) return;
        e.preventDefault();
        open(panel.hidden);
      });

      /* ---- the video, which is a card until you ask for it ----
         No iframe, no thumbnail, no cookie, no request to YouTube at all while
         you are only reading. Clicking play is the consent and the trigger at
         once, and it is also why a topic page with a video on it loads exactly
         as fast as one without. The embed is the nocookie host. */
      function playButton(card) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'ytplay';
        var cap = card.querySelector('.ytcap span');
        b.setAttribute('aria-label', 'Play ' + ((cap && cap.textContent) || 'this video'));
        b.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M8 5.200 18.500 12 8 18.800z" fill="currentColor"/></svg><span>Play</span>';
        return b;
      }
      document.addEventListener('click', function (e) {
        var hit = e.target && e.target.closest ? e.target.closest('.ytplay') : null;
        if (!hit) return;
        var card = hit.closest('.ytcard');
        if (!card) return;
        var vid = card.getAttribute('data-yt') || '';
        if (!/^[A-Za-z0-9_-]{11}$/.test(vid)) return;
        var at = parseInt(card.getAttribute('data-start'), 10) || 0;
        var f = document.createElement('iframe');
        f.src = 'https://www.youtube-nocookie.com/embed/' + vid + '?autoplay=1&rel=0' + (at ? '&start=' + at : '');
        var cap = card.querySelector('.ytcap span');
        f.title = (cap && cap.textContent) || 'YouTube video';
        f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
        f.setAttribute('allowfullscreen', '');
        f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
        hit.replaceWith(f);
      });

      if (!key) return;        /* everything below is the author's half */

      /* ---- talking to /api/publish ---- */
      function tell(msg, how) {
        say.hidden = !msg;
        say.textContent = msg || '';
        say.className = 'atp-say' + (how ? ' ' + how : '');
      }
      function post(payload) {
        return fetch(root + 'api/publish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-publish-key': key },
          body: JSON.stringify(payload),
        }).then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (j) {
            if (!r.ok) throw new Error((j.problems && j.problems.join('; ')) || j.error || ('The server said ' + r.status + '.'));
            return j;
          });
        });
      }
      /* It is committed, but the site you are looking at was built before the
         commit. Say so rather than letting a blank square look like a bug. */
      var SOON = ' It will be on the live site once Vercel has rebuilt, in a minute or so.';
      var GONE = ' It comes off the live site once Vercel has rebuilt, in a minute or so.';

      /* ---- a picture ----
         Shrunk here, in the browser, before it ever goes near the repo. A
         phone photo is 3-5 MB and git keeps every version of a binary for
         ever; 1600px of WebP is a tenth of that and still reads fine. */
      var pendingBlob = null;
      function shrink(f) {
        return new Promise(function (ok, no) {
          var img = new Image(), src = URL.createObjectURL(f);
          img.onload = function () {
            var w = img.naturalWidth, h = img.naturalHeight;
            var k = Math.min(1, 1600 / Math.max(w, h));
            var cv = document.createElement('canvas');
            cv.width = Math.max(1, Math.round(w * k));
            cv.height = Math.max(1, Math.round(h * k));
            cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
            URL.revokeObjectURL(src);
            cv.toBlob(function (b) {
              /* Safari only learnt to write WebP late; if it handed back
                 something else, ask for JPEG rather than ship a 2 MB PNG */
              if (b && b.type === 'image/webp') return ok(b);
              cv.toBlob(function (b2) { b2 ? ok(b2) : no(new Error('This browser could not re-encode that picture.')); }, 'image/jpeg', 0.85);
            }, 'image/webp', 0.82);
          };
          img.onerror = function () { URL.revokeObjectURL(src); no(new Error('That file is not a picture this browser can read.')); };
          img.src = src;
        });
      }
      function offer(f) {
        if (!f || !/^image\//.test(f.type)) { tell('That is not a picture.', 'bad'); return; }
        if (/svg/i.test(f.type)) { tell('SVG is not allowed here: it is a document that can carry a script, and it would be served from this site. Export it as PNG.', 'bad'); return; }
        tell('Shrinking it…');
        shrink(f).then(function (b) { pending(b, ''); }).catch(function (err) { tell(err.message, 'bad'); });
      }
      /* One picture waiting for a caption, whether it arrived from the camera
         roll, the clipboard or the sketchpad. Everything past this point --
         the preview, the caption, the Attach button, the commit -- is shared,
         which is why drawing on the page needed no new way to publish. */
      function pending(b, note) {
        if (pendImg.src) { try { URL.revokeObjectURL(pendImg.src); } catch (e) {} }
        pendingBlob = b;
        pendingBlob.ext = b.type === 'image/webp' ? 'webp' : 'jpg';
        pendImg.src = URL.createObjectURL(b);
        pend.hidden = false;
        drop.hidden = true;
        tell((note || '') + Math.round(b.size / 1024) + ' KB. Give it a caption.');
        capIn.focus();
      }
      function clearPend() {
        if (pendImg.src) { try { URL.revokeObjectURL(pendImg.src); } catch (e) {} }
        pendingBlob = null;
        pend.hidden = true;
        drop.hidden = false;
        capIn.value = '';
        pendImg.removeAttribute('src');
      }

      drop.addEventListener('click', function () { fileIn.click(); });
      drop.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileIn.click(); }
      });
      fileIn.addEventListener('change', function () { if (fileIn.files[0]) offer(fileIn.files[0]); fileIn.value = ''; });
      ['dragenter', 'dragover'].forEach(function (k) {
        drop.addEventListener(k, function (e) { e.preventDefault(); drop.classList.add('on'); });
      });
      ['dragleave', 'drop'].forEach(function (k) {
        drop.addEventListener(k, function (e) { e.preventDefault(); drop.classList.remove('on'); });
      });
      drop.addEventListener('drop', function (e) {
        if (e.dataTransfer && e.dataTransfer.files[0]) offer(e.dataTransfer.files[0]);
      });
      /* paste anywhere while the panel is open: the whole point of the feature
         is that the screenshot is already on your clipboard */
      document.addEventListener('paste', function (e) {
        if (panel.hidden || !e.clipboardData) return;
        var items = e.clipboardData.items || [];
        for (var i = 0; i < items.length; i++) {
          if (items[i].type && /^image\//.test(items[i].type)) {
            var f = items[i].getAsFile();
            if (f) { e.preventDefault(); offer(f); return; }
          }
        }
      });

      /* One picture, one caption, one commit -- including a drawing of
         several pages, which the pad hands over already stacked on a single
         sheet. Nothing here ever posts twice, so nothing here can leave half
         a drawing in the repo. */
      function dataOf(b) {
        return new Promise(function (ok, no) {
          var fr = new FileReader();
          fr.onload = function () { ok(String(fr.result).split(',')[1] || ''); };
          fr.onerror = function () { no(new Error('Could not read that picture.')); };
          fr.readAsDataURL(b);
        });
      }

      cancelBtn.addEventListener('click', function () { clearPend(); tell(''); });
      saveBtn.addEventListener('click', function () {
        if (!pendingBlob) return;
        var caption = capIn.value.trim();
        if (!caption) { tell('A caption, please: it is the file name as well as the label.', 'bad'); capIn.focus(); return; }
        var b = pendingBlob;
        saveBtn.disabled = true;
        tell('Committing…');
        dataOf(b).then(function (data) {
          return post({ kind: 'attachment', what: 'image', id: id, caption: caption, data: data });
        }).then(function (j) {
          addShot(j.file, j.caption, URL.createObjectURL(b));
          clearPend();
          tell('Attached.' + SOON, 'good');
        }).catch(function (err) {
          tell(err.message, 'bad');
        }).then(function () { saveBtn.disabled = false; });
      });

      /* ---- a video ---- */
      vidBtn.addEventListener('click', function () {
        var link = urlIn.value.trim();
        if (!link) { urlIn.focus(); return; }
        var caption = window.prompt('A caption for this video (optional):', '') || '';
        vidBtn.disabled = true;
        tell('Committing…');
        post({ kind: 'attachment', what: 'video', id: id, url: link, caption: caption.trim() })
          .then(function (j) {
            addVid(j.video);
            urlIn.value = '';
            tell('Added.' + SOON, 'good');
          })
          .catch(function (err) { tell(err.message, 'bad'); })
          .then(function () { vidBtn.disabled = false; });
      });

      /* ---- taking one away ----
         Two clicks, not one. The first turns the button into "Really?" and
         the second does it; it gives up on its own after four seconds, so a
         button left armed does not lie in wait. A picture is gone from the
         repo after this, and a video's line is out of videos.txt -- the bytes
         stay in the git history, but the attachment does not come back. */
      function killButton(kind) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'atkill';
        b.setAttribute('data-kill', kind);
        b.textContent = kind === 'video' ? 'Unlink' : 'Remove';
        return b;
      }
      var armed = null, armedAt = 0;
      function disarm() {
        if (!armed) return;
        armed.classList.remove('sure');
        armed.textContent = armed.getAttribute('data-kill') === 'video' ? 'Unlink' : 'Remove';
        armed = null;
      }
      panel.addEventListener('click', function (e) {
        var b = e.target && e.target.closest ? e.target.closest('.atkill') : null;
        if (!b) { disarm(); return; }
        var card = b.closest('.atshot, .ytcard');
        if (!card) return;
        if (armed !== b) {
          disarm();
          armed = b;
          armedAt = Date.now();
          b.classList.add('sure');
          b.textContent = 'Really?';
          setTimeout(function () { if (armed === b && Date.now() - armedAt >= 3900) disarm(); }, 4000);
          return;
        }
        var isVideo = b.getAttribute('data-kill') === 'video';
        var payload = { kind: 'attachment', what: 'remove', id: id };
        if (isVideo) payload.video = card.getAttribute('data-yt');
        else payload.file = card.getAttribute('data-file');
        if (!payload.video && !payload.file) {
          /* added in this tab and the commit never came back, so the repo has
             no name for it: drop the card and leave the repo alone */
          card.remove(); shrank(); disarm(); return;
        }
        b.disabled = true;
        b.textContent = '\u2026';
        tell(isVideo ? 'Unlinking\u2026' : 'Removing\u2026');
        post(payload)
          .then(function () {
            card.remove();
            /* the same video may also have a player in the article, because it
               named a section. Take that away too, or the page goes on showing
               a video that is no longer attached until the next build. */
            if (isVideo) {
              all('.ytcard.ytinline[data-yt="' + payload.video + '"]', article).forEach(function (x) { x.remove(); });
            }
            shrank();
            armed = null;
            tell((isVideo ? 'Unlinked.' : 'Removed.') + GONE, 'good');
          })
          .catch(function (err) {
            b.disabled = false;
            disarm();
            tell(err.message, 'bad');
          });
      });

      /* ---- showing what was just added, before the rebuild catches up ---- */
      function grew() { count++; paintN(); emptyBox.hidden = true; }
      function shrank() {
        count = Math.max(0, count - 1);
        paintN();
        if (!shotList.children.length) shotSec.hidden = true;
        if (!vidList.children.length) vidSec.hidden = true;
        emptyBox.hidden = !!count;
      }
      function addShot(file, caption, src) {
        var fig = document.createElement('figure');
        fig.className = 'atshot';
        var a = document.createElement('a');
        a.href = src; a.target = '_blank'; a.rel = 'noopener';
        var im = document.createElement('img');
        im.src = src; im.alt = caption;
        a.appendChild(im);
        var cap = document.createElement('figcaption');
        cap.textContent = caption;
        fig.setAttribute('data-file', file);
        fig.appendChild(a); fig.appendChild(cap); fig.appendChild(killButton('image'));
        shotList.appendChild(fig);
        shotSec.hidden = false;
        grew();
      }
      function addVid(v) {
        if (!v || !/^[A-Za-z0-9_-]{11}$/.test(v.id || '')) return;
        var fig = document.createElement('figure');
        fig.className = 'ytcard';
        fig.setAttribute('data-yt', v.id);
        if (v.start) fig.setAttribute('data-start', String(v.start));
        var cap = document.createElement('figcaption');
        cap.className = 'ytcap';
        var sp = document.createElement('span');
        sp.textContent = v.caption || 'Video';
        var out = document.createElement('a');
        out.href = 'https://www.youtube.com/watch?v=' + v.id;
        out.target = '_blank'; out.rel = 'noopener noreferrer';
        out.textContent = 'YouTube ↗';
        cap.appendChild(sp); cap.appendChild(out);
        fig.appendChild(cap);
        fig.insertBefore(playButton(fig), fig.firstChild);
        fig.appendChild(killButton('video'));
        vidList.appendChild(fig);
        vidSec.hidden = false;
        grew();
      }

      /* ---- the sketchpad ----
         The loop this removes: draw in a notes app, screenshot it, find the
         browser, attach the screenshot. Here the paper is on the page you are
         already reading. Press Draw, or D, and a white sheet covers the
         screen; what comes off it is an ordinary picture attachment, so the
         caption box, the commit and the remove button are the ones that were
         already there.

         Two canvases, not one. The finished strokes live on the base; the
         stroke under the pen right now is redrawn from scratch on the live
         one above it and only joins the base when the pen lifts. That is what
         lets the marker be see-through: a half-transparent line drawn piece
         by piece beads at every joint, while the same line drawn once as a
         single path does not.

         Points are kept as fractions of the page, not pixels, so turning the
         iPad over rescales the drawing instead of distorting it -- and so
         that zoom is free: the same numbers draw at any magnification.

         The canvas is the size of the window you look through, never the size
         of the page. At six times magnification a page-sized canvas would
         want tens of millions of pixels and iOS would quietly hand back a
         blank one; this way the pixel count never moves and the zoom lives in
         the transform. The picture that comes out is rendered from the
         strokes for the purpose, not copied off the screen, so it does not
         matter what you had zoomed to or which page you were looking at. */
      var view = $('skView'), baseC = $('skBase'), liveC = $('skLive'), drawBtn = $('atDraw');
      if (pad && view && baseC && liveC && drawBtn && baseC.getContext) setupPad();

      function setupPad() {
        var PAPER = '#ffffff', DESK = '#9aa0a6';
        var bc = baseC.getContext('2d'), lc = liveC.getContext('2d');
        var bar = pad.querySelector('.sk-bar'), hint = $('skHint');
        var undoBtn = $('skUndo'), redoBtn = $('skRedo'), clearBtn = $('skClear');
        var doneBtn = $('skDone'), padCancel = $('skCancel');
        var onlyBox = $('skOnly'), onlyWrap = $('skOnlyWrap');
        var zOutBtn = $('skOut'), zInBtn = $('skIn'), zFitBtn = $('skFit');
        var prevBtn = $('skPrev'), nextBtn = $('skNext'), pageTag = $('skPageN');
        var addPageBtn = $('skAddPage'), delPageBtn = $('skDelPage'), pick = $('skPick');

        /* A page is a drawing with a history of its own, so undo on page two
           never reaches back into page one. */
        function blank() { return { strokes: [], past: [], future: [] }; }
        var pages = [blank()], at = 0;
        function pg() { return pages[at]; }

        var tool = 'pen', inkC = '#1b1b1f', nib = 4.5;
        var cur = null, curId = -1, rect = null, armedOnly = false;
        var vw = 0, vh = 0, dpr = 1;             /* the window you look through */
        var pageW = 0, pageH = 0, ar = 4 / 3;    /* the sheet itself, at 100% */
        var z = 1, ox = 0, oy = 0;               /* zoom, and the page point at the window's top left */
        var MINZ = 0.2, MAXZ = 6;

        function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

        /* ---- the window, and the page inside it ----
           The canvas is the size of the window, never the size of the page.
           That is the whole reason zoom is safe here: at six times magnifi-
           cation a page-sized canvas would want tens of millions of pixels
           and iOS would hand back a blank one. Here the pixel count never
           changes, and zoom is a transform on the way in. */
        function measure() {
          vw = Math.max(200, pad.clientWidth - 24);
          vh = Math.max(160, pad.clientHeight - bar.offsetHeight - (hint.offsetHeight || 0) - 20);
          view.style.width = vw + 'px';
          view.style.height = vh + 'px';
          dpr = Math.min(2, window.devicePixelRatio || 1);
          baseC.width = liveC.width = Math.round(vw * dpr);
          baseC.height = liveC.height = Math.round(vh * dpr);
        }
        function sizePage() {
          var w = vw, h = w / ar;
          if (h > vh) { h = vh; w = h * ar; }
          pageW = Math.round(w); pageH = Math.round(h);
        }
        function centre() { ox = (pageW - vw / z) / 2; oy = (pageH - vh / z) / 2; }
        /* you may drag a little past the edge, but not lose the page */
        function hold() {
          var visW = vw / z, visH = vh / z;
          if (visW >= pageW) ox = (pageW - visW) / 2;
          else ox = clamp(ox, -0.1 * visW, pageW - visW + 0.1 * visW);
          if (visH >= pageH) oy = (pageH - visH) / 2;
          else oy = clamp(oy, -0.1 * visH, pageH - visH + 0.1 * visH);
        }
        function fit() { measure(); sizePage(); z = 1; centre(); hold(); redraw(); showZoom(); }

        function at2(ctx) { ctx.setTransform(dpr * z, 0, 0, dpr * z, -ox * z * dpr, -oy * z * dpr); }
        function clearLive() {
          lc.setTransform(1, 0, 0, 1, 0, 0);
          lc.clearRect(0, 0, liveC.width, liveC.height);
          at2(lc);
        }
        function redraw() {
          bc.setTransform(1, 0, 0, 1, 0, 0);
          bc.fillStyle = DESK;
          bc.fillRect(0, 0, baseC.width, baseC.height);
          at2(bc);
          bc.fillStyle = PAPER;
          bc.fillRect(0, 0, pageW, pageH);
          var ss = pg().strokes;
          bc.save();
          bc.beginPath(); bc.rect(0, 0, pageW, pageH); bc.clip();
          for (var i = 0; i < ss.length; i++) paint(bc, ss[i], pageW, pageH);
          bc.restore();
          clearLive();
        }
        function showZoom() { zFitBtn.textContent = Math.round(z * 100) + '%'; }

        /* ---- drawing one stroke ----
           The pen varies with pressure, so each little piece is stroked at its
           own width. The marker and the eraser are a constant width, so they
           go down as one path -- which is also what keeps the marker from
           beading where the pieces would have overlapped. */
        function widthOf(s, pw) {
          var k = s.tool === 'rub' ? 3.4 : (s.tool === 'mark' ? 3.2 : 1);
          return Math.max(0.6, s.nib * k * pw / 1000);
        }
        function paint(ctx, s, pw, ph) {
          var pts = s.pts, n = pts.length, i;
          if (!n) return;
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.strokeStyle = ctx.fillStyle = s.tool === 'rub' ? PAPER : s.ink;
          ctx.globalAlpha = s.tool === 'mark' ? 0.3 : 1;
          var base = widthOf(s, pw);
          if (n === 1) {
            ctx.beginPath();
            ctx.arc(pts[0].x * pw, pts[0].y * ph, Math.max(0.4, base * (s.tool === 'pen' ? pts[0].p : 1) / 2), 0, 6.2832);
            ctx.fill();
            ctx.restore();
            return;
          }
          if (s.tool === 'pen') {
            for (i = 1; i < n; i++) {
              var ax = pts[i - 1].x * pw, ay = pts[i - 1].y * ph;
              var bx = pts[i].x * pw, by = pts[i].y * ph;
              var px = i > 1 ? pts[i - 2].x * pw : ax, py = i > 1 ? pts[i - 2].y * ph : ay;
              ctx.lineWidth = Math.max(0.4, base * pts[i].p);
              ctx.beginPath();
              ctx.moveTo((px + ax) / 2, (py + ay) / 2);
              ctx.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2);
              ctx.stroke();
            }
          } else {
            ctx.lineWidth = base;
            ctx.beginPath();
            ctx.moveTo(pts[0].x * pw, pts[0].y * ph);
            for (i = 1; i < n; i++) {
              var qx = pts[i - 1].x * pw, qy = pts[i - 1].y * ph;
              ctx.quadraticCurveTo(qx, qy, (qx + pts[i].x * pw) / 2, (qy + pts[i].y * ph) / 2);
            }
            ctx.stroke();
          }
          /* the curves stop at the last midpoint; carry the tail to the nib */
          ctx.lineWidth = Math.max(0.4, base * (s.tool === 'pen' ? pts[n - 1].p : 1));
          ctx.beginPath();
          ctx.moveTo((pts[n - 2].x * pw + pts[n - 1].x * pw) / 2, (pts[n - 2].y * ph + pts[n - 1].y * ph) / 2);
          ctx.lineTo(pts[n - 1].x * pw, pts[n - 1].y * ph);
          ctx.stroke();
          ctx.restore();
        }

        /* ---- the pen, and how hard it is pressing ----
           An Apple Pencil arrives as a pointer whose type is "pen", with a
           real pressure on it. The first one to turn up switches on "Pencil
           only", because from then on every touch is a palm -- and once it is
           on, a finger is free to mean "move the page" instead.

           Three things have to be right before a line looks like it was
           written rather than plotted.

           1. A reading of 0 means "no force recorded yet", NOT "pressing as
              hard as you can". A pen can report it before the tip has
              registered any force, and the old code read it as full width,
              so a stroke that began that way began at its fattest and then
              got thinner -- backwards. Carry the last real reading instead,
              and start a stroke feather light, which is how a pen lands.
           2. The usable band is narrow and low. Comfortable handwriting sits
              around 0.2 to 0.5, and 1.0 is a press nobody sustains. Mapping
              that straight onto width spends most of the range on force you
              never apply, and the line comes out all one thickness. So the
              band is stretched: a smoothstep steep through the middle, where
              writing lives, and flattening at both ends so a feather touch
              and a hard press each stay put instead of twitching.
           3. Raw pressure is noisy -- it can jump several percent between two
              samples 4ms apart -- and width straight off it gives a line with
              a ragged edge. It is rolled into a running average, so the width
              follows the hand and not the sensor.

           What is stored on each point is the finished multiplier, not the
           raw reading, so everything downstream -- painting, hit-testing,
           cropping, the export -- goes on reading one number and needs to
           know none of this. */
        var P_MIN = 0.22, P_MAX = 1.15, P_LOW = 0.04, P_HIGH = 0.82, penP = 0;
        function curve(p) {
          var t = (p - P_LOW) / (P_HIGH - P_LOW);
          t = t < 0 ? 0 : (t > 1 ? 1 : t);
          t = t * t * (3 - 2 * t);
          return P_MIN + (P_MAX - P_MIN) * t;
        }
        function pressureOf(ev) {
          /* a mouse, a trackpad or a finger has nothing to say about force:
             full nib, exactly as before */
          if (ev.pointerType !== 'pen') return 1;
          var p = ev.pressure;
          if (!(p > 0)) p = penP > 0 ? penP : 0.08;
          penP = penP > 0 ? (penP * 0.55 + p * 0.45) : p;
          return curve(penP);
        }
        function pile(ev) {
          if (ev.getCoalescedEvents) {
            try { var g2 = ev.getCoalescedEvents(); if (g2 && g2.length) return g2; } catch (err) {}
          }
          return [ev];
        }
        function add(ev) {
          if (!cur || !rect || !rect.width || !rect.height) return;
          var sx = ev.clientX - rect.left, sy = ev.clientY - rect.top;
          cur.pts.push({ x: (sx / z + ox) / pageW, y: (sy / z + oy) / pageH, p: pressureOf(ev) });
        }

        /* ---- fingers: moving and zooming the page ----
           Two fingers always mean move and zoom. One finger means it too once
           the Pencil has been seen, which is the moment a finger stopped
           being a way to draw. */
        var touch = {}, nTouch = 0, grab = null;
        function fingers() {
          var out = [], k;
          for (k in touch) if (touch.hasOwnProperty(k)) out.push(touch[k]);
          return out;
        }
        function span(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy) || 1; }
        function hold2() {
          var f = fingers();
          if (!f.length) { grab = null; return; }
          var r = liveC.getBoundingClientRect();
          var cx, cy, d = 0;
          if (f.length >= 2) {
            cx = (f[0].x + f[1].x) / 2 - r.left;
            cy = (f[0].y + f[1].y) / 2 - r.top;
            d = span(f[0], f[1]);
          } else {
            cx = f[0].x - r.left; cy = f[0].y - r.top;
          }
          /* With the whole page on screen there is no sideways slack to drag
             into, so a sideways drag is free to mean something else: turn the
             page. Zoomed in, the same drag moves the page, which is what you
             actually want once the paper is bigger than the window. */
          grab = { d: d, z: z, cx: cx, cy: cy, px: cx / z + ox, py: cy / z + oy, r: r,
                   turn: pages.length > 1 && vw / z >= pageW - 0.5, turned: false };
        }
        function drag2() {
          if (!grab) return;
          var f = fingers();
          if (!f.length) return;
          var cx, cy;
          if (f.length >= 2 && grab.d) {
            cx = (f[0].x + f[1].x) / 2 - grab.r.left;
            cy = (f[0].y + f[1].y) / 2 - grab.r.top;
            z = clamp(grab.z * (span(f[0], f[1]) / grab.d), MINZ, MAXZ);
          } else {
            cx = f[0].x - grab.r.left; cy = f[0].y - grab.r.top;
            if (grab.turned) return;
            var dx = cx - grab.cx, dy = cy - grab.cy;
            if (grab.turn && Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
              grab.turned = true;
              goPage(at + (dx < 0 ? 1 : -1));
              return;
            }
          }
          ox = grab.px - cx / z; oy = grab.py - cy / z;
          hold(); redraw(); showZoom();
        }

        /* ---- erasing a whole line ----
           Scrub paints white over the page, which is what a real eraser does
           and is sometimes what you want. Erase does the other thing: it asks
           which line you touched and takes that line out of the list, so one
           tap removes a stroke you would otherwise have to scribble over.

           A line is "touched" if the pointer comes within half its own width
           of any of its segments, plus a reach that is a constant number of
           pixels ON SCREEN -- hence 11/z -- so a thin line is no harder to
           hit when you are zoomed out. The bounding box is worked out once
           per stroke and cached, which is what keeps a drag over a busy page
           from testing every segment of every stroke on every sample. */
        function boxOf(s) {
          if (s.bb) return s.bb;
          var x0 = 1, y0 = 1, x1 = 0, y1 = 0;
          for (var i = 0; i < s.pts.length; i++) {
            var p = s.pts[i];
            if (p.x < x0) x0 = p.x;
            if (p.x > x1) x1 = p.x;
            if (p.y < y0) y0 = p.y;
            if (p.y > y1) y1 = p.y;
          }
          s.bb = { x0: x0, y0: y0, x1: x1, y1: y1 };
          return s.bb;
        }
        function nearSeg(px, py, ax, ay, bx, by) {
          var vx = bx - ax, vy = by - ay, wx = px - ax, wy = py - ay;
          var len = vx * vx + vy * vy;
          var t = len ? (wx * vx + wy * vy) / len : 0;
          t = t < 0 ? 0 : (t > 1 ? 1 : t);
          var dx = px - (ax + t * vx), dy = py - (ay + t * vy);
          return Math.sqrt(dx * dx + dy * dy);
        }
        function touched(s, px, py, reach) {
          var r = widthOf(s, pageW) / 2 + reach;
          var bb = boxOf(s);
          if (px < bb.x0 * pageW - r || px > bb.x1 * pageW + r) return false;
          if (py < bb.y0 * pageH - r || py > bb.y1 * pageH + r) return false;
          var pts = s.pts, i;
          if (pts.length === 1) {
            return nearSeg(px, py, pts[0].x * pageW, pts[0].y * pageH, pts[0].x * pageW, pts[0].y * pageH) <= r;
          }
          for (i = 1; i < pts.length; i++) {
            if (nearSeg(px, py, pts[i - 1].x * pageW, pts[i - 1].y * pageH,
                        pts[i].x * pageW, pts[i].y * pageH) <= r) return true;
          }
          return false;
        }
        var cutting = null;
        /* the topmost line only, so a tap where two lines cross takes the one
           you can see rather than both; a drag sweeps up the rest anyway */
        function cutAt(px, py) {
          var p = pg(), reach = Math.max(3, 11 / z);
          for (var i = p.strokes.length - 1; i >= 0; i--) {
            if (touched(p.strokes[i], px, py, reach)) {
              p.strokes.splice(i, 1);
              cutting.gone++;
              redraw();
              return;
            }
          }
        }
        function startCut(e) {
          e.preventDefault();
          curId = e.pointerId;
          try { liveC.setPointerCapture(curId); } catch (err) {}
          rect = liveC.getBoundingClientRect();
          cutting = { snap: pg().strokes.slice(), gone: 0 };
          moveCut(e);
        }
        function moveCut(ev) {
          if (!cutting || !rect || !rect.width) return;
          var got = pile(ev);
          for (var i = 0; i < got.length; i++) {
            cutAt((got[i].clientX - rect.left) / z + ox, (got[i].clientY - rect.top) / z + oy);
          }
        }
        /* the whole sweep is one undo, and a sweep that hit nothing is no
           undo at all rather than a step that appears to do nothing */
        function endCut() {
          if (!cutting) return;
          if (cutting.gone) {
            var p = pg();
            p.past.push(cutting.snap);
            if (p.past.length > 80) p.past.shift();
            p.future = [];
          }
          cutting = null;
          curId = -1;
          sync();
        }
        function stopInput() { settle(); endCut(); }

        function startStroke(e) {
          e.preventDefault();
          curId = e.pointerId;
          try { liveC.setPointerCapture(curId); } catch (err) {}
          rect = liveC.getBoundingClientRect();
          penP = 0;
          cur = { tool: tool, ink: inkC, nib: nib, pts: [] };
          add(e);
          clearLive();
          drawLive();
        }
        function drawLive() {
          clearLive();
          if (!cur) return;
          lc.save();
          lc.beginPath(); lc.rect(0, 0, pageW, pageH); lc.clip();
          paint(lc, cur, pageW, pageH);
          lc.restore();
        }
        function settle() {
          if (!cur) return;
          var done = cur;
          cur = null; curId = -1;
          if (done.pts.length) {
            var p = pg();
            p.past.push(p.strokes.slice());
            if (p.past.length > 80) p.past.shift();
            p.future = [];
            p.strokes.push(done);
            bc.save();
            bc.beginPath(); bc.rect(0, 0, pageW, pageH); bc.clip();
            paint(bc, done, pageW, pageH);
            bc.restore();
          }
          clearLive();
          sync();
        }

        liveC.addEventListener('pointerdown', function (e) {
          if (e.pointerType === 'pen') {
            onlyWrap.hidden = false;
            if (!armedOnly) { armedOnly = true; onlyBox.checked = true; }
          }
          if (e.pointerType === 'touch') {
            touch[e.pointerId] = { x: e.clientX, y: e.clientY };
            nTouch++;
            if (nTouch >= 2 || onlyBox.checked) { stopInput(); hold2(); return; }
          }
          if (e.pointerType === 'mouse' && e.buttons !== 1) return;
          if (cur || cutting) return;
          if (tool === 'cut') { startCut(e); return; }
          startStroke(e);
        });
        liveC.addEventListener('pointermove', function (e) {
          if (e.pointerType === 'touch' && touch[e.pointerId]) {
            touch[e.pointerId] = { x: e.clientX, y: e.clientY };
            if (grab) { e.preventDefault(); drag2(); return; }
          }
          if (cutting && e.pointerId === curId) { e.preventDefault(); moveCut(e); return; }
          if (!cur || e.pointerId !== curId) return;
          e.preventDefault();
          var got = pile(e);
          for (var i = 0; i < got.length; i++) add(got[i]);
          drawLive();
        });
        function lift(e) {
          if (e && e.pointerType === 'touch' && touch[e.pointerId]) {
            delete touch[e.pointerId];
            nTouch = Math.max(0, nTouch - 1);
            if (nTouch) hold2(); else grab = null;
            return;
          }
          if (cutting && (!e || e.pointerId === curId)) {
            try { liveC.releasePointerCapture(e.pointerId); } catch (err) {}
            endCut();
            return;
          }
          if (!cur || (e && e.pointerId !== curId)) return;
          try { liveC.releasePointerCapture(e.pointerId); } catch (err) {}
          settle();
        }
        liveC.addEventListener('pointerup', lift);
        liveC.addEventListener('pointercancel', lift);
        liveC.addEventListener('lostpointercapture', lift);

        /* ---- zoom ---- */
        function zoomTo(nz, cx, cy) {
          if (cx == null) { cx = vw / 2; cy = vh / 2; }
          var px = cx / z + ox, py = cy / z + oy;
          z = clamp(nz, MINZ, MAXZ);
          ox = px - cx / z; oy = py - cy / z;
          hold(); redraw(); showZoom();
        }
        zInBtn.addEventListener('click', function () { zoomTo(z * 1.3); });
        zOutBtn.addEventListener('click', function () { zoomTo(z / 1.3); });
        zFitBtn.addEventListener('click', function () { z = 1; centre(); hold(); redraw(); showZoom(); });
        view.addEventListener('wheel', function (e) {
          if (pad.hidden) return;
          e.preventDefault();
          var r = liveC.getBoundingClientRect();
          zoomTo(z * (e.deltaY < 0 ? 1.12 : 1 / 1.12), e.clientX - r.left, e.clientY - r.top);
        }, { passive: false });

        /* ---- undo, redo, clear ----
           One snapshot of the list per change, so Clear is a single step that
           one Undo brings back rather than a hundred. */
        function step(next) {
          var p = pg();
          p.past.push(p.strokes.slice());
          if (p.past.length > 80) p.past.shift();
          p.future = [];
          p.strokes = next;
          redraw(); sync();
        }
        function undo() { var p = pg(); if (!p.past.length) return; p.future.push(p.strokes); p.strokes = p.past.pop(); redraw(); sync(); }
        function redo() { var p = pg(); if (!p.future.length) return; p.past.push(p.strokes); p.strokes = p.future.pop(); redraw(); sync(); }
        function inked(ss) {
          for (var i = 0; i < ss.length; i++) if (ss[i].tool !== 'rub') return true;
          return false;
        }
        function anyInk() {
          for (var i = 0; i < pages.length; i++) if (inked(pages[i].strokes)) return true;
          return false;
        }
        function sync() {
          var p = pg();
          undoBtn.disabled = !p.past.length;
          redoBtn.disabled = !p.future.length;
          clearBtn.disabled = !p.strokes.length;
          pageTag.textContent = (at + 1) + '/' + pages.length;
          prevBtn.disabled = at === 0;
          nextBtn.disabled = at === pages.length - 1;
          delPageBtn.disabled = pages.length < 2 && !p.strokes.length;
          doneBtn.disabled = !anyInk();
          doneBtn.textContent = pages.length > 1 ? ('Use these ' + pages.length + ' pages') : 'Use this drawing';
        }
        undoBtn.addEventListener('click', undo);
        redoBtn.addEventListener('click', redo);
        clearBtn.addEventListener('click', function () { if (pg().strokes.length) step([]); });

        /* ---- pages ---- */
        function goPage(i) {
          if (i < 0 || i >= pages.length || i === at) return;
          stopInput();
          at = i;
          centre(); hold(); redraw(); sync();
        }
        prevBtn.addEventListener('click', function () { goPage(at - 1); });
        nextBtn.addEventListener('click', function () { goPage(at + 1); });
        addPageBtn.addEventListener('click', function () {
          stopInput();
          pages.splice(at + 1, 0, blank());
          at++;
          centre(); hold(); redraw(); sync();
        });
        delPageBtn.addEventListener('click', function () {
          if (pg().strokes.length && !window.confirm('Throw page ' + (at + 1) + ' away?')) return;
          stopInput();
          if (pages.length < 2) pages = [blank()];
          else { pages.splice(at, 1); if (at >= pages.length) at = pages.length - 1; }
          centre(); hold(); redraw(); sync();
        });

        /* ---- the toolbar ---- */
        function mark(b, sel) {
          all(sel, bar).forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); });
          b.classList.add('on');
          b.setAttribute('aria-pressed', 'true');
        }
        bar.addEventListener('click', function (e) {
          var b = e.target && e.target.closest ? e.target.closest('button') : null;
          if (!b) return;
          if (b.hasAttribute('data-tool')) { tool = b.getAttribute('data-tool'); mark(b, '.sk-t[data-tool]'); }
          else if (b.hasAttribute('data-ink')) { inkC = b.getAttribute('data-ink'); mark(b, '.sk-ink'); if (pick) pick.value = inkC; }
          else if (b.hasAttribute('data-nib')) { nib = parseFloat(b.getAttribute('data-nib')) || 4.5; mark(b, '.sk-nib'); }
        });
        /* any colour at all, for the one time the ten are not enough */
        if (pick) {
          pick.addEventListener('input', function () {
            inkC = pick.value;
            all('.sk-ink', bar).forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); });
            if (tool === 'rub') { tool = 'pen'; var pb = bar.querySelector('.sk-t[data-tool="pen"]'); if (pb) mark(pb, '.sk-t[data-tool]'); }
          });
        }

        /* ---- what comes off the paper ----
           Rendered here from the strokes, not copied off the screen, so what
           you get is the same whatever you had zoomed to and whichever page
           you happened to be looking at. Cropped to the ink, because a small
           sketch in the corner of a big sheet should not commit a mostly
           white picture. The eraser is left out of the crop: it is white on
           white, and counting it would only puff the box back out. */
        function inkBox(ss) {
          var x0 = 1, y0 = 1, x1 = 0, y1 = 0, got = false, i, j;
          for (i = 0; i < ss.length; i++) {
            var s = ss[i];
            if (s.tool === 'rub') continue;
            var m = widthOf(s, pageW) / Math.max(1, pageW);
            for (j = 0; j < s.pts.length; j++) {
              var p = s.pts[j];
              got = true;
              if (p.x - m < x0) x0 = p.x - m;
              if (p.y - m < y0) y0 = p.y - m;
              if (p.x + m > x1) x1 = p.x + m;
              if (p.y + m > y1) y1 = p.y + m;
            }
          }
          if (!got) return null;
          var g2 = 0.03;
          x0 -= g2; y0 -= g2; x1 += g2; y1 += g2;
          if (x1 - x0 < 0.3) { var cx = (x0 + x1) / 2; x0 = cx - 0.15; x1 = cx + 0.15; }
          if (y1 - y0 < 0.3) { var cy = (y0 + y1) / 2; y0 = cy - 0.15; y1 = cy + 0.15; }
          return {
            x0: Math.max(0, Math.min(0.95, x0)), y0: Math.max(0, Math.min(0.95, y0)),
            x1: Math.min(1, Math.max(0.05, x1)), y1: Math.min(1, Math.max(0.05, y1)),
          };
        }
        function render(ss) {
          var box = inkBox(ss);
          if (!box) return null;
          var sx = box.x0 * pageW, sy = box.y0 * pageH;
          var sw = Math.max(1, (box.x1 - box.x0) * pageW), sh = Math.max(1, (box.y1 - box.y0) * pageH);
          var k = Math.min(3, 1600 / Math.max(sw, sh));
          var out = document.createElement('canvas');
          out.width = Math.max(1, Math.round(sw * k));
          out.height = Math.max(1, Math.round(sh * k));
          var c = out.getContext('2d');
          c.fillStyle = PAPER;
          c.fillRect(0, 0, out.width, out.height);
          c.setTransform(k, 0, 0, k, -sx * k, -sy * k);
          for (var i = 0; i < ss.length; i++) paint(c, ss[i], pageW, pageH);
          return out;
        }
        function blobOf(c) {
          return new Promise(function (ok, no) {
            c.toBlob(function (b) {
              if (b && b.type === 'image/webp') return ok(b);
              c.toBlob(function (b2) { b2 ? ok(b2) : no(new Error('This browser could not turn the drawing into a picture.')); }, 'image/jpeg', 0.9);
            }, 'image/webp', 0.92);
          });
        }

        /* Several pages come off the pad as ONE picture, not several. Three
           pages of one derivation are one piece of rough work; filed as three
           attachments they sit in the drawer as three unrelated thumbnails,
           and whoever opens them has to put them back in order. So the pages
           are stacked down a single sheet, each cropped to its own ink,
           numbered, with a rule between them -- which is what a page of notes
           looks like anyway. One picture means one caption and one commit, so
           the whole sequential-upload dance goes away with it.
           The width is fixed and the paddings scale with it, so the sheet is
           laid out once at a sensible size. What is capped is the number of
           pixels, not the height: a tall sheet is only a long page of notes,
           but a canvas of tens of millions of pixels is one iOS hands back
           blank. Past the cap the whole thing is laid out again narrower, so
           every page shrinks by the same amount and none is squashed on its
           own -- and never below a width you could still read. */
        var SHEET_W = 1600, SHEET_MIN_W = 900, SHEET_MAX_PX = 11000000;
        function laySheet(inked, w) {
          var s = w / 1600;
          var pad = Math.round(36 * s), gap = Math.round(56 * s), head = Math.round(30 * s);
          var rows = [], y = pad + head, i;
          for (i = 0; i < inked.length; i++) {
            var b = inked[i].box;
            var sw = Math.max(1, (b.x1 - b.x0) * pageW), sh = Math.max(1, (b.y1 - b.y0) * pageH);
            var k = (w - pad * 2) / sw;
            var h = Math.max(1, Math.round(sh * k));
            rows.push({ k: k, h: h, y: y, sx: b.x0 * pageW, sy: b.y0 * pageH, ss: inked[i].ss });
            y += h + gap + head;
          }
          return { w: w, h: Math.round(y - gap - head + pad), pad: pad, gap: gap, s: s, rows: rows };
        }
        function renderAll() {
          var inked = [], i;
          for (i = 0; i < pages.length; i++) {
            var box = inkBox(pages[i].strokes);
            if (box) inked.push({ box: box, ss: pages[i].strokes });
          }
          if (!inked.length) return null;
          /* one page is exactly what it always was: cropped to the ink, no
             margin of sheet around it and no number on it */
          if (inked.length === 1) return { canvas: render(inked[0].ss), pages: 1 };
          /* the paddings do not scale quite linearly with the width, so it
             takes a couple of goes to settle under the cap */
          var lay = laySheet(inked, SHEET_W), g;
          for (g = 0; g < 4 && lay.w * lay.h > SHEET_MAX_PX && lay.w > SHEET_MIN_W; g++) {
            var shrunk = Math.floor(lay.w * Math.sqrt(SHEET_MAX_PX / (lay.w * lay.h)));
            lay = laySheet(inked, Math.max(SHEET_MIN_W, shrunk));
          }
          var out = document.createElement('canvas');
          out.width = lay.w;
          out.height = lay.h;
          var c = out.getContext('2d');
          c.fillStyle = PAPER;
          c.fillRect(0, 0, out.width, out.height);
          for (i = 0; i < lay.rows.length; i++) {
            var r = lay.rows[i], j;
            c.save();
            c.beginPath();
            c.rect(lay.pad, r.y, lay.w - lay.pad * 2, r.h);
            c.clip();
            c.setTransform(r.k, 0, 0, r.k, lay.pad - r.sx * r.k, r.y - r.sy * r.k);
            for (j = 0; j < r.ss.length; j++) paint(c, r.ss[j], pageW, pageH);
            c.restore();
            c.setTransform(1, 0, 0, 1, 0, 0);
            c.fillStyle = '#8b9096';
            c.font = '600 ' + Math.round(26 * lay.s) + 'px -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif';
            c.textBaseline = 'alphabetic';
            c.fillText(String(i + 1), lay.pad, r.y - Math.round(9 * lay.s));
            if (i < lay.rows.length - 1) {
              var my = r.y + r.h + Math.round(lay.gap / 2);
              c.strokeStyle = '#dcdce1';
              c.lineWidth = Math.max(1, Math.round(1.5 * lay.s));
              c.beginPath();
              c.moveTo(lay.pad, my + 0.5);
              c.lineTo(lay.w - lay.pad, my + 0.5);
              c.stroke();
            }
          }
          return { canvas: out, pages: inked.length };
        }

        /* ---- opening and closing ---- */
        var back = null;
        function openPad() {
          pages = [blank()]; at = 0; cur = null; curId = -1; cutting = null;
          touch = {}; nTouch = 0; grab = null;
          /* the sheet takes the shape of the screen it was opened on and keeps
             it, so turning the iPad over scales the drawing, never squashes it */
          var sw = window.innerWidth || 1024, sh = window.innerHeight || 768;
          ar = clamp(sw / Math.max(1, sh), 0.5, 2.2);
          back = document.activeElement;
          pad.hidden = false;
          document.documentElement.classList.add('sk-on');
          onlyWrap.hidden = !armedOnly;
          fit();
          sync();
          doneBtn.blur();
        }
        function closePad() {
          pad.hidden = true;
          document.documentElement.classList.remove('sk-on');
          pages = [blank()]; at = 0; cur = null; curId = -1; cutting = null;
          touch = {}; nTouch = 0; grab = null;
          if (back && back.focus) back.focus();
          back = null;
        }
        function tryClose() {
          if (anyInk() && !window.confirm('Throw this drawing away?')) return;
          closePad();
        }
        drawBtn.addEventListener('click', openPad);
        padCancel.addEventListener('click', tryClose);
        doneBtn.addEventListener('click', function () {
          var made = renderAll();
          if (!made) return;
          doneBtn.disabled = true;
          blobOf(made.canvas).then(function (b) {
            closePad();
            open(true);
            pending(b, made.pages > 1 ? (made.pages + ' pages on one sheet, ') : 'Your drawing, ');
          }).catch(function (err) {
            closePad();
            open(true);
            tell(err.message, 'bad');
          });
        });

        var tick = null;
        window.addEventListener('resize', function () {
          if (pad.hidden) return;
          clearTimeout(tick);
          tick = setTimeout(function () { measure(); sizePage(); hold(); redraw(); showZoom(); }, 120);
        });
        document.addEventListener('keydown', function (e) {
          var t = e.target;
          var typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
          if (pad.hidden) {
            if (e.key !== 'd' && e.key !== 'D') return;
            if (e.metaKey || e.ctrlKey || e.altKey || typing) return;
            e.preventDefault();
            openPad();
            return;
          }
          if (e.key === 'Escape') { e.preventDefault(); tryClose(); return; }
          if (!typing && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.metaKey && !e.ctrlKey && !e.altKey) {
            e.preventDefault();
            goPage(at + (e.key === 'ArrowRight' ? 1 : -1));
            return;
          }
          if ((e.metaKey || e.ctrlKey) && (e.key === 'z' || e.key === 'Z')) {
            e.preventDefault();
            if (e.shiftKey) redo(); else undo();
          }
        });
      }
    })();
  }


  /* =================== REVISE A WHOLE TRACK ===================
     One page per track holding every topic's revision list. It is the page you
     open on the morning of an interview: scroll it, filter it, copy it, print
     it, or press L and listen to the lot on the way there. */
  if (page === 'revise') {
    var trackId = document.body.getAttribute('data-track') || '';
    var trackTitle = document.body.getAttribute('data-track-title') || '';
    var box = $('article');
    var rsecs = all('details.sec', box);
    var fInput = $('revFilter'), none = $('revNone');

    // the same progress the rest of the site uses, as a dot per topic
    painters.push(function () {
      rsecs.forEach(function (d) {
        d.setAttribute('data-status', statusOf(d.getAttribute('data-rev-topic')));
      });
    });

    all('[data-all]').forEach(function (b) {
      b.addEventListener('click', function () {
        var open = b.getAttribute('data-all') === 'open';
        rsecs.forEach(function (d) { d.open = open; });
      });
    });

    /* Filtering keeps the markup intact: matches are wrapped in <mark> by
       walking text nodes, so the <code> and <strong> inside a point survive. */
    function unmark(el) {
      all('mark', el).forEach(function (m) {
        m.parentNode.replaceChild(document.createTextNode(m.textContent), m);
      });
      el.normalize();
    }
    function markIn(el, q) {
      var walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
      var hits = [], n;
      while ((n = walk.nextNode())) {
        if (n.nodeValue.toLowerCase().indexOf(q) >= 0) hits.push(n);
      }
      hits.forEach(function (node) {
        var text = node.nodeValue, low = text.toLowerCase(), at = 0, i;
        var frag = document.createDocumentFragment();
        while ((i = low.indexOf(q, at)) >= 0) {
          if (i > at) frag.appendChild(document.createTextNode(text.slice(at, i)));
          var m = document.createElement('mark');
          m.textContent = text.slice(i, i + q.length);
          frag.appendChild(m);
          at = i + q.length;
        }
        if (at < text.length) frag.appendChild(document.createTextNode(text.slice(at)));
        node.parentNode.replaceChild(frag, node);
      });
    }
    function runFilter() {
      var raw = fInput.value.trim(), q = raw.toLowerCase();
      var shown = 0, points = 0;
      rsecs.forEach(function (d) {
        unmark(d);
        var items = all('li', d);
        var inTitle = !!q && d.querySelector('.sec-title').textContent.toLowerCase().indexOf(q) >= 0;
        var hit = 0;
        items.forEach(function (li) {
          var m = !q || inTitle || li.textContent.toLowerCase().indexOf(q) >= 0;
          li.hidden = !m;
          if (m) hit++;
        });
        var show = !q || inTitle || hit > 0;
        d.hidden = !show;
        if (show) { shown++; points += hit; if (q) { d.open = true; markIn(d, q); } }
      });
      if (!q) { none.hidden = true; return; }
      none.hidden = shown > 0;
      if (!shown) none.textContent = 'Nothing in this track mentions “' + raw + '”.';
    }
    if (fInput) {
      fInput.addEventListener('input', runFilter);
      fInput.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && fInput.value) { fInput.value = ''; runFilter(); }
      });
    }

    /* Copy what is on screen, so a filtered view copies only what it shows. */
    var copyBtn = $('revCopy');
    if (copyBtn) copyBtn.addEventListener('click', function () {
      var out = [trackTitle + ' — revision', ''];
      rsecs.forEach(function (d, n) {
        if (d.hidden) return;
        out.push((n + 1) + '. ' + d.querySelector('.sec-title').textContent.trim());
        var note = d.querySelector('.note');
        if (note) out.push('   ' + note.textContent.replace(/\s+/g, ' ').trim());
        all('li', d).forEach(function (li) {
          if (li.hidden) return;
          out.push('   - ' + li.textContent.replace(/\s+/g, ' ').trim());
        });
        out.push('');
      });
      copyText(out.join('\n'), function () {
        copyBtn.textContent = 'Copied';
        setTimeout(function () { copyBtn.textContent = 'Copy as text'; }, 1400);
      });
    });

    // printing a folded section would print nothing, so open everything first
    function openAll() { rsecs.forEach(function (d) { d.open = true; }); }
    var printBtn = $('revPrint');
    if (printBtn) printBtn.addEventListener('click', function () { openAll(); window.print(); });
    window.addEventListener('beforeprint', openAll);

    // an empty track has no topics to read, and no listen button in its top bar
    if (rsecs.length) setupListen({
      article: $('revise'), secs: rsecs, id: 'revise-' + trackId, word: 'Topic',
      open: function (d) { d.open = true; }
    });

    var rbar = $('readbar');
    if (rbar) {
      var rTick = false;
      function rPaint() {
        rTick = false;
        var max = document.documentElement.scrollHeight - window.innerHeight;
        rbar.style.width = (max > 0 ? Math.min(100, window.scrollY / max * 100) : 0) + '%';
      }
      window.addEventListener('scroll', function () {
        if (!rTick) { rTick = true; requestAnimationFrame(rPaint); }
      }, { passive: true });
      window.addEventListener('resize', rPaint);
      rsecs.forEach(function (d) { d.addEventListener('toggle', rPaint); });
      rPaint();
    }
  }

  /* ---------- Discuss this page in ChatGPT ----------
       The whole page goes along, not a summary: ChatGPT accepts a long ?q=
       (it starts refusing somewhere past 48,000 encoded characters), and the
       longest topic here encodes to about 27,000. So nothing is cut, and the
       conversation carries on from there like any other chat.

       It is an <a> with a real href rather than a button, because that is what
       lets iOS and Android hand the link to the installed ChatGPT app instead
       of opening the mobile browser. On desktop it opens in a new tab so the
       topic stays where it was. */
  (function () {
    var ask = $('askBtn');
    if (!ask) return;

    var ASK = 'Explain the above properly and clearly.';
    var LIMIT = 45000;            // encoded characters, under ChatGPT's ceiling
    /* A temporary chat: ChatGPT does not keep it in history or train on it.
       The flag goes before q= so it survives even if a very long q is ever
       cut by something in between. The phone app reads the same link, so it
       opens a temporary chat too. */
    var CHAT = 'https://chatgpt.com/?temporary-chat=true&q=';
    var SKIP = /^(SCRIPT|STYLE|SELECT|BUTTON)$/;

    /* Walk the readable part of the page and write it out as plain text.
       A diagram is read from its aria-label, because on this site a diagram
       replaces prose rather than decorating it. */
    function readable(root) {
      var out = [];
      function walk(node) {
        if (node.nodeType === 3) {
          var t = node.nodeValue.replace(/\s+/g, ' ');
          if (t.trim()) out.push(t);
          return;
        }
        if (node.nodeType !== 1) return;
        var el = node, tag = el.tagName;
        if (SKIP.test(tag) || el.hasAttribute('hidden')) return;
        if (el.matches('.status-row, .expand-row, .pager, .sync, .back, .hits, .rev-acts, .controls, .sec-toggle, .sec-num, .finish, .topic-tags, .readbar') || el.hasAttribute('data-skip')) return;

        if (tag === 'SVG' || tag === 'svg') {
          var label = el.getAttribute('aria-label');
          if (label) out.push('\n[Diagram: ' + label + ']\n');
          return;
        }
        if (tag === 'PRE') {
          var lang = (el.getAttribute('data-lang') || '').toLowerCase();
          out.push('\n```' + lang + '\n' + el.textContent.replace(/\n+$/, '') + '\n```\n');
          return;
        }
        if (tag === 'TR') {
          var cells = [].slice.call(el.children).map(function (c) {
            return c.textContent.replace(/\s+/g, ' ').trim();
          });
          out.push('\n| ' + cells.join(' | ') + ' |');
          return;
        }
        if (tag === 'LI') out.push('\n- ');
        if (/^(P|H1|H2|H3|H4|DIV|UL|OL|TABLE|DETAILS|SUMMARY|SECTION|BLOCKQUOTE)$/.test(tag)) out.push('\n');

        for (var i = 0; i < el.childNodes.length; i++) walk(el.childNodes[i]);

        if (/^(P|H1|H2|H3|H4|TABLE|DETAILS|SUMMARY)$/.test(tag)) out.push('\n');
      }
      walk(root);
      return out.join('')
        .replace(/[ \t]+/g, ' ')
        .replace(/ *\n */g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }

    function pageText() {
      var root = document.getElementById('article')
             || document.querySelector('main')
             || document.body;
      var title = (document.querySelector('h1') || {}).textContent || document.title;
      var h1 = root.querySelector('h1');
      if (h1) h1.setAttribute('data-skip', '1');
      var body = readable(root);
      if (h1) h1.removeAttribute('data-skip');
      return title.trim() + '\n(' + location.href + ')\n\n' + body;
    }

    var full = '';
    function build() {
      full = pageText();
      var payload = full + '\n\n' + ASK;
      var url = CHAT + encodeURIComponent(payload);
      if (url.length > LIMIT) {
        // never happens on today's topics, but degrade rather than fail:
        // send what fits and let ChatGPT fetch the rest, since the page is public
        var tail = '\n\n[Cut short. Full page: ' + location.href + ']\n\n' + ASK;
        var room = LIMIT - CHAT.length - encodeURIComponent(tail).length - 16;
        var cut = full;
        while (encodeURIComponent(cut).length > room) cut = cut.slice(0, Math.floor(cut.length * 0.9));
        payload = cut + tail;
        url = CHAT + encodeURIComponent(payload);
      }
      ask.href = url;
    }

    // on a phone, no target, so the OS can hand the link to the ChatGPT app
    var onPhone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    if (!onPhone) ask.target = '_blank';

    build();
    // folded sections are in the DOM either way, but rebuild if the page grew
    window.addEventListener('pageshow', build);
    // and again whenever a code block switches language, so the link always
    // carries the code the reader is actually looking at
    onCodeLang(build);

    ask.addEventListener('click', function () {
      // a quiet fallback: if anything goes wrong over there, the text is already copied
      try { if (navigator.clipboard) navigator.clipboard.writeText(full); } catch (e) {}
    });
  })();

  setupDiagrams(document);
  setupSteps(document);

  paint();
})();
