# Designing Data-Intensive Applications: learning design

This course follows the site-wide [learning standard](../../../LEARNING_STANDARD.md). The checklist at the end scores it against each rule; run `npm run test:learning-standard` to check it.

An original companion to the book: 48 lessons across 12 chapters. Each lesson runs Predict, Study (8 parts), Recall, Explain, Mix and Lab with an in-browser experiment, then joins the 1/3/7/21-day review ladder. It never copies the book's text.

## Learning standard checklist: Designing Data-Intensive Applications

Audited 2026-12-28. `met` = in essentially every lesson; `partial` = present but weak or only in some places; `gap` = missing.

| rule | status | evidence | next step |
|---|---|---|---|
| L1 | met | `pages.tsx`: prediction gates study; every reveal (recall, explain, scenarios, mix, lab observation) uses `RevealButton` and stays locked until a 15+ word attempt (`REVEAL_MIN_WORDS`, `src/shared/progress/reveal.ts`); review locks Study until recall is recorded; Review-page mix starts from an empty box and offers the last answer only after the new attempt; separate rapid-fire questions. |  |
| L2 | met | `schedule.ts` ladder 1/3/7/21; due reviews reported to home (`ProgressReporter.tsx`). |  |
| L3 | met | Mix step per lesson compares two mechanisms (`pages.tsx:69`). |  |
| L4 | partial | Predict, study, recall loop; no worked, then faded, then solo exercise. | Add a worked example then a faded exercise per lesson. |
| L5 | partial | `diagram` is a list of labelled steps; drawn visuals only for some lessons (`visuals.tsx`). | Give every lesson a drawn diagram beside its explanation. |
| L6 | partial | `intuition` opens each lesson; no "picture it" prompt. | Add a "picture it" prompt per lesson. |
| L7 | met | Prediction is required before study. |  |
| L8 | met | Explain step needs 40 words, then compares with a reference (`pages.tsx:129`). |  |
| L9 | gap | No timed practice. | Add timed chapter-level design questions with feedback on missed points. |
| L10 | met | In-module experiments (`experiments.ts`) and a calculation in every lesson. |  |
| L11 | partial | Concept text uses terms without first-use plain definitions in places. | Add plain first-use definitions. |
| L12 | partial | Retrieval, explain and mix exist; no original chapter summary or link to a system the learner knows. | Add a per-chapter "summarise in your words" and "where have you seen this" step. |
