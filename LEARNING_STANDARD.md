# Learning standard

Every course on this site follows this standard. It describes how people understand, picture, learn and remember best, based on learning research, and the best-known ways to learn each subject we teach.

Each course has its own `src/modules/<course>/LEARNING_DESIGN.md`. That file links here and keeps a **Learning standard checklist**: one row per rule below, with a status (`met`, `partial` or `gap`) and evidence. `npm run test:learning-standard` checks that every course has that checklist and that it is complete. Review cycles score the reviewed course against it.

## The 12 rules

Each rule says what it means, what a course must do, and why.

| id | Rule | What a course must do | Why (evidence) |
|---|---|---|---|
| L1 | **Test yourself before you see the answer** | Every concept has questions the learner answers (in their head, typed or clicked) *before* the answer appears. Re-reading is not practice. | Practice testing is one of the two most effective study methods ([Dunlosky et al. 2013][dunlosky]); testing beats re-reading for long-term memory ([Roediger & Karpicke 2006][roediger]). |
| L2 | **Spread reviews out** | Finished items come back for review at growing gaps, for example after about 1, 3, 7 and 21 days (a fixed ladder or an SM-2-style scheduler both count). A failed review comes back sooner. Due reviews show on the home plan. | Spaced practice beats cramming, and the best gap grows with how long you need to remember ([Cepeda et al. 2008][cepeda]). |
| L3 | **Mix problem types** | Review sessions mix topics so the learner must first decide *which* idea applies, not just apply the one they just read. | Shuffled practice improves the ability to pick the right method ([Rohrer & Taylor 2007][rohrer]). |
| L4 | **Solved example, then hints, then on your own** | New skills start with a fully worked example, then practice with hints that fade, then unaided practice. | Worked examples help beginners most; fading the steps helps them move to solving alone ([Renkl & Atkinson 2003][renkl]). |
| L5 | **Picture and words together** | Every mechanism has a diagram or animation *next to* a short plain-words explanation, not a wall of text. | Relevant words and pictures placed together usually help people learn ([Mayer 2009][mayer]; dual coding, [Paivio 1990][paivio]). |
| L6 | **Help the learner imagine it** | Start with an everyday analogy or story before the formal idea. Ask the learner to picture or mentally run the process ("imagine 1,000 users press Buy at once"). Then move from concrete to abstract. | Comparing a familiar case with a new one builds transferable understanding ([Gentner et al. 2003][gentner]); imagining a procedure helps once basics are known ([Cooper et al. 2001][cooper]); concrete-then-abstract teaching transfers better ([Fyfe et al. 2014][fyfe]). |
| L7 | **Try first, then compare** | Before teaching, ask the learner to predict, guess or attempt. Then show the reference and let them compare. | A supported attempt before instruction, even a wrong one, can improve later learning ([Richland et al. 2009][richland]; [Kapur 2008][kapur]). |
| L8 | **Explain why in your own words** | Each lesson asks the learner to explain the idea and its trade-off in their own words, then compare with a reference. | Self-explanation improves understanding ([Chi et al. 1994][chi]). |
| L9 | **Timed practice with specific feedback** | Interview-style practice runs under a realistic time limit. Feedback names exactly what was missed and why it matters. | Deliberate practice needs clear goals and feedback ([Ericsson et al. 1993][ericsson]); feedback helps most when it says what to change, not just a score ([Hattie & Timperley 2007][hattie]). |
| L10 | **Do, don't just read** | Every concept has at least one activity: predict, build or drag-and-drop, run a lab or simulation, calculate, debug or solve a scenario. Long read-only stretches are a defect. | Active learning lowers failure rates in STEM courses compared with lectures ([Freeman et al. 2014][freeman]). |
| L11 | **Plain language** | Short sentences and everyday words. Every technical term is defined in plain words when first used. Keep the depth; simplify the wording. | Unneeded mental effort leaves less working memory for learning (cognitive load, [Sweller 1988][sweller]). |
| L12 | **Use the best method for the subject** | The course uses the subject-specific methods listed below. | See each subject. |

Also expected everywhere: progress is saved and shown, drafts stay on the device, and pages work on a 375px phone and with a keyboard.

## Best ways to learn each subject (L12)

