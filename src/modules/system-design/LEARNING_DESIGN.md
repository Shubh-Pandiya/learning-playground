# System Design Playground: learning design

This course follows the site-wide [learning standard](../../../LEARNING_STANDARD.md). The checklist at the end scores it against each rule; run `npm run test:learning-standard` to check it.

The goal is to solve system-design problems you have never seen, not to memorise a set of diagrams.
Every mechanic below comes from learning research. The same list is shown in the app at `/system-design/method`
(source of truth: `PRINCIPLES` in `pages/Method.tsx`).

## Two tracks: HLD and LLD

The module is split by a track switch at the top. **HLD** (`/system-design`) asks which boxes run on which machines: patterns, component internals and judgment drills.
**LLD** (`/system-design/lld`) asks what the classes are and why each arrow exists: the machine-coding / object-design round. In neither track do you write code, but LLD shows real Java for every pattern and problem so you learn to *read* and *judge* it.

### LLD loop for each problem (14: parking lot, LRU cache, rate limiter, elevator, movie booking, vending machine, Splitwise, logger, cab booking, library management, tic-tac-toe, snake & ladder, ATM, food delivery)

1. **Learn (worked example).** The reference class diagram assembles step by step. Before each reveal you predict a decision (e.g. "ParkingLot → ParkingFloor: composition or aggregation?"). Animated call flows show a request moving through the objects.
2. **Build (faded guidance).** Drag classes (reference ones and plausible traps such as a god-class `ParkingManager` or a `switch`-based `FeeCalculator`) onto a UML canvas and connect them, choosing the relationship kind. Every class or arrow says what it solves and costs. Wrong choices turn red with why and what to use instead. Quality meters (cohesion, OCP, DIP, thread safety, testability), a closeness score, a requirements checklist and a "What changed" feed with metric deltas update live.
3. **Approach (the interview framework as a faded worked example).** Seven stages in the order interviewers expect: requirements (functional, non-functional, out of scope) → pick the nouns (classify each as class, enum, field or skip, with feedback) → relationships (choose the arrow) → patterns (each one lights up its classes on the diagram) → responsibilities (sort methods onto classes) → concurrency hot spots → API. Practising the *procedure*, not just one answer, is what transfers to unseen problems.
4. **Code (code reading with dual coding).** Key Java classes beside the UML: click a box to read its code, hover a note to find its line, and play animated sequence diagrams whose current arrow highlights the exact line executing in the right class. Code-review questions show buggy snippets (a race, a leaked abstraction, a god method) to diagnose.
5. **Deep dive (interview depth).** Clarifying questions, traps, extension questions ("add EV charging spots"), concurrency hot spots, a tradeoff table, SDE-3 Q&A with probes and senior signals, and takeaways.

### LLD foundations

- **UML:** the six relationships as lifecycle and coupling promises, plus a classify-the-sentence drill.
- **SOLID:** each principle with a before/after diagram, smells, Java idiom, when it is overkill, a sorting drill and a quiz.
- **Design patterns (15):** grouped by family and taught by their interview cue, in five tabs:
  1. *Understand*: plain-English problem, an everyday analogy, jargon defined first, cues, structure, use/avoid.
  2. *Code*: a "before" Java smell beside the "after" pattern, smelly and changed lines highlighted, plus a "what changed" list.
  3. *See it run*: an animated sequence diagram synced to the code line by line, next to the class diagram.
  4. *Practice*: identify the pattern from a scenario, complete the class diagram (drag chips into hidden slots, with decoys), spot the misuse in code, pick between look-alikes.
  5. *Interview*: common mistakes and SDE-3 Q&A with follow-up probes and senior signals.
- **Concurrency and state:** a step-through race/deadlock lab (check-then-act vs `synchronized` vs CAS; lock ordering vs `tryLock`), playable state machines that reject illegal events, and the Java concurrency concepts interviews probe.
- **Review:** a spaced-repetition queue interleaving problem, SOLID, pattern and code questions (misuse, look-alike and code-review snippets), with the source hidden so you must recognise which idea applies.

### 0-to-Hero study path (`/system-design/path`)

A self-paced resource, not a course: an ordered roadmap with no start date, weeks or deadlines, built on 8 methods. It reuses the 34 component guides, labs, Assemble, the patterns and LLD; new content is only the 5 fundamentals units, 5 distributed-systems units and 15 classic design problems (`path/data/`).

