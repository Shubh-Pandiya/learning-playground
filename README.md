# Learning Playground

A local, one-stop mastery hub of interactive, drag-and-drop playgrounds, organised in tracks:

| track | modules | route |
| --- | --- | --- |
| 01 · Algorithms | DSA Patterns (NeetCode) and Visual Lab | `/dsa`, `/dsa/visual-lab` |
| 02 · Systems | Backend Engineering Mastery, System Design (incl. component internals), Kafka, Database Design & Scaling (SDE + DE) | `/backend`, `/system-design`, `/kafka`, `/databases` |
| 03 · Data Engineering | Advanced SQL (real Postgres in the browser), Data Modelling | `/sql`, `/data-modeling` |
| 04 · Famous Books | Designing Data-Intensive Applications (Kleppmann) | `/ddia` |

Every course follows one [learning standard](LEARNING_STANDARD.md): 12 evidence-based rules (test yourself before the answer, spaced review, mixed practice, worked then faded examples, pictures with words, imagination aids, try first, explain why, timed practice with feedback, active over passive, plain language) plus the best-known methods for each subject. Each course's `LEARNING_DESIGN.md` scores itself against it.

### DSA Visual Lab

Open **DSA → Visual Lab** to explore linear structures, non-linear structures,
and algorithms. Each structure lesson pairs short theory with memory diagrams,
runnable methods and edge cases, time and extra-space growth graphs,
method costs, and a backend scenario. Use **Predict before stepping** to guess the next
action, or take the quick self-test to schedule a recall review. Trace completion
and review dates are saved with your DSA progress; your simulation inputs are not.

### Designing Data-Intensive Applications

`/ddia` is an original interactive companion to the **first edition** of Martin
Kleppmann's book: 12 chapter sections and 48 focused lessons, covering foundations,
distributed data and derived data. Every lesson follows eight parts: intuition,
architecture, strategies, failures, trade-offs, tools, hands-on quantitative work
and interview practice with five rapid-fire questions and two production scenarios.
The concept map deep-links to explanations and concrete examples.

Predict, study, reconstruct, explain, mix topics and run deterministic experiments.
The labs cover tails, storage, schema evolution, lag, quorums, hot partitions,
write skew, fencing, logical clocks, atomic commit, shuffle skew and event-time
processing. They are teaching models, not live production clusters.
Completion and 1/3/7/21-day reviews save locally, with absence-sensitive revision
and gap repair. Drafts remain device-only under optional cloud sync.
The PDF and book text are not distributed.

Validate with `node --test src/modules/ddia/*.test.ts`,
`npm run typecheck` and `npm run build`.

The home page shows progress per course and a self-paced **Today** plan that
interleaves due spaced reviews and next steps from your selected courses. Use
**Choose study courses** in the session plan to pick categories or individual courses.
All courses are included by default. Your choices are saved in this browser without
changing your course progress or restricting which courses you can open.
The header's **Courses** menu groups every course by track instead of growing a
row of links. It shows the current course, adapts to narrow screens, and supports
Tab/Shift+Tab, Enter/Space and Escape (which returns focus to the trigger).

### Rate-limiting algorithm lessons

System Design now includes separate **token bucket, leaky bucket, fixed window,
sliding window log and sliding window counter** lessons. Start from the HLD
**Rate limiting** link or `/system-design/path/rate-limiting/token-bucket`.
Each eight-part guide includes production Redis/clock/race considerations,
capacity and memory math, five rapid-fire questions and two scenarios.
The same lessons appear individually in the self-paced roadmap and use its
saved drafts, completion and 1/3/7/21-day revision ladder.

The virtual-time labs start paused: fire single/burst/steady traffic, adjust
capacity/rate/window, step, play, reset or replay a boundary burst. Allowed,
rejected and queued/forwarded requests are distinguished in accessible text;
reduced motion removes transitions. These are deterministic teaching models,
not live Redis clusters. Simulation state resets; lesson progress stays saved.

Run `npm run test:rate-limiting` (Node 22.6+), `npm run typecheck` and
`npm run build`.

### Backend Engineering Mastery

