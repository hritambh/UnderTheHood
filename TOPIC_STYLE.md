# Topic style guide

How to write a topic for UnderTheHood.

This file holds the rules that are the same for every topic.
The one rule that beats all the others: a topic is for **learning**, not for reference. Moderate depth, short, and as visual as you can make it. Part 7 says what that means in numbers.
Each track also has its own format file in `formats/`, which lists the 12 sections for that track.
Read both before writing: this file, then `formats/<track>.md`.

## 1. Tracks: what goes where

The home page is split into eleven groups called **tracks**. Every topic belongs to exactly one.

| # | Track | Folder and format file | What it holds | Example topics |
|---|---|---|---|---|
| 1 | Core Concepts | `core-concepts` | One general idea used in many systems | Caching, Pagination, Rate Limiting |
| 2 | System Design | `system-design` | The full design of one product | URL Shortener, Chat App, News Feed |
| 3 | Internals & Deep Dives | `internals` | How one named tool works inside | How Kafka Stores Messages, PostgreSQL MVCC |
| 4 | Languages & Frameworks | `languages` | One feature of one language or framework | The Java Memory Model, Future vs CompletableFuture, The Node.js Event Loop |
| 5 | Incidents & Production Learnings | `incidents` | The story of one thing that broke | A Retry Storm That Took Down Checkout |
| 6 | Engineering Patterns & Practices | `patterns` | A named, reusable solution | Circuit Breaker, Outbox, Feature Flags |
| 7 | Database Engineering | `databases` | Using and running a database well | Indexes, Isolation Levels, Query Plans |
| 8 | Problem Solving & DSA | `dsa` | Algorithms, data structures, interview problems | Sliding Window, Two Pointers |
| 9 | Security Engineering | `security` | An attack and its defence | SQL Injection, XSS, Secrets Management |
| 10 | Engineering Decisions & Trade-offs | `decisions` | A choice between reasonable options | SQL vs NoSQL, Monolith vs Microservices |
| 11 | Work Experience & Projects & Prod Incidents | `experience` | One piece of work you did yourself — a project, or a production incident you fixed — written up to tell in an interview | Rebuilding the Lead Assignment Engine, Orphaned Search Indexes That Filled Up Redis |

### Picking the track

Ask these questions in order. The first "yes" wins.

1. Is it a piece of work the user did themselves, at a named employer? → `experience`
2. Is it the story of a real failure? → `incidents`
3. Is it a choice between two or three options ("X vs Y")? → `decisions`
4. Is it the whole design of one product? → `system-design`
5. Is it an algorithm, a data structure, or an interview coding problem? → `dsa`
6. Is it an attack, or a defence against attacks? → `security`
7. Is it about how one named tool works on the inside? → `internals`
8. Is it about using or running a database? → `databases`
9. Would the answer be different in another language? Is it one feature of one language or framework? → `languages`
10. Is it a named solution you could tell a teammate to "use here"? → `patterns`
11. Otherwise, it is a general idea. → `core-concepts`

Question 1 is about where the content comes from, not what shape it has, which is why it goes first. "How we moved reporting off the main database at Vymo" is `experience`, even though the same subject as a general idea would be `databases`.

That is also why a production incident **you** investigated and fixed stops at question 1 rather than question 2. It is your own work, and `experience` is the only track that may name the employer in the writing. Give it `alsoIn: incidents` (part 4b) so it is shown under Incidents & Production Learnings as well. Question 2 is for a failure that was not yours to fix: a public post-mortem, or something that happened to another team.

If two tracks still fit, pick the one whose format lets you say the most useful things, and say why in your report.
The same subject can appear in two tracks from two angles. "PostgreSQL MVCC" in `internals` and "Isolation Levels" in `databases` are both fine. They must not repeat each other. Each one links to the other in `related`.

Every format file has a "What does not belong here" part. Check it before you start.

## 2. Where a topic lives

- One topic = one file: `content/topics/<track>/<id>.html`
- The folder decides the track. To move a topic to another track, move the file. Its sections must then be rewritten for the new track's format.
- A topic can be **shown** under more than one track without moving, with the `alsoIn` header field. It still lives in one folder and is written to that track's format. See part 4b.
- The file name is the topic's id and its web address. `content/topics/patterns/circuit-breaker.html` becomes `/topics/circuit-breaker.html`.
- File name rules: small letters, digits and dashes only.
- A file name must be unique across all tracks.
- Don't rename a file after it is published. The id is used to save reading progress and to link topics.

## 3. File layout

A topic file has two parts: a header, then the sections.

