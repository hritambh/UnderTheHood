#!/usr/bin/env node
/* Build: turn content/ into a plain static website in site/.
   Each topic is one file: content/topics/<track>/<id>.html
   Tracks and their sections are listed in content/hub.json.
   The rules are in TOPIC_STYLE.md and formats/<track>.md.

   Usage:  node scripts/build.mjs */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
/* The topic rules live in src/validate.mjs, so the build and the "Add a
   topic" page in the browser check a file exactly the same way. */
import {
  TAG_GROUPS, slugify, parseTag, noSvg, oneLang, plain,
  MIN_DIAGRAMS, budgetFor, parseTopic as readTopicText, checkTopic,
  readAttachments, VIDEOS_FILE,
} from '../src/validate.mjs';
import { promptBody, promptChoose } from '../src/prompt.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = path.join(ROOT, 'content');
const SRC = path.join(ROOT, 'src');
const SITE = path.join(ROOT, 'site');
const ATTACH = path.join(CONTENT, 'attachments');

const DEFAULT_SECTIONS = [
  ['what', 'What is it?'],
  ['why', 'Why do we need it?'],
  ['realWorld', 'Understand it with a real-world example'],
  ['software', 'Understand it with a software example'],
  ['internals', 'How does it work internally?'],
  ['types', 'Different types or approaches'],
  ['numbers', 'Practical example with numbers'],
  ['tradeoffs', 'Advantages, disadvantages, and trade-offs'],
  ['whenToUse', 'When should I use it?'],
  ['mistakes', 'Common mistakes'],
  ['interview', 'Interview perspective'],
  ['revision', 'Quick revision'],
];

const esc = s => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* ---- Tags ----
   A tag is a free label that cuts across tracks: a company, a tool, a theme.
   Written in a topic header as "tags: company/Netflix, tech/Kafka, Caching".
   The part before the "/" is the group it shows under on the tags page; with
   no group a tag lands under General. The slug comes from the label alone, so
   "company/Netflix" and a plain "Netflix" are the same tag. */
/* General last, the known groups in the order above, anything else between */
const GROUP_ORDER = Object.keys(TAG_GROUPS);
const groupRank = g => (g === '' ? 99 : (GROUP_ORDER.indexOf(g) + 1 || 90));
const groupTitle = g => (g === '' ? 'General' : TAG_GROUPS[g] || (g.charAt(0).toUpperCase() + g.slice(1)));

const ICON = "data:image/svg+xml," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#2949C6"/>' +
  '<path d="M8 11h16M8 16h16M8 21h10" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>');

const THEME_ICON =
  '<svg class="i-moon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M20.5 14.6A8.5 8.5 0 0 1 9.4 3.5a.7.7 0 0 0-.9-.9A10 10 0 1 0 21.4 15.500a.7.7 0 0 0-.9-.9z"/></svg>' +
  '<svg class="i-sun" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor"/><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 2.5v2.2M12 19.300v2.2M2.500 12h2.2M19.300 12h2.2M5.300 5.300l1.500 1.500M17.200 17.200l1.500 1.500M5.300 18.700l1.500-1.500M17.200 6.800l1.500-1.500"/></svg>';

const SIDE_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9.5 4.5v15" fill="none" stroke="currentColor" stroke-width="1.8"/><rect class="side-fill" x="5.4" y="6.4" width="2.4" height="11.2" rx=".8" fill="currentColor"/></svg>';

const SCROLL_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5M5.5 19.5h13"/></svg>';
const LISTEN_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" d="M4.5 14.5v-2.5a7.5 7.5 0 0 1 15 0v2.500"/><rect x="2.700" y="13.200" width="4.600" height="7.300" rx="2.300" fill="none" stroke="currentColor" stroke-width="1.800"/><rect x="16.700" y="13.200" width="4.600" height="7.300" rx="2.300" fill="none" stroke="currentColor" stroke-width="1.800"/></svg>';
const PLAY_ICON = '<svg class="i-play" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M7.5 4.800 19 12 7.5 19.200z" fill="currentColor"/></svg>';
const PAUSE_ICON = '<svg class="i-pause" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><rect x="6.800" y="5" width="3.800" height="14" rx="1.200" fill="currentColor"/><rect x="13.400" y="5" width="3.800" height="14" rx="1.200" fill="currentColor"/></svg>';
const PREVSEC_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M18 5.200 8.800 12 18 18.800z" fill="currentColor"/><rect x="5" y="5" width="2.600" height="14" rx="1.100" fill="currentColor"/></svg>';
const NEXTSEC_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M6 5.200 15.200 12 6 18.800z" fill="currentColor"/><rect x="16.400" y="5" width="2.600" height="14" rx="1.100" fill="currentColor"/></svg>';
const ASK_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round" d="M20.5 12.5c0 3.9-3.8 7-8.5 7-1 0-2-.1-2.9-.4L4 20.5l1.5-3.6A6.6 6.6 0 0 1 3.5 12.5c0-3.9 3.8-7 8.5-7s8.5 3.1 8.5 7z"/><path fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" d="M9.7 10.3a2.3 2.3 0 1 1 2.8 2.3v1.1"/><circle cx="12.5" cy="16" r=".9" fill="currentColor"/></svg>';

const EDIT_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round" d="M4.5 19.5l.8-3.600L15.800 5.400a1.900 1.900 0 0 1 2.700 0l1.100 1.100a1.900 1.900 0 0 1 0 2.700L9.100 19.700z"/><path fill="none" stroke="currentColor" stroke-width="1.600" d="M14.300 7l2.700 2.700"/></svg>';

const BOOK_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" d="M12 6.500C10.300 5.200 7.800 4.500 4.500 4.500v13c3.300 0 5.800.700 7.500 2 1.700-1.300 4.200-2 7.500-2v-13c-3.300 0-5.800.700-7.500 2zM12 6.500v13"/></svg>';

const CLIP_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" d="M19 11.500l-7.400 7.400a4.600 4.600 0 0 1-6.500-6.500l8-8a3.100 3.100 0 0 1 4.400 4.400l-7.900 7.900a1.600 1.600 0 0 1-2.200-2.200l7-7"/></svg>';
const PLAYBIG_ICON = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M8 5.200 18.500 12 8 18.800z" fill="currentColor"/></svg>';

/* A video is a card until it is clicked, and an <iframe> only after.
   Nothing is asked of YouTube while you are just reading the page: no iframe,
   no thumbnail, no cookie, no request at all. The click is the consent, and it
   is also what keeps a topic page as quick as it was before a video was on it. */
function videoCard(v, opt) {
  const o = opt || {};
  const t = v.start ? '&amp;t=' + v.start : '';
  return `<figure class="ytcard${o.inline ? ' ytinline' : ''}" data-yt="${esc(v.id)}"${v.start ? ` data-start="${v.start}"` : ''}>
      <button class="ytplay" type="button" aria-label="Play ${esc(v.caption || 'this video')}">${PLAYBIG_ICON}<span>Play</span></button>
      <figcaption class="ytcap"><span>${esc(v.caption || 'Video')}</span><a href="https://www.youtube.com/watch?v=${esc(v.id)}${t}" target="_blank" rel="noopener noreferrer">YouTube \u2197</a></figcaption>${o.kill ? `
      <button class="atkill" type="button" data-kill="video">Unlink</button>` : ''}
    </figure>`;
}

/* The panel itself. It is on every topic page, empty or not, because the
   author adds the first attachment from inside it. A reader with nothing to
   see never gets the button that opens it. */