`/backend` is an evidence-informed senior/staff competency map, not a promise of
reaching a measurable "top 0.1%". **36 lessons** cover networking, runtime, APIs,
data/caches, distributed correctness, messaging, SRE, performance/cost, security,
cloud/containers/Kubernetes, safe delivery and architecture/technical leadership.
Every lesson has eight parts: intuition, narrated architecture, strategies, failures,
trade-offs, tools, a lab with capacity math, and five rapid-fire plus two scenario
questions. Existing System Design, Databases, Kafka, SQL, Java/Spring and AI
playgrounds supply deeper practice rather than duplicated courses.

Follow the next unfinished step without a fixed calendar. Predict, study, recall,
explain why, mix decisions and practise. Reviews follow a 1/3/7/21-day ladder;
priority also uses recency, lapses and weak rubric dimensions. Daily lists are capped
with an exact "N more waiting" remainder. Six 35-minute capstones fade worked guidance
into solo practice; scores are learner-confirmed coverage, not independent grading.

Core tasks are browser exercises or explicit design rehearsals. `/backend/labs`
adds optional bounded HTTP, runtime, PostgreSQL, container and testing exercises
with setup, expected observations, cleanup and limitations. No paid cloud or AI API
is required. Drafts/sketches stay device-only; structured progress can sync, export
and reset through the existing controls. Resources distinguish free documentation
from paid books and explain the limits of the learning heuristics.

Validate with `node --test src/modules/backend/course.test.ts`,
`npm run typecheck` and `npm run build`.

### Database Design & Scaling

`/databases` is a self-paced bridge between software and data engineering: **27 lessons**
across internals, relational design, tuning, NoSQL, SDE scaling, DE storage/scaling and
operations, plus **nine capstones**. Every lesson has an analogy, narrated architecture,
strategies, failures, trade-offs, tools, a cross-linked lab with capacity math, five
rapid-fire questions and two scenarios. Existing SQL, schema and pipeline playgrounds
are reused rather than duplicated.

Predict, study, redraw/explain from memory, compare, explain why, mix SDE/DE decisions
and practise. Reviews use a 1/3/7/21-day ladder; revision priority also considers recency,
lapses and weak design dimensions. A capped list shows the remainder as "N more waiting".
Capstones progress from worked to faded to solo with 35-minute attempts and specific
rubric gaps. Scores are learner-confirmed reference coverage, not automated grading.
Drafts and sketches stay device-only; completion and review progress can sync.
Distributed-cluster and recovery exercises are explicit design rehearsals, not real
production operations running inside the browser.

Validate this module with `node --test src/modules/databases/course.test.ts`,
`npm run typecheck` and `npm run build`.

## Use it online — no install, no Node

**https://shubh-pandiya.github.io/learning-playground/**

Hosted free on GitHub Pages. Every push to `main` deploys automatically
(`.github/workflows/pages.yml`). It's an installable app (PWA): the first visit caches the app
shell, and each course is cached the first time you open it. After that it works offline,
including real Postgres in the SQL module.
Installed copies update themselves: a new deploy downloads in the background and the app
reloads into it. Open apps also check every hour.

### Install it as an app (desktop / dock icon)

| browser | how |
| --- | --- |
| **Chrome** (Mac/Windows/Linux/ChromeOS) | Open the site → install icon at the right of the address bar (⊕ / monitor with arrow) → **Install**. Or **⋮ → Cast, save and share → Install page as app…** |
| **Edge** | Open the site → **⋯ → Apps → Install this site as an app** (or the app icon in the address bar) |
| **Safari** (macOS Sonoma+) | Open the site → **File → Add to Dock…** (or Share → Add to Dock) |
| **Safari** (iPhone/iPad) | Share → **Add to Home Screen** |
| Firefox | No PWA install; use it as a normal tab or bookmark |

It then opens in its own window from the Dock / Start menu / Launchpad, like any app.

### Your progress

Progress is stored in the browser's localStorage, which is **per site (origin)**:
- The hosted app, the installed app (same origin) and `localhost:5199` each keep their own progress.
- To move it, use **Settings → Export progress** (JSON) on one and **Import progress** on the other.
- Clearing only **cached images and files** keeps progress, and app updates never touch it.
- Clearing **cookies and other site data** (or all browsing data), private/incognito windows, and
  uninstalling the installed app erase it. Export a backup now and then; the app reminds you
  every 14 days and asks the browser to mark its storage persistent.
