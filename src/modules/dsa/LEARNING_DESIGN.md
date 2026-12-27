# DSA Patterns Playground: learning design

This course follows the site-wide [learning standard](../../../LEARNING_STANDARD.md). The checklist at the end scores it against each rule; run `npm run test:learning-standard` to check it.

The goal is not to memorise 150 solutions. It is to recognise and adapt about 27 **patterns** under interview pressure, including on problems you have never seen. Each mechanic below rests on a learning-science finding. The in-app page `/dsa/method` (data in `data/learning.ts`) shows the same material to the learner.

## Visual Lab

`/dsa/visual-lab` lets learners explore the core ideas before attempting a problem.
The simulations in `lab/` are pure functions that return diagram snapshots and
plain-language narration. The catalog separates linear and non-linear structures,
and each structure guide covers its memory layout, operation costs, edge cases,
trade-offs, and a self-test. Growth plots show example mathematical bounds,
not timings of the teaching trace. Trace completion and spaced recall cards live
in `lp:dsa:progress`; simulation inputs are not persisted. Run
`node --test src/modules/dsa/lab/*.test.ts` to check the models and presets.

## The per-problem loop

`pages/Playground.tsx` runs every problem through five steps, then a self-marked completion:

1. **Recognise.** `components/ProblemStatement.tsx` shows the full problem as an interviewer would give it: statement, input/output format, 2–3 worked examples, constraints and edge cases. The constraints that should steer the approach (input size → allowed complexity, sorted input, required O(1) space) are flagged without naming the pattern. Then `RecognitionGate` asks you to pick the pattern before any help appears. This is retrieval practice, and it trains classification by deep structure.
2. **Watch & predict.** `components/Visualizer.tsx` steps through a real execution of the solution on input you can edit. The engine (`engine/tracer.ts`) runs a JS port of the Python code and records frames.
3. **Rebuild.** `components/Builder.tsx` has three levels: worked example, faded, and from scratch with trap blocks.
4. **Explain.** The Reflect tab asks for a self-explanation, a backend connection of your own, and a recall grade.
5. **Space it.** The grade feeds an SM-2 card through the shared `review()` helper, and `pages/Review.tsx` brings the problem back when it falls due.

**Complete (self-marked).** There is no in-site code runner. A browser judge could not match LeetCode/NeetCode closely enough to be trusted, so it was removed. Writing and submitting code happens on the official sites through the "Try it on LeetCode" and "Try it on NeetCode" buttons (`TryButtons` in `components/SolveLinks.tsx`, slugs in `problems/neetcode.ts`). They appear in the problem header, in a prompt at the end of Understand (try it while the insight is fresh, for retrieval practice) and in the completion panel. Below the tabs, `CompletionPanel` lists the four steps and ticks each one once it has been seen: insight revealed, trace watched to the end, Build opened, Reflect opened or written. The learner marks the problem complete when they judge they are done. The checklist is a prompt, not a gate, so self-assessment stays with the learner. Marking a problem complete adds it to the spaced-review queue. The click that marks it complete opens a short congratulations dialog (`components/Celebration.tsx`) showing the daily streak from `streak(activity)` (consecutive days with any DSA activity, including today). This is an immediate small win. It is triggered only by that click, so reloads, sync, unmarking and builds never replay it.

## Principles and where they live