- **DSA and algorithms.** Learners must *interact* with algorithm animations (predict the next step, change inputs), not just watch them: how learners engage with an animation matters more than how it looks ([Hundhausen et al. 2002][hundhausen]). Label the sub-goals of a solution ([Margulieux et al. 2016][subgoals]). Add Parsons problems (put shuffled code lines in order) as an extra, often quicker, practice format next to writing code ([Ericson et al. 2017][parsons]). Practise recognising the pattern from the problem statement with mixed sets (L3).
- **System design and LLD.** Learn from cases: study solved designs, then new problems that reuse the same ideas ([Kolodner 1993][kolodner]). Show contrasting cases side by side, such as cache-aside vs write-through, before naming the rule ([Schwartz & Bransford 1998][schwartz]). Inject failures into a design and do capacity estimates with numbers.
- **Backend, Java and Spring.** Read and trace code before writing it: predict the output, run it, investigate, change it, then make your own (PRIMM, [Sentance et al. 2019][primm]). Use code-tracing questions, because many beginners struggle to read and trace code ([Lister et al. 2004][lister]).
- **Kafka and distributed systems.** Use interactive simulations where the learner changes settings and sees behaviour, including failures such as broker loss, rebalances and lag ([Wieman et al. 2008][phet]). Predict first (L7), then run.
- **SQL.** Write real queries against a real database and get immediate results, then compare with a reference. Target known error types, such as wrong joins, NULL logic and GROUP BY mistakes ([Taipalus et al. 2018][taipalus]). Predict the result table before running.
- **Data modelling.** Go from concrete to abstract: start from real sample rows and queries, then build the model ([Fyfe et al. 2014][fyfe]). Compare good and bad models of the same data ([Schwartz & Bransford 1998][schwartz]).
- **Data engineering system design.** Use the same case-based and failure-injection methods as system design, plus simulations of late data, replays and backfills.
- **Database design and scaling.** Make the internals visible (pages, indexes, logs), use `EXPLAIN` on real queries, and do capacity maths with stated assumptions. Use contrasting cases such as B-tree vs LSM and range vs hash sharding.
- **AI engineering.** Use explorable, interactive visuals where the learner changes parameters and watches the model react ([Wieman et al. 2008][phet]). Build small versions from scratch in the browser. Go from concrete examples to formulas ([Fyfe et al. 2014][fyfe]).
- **Books (DDIA).** Retrieve after each section instead of re-reading; this beats concept-mapping while reading ([Karpicke & Blunt 2011][karpicke]). Ask "why is this true?" questions (elaborative interrogation, [Dunlosky et al. 2013][dunlosky]), connect each chapter to systems the learner knows, and write original summaries. Never copy the book's text.

## How to use this standard

1. **New lesson or course:** check all 12 rules before publishing and fill the checklist in the course's `LEARNING_DESIGN.md`.
2. **Review cycle:** score the course against each rule (`met`, `partial` or `gap`), with evidence (`file:line` or route). Add every `partial` or `gap` to the improvement backlog with a concrete fix.
3. **Keep it honest:** `met` means a learner meets the rule in every lesson, not in one example.

## Sources

The studies support each general principle. Applying them to a particular subject or exercise is our judgment, so check that learners actually improve.

