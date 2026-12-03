# Playbook: Languages & Frameworks

Use this after `add-topic` has picked the `languages` track.
Guide for the sections: `formats/languages.md`.

## Scope the topic

- One feature of one language or framework. If the user only named the tool ("add Spring Boot"), pick the one feature their question is really about, and say which one you picked in your report.
- "Java Concurrency" is not a topic. "Future vs CompletableFuture" is.
- The test for this track: could you only answer this if you knew the language or framework? If the answer would be the same in Go, Python and Java, it belongs in `core-concepts` instead.
- The line against `internals`: this track stops at the API you write against and the one layer under it. How the garbage collector marks live objects is `internals`. Which of your objects lands on the heap and which on the stack is here.
- Fix the version before writing anything, like "Java 21" or "Spring Boot 3.2". Use a current stable version.
- Title: name the feature, or the pair. "The Java Memory Model", "Filters vs Interceptors in Spring Boot", "The Node.js Event Loop".

## Get the facts right first

Language and framework behaviour is version-specific and easy to get subtly wrong.

- Check the official docs for anything you are not fully sure of: a default, an ordering, which annotation is needed, what a proxy does or doesn't intercept.
- **Code must compile as written.** Run it in your head line by line, or run it for real. No pseudo-code dressed up as real code.
- If you can't check a fact, leave it out. Don't hedge it into the page.
- Keep a short list of anything you could not verify. Put it in your report.

## Work in this order

The file order is fixed by the guide. This is the order to think in.

1. **Write the code example first.** One short, complete, compiling program. Everything else explains it.
2. **`howItWorks`.** Follow that code, as numbered steps, from the line you write to the thing that happens. This is the main section.
3. **`runtime`.** Go one layer under those steps: the proxy Spring created, the bytecode the compiler emitted, the queue the callback went on. One diagram or table.
4. **`mentalModel`.** Draw the picture from the parts that showed up in steps 2 and 3. If a box is in the diagram but in neither, cut it.
5. **`variants`.** The side-by-side table. This track's questions are almost always "X vs Y", so this section does a lot of the work.
6. **`gotchas`.** The failures people actually hit. Self-invocation on `@Transactional`, a swallowed exception in a `CompletableFuture`, blocking the event loop. Each one: the wrong belief, what really happens, the fix.
7. **`cost`.** Threads, memory, latency, readability. Derive it from the steps above.
8. **`whenToUse`.** Say plainly when the boring version is the better one.
9. **`interview`.** The question as it is actually asked, the 30-second answer, the follow-up.
10. **`what` and `why`.** Write the opening last, with the version named.
11. **`revision`.**

## Keep it short and visual

- Budget: **about 3,500 words**, 150 to 300 per section. This track is deliberately longer than the others, because one topic here usually answers three or four interview questions at once. Never trim an explanation to hit a number &mdash; an unclear topic is a failed topic. Padding is still not allowed. Full rule: `TOPIC_STYLE.md` part 7.
- **Draw first.** Sketch the two diagrams before writing prose: the picture in `mentalModel`, and the path through the code in `howItWorks` or `runtime`.
- Code blocks don't count towards the budget, but a long one still costs the reader. Keep each under about 25 lines, and point at the two or three lines that matter.
- A table beats three paragraphs comparing things. `variants` is a table, not prose.
- First thing to cut here: every neighbouring feature this topic is not about.
- **Cutting pass, every time.** Run `npm run build`, take the section it flags as longest, cut what repeats, turn the longest explanation left into a diagram or a table. Build again.

## Traps in this track

- Writing the whole language instead of one feature. "Java Collections" is a book, not a topic.
- Code that would not compile: a missing import that changes the answer, a method that doesn't exist on that type, the wrong generic.
- Stating defaults, orderings and proxy behaviour from memory.
- Explaining a general idea (threads, queues, transactions) at length and the language's own take on it in two lines. Assume the general idea; the language-specific part is the topic.
- A `variants` table with rows that say the same thing twice.
- Benchmark claims. Use labelled example numbers.

## Checks before you finish

- [ ] The version is named in `what`.
- [ ] The code in `code` compiles as written, imports included.
- [ ] The same code is the one followed in `howItWorks`.
- [ ] Every box in the `mentalModel` diagram appears in `howItWorks` or `runtime`.
- [ ] `variants` is a table with one row per difference that actually matters.
- [ ] At least three real gotchas, each with the fix.
- [ ] Anything you could not verify is left out and listed in your report.
- [ ] Every "Must have" item in the guide is there.
- [ ] The build prints no length or diagram `Note:` for the topic.
- [ ] Two diagrams at least, where the guide says they go.
- [ ] The cutting pass was actually done, not just planned.