| Principle | Research | Where in the code |
|---|---|---|
| Schema building / patterns over problems | Chi, Feltovich & Glaser 1981 (experts sort by deep structure) | `data/patterns.ts` (intuition, signals, template, invariants, mistakes, backend uses), `pages/Patterns.tsx`, each problem's `pattern` and `signals` |
| Cue-based recognition (reading constraints like an interviewer) | Chi, Feltovich & Glaser 1981; transfer-appropriate processing | `problems/details/*.ts` — the full statement, examples and constraints with the pattern-steering ones flagged (`key`, plus a `note` on what they rule out). Shown before the recognition gate; the drill shows the flagged ones |
| Retrieval practice (testing effect) | Roediger & Karpicke 2006 | Recognition gate, `pages/Drill.tsx`, hidden "key insight" in Understand, recall-first `pages/Review.tsx`, scratch builder |
| Generation / prediction | Slamecka & Graf 1978; Kornell et al. 2009 | `predict` questions in traces (the viz blurs until you answer, and you can't step past an unanswered one); the auto line quiz "which line runs next?" at branches and loops |
| Worked → faded → independent (expertise reversal) | Sweller; Renkl & Atkinson 2003 | `Builder.tsx` levels `worked` / `faded` / `scratch`; the suggested level advances in `store.ts` (`built.*`) |
| Immediate targeted feedback | Hattie & Timperley 2007 | Each trap block has a `why` explaining the bug it causes. Misplaced lines show the explanation of the line that belongs there. Predictions explain the real outcome |
| Interleaving | Rohrer & Taylor 2007 | The drill never repeats a pattern back to back and offers confusable patterns as options. Even a focused drill is 60/40 mixed |
| Spaced repetition | Ebbinghaus; Cepeda et al. 2006 | `store.ts` creates a card on the first faded or scratch build and `grade()` uses the shared SM-2. `pages/Review.tsx` serves the queue, and the nav and home card show the due count |
| Self-explanation | Chi et al. 1989 | The Reflect note, per-pattern notes, and "I can explain every line" on worked examples |
| Dual coding & cognitive load | Paivio; Mayer; Sweller | Code, narration, watch panel and viz move in lock-step with one change per frame. Pointer colours are fixed (`viz/tones.ts`), changed variables flash, and `↻ n` loop counters label loop iterations. A frame cap keeps runs short |
| Elaboration via real-world anchors | Elaborative encoding | Every problem has a `backend` use case (e.g. Top K Frequent → hottest client IPs for rate limiting), every pattern lists backend uses, and you add your own in "connect it to your work" |
| Far transfer via varied practice | Gick & Holyoak 1983 | Over 40 unseen `variants` re-dress patterns in new (mostly backend) stories. `pages/Transfer.tsx` asks you to name the pattern, write a plan, then compare with the reference and the nearest NeetCode problem |
| Desirable difficulty & minimal hints | Bjork 1994 | Hints are progressive and their use is tracked. Pattern labels can be hidden in the problem list so they don't give the answer away |
| Transfer-appropriate processing / reduced extraneous load | Morris, Bransford & Franks 1977; Sweller | Language choice (Python / Java / C++, `lang/store.ts` → `lp:dsa:lang`, first-visit picker in `components/LangSwitch.tsx`). All code surfaces render in that language: `lang/code.ts` with translations in `problems/lang/*.ts` and `data/pattern-langs.ts`, which share `@key` line markers so traces, explanations and builder checks stay aligned. Language gotchas sit next to each pattern and problem |
| Motivation: visible progress & small wins | Progress principle; goal-gradient effect | Dashboard mastery levels, per-category progress, streak, a ~30-minute "today's session" plan, and the home-page card via `useReportProgress` |

## Mastery levels (`store.ts → mastery`)

0 new · 1 explored (visualized or recognised) · 2 practised (worked build) · 3 built (faded or scratch) · 4 mastered (scratch build plus at least 3 successful spaced reviews).

## Persistence

All progress lives in `localStorage` at `lp:dsa:progress` (the chosen code language is stored at `lp:dsa:lang`). Completion is `completed`/`completedAt` per problem, and seen steps are `viewed`. Problems finished before manual marking existed (a faded or scratch build, or a pass in the old judge) still count as complete until they are unmarked. New builds never mark completion: `applyBuild` in `progress-rules.ts` fixes a record's legacy status from its progress before the build (tested in `progress-rules.test.ts`). Code drafts from the removed Code tab are left untouched at `lp:dsa:code`. The store is zustand persist via `createPersistedStore('dsa', 'progress', …)`. It can be exported or reset from the app's Settings page.

## Learning standard checklist: DSA Patterns

Audited 2026-12-28. `met` = in essentially every lesson; `partial` = present but weak or only in some places; `gap` = missing.

| rule | status | evidence | next step |
|---|---|---|---|
| L1 | met | `pages/Playground.tsx`: pattern-recognition gate before help; `/dsa/review` answers before reveal. |  |
| L2 | met | SM-2 review cards; due count reported to the home plan (`dsa/index.tsx` progress report). |  |
| L3 | met | `pages/Drill.tsx`: mixed recognition drills across patterns. |  |
| L4 | met | `components/Builder.tsx`: worked, faded and scratch levels. |  |
| L5 | partial | `components/Visualizer.tsx`: frames with narration, but several problem write-ups are prose/code only. | Add a paired diagram with a short caption to every pattern page that is text-only. |
| L6 | partial | Problems use concrete examples, but there is no everyday analogy or "picture it" prompt per pattern. | Add one everyday analogy and one "run it in your head" prompt per pattern in `data/patterns.ts`. |
| L7 | met | Recognition and visualizer predictions come before the reveal. |  |
| L8 | partial | Reflect tab exists, but it is optional and has no reference to compare against. | Make a short "why this pattern, what it costs" answer required, then show a reference. |
| L9 | partial | Visualizer gives prediction feedback; no realistic timed interview round. | Add a timed mode (e.g. 25 min) that ends with feedback on missed steps. |
| L10 | met | Visualize, build and reflect activities on every problem. |  |
| L11 | partial | Problem notes use terms without first-use definitions. | Add plain first-use definitions to pattern and problem text. |
| L12 | partial | Interactive traces and mixed recognition exist; no Parsons problems or labelled sub-goals. | Add Parsons ordering tasks and sub-goal labels to solution walkthroughs. |

## Learning standard checklist: DSA Visual Lab

Audited 2026-12-28. `met` = in essentially every lesson; `partial` = present but weak or only in some places; `gap` = missing.

| rule | status | evidence | next step |
|---|---|---|---|
| L1 | partial | `lab/model.ts`: `prediction` is optional per step; self-test exists in `lab/structure-guide.ts`. | Require a prediction before each key trace step reveals its result. |
| L2 | met | Self-test schedules spaced recall cards in DSA progress (README "DSA Visual Lab"). |  |
| L3 | gap | `lab/catalog.ts` groups lessons by structure; no mixed review across structures. | Add a mixed quiz that asks which structure or algorithm fits a scenario. |
| L4 | gap | Lessons are explorations; no worked, then guided, then unaided sequence. | Add worked trace, then fill-the-gap trace, then unaided trace per lesson. |
| L5 | partial | Memory diagrams with narration per step, but cost and edge-case sections are text-only. | Pair cost and edge-case text with a small diagram or growth plot. |
| L6 | partial | `LabLesson.analogy` (e.g. locker analogy) exists; no "imagine it" prompt. | Add a "picture it" prompt before each trace. |
| L7 | partial | Predict-before-stepping is opt-in. | Make prediction the default first step for every operation. |
| L8 | gap | No learner explanation with a reference to compare. | Add an "explain the trade-off" box with a reference answer per lesson. |
| L9 | gap | No timed practice. | Add a short timed operation-cost quiz with feedback per wrong answer. |
| L10 | met | Configurable inputs and runnable traces on every lesson. |  |
| L11 | partial | Narration is plain, but `detail` and `cost` text uses undefined terms. | Define terms (amortized, pointer, rehash) at first use. |
| L12 | partial | Interactive traces; no Parsons tasks or sub-goal labels. | Add sub-goal labels to algorithm traces and one Parsons task per algorithm. |