- **Reset:** the **Progress** menu in the top bar (on any module page) resets that module with a
  two-click confirm; **Settings → Reset progress** resets any module or everything.

## Cloud sync (optional)

Signed-out users keep working exactly as above (this browser only). If the site owner sets up a
free Firebase project, a **Sign in** button appears. Signing in with Google syncs progress across
devices and gives the owner an **/admin** page with every learner's progress.

**What gets synced:** only the progress keys listed in `SYNC_KEYS` (`src/shared/cloud/policy.ts`):
completions, scores, review schedules, streaks, module summaries and the home study-plan course
selection. Notes, code drafts, SQL lab text and saved canvases are stripped before upload and
**stay on the device**. Settings, the home page and the backup reminder switch their storage
wording when you're signed in (`src/shared/cloud/storage-copy.ts`; validate with
`node --test src/shared/cloud/storage-copy.test.ts`).

**How it behaves:**
- localStorage stays the source of truth, so the app works offline. Every change is saved locally
  at once and marked unsent.
- **Uploads are batched** to stay inside Firebase's free daily quota (20K writes, 50K reads). A
  change goes up after 30 s with no further changes, or at most 2 minutes after the first unsent
  one. It goes immediately when you switch tabs, close the tab, sign out or press **Sync now**.
  Anything that still didn't make it (crash, killed tab, offline) uploads the next time you open
  the app on that device.
- Unchanged values, the profile (written only when it changes) and a daily `lastActive` stamp
  cost no extra writes. The live listener stops after a tab has been hidden for a minute and
  resumes when you come back.
  - A typical 20-minute session (10 lessons, 60 progress changes) went from about 61 writes and
    62 reads to about 10 writes and 11 reads.
- Per key, whichever side changed since the last sync wins. If both changed (two devices), or
  the first time a device joins an account, both sides are merged so nothing is lost.
- Resetting progress while signed in also clears it from the cloud.
- *Settings → Cloud sync* has **Sync now**, **Sign out** (keep or remove local progress) and
  **Delete my cloud copy**.
- The admin page loads only when you press **Load learners**: 25 at a time, most recently active
  first, plus a count query for the total. It's cached until you press **Refresh**. Each learner
  shown costs one read.
- The admin page is read-only. `firestore.rules` enforces that learners can only read or write
  their own document and that only the admin emails can read everyone's.

### Setting it up from any computer (no secrets on your work laptop)

Everything is done in a browser: the Firebase console and the GitHub website. **Nothing needs to
be stored on a development machine.** Use a personal laptop if you prefer.

> **What is secret and what isn't.** The Firebase *web config* (apiKey, projectId, appId) is
> public by design: it ships inside the site's JavaScript to every visitor, and Firebase Auth plus
> `firestore.rules` protect the data. It still lives in GitHub **variables**, not in the code.
> **Never** put a *service-account private key*, your Google password or a `firebase login`
> token in this repo or in client code. The app doesn't need any of them.

1. **Create the project.** Go to <https://console.firebase.google.com> → **Add project**, and
   name it (e.g. `learning-playground`). Google Analytics is not needed. The free **Spark**
   plan is enough, and no card is required.
2. **Register a web app.** Project overview → **</>** (Web) → nickname `playground`. Skip
   "Firebase Hosting". Note `apiKey`, `projectId` and `appId` from the config it shows. It is
   also under ⚙ Project settings → Your apps.
3. **Enable Google sign-in.** Build → **Authentication** → Get started → Sign-in method →
   **Google** → Enable → pick a support email → Save.
4. **Authorize the site's domain.** Authentication → **Settings → Authorized domains → Add
   domain** → `shubh-pandiya.github.io`. Add `localhost` too if you want to test locally.
5. **Create the database.** Build → **Firestore Database** → Create database → pick a region
   near you → **Start in production mode**.
6. **Publish the rules.** Firestore → **Rules**. Paste the contents of
   [`firestore.rules`](firestore.rules) and replace `replace-with-your-email@example.com` (the line marked
   **EDIT THIS**) with **your Google email** in lowercase.
   Then click **Publish**. (The placeholder stays in the repo. Your email only lives in Firebase.)
