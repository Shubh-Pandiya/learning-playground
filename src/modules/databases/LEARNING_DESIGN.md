# Database Design & Scaling: learning design

This course follows the site-wide [learning standard](../../../LEARNING_STANDARD.md). The checklist at the end scores it against each rule; run `npm run test:learning-standard` to check it.

The goal is to choose, model, tune and scale databases from the workload, for both SDE and DE roles. Each of the 27 lessons runs Predict, Study (8 parts with "Words to know" and 5 rapid-fire probes), Recall, Explain, Mix and Lab, then joins the 1/3/7/21-day review ladder; 9 capstones add timed design attempts with a gap log.

## Learning standard checklist: Database Design & Scaling

Audited 2026-12-28. `met` = in essentially every lesson; `partial` = present but weak or only in some places; `gap` = missing.

| rule | status | evidence | next step |
|---|---|---|---|
| L1 | met | `pages/Lesson.tsx`: prediction gates study; every reveal (recall, explain, scenarios, lab expected observation) stays locked until a 15+ word attempt (`REVEAL_MIN_WORDS`, `RevealButton`); review locks Study until recall is recorded; mix picks are scored once and saved (`progress.picks`); 5 distinct rapid-fire per lesson. |  |
| L2 | met | `schedule.ts` `LADDER = [1, 3, 7, 21]`; lapse returns tomorrow; due reviews reported to home. |  |
| L3 | met | Mix step per lesson and `/databases/mixed`. |  |
| L4 | partial | Capstones have worked, faded and solo modes; lessons do not. | Add a worked example then a faded exercise per lesson. |
| L5 | partial | `figure` is a list of steps, not a drawn diagram beside the words. | Render lesson figures as diagrams (pages, index, log) with captions. |
| L6 | partial | Every lesson opens with an analogy; no "picture it" prompt. | Add a one-line "imagine 1,000 writes arriving" style prompt per lesson. |
| L7 | met | Predict step is required before study. |  |
| L8 | met | Feynman step with a 40-word minimum and reference comparison. |  |
| L9 | met | Timed capstones with dimension scores, gap log and redo. |  |
| L10 | partial | Lab step is a write-up plus one calculation; the real labs are in other courses. | Add an in-module simulator (e.g. N/W/R quorum, backlog DB-04). |
| L11 | partial | "Words to know" in every lesson, but answers are still terse notes. | Rewrite answers as full plain sentences (backlog DB-02b). |
| L12 | partial | Capacity math in every lesson; no in-module `EXPLAIN` or internals visual. | Add an `EXPLAIN` exercise and a B-tree vs LSM contrast inside the course. |