function attachPanel(t) {
  const a = t.attach;
  const imgs = a.images.map(im => `<figure class="atshot" data-file="${esc(im.file)}">
        <a href="../attachments/${esc(t.id)}/${encodeURIComponent(im.file)}" target="_blank" rel="noopener"><img data-src="../attachments/${esc(t.id)}/${encodeURIComponent(im.file)}" alt="${esc(im.caption)}" loading="lazy" decoding="async"></a>
        <figcaption>${esc(im.caption)}</figcaption>
        <button class="atkill" type="button" data-kill="image">Remove</button>
      </figure>`).join('');
  return `<div class="atp" id="atPanel" aria-labelledby="atTitle" role="dialog" aria-modal="false" hidden>
    <div class="atp-head">
      <h2 id="atTitle">Rough work &amp; videos</h2>
      <button class="atp-x" id="atClose" type="button" aria-label="Close this panel">\u00d7</button>
    </div>
    <div class="atp-body">
      <div class="atp-empty" id="atEmpty"${(a.images.length || a.videos.length) ? ' hidden' : ''}>
        <p>Nothing attached to this topic yet.</p>
      </div>
      <section class="atp-sec" id="atShots"${a.images.length ? '' : ' hidden'}>
        <h3>Rough work</h3>
        <div class="atshots" id="atShotList">${imgs}</div>
      </section>
      <section class="atp-sec" id="atVids"${a.videos.length ? '' : ' hidden'}>
        <h3>Videos</h3>
        <div class="atvids" id="atVidList">${a.videos.map(v => videoCard(v, { kill: true })).join('')}</div>
      </section>
    </div>
    <div class="atp-add" id="atAdd" hidden>
      <div class="atp-key" id="atKey" hidden>
        <strong>This device does not have the publish key.</strong>
        <small>Type it once and it stays in this browser, the same as on your laptop.</small>
        <div class="atp-row">
          <input type="password" id="atKeyIn" placeholder="Publish key" autocomplete="off" spellcheck="false">
          <button class="atp-go" id="atKeyGo" type="button">Unlock</button>
        </div>
        <p class="atp-say" id="atKeySay" hidden></p>
      </div>
      <div class="atp-drop" id="atDrop" tabindex="0" role="button" aria-label="Add a picture">
        <strong>Paste, drop or choose a picture</strong>
        <small>Shrunk to 1600px and committed to the repo, so it shows on every device. This site is public.</small>
        <input type="file" id="atFile" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
      </div>
      <div class="atp-pend" id="atPend" hidden>
        <img id="atPendImg" alt="The picture you are about to attach">
        <input type="text" id="atCap" maxlength="90" placeholder="What does this picture show?" autocomplete="off">
        <div class="atp-row">
          <button class="atp-go" id="atSave" type="button">Attach it</button>
          <button class="atp-go atp-off" id="atCancel" type="button">Cancel</button>
        </div>
      </div>
      <button class="atp-go atp-wide" id="atDraw" type="button">Draw it here instead</button>
      <div class="atp-row">
        <input type="url" id="atUrl" placeholder="Paste a YouTube link" autocomplete="off" spellcheck="false">
        <button class="atp-go" id="atAddVid" type="button">Add video</button>
      </div>
      <p class="atp-say" id="atSay" hidden></p>
    </div>
  </div>${sketchPad()}`;
}

/* The sketchpad: a sheet of paper over the whole screen, for an Apple Pencil
   on an iPad. It is in the markup for everyone and shown to nobody without a
   publish key, the same bargain as the add box and the remove buttons. The
   point of it is the loop it removes -- draw in a notes app, screenshot,
   find the browser, attach -- by putting the paper on the page you are
   already reading. What comes out is an ordinary picture attachment. */