7. **Give the values to the build.** On GitHub, open the repo → **Settings → Secrets and
   variables → Actions → Variables tab → New repository variable**, and add:

   | Name | Value |
   | --- | --- |
   | `VITE_FIREBASE_API_KEY` | `apiKey` from step 2 |
   | `VITE_FIREBASE_PROJECT_ID` | `projectId` |
   | `VITE_FIREBASE_APP_ID` | `appId` |
   | `VITE_ADMIN_EMAILS` | your Google email (shows the Admin link; the rules enforce it) |
   | `VITE_FIREBASE_AUTH_DOMAIN` | optional; defaults to `<projectId>.firebaseapp.com` |

8. **Redeploy.** Actions → **Deploy to GitHub Pages** → Run workflow (or push any commit).
   A **Sign in** button then appears on the site. Sign in, then open `/admin`.

**Sign-in on mobile and desktop:** configured builds prepare Firebase before enabling Sign in,
then open Google in a pop-up from your tap. Allow pop-ups for this site and use a full browser
instead of an embedded in-app browser if needed. Cancelling leaves you signed out; connection
failures and a sign-in that takes longer than two minutes show a retryable error. A failed initial
connection times out after 20 seconds; tapping Sign in reconnects, then tap again to open Google.
Local progress remains available throughout.

GitHub Pages uses Firebase's [pop-up sign-in option](https://firebase.google.com/docs/auth/web/redirect-best-practices#signinwithpopup),
not a redirect fallback: cross-origin redirect storage can be blocked by Safari and other browsers.
Keep `VITE_FIREBASE_AUTH_DOMAIN` as the Firebase auth helper domain; do **not** change it to
`shubh-pandiya.github.io`, which cannot serve Firebase's `/__/auth/` endpoints. If Firebase reports
`auth/unauthorized-domain`, add `shubh-pandiya.github.io` under Authentication → Settings →
Authorized domains. Add `localhost` explicitly for local testing if it is absent (new Firebase
projects do not necessarily include it).

To remove cloud sync, delete those variables and redeploy. The site goes back to local-only, and
everyone's local progress is kept.

**Trying sync on a local checkout (optional, personal machine only):** copy `.env.example` to
`.env.local`, which git ignores, fill in the same values, and run `npm start`.

**Testing without any Firebase account:** use the emulators (needs Java 21+):
```sh
npx firebase-tools emulators:start --only auth,firestore --project demo-learning-playground
VITE_LP_FIREBASE_EMULATOR=1 VITE_ADMIN_EMAILS=replace-with-your-email@example.com npm start
```
In emulator mode, `window.__lpCloudStart()` and then `__lpCloudTest.signInAs('you@example.com')`
sign in without a popup.

## Run it locally (optional)