| # | Method (source) | Mechanic in the app |
|---|---|---|
| 1 | Test yourself — practice testing (Dunlosky et al. 2013) | Every unit has a **Recall** step and every review is a blank box: write from memory, reveal the reference, tick what you covered. Keyword matches only *suggest* ticks. |
| 2 | Spread reviews out — spacing | Finishing a unit schedules reviews at **1, 3, 7, 21 days** (`path/schedule.ts`). A pass climbs the ladder (a late pass still waits the next full gap); a fail comes back tomorrow. Due items appear in the **revision list** on the path page and the app home plan, each with its reasons and a deep link by item id. |
| 3 | Mix problem types — interleaving (Rohrer & Taylor 2007) | **Mix** step and **Mixed review**: "Which tool fits?" items and unit questions from several topics, round-robin so two neighbours never share a topic. The revision list is also interleaved by phase. |
| 4 | Solved first, then fade — worked examples (Sweller; Renkl) | Designs 1–3 open as **worked examples** (narrated reference + why for every point + a self-explain line), 4–6 as **faded** (you write each part with hints), the rest **timed**. |
| 5 | Picture + words — multimedia/contiguity (Mayer) | Every figure is a `FigureCard`: diagram and its plain-words walk-through side by side (stacked on phones). Design diagrams highlight the layer the narration is talking about. |
| 6 | Try first, then compare — desirable difficulties (Bjork; pretesting) | **Predict** step before each lesson; design attempts before the reference; the reference is shown only after scoring. |
| 7 | Explain why — Feynman / self-explanation | **Explain why** box with 7 automatic checks (length, short sentences, a number, gain, loss, when it is wrong, an example) plus a 3-item self-rubric. Golden rule: what you gain, what you lose, when it is wrong. |
| 8 | Timed practice + specific feedback — deliberate practice (Ericsson) | **35-minute** attempts in 8 timed phases (requirements 5, estimates 4, API 4, data 5, HLD 7, deep dives 6, trade-offs 2, failures 2). Self-score against reference points per dimension; each missed point shows *why it matters*, goes to the **gap log**, and a **redo is scheduled 7 days later** (cleared by a redo ≥ 80%). Every design ends with **interviewer follow-ups** (`followUps`): 5 rapid-fire probes and 2 production scenarios, each answer hidden until revealed (after the worked example, or after scoring an attempt). |