[dunlosky]: https://doi.org/10.1177/1529100612453266 "Dunlosky, Rawson, Marsh, Nathan & Willingham (2013). Improving students' learning with effective learning techniques: promising directions from cognitive and educational psychology. Psychological Science in the Public Interest 14(1)."
[roediger]: https://doi.org/10.1111/j.1467-9280.2006.01693.x "Roediger & Karpicke (2006). Test-enhanced learning: taking memory tests improves long-term retention. Psychological Science 17(3)."
[cepeda]: https://doi.org/10.1111/j.1467-9280.2008.02209.x "Cepeda, Vul, Rohrer, Wixted & Pashler (2008). Spacing effects in learning: a temporal ridgeline of optimal retention. Psychological Science 19(11)."
[rohrer]: https://doi.org/10.1007/s11251-007-9015-8 "Rohrer & Taylor (2007). The shuffling of mathematics problems improves learning. Instructional Science 35(6)."
[renkl]: https://doi.org/10.1207/S15326985EP3801_3 "Renkl & Atkinson (2003). Structuring the transition from example study to problem solving in cognitive skill acquisition: a cognitive load perspective. Educational Psychologist 38(1)."
[mayer]: https://doi.org/10.1017/CBO9780511811678 "Mayer (2009). Multimedia Learning (2nd ed.). Cambridge University Press."
[paivio]: https://global.oup.com/academic/product/mental-representations-9780195066661 "Paivio (1990). Mental Representations: A Dual Coding Approach. Oxford University Press."
[gentner]: https://doi.org/10.1037/0022-0663.95.2.393 "Gentner, Loewenstein & Thompson (2003). Learning and transfer: a general role for analogical encoding. Journal of Educational Psychology 95(2)."
[cooper]: https://doi.org/10.1037/1076-898X.7.1.68 "Cooper, Tindall-Ford, Chandler & Sweller (2001). Learning by imagining. Journal of Experimental Psychology: Applied 7(1)."
[fyfe]: https://doi.org/10.1007/s10648-014-9249-3 "Fyfe, McNeil, Son & Goldstone (2014). Concreteness fading in mathematics and science instruction: a systematic review. Educational Psychology Review 26(1)."
[richland]: https://doi.org/10.1037/a0016496 "Richland, Kornell & Kao (2009). The pretesting effect: do unsuccessful retrieval attempts enhance learning? Journal of Experimental Psychology: Applied 15(3)."
[kapur]: https://doi.org/10.1080/07370000802212669 "Kapur (2008). Productive failure. Cognition and Instruction 26(3)."
[chi]: https://doi.org/10.1207/s15516709cog1803_3 "Chi, de Leeuw, Chiu & LaVancher (1994). Eliciting self-explanations improves understanding. Cognitive Science 18(3)."
[ericsson]: https://doi.org/10.1037/0033-295X.100.3.363 "Ericsson, Krampe & Tesch-Römer (1993). The role of deliberate practice in the acquisition of expert performance. Psychological Review 100(3)."
[hattie]: https://doi.org/10.3102/003465430298487 "Hattie & Timperley (2007). The power of feedback. Review of Educational Research 77(1)."
[freeman]: https://doi.org/10.1073/pnas.1319030111 "Freeman et al. (2014). Active learning increases student performance in science, engineering, and mathematics. PNAS 111(23)."
[sweller]: https://doi.org/10.1207/s15516709cog1202_4 "Sweller (1988). Cognitive load during problem solving: effects on learning. Cognitive Science 12(2)."
[hundhausen]: https://doi.org/10.1006/jvlc.2002.0237 "Hundhausen, Douglas & Stasko (2002). A meta-study of algorithm visualization effectiveness. Journal of Visual Languages and Computing 13(3)."
[subgoals]: https://doi.org/10.1080/08993408.2016.1144429 "Margulieux, Catrambone & Guzdial (2016). Employing subgoals in computer programming education. Computer Science Education 26(1)."
[parsons]: https://doi.org/10.1145/3141880.3141895 "Ericson, Margulieux & Rick (2017). Solving Parsons problems versus fixing and writing code. Proceedings of the 17th Koli Calling International Conference on Computing Education Research."
[kolodner]: https://books.google.com/books?vid=ISBN1558602372 "Kolodner (1993). Case-Based Reasoning. Morgan Kaufmann."
[schwartz]: https://doi.org/10.1207/s1532690xci1604_4 "Schwartz & Bransford (1998). A time for telling. Cognition and Instruction 16(4)."
[primm]: https://doi.org/10.1080/08993408.2019.1608781 "Sentance, Waite & Kallia (2019). Teaching computer programming with PRIMM: a sociocultural perspective. Computer Science Education 29(2-3)."
[lister]: https://doi.org/10.1145/1041624.1041673 "Lister et al. (2004). A multi-national study of reading and tracing skills in novice programmers. ACM SIGCSE Bulletin 36(4)."
[phet]: https://doi.org/10.1126/science.1161948 "Wieman, Adams & Perkins (2008). PhET: simulations that enhance learning. Science 322(5902)."
[taipalus]: https://doi.org/10.1145/3231712 "Taipalus, Siponen & Vartiainen (2018). Errors and complications in SQL query formulation. ACM Transactions on Computing Education 18(3)."
[karpicke]: https://doi.org/10.1126/science.1199327 "Karpicke & Blunt (2011). Retrieval practice produces more learning than elaborative studying with concept mapping. Science 331(6018)."
