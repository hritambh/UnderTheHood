/* POST /api/publish — commit one topic file to GitHub.

   This exists so the GitHub token never goes near a browser. The token is a
   Vercel environment variable, read here and used here; the only thing the
   author's browser ever sends is a publish key, which is useless anywhere
   except this one endpoint and can be changed without touching GitHub.

   Environment variables (set them in the Vercel project, not in the repo):
     GITHUB_TOKEN   a fine-grained token for this repo alone, Contents:
                    Read and write. Nothing else.
     PUBLISH_KEY    a long random string. The add page asks for this.

   With either one missing the endpoint refuses every request, so a fork of
   this repo cannot publish to anyone's site.

   Send:
     POST /api/publish
     x-publish-key: <PUBLISH_KEY>
     { "track": "core-concepts", "id": "rate-limiting", "content": "<!--\ntitle: ..." }

   An optional "base" says what the caller thinks is in the repo right now.
   The in-page editor sends it; if the branch has moved on since the page
   loaded, this answers 409 instead of overwriting the newer file.

   "draft": true commits to this topic's own draft branch instead of the live
   one, so Vercel builds a preview and the live site does not move. The branch
   name is worked out HERE from the id, never taken from the caller, so no
   request can aim a commit at a branch something else watches.

   "promote": true takes what is already on that draft branch, checks it, puts
   it on the live branch and deletes the draft. The caller sends no content for
   this -- the bytes come from the branch -- so a promote can only ever ship
   something that was already committed and checked once.

   "draft": true with "discard": true throws the draft branch away and commits
   nothing.

   GET /api/publish?track=<track>&id=<id>, with the same key, says whether that
   topic has a draft waiting and hands back its text. The editor asks on the
   way in, so it can offer to carry on from a draft rather than quietly commit
   over it. A GET with no id is still 405, so it stays a way to check that
   Vercel picked the function up at all.

   The content is checked here with the same src/validate.mjs the build uses,
   against the real content/ in this deployment. The browser's checks are a
   convenience; these are the ones that decide. */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  checkPaste, sniffImage, fileFromCaption, captionFromFile,
  youtubeId, parseVideos, readAttachments, removeVideoLine,
  MAX_ATTACH_BYTES, VIDEOS_FILE,
} from '../src/validate.mjs';

const MAX_BYTES = 512 * 1024;   // the longest topic on the site is about 30 KB
/* a picture arrives base64 inside JSON, so the body is about a third bigger
   than the file. This is the cap on reading the request at all; what counts
   is MAX_ATTACH_BYTES, checked against the decoded bytes below. */
const MAX_BODY = 1536 * 1024;

/* Vercel puts the files named by "includeFiles" in vercel.json at the same
   relative paths they have in the repo, but which directory the function runs
   from has changed between runtimes, so try the likely roots rather than bet
   on one. */
let ROOT = null;
function root() {
  if (ROOT) return ROOT;
  const here = path.dirname(fileURLToPath(import.meta.url));
  const tries = [process.cwd(), path.join(here, '..'), path.join(here, '..', '..'), here];
  for (const dir of tries) {
    if (fs.existsSync(path.join(dir, 'content', 'hub.json'))) return (ROOT = dir);
  }
  throw new Error('cannot find content/hub.json; check "includeFiles" in vercel.json');
}

/* read once per warm instance: this is deploy-time content and cannot change
   under us, because a commit makes a new deployment */
let SITE = null;
function site() {
  if (SITE) return SITE;
  const R = root();
  const hub = JSON.parse(fs.readFileSync(path.join(R, 'content', 'hub.json'), 'utf8'));
  const idTrack = {}, orders = {};
  for (const tr of hub.tracks) {
    orders[tr.id] = [];
    const dir = path.join(R, 'content', 'topics', tr.id);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.html')) continue;
      const id = f.slice(0, -5);
      idTrack[id] = tr.id;
      const m = fs.readFileSync(path.join(dir, f), 'utf8').match(/^order:\s*(\d+)\s*$/m);
      orders[tr.id].push({ id, order: m ? Number(m[1]) : 999 });
    }
  }
  return (SITE = {
    repo: hub.repo,
    branch: hub.branch || 'main',
    /* optional: where Vercel serves a branch, with {branch} standing in for
       the branch name. Empty means we only hand back the GitHub link. */
    preview: typeof hub.preview === 'string' ? hub.preview : '',
    trackById: Object.fromEntries(hub.tracks.map(tr => [tr.id, tr])),
    idTrack,
    orders,
    ids: Object.keys(idTrack),
  });
}

