import { useState } from 'react';
import { Lock, LockOpen } from 'lucide-react';
import { cn } from '@/shared/cn';
import { StepControls, useStepper } from '@/shared/ui';
import { Rich } from '../../ui/Rich';

interface RStep {
  /** 1 or 2 = that thread acts; 0 = narrator. */
  t: 0 | 1 | 2;
  text: string;
  state: Record<string, string>;
  /** Locks held, e.g. { A: 'T1' }. */
  locks?: Record<string, string>;
  /** Thread state shown in the lane header. */
  st?: { 1?: string; 2?: string };
  tone?: 'ok' | 'bad' | 'warn';
}
interface RMode {
  id: string;
  label: string;
  code: string;
  steps: RStep[];
  verdict: { tone: 'ok' | 'bad' | 'warn'; text: string };
}
interface Scenario {
  id: string;
  title: string;
  setup: string;
  modes: RMode[];
}

const SCENARIOS: Scenario[] = [
  {
    id: 'seat',
    title: 'Last seat: check-then-act',
    setup: 'One seat left. Two users press **Book** at the same millisecond; two request threads run `if (seatsLeft > 0) { seatsLeft--; book(); }`.',
    modes: [
      {
        id: 'none',
        label: 'No protection',
        code: 'if (show.seatsLeft > 0) {\n  show.seatsLeft--;\n  book(user);\n}',
        steps: [
          { t: 0, text: 'Both threads start. Shared state: one seat.', state: { seatsLeft: '1', bookings: '[]' } },
          { t: 1, text: 'T1 reads `seatsLeft` → 1', state: { seatsLeft: '1', bookings: '[]' }, st: { 1: 'read 1' } },
          { t: 2, text: 'T2 reads `seatsLeft` → 1 (T1 has not written yet)', state: { seatsLeft: '1', bookings: '[]' }, st: { 1: 'read 1', 2: 'read 1' }, tone: 'warn' },
          { t: 1, text: 'T1 checks 1 > 0 ✓ and writes `seatsLeft = 0`, books', state: { seatsLeft: '0', bookings: '[T1]' }, st: { 1: 'booked', 2: 'read 1' } },
          { t: 2, text: 'T2 acts on its stale read: 1 > 0 ✓, writes `seatsLeft = 0`, books', state: { seatsLeft: '0', bookings: '[T1, T2]' }, st: { 1: 'booked', 2: 'booked' }, tone: 'bad' },
        ],
        verdict: { tone: 'bad', text: '**Overbooked.** The check and the act are two steps; another thread slipped between them. `seatsLeft--` is itself read-modify-write, so even the counter can lose updates.' },
      },
      {
        id: 'sync',
        label: 'synchronized (pessimistic lock)',
        code: 'synchronized (show) {\n  if (show.seatsLeft > 0) {\n    show.seatsLeft--;\n    book(user);\n  }\n}',
        steps: [
          { t: 0, text: 'Both threads start.', state: { seatsLeft: '1', bookings: '[]' } },
          { t: 1, text: 'T1 acquires the monitor on `show`', state: { seatsLeft: '1', bookings: '[]' }, locks: { show: 'T1' }, st: { 1: 'holds lock' } },
          { t: 2, text: 'T2 tries to enter → **BLOCKED** waiting for the monitor', state: { seatsLeft: '1', bookings: '[]' }, locks: { show: 'T1' }, st: { 1: 'holds lock', 2: 'BLOCKED' }, tone: 'warn' },
          { t: 1, text: 'T1 reads 1, checks, writes 0, books, releases the monitor', state: { seatsLeft: '0', bookings: '[T1]' }, st: { 1: 'done', 2: 'BLOCKED' } },
          { t: 2, text: 'T2 acquires the monitor and reads `seatsLeft` → 0 (fresh: unlock happens-before lock)', state: { seatsLeft: '0', bookings: '[T1]' }, locks: { show: 'T2' }, st: { 1: 'done', 2: 'holds lock' } },
          { t: 2, text: 'T2 checks 0 > 0 ✗ → “sold out”, releases', state: { seatsLeft: '0', bookings: '[T1]' }, st: { 1: 'done', 2: 'sold out' }, tone: 'ok' },
        ],
        verdict: { tone: 'ok', text: '**Correct.** Check and act are one critical section. Cost: every booking for this show is serialised, threads park while waiting, and it only works inside one JVM. Across servers you need a DB row lock (`SELECT … FOR UPDATE`) or a distributed lock.' },
      },
      {
        id: 'cas',
        label: 'Optimistic version (CAS)',
        code: '// read (seatsLeft, version), then:\nUPDATE show SET seats_left = seats_left - 1,\n  version = version + 1\nWHERE id = ? AND version = ? AND seats_left > 0;\n// 0 rows updated → re-read and retry',
        steps: [
          { t: 0, text: 'Both threads start. Row carries a version.', state: { seatsLeft: '1', version: '7', bookings: '[]' } },
          { t: 1, text: 'T1 reads (1, v7)', state: { seatsLeft: '1', version: '7', bookings: '[]' }, st: { 1: 'read v7' } },
          { t: 2, text: 'T2 reads (1, v7). No lock taken, nobody waits.', state: { seatsLeft: '1', version: '7', bookings: '[]' }, st: { 1: 'read v7', 2: 'read v7' } },
          { t: 1, text: 'T1: `UPDATE … WHERE version = 7` → 1 row. Seat taken, version 8', state: { seatsLeft: '0', version: '8', bookings: '[T1]' }, st: { 1: 'booked', 2: 'read v7' } },
          { t: 2, text: 'T2: `UPDATE … WHERE version = 7` → **0 rows**: someone changed it', state: { seatsLeft: '0', version: '8', bookings: '[T1]' }, st: { 1: 'booked', 2: 'conflict' }, tone: 'warn' },
          { t: 2, text: 'T2 re-reads (0, v8) → “sold out”', state: { seatsLeft: '0', version: '8', bookings: '[T1]' }, st: { 1: 'booked', 2: 'sold out' }, tone: 'ok' },
        ],
        verdict: { tone: 'ok', text: '**Correct without blocking.** The compare and the write are one atomic step in the DB (or `AtomicInteger.compareAndSet` in memory). Cost: wasted work and retries under high contention; on a hot flash sale, pessimistic locking or a queue can be cheaper.' },
      },
    ],
  },
  {
    id: 'transfer',
    title: 'Transfer A → B while B → A: deadlock',
    setup: 'T1 transfers A → B, T2 transfers B → A at the same time. Each must lock both accounts so money is neither created nor lost.',
    modes: [
      {
        id: 'nested',
        label: 'lock(from) then lock(to)',
        code: 'synchronized (from) {\n  synchronized (to) {\n    from.debit(amt);\n    to.credit(amt);\n  }\n}',
        steps: [
          { t: 0, text: 'Both transfers start.', state: { A: '100', B: '100' } },
          { t: 1, text: 'T1 locks A (its `from`)', state: { A: '100', B: '100' }, locks: { A: 'T1' }, st: { 1: 'holds A' } },
          { t: 2, text: 'T2 locks B (its `from`)', state: { A: '100', B: '100' }, locks: { A: 'T1', B: 'T2' }, st: { 1: 'holds A', 2: 'holds B' } },
          { t: 1, text: 'T1 wants B → waits for T2', state: { A: '100', B: '100' }, locks: { A: 'T1', B: 'T2' }, st: { 1: 'holds A, wants B', 2: 'holds B' }, tone: 'warn' },
          { t: 2, text: 'T2 wants A → waits for T1', state: { A: '100', B: '100' }, locks: { A: 'T1', B: 'T2' }, st: { 1: 'holds A, wants B', 2: 'holds B, wants A' }, tone: 'bad' },
          { t: 0, text: 'Cycle T1 → B → T2 → A → T1. Nobody can proceed, forever.', state: { A: '100', B: '100' }, locks: { A: 'T1', B: 'T2' }, st: { 1: 'DEADLOCKED', 2: 'DEADLOCKED' }, tone: 'bad' },
        ],
        verdict: { tone: 'bad', text: '**Deadlock.** All four Coffman conditions hold: mutual exclusion, hold-and-wait, no preemption, circular wait. `jstack` shows “Found one Java-level deadlock”. Break any one condition to fix it.' },
      },
      {
        id: 'order',
        label: 'Global lock ordering',
        code: 'Account first = a.id < b.id ? a : b;\nAccount second = first == a ? b : a;\nsynchronized (first) {\n  synchronized (second) { /* move money */ }\n}',
        steps: [
          { t: 0, text: 'Both transfers start. Rule: always lock the lower id first.', state: { A: '100', B: '100' } },
          { t: 1, text: 'T1 locks A (lower id)', state: { A: '100', B: '100' }, locks: { A: 'T1' }, st: { 1: 'holds A' } },
          { t: 2, text: 'T2 also wants A first (lower id) → waits. It holds nothing.', state: { A: '100', B: '100' }, locks: { A: 'T1' }, st: { 1: 'holds A', 2: 'waits A' }, tone: 'warn' },
          { t: 1, text: 'T1 locks B, moves 30, releases both', state: { A: '70', B: '130' }, st: { 1: 'done', 2: 'waits A' } },
          { t: 2, text: 'T2 locks A, then B, moves 50, releases', state: { A: '120', B: '80' }, st: { 1: 'done', 2: 'done' }, tone: 'ok' },
        ],
        verdict: { tone: 'ok', text: '**No cycle possible.** Everyone acquires in the same global order, which removes circular wait. Cost: you need a stable total order (ids) and discipline in every code path; one rogue path reintroduces the deadlock.' },
      },
      {
        id: 'try',
        label: 'tryLock with timeout',
        code: 'if (from.lock.tryLock(50, MILLISECONDS)) try {\n  if (to.lock.tryLock(50, MILLISECONDS)) try {\n    /* move money */ return;\n  } finally { to.lock.unlock(); }\n} finally { from.lock.unlock(); }\nsleep(jitter()); // then retry',
        steps: [
          { t: 0, text: 'Both start with ReentrantLock.', state: { A: '100', B: '100' } },
          { t: 1, text: 'T1 locks A', state: { A: '100', B: '100' }, locks: { A: 'T1' }, st: { 1: 'holds A' } },
          { t: 2, text: 'T2 locks B', state: { A: '100', B: '100' }, locks: { A: 'T1', B: 'T2' }, st: { 1: 'holds A', 2: 'holds B' } },
          { t: 0, text: 'Each `tryLock`s the other for 50 ms… both time out', state: { A: '100', B: '100' }, locks: { A: 'T1', B: 'T2' }, st: { 1: 'timeout', 2: 'timeout' }, tone: 'warn' },
          { t: 0, text: 'Both release what they hold and sleep a random jitter', state: { A: '100', B: '100' }, st: { 1: 'backoff 12ms', 2: 'backoff 31ms' } },
          { t: 1, text: 'T1 wakes first: locks A and B, moves 30', state: { A: '70', B: '130' }, st: { 1: 'done', 2: 'backoff 31ms' } },
          { t: 2, text: 'T2 retries: locks B and A, moves 50', state: { A: '120', B: '80' }, st: { 1: 'done', 2: 'done' }, tone: 'ok' },
        ],
        verdict: { tone: 'warn', text: '**Recovers, at a price.** Timeouts break hold-and-wait, but without jitter both threads retry in lockstep (**livelock**). Use it when a global order is impossible (locks discovered dynamically); prefer ordering when you can.' },
      },
    ],
  },
];

