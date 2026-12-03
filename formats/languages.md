# Format: Languages & Frameworks

Folder: `content/topics/languages/`

Read `TOPIC_STYLE.md` first. This file only adds what is special about this track.

## What belongs here

One feature of one language or one framework, explained the way a backend developer meets it.
Examples: "Runtime vs compile-time polymorphism in Java", "The Java memory model", "Future vs CompletableFuture", "Filters vs Interceptors in Spring Boot", "@Transactional and how Spring manages transactions", "The Node.js event loop", "async/await in JavaScript".

The test: could you only answer this question if you knew the language or framework? If yes, it belongs here.

## What does not belong here

- A general idea that any language would have. "What is a thread pool" is `core-concepts`. "How a Java `ThreadPoolExecutor` decides to spawn a thread" is here.
- How the tool works inside its own engine, below the API you write against. "How the JVM's G1 collector marks live objects" is `internals`. "What heap, stack and metaspace hold, and which of your objects goes where" is here.
- Designing a system with the framework. That is `system-design`.

## Accuracy rule for this track

Language and framework behaviour changes between versions. So:

- Name the version in `what`, like "Java 21" or "Spring Boot 3.2".
- Don't state a default, a limit or an ordering unless you are sure of it. Check the official docs, or leave it out.
- Say "by default" wherever a setting or an annotation can change the behaviour.
- Code must compile as written. No pseudo-code pretending to be real.

## Length and visuals

The same budget as every other track (`TOPIC_STYLE.md` part 7). A topic is for learning, not for reference.

- **About 3,500 words** for the whole topic. This track runs longer than the rest on purpose: one topic here usually answers a cluster of interview questions ("Future vs CompletableFuture" is four of them), and squeezing that into 2,500 words makes it unclear, which defeats the point. The number is still a suggestion and nothing more &mdash; it never fails a build. Take the room the subject needs, and never trim an explanation just to land under a count. Padding is still not allowed.
- **150 to 300 words** per section is usual here. That is guidance, not a cap. All 12 sections are still written.
- **At least two diagrams**: one in `mentalModel` showing the picture to hold in your head, one more in `howItWorks` or `runtime` following the code through.
- Reach for a diagram, a table or a numbered list before a paragraph. A diagram replaces prose; it is not added next to it.
- Code blocks do not count towards the word budget, but they are not a dumping ground either. Short, complete, and about the one thing.
- First thing to cut in this track: every neighbouring feature this topic is not about.

## The 12 sections

| # | Key | Title on the page | What to write |
|---|---|---|---|
| 1 | `what` | What is it? | The feature in one paragraph, in plain words, with the version named. End with a one-line version in a note box. |
| 2 | `why` | Why does it exist? | The problem the language or framework designers were solving. What people had to write before this existed. |
| 3 | `mentalModel` | The mental model | One diagram and a short list: the picture to hold in your head. Name each part and say what it does in one sentence. |
| 4 | `howItWorks` | How it works, step by step | Numbered steps from the code you write to the thing that happens. This is the main section. |
| 5 | `code` | Show me the code | One short, complete, compiling example, then the two or three lines that matter picked out. A wrong version next to a right one works well here. |
| 6 | `runtime` | What the runtime actually does | What the JVM, the V8 engine or the framework does with it underneath: the proxy it creates, the bytecode it emits, the queue it puts your callback on. One diagram or table. |
| 7 | `variants` | The variants, and how they differ | The near neighbours, side by side in a table. `Filter` vs `Interceptor`, `Future` vs `CompletableFuture`, overloading vs overriding. One row per difference that matters. |
| 8 | `gotchas` | Where it bites you | The failures people actually hit, each as **the wrong belief** in bold, then what really happens, then what to do instead. Self-invocation, swallowed exceptions, the wrong thread. |
| 9 | `cost` | What it costs | What it costs in memory, threads, latency or readability, explained from the steps above. Labelled example numbers, never benchmark claims. |
| 10 | `whenToUse` | When to reach for it | A short table: situation, use this, use something else. Say when the plain version is better than the clever one. |
| 11 | `interview` | Interview perspective | The question as an interviewer asks it, the 30-second answer, and the follow-up they go to next. |
| 12 | `revision` | Quick revision | Only a summary list. See "The revision section" in `TOPIC_STYLE.md`. |

## Must have

- The version named in `what`.
- Two diagrams: the picture in `mentalModel`, and the path through the code in `howItWorks` or `runtime`.
- Real, compiling code in `code`, with the lines that matter pointed at.
- A side-by-side table in `variants`, because this track's questions are almost always "X vs Y".
- At least three real gotchas, each with the fix.
- Enough room for every question the topic is answering. Clarity beats the word count, always. See "Length and visuals" above.

## Skeleton

```html
<!--
title:
summary:
category:
order:
related:
tags:
-->

<!-- section: what -->

<!-- section: why -->

<!-- section: mentalModel -->

<!-- section: howItWorks -->

<!-- section: code -->

<!-- section: runtime -->

<!-- section: variants -->

<!-- section: gotchas -->

<!-- section: cost -->

<!-- section: whenToUse -->

<!-- section: interview -->

<!-- section: revision -->
```