Revision recommender (`revisionQueue` / `revisionPlan` in `path/schedule.ts`, mirroring DSA's `dueQueue`): the list is driven by how long you have been away and by each topic's history, not by dates. It scores due reviews and 7-day design redos by days overdue; topics and designs untouched for 42+ days come back as refreshers; lapses, a low last score and weak rubric dimensions (for example weak *estimates* also suggests the Estimation unit) raise priority. Ties break in roadmap order, so the list is stable across reloads. It is capped at 5 items (6 after a week away, 8 after three weeks) so a long break does not flood you; the rest show as "N more waiting". The roadmap's next unfinished step always follows the revision list.

Unit loop (component and concept units): Predict → Learn → See it → Recall (+ drag-and-drop rebuild for components) → Explain why → Mix → Practise (estimation/capacity math, lab link, 2 production scenarios for concept units — write first, then reveal — flashcards, readings).

Storage: inside the existing `lp:sd:progress` store under `path`; free-text answers live in `path.drafts`, which is device-only and never synced. Older saves load with an empty path, so no existing progress changes.

Honesty: self-scoring is a study aid, not a grade; labs are simulations unless they say otherwise; nothing here guarantees an interview result. Outside sources are on the Resources page, link-checked when added and labelled free or paid.

## Principles applied in LLD

Worked example → faded guidance → independent build (Sweller, Renkl). Predict-before-reveal (generation effect). Immediate, specific feedback on wrong choices (Hattie and Timperley). Contrasting cases and discrimination drills: Strategy vs State, composition vs aggregation (Schwartz, Bransford). Dual coding with diagrams and animations (Paivio, Mayer). Interleaved spaced retrieval (Roediger, Rohrer). Making the invisible visible: races as two thread lanes, lifecycles as state graphs.

### Study method per topic (why each page looks the way it does)

| Topic | What works best (evidence) | How the page applies it |
|---|---|---|
| Design patterns | Contrasting cases before abstraction (Schwartz & Bransford); concrete analogy then the formal idea, "concreteness fading" (Fyfe et al.); worked examples (Sweller) | Analogy → before/after code → structure; look-alike drills (Strategy vs State, Decorator vs Proxy) |
| Pattern mechanics | Dual coding: words plus picture at the same time, not one after the other (Mayer's temporal contiguity) | Sequence diagram and code highlight move together, one call per step |
| Pattern recall | Retrieval practice beats rereading (Roediger & Karpicke); generation effect | Complete-the-diagram with decoys; identify-from-scenario before the name is shown |
| Pattern judgment | Error detection builds discrimination (Ohlsson; "erroneous examples", Große & Renkl) | Spot-the-misuse code and the "when not to use" list |
| LLD problems | Faded worked examples (Renkl); explicit strategy instruction for ill-defined problems | Learn → Approach (framework) → Build → Code → Deep dive |
| LLD code | Self-explanation while reading code (Chi); program comprehension through tracing | Notes tied to lines, call flows through the classes, code-review bugs |
| Long-term memory | Spacing and interleaving (Cepeda; Rohrer & Taylor) | One review queue mixing patterns, SOLID, problems and code |

**Plain language.** The pages use short sentences, one idea each, and define every term (for example "OCP", "composition" or "double dispatch") in a "terms" strip before it is used. This lowers extraneous cognitive load (Sweller), which matters most for dense theory.

## The loop for each pattern

| Stage | Route | What you do | Why |
| --- | --- | --- | --- |
| **Learn** | `/system-design/p/:id/learn` | Step through a narrated build of the reference design. Failure and spike steps pause until you predict the outcome. | Worked example, generation effect |
| **Build** | `/system-design/p/:id/build` | Same scenario, no narration. Drag components, wire them, and watch the score and capabilities update. 3 hint levels. | Faded guidance, immediate feedback |
| **Challenge** | `/system-design/p/:id/challenge` | New domain with the same deep structure. 2 hints, and the "still missing" list is hidden. | Transfer, desirable difficulty |
| **Senior** | `/system-design/p/:id/senior` | The pattern's SDE-3 layer: clarifying questions and design drivers, a variant comparison, collapsible decision deep dives with diagrams, a scale path (what forces each step), failure modes with detection and mitigation, napkin numbers and a worked capacity estimate, down-level traps (SDE-2 answer vs SDE-3 answer), and interview questions with reveal-after-answering, follow-ups and the senior signal. Links to the component guides for mechanics. | Elaboration, expert contrast, retrieval |
| **Review** | `/system-design/review` | Interleaved recall questions across patterns, plus "name the pattern from the interview cue" drills, on a spaced schedule. | Retrieval, spacing, interleaving |

A pattern counts as **mastered** once its Challenge is solved. Each pattern's quiz has 3 core recall questions plus 2 senior scenario questions (diagnose a failure, do the math, or pick a variant) that enter the same spaced-review queue.

## Beyond patterns: internals and judgment

| Surface | Route | What you do | Why |
| --- | --- | --- | --- |
| **Change log** | Build/Challenge → *Changes* tab; Learn step card | Every add, remove, connect, scale, kill or traffic change records a before→after metric diff (p99, capacity, errors, availability, cost, durability), the load shift per node, new risks, and requirements met or broken. | Causal feedback, signalling |
| **Inside** | `/system-design/inside`, `/inside/:kind`, or "Look inside" on any selected component | Animated request path through the component's parts, drag-to-order Assemble, design knobs, implementations (Nginx/HAProxy/Envoy, Redis, Postgres/RocksDB…), HA, failure modes, napkin numbers, interview questions with reveal-after-answering, and labs. Kafka-flavoured parts link to `/kafka`. | Mental models, generation, productive play |
| **Design review** | `/system-design/practice/review/:id` | Critique a flawed design: test it live, flag nodes and edges, and classify each flaw. Scored against an expert critique, with penalties for false alarms. | Erroneous examples, error detection |
| **Incident drill** | `/system-design/practice/incident/:id` | On-call page with a live broken system. Answer triage → root cause → mitigate → prevent, then read the postmortem, a real-world parallel, and recover. | Case-based, deliberate practice |
| **ADR-lite** | `/system-design/practice/adr/:id` | Choose an option and write Decision / Because / We accept / Revisit when, then compare with the expert ADR. Considerations are keyword-detected, with self-ticking for half credit. | Self-explanation, metacognition |

Labs (`internals/labs/*`) are small, deterministic simulations: change an algorithm or config and watch the effect. They cover the gateway filter chain, discovery staleness, registry partitions, LB algorithms with health-check and drain, cache eviction (LRU/LFU/FIFO/TTL), rate-limit algorithms, B-tree vs LSM, consistent-hash ring with vnodes, bloom filter, inverted index, circuit breaker, and queue backlog with autoscaling.

## SDE-3 depth: the Guide tab

Each of the 47 components has a lazy-loaded deep guide (`internals/deep/data/<kind>.ts`) on its **Guide** tab, the first tab under *Inside*. It has a sticky table of contents, collapsible deep dives and a key-takeaways recap. Every guide covers the same 10 sections, and `files/val/validate-deep.ts` enforces them:

1. **Problem and first principles:** why it exists, what breaks without it, and where it sits in the request path.
2. **Architecture:** the building blocks with diagrams, and how real systems are built (Envoy, Kong, Eureka/Consul/etcd, Redis, Postgres/RocksDB, …).
3. **Request lifecycle:** a step-by-step walk-through with a latency budget per stage.
4. **Algorithms and protocols:** the mechanisms in detail.
5. **Scaling and HA.**
6. **Failure modes and war stories:** detection signals and mitigations.
7. **Numbers:** a predict-then-reveal capacity-math drill.
8. **Comparison table:** alternatives, plus *when not to use it*.
9. **Interview:** 5–8 SDE-3 questions, each with a model answer, the follow-up probes an interviewer would ask, and the **senior signal** (what separates an SDE-3 answer from an SDE-2 one).
10. **Labs.**

There are three labs for the components users found thinnest:

- **Gateway filter chain:** drag filters into order and watch latency, auth cost, rejections and leaks change. A coarse per-IP limit belongs *before* AuthN because it needs no identity and sheds floods cheaply. A per-user quota needs a verified identity, so it belongs after AuthN. A cache holding protected responses must sit after both AuthN and AuthZ: before AuthZ, a valid token with the wrong scope or tenant gets a cached 200 it should never see (an authorization bypass). A toggle lets you switch to a public-only cache, which can legitimately sit ahead of auth. The pure model and its checks are in `internals/labs/gatewayModel{,.check}.ts`.
- **Discovery staleness:** kill an instance under Eureka, Kubernetes, DNS or a service mesh, and watch heartbeat, lease, cache and TTL turn into a stale window and failed requests. Mitigate with preStop hooks, retries and outlier ejection.
- **Partition:** compare Eureka self-preservation (AP) with Consul and ZooKeeper/etcd losing quorum (CP).

The judgment drills reuse this depth. The new ones are a gateway design review (`rev-api-gateway-edge`) and a Eureka self-preservation incident (`inc-eureka-self-preservation`).

Why this design:
- **Expertise reversal** (Kalyuga): an SDE-2 learns more from mechanisms, failure modes and tradeoffs than from definitions, so the depth sits up front and the basics are collapsible.
- **Follow-up probes** rehearse the "and then what?" questioning that distinguishes senior interviews.
- **Consistent structure** builds a schema: the same 10 questions get asked of every new component.

## 0-to-Hero curriculum: the 8-part blueprint

Every real component also has a lazy-loaded curriculum (`internals/curriculum/data/<kind>.ts`, typed by `internals/curriculum/types.ts`). It's shown as numbered parts on the Guide tab and complements the SDE-3 guide rather than repeating it. The parts take you from a fresher's intuition to SDE-3 depth:

1. **ELI5:** an everyday analogy in plain English, a table mapping it onto the technical parts, and key terms defined before they're used.
2. **Internals:** an ASCII request/response lifecycle, plus memory, disk, network, protocol and control-plane details.
3. **Strategies:** every standard variant an interviewer is likely to name (for example cache-aside, read- and write-through, write-behind, write-around and LRU/LFU/FIFO/ARC; or round robin through Maglev and L4 vs L7). Each has its own diagram, steps, pros, cons, use cases and when to avoid it.
4. **Failure modes** beyond the guide's own, each with symptom, detection metric, prevention and fix.
5. **Comparison matrix** (latency, consistency, complexity, cost, best for), plus CAP/PACELC only where it really applies.
6. **Tools** with when to pick or avoid each, and company examples taken only from primary public sources.
7. **Playground:** a runnable Python standard-library lab with real output to compare against, an optional real-tool config (not executed by our checks), checked capacity math with labelled assumptions, and "pick the strategy" practice.
8. **Interview:** 5 rapid-fire questions and 2 structured scenarios (SDE-2 and SDE-3): clarify, estimate, design, failures, tradeoffs and the senior signal.

Anti-pattern components (sticky sessions, in-process cache, 2PC across services, …) are taught as a strategy inside the curriculum of the component that replaces them, and their pages link there.

`files/val/validate-curriculum.ts` enforces the blueprint. It:
- runs every lab twice and checks that the output is deterministic and matches the shown sample;
- recomputes every math step;
- checks diagram width, ASCII-only text and alt text;
- requires the named strategies and failures for each kind;
- rejects duplicates of guide failures and over-claims;
- with `LINKS=1`, checks that every source URL resolves.

Why this design:
- **Concreteness fading** (Fyfe et al.): analogy → mapping → mechanism → numbers.
- **Dual coding** (Paivio): a diagram for every strategy.
- **Enactive learning:** a runnable lab and math you can redo.
- **Retrieval practice:** practice questions and rapid-fire.
- **Transfer:** scenarios on new problems.

Simulated labs and approximate numbers are labelled as such. The material does not claim to be exhaustive or to guarantee interview results.

## Principles applied

1. **Worked example → faded guidance** (Sweller, Renkl). Learn mode builds the reference step by step. Build keeps feedback and 3 hint levels. Challenge allows 2 hints and hides the missing-parts list.
2. **Prediction before reveal** (generation effect; Slamecka & Graf, Kornell). Guided failure and spike steps wait for a prediction. Killing any node asks "what happens?" first. Prediction accuracy is tracked.
3. **Immediate, specific feedback** (Hattie & Timperley). Every added component explains what it solves *in this scenario* and its tradeoffs. Wrong components turn red with the reason and what to use instead. Wrong links are flagged.
4. **Dual coding and animation** (Paivio, Mayer). Requests flow along edges as dots. Hot nodes glow, dead nodes grey out, failing calls stop mid-edge, queues show backlog, and metrics update live.
5. **Desirable difficulty** (Bjork). Each palette mixes correct parts with plausible traps (bigger server, in-process cache, 2PC across services, sticky sessions…).
6. **Retrieval practice and spaced repetition** (Roediger & Karpicke, Cepeda). Recall questions graded by confidence ("Guessed / Knew it / Easy") feed an SM-2-style schedule. The home page shows what's due.
7. **Interleaving** (Rohrer & Taylor). Review mixes patterns, so you practise *choosing* the pattern, which is the actual interview skill.
8. **Transfer** (Gick & Holyoak). Every Challenge keeps the same deep structure but changes the surface story and numbers.
9. **Concrete anchors** (elaborative encoding). Each pattern lists real systems that use it, and each component lists production tech.
10. **Failure as a teacher** (productive failure; Kapur). Chaos tools (kill an instance, 0.5×–10× traffic) let you break your own design and see SPOFs, cascades and backlogs.
11. **Causal feedback** (Mayer's signalling and contiguity). Each change is shown alongside its measured effect and new risks, so you never have to infer cause from a moving dashboard.
12. **Mechanism over label** (Chi, expert–novice). Inside views and labs teach *how* an LB, Redis, a B-tree or an LSM work, so you can reason about components you've never seen. Assemble drills make you generate the structure.
13. **Erroneous examples** (Große & Renkl). Design reviews train spotting flaws in plausible designs, which is a core senior skill. False-alarm penalties teach you to verify before objecting.
14. **Deliberate, case-based practice** (Ericsson, Klein). Incident drills rehearse decisions under pressure with immediate explanation and blameless postmortems.
15. **Self-explanation + expert comparison** (Chi, Dunlosky). ADR-lite makes you commit and justify before seeing the expert reasoning, which exposes the forces you missed.

## Patterns (26)

- **Scaling:** Load Balancing, Caching (cache-aside), CDN, Replication & Read Replicas, Sharding, Consistent Hashing, Autoscaling & Backpressure, Hot-Key Mitigation.
- **Messaging:** Message Queues & Async Workers, Pub/Sub fan-out, Transactional Outbox, Notification Fan-out.
- **Reliability:** Rate Limiting, Circuit Breakers/Timeouts/Retries, Service Discovery & Health Checks, Leader Election & Consensus, Idempotency, Multi-Region / Geo-Distribution.
- **Architecture and data:** API Gateway, CQRS, Event Sourcing, Sagas, Object Storage & Presigned URLs, Search Indexing via CDC, Distributed ID Generation, Distributed Cache Consistency.

## How it is built

- `data/components.ts` is the component catalog: what each part solves, its tradeoffs, real-world use, and its flow model (capacity, latency, availability, durability, cost).
- `data/patterns/*` holds each pattern as data: scenario, workload, requirements, reference graph, guided steps, per-scenario wrong-component notes, a challenge, and quizzes.
- `engine/simulate.ts` is a napkin-math flow model. It routes read/write traffic through the graph and computes QPS, p99, errors, availability/SPOFs, durability, consistency and cost.
- `engine/evaluate.ts` checks the requirements, scores closeness to the reference, and generates node/edge verdicts and hints.
- `engine/diff.ts` diffs two evaluations into a change-log entry. `ui/ChangeLog.tsx` renders it.
- `internals/` holds the per-component internals content (`data/*.ts`, typed by `internals/types.ts`), the views (`Anatomy`, `Assemble`, `InternalsView`) and the labs. `internals/deep/` holds the SDE-3 guides (`data/<kind>.ts`, one lazy chunk per component) and their UI (`Guide`, `Diagram`, `DeepInterview`). `internals/curriculum/` holds the 8-part blueprints (`data/<kind>.ts`, one lazy chunk each), `Blueprint.tsx` and `FOLDED_INTO` (anti-pattern → host component).
- `senior/` holds each pattern's SDE-3 layer (`data/<patternId>.ts`, typed by `senior/types.ts`, one lazy chunk per pattern) and `SeniorView`.
- `judgment/` holds review, incident and ADR cases (`data/*.ts`) and the drill pages are in `pages/{Practice,DesignReview,Incident,Adr}.tsx`.
- `lld/` is the LLD track: `types.ts` (schema), `data/problems/*` (one file per problem, auto-registered), `data/{solid,uml,patterns,concurrency}.ts`, `pages/*`, `labs/{RaceLab,StateMachinePlayer}.tsx`, `ui/Uml.tsx` (React Flow UML canvas) and `store.ts` (`lp:sd:lld`).
- `store.ts` handles progress (including internals seen, assembled and lab, drill best scores and ADR drafts), saved canvases and spaced-repetition cards, persisted in localStorage under `lp:sd:progress`.

## Learning standard checklist: System Design

Audited 2026-12-28. `met` = in essentially every lesson; `partial` = present but weak or only in some places; `gap` = missing.

| rule | status | evidence | next step |
|---|---|---|---|
| L1 | met | Path Recall step and blank-box reviews (`path/pages/UnitLoop.tsx`); design attempts come before the reference; LLD Learn gates on predictions. |  |
| L2 | met | `path/schedule.ts` `LADDER_DAYS = [1, 3, 7, 21]`; patterns and LLD use SM-2 cards; due counts reported to home (`store.ts` `useSdReport`). |  |
| L3 | met | Path Mix step, Mixed review, and interleaved pattern review. |  |
| L4 | met | Designs go worked, faded, timed (`path/index.ts` `WORKED_COUNT`); patterns go Learn, Build, Challenge; LLD goes Learn, Approach, Build. |  |
| L5 | met | `FigureCard` pairs every figure with plain words; narrated design diagrams highlight the active layer. |  |
| L6 | partial | Path units and rate-limiting lessons have analogies; many component internals and LLD problems do not have a "picture it" prompt. | Add an analogy and a "picture it" line to each component guide and LLD problem. |
| L7 | met | Predict step before each path unit; failure steps pause until you predict. |  |
| L8 | met | Explain-why box with 7 automatic checks and a self-rubric. |  |
| L9 | met | 35-minute timed design in 8 phases with per-dimension feedback, gap log and 7-day redo. |  |
| L10 | met | Build, labs, drag-and-drop assembly, estimation and scenarios throughout. |  |
| L11 | partial | Path units define terms; component internals data is dense with undefined terms. | Add first-use definitions to component guides (`internals/curriculum/data/*`). |
| L12 | met | Case-based designs, contrasting judgment cases, capacity math and failure injection. |  |
