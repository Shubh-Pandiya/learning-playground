# Writing judge specs

Each file `judge/specs/<category>.ts` (same name as `problems/<category>.ts`) exports
`export const specs: JudgeSpec[]`. A spec is our **own** test design for one problem. We never copy
LeetCode, NeetCode or GFG tests, and we never call their APIs. The contract is in `judge/types.ts`; the
worked examples are `arrays-hashing.ts` (fn + custom checker), `linked-list.ts` (ListNode, CycleList,
RandomList, design + `solutions` override), `trees.ts` (TreeNode/TreeRef/TreeVal, roundtrip codec) and
`graphs.ts` (Graph).

## What the runner proves

`node src/modules/dsa/judge/runner.ts --cat <category> --no-write -v` (or pass problem ids instead of
`--cat`) builds the suite and checks five things. A problem is **Judge ready** only if all of them hold:

1. **Statement agrees with the reference.** Every `problem.details.examples[i].args` passes `validate`, and
   `ref` reproduces the statement's shown output.
2. **Suite is complete.** It has the examples, `cases`, at least 50 *distinct* valid random tests and
   at least one stress test, and nothing threw.
3. **JS reference passes its own suite.**
4. **Every mutant is rejected.** Each one gets a wrong answer, an error or a Time Limit on some test.
   That is 100% of 3–5 mutants.
5. **Shipped solutions pass.** The Python solution (`problem.code`) and the Java/C++ solutions
   (`problems/lang/*` LangPack) pass every test through the real drivers (CPython, javac/java,
   clang++), within the relative time limit. Use `solutions` overrides only when the shipped code can't
   run under the LeetCode signature, for example because it uses an undefined helper class.

`--no-write` keeps `judge/ready.ts` untouched. Always pass it while authoring in parallel. The
coordinator regenerates `ready.ts` with a full run.

## Field by field

- **`sig`**: the LeetCode signature (method name exactly as on LeetCode, camelCase). Use one of the types
  in `JType`. For `void` in-place problems, set `ret: 'void', inplace: <param index>`; then `ref` and the
  mutants **return** the final value of that param. If the problem needs a type the drivers don't support,
  skip it and say so in your report. Don't extend the drivers.
- **`fromInput`**: maps the playground's named input object (`problem.input`,
  `details.examples[].args`, presets) to the positional args. Look at the problem's `input` shape.
- **`ref`**: a plain, fast, obviously-correct JS solution on JSON values. It must not mutate its args.
  Expected outputs come from it, so it must be right. Cross-check it against the statement examples
  (the runner does this) and think hard about ties and ordering.
- **`validate`**: encodes the problem's real constraints, taken from `problem.details.constraints`
  (n range, value range, sortedness, uniqueness, "exactly one answer", guaranteed connectivity…).
  Return a short reason string when violated. Invalid inputs are dropped from random/preset tests; an
  invalid hand case or example is reported as an error.
- **`check`**: only when several answers are valid. Use `anyOrder` or `anyOrderDeep` from `check.ts`,
  or write a checker that verifies the property, e.g. "is a valid topological order" or "pair sums to
  target", using `args`.
- **`cases`**: 5–10 small hand-written cases, each with a `note` naming the bug it targets. Draw them
  only from the problem's constraints: empty or single input (only if allowed), all duplicates, equal
  values, negatives or zero (only if allowed), answer at the first or last index, no answer (only if
  allowed), sorted or reverse sorted, extreme values (overflow: use 32-bit limits where the problem
  allows), skewed trees, disconnected graphs (only if allowed). "Tricky" means small and pointed, not
  big.
- **`gen(r, i)`**: called 100 times with a seeded `Rng` (`judge/rng.ts`: `int, bool, pick, shuffle,
  ints, distinct, str, size, edgy`, tree helpers `randomTree, randomBST, chainTree, toTree, fromTree`,
  `designOps`). Mix tiny cases (i < 30–40, using `r.size` so 0/1/2 show up often) with medium ones;
  vary value ranges (small ranges create duplicates). Every generated input must pass `validate`.
  Retry inside `gen` if you need a guarantee such as exactly one answer. At least 50 must be distinct.
- **`stress`**: 1–2 inputs at the maximum constraint size, shaped to hurt wrong complexities
  (all-equal, sorted, worst-case for naive pruning). Keep recursion depth ≤ ~2000 (deep chains above
  that blow Python's stack in the browser); if `n` can be 10⁵ for a tree, use a balanced/random shape.
  User time over `max(20 × reference, floor)` is Time Limit.
- **`mutants`**: 3–5 *typical* wrong solutions people actually write. Kinds: off-by-one,
  missed duplicate, wrong boundary (`<` vs `<=`), greedy that fails, wrong edge case, overflow
  (only if the problem is about it), logic slip, too-slow brute force. Write them as real code, not
  "return a wrong constant". Add a `slow` mutant only if brute force is genuinely too slow at max
  constraints (for example O(n²) with n = 10⁵). If a slow mutant survives because the problem's limits
  are small, drop it. If any mutant survives, add a targeted hand case or improve `gen`. Don't
  weaken the mutant.
- **`note`** (optional): any place our contract differs from LeetCode's, shown to the user.
- **`solutions`** (optional): full user-style programs for `python`/`java`/`cpp`, only when the shipped
  code can't run as-is. Don't edit `problems/**`. If a shipped solution is actually *wrong*, report it
  rather than hiding it with an override.

## Design problems

`sig.kind: 'design'`, args = `[ops, opArgs]` where `ops[0]` is the class name and `opArgs[0]` the
constructor args (build with `designOps`). The output is one entry per op including the constructor's
`null` (LeetCode form); the runner accepts statement examples that omit that leading `null`.

## Done means

`node src/modules/dsa/judge/runner.ts --cat <category> --no-write` prints ✓ for every problem you
could make ready. Problems that can't reach 100% (unsupported type, nondeterministic output that no
checker can verify, …) stay out of the file or stay ✗ with a stated reason. They fall back to
"Solve on LeetCode/NeetCode" in the UI.