```html
<!--
title: Caching
summary: Keeping a copy of slow-to-get data somewhere fast, so the next request does not pay the full cost again.
category: Performance
order: 40
related: database-sharding, pagination
tags: concept/Caching, concept/Performance, tech/Redis, company/BukuWarung
-->

<!-- section: what -->
<p>...</p>

<!-- section: why -->
<p>...</p>

... and so on, in the order from the track's format file
```

Rules:

- The header must be the first thing in the file.
- Each section starts with its marker on its own line: `<!-- section: key -->`.
- Everything after a marker, up to the next marker, is that section's content.
- Only the section keys of the topic's own track are allowed. The build stops on any other key.
- Section content is plain HTML. Only use the building blocks from part 6.

Each format file ends with an empty skeleton to copy.

## 4. Header fields

Each field is one line, written as `name: value`.

| Field | Needed? | What it is |
|---|---|---|
| `title` | Yes | The topic name. Shown on the card and as the page heading. Keep it under about 50 characters. |
| `summary` | Yes | One or two simple sentences. Shown on the card and under the page heading. Say what the thing is, not why it is great. |
| `category` | Yes | A short label inside the track, 1 to 3 words, like `Performance` or `Messaging`. Reuse one that the track already has when it fits. |
| `order` | Yes | A number. Lower numbers come first **inside the track**. Use steps of 10 (10, 20, 30) so a topic can be placed between two others later. |
| `related` | No | Ids of related topics, separated by commas. They can be in any track. Each id must be an existing file name without `.html`. |
| `alsoIn` | No | Other track ids this topic should also be shown under, separated by commas. It still lives in its own folder. See part 4b. |
| `tags` | Yes | Labels that cut across the tracks, separated by commas. See part 4a. |

### 4a. Tags

A track says what to read next. A tag says "everything that touches Kafka", and that answer is usually spread over four tracks. Tags are how the site is searched sideways: the **Tags** page (`/tags.html`) lists every tag with its count, the top search box suggests tags as you type (`tag:netflix` searches only tags), and the filter box inside a track matches tags too.

Write a tag as `group/Label`, or as a bare `Label` for the General group.

| Group | Holds | Examples |
|---|---|---|
| `company` | Which company this topic is tied to: whose interview asked about it, or (in `experience`) where the work was done. A tag, not a claim &mdash; see part 9 | `company/BukuWarung`, `company/Vymo`, `company/Neutrinos` |
| `tech` | A named tool, language, framework or protocol | `tech/Redis`, `tech/Java`, `tech/Spring Boot`, `tech/JWT` |
| `concept` | An idea the topic is about | `concept/Caching`, `concept/Indexing`, `concept/Concurrency` |
| `role` | How the topic gets used | `role/Interview`, `role/LeetCode` |
| `scale` | Size or load the topic is about | `scale/High Traffic` |

Rules:

- **Three to seven tags** per topic. Fewer and the topic is hard to find; more and every tag stops meaning anything.
- **Reuse a tag that already exists.** Before inventing one, look at `/tags.html` or grep the `tags:` lines in `content/topics/`. `Caching` and `Cache` are two tags and split the topic in half.
- The slug comes from the label alone, so `company/Netflix` and a bare `Netflix` are the same tag. The build prints a note if the same tag is spelt or grouped two different ways.
- Only the five groups above. The build stops on an unknown group.
- A company tag is a fact, not a claim. Tag `company/BukuWarung` when that company's interview actually asked about this topic; in `experience`, also when the work was done there. The tag says nothing about who the user works for, and it never licenses an employer name inside the writing &mdash; the "Private details" rule in part 9 still holds for every word of the topic.


### 4b. Showing one topic under more than one track

A track is a folder, and a topic has exactly one. That is what decides its format, its colour, its web address and the previous/next links at the bottom of its page. None of that changes.

But the same piece of work can honestly belong on two shelves. A production incident you fixed yourself is the clearest case: by the ten questions it is `experience`, because that is where it came from and the only track that may name the employer &mdash; and it is also the thing someone goes to **Incidents & Production Learnings** looking for.

`alsoIn` handles that, the way a tag cuts across tracks:

```
alsoIn: incidents
```

What happens:

- The topic appears in that track's list on the home page, in its `order`, and counts towards the track's tile, its count and its progress bar.
- It appears on that track's `/revise/<track>.html` page, with its revision list.
- Its card is **marked with the track it actually lives in**, instead of a number, so nobody has to wonder why an `experience` topic is sitting under Incidents.
- It keeps its own track's colour everywhere, so the topic looks the same wherever you meet it.
- Nothing else moves. One page is built, at the same address, with the same format and the same pager through its own track.

Rules:

- Ids only, comma separated, and each must be a real track id from `content/hub.json`. The build stops on one that isn't.
- A topic cannot list the track it already lives in, and cannot list the same track twice. The build stops on both.
- **Use it rarely.** Two tracks is a judgement that the topic is genuinely what someone browsing the second track is looking for. If you find yourself listing three, the topic is probably two topics.
- It is not a substitute for picking the right track. Run the ten questions first; `alsoIn` is for the second-best answer, not for ducking the first one.

## 5. Sections

Every track has exactly 12 sections. They are listed, in order, in the track's format file:

| Track | Format file |
|---|---|
| Core Concepts | `formats/core-concepts.md` |
| System Design | `formats/system-design.md` |
| Internals & Deep Dives | `formats/internals.md` |
| Languages & Frameworks | `formats/languages.md` |
| Incidents & Production Learnings | `formats/incidents.md` |
| Engineering Patterns & Practices | `formats/patterns.md` |
| Database Engineering | `formats/databases.md` |
| Problem Solving & DSA | `formats/dsa.md` |
| Security Engineering | `formats/security.md` |
| Engineering Decisions & Trade-offs | `formats/decisions.md` |
| Work Experience & Projects & Prod Incidents | `formats/experience.md` |

Rules that hold for every track:

- Write all 12 sections, in the order given. The site adds the section titles, so don't repeat them inside the content.
- Each format file has a "Must have" list. Every item on it is required.
- A section can be left out only if it truly does not apply. The build prints a note for every missing section, so nothing is left out by accident.
- Keep the whole topic near the target in part 7: about 2,500 words, a 12 to 13 minute read. All 12 sections still get written; each one is just short.
- A short section is not a thin one. Say the useful thing, then stop.
- The first section always ends with a one-line version in a note box.
- The last section is always `revision`.

The section keys and titles also live in `content/hub.json`, which is what the site is built from. If a format ever changes, change both places. The build prints a note when they disagree.

### The revision section

Every track ends with `revision`, and the rules are the same everywhere. It is only a summary of what the topic taught.

This list has a second job. The build collects every topic's `revision` into `/revise/<track>.html`, the page for revising a whole track before an interview, so these points are read on their own, away from the topic that explains them. That is why each one has to stand up by itself.

- It is one `<ul>` list of 6 to 10 points. No headings, no paragraphs around it. A topic that answers a cluster of questions at once &mdash; most of `languages`, and a `dsa` pattern topic covering several problems &mdash; runs to 12 or 13, because every question it answers needs a point someone can revise from. That is the only reason to go past 10: never padding, and never a second point making the first one's case again.
- Each point is one idea, in one or two short sentences.
- Follow the order the topic taught things.
- Each point must make sense by itself, so the list works as a quick refresher a week later.
- Nothing new. If a point is not explained earlier in the topic, it does not belong here.
- No test questions, no answers, no key-terms list, no scenario.

```html
<!-- section: revision -->
<ul>
<li>HTTP alone can’t let the server start a conversation.</li>
<li>Short polling asks every N seconds. It is simple, but wasteful and delayed.</li>
<li>Pick the simplest option that meets the freshness and direction needs.</li>
</ul>
```

## 6. Building blocks

Only these are styled. Anything else will look out of place. They are the same in every track.

### Text

```html
<p>A paragraph. Use <strong>bold</strong> for a key term the first time it appears,
<em>italics</em> for stress, and <code>inline code</code> for names like user_id.</p>

<ul>
  <li><strong>Label</strong>: explanation.</li>
</ul>

<ol>
  <li>First step.</li>
</ol>

<h4>A sub-heading inside a section</h4>
```

- `<h4>` is the only heading allowed inside a section. Never use `<h1>`, `<h2>` or `<h3>`.

### Note box

For a one-line version, a warning, or a side fact.

```html
<p class="note">One-line version: polling = “keep asking”, SSE = “server keeps talking”.</p>
```

Use `<div class="note">` instead of `<p class="note">` when the note holds a list.

### Code block

```html
<pre><code>// orders.controller.ts
const items: Array&lt;Order&gt; = await repo.find();
if (a &amp;&amp; b) { ... }</code></pre>
```

- Inside code, write `&lt;` for `<`, `&gt;` for `>`, and `&amp;` for `&`. Otherwise the browser reads them as HTML.
- Start with a comment that names the file, like `// orders.controller.ts`. For SQL, use `-- what this query does`.
- Keep lines under about 80 characters so they fit on a phone.
- Use NestJS / TypeScript for backend code and PostgreSQL for SQL, unless the format file or the topic says otherwise.
- A copy button is added to every code block by the site.

### 6a. The same code in two languages

A `dsa` topic shows every solution in **TypeScript and Java**. The two go in one
wrapper, each `<pre>` carrying a `data-lang`:

```html
<div class="code-tabs">
<pre data-lang="TypeScript"><code>// two-sum.ts
function twoSum(nums: number[], target: number) { ... }</code></pre>
<pre data-lang="Java"><code>// TwoSum.java
class Solution {
    int[] twoSum(int[] nums, int target) { ... }
}</code></pre>
</div>
```

The site turns that into tabs, with one copy button that copies whichever tab is
showing. The language the reader picks is remembered for every code block on
every page, so choosing Java once is enough. With JavaScript off, both blocks
simply show one after the other, each labelled &mdash; so nothing is lost.

Rules:

- The first `<pre>` is the tab that opens by default. In `dsa` that is TypeScript.
- Every `<pre>` inside the wrapper needs a `data-lang`, and no two may share one.
  The build checks both, and checks that no `data-lang` block sits loose outside a wrapper.
- Both versions must do the same thing and give the same answers. Run them.
- Keep the same variable names across the two, so the walkthrough table matches either one.
- Don't use this for a block that is a picture rather than code, like an ASCII tree.
- Outside `dsa`, a single `<pre><code>` is still the normal case. Backend code stays
  NestJS/TypeScript and SQL stays PostgreSQL, as above; a Java tab on a `CREATE INDEX`
  would say nothing.

### Table

Always wrap the table, so it can scroll sideways on a phone.

```html
<div class="table-wrap"><table>
<tr><th></th><th>Option A</th><th>Option B</th></tr>
<tr><td>Delay</td><td>Low</td><td>High</td></tr>
</table></div>
```

### Diagram

Diagrams are drawn as SVG inside the topic file. No image files.

```html
<div class="diagram">
<svg viewBox="0 0 640 200" role="img" aria-label="Request goes from user to API server to database">
<defs><marker id="ah-caching" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" class="ahead"/></marker></defs>

<rect x="20" y="70" width="120" height="50" rx="8" class="box"/>
<text x="80" y="100" text-anchor="middle" class="lbl">User</text>

<rect x="260" y="70" width="140" height="50" rx="8" class="box hi"/>
<text x="330" y="92" text-anchor="middle" class="lbl">API server</text>
<text x="330" y="109" text-anchor="middle" class="sub">checks the cache</text>

<line x1="140" y1="95" x2="258" y2="95" class="arr" marker-end="url(#ah-caching)"/>
</svg>
</div>
```

Classes to use:

| Class | Use it on | Looks like |
|---|---|---|
| `box` | `<rect>`, `<circle>` | Normal box |
| `box hi` | `<rect>`, `<circle>` | Highlighted box (the part being explained) |
| `box warn` | `<rect>`, `<circle>` | Warning box (a failure, a hot spot) |
| `box faintbox` | `<rect>` | Dashed, faded box (optional or removed part) |
| `lbl` | `<text>` | Bold label |
| `sub` | `<text>` | Small grey caption |
| `arr` | `<line>`, `<path>` | Main arrow or line |
| `arr dim` | `<line>`, `<path>` | Grey arrow (a reply, a side path) |
| `arr faint` | `<line>`, `<path>` | Very light line (paths not taken) |
| `arr warnline` | `<line>`, `<path>` | Warning-coloured line |
| `ahead` | the `<path>` inside a `<marker>` | Arrow head |
| `ahead-warn` | the `<path>` inside a `<marker>` | Warning-coloured arrow head |
| `box good` / `box bad` | `<rect>`, `<circle>` | Green or amber box: the right way against the wrong one |
| `lbl good` / `lbl bad` | `<text>` | The same, for a label on its own |
| `barbg` + `bar` | `<rect>` | A proportional bar and the track behind it. Two bars say "5 billion against 100,000" better than the sentence does |
| `bar bad` | `<rect>` | The expensive side of that comparison |
| `lane` | `<rect>` behind a group | A soft band marking a layer, a region or a lane |
| `lane plain` | `<rect>` | The same in grey, when the band is not the point |
| `ghost` | `<rect>`, `<path>` | A dashed outline: what used to be here, or what is about to be |
| `gone` | any element | Faded out: passed over, dropped, no longer in play |
| `leader` | `<line>`, `<path>` | A thin dotted line from a note to the thing it is about |
| `pill` | `<rect>` | A small tinted tag inside the picture, good for a running value |

Diagram rules:

- Keep the `viewBox` about 640 wide. The height can be anything.
- Never write colours in the SVG (`fill="#..."`, `stroke="red"`). The classes above switch colours for dark mode. Hard-coded colours break it.
- Give each marker a unique id, like `ah-<topic id>`. Two diagrams with the same marker id on one page will clash.
- Always add `role="img"` and an `aria-label` that says what the diagram shows.
- One idea per diagram. If it needs a legend to be understood, split it.
- A diagram's colours follow the track it is in, so the same markup is blue in `dsa` and teal in `system-design` without being told.