On a fresh laptop (needs **Node.js 20.19+ or 22.12+** and git; macOS: `brew install node`,
otherwise https://nodejs.org):

```bash
git clone https://github.com/Shubh-Pandiya/learning-playground.git
cd learning-playground
./start.sh        # macOS / Linux
# or: npm start   # any OS
# or: start.cmd   # Windows (double-click or run in cmd)
```

All three do the same thing:
1. Check the Node version.
2. Run `npm install --include=dev` if dependencies are missing, incomplete or out of date
   (package-lock.json changed). This also works when your npm is set to skip devDependencies
   (`NODE_ENV=production`, `omit=dev`).
3. Start the app and open the browser.

If `./start.sh` finds the app already running on :5199, it just opens the browser.

The app runs at **http://localhost:5199** (fixed host + port, `strictPort`). Progress is
saved in your browser's localStorage, which is per-origin — always use this exact URL
or your saved progress won't be visible. Back it up from **Settings → Export progress**.

### One-word command

Add an alias to your shell profile (`~/.zshrc` on macOS):

```bash
echo 'alias playground="/Users/A3182771/Projects/learning-playground/start.sh"' >> ~/.zshrc
source ~/.zshrc
playground
```

Stop the server with `Ctrl+C`.

## Automatic updates from GitHub (local install)

While the app is running (`./start.sh` / `npm start`), it keeps itself up to date with
`origin/main` (https://github.com/Shubh-Pandiya/learning-playground). This works on any
laptop with a clone, and no GitHub login is needed because the repo is public.

- It checks 3 s after start and then **every 30 minutes**: `git fetch origin main`.
- If there are new commits, it runs `git pull --ff-only` (fast-forward only), and the page reloads via HMR.
  - If `package.json` or `package-lock.json` changed, it runs `npm install --include=dev`.
  - If `package.json`/the lockfile, `vite.config.ts`, Tailwind/PostCSS config, `tsconfig.json` or `scripts/` changed, the dev server restarts automatically.
- A small toast shows **"Updated to abc1234 — What's new"** with the pulled commits.
- **It never overwrites your work.** It skips the pull and shows an "update skipped"
  badge in the header if any of these hold:
  - you have uncommitted changes to tracked files,
  - your local `main` has commits that aren't on GitHub (diverged),
  - you're on a branch other than `main`.
- Offline, or no `origin` remote: it reports the error/disabled state and retries on the next tick.
- **Your progress is never touched by updates.** It lives in the browser's localStorage, not in the repo.
- **Settings → Updates** shows the status (current/remote commit, last/next check, last
  update) and has a **Check now** button. Raw status: `GET /__updates`; trigger a check:
  `POST /__updates/check`.

| env var | default | effect |
| --- | --- | --- |
| `LP_AUTO_UPDATE` | `1` | `0` disables the updater |
| `LP_UPDATE_INTERVAL_MIN` | `30` | minutes between checks |
| `LP_NO_OPEN` | — | `1` = don't open the browser on start |

How it works:
- `npm start` runs `scripts/start.mjs`, a tiny supervisor around Vite. It relaunches Vite when
  the updater asks for a restart (exit code 75).
- The updater itself is a Vite dev-server plugin in `scripts/auto-update.ts`, so it is not part of `npm run build` output.
- With `npm run dev` the updater also runs, and it restarts Vite in-process instead.

## Requirements

Node.js 20.19+ or 22.12+ (required by Vite 8; declared in `package.json` `engines`). On macOS: `brew install node`.

If you see `Cannot find module …/node_modules/vite/bin/vite.js`, you are on an older checkout. Run `git pull`, or `npm install --include=dev`, then start again.

## Scripts

| command | what |
| --- | --- |
| `npm start` | dev server on :5199 + auto-updater, opens the browser (supervised: restarts after updates) |
| `npm run dev` | dev server (with auto-updater) without opening the browser |
| `npm run build` | typecheck + production build to `dist/` |
| `npm run typecheck` | TypeScript only |
| `npm run test:learning-standard` | check every course has a complete [learning standard](LEARNING_STANDARD.md) checklist, and print each course's score |
| `npm run preview` | serve the production build on :5199 |
| `LP_BASE=/learning-playground/ npm run build` | GitHub Pages build: subpath base, PWA/service worker, `404.html` SPA fallback (what CI runs) |

## Structure

```
src/
  app/                    shell: router, header, home, settings, update toast/status (app/updates.ts, dev only)
public/                   PWA icons (icon.svg source + generated PNGs)
.github/workflows/pages.yml  build + deploy to GitHub Pages on push to main
scripts/
  start.mjs               `npm start` supervisor (relaunches Vite after config/dep updates)
  auto-update.ts          GitHub auto-update Vite plugin (/__updates)
  shared/                 design system, UI primitives, progress persistence (see src/shared/README.md)
  app/modules.tsx         track/module registry (drives routes, nav, home, settings)
  app/today.ts            Today plan builder + streak/activity store (lp:app:activity)
  modules/dsa/            DSA Patterns              → /dsa/*            (lp:dsa:*)
  modules/system-design/  System Design             → /system-design/*  (lp:sd:*)
  modules/kafka/          Kafka                     → /kafka/*          (lp:kafka:*)
  modules/sql/            Advanced SQL              → /sql/*            (lp:sql:*)
  modules/data-modeling/  Data Modelling            → /data-modeling/*  (lp:dm:*)
```

To add a module: create `src/modules/<name>/index.tsx` (default export), add an entry to
`src/app/modules.tsx`, and add its id/namespace to `src/shared/progress`.

Stack: Vite, React 18, TypeScript (strict), Tailwind CSS, react-router, zustand
(persisted to localStorage under `lp:*` keys), dnd-kit, React Flow (`@xyflow/react`),
framer-motion, and PGlite (`@electric-sql/pglite`, Postgres compiled to WASM, for
real SQL execution in the browser; it adds ~16 MB of wasm/data assets to the build).
