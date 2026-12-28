# AI Engineering: learning design

This course follows the site-wide [learning standard](../../../LEARNING_STANDARD.md). The checklist at the end scores it against each rule; run `npm run test:learning-standard` to check it.

The goal is to understand how neural networks, transformers, RAG and agents work inside, and to practise AI interviews from SDE-1 to SDE-3. Lessons pair visual walkthroughs with code, browser experiments and spaced review questions. `frontier.ts` adds prompt caching, reasoning models, PagedAttention serving, hybrid search with RRF and MCP security, each with a predict-first question, a worked calculation, three questions and cited sources.

## Learning standard checklist: AI Engineering

Audited 2026-12-28. `met` = in essentially every lesson; `partial` = present but weak or only in some places; `gap` = missing.

| rule | status | evidence | next step |
|---|---|---|---|
| L1 | partial | `lesson.tsx`: optional `predict` asks a written prediction before the explanation, gated by the shared `RevealButton`; only the `frontier.ts` lessons use it so far. | Add one retrieval or prediction question before each lesson explanation. |
| L2 | met | `store.ts` + `ladder.ts`: correct answers climb the 1/3/7/21-day ladder (older saved intervals step to the next rung), misses return in 10 minutes; due reviews reported to home. |  |
| L3 | partial | `index.tsx` Review follows lesson order. | Interleave due questions across lessons in Review. |
| L4 | gap | Walkthrough then quiz; no worked, then faded, then solo practice. | Add a solved example, a hinted exercise and an unaided exercise per lesson. |
| L5 | partial | Code and visual steps are side by side in some lessons only. | Give every mechanism a labelled visual beside its explanation. |
| L6 | partial | Each lesson has an analogy; no "picture it" prompt. | Add a concrete "imagine this" scenario before the formal idea. |
| L7 | partial | `lesson.tsx`: `GatedAnswer` locks predict-first answers and interview model answers until a 15-word attempt; the mechanism-step prediction input is still ungated. | Require a prediction before showing the outcome. |
| L8 | partial | "Explain it back" is guidance only; nothing is typed or compared. | Add a typed explanation and a reference to compare. |
| L9 | gap | `index.tsx` interview dojo gates model answers behind a written attempt; no timer or targeted feedback. | Add timed interview prompts with a checklist of what was missed. |
| L10 | partial | Labs exist but are not linked from every lesson. | Link each lesson to a required browser experiment. |
| L11 | partial | Terms are decoded in places; no first-use definitions everywhere. | Add first-use plain definitions across lesson text. |
| L12 | partial | Visual lessons and labs exist; not every topic has a parameter you can change. | Give every topic an explorable control and a small from-scratch build. |