### A diagram that steps

An algorithm is a process, and one still picture of it is a poor substitute. When a topic is explaining something that *happens* &mdash; a pointer walking an array, a queue draining, a frontier spreading &mdash; draw one frame per moment and let the reader step through them:

```html
<div class="diagram" data-steps>
<svg viewBox="0 0 640 168" role="img" aria-label="...the whole sequence, in words...">
<g class="step" data-label="i = 0 &middot; start here"> ...one moment... </g>
<g class="step" data-label="i = 1 &middot; start fresh"> ...the next... </g>
<g class="step" data-label="i = 2 &middot; extend"> ...and so on... </g>
</svg>
</div>
```

The page builds a player: play, step back, step forward, and the frame's `data-label` shown beside it. It stops on its own at the last frame and when it scrolls out of sight.

Rules for a stepped diagram:

- Every frame is a `<g class="step">`, a direct child of the `<svg>`, each with a short `data-label`.
- **Keep every frame the same size and in the same place.** The reader is comparing them, so nothing should jump between frames except the thing that changed.
- Four to ten frames. Fewer is not worth a player; more and nobody reaches the end.
- The `aria-label` describes the **whole sequence**, not the first frame, because with JavaScript off only the first frame shows.
- Write the frames from the algorithm, not from memory. Running the real code and printing its state at each step is how `kadane-max-subarray` was drawn, and it is why the picture cannot disagree with the code beside it.
- A stepped diagram does not get the hover-and-dim treatment; it is already telling its own story.

Shapes that work, and when to reach for each:

| Shape | Good for | How it looks |
|---|---|---|
| Flow | A request or a message moving between parts | Boxes left to right, arrows between them |
| Numbered flow | Steps that happen in order | Same, with `1`, `2`, `3` on the arrows |
| Before and after | What a change fixes | One SVG split in two halves, with a label over each |
| Layers | What sits on top of what | Stacked bars, widest at the bottom |
| Fan-out | One thing talking to many | One box on the left, three on the right |
| Timeline | What happened when (incidents, locks, retries) | One horizontal line, ticks and `sub` captions |
| Side by side | Two options compared | Two small flows, one above the other, each with a title |

Keep the same shape all the way through a topic. A reader who learnt your boxes in section 3 should not have to learn new ones in section 6.

## 6b. Attachments: rough work and videos

A topic can carry two things that are **not** part of its argument: a picture of
the rough work you did while reading it, and a video worth watching alongside
it. They live outside the topic file, in a folder named after the topic:

```
content/attachments/<topic id>/
  Why-the-DP-table-fills-row-by-row.png
  Two-pointer-walk-on-paper.jpg
  videos.txt
```

Keyed by the id alone, because an id is unique across every track. Moving a
topic to another track never orphans its attachments.

**Whatever is in the folder is the list.** There is no manifest, and nothing to
declare in the topic's header. The build sees the file, the reader sees the
attachment, the same bargain as the tags page and the revision pages.

### A picture

`png`, `jpg`, `jpeg`, `webp` or `gif`. **The file name is the caption**: dashes
become spaces and the case is kept, so `Why-the-DP-table-fills-row-by-row.png`
reads back as "Why the DP table fills row by row". One thing to keep in step
instead of two, and renaming the file renames the caption.

Keep a picture under 700 KB. This repo is public and git keeps every version of
a binary for ever, so a 4 MB phone photo is 4 MB in the history for good. The
panel's own uploader shrinks to 1600px WebP before it commits, which turns a
typical photo into about 200 KB; if you add one by hand, shrink it yourself.

**SVG is not allowed here**, and not for the usual reason. An SVG is a document
that can carry a `<script>`, and these files are served from this site's own
origin, so one would run as us. Export it as a PNG.

### A video

One line per video in `videos.txt`:

```
<youtube url or id> | <caption> | <section key> | <start>
```

Everything after the link is optional, and a `#` line is a comment.

```
# the two that helped most
https://youtu.be/86CQq3pKSUw | Kadane on a whiteboard | idea
https://www.youtube.com/watch?v=xxxxxxxxxxx | The proof, if you want it | | 4m10s
```

Name a **section key** and the player is also dropped at the end of that
section, where the video is about that step. Leave it out and the video only
shows in the panel. The key must be one of the twelve in the track, and the
build stops if it is not.

### Why this does not break part 9

Part 9 still forbids an `<img>` or an `<iframe>` inside a topic file, and
`src/validate.mjs` still flags one. That rule is about **what you may write in a
topic**, and it is unchanged: here you write a file name or a URL, and the build
is what emits the markup. A topic file still holds nothing but text you typed.

