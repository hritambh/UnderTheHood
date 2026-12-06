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

   The content is checked here with the same src/validate.mjs the build uses,
   against the real content/ in this deployment. The browser's checks are a
   convenience; these are the ones that decide. */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { checkPaste } from '../src/validate.mjs';

const MAX_BYTES = 512 * 1024;   // the longest topic on the site is about 30 KB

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

async function github(s, urlPath, opt) {
  const o = opt || {};
  const r = await fetch('https://api.github.com/repos/' + s.repo + '/contents/' + urlPath + (o.query || ''), {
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

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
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

  /* the body arrives parsed on Vercel and as a stream when run locally */
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!body) {
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > MAX_BYTES) return send(res, 413, { error: 'That file is too big.' });
    }
    try { body = JSON.parse(raw); } catch (e) { return send(res, 400, { error: 'The body is not JSON.' }); }
  }

  const id = String(body.id || '').trim();
  const trackId = String(body.track || '').trim();
  /* ChatGPT may be the one that chose the track, and says so with a "track:"
     line in the header. The add page takes that line out before sending, but
     a caller that is not the add page might not, and the folder the file
     lands in already says which track it is. */
  const content = String(body.content || '').replace(
    /^(\s*<!--[\s\S]*?-->)/,
    m => m.replace(/^[ \t]*track:[ \t]*[a-z0-9-]*[ \t]*\r?\n/mi, ''));

  /* what the caller believed was already in the repo, if it said; see the
     409 below */
  const base = typeof body.base === 'string' ? body.base : null;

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
    return send(res, 400, { error: 'That file would break the build.', problems: checked.problems });
  }

  const filePath = `content/topics/${trackId}/${id}.html`;
  try {
    /* a file that is already there needs its sha, or GitHub refuses the write */
    let sha = null;
    const head = await github(s, filePath, { query: '?ref=' + encodeURIComponent(s.branch) });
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
    if (base !== null && sha) {
      const tidy = t => String(t).replace(/\r\n/g, '\n').replace(/\s*$/, '\n');
      let live = '';
      try { live = Buffer.from(head.json.content || '', 'base64').toString('utf8'); } catch (e) { live = ''; }
      if (live && tidy(live) !== tidy(base)) {
        return send(res, 409, {
          error: 'This topic has changed on ' + s.branch + ' since you opened it, so committing now would wipe out that change.',
        });
      }
    }

    const put = await github(s, filePath, {
      method: 'PUT',
      body: {
        message: (sha ? 'Update ' : 'Add ') + (checked.topic.title || id),
        content: Buffer.from(content.replace(/\r\n/g, '\n').replace(/\s*$/, '\n'), 'utf8').toString('base64'),
        branch: s.branch,
        sha: sha || undefined,
      },
    });
    if (!put.ok) {
      return send(res, 502, {
        error: `GitHub refused the commit (${put.status}): ${put.json.message || 'no reason given'}.`,
      });
    }

    return send(res, 200, {
      ok: true,
      updated: !!sha,
      branch: s.branch,
      path: filePath,
      commit: (put.json.commit && put.json.commit.html_url) || '',
      notes: checked.notes,
    });
  } catch (err) {
    return send(res, 502, { error: 'Could not reach GitHub: ' + (err && err.message ? err.message : err) });
  }
}
