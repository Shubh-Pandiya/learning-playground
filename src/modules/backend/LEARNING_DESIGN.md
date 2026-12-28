# Backend Engineering Mastery: learning design

This course follows the site-wide [learning standard](../../../LEARNING_STANDARD.md). The checklist at the end scores it against each rule; run `npm run test:learning-standard` to check it.

The goal is to reason about production backend behaviour (APIs, concurrency, caching, messaging, reliability) and explain trade-offs in interviews. Each lesson runs the loop Predict, Study (8 parts), Recall, Explain, Mix and Lab, then joins spaced review; capstones add worked, faded and solo design attempts.

## Learning standard checklist: Backend Engineering Mastery

Audited 2026-12-28. `met` = in essentially every lesson; `partial` = present but weak or only in some places; `gap` = missing.

| rule | status | evidence | next step |
|---|---|---|---|
| L1 | met | Predict step gates the study view. Every reveal (recall, explain, scenarios, lab expected observation) stays locked until a 15+ word attempt (`REVEAL_MIN_WORDS`, `RevealButton`); review locks Study until recall is recorded; mix picks are scored once and saved (`progress.picks`). "Interview mastery" shows 5 rapid-fire probes per lesson (`rapid`) that differ from the study points; `course.test.ts` enforces this. | — |
| L2 | met | `schedule.ts`: `LADDER = [1, 3, 7, 21]`, lapse returns tomorrow; due reviews reported to home. |  |
| L3 | met | `schedule.ts` `interleave()` and the Mix step (`MixedPair`). |  |
| L4 | partial | Capstones have worked/faded/solo modes; lessons do not. | Add a short worked example then a faded exercise to each lesson. |
| L5 | partial | Every lesson has a `figure`, but it is a step list, not a drawn diagram beside the words. | Render figures as diagrams with captions next to the mechanism text. |
| L6 | partial | Every lesson has an analogy first; no "picture it" prompt. | Add a one-line "imagine this happening" prompt per lesson. |
| L7 | met | Predict stage gates the study view. |  |
| L8 | met | Feynman step with a 40-word minimum and reference comparison. |  |
| L9 | partial | Capstone attempts record seconds; no visible timer with per-dimension feedback in every capstone. | Add a visible timer and missed-dimension feedback to capstone attempts. |
| L10 | met | Predict, recall sketch, explain, mix and lab steps in every lesson. |  |
| L11 | partial | Answers are terse and use undefined jargon. | Add a "Words to know" list per lesson (as in Databases DB-02). |
| L12 | partial | No predict-output and trace-code activity (PRIMM). | Add a predict-the-output code trace to each lesson. |