A video is a card until it is clicked: no iframe, no thumbnail, no cookie, no
request to YouTube at all while you are only reading. Clicking play is both the
consent and the trigger, and the embed is the `youtube-nocookie` host. This is
why a topic page with a video on it loads exactly as fast as one without, and
it is not an optimisation to undo.

### Drawing one on the page

You do not have to go and make the picture somewhere else. The **Draw it here
instead** button in the panel, or the `D` key, covers the screen with a sheet
of white paper: pen, marker, eraser, five colours, three nibs, undo and redo.
Press **Use this drawing** and it arrives in the same caption box a photo would
have arrived in, and is committed by the same endpoint. Nothing about the
attachment is different afterwards &mdash; it is a WebP in the folder like any
other, and the caption is still its file name.

On a device that has never published from this site &mdash; a new iPad, say
&mdash; none of this shows up at all, because the publish key lives in one
browser. Open any topic with **`?key`** on the address: the panel opens
by itself with the field waiting. Type the key once and the page comes back
with the pencil, the uploader and the Draw button on it. `/add.html` does the
same job if you would rather go there: type the key and tick "Keep it in this
browser".

It is built for an Apple Pencil on an iPad, because the loop it removes is a
real one: draw in a notes app, screenshot it, find the browser, attach the
screenshot. Pressure varies the line. The first time a pen touches the paper,
**Pencil only** switches itself on and every touch after that is treated as a
palm and ignored. A finger or a mouse works too, for a quick arrow.

You can **zoom** with the + and &minus; buttons or by pinching, and move the page
with two fingers (or one, once "Pencil only" has switched itself on). You can
add **pages** with + Page and step between them with &lsaquo; and &rsaquo;, with the arrow
keys, or by swiping sideways; each page keeps its own undo, and each page that
has anything on it becomes its own attachment, captioned "Your caption 1",
"Your caption 2", and so on. There are eleven inks, a colour well for anything
else, and five nib widths.

There are **two erasers**. **Erase** takes off the whole line you touch, so a
tap is enough and you never have to scribble over anything; a whole sweep
counts as one undo. **Scrub** is the hand-worked one, white-out over whatever
is under it. Use Erase for a line you want gone and Scrub for a corner of one.

What is saved is **cropped to the ink**, not to the sheet, so a small sketch in
one corner does not commit a mostly-white picture. The drawing is flattened on
the way out: it is a picture from then on, and reopening the pad starts a new
sheet rather than carrying on with the old one.

### Taking one away

In the panel, each attachment has a **Remove** (or **Unlink**, for a video)
button, which asks once before it does anything. A picture is deleted. A video
is only a line in `videos.txt`, so unlinking one rewrites that file and leaves
the other lines, and your comments, exactly where they were; the file itself
goes when the last video does.

Neither is a true delete. This is a git repo, so the bytes stay in the history
&mdash; what goes is the attachment: off the page, out of the panel, off the
next build. If a picture should never have been published at all, treat it the
way you would a leaked key: removing it from the site is not the same as
removing it from the internet.

You can always do it by hand instead: delete the file in `content/attachments/`
and the next build forgets it.

### Attachments are public

They are committed and deployed like everything else, so they show on every
device you read on &mdash; and to anyone who opens the page. A photo of a
notebook page is a photo of whatever else is on that notebook page. The rule
about private details in part 9 covers pictures exactly as it covers prose.

## 7. Depth, length and visuals

A topic exists so the reader can **understand the idea, explain it to someone else, and use it**. It is not a reference manual. Anything that does not serve those three things is cut.

### Length budget

| | Target | Hard limit |
|---|---|---|
| Whole topic | about 2,500 words (a 12 to 13 minute read) | none; the build only notes it past the track's own number |
| One section | 100 to 200 words | none |
| One paragraph | 2 to 4 sentences | 5 sentences |

`npm run build` prints a `Note:` when a topic or a section goes over the hard limit. The reading time is shown on the card and under the page title.

Two tracks sit above that on purpose, because one topic there answers a whole cluster of questions: `languages` aims at **about 3,500 words** (noted past 5,200) and `dsa` at **about 3,000** (noted past 5,000) for a pattern topic that works through several problems. `security` sits at **about 2,800** (noted past 4,000). And in `security` and `core-concepts` the `interview` section gets 560 words instead of 400, because the format gives it three sub-parts of its own. Everything else is noted past 3,600.

**2,500 is a suggestion, not a limit.** It never blocks anything, and writing is never trimmed just to land under it. What is never acceptable is padding: a long topic has to be long because every part of it earns its place, not because the cutting pass was skipped. `system-design` usually lands at the top of the range, because its format carries an estimates table, an endpoint table, a schema, a failure table, a scaling table and an interview plan on top of the prose. Tables and schemas are scanned, not read line by line, so the same word count is a shorter sitting. Its `deepDives` section holds 2 to 4 sub-dives, so that one section is allowed 500 words instead of 300.

