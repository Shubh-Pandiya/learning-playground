# Java and Spring Boot: teach first, then retrieve

This course follows the site-wide [learning standard](../../../LEARNING_STANDARD.md). The checklist at the end scores it against each rule; run `npm run test:learning-standard` to check it.

## Three tracks (current structure)

User feedback: earlier versions assumed prior knowledge, used jargon and asked
questions before teaching. They also lacked pictures of what happens inside the
machine. The module is now organised into three tracks.

1. **Basics** (`/java-spring/basics`): the primary track, for someone with about
   one year of experience. It is a gap-free, ordered curriculum covering how Java
   runs, memory, OOP, core contracts, exceptions, generics, collections internals,
   lambdas/streams, I/O, GC, class loading, concurrency, Java 8-21 features, Spring
   IoC/DI, beans, AOP/proxies, Boot auto-configuration, config/profiles, the web
   request journey, validation, error handling, JPA/Hibernate, transactions,
   security, testing, Actuator, caching, scheduling and async work.
2. **SDE-2 / SDE-3 depth** (`/java-spring/depth`): the earlier mechanism,
   worked-example and incident content, kept intact. Each depth page links back
   to its Basics prerequisites (`deep` ids on lessons).
3. **Interview questions by experience** (`/java-spring/interviews`): frequently
   asked questions in 0-2, 2-5 and 5+ year bands. They were picked from widely
   used public lists, which are linked on the page. Model answers are written in
   our own words. Every question links to the lesson that teaches it.

### Basics lesson format (enforced by `basics/basics.test.ts`)

Every lesson follows the same fixed order. The quiz is locked until every
visual step has been viewed.

1. **Why this exists**: the problem, before the solution (motivation and
   advance organiser).
2. **Plain-English explanation**: short sentences, at most 32 words each.
   Every term is defined the first time it appears, in a "new words" list.
3. **Everyday analogy**: links new ideas to known ones.
4. **Step-through visual**: memory boxes, reference arrows, threads, the
   container, proxies and the request path. Each step is synced to a highlighted
   code line. This is dual coding with a temporal-contiguity / signalling design.
5. **Explain it back**: self-explanation prompt.
6. **Common mistakes**: each mistake is shown next to its fix (contrasting
   cases).
7. **Check yourself**: 3+ questions with confidence ratings. They enter the
   spaced (SM-2) Review queue and are interleaved with depth cards.

The code is small. Java lessons are complete runnable `Main.java` files, and the
validator runs each one and checks the shown output. Spring lessons are marked
as excerpts. Teach-first ordering is also applied to the depth track: the
worked-example trace and the "Go deeper" mechanism now come before their
prediction checks.

Progress for Basics lives in its own key, `lp:java:basics`, so existing
`lp:java:progress` data is never migrated or lost.

---

## Earlier design notes (SDE-2/3 depth track)

## Audience and scope

SDE-2 engineers preparing for senior backend interviews. Twenty-nine concentrated
concept clusters prioritize production failure mechanisms: JVM/GC, memory model,
locks, executors, collections, language contracts, IoC, Boot wiring, proxies,
transactions, MVC/WebFlux, JPA and security/observability, plus the Collections
Framework, concurrent collection contracts, Comparator/Comparable, stream
reductions, interfaces/default methods, GoF pattern tradeoffs, annotations,
external configuration and a seven-stage API-to-Spring-Security path. Java 21 is the baseline;
collector and virtual-thread changes in newer JDKs are explicitly labeled. Spring
examples assume ordinary proxy-based imperative transactions unless stated.

The module is not a Java compiler, JVM emulator, full Spring runtime, exhaustive
language course or interview-readiness certification. It contains no code-writing
exercises. Code now includes worked examples, missing-step completion choices
and erroneous examples to read and diagnose. Spring snippets explicitly state
their framework assumptions and omitted application context.

## Evidence and design decisions

The strongest basis is **retrieval practice and distributed practice**, not
personalized "visual learning styles." The Learning Scientists' research synthesis
explicitly distinguishes the strength of evidence for spacing/retrieval from more
conditional supporting techniques:

- [Six strategies, with research references](https://www.learningscientists.org/blog/2016/8/18-1)
  (Smith/Sumeracki and Weinstein, 2016): spacing, retrieval, elaboration,
  interleaving, concrete examples and dual coding.
- [Retrieval practice](https://www.learningscientists.org/blog/2016/6/23-1):
  attempt recall before checking; retrieve connections and applications, not only
  vocabulary. Delayed retrieval matters, not immediate recitation of visible text.
- [Carnegie Mellon research-based learning principles](https://www.cmu.edu/teaching/principles/learning.html):
  activate prior knowledge, organize causal knowledge, integrate component skills
  and pair targeted practice with useful feedback.

These accessible research syntheses were read during implementation. We do not
claim a direct experiment establishes this particular Java/Spring interface as
"the best" or validates a specific 20-minute session length.

| Mechanism | Implementation | Boundary of the evidence |
| --- | --- | --- |
| Spaced retrieval | Shared SM-2-style scheduler, persisted per prediction/explanation/incident | Spacing is well supported; exact heuristic intervals are not a proven optimum |
| Retrieval before feedback | Mandatory answer/attempt and confidence before reveal | Multiple choice is recognition-heavy; free explanation complements it |
| Causal organization and dual coding | Labeled, animated state traces with explicit assumptions | Visuals support explanations, not a learning-style diagnosis; watching is not mastery |
| Prediction | Every mechanism is gated behind a committed prediction and feedback | A practical active-processing device, not independently claimed superior in all contexts |
| Interleaving | Review alternates Java/Spring topics and rotates question types | Helps contrast similar mechanisms; effect depends on task and prior knowledge |
| Reconstruction | Drag/keyboard/button ordering of bean, transaction, MVC and security flows | Use ordering only where there is a meaningful temporal dependency |
| Erroneous examples and transfer | Read-only code bugs, thread dumps, SQL counts, pool waits and health incidents | Intended to practice diagnosis; not a substitute for actual production experience |
| Metacognitive calibration | Confidence before answer; confident misses tracked separately | Free-response grading is honest self-assessment, not AI/objective evaluation |

## Learning loop

A practical short session: 5 minutes due review, 8 minutes one mechanism, 5 minutes
incident/assembly and 2 minutes spoken causal explanation. Timing is a convenient
habit, not an experimentally optimized dose.

1. Commit a prediction and confidence before the visualization is available.
2. Compare feedback, rate recall, then step/play/pause the mechanism.
3. State the invariant and why the next state follows. Visuals are deliberately
   small explanatory models, with assumptions and version caveats.
      Atomic increment, cross-bean proxy calls and REQUIRES_NEW have switchable
      counterfactuals: change one boundary, commit a new prediction, and compare the
      resulting trace. They use separate review card identities.
4. Reconstruct ordering where applicable. Pointer, keyboard and move buttons are
   supported; wrong ordering identifies the first incorrect boundary.
5. Explain a senior question aloud or in text before revealing a model answer.
   Rate recall honestly against mechanism, failure mode and tradeoff.
6. Diagnose an incident from evidence, including why distractors fail.
7. Return for delayed mixed retrieval. Missed answers cannot receive a successful
   multiple-choice grade; an initial miss schedules Forgot.

A concept becomes **practiced** after completing the mechanism, solving its
incident, solving its ordering task when present and successfully rating a senior
explanation. This is completion, not proof of mastery. The home summary reports
completed concept practice and due items without loading the module bundle.

## Technical fidelity and constraints

Each topic links its runtime/framework source. Key references verified directly:
[JLS happens-before](https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html),
[JEP 444](https://openjdk.org/jeps/444),
[Spring transactional annotation/proxy semantics](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html),
and [transaction propagation](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html).
Other topic links are reference reading, not a claim that every linked document
was fully fetched during research.

Important counterexamples are explicit: volatile is not atomic increment;
reachable leaks survive GC; self-invocation skips inner advice but may still run
inside an existing outer transaction; flush is not commit; REQUIRES_NEW consumes
additional resources; wrapping a blocking call in Mono does not make it
nonblocking; singleton does not mean thread-safe.

State uses `lp:java:progress`; review cards, confidence, studied/solved/ordered
flags and resume topic are serializable and work with shared export/import/reset.
Shared controls and theme tokens are reused. Motion respects reduced-motion
preferences. Review queues snapshot at session start to prevent ratings from
shuffling a card out from under the learner.

## Interview essentials and security expansion

The **Interviews** view prioritizes the topics requested from the learner's
interview experience. This is not a claim about measured population-wide
interview frequency. Each new cluster has a prediction, causal trace, senior
retrieval answer and incident; meaningful stream/configuration/OAuth/chain
ordering also has reconstruction. Patterns are taught through variation boundaries
and failure tradeoffs, not a mandate to produce code or memorize class diagrams.

The **Security** view separates API trust fundamentals, browser CSRF/CORS,
OAuth2/OIDC, chain selection, authentication/context, JWT resource-server
validation and request/method/object authorization. Thirteen selectable request
scenarios trace the same boundaries and expose why superficially similar failures
occur at different stages. Scenario predictions are separately persisted and
included in delayed review after first attempt; they never reveal a mechanism
until the learner commits an answer/confidence and grades the feedback.

Security traces use a deterministic explanatory policy, **not actual credential
validation** or a production Spring implementation. They assume Servlet/Spring
Security 6.x, synchronous dispatch, HTTPS, an existing order, explicit audience
validation, and configured bearer 401/403 handlers. The read-policy POST is an
illustrative query and still receives default unsafe-method CSRF protection when
session-authenticated. Filter ordering and exception handlers are feature/version
dependent. A shadowed or unmatched chain yielding 200 is labeled an insecure
configuration outcome, not successful authorization. Method denial distinguishes
controller entry from service-target entry. Preflight success does not authenticate
the subsequent actual request. Context cleanup does not revoke tokens/sessions.

References read for this expansion:

- [Servlet architecture](https://docs.spring.io/spring-security/reference/servlet/architecture.html):
  delegation, first-match chain selection, configured filters and cleanup.
- [Security 6.5 authentication](https://docs.spring.io/spring-security/reference/6.5/servlet/authentication/architecture.html):
  manager/providers, holder versus context, and thread-local semantics.
- [Security 6.5 CSRF](https://docs.spring.io/spring-security/reference/6.5/servlet/exploits/csrf.html):
  unsafe methods, direct denial handler and deferred/masked tokens.
- [Method security](https://docs.spring.io/spring-security/reference/6.5/servlet/authorization/method-security.html):
  enabling method checks, before/after execution and proxy boundaries.
- [JWT resource server](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html):
  provider/decoder/converter, issuer/time/audience and authority mapping.
- [Boot external configuration](https://docs.spring.io/spring-boot/reference/features/external-config.html):
  precedence, profiles and structured binding.
- [Java 21 streams](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/package-summary.html):
  lazy/consumable pipelines, reduction and non-interference.

Current unversioned Spring documentation may describe newer versions. The
curriculum deliberately avoids depending on newer discovery timing or
version-specific extra authorities; it labels configuration-dependent behavior
and links Security 6.5 for its servlet baseline. All topic sources are additional
reference reading, not a claim of exhaustive research or an experimentally
optimal interface.

No telemetry, external AI calls, paid services or runtime research requests are
needed. This keeps both learning and ongoing AI-credit usage inexpensive.

Focused request-model checks: `node --test src/modules/java-spring/security-model.test.ts`
(requires Node with TypeScript type stripping, as in the development runtime).

## Code-linked interview revision

All 29 topics now begin with a short hook, an analogy and definitions of the
local jargon. A small Java example connects highlighted source lines to four
explicit states in an arrow-linked diagram. Learners must predict and rate
before seeing that trace. Controls support manual stepping, line-linked step
selection and reduced motion. Completion requires visiting every step, not just
clicking the final one. This is a deterministic teaching trace, not execution of
Java or Spring in the browser.

Each topic provides three distinct interview-style exercises: predict the worked
example, complete a missing code/policy step, and diagnose its existing incident.
A second open-response interview follow-up complements the original senior
question. Worked, faded and follow-up attempts have separate persisted review
identities; only attempted new cards enter spaced review. Earlier progress remains
valid. Unattempted additions do not inflate due queues. Original counterfactuals,
ordering exercises and detailed theory remain available below the simpler lesson.

The progression is **worked example -> faded example -> diagnosis -> explanation
-> delayed mixed retrieval**. Worked examples reduce initial problem-solving
load; fading removes part of the support rather than jumping directly to an empty
editor. This is informed by the worked-example literature, for example
Renkl & Atkinson (2003),
[transitioning from example study to problem solving](https://doi.org/10.1207/S15326985EP3801_3).
This citation is background literature, not a newly verified full-text review.
The Learning Scientists synthesis and CMU learning principles were fetched again
for this revision. Their strongest broad support is for retrieval and spacing;
they do not establish a universally best Java interface or per-topic optimum.

| Topic family | Study adaptation |
| --- | --- |
| Collections, equality, ordering | Same concrete inputs; trace collisions, duplicate identity and ownership; compare alternative contracts |
| Streams | Move one item through lazy stages; predict short-circuiting; complete a reduction identity |
| Interfaces and patterns | Follow runtime dispatch or delegation; change one implementation without changing the caller |
| JMM, locks and executors | Show one legal interleaving or resource-wait cycle; contrast the missing synchronization boundary |
| JVM and GC | Separate class stages and root-reference paths; change one reference, not the collector slogan |
| Beans, annotations and configuration | Track metadata to its processor, dependency lifecycle and winning property source |
| Transactions and JPA | Keep logical scope, physical transaction, managed object and database state distinct |
| Security and MVC | Trace credential, chain selection, trust, permission and target-entry boundaries separately |

Analogy limits are made concrete in the code and assumptions; analogies do not
replace runtime contracts. Advanced prose is progressively disclosed rather than
deleted, keeping senior caveats without overloading the first read. The examples
target concepts requested from the learner's interview experience; no unsupported
population-wide frequency ranking is claimed.

Validate content and executable Java outputs:
`node --test src/modules/java-spring/worked-examples.test.ts`.
The content checks always run; the actual Java-output check is explicitly skipped
if Java is unavailable. Eight standard-library examples run against the installed
JDK; Spring traces are explanatory models, not Spring integration tests.

## Learning standard checklist: Java & Spring Boot

Audited 2026-12-28. `met` = in essentially every lesson; `partial` = present but weak or only in some places; `gap` = missing.

| rule | status | evidence | next step |
|---|---|---|---|
| L1 | met | `basics/lesson.tsx:112-113`: quiz locked until visual steps are seen; depth topics predict before reveal. |  |
| L2 | met | `store.ts:46-60`: SM-2 due-card queue; due reviews reported to home. |  |
| L3 | partial | `store.ts:48-53`: review alternates Java and Spring, but lesson quizzes are single-topic. | Draw review sessions from all topics and question types. |
| L4 | met | Interview path goes worked example, faded example, diagnosis (`LEARNING_DESIGN.md`). |  |
| L5 | met | `basics/lesson.tsx:98-102`: step-through visual tied to highlighted code with an explanation. |  |
| L6 | partial | Analogy before each visual; no "picture it" prompt. | Add a "picture it" prompt before each visual. |
| L7 | partial | Basics lessons teach first, then quiz. | Add a prediction prompt before each basics lesson. |
| L8 | met | `basics/lesson.tsx` `ExplainBack`: written explanation (15+ words) unlocks a model walkthrough built from the step captions, with a tick list of covered steps. |  |
| L9 | met | `basics/mock-page.tsx` (`/java-spring/interviews/mock`): 5 mixed questions, 2 minutes each, written answer before the model, key-point ticks name the misses and link the lesson. |  |
| L10 | met | Graded quizzes and step-through visuals in every lesson. |  |
| L11 | partial | Depth and interview content uses terms without first-use definitions. | Define each term plainly at first use. |
| L12 | partial | Code-linked visuals; no full predict, run, change, write (PRIMM) loop per unit. | Add a PRIMM sequence with a code-tracing question per unit. |