export function RaceLab({ onFixed }: { onFixed?: () => void }) {
  const [si, setSi] = useState(0);
  const [mi, setMi] = useState(0);
  const sc = SCENARIOS[si];
  const mode = sc.modes[mi];
  return <RaceRun key={`${sc.id}-${mode.id}`} sc={sc} mode={mode} si={si} mi={mi} setSi={(i) => { setSi(i); setMi(0); }} setMi={setMi} onFixed={onFixed} />;
}

function RaceRun({ sc, mode, si, mi, setSi, setMi, onFixed }: { sc: Scenario; mode: RMode; si: number; mi: number; setSi: (i: number) => void; setMi: (i: number) => void; onFixed?: () => void }) {
  const st = useStepper(mode.steps.length, { intervalMs: 1500 });
  const cur = mode.steps[st.step];
  const prev = mode.steps[st.step - 1];
  const end = st.step === mode.steps.length - 1;
  if (end && mode.verdict.tone !== 'bad') queueMicrotask(() => onFixed?.());
  const lane = (t: 1 | 2) => (
    <div className={cn('rounded-xl border p-2.5 transition', cur.t === t ? 'border-accent bg-accent/[0.05]' : 'border-line bg-surface')}>
      <div className="flex items-center justify-between font-mono text-[12px] font-semibold">
        <span>Thread T{t}</span>
        {cur.st?.[t] && <span className={cn('rounded px-1.5 text-[10.5px]', /DEAD|BLOCK|overbook/i.test(cur.st[t]!) ? 'bg-bad/15 text-bad' : /wait|timeout|conflict/i.test(cur.st[t]!) ? 'bg-warn/15 text-warn' : 'bg-sunken text-muted')}>{cur.st[t]}</span>}
      </div>
      <ol className="mt-1.5 space-y-1">
        {mode.steps.slice(0, st.step + 1).map((s, k) => (s.t === t ? (
          <li key={k} className={cn('rounded px-1.5 py-0.5 text-[11.5px] leading-snug', k === st.step ? 'bg-accent/10 text-ink' : 'text-muted')}>
            <Rich text={s.text} />
          </li>
        ) : null))}
      </ol>
    </div>
  );
  return (
    <div className="rounded-xl border border-line bg-paper p-3">
      <div className="flex flex-wrap items-center gap-2">
        {SCENARIOS.map((s, i) => (
          <button key={s.id} onClick={() => setSi(i)} className={cn('rounded-md border px-2 py-1 font-mono text-[11.5px]', i === si ? 'border-accent bg-accent/10 text-accent' : 'border-line text-muted hover:text-ink')}>{s.title}</button>
        ))}
      </div>
      <p className="mt-2 text-[12.5px] leading-relaxed text-muted"><Rich text={sc.setup} /></p>
      <div className="mt-2 flex flex-wrap gap-1">
        {sc.modes.map((m, i) => (
          <button key={m.id} onClick={() => setMi(i)} className={cn('rounded-full border px-2.5 py-0.5 text-[11.5px]', i === mi ? (m.verdict.tone === 'bad' ? 'border-bad bg-bad/10 text-bad' : 'border-ok bg-ok/10 text-ok') : 'border-line text-muted hover:text-ink')}>{m.label}</button>
        ))}
      </div>
      <div className="mt-3 grid gap-2 lg:grid-cols-[1fr_230px_1fr]">
        {lane(1)}
        <div className="space-y-2">
          <div className="rounded-xl border border-ink/30 bg-surface p-2.5">
            <div className="eyebrow mb-1">Shared state</div>
            {Object.entries(cur.state).map(([k, v]) => (
              <div key={k} className="flex justify-between font-mono text-[12px]">
                <span className="text-muted">{k}</span>
                <span className={cn('font-semibold transition', prev && prev.state[k] !== v && 'rounded bg-accent/15 px-1 text-accent')}>{v}</span>
              </div>
            ))}
            {cur.locks && Object.keys(cur.locks).length > 0 && (
              <div className="mt-1.5 space-y-0.5 border-t border-line pt-1.5">
                {Object.entries(cur.locks).map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between font-mono text-[11px]"><span className="flex items-center gap-1"><Lock size={11} className="text-warn" /> {k}</span><span>held by {v}</span></div>
                ))}
              </div>
            )}
            {!cur.locks && <div className="mt-1.5 flex items-center gap-1 border-t border-line pt-1.5 font-mono text-[11px] text-faint"><LockOpen size={11} /> no locks held</div>}
          </div>
          <pre tabIndex={0} role="region" aria-label="Code" className="overflow-x-auto rounded-lg bg-sunken p-2 font-mono text-[10.5px] leading-snug text-ink/85">{mode.code}</pre>
        </div>
        {lane(2)}
      </div>
      <div className={cn('mt-2 rounded-lg border px-3 py-1.5 text-[12px]', cur.tone === 'bad' ? 'border-bad/40 bg-bad/[0.06]' : cur.tone === 'ok' ? 'border-ok/40 bg-ok/[0.06]' : cur.tone === 'warn' ? 'border-warn/40 bg-warn/[0.06]' : 'border-line bg-surface')}>
        <span className="font-mono text-faint">{st.step + 1}/{mode.steps.length} · </span><Rich text={cur.text} />
      </div>
      {end && <p className={cn('mt-2 rounded-lg border px-3 py-2 text-[12.5px] leading-relaxed', { ok: 'border-ok/40 bg-ok/[0.06]', bad: 'border-bad/40 bg-bad/[0.06]', warn: 'border-warn/40 bg-warn/[0.06]' }[mode.verdict.tone])}><Rich text={mode.verdict.text} /></p>}
      <div className="mt-2"><StepControls stepper={st} keyboard={false} /></div>
    </div>
  );
}