/* compare without leaking the answer in how long it takes */
function sameSecret(given, real) {
  const a = crypto.createHash('sha256').update(String(given)).digest();
  const b = crypto.createHash('sha256').update(String(real)).digest();
  return crypto.timingSafeEqual(a, b);
}

function send(res, code, body) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

/* one call to the repo's API; `where` is everything after /repos/<repo> */
async function git(s, where, opt) {
  const o = opt || {};
  const r = await fetch('https://api.github.com/repos/' + s.repo + where, {
    method: o.method || 'GET',
    headers: {
      'Authorization': 'Bearer ' + process.env.GITHUB_TOKEN,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'underthehood-publish',
    },
    body: o.body ? JSON.stringify(o.body) : undefined,
  });
  const text = await r.text();
  let json = {};
  try { json = text ? JSON.parse(text) : {}; } catch (e) {}
  return { status: r.status, ok: r.ok, json };
}

/* a file in the repo */
function github(s, urlPath, opt) {
  const o = opt || {};
  return git(s, '/contents/' + urlPath + (o.query || ''), o);
}

/* This endpoint writes to exactly two places: the live branch, and one draft
   branch per topic whose name it builds itself from an id it has already
   checked against /^[a-z0-9][a-z0-9-]*$/. There is no way to ask it for a
   branch by name. */
function draftBranch(id) { return 'draft/' + id; }

/* Vercel slugifies a branch into a host name; do the same so the preview link
   we hand back actually resolves. */
function branchUrl(s, branch) {
  return 'https://github.com/' + s.repo + '/tree/' + branch.split('/').map(encodeURIComponent).join('/');
}

function previewUrl(s, branch) {
  if (!s.preview) return '';
  const slug = branch.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return s.preview.split('{branch}').join(slug);
}

/* make the draft branch if this is the first draft of this topic */
async function ensureBranch(s, branch) {
  const got = await git(s, '/git/ref/heads/' + branch);
  if (got.status === 200) return false;
  if (got.status !== 404) {
    throw new Error(`GitHub said ${got.status} looking for ${branch}: ${got.json.message || 'no reason given'}`);
  }
  const from = await git(s, '/git/ref/heads/' + s.branch);
  if (from.status !== 200 || !from.json.object) {
    throw new Error(`Could not read ${s.branch} to branch from: ${from.json.message || from.status}`);
  }
  const made = await git(s, '/git/refs', {
    method: 'POST',
    body: { ref: 'refs/heads/' + branch, sha: from.json.object.sha },
  });
  if (!made.ok) throw new Error(`Could not make ${branch}: ${made.json.message || made.status}`);
  return true;
}