A topic that runs long is not more useful. It just means the cutting pass has not happened yet.

### Moderate depth

Cover these, and stop:

- what it is, in plain words
- the problem it solves
- how it works, at the level you could draw on a whiteboard
- where you would use it, and where you would not
- what it costs
- the mistakes people make

Leave out:

- every option, flag and config knob. Give the two or three that matter.
- long chains of edge cases and "but what if"
- history, version-by-version changes, vendor comparisons
- a second and third example that make the same point as the first
- deep internals that only make sense to someone who already knows the thing

Test for a paragraph: **would you say this at a whiteboard in 30 seconds?** If not, cut it, or turn it into a diagram or a table.

### Visual first

Reach for a picture before a paragraph.

- Every topic needs **at least two diagrams**. Three is better. One of them belongs in the section that explains how the thing works.
- A diagram **replaces** prose, it is not added next to it. After drawing one, delete the sentences that say the same thing and leave one line pointing at it.
- Label the parts inside the diagram with `sub` captions instead of explaining them underneath.

| What you are explaining | Use |
|---|---|
| Something moving between parts | A diagram with arrows |
| Two or more options compared | A table |
| Steps in order | A numbered list, or a numbered diagram |
| What a change fixes | One before-and-after diagram |
| Trade-offs | A bullet list, each item starting with a bold "X vs Y." label |
| Maths | The steps, each result in bold |
| Why it matters, and the story | Prose. This is the only place for it. |

Three paragraphs in a row with no list, table, diagram or code block between them is a sign something should have been drawn.

### The cutting pass

Short writing takes a second pass. Always do it:

1. Run `npm run build` and read the reading time.
2. Take the longest section. Find what it repeats, and cut that.
3. Take the longest explanation still standing, and turn it into a diagram or a table.
4. Cut every sentence that would not change what the reader does.
5. Build again. Repeat until every sentence left is earning its place.

## 8. Writing style

The same in every track.

### Language: plain English

Topics are written in **English**. Not Hinglish, not Hindi in Roman script &mdash; English.

The site was written in Hinglish for a while and has been moved back. If you are editing an
older topic and find Hindi in it, that is a leftover: rewrite the sentence in English.

The bar is not &ldquo;correct English&rdquo;. It is **simple English**:

- Short sentences. One idea each.
- Everyday words. If you would not say it out loud to a colleague, don't write it.
- No long or academic words where a short one does the job. The table below is the start of
  that list, not the end of it.
- Technical terms stay, because they are the vocabulary of the job: *shard key, idempotent,
  cursor, race condition*. Explain each one once in plain words, then use it freely.

The test is the same one it always was: **read the sentence out loud.** If it sounds like a
lecture or a docs page, rewrite it.


### Tone: one developer explaining to another

Write the way you would explain it to a teammate at a whiteboard. Not like a textbook, a docs page, or a blog post.

- Use plain, everyday words. If you would not say the word out loud to a colleague, don't write it.
- Talk to the reader. Use "you" and "we": "Say you have a table with 10 million rows."
- Keep sentences short. Most should be under 20 words, with one idea each. If a sentence has two commas and a "which", split it.
- Say what happens, directly. Use active voice.
- Contractions are fine: don't, it's, can't.
- Technical terms are fine. Words like "shard key", "idempotent" and "cursor" are the vocabulary of the job. Explain each one once in plain words, then use it freely. This rule is about the words around the terms.
- Test: read it out loud. If it sounds like a lecture, rewrite it.

Plain words to use:

| Don't write | Write |
|---|---|
| utilize, leverage | use |
| facilitate | help, let |
| in order to | to |
| prior to | before |
| subsequently | then, after that |
| consequently, thus, hence, therefore | so |
| furthermore, moreover, additionally | also |
| whereas | but, while |
| nevertheless, nonetheless | still, but |
| numerous | many |
| sufficient | enough |
| approximately | about |
| obtain | get |
| commence | start |
| mitigate | reduce, avoid |
| regarding, with respect to, pertaining to | about |
| necessitates | needs |
| comprises | has, is made of |
| seamless, paradigm, pivotal, paramount, plethora, myriad, delve | drop the word and say the plain thing |

The build prints a `Note:` when it finds one of these words in a topic.

Before and after:

- Before: "Offset pagination necessitates that the database traverse and subsequently discard all preceding rows."
- After: "With offset, the database has to read the first million rows and throw them away."

- Before: "In order to mitigate this issue, one may utilize a cursor."
- After: "To avoid this, use a cursor."