function sketchPad() {
  const inks = [
    ['#1b1b1f', 'Ink'], ['#6b7280', 'Grey'], ['#2563eb', 'Blue'], ['#0891b2', 'Teal'],
    ['#15803d', 'Green'], ['#65a30d', 'Olive'], ['#b45309', 'Amber'], ['#ea580c', 'Orange'],
    ['#c0392b', 'Red'], ['#db2777', 'Pink'], ['#7c3aed', 'Purple'],
  ].map(([c, name], i) => `<button class="sk-ink${i ? '' : ' on'}" type="button" data-ink="${c}" style="--c:${c}" aria-label="${name}" aria-pressed="${i ? 'false' : 'true'}"></button>`).join('');
  const nibs = [['1.4', 'Hair'], ['2.4', 'Thin'], ['4.5', 'Medium'], ['8', 'Thick'], ['14', 'Broad']]
    .map(([w, name], i) => `<button class="sk-nib${i === 2 ? ' on' : ''}" type="button" data-nib="${w}" aria-label="${name}" aria-pressed="${i === 2 ? 'true' : 'false'}"><i style="--n:${Math.max(3, Math.round(Number(w) * 1.15))}px"></i></button>`).join('');
  return `
  <div class="sk" id="skPad" role="dialog" aria-modal="true" aria-label="Draw rough work" hidden>
    <div class="sk-bar">
      <div class="sk-grp" role="group" aria-label="Tool">
        <button class="sk-t on" type="button" data-tool="pen" aria-pressed="true">Pen</button>
        <button class="sk-t" type="button" data-tool="mark" aria-pressed="false">Marker</button>
        <button class="sk-t" type="button" data-tool="cut" aria-pressed="false" title="Touch a line and the whole line goes">Erase</button>
        <button class="sk-t" type="button" data-tool="rub" aria-pressed="false" title="Rub out by hand, the way white-out works">Scrub</button>
      </div>
      <div class="sk-grp sk-inks" role="group" aria-label="Colour">${inks}<label class="sk-pick" title="Any other colour"><input type="color" id="skPick" value="#1b1b1f" aria-label="Any other colour"></label></div>
      <div class="sk-grp" role="group" aria-label="Nib">${nibs}</div>
      <div class="sk-grp">
        <button class="sk-t" type="button" id="skUndo" disabled>Undo</button>
        <button class="sk-t" type="button" id="skRedo" disabled>Redo</button>
        <button class="sk-t" type="button" id="skClear" disabled>Clear</button>
      </div>
      <div class="sk-grp" role="group" aria-label="Zoom">
        <button class="sk-t sk-sq" type="button" id="skOut" aria-label="Zoom out">&minus;</button>
        <button class="sk-t sk-z" type="button" id="skFit" aria-label="Fit the page on screen">100%</button>
        <button class="sk-t sk-sq" type="button" id="skIn" aria-label="Zoom in">+</button>
      </div>
      <div class="sk-grp" role="group" aria-label="Pages">
        <button class="sk-t sk-sq" type="button" id="skPrev" aria-label="Previous page" disabled>&lsaquo;</button>
        <span class="sk-page" id="skPageN" aria-live="polite">1/1</span>
        <button class="sk-t sk-sq" type="button" id="skNext" aria-label="Next page" disabled>&rsaquo;</button>
        <button class="sk-t" type="button" id="skAddPage">+ Page</button>
        <button class="sk-t" type="button" id="skDelPage" aria-label="Delete this page" disabled>Delete</button>
      </div>
      <label class="sk-only" id="skOnlyWrap" hidden><input type="checkbox" id="skOnly"> Pencil only</label>
      <span class="sk-gap"></span>
      <button class="atp-go" id="skDone" type="button" disabled>Use this drawing</button>
      <button class="atp-go atp-off" id="skCancel" type="button">Cancel</button>
    </div>
    <div class="sk-view" id="skView">
      <canvas id="skBase"></canvas>
      <canvas id="skLive"></canvas>
    </div>
    <p class="sk-hint" id="skHint">Draw with your finger, a mouse or an Apple Pencil. Pinch to zoom, two fingers to move the page, swipe sideways to turn the page. <strong>Erase</strong> takes off a whole line at a touch; <strong>Scrub</strong> rubs out by hand. Nothing leaves this page until you press <strong>Use this drawing</strong>.</p>
  </div>`;
}
function page({ root, title, description, bodyAttrs, body, scripts, v, head }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">${head ? '\n' + head : ''}
<script>(function(){document.documentElement.className+=" js";if(/^#t-/.test(location.hash))document.documentElement.setAttribute("data-home","list");try{var t=localStorage.getItem("sd-hub-theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t);var v=localStorage.getItem("sd-hub-view");if(v==="list")document.documentElement.setAttribute("data-view","list");if(localStorage.getItem("sd-hub-sidebar")==="0")document.documentElement.setAttribute("data-side","off");if(localStorage.getItem("sd-hub-autoscroll")==="1")document.documentElement.setAttribute("data-autoscroll","");if(localStorage.getItem("sd-hub-reading")==="1"){document.documentElement.setAttribute("data-reading","");var i=parseInt(localStorage.getItem("sd-hub-reading-intensity"),10);if(i>=10&&i<=100)document.documentElement.style.setProperty("--read-intensity",i/100)}}catch(e){}})()</script>
<link rel="icon" href="${ICON}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=Literata:opsz,wght@7..72,400;7..72,500;7..72,600;7..72,700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${root}assets/styles.css?v=${v}">
</head>
<body ${bodyAttrs} data-root="${root}" data-v="${v}">
${body}
${scripts.map(s => `<script src="${root}assets/${s}?v=${v}"></script>`).join('\n')}
</body>
</html>
`;
}

function topbar(root, hubTitle, opt) {
  var o = opt || {};
  return `<header class="topbar">
  <div class="topbar-in">
    ${o.side ? `<button class="theme-btn side-btn" id="sideBtn" type="button" aria-label="Hide sidebar" title="Hide sidebar" aria-expanded="true" aria-controls="sidebar">${SIDE_ICON}</button>` : ''}
    <a class="brand" href="${root}index.html"><span class="brand-mark" aria-hidden="true"></span><span class="brand-text">${esc(hubTitle)}</span></a>
    <div class="gsearch" role="search">
      <span class="gsearch-field"><svg class="gsearch-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="11" cy="11" r="6.500" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 16l4.500 4.500" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      <input id="gsearch" type="search" placeholder="Search all topics" autocomplete="off" spellcheck="false" role="combobox" aria-label="Search all topics" aria-expanded="false" aria-controls="gsearchList" aria-autocomplete="list"></span>
      <ul class="gsearch-list" id="gsearchList" role="listbox" aria-label="Suggestions" hidden></ul>
    </div>
    <a class="top-link top-home" href="${root}index.html">Home</a>
    <a class="top-link top-tags" href="${root}tags.html">Tags</a>
    <div class="tb-tools">
    <div class="reading">
      <button class="theme-btn" id="readBtn" type="button" aria-label="Reading mode" title="Reading mode" aria-expanded="false" aria-controls="readPanel">${BOOK_ICON}</button>
      <div class="read-panel" id="readPanel" hidden>
        <label class="read-row"><span><strong>Reading mode</strong><small>A warm tint that is easier on the eyes.</small></span><input type="checkbox" class="switch" id="readOn"></label>
        <label class="read-row col"><span>Intensity <output id="readVal" for="readRange">50%</output></span><input type="range" id="readRange" min="10" max="100" step="5" value="50"></label>
      </div>
    </div>
    ${o.attach ? `<button class="theme-btn" id="atBtn" type="button" aria-label="Rough work and videos" title="Rough work and videos (I)" aria-pressed="false" aria-controls="atPanel" hidden>${CLIP_ICON}<span class="at-n" id="atN" hidden></span></button>` : ''}
    ${o.listen ? `<button class="theme-btn" id="listenBtn" type="button" aria-label="Listen to this topic" title="Listen to this topic (L)" aria-pressed="false">${LISTEN_ICON}</button>` : ''}
    ${o.edit ? `<button class="theme-btn" id="editBtn" type="button" aria-label="Edit this topic" title="Edit this topic (E)" aria-pressed="false" hidden>${EDIT_ICON}</button>` : ''}
    ${o.ask ? `<a class="theme-btn ask-btn" id="askBtn" href="https://chatgpt.com/?temporary-chat=true" rel="noopener" aria-label="Discuss this topic in ChatGPT" title="Discuss this topic in ChatGPT">${ASK_ICON}</a>` : ''}
    <button class="theme-btn" id="scrollBtn" type="button" aria-label="Auto scroll" title="Auto scroll" aria-pressed="false">${SCROLL_ICON}</button>
    <button class="theme-btn" id="themeBtn" type="button" aria-label="Switch between light and dark theme">${THEME_ICON}</button>
    </div>
  </div>
</header>
<div class="autobar" id="autoBar" role="group" aria-label="Auto scroll">
  <button class="autobar-stop" id="scrollStop" type="button"><span class="autobar-sq" aria-hidden="true"></span>Stop</button>
  <input class="autobar-range" type="range" id="scrollRange" min="10" max="200" step="5" value="40" aria-label="Auto scroll speed">
  <output class="autobar-val" id="scrollVal" for="scrollRange">40 px/s</output>
  <span class="autobar-hint"><span class="hint-click">double-click anywhere to stop</span><span class="hint-tap">double-tap anywhere to stop</span></span>
</div>
${o.listen ? `<div class="playbar" id="playBar" role="group" aria-label="Listen to this topic">
  <button class="playbar-btn" id="playPrev" type="button" aria-label="Previous section" title="Previous section">${PREVSEC_ICON}</button>
  <button class="playbar-main" id="playToggle" type="button" aria-label="Pause">${PLAY_ICON}${PAUSE_ICON}</button>
  <button class="playbar-btn" id="playNext" type="button" aria-label="Next section" title="Next section">${NEXTSEC_ICON}</button>
  <span class="playbar-where" id="playWhere">Intro</span>
  <select class="playbar-sel" id="playVoice" aria-label="Voice"></select>
  <input class="playbar-range" type="range" id="playRate" min="0.7" max="1.8" step="0.1" value="1" aria-label="Speech speed">
  <output class="playbar-val" id="playRateVal" for="playRate">1.0&times;</output>
  <button class="playbar-stop" id="playStop" type="button">Stop</button>
</div>` : ''}`;
}

/* Words a developer would not say out loud to a teammate. TOPIC_STYLE.md part 8 lists the plain swaps. */
/* Length and visual budget. TOPIC_STYLE.md part 7.
   A topic is for learning, so it stays short and leans on diagrams. */
/* Read one topic file off disk and hand it to the shared reader. */
function parseTopic(file, sectionKeys, problems) {
  const id = path.basename(file, '.html');
  const at = `${path.basename(path.dirname(file))}/${path.basename(file)}`;
  const raw = fs.readFileSync(file, 'utf8');
  const read = readTopicText(id, raw, sectionKeys);
  for (const m of read.problems) problems.push(`${at}: ${m}`);
  if (read.topic) read.topic.raw = raw;
  return read.topic;
}

export function build() {
  /* ---- load content ---- */
  let hub = {};
  try { hub = JSON.parse(fs.readFileSync(path.join(CONTENT, 'hub.json'), 'utf8')); } catch (e) {}
  const hubTitle = hub.title || 'UnderTheHood';
  const hubIntro = hub.intro || '';

  /* A track is one group on the home page (Core Concepts, System Design, ...).
     Each track has a folder in content/topics/ and its own fixed list of
     sections, defined in content/hub.json and explained in formats/<track>.md. */
  const tracks = (Array.isArray(hub.tracks) && hub.tracks.length ? hub.tracks
    : [{ id: 'core-concepts', title: 'Core Concepts', description: '', sections: DEFAULT_SECTIONS }])
    .map(tr => ({ ...tr, topics: [] }));
  const trackById = new Map(tracks.map(tr => [tr.id, tr]));

  const topicsDir = path.join(CONTENT, 'topics');
  const problems = [], notes = [];

  for (const tr of tracks) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(tr.id || '')) problems.push(`hub.json: track id "${tr.id}" must use only small letters, digits and dashes`);
    if (!tr.title) problems.push(`hub.json: track "${tr.id}" needs a title`);
    const ok = Array.isArray(tr.sections) && tr.sections.length &&
      tr.sections.every(s => Array.isArray(s) && typeof s[0] === 'string' && typeof s[1] === 'string');
    if (!ok) { problems.push(`hub.json: track "${tr.id}" needs a "sections" list of [key, title] pairs`); tr.sections = []; }
    if (!fs.existsSync(path.join(ROOT, '.claude', 'skills', 'add-topic', 'tracks', tr.id + '.md'))) {
      notes.push(`.claude/skills/add-topic/tracks/${tr.id}.md is missing. Every track needs a playbook for the add-topic skill`);
    }
    const doc = path.join(ROOT, 'formats', tr.id + '.md');
    if (!fs.existsSync(doc)) notes.push(`formats/${tr.id}.md is missing. Every track needs a format file that explains its sections`);
    else {
      const text = fs.readFileSync(doc, 'utf8');
      const gone = tr.sections.map(s => s[0]).filter(k => !text.includes('`' + k + '`'));
      if (gone.length) notes.push(`formats/${tr.id}.md does not explain these sections from hub.json: ${gone.join(', ')}`);
    }
  }

  for (const e of (fs.existsSync(topicsDir) ? fs.readdirSync(topicsDir, { withFileTypes: true }) : [])) {
    if (e.isFile() && e.name.endsWith('.html')) {
      problems.push(`${e.name}: topic files must sit inside a track folder, for example content/topics/${tracks[0].id}/${e.name}`);
    }
    if (e.isDirectory() && !trackById.has(e.name)) {
      problems.push(`content/topics/${e.name}/: there is no track with this id in content/hub.json. Tracks: ${tracks.map(t => t.id).join(', ')}`);
    }
  }

  const topics = [];
  const byId = new Map();
  for (const tr of tracks) {
    const dir = path.join(topicsDir, tr.id);
    if (!fs.existsSync(dir)) continue;
    const keys = tr.sections.map(s => s[0]);
    const found = fs.readdirSync(dir).filter(f => f.endsWith('.html'))
      .map(f => parseTopic(path.join(dir, f), keys, problems))
      .filter(Boolean)
      .sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.title.localeCompare(b.title));
    for (const t of found) {
      t.track = tr;
      if (byId.has(t.id)) {
        problems.push(`${t.id}.html is in both ${byId.get(t.id).track.id}/ and ${tr.id}/. A topic file name must be unique across all tracks`);
        continue;
      }
      byId.set(t.id, t);
      tr.topics.push(t);
      topics.push(t);
    }
  }

  /* ---- cross-listing ----
     A topic lives in one folder, and that folder is its track: it is built as
     one page, its colour and its pager come from there. "alsoIn:" lets it be
     *shown* under other tracks too, the way a tag cuts across them. So each
     track has two lists: tr.topics, the ones that live there, and tr.shown,
     what the reader sees under it. Everything the reader looks at reads
     tr.shown; everything about the file itself stays on tr.topics. */
  const trackIds = new Set(tracks.map(tr => tr.id));
  for (const tr of tracks) tr.guests = [];
  for (const t of topics) {
    for (const id of (t.alsoIn || [])) {
      const tr = trackById.get(id);
      if (!tr || tr === t.track || tr.guests.includes(t)) continue;
      tr.guests.push(t);
    }
  }
  for (const tr of tracks) {
    tr.shown = tr.guests.length
      ? [...tr.topics, ...tr.guests].sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.title.localeCompare(b.title))
      : tr.topics;
  }

  /* ---- attachments ----
     content/attachments/<topic id>/ holds the pictures of rough work and the
     videos that go with a topic. Keyed by the id alone, because an id is
     unique across tracks, so moving a topic never orphans them.

     Whatever is in the folder IS the list. There is no manifest to keep in
     step and nothing to declare in the topic's header -- the same bargain as
     the tags page and the revision pages: the build sees the file, the reader
     sees the attachment. */
  for (const t of topics) t.attach = { images: [], videos: [] };
  for (const name of (fs.existsSync(ATTACH) ? fs.readdirSync(ATTACH) : [])) {
    if (name.startsWith('.')) continue;
    const dir = path.join(ATTACH, name);
    if (!fs.statSync(dir).isDirectory()) {
      problems.push(`content/attachments/${name}: an attachment belongs in a folder named after its topic, for example content/attachments/${topics[0] ? topics[0].id : 'some-topic'}/`);
      continue;
    }
    const t = byId.get(name);
    if (!t) {
      notes.push(`content/attachments/${name}/: there is no topic with this id, so nothing shows these. Rename the folder or delete it`);
      continue;
    }
    const vfile = path.join(dir, VIDEOS_FILE);
    const got = readAttachments(
      fs.readdirSync(dir),
      fs.existsSync(vfile) ? fs.readFileSync(vfile, 'utf8') : null,
      { file: `content/attachments/${name}`, sectionKeys: t.track.sections.map(x => x[0]) });
    problems.push(...got.problems);
    notes.push(...got.notes);
    t.attach = { images: got.images, videos: got.videos };
  }

  /* every rule a machine can check, from src/validate.mjs */
  const knownIds = new Set(topics.map(t => t.id));
  for (const t of topics) {
    const found = checkTopic(t, { file: `${t.track.id}/${t.id}.html`, knownIds, trackIds });
    problems.push(...found.problems);
    notes.push(...found.notes);
  }

  for (const tr of tracks) {
    const byOrder = {};
    for (const t of tr.topics) (byOrder[t.order] ||= []).push(t.id);
    for (const [order, list] of Object.entries(byOrder)) {
      if (list.length > 1) notes.push(`${tr.id}/: order ${order} is used by ${list.join(' and ')}; give each topic in a track its own number`);
    }
  }
  if (problems.length) {
    throw new Error('Build stopped. Fix these and run it again:\n  - ' + problems.join('\n  - '));
  }
  notes.forEach(n => console.warn('Note: ' + n));

  /* ---- tags: one registry for the whole site ----
     A tag belongs to no track: it is the cross-track way in, so Netflix or
     Kafka can pull topics out of five different tracks at once. */
  const tagBySlug = new Map();
  for (const t of topics) {
    for (const tag of t.tags) {
      let e = tagBySlug.get(tag.slug);
      if (!e) { e = { slug: tag.slug, label: tag.label, group: tag.group, topics: [] }; tagBySlug.set(tag.slug, e); }
      if (e.label !== tag.label) notes.push(`${t.track.id}/${t.id}.html: tag "${tag.label}" is spelt "${e.label}" elsewhere; use one spelling`);
      if (e.group !== tag.group) notes.push(`${t.track.id}/${t.id}.html: tag "${e.label}" is in group "${tag.group || 'general'}" here and "${e.group || 'general'}" elsewhere; use one group`);
      e.topics.push(t);
    }
  }
  const tagList = [...tagBySlug.values()]
    .sort((a, b) => b.topics.length - a.topics.length || a.label.localeCompare(b.label));
  const tagGroups = [...new Set(tagList.map(x => x.group))]
    .sort((a, b) => groupRank(a) - groupRank(b) || a.localeCompare(b))
    .map(g => ({ id: g, title: groupTitle(g), tags: tagList.filter(x => x.group === g) }));

  for (const t of topics) {
    t.secs = t.track.sections.filter(([k]) => t.sections[k]).map(([k, label]) => ({ key: k, label, html: t.sections[k] }));
    const words = t.secs.reduce((n, s) => n + plain(oneLang(noSvg(s.html))).split(' ').length, 0);
    t.minutes = Math.max(1, Math.round(words / 200));
  }

  /* ---- prepare output folders (only the parts this script owns) ---- */
  fs.rmSync(path.join(SITE, 'topics'), { recursive: true, force: true });
  fs.rmSync(path.join(SITE, 'assets'), { recursive: true, force: true });
  fs.mkdirSync(path.join(SITE, 'topics'), { recursive: true });
  fs.mkdirSync(path.join(SITE, 'assets'), { recursive: true });

  /* ---- attachment files ----
     Copied, not generated. These are the only binaries the site serves, and
     they are served from our own origin, which is why only the four picture
     types in src/validate.mjs ever get written here. */
  fs.rmSync(path.join(SITE, 'attachments'), { recursive: true, force: true });
  for (const t of topics) {
    if (!t.attach.images.length) continue;
    const to = path.join(SITE, 'attachments', t.id);
    fs.mkdirSync(to, { recursive: true });
    for (const im of t.attach.images) fs.copyFileSync(path.join(ATTACH, t.id, im.file), path.join(to, im.file));
  }

  /* ---- assets ---- */
  const css = fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8');
  const js = fs.readFileSync(path.join(SRC, 'app.js'), 'utf8');
  const index = topics.map(t => ({
    id: t.id,
    title: t.title,
    track: t.track.title,
    category: t.category,
    summary: t.summary,
    tags: t.tags.map(x => ({ label: x.label, slug: x.slug })),
    sections: t.secs.map(s => ({ key: s.key, label: s.label, text: plain(s.html) })),
  }));
  const indexJs = 'window.HUB_INDEX = ' + JSON.stringify(index) + ';\n'
    + 'window.HUB_TAGS = ' + JSON.stringify(tagList.map(x => ({ slug: x.slug, label: x.label, group: groupTitle(x.group), n: x.topics.length }))) + ';\n';
  fs.writeFileSync(path.join(SITE, 'assets', 'styles.css'), css);
  fs.writeFileSync(path.join(SITE, 'assets', 'app.js'), js);
  fs.writeFileSync(path.join(SITE, 'assets', 'search-index.js'), indexJs);

  /* ---- the "Add a topic" page's own assets ----
     The page builds a ChatGPT prompt out of the real rule files and checks
     the reply with the very module this build uses, so neither can drift
     from what the build actually accepts. */
  const styleDoc = fs.readFileSync(path.join(ROOT, 'TOPIC_STYLE.md'), 'utf8');
  const addData = {
    repo: hub.repo || '',
    branch: hub.branch || 'main',
    style: styleDoc,
    ids: topics.map(t => t.id).sort(),
    idTrack: Object.fromEntries(topics.map(t => [t.id, t.track.id])),
    tags: tagList.map(x => ({ slug: x.slug, label: x.label, group: x.group })),
    tagsByGroup: Object.fromEntries(tagGroups.map(g => [g.id, g.tags.map(x => x.label)])),
    tracks: tracks.map(tr => {
      const doc = path.join(ROOT, 'formats', tr.id + '.md');
      /* the shortest topic in the track: a worked example costs the fewest
         characters in a prompt someone has to paste by hand */
      const sample = tr.topics
        .map(t => ({ id: t.id, file: path.join(topicsDir, tr.id, t.id + '.html') }))
        .map(x => ({ ...x, text: fs.readFileSync(x.file, 'utf8') }))
        .sort((a, b) => a.text.length - b.text.length)[0];
      return {
        id: tr.id,
        title: tr.title,
        description: tr.description || '',
        sections: tr.sections,
        format: fs.existsSync(doc) ? fs.readFileSync(doc, 'utf8') : '',
        orders: tr.topics.map(t => ({ id: t.id, order: t.order })).sort((a, b) => a.order - b.order),
        example: sample ? { id: sample.id, text: sample.text } : null,
      };
    }),
  };
  /* ---- the in-page editor's own data ----
     The same shape as addData but without the format files and the worked
     examples, because this one is fetched from a topic page the moment
     someone asks to edit, not from a page built around it. */
  const editData = {
    ids: addData.ids,
    idTrack: addData.idTrack,
    tags: addData.tags,
    trackById: Object.fromEntries(tracks.map(tr => [tr.id, {
      id: tr.id,
      title: tr.title,
      sections: tr.sections,
      orders: tr.topics.map(t => ({ id: t.id, order: t.order })).sort((a, b) => a.order - b.order),
    }])),
  };

  const addJs = fs.readFileSync(path.join(SRC, 'add.js'), 'utf8');
  const editJs = fs.readFileSync(path.join(SRC, 'edit.js'), 'utf8');
  const validateJs = fs.readFileSync(path.join(SRC, 'validate.mjs'), 'utf8');
  const promptJs = fs.readFileSync(path.join(SRC, 'prompt.mjs'), 'utf8');
  const editDataJs = 'export default ' + JSON.stringify(editData) + ';\n';
  const v = crypto.createHash('sha1').update(css + js + indexJs + addJs + editJs + editDataJs + validateJs + promptJs).digest('hex').slice(0, 8);
  fs.writeFileSync(path.join(SITE, 'assets', 'add-data.js'), 'window.ADD_DATA = ' + JSON.stringify(addData) + ';\n');
  /* add.js imports validate.js itself, so the version has to go on that
     import too or a reader could keep an old copy of the checks */
  fs.writeFileSync(path.join(SITE, 'assets', 'add.js'), addJs
    .replace("'./validate.js'", `'./validate.js?v=${v}'`)
    .replace("'./prompt.js'", `'./prompt.js?v=${v}'`));
  fs.writeFileSync(path.join(SITE, 'assets', 'validate.js'), validateJs);
  /* the editor, loaded only when someone asks to edit a topic */
  fs.writeFileSync(path.join(SITE, 'assets', 'edit.js'), editJs
    .replace("'./validate.js'", `'./validate.js?v=${v}'`)
    .replace("'./edit-data.js'", `'./edit-data.js?v=${v}'`));
  fs.writeFileSync(path.join(SITE, 'assets', 'edit-data.js'), editDataJs);
  /* prompt.mjs imports validate.mjs; served as .js, it must import the .js */
  fs.writeFileSync(path.join(SITE, 'assets', 'prompt.js'),
    promptJs.replace("'./validate.mjs'", `'./validate.js?v=${v}'`));

  /* The rules, as a plain file per track. The "Open ChatGPT" link cannot
     carry the prompt itself -- it is about 60,000 characters and ChatGPT's
     ?q= gives out past roughly 48,000 encoded -- so the link sends a short
     brief and this address. Built from the same module the browser uses. */
  fs.rmSync(path.join(SITE, 'prompts'), { recursive: true, force: true });
  fs.mkdirSync(path.join(SITE, 'prompts'), { recursive: true });
  for (const tr of addData.tracks) {
    const head = [
      `How to write one topic for the ${tr.title} track of UnderTheHood.`,
      '',
      'The subject was given to you in the chat. Everything else you need is below.',
      'Follow it exactly and reply with the file only.',
      '',
      '===================================================================',
      '',
    ].join('\n');
    fs.writeFileSync(path.join(SITE, 'prompts', tr.id + '.txt'),
      head + promptBody(addData, tr.id, { example: true }) + '\n');
  }
  /* and one file for when nobody has picked a track, holding all eleven
     formats so ChatGPT can pick it the way TOPIC_STYLE.md says to */
  fs.writeFileSync(path.join(SITE, 'prompts', 'choose.txt'), promptChoose(addData) + '\n');

  /* ---- the topic files themselves, as plain text ----
     The editor on a topic page edits the file the page was built from, so it
     has to be able to read it. Served as .txt so a browser shows it rather
     than rendering it. The repository is public, so this gives away nothing
     that is not already on GitHub -- it only saves a round trip to another
     site, and guarantees the editor starts from exactly the source that built
     the page you are reading. */
  fs.rmSync(path.join(SITE, 'source'), { recursive: true, force: true });
  fs.mkdirSync(path.join(SITE, 'source'), { recursive: true });
  for (const t of topics) {
    fs.writeFileSync(path.join(SITE, 'source', t.id + '.txt'), t.raw.replace(/\r\n/g, '\n'));
  }
  const updated = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const footer = `<p class="sync">Your progress is saved in this browser only. Last updated on ${esc(updated)}.</p>`;
  const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  /* ---- home page ---- */
  const tagText = t => t.tags.map(x => x.label).join(' ');
  const tagLinks = (t, root) => t.tags.length
    ? `<p class="card-tags">${t.tags.map(x =>
        `<a class="tag" href="${root}tags.html#t-${esc(x.slug)}">${esc(x.label)}</a>`).join('')}</p>`
    : '';

  const card = (t, i, opt) => `
    <article class="topic-card" data-track="${esc(t.track.id)}" data-id="${esc(t.id)}" data-tags="${esc(t.tags.map(x => x.slug).join(' '))}" data-text="${esc((t.title + ' ' + t.summary + ' ' + t.category + ' ' + t.track.title + ' ' + tagText(t)).toLowerCase())}">
      <div class="card-main">
      <div class="card-top"><span class="cat">${esc(t.category)}</span>${(opt && (opt.track || opt.guest))
        ? `<span class="card-num card-track">${esc(t.track.title)}</span>`
        : `<span class="card-num">${String(i + 1).padStart(2, '0')}</span>`}</div>
      <h3><a href="topics/${esc(t.id)}.html"><span class="dot" data-dot="${esc(t.id)}" aria-hidden="true"></span>${esc(t.title)}</a></h3>
      <p class="card-sum">${esc(t.summary)}</p>
      ${tagLinks(t, '')}
      <p class="hits" hidden></p>
      </div>
      <div class="card-meta">
        <span class="mins">${t.minutes} min read · ${t.secs.length} sections</span>
        <select class="status-select" aria-label="Status of ${esc(t.title)}">
          <option value="not">Not started</option>
          <option value="progress">In progress</option>
          <option value="done">Completed</option>
        </select>
      </div>
    </article>`;

  const trackNav = `<nav class="track-nav" aria-label="Tracks"><a href="#" class="all" id="allTracks">‹ All tracks</a>${tracks.map(tr =>
    `<a href="#t-${esc(tr.id)}"${tr.shown.length ? '' : ' class="none"'}>${esc(tr.title)}<span>${tr.shown.length}</span></a>`).join('')}</nav>`;

  /* what the home page shows first: one tile per track, and nothing else */
  const trackTiles = `<div class="track-tiles" id="trackTiles">${tracks.map((tr, n) => tr.shown.length ? `
    <a class="track-tile" href="#t-${esc(tr.id)}" data-track="${esc(tr.id)}">
      <span class="tile-top"><span class="track-num">${String(n + 1).padStart(2, '0')}</span><span class="tile-count">${count(tr.shown.length, 'topic')}</span></span>
      <strong class="tile-title">${esc(tr.title)}</strong>
      <span class="tile-desc">${esc(tr.description || '')}</span>
      <span class="tile-progress"><span class="tile-bar" aria-hidden="true"><span></span></span><span class="tile-done"></span></span>
    </a>` : `
    <div class="track-tile is-empty">
      <span class="tile-top"><span class="track-num">${String(n + 1).padStart(2, '0')}</span><span class="tile-count">No topics yet</span></span>
      <strong class="tile-title">${esc(tr.title)}</strong>
      <span class="tile-desc">${esc(tr.description || '')}</span>
    </div>`).join('')}
  </div>`;

  const trackSections = tracks.map((tr, n) => `
  <section class="track${tr.shown.length ? '' : ' is-empty'}" id="track-${esc(tr.id)}" aria-labelledby="th-${esc(tr.id)}">
    <header class="track-head">
      <span class="track-num">${String(n + 1).padStart(2, '0')}</span>
      <div class="track-title"><h2 id="th-${esc(tr.id)}">${esc(tr.title)}</h2>${tr.description ? `<p>${esc(tr.description)}</p>` : ''}</div>
      <span class="track-count">${tr.shown.length ? count(tr.shown.length, 'topic') : 'No topics yet'}</span>
      <a class="revise-link" href="revise/${esc(tr.id)}.html">Revise this track \u203a</a>
    </header>${tr.shown.length ? `
    <div class="topic-list">${tr.shown.map((t, i) => card(t, i, t.track === tr ? undefined : { guest: true })).join('')}
    </div>` : ''}
  </section>`).join('');

  const home = `${topbar('', hubTitle)}
<main class="wrap" id="home">
  <header class="home-head">
    <p class="eyebrow">${count(topics.length, 'topic')} · ${count(tracks.length, 'track')}</p>
    <h1>${esc(hubTitle)}</h1>
    ${hubIntro ? `<p>${esc(hubIntro)}</p>` : ''}
    <a class="continue" id="continue" hidden></a>
    <details class="how">
      <summary>How to use this hub</summary>
      <ul>
        <li>This page shows the tracks, like Core Concepts and System Design. Click a track to see its topics. Every topic in a track follows the same fixed steps.</li>
        <li>Open a topic and just scroll. Each section opens by itself as you reach it. You can still fold or unfold any section by clicking its title, and a section you fold stays folded.</li>
        <li>Mark each topic as Not started, In progress, or Completed. Your progress is saved in this browser.</li>
        <li>Inside a track, switch between grid and list view with the two buttons next to the filters. Your choice is remembered.</li>
        <li>The book button at the top turns on reading mode: a warm tint that is easier on the eyes. Use its slider to make the tint lighter or stronger.</li>
        <li>The headphones button on a topic page reads it out loud, using your browser&rsquo;s own voice. It follows along on screen, opens each section as it reaches it, reads diagrams from their descriptions, and picks up where you left off. Press <kbd>L</kbd> to start or stop.</li>
        <li>The search box at the top works on every page. It suggests topics as you type, and it looks inside the topics too. Press <kbd>/</kbd> to jump to it, then use the arrow keys and Enter.</li>
        <li>Inside a track, the filter box narrows the list, and shows which sections mention your word.</li>
        <li>Every topic carries tags: the companies, tools and themes it touches. Click one, or open <strong>Tags</strong> at the top, to pull together every topic about Netflix or Kafka whichever track it sits in. Pick two tags to narrow it further.</li>
        <li>Every topic ends with a quick revision: a short summary of what you learnt.</li>
        <li>On the bigger diagrams, hover a box and everything it does not touch fades out, so you can see what talks to what. The little bar underneath walks the flow one arrow at a time. On a phone, tap a box instead.</li>
        <li>Got an interview tomorrow? Open a track and click <strong>Revise this track</strong>. Every topic in it, cut down to its summary, on one page you can filter, copy, print or listen to.</li>
      </ul>
    </details>
  </header>

  ${trackTiles}

  ${trackNav}
${topics.length ? `
  <div class="progress-row">
    <div class="progress-bar" aria-hidden="true"><span class="b-done" id="barDone"></span><span class="b-prog" id="barProg"></span></div>
    <div class="progress-text" id="progressText" aria-live="polite"></div>
  </div>

  <div class="controls">
    <input class="search" id="search" type="search" placeholder="Filter the topics below" aria-label="Filter the topics on this page" autocomplete="off">
    <div class="filters" role="group" aria-label="Filter by status">
      <button class="chip" type="button" data-filter="all" aria-pressed="true">All</button>
      <button class="chip" type="button" data-filter="not" aria-pressed="false">Not started</button>
      <button class="chip" type="button" data-filter="progress" aria-pressed="false">In progress</button>
      <button class="chip" type="button" data-filter="done" aria-pressed="false">Completed</button>
    </div>
    <div class="view-toggle" role="group" aria-label="Topic layout">
      <button class="view-btn" type="button" data-view="grid" aria-pressed="true" aria-label="Grid view" title="Grid view"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="1.500" y="1.500" width="5" height="5" rx="1.200" fill="currentColor"/><rect x="9.500" y="1.500" width="5" height="5" rx="1.200" fill="currentColor"/><rect x="1.500" y="9.500" width="5" height="5" rx="1.200" fill="currentColor"/><rect x="9.500" y="9.500" width="5" height="5" rx="1.200" fill="currentColor"/></svg></button>
      <button class="view-btn" type="button" data-view="list" aria-pressed="false" aria-label="List view" title="List view"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="1.500" y="2.500" width="13" height="2.400" rx="1.200" fill="currentColor"/><rect x="1.500" y="6.800" width="13" height="2.400" rx="1.200" fill="currentColor"/><rect x="1.500" y="11.100" width="13" height="2.400" rx="1.200" fill="currentColor"/></svg></button>
    </div>
  </div>
  <p class="no-match" id="noMatch" hidden></p>` : ''}

${trackSections}
  ${footer}
</main>`;

  fs.writeFileSync(path.join(SITE, 'index.html'), page({
    root: '', title: hubTitle, description: hubIntro || hubTitle,
    bodyAttrs: 'data-page="home"', body: home, scripts: ['search-index.js', 'app.js'], v,
  }));

  /* ---- tags page: the cross-track way in ----
         Tracks answer "what should I read next?". Tags answer "what do I know
         about Netflix?" or "where does Kafka come up?", and the answer usually
         sits in three different tracks. Pick more than one tag and the page
         narrows to the topics carrying all of them. */
  const tagCloud = tagGroups.map(g => `
    <section class="tag-group">
      <h2>${esc(g.title)}</h2>
      <div class="tag-cloud">${g.tags.map(x =>
        `<a class="tag tag-pick" href="#t-${esc(x.slug)}" data-tag="${esc(x.slug)}" data-label="${esc(x.label.toLowerCase())}" aria-pressed="false">${esc(x.label)}<span>${x.topics.length}</span></a>`).join('')}
      </div>
    </section>`).join('');

  const tagsBody = `${topbar('', hubTitle)}
<main class="wrap" id="tagsPage">
  <header class="home-head">
    <p class="eyebrow">${count(tagList.length, 'tag')} · ${count(topics.length, 'topic')}</p>
    <h1>Browse by tag</h1>
    <p>A tag ignores the tracks. Pick a company, a tool or a theme and every topic that touches it comes up, whichever track it lives in. Pick a second tag to narrow it down.</p>
  </header>
${tagList.length ? `
  <div class="controls">
    <input class="search" id="tagFilter" type="search" placeholder="Filter the tags" aria-label="Filter the tags" autocomplete="off">
    <button class="chip" type="button" id="tagClear" hidden>Clear tags</button>
  </div>

  <div class="tag-groups" id="tagGroups">${tagCloud}
  </div>
  <p class="no-match" id="noTag" hidden>No tag matches that.</p>

  <h2 class="tag-results-head" id="tagHead">All topics</h2>
  <div class="topic-list" id="tagResults">${topics.map(t => card(t, 0, { track: true })).join('')}
  </div>
  <p class="no-match" id="noTagTopic" hidden></p>` : `
  <div class="empty">
    <h2>No tags yet</h2>
    <p>Add a <code>tags:</code> line to a topic header and it shows up here.</p>
  </div>`}
  ${footer}
</main>`;

  fs.writeFileSync(path.join(SITE, 'tags.html'), page({
    root: '', title: `Browse by tag · ${hubTitle}`,
    description: 'Every topic on the hub, grouped by the companies, tools and themes it touches.',
    bodyAttrs: 'data-page="tags"', body: tagsBody, scripts: ['search-index.js', 'app.js'], v,
  }));

  /* ---- "Add a topic" page ----
         A way to add a topic without this repo on your machine: copy a prompt
         that carries the real rules, paste ChatGPT's reply back, and commit it
         straight to GitHub. The push is the deploy, as always. The page is not
         in the top bar on purpose: a reader has no use for it. */
  const addBody = `${topbar('', hubTitle)}
<main class="wrap add-page">
  <header class="home-head">
    <p class="eyebrow">For the author, not the reader</p>
    <h1>Add a topic from anywhere</h1>
    <p>Copy the prompt, give it to ChatGPT with your subject, paste the answer back here. This page runs the same checks the build runs, then hands the file to this site&rsquo;s own publisher, which commits it to GitHub with a token you never have to hold. The push is the deploy, so the topic is live about a minute later.</p>
  </header>

  <section class="add-step">
    <h2><span class="add-num">1</span> Copy the prompt</h2>
    <div class="add-row">
      <label class="add-field">
        <span>Track</span>
        <select id="track"></select>
      </label>
      <label class="add-field wide">
        <span>What is the topic about?</span>
        <input id="subject" type="text" placeholder="rate limiting, with the token bucket algorithm" autocomplete="off">
      </label>
    </div>
    <p class="add-note" id="trackNote"></p>
    <label class="add-check"><input type="checkbox" id="withExample" checked> Send a real topic from this track as an example</label>
    <p class="add-note" id="exampleNote"></p>
    <div class="add-actions">
      <button class="add-btn primary" id="copyPrompt" type="button">Copy the prompt</button>
      <a class="add-btn" id="openChat" href="https://chatgpt.com/?temporary-chat=true" rel="noopener">Open ChatGPT with it</a>
      <button class="add-btn quiet" id="showPrompt" type="button" aria-expanded="false">Show the prompt</button>
      <span class="add-dim" id="promptSize"></span>
    </div>
    <pre class="add-peek" id="promptPeek" hidden></pre>
    <p class="add-note">The prompt carries <code>TOPIC_STYLE.md</code>, this track&rsquo;s format file, every tag already in use and every file name already taken. It is rebuilt on every deploy, so it cannot fall behind the rules.</p>
    <p class="add-note"><strong>Open ChatGPT with it</strong> starts a temporary chat with your subject already written, and sends ChatGPT to <code>/prompts/&lt;track&gt;.txt</code> for the rules &mdash; all 60,000 characters of them do not fit in a link, and ChatGPT stops accepting one past about 48,000. If it cannot open that page it is told to say so rather than guess, and the full prompt is on your clipboard by then anyway. <strong>Copy the prompt</strong> needs no fetching at all, so it is the one to fall back on.</p>
  </section>

  <section class="add-step">
    <h2><span class="add-num">2</span> Paste the answer</h2>
    <label class="add-field wide">
      <span>The whole file ChatGPT gave you</span>
      <textarea id="paste" rows="12" spellcheck="false" placeholder="&lt;!--&#10;title: ...&#10;--&gt;&#10;&#10;&lt;!-- section: what --&gt;&#10;..."></textarea>
    </label>
    <label class="add-field">
      <span>File name</span>
      <input id="fileName" type="text" placeholder="rate-limiting" autocomplete="off" spellcheck="false">
    </label>
    <p class="add-note">Small letters, digits and dashes. It becomes the address: <code>/topics/&lt;file name&gt;.html</code>. Filled in from the title if you leave it empty.</p>
    <div class="add-results" id="results"></div>
  </section>

  <section class="add-step">
    <h2><span class="add-num">3</span> Publish</h2>
    <label class="add-field wide">
      <span>Publish key</span>
      <input id="token" type="password" placeholder="the PUBLISH_KEY from the Vercel project" autocomplete="off" spellcheck="false">
    </label>
    <p class="add-note">This is <strong>not</strong> a GitHub token. The GitHub token is an environment variable on the server (<code>GITHUB_TOKEN</code>) that only <code>/api/publish</code> can read, so it never reaches a browser. This key is <code>PUBLISH_KEY</code> from the same place: it opens that one endpoint, grants nothing on GitHub, and you can change it without touching the token.</p>
    <label class="add-check"><input type="checkbox" id="remember"> Keep it in this browser</label>
    <div class="add-actions">
      <button class="add-btn primary" id="publish" type="button" disabled>Commit and deploy</button>
      <button class="add-btn quiet" id="forget" type="button">Forget the key</button>
      <span class="add-dim" id="whyNot"></span>
    </div>
    <div class="add-result" id="publishResult"></div>
    <p class="add-note">The server checks the file again before it commits anything, with the same rules this page just ran, so nothing here depends on the checks above being honest. And a file that breaks the format fails the Vercel build, leaving the site that is already up exactly as it was.</p>
  </section>
  ${footer}
</main>
<script src="assets/add-data.js?v=${v}"></script>
<script type="module" src="assets/add.js?v=${v}"></script>`;

  fs.writeFileSync(path.join(SITE, 'add.html'), page({
    root: '', title: `Add a topic · ${hubTitle}`,
    description: 'Write a topic with ChatGPT and publish it straight to the site.',
    bodyAttrs: 'data-page="add"', body: addBody, scripts: [], v,
    /* a tool, not something anyone should land on from a search */
    head: '<meta name="robots" content="noindex, nofollow">',
  }));

  /* ---- revise pages: one per track, every topic boiled down to its
         revision list, for the morning of an interview ---- */
  fs.mkdirSync(path.join(SITE, 'revise'), { recursive: true });

  /* the one-line version that closes every topic's first section */
  function oneLiner(html) {
    const notes = String(html).match(/<(p|div) class="note">([\s\S]*?)<\/\1>/g) || [];
    if (!notes.length) return '';
    const last = notes[notes.length - 1].replace(/^<(p|div) class="note">/, '').replace(/<\/(p|div)>$/, '');
    const cut = last.replace(/^\s*One-line version:\s*/i, '');
    // the original read "One-line version: an index trades...", so it needs a capital now
    return cut.replace(/^([a-z])/, (m, ch) => ch.toUpperCase());
  }

  for (const tr of tracks) {
    const empty = !tr.shown.length;
    const cards = tr.shown.map((t, n) => {
      const rev = (t.secs.find(x => x.key === 'revision') || {}).html || '';
      const line = oneLiner((t.secs[0] || {}).html || '');
      const bullets = (rev.match(/<li>/g) || []).length;
      return `
    <details class="sec rev-topic" id="s-${esc(t.id)}" data-rev-topic="${esc(t.id)}" open>
      <summary>
        <span class="sec-num">${n + 1}.</span>
        <span class="sec-title">${esc(t.title)}</span>
        <span class="rev-meta"><span class="rev-dot" aria-hidden="true"></span>${t.category ? esc(t.category) + ' \u00b7 ' : ''}${bullets} points \u00b7 ${t.minutes} min</span>
        <span class="sec-toggle" aria-hidden="true">\u203a</span>${t.track === tr ? '' : `
        <span class="rev-from">Lives in ${esc(t.track.title)}</span>`}
      </summary>
      <div class="sec-body">
        ${line ? `<p class="note">${line}</p>` : ''}
        ${rev}
        <p class="rev-more"><a href="../topics/${esc(t.id)}.html">Read the full topic \u203a</a></p>
      </div>
    </details>`;
    }).join('');

    const allRev = tr.shown.map(t => (t.secs.find(x => x.key === 'revision') || {}).html || '').join(' ');
    const revWords = plain(allRev).split(/\s+/).filter(Boolean).length;
    const revMin = Math.max(1, Math.round(revWords / 200));
    const points = (allRev.match(/<li>/g) || []).length;

    const body = `<div class="readbar" aria-hidden="true"><span id="readbar"></span></div>
${topbar('../', hubTitle, { listen: !empty, ask: !empty })}
<main class="wrap rev-wrap" id="revise">
  <a class="back" href="../index.html#t-${esc(tr.id)}">\u2039 ${esc(tr.title)}</a>
  <p class="eyebrow">Revision \u00b7 ${empty ? 'nothing to revise yet' : `${count(tr.shown.length, 'topic')} \u00b7 ${points} points \u00b7 about ${revMin} min`}</p>
  <h1>Revise: ${esc(tr.title)}</h1>
${empty ? `  <p class="topic-intro">${tr.description ? esc(tr.description) + ' ' : ''}This track has no topics yet, so there is nothing to revise. The page is here so the link works the same on every track, and it will fill up by itself as topics are added.</p>
  <div class="empty">
    <p><strong>Nothing here yet.</strong></p>
    <p>Add a topic to <code>content/topics/${esc(tr.id)}/</code> and it will appear on this page, with its revision list, the next time the site is built.</p>
    <p><a href="../index.html">\u2039 Back to all tracks</a> \u00b7 <a href="index.html">See the tracks you can revise</a></p>
  </div>` : `  <p class="topic-intro">Every topic in this track, cut down to the summary it ends with. Read it top to bottom, or filter for the thing you are shaky on.</p>

  <div class="rev-bar">
    <input class="search" id="revFilter" type="search" placeholder="Find a point, like \u201cindex\u201d" aria-label="Filter the revision points" autocomplete="off">
    <div class="rev-acts">
      <button class="chip" type="button" data-all="open">Expand all</button>
      <button class="chip" type="button" data-all="close">Collapse all</button>
      <button class="chip" type="button" id="revCopy">Copy as text</button>
      <button class="chip" type="button" id="revPrint">Print</button>
    </div>
  </div>
  <p class="rev-hint">Press <kbd>L</kbd>, or the headphones button, to listen to the whole track.</p>
  <p class="no-match" id="revNone" hidden></p>

  <div id="article">${cards}
  </div>`}
  ${footer}
</main>`;

    fs.writeFileSync(path.join(SITE, 'revise', tr.id + '.html'), page({
      root: '../', title: `Revise ${tr.title} \u00b7 ${hubTitle}`,
      description: empty ? `${tr.title} has no topics yet.`
                         : `Every topic in ${tr.title}, cut down to its revision summary.`,
      bodyAttrs: `data-page="revise" data-track="${esc(tr.id)}" data-track-title="${esc(tr.title)}"`,
      body, scripts: ['app.js'], v,
    }));
  }

  /* an index, so /revise/ is a place you can go */
  {
    const rows = tracks.map(tr => {
      const allRev = tr.shown.map(t => (t.secs.find(x => x.key === 'revision') || {}).html || '').join(' ');
      const points = (allRev.match(/<li>/g) || []).length;
      const mins = Math.max(1, Math.round(plain(allRev).split(/\s+/).filter(Boolean).length / 200));
      return `
      <li><a class="${tr.shown.length ? '' : 'is-empty'}" href="${esc(tr.id)}.html"><strong>${esc(tr.title)}</strong><small>${tr.shown.length ? `${count(tr.shown.length, 'topic')} \u00b7 ${points} points \u00b7 about ${mins} min` : 'No topics yet'}</small></a></li>`;
    }).join('');
    const body = `${topbar('../', hubTitle)}
<main class="wrap rev-wrap">
  <a class="back" href="../index.html">\u2039 All tracks</a>
  <p class="eyebrow">Revision</p>
  <h1>Revise a track</h1>
  <p class="topic-intro">Every topic in a track, cut down to the summary it ends with. For the morning of an interview.</p>
  <ul class="rev-index">${rows}
  </ul>
  ${footer}
</main>`;
    fs.writeFileSync(path.join(SITE, 'revise', 'index.html'), page({
      root: '../', title: `Revise \u00b7 ${hubTitle}`,
      description: 'Revision summaries for every track.',
      bodyAttrs: 'data-page="revise-index"', body, scripts: ['app.js'], v,
    }));
  }

  /* ---- topic pages ---- */
  for (const t of topics) {
    const inTrack = t.track.topics;
    const i = inTrack.indexOf(t);
    const prev = inTrack[i - 1], next = inTrack[i + 1];
    const related = (t.prerequisites || []).map(id => byId.get(id)).filter(Boolean);

    const sideTopics = tracks.filter(tr => tr.shown.length).map(tr => `
    <h4 data-track="${esc(tr.id)}">${esc(tr.title)}</h4>
    <ul class="side-topics">${tr.shown.map(x =>
      `<li><a href="${esc(x.id)}.html"${x.id === t.id ? ' aria-current="page"' : ''}><span class="dot" data-dot="${esc(x.id)}" aria-hidden="true"></span>${esc(x.title)}</a></li>`).join('')}</ul>`).join('');
    const sideSecs = t.secs.map(s => `<li><a href="#s-${esc(s.key)}">${esc(s.label)}</a></li>`).join('');

    /* A video that named a section is dropped at the end of it, as well as
       showing in the panel. The section's own HTML is untouched: the topic
       file holds a line in videos.txt, never an <iframe>, which is why
       TOPIC_STYLE.md part 9 can go on forbidding one. */
    const sections = t.secs.map((s, n) => `
    <details class="sec" id="s-${esc(s.key)}"${n < 2 ? ' open' : ''}>
      <summary><span class="sec-num">${n + 1}.</span><span class="sec-title">${esc(s.label)}</span><span class="sec-toggle" aria-hidden="true">›</span></summary>
      <div class="sec-body">${s.html}${t.attach.videos.filter(v => v.section === s.key).map(v => videoCard(v, { inline: true })).join('')}</div>
    </details>`).join('');

    const body = `<div class="readbar" aria-hidden="true"><span id="readbar"></span></div>
${topbar('../', hubTitle, { side: true, listen: true, ask: true, edit: true, attach: true })}
<div class="wrap topic-layout">
  <nav class="sidebar" id="sidebar" aria-label="Topics and sections">${sideTopics}
    <h4>On this page</h4>
    <ol class="side-secs" id="sideSecs">${sideSecs}</ol>
  </nav>
  <article id="article">
    <a class="back" href="../index.html#t-${esc(t.track.id)}">‹ ${esc(t.track.title)}</a>
    <p class="eyebrow">${esc(t.track.title)}${t.category ? ' · ' + esc(t.category) : ''} · ${t.minutes} min read</p>
    <h1>${esc(t.title)}</h1>
    <p class="topic-intro">${esc(t.summary)}</p>
    <div class="status-row" role="group" aria-label="Topic status">
      <button type="button" class="status-btn s-not" data-s="not" aria-pressed="false">Not started</button>
      <button type="button" class="status-btn s-progress" data-s="progress" aria-pressed="false">In progress</button>
      <button type="button" class="status-btn s-done" data-s="done" aria-pressed="false">Completed</button>
    </div>
    ${t.tags.length ? `<div class="topic-tags">${t.tags.map(x =>
      `<a class="tag" href="../tags.html#t-${esc(x.slug)}">${esc(x.label)}</a>`).join('')}</div>` : ''}
    ${related.length ? `<div class="prereq">Related topics: ${related.map(p => `<a href="${esc(p.id)}.html">${esc(p.title)}</a>`).join(', ')}</div>` : ''}
    <div class="expand-row"><button class="linkish" type="button" data-all="open">Expand all</button><button class="linkish" type="button" data-all="close">Collapse all</button></div>
${sections}
    <div class="finish">
      <span>Finished reading?</span>
      <button type="button" class="finish-btn" id="finishBtn">Mark as completed</button>
      <a class="revise-link" href="../revise/${esc(t.track.id)}.html">Revise the whole track \u203a</a>
    </div>
    <nav class="pager" aria-label="Previous and next topic in ${esc(t.track.title)}">
      ${prev ? `<a href="${esc(prev.id)}.html"><small>Previous</small>${esc(prev.title)}</a>` : '<span></span>'}
      ${next ? `<a class="next" href="${esc(next.id)}.html"><small>Next</small>${esc(next.title)}</a>` : ''}
    </nav>
    ${footer}
  </article>
</div>
${attachPanel(t)}`;

    fs.writeFileSync(path.join(SITE, 'topics', t.id + '.html'), page({
      root: '../', title: `${t.title} · ${hubTitle}`, description: t.summary || t.title,
      bodyAttrs: `data-page="topic" data-topic="${esc(t.id)}" data-title="${esc(t.title)}" data-track="${esc(t.track.id)}" data-attach="${t.attach.images.length + t.attach.videos.length}"`,
      body, scripts: ['app.js'], v,
    }));
  }

  console.log(`Built ${count(topics.length, 'topic page')} in ${count(tracks.filter(tr => tr.shown.length).length, 'track')} (${tracks.length} tracks defined) + home page into ${path.relative(process.cwd(), SITE) || SITE}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { build(); }
  catch (e) { console.error(e.message); process.exit(1); }
}