export default async function handler(req, res) {
  /* a GET that names a topic is the draft lookup; a bare GET is still the
     "did Vercel pick this function up" probe, and still answers 405 */
  let query = null;
  try { query = new URL(req.url || '/', 'http://localhost').searchParams; } catch (e) {}
  const lookup = req.method === 'GET' && query && query.get('id');

  if (req.method !== 'POST' && !lookup) {
    res.setHeader('Allow', 'GET, POST');
    return send(res, 405, { error: 'Use POST.' });
  }

  const key = process.env.PUBLISH_KEY, token = process.env.GITHUB_TOKEN;
  if (!key || !token) {
    return send(res, 503, {
      error: 'Publishing is not set up on this deployment. It needs PUBLISH_KEY and GITHUB_TOKEN as environment variables in the Vercel project.',
    });
  }

  const given = req.headers['x-publish-key'];
  if (!given || !sameSecret(given, key)) {
    /* slow every wrong answer down a little, since there is nothing here to
       keep a count in */
    await new Promise(r => setTimeout(r, 400));
    return send(res, 401, { error: 'Wrong publish key.' });
  }

  if (lookup) {
    let st;
    try { st = site(); } catch (e) { return send(res, 500, { error: e.message }); }
    const lid = String(query.get('id') || '').trim();
    const ltrack = String(query.get('track') || '').trim();
    if (!/^[a-z0-9][a-z0-9-]*$/.test(lid) || !st.trackById[ltrack]) {
      return send(res, 400, { error: 'Name a track and a topic id.' });
    }
    const where = draftBranch(lid);
    try {
      const got = await github(st, `content/topics/${ltrack}/${lid}.html`, {
        query: '?ref=' + encodeURIComponent(where),
      });
      if (got.status === 404) return send(res, 200, { exists: false, branch: where, branchUrl: branchUrl(st, where) });
      if (got.status !== 200) {
        return send(res, 502, { error: `GitHub said ${got.status}: ${got.json.message || 'could not read the draft'}.` });
      }
      return send(res, 200, {
        exists: true,
        branch: where,
        branchUrl: branchUrl(st, where),
        preview: previewUrl(st, where),
        content: Buffer.from(got.json.content || '', 'base64').toString('utf8'),
      });
    } catch (err) {
      return send(res, 502, { error: 'Could not reach GitHub: ' + (err && err.message ? err.message : err) });
    }
  }

  /* the body arrives parsed on Vercel and as a stream when run locally */
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!body) {
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > MAX_BODY) return send(res, 413, { error: 'That file is too big.' });
    }
    try { body = JSON.parse(raw); } catch (e) { return send(res, 400, { error: 'The body is not JSON.' }); }
  }

  /* ---- attachments ----
     A topic's rough work and its videos. These never touch a topic file, so
     none of the topic checking below applies to them; what guards this branch
     instead is that nothing the caller sends is used as a path.

       - the topic id is matched against the ids in this deployment, so it can
         only ever be a folder that belongs to a real topic;
       - the file name is built here from the caption by fileFromCaption, so a
         caption of "../../api/publish.js" becomes "api-publish-js.webp";
       - the extension comes from sniffImage, which reads the first bytes of
         the file. What the browser called it does not come into it.

     That last one is the important one. These files are served from this
     site's own origin, so a file that is really HTML or SVG would be a script
     running as us. SVG is refused outright, pictures are allowed only if their
     bytes say they are one of four raster formats, and the name they are saved
     under always ends in the extension the bytes earned. */
  if (body && body.kind === 'attachment') {
    let s;
    try { s = site(); } catch (e) { return send(res, 500, { error: e.message }); }

    const aid = String(body.id || '').trim();
    if (!/^[a-z0-9][a-z0-9-]*$/.test(aid) || !s.idTrack[aid]) {
      return send(res, 400, { error: 'That is not a topic on this site.' });
    }
    const track = s.trackById[s.idTrack[aid]];
    const dir = `content/attachments/${aid}`;
    const what = String(body.what || '');
    const branch = s.branch;

    /* read a file on the live branch; null when it is not there */
    const readFile = async where => {
      const got = await github(s, where, { query: '?ref=' + encodeURIComponent(branch) });
      if (got.status === 404) return null;
      if (got.status !== 200) throw new Error(`GitHub said ${got.status} reading ${where}: ${got.json.message || 'no reason given'}`);
      return { sha: got.json.sha, text: Buffer.from(got.json.content || '', 'base64').toString('utf8') };
    };
    /* Everything in the folder, as GitHub has it. A delete only ever names a
       file from THIS list, never a string the caller sent, so a "file" of
       "../../api/publish.js" cannot match anything and is simply not found. */
    const listDir = async () => {
      const got = await git(s, `/contents/${dir}?ref=${encodeURIComponent(branch)}`);
      if (got.status === 404) return [];
      if (got.status !== 200) throw new Error(`GitHub said ${got.status} reading ${dir}: ${got.json.message || 'no reason given'}`);
      return (Array.isArray(got.json) ? got.json : []).filter(x => x.type === 'file');
    };
    const drop = async (entry, message) => {
      const gone = await github(s, `${dir}/${entry.name}`, {
        method: 'DELETE',
        body: { message, sha: entry.sha, branch },
      });
      if (!gone.ok) throw new Error(`GitHub refused the delete (${gone.status}): ${gone.json.message || 'no reason given'}`);
      return gone.json;
    };
    const commit = async (where, buf, message, sha) => {
      const put = await github(s, where, {
        method: 'PUT',
        body: { message, content: buf.toString('base64'), branch, sha: sha || undefined },
      });
      if (!put.ok) throw new Error(`GitHub refused the commit (${put.status}): ${put.json.message || 'no reason given'}`);
      return put.json;
    };

    try {
      if (what === 'image') {
        let bytes;
        try { bytes = Buffer.from(String(body.data || ''), 'base64'); }
        catch (e) { bytes = null; }
        if (!bytes || !bytes.length) return send(res, 400, { error: 'There is no picture in that request.' });
        if (bytes.length > MAX_ATTACH_BYTES) {
          return send(res, 413, { error: `That picture is ${Math.round(bytes.length / 1024)} KB. Keep an attachment under ${Math.round(MAX_ATTACH_BYTES / 1024)} KB: this repo is public and git keeps every version of a binary for ever.` });
        }
        const ext = sniffImage(bytes);
        if (!ext) {
          return send(res, 415, { error: 'Those bytes are not a PNG, JPEG, WebP or GIF. SVG is refused on purpose: it is a document that can carry a script, and it would be served from this site\'s own origin.' });
        }
        const caption = String(body.caption || '').trim().replace(/\s+/g, ' ');
        if (!caption) return send(res, 400, { error: 'Give the picture a caption. It is the file name as well as the label.' });
        const name = fileFromCaption(caption, ext);
        const where = `${dir}/${name}`;
        const had = await readFile(where);
        const done = await commit(where, bytes, `${had ? 'Replace' : 'Attach'} ${captionFromFile(name)} (${aid})`, had && had.sha);
        return send(res, 200, {
          ok: true, kind: 'attachment', what: 'image',
          file: name, caption: captionFromFile(name), path: where, replaced: !!had,
          commit: (done.commit && done.commit.html_url) || '',
        });
      }

      if (what === 'video') {
        const vid = youtubeId(body.url);
        if (!vid) return send(res, 400, { error: 'That is not a YouTube link. Copy the address out of the browser, or paste the 11-character video id.' });
        const section = String(body.section || '').trim();
        const keys = (track.sections || []).map(x => x[0]);
        if (section && !keys.includes(section)) {
          return send(res, 400, { error: `There is no section "${section}" in ${track.title}. Sections: ${keys.join(', ')}` });
        }
        const caption = String(body.caption || '').trim().replace(/[|\r\n]+/g, ' ').replace(/\s+/g, ' ');
        const where = `${dir}/${VIDEOS_FILE}`;
        const had = await readFile(where);
        const before = had ? had.text.replace(/\s*$/, '') : '';
        const line = [vid, caption, section].join(' | ').replace(/(\s*\|)+\s*$/, '');
        const text = (before ? before + '\n' : '') + line + '\n';
        /* the same parse the build will run, before the commit rather than after */
        const checked = parseVideos(text, { file: where, sectionKeys: keys });
        if (checked.problems.length) return send(res, 400, { error: 'That would break the build.', problems: checked.problems });
        const done = await commit(where, Buffer.from(text, 'utf8'), `Attach a video to ${aid}`, had && had.sha);
        return send(res, 200, {
          ok: true, kind: 'attachment', what: 'video',
          video: checked.videos[checked.videos.length - 1], path: where,
          commit: (done.commit && done.commit.html_url) || '',
        });
      }

      /* ---- taking one away ----
         A picture is deleted outright. A video is only a line in videos.txt,
         so unlinking one rewrites that file and leaves every other line, and
         every comment, exactly where it was; when the last video goes the
         file goes with it rather than staying behind as a stub.

         Neither is a true delete: the repo is git, so the bytes are still in
         the history. What goes is the attachment -- off the page, out of the
         panel, off the next build. */
      if (what === 'remove') {
        const here = await listDir();
        if (!here.length) return send(res, 404, { error: 'This topic has nothing attached to it.' });

        if (body.video) {
          const vid = youtubeId(body.video);
          if (!vid) return send(res, 400, { error: 'Name the video to unlink by its id or its link.' });
          const entry = here.find(x => x.name === VIDEOS_FILE);
          if (!entry) return send(res, 404, { error: 'This topic has no videos attached to it.' });
          const had = await readFile(`${dir}/${VIDEOS_FILE}`);
          const cut = removeVideoLine(had ? had.text : '', vid);
          if (!cut.removed) return send(res, 404, { error: 'That video is not attached to this topic.' });
          const done = cut.empty
            ? await drop(entry, `Unlink the last video from ${aid}`)
            : await commit(`${dir}/${VIDEOS_FILE}`, Buffer.from(cut.text, 'utf8'), `Unlink a video from ${aid}`, entry.sha);
          return send(res, 200, {
            ok: true, kind: 'attachment', what: 'remove', video: vid, emptied: !!cut.empty,
            commit: (done.commit && done.commit.html_url) || '',
          });
        }

        const want = String(body.file || '');
        const entry = here.find(x => x.name === want && x.name !== VIDEOS_FILE);
        if (!entry) return send(res, 404, { error: 'There is no attachment by that name on this topic.' });
        const done = await drop(entry, `Remove ${captionFromFile(entry.name)} from ${aid}`);
        return send(res, 200, {
          ok: true, kind: 'attachment', what: 'remove', file: entry.name,
          commit: (done.commit && done.commit.html_url) || '',
        });
      }

      if (what === 'list') {
        const got = await git(s, `/contents/${dir}?ref=${encodeURIComponent(branch)}`);
        if (got.status === 404) return send(res, 200, { ok: true, images: [], videos: [] });
        if (got.status !== 200) return send(res, 502, { error: `GitHub said ${got.status} reading ${dir}.` });
        const names = (Array.isArray(got.json) ? got.json : []).filter(x => x.type === 'file').map(x => x.name);
        const vfile = names.includes(VIDEOS_FILE) ? await readFile(`${dir}/${VIDEOS_FILE}`) : null;
        const read = readAttachments(names, vfile ? vfile.text : null, { file: dir, sectionKeys: (track.sections || []).map(x => x[0]) });
        return send(res, 200, { ok: true, images: read.images, videos: read.videos, problems: read.problems });
      }

      return send(res, 400, { error: 'Say what to do: "image", "video" or "remove".' });
    } catch (err) {
      return send(res, 502, { error: (err && err.message) ? err.message : String(err) });
    }
  }

  const id = String(body.id || '').trim();
  const trackId = String(body.track || '').trim();
  /* ChatGPT may be the one that chose the track, and says so with a "track:"
     line in the header. The add page takes that line out before sending, but
     a caller that is not the add page might not, and the folder the file
     lands in already says which track it is. */
  let content = String(body.content || '').replace(
    /^(\s*<!--[\s\S]*?-->)/,
    m => m.replace(/^[ \t]*track:[ \t]*[a-z0-9-]*[ \t]*\r?\n/mi, ''));

  /* what the caller believed was already in the repo, if it said; see the
     409 below */
  const base = typeof body.base === 'string' ? body.base : null;

  /* where this commit is going. Both are plain flags: the branch itself is
     worked out below, from the id. */
  const wantDraft = body.draft === true;
  const promote = body.promote === true;

  if (Buffer.byteLength(content, 'utf8') > MAX_BYTES) return send(res, 413, { error: 'That file is too big.' });

  let s;
  try { s = site(); } catch (e) { return send(res, 500, { error: e.message }); }

  const track = s.trackById[trackId];
  if (!track) return send(res, 400, { error: `There is no track called "${trackId}".` });
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) {
    return send(res, 400, { error: 'The file name may only hold small letters, digits and dashes.' });
  }

  /* Rewriting a topic that is already in this track is a normal update, so
     its own name must not count as taken. The same name in a DIFFERENT track
     is a real clash -- topic pages are all served from /topics/, so two files
     with one name collide -- and that one has to be caught here. */
  const already = s.idTrack[id];
  const isUpdate = already === trackId;

  const filePath = `content/topics/${trackId}/${id}.html`;

  /* Throwing a draft away touches nothing that is live: the branch is scratch
     and the live file never had it. */
  if (wantDraft && body.discard === true) {
    const where = draftBranch(id);
    try {
      const gone = await git(s, '/git/refs/heads/' + where, { method: 'DELETE' });
      if (!gone.ok && gone.status !== 404 && gone.status !== 422) {
        return send(res, 502, { error: `GitHub said ${gone.status} deleting ${where}: ${gone.json.message || 'no reason given'}.` });
      }
      return send(res, 200, { ok: true, discarded: true, branch: where });
    } catch (err) {
      return send(res, 502, { error: 'Could not reach GitHub: ' + (err && err.message ? err.message : err) });
    }
  }

  /* A promote ships bytes that are already in the repo, so fetch them rather
     than letting the caller hand them over. */
  if (promote) {
    const from = draftBranch(id);
    let got;
    try {
      got = await github(s, filePath, { query: '?ref=' + encodeURIComponent(from) });
    } catch (err) {
      return send(res, 502, { error: 'Could not reach GitHub: ' + (err && err.message ? err.message : err) });
    }
    if (got.status === 404) {
      return send(res, 404, { error: `There is no draft of this topic. Nothing on ${from} to publish.` });
    }
    if (got.status !== 200) {
      return send(res, 502, { error: `GitHub said ${got.status} reading ${from}: ${got.json.message || 'no reason given'}.` });
    }
    try { content = Buffer.from(got.json.content || '', 'base64').toString('utf8'); }
    catch (e) { return send(res, 502, { error: 'Could not read the draft file from GitHub.' }); }
  }

  /* the same check the add page ran, but against this deployment's own
     content, so nothing here trusts what the browser said about it */
  const checked = checkPaste(content, {
    id,
    track,
    knownIds: s.ids,
    idTrack: isUpdate
      ? Object.fromEntries(Object.entries(s.idTrack).filter(([k]) => k !== id))
      : s.idTrack,
    tags: [],
    orders: (s.orders[trackId] || []).filter(o => o.id !== id),
  });
  if (checked.problems.length) {
    return send(res, 400, {
      error: promote
        ? 'That draft would break the build, so it stays on its branch.'
        : 'That file would break the build.',
      problems: checked.problems,
    });
  }

  try {
    /* A draft goes to this topic's own branch, made from the live one the
       first time. Everything else goes straight to the live branch. */
    const branch = wantDraft ? draftBranch(id) : s.branch;
    let madeBranch = false;
    if (wantDraft) {
      try { madeBranch = await ensureBranch(s, branch); }
      catch (err) { return send(res, 502, { error: err.message }); }
    }

    /* a file that is already there needs its sha, or GitHub refuses the write */
    let sha = null;
    const head = await github(s, filePath, { query: '?ref=' + encodeURIComponent(branch) });
    if (head.status === 200) sha = head.json.sha;
    else if (head.status !== 404) {
      return send(res, 502, {
        error: `GitHub said ${head.status}: ${head.json.message || 'could not read the repo'}. Check GITHUB_TOKEN: it needs Contents Read and write on ${s.repo}.`,
      });
    }

    /* The editor on a topic page sends the text it started from. If the file
       on the branch is no longer that text, something else has changed it
       since the page loaded -- another browser, a push from a laptop -- and
       committing would quietly throw that away. A sha is not enough on its
       own here: the editor would happily pass the sha it was given, so the
       check has to be on the content the author actually read. */
    if (base !== null && sha && !promote) {
      const tidy = t => String(t).replace(/\r\n/g, '\n').replace(/\s*$/, '\n');
      let live = '';
      try { live = Buffer.from(head.json.content || '', 'base64').toString('utf8'); } catch (e) { live = ''; }
      if (live && tidy(live) !== tidy(base)) {
        return send(res, 409, {
          error: wantDraft
            ? 'There is already a draft of this topic, and it is not what this page started from. Committing now would wipe it out.'
            : 'This topic has changed on ' + s.branch + ' since you opened it, so committing now would wipe out that change.',
          branch,
          draft: wantDraft,
          branchUrl: branchUrl(s, branch),
          preview: wantDraft ? previewUrl(s, branch) : '',
        });
      }
    }

    const title = checked.topic.title || id;
    const put = await github(s, filePath, {
      method: 'PUT',
      body: {
        message: wantDraft
          ? 'Draft: ' + title
          : (promote ? 'Publish draft: ' + title : (sha ? 'Update ' : 'Add ') + title),
        content: Buffer.from(content.replace(/\r\n/g, '\n').replace(/\s*$/, '\n'), 'utf8').toString('base64'),
        branch,
        sha: sha || undefined,
      },
    });
    if (!put.ok) {
      return send(res, 502, {
        error: `GitHub refused the commit (${put.status}): ${put.json.message || 'no reason given'}.`,
      });
    }

    /* The draft is on the live branch now, so the branch has done its job.
       The commit above already happened, so a failed delete is a leftover
       branch to mention, never a reason to call this a failure. */
    let leftover = '';
    if (promote) {
      const gone = await git(s, '/git/refs/heads/' + draftBranch(id), { method: 'DELETE' });
      if (!gone.ok && gone.status !== 404 && gone.status !== 422) {
        leftover = `The branch ${draftBranch(id)} could not be deleted (GitHub said ${gone.status}). Delete it on GitHub when you get a chance.`;
      }
    }

    return send(res, 200, {
      ok: true,
      updated: !!sha,
      draft: wantDraft,
      promoted: promote,
      madeBranch,
      branch,
      branchUrl: branchUrl(s, branch),
      preview: wantDraft ? previewUrl(s, branch) : '',
      live: !wantDraft,
      path: filePath,
      commit: (put.json.commit && put.json.commit.html_url) || '',
      notes: checked.notes,
      leftover,
    });
  } catch (err) {
    return send(res, 502, { error: 'Could not reach GitHub: ' + (err && err.message ? err.message : err) });
  }
}