### Changing the language of an existing topic

A language pass changes words. Nothing else.

- Don't remove, regenerate or replace a diagram, an image or any other visual asset.
- Don't change an image path, filename, reference or asset location.
- **Leave every SVG's geometry and its marker ids exactly as they are.** The interactive diagrams work out which arrow touches which box from those coordinates at runtime, so moving a number breaks them silently.
- Keep the layout, the section order, the tables and the code blocks.
- You may reword a diagram's `sub` caption or its `aria-label` where the new style genuinely needs it. That is editing text inside a picture, not redrawing the picture.

### Other writing rules

- Explain every technical term the first time it is used, in the same sentence or the next one.
- Start from the problem, then the idea, then the details.
- Prefer a concrete example over a general statement.
- Use real numbers, and show the maths: `10,000 users ÷ 5 s = 2,000 requests/s`.
- Say when numbers are made up for the example. Never present them as benchmarks.
- Be honest about costs. Every "good" needs a matching "bad".
- Be accurate. Don't invent facts, limits, version details or quotes. If you are not sure, check it or leave it out.
- No filler ("it is important to note that", "in today's world").
- Don't praise the technology. Describe it.
- Use curly quotes in normal text (“like this”, don’t), and straight quotes inside code.
- When you mention another topic, name it and add it to `related` in the header. Don't re-teach what another topic already covers. Give it one or two sentences and link.

## 9. Not allowed

- `<script>` tags. The build stops if it finds one.
- `onclick` and other inline event handlers.
- `<h1>`, `<h2>`, `<h3>` inside a section.
- Images, iframes, or anything loaded from another website. This is about what you write **in a topic file**, and it is not softened by part 6b: an attachment is a file name or a URL in `content/attachments/`, and the build is what turns it into a picture or a player.
- Inline colours (`style="color:..."`, `fill="#..."`).
- A line that looks like `<!-- section: ... -->` inside the content. The build reads it as a new section.
- **Private details.** This site is public. Never write a real customer's name, internal host names or URLs, real keys or passwords, or real customer data. This matters most in `incidents`, and applies everywhere.
  The user's **own** employers may be named in a topic's **writing**, but only in the `experience` track, where the write-up is the user's own work and is kept to what they would say in a public interview. See `formats/experience.md`. Outside `experience`, no employer name goes in the prose, the code, a diagram or an example.
  A `company/` **tag** is a different thing and is allowed on any topic. It does not say the user worked there and it does not put the name in the writing: it records **which company's interview asked about this**, so the whole set can be pulled up from one page before that interview. `company/BukuWarung` on a DSA topic means "this came up in a BukuWarung interview", not "I work at BukuWarung". Keep it to that: never tag a company to imply a relationship that isn't there, and never let the tag pull private detail about the interview into the topic itself.
- Text copied from a book, a course, or another website.

## 10. Checklist before publishing

- [ ] The file is in the right track folder (part 1), and the file name is small letters, digits and dashes.
- [ ] Header has `title`, `summary`, `category`, `order`, `tags`.
- [ ] Every id in `related` is an existing topic file.
- [ ] Three to seven tags, each from a group in part 4a, and every one of them already used elsewhere on the site unless the topic genuinely brings something new.
- [ ] All 12 sections of the track's format are there, in order, or one is left out on purpose.
- [ ] Every item in the format file's "Must have" list is there.
- [ ] Every new term is explained where it first appears.
- [ ] The language is plain English throughout: no Hindi words, short sentences, and no long word where a short one would do.
- [ ] The tone is developer to developer, with no words from the "Don't write" list.
- [ ] The topic's length is deliberate. 2,500 words is the usual shape, and going past it is fine when the subject earns it.
- [ ] At least two diagrams, and every comparison of options is a table, not prose.
- [ ] The cutting pass (part 7) has been done, not just planned.
- [ ] Code uses `&lt;`, `&gt;`, `&amp;`.
- [ ] In `dsa`, every solution has both a TypeScript and a Java tab (part 6a), and both were run.
- [ ] Tables are wrapped in `<div class="table-wrap">`.
- [ ] Diagrams have no hard-coded colours and a unique marker id.
- [ ] Revision is only a summary list, with nothing in it that the topic did not teach.
- [ ] No private details, and nothing copied.
- [ ] `npm run build` finishes with no errors and no lines starting with `Note:`.
- [ ] `npm run preview` shows the topic correctly in light and dark mode, and on a narrow window.

## 11. Publishing

```
npm run build       # check the files and rebuild site/
npm run preview     # look at it on http://localhost:4173
git push            # a push to main goes live automatically
```

The build stops and lists what to fix if a topic file breaks the format.
A failed build leaves the last good site in place.
