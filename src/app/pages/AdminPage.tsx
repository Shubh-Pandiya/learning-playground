import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { LogIn, RefreshCw } from 'lucide-react';
import { countUsers, listUsers, signIn, useCloud, type AdminUserRow } from '@/shared/cloud';
import { Button, Callout, Card } from '@/shared/ui';
import { allModules } from '../modules';
import { timeAgo } from '../CloudMenu';

type Load = {
  state: 'idle' | 'loading' | 'done';
  rows: AdminUserRow[];
  total: number | null;
  /** Cursor for the next page; null when everything is loaded. */
  next: unknown;
  error: string | null;
};
const EMPTY: Load = { state: 'idle', rows: [], total: null, next: null, error: null };

/** Kept for the browser session so revisiting the page costs no reads; Refresh reloads. */
let cache: { uid: string; load: Load } | null = null;

function pct(s?: { completed: number; total: number }) {
  return s && s.total > 0 ? Math.round((s.completed / s.total) * 100) : null;
}

/** Owner-only overview of every signed-in learner. Firestore rules are what actually restrict it. */
export default function AdminPage() {
  const { phase, user, isAdmin } = useCloud();
  const [load, setLoadState] = useState<Load>(() => (cache && cache.uid === user?.uid ? cache.load : EMPTY));
  const setLoad = useCallback(
    (f: (l: Load) => Load) =>
      setLoadState((l) => {
        const n = f(l);
        if (user && n.state === 'done' && !n.error) cache = { uid: user.uid, load: n };
        return n;
      }),
    [user],
  );
  const fail = (e: unknown) => (l: Load): Load => ({ ...l, state: 'done', error: e instanceof Error ? e.message : String(e) });

  // Each learner shown is one Firestore read, so nothing loads until asked.
  const refresh = useCallback(() => {
    setLoad((l) => ({ ...l, state: 'loading', error: null }));
    Promise.all([listUsers(), countUsers()])
      .then(([page, total]) => setLoad(() => ({ state: 'done', rows: page.rows, next: page.next, total, error: null })))
      .catch((e: unknown) => setLoad((l) => fail(e)({ ...l, rows: [], next: null, total: null })));
  }, [setLoad]);

  const more = useCallback(() => {
    const after = load.next;
    if (!after) return;
    setLoad((l) => ({ ...l, state: 'loading', error: null }));
    listUsers(after)
      .then((page) => setLoad((l) => ({ ...l, state: 'done', rows: [...l.rows, ...page.rows], next: page.next })))
      .catch((e: unknown) => setLoad(fail(e)));
  }, [load.next, setLoad]);

  const rows = load.rows;

  let body;
  if (phase === 'off') {
    body = (
      <Callout tone="info" className="mt-6">
        Cloud sync isn’t set up for this site yet, so there’s nothing to show. See “Cloud sync (optional)” in the README.
      </Callout>
    );
  } else if (!user) {
    body = (
      <div className="mt-6">
        <p className="text-sm text-muted">Sign in with the admin Google account to see every learner’s progress.</p>
        <Button className="mt-3" variant="primary" icon={<LogIn size={14} />} disabled={phase === 'loading'} onClick={() => void signIn()}>
          Sign in with Google
        </Button>
      </div>
    );
  } else if (!isAdmin) {
    body = (
      <Callout tone="warn" className="mt-6">
        {user.email} isn’t an admin. This page is only for the site owner.
      </Callout>
    );
  } else {
    body = (
      <>
        <div className="mt-6 flex items-center gap-3">
          <Button
            size="sm"
            variant={load.total === null ? 'primary' : undefined}
            icon={<RefreshCw size={13} className={load.state === 'loading' ? 'animate-spin' : ''} />}
            disabled={load.state === 'loading'}
            onClick={refresh}
          >
            {load.total === null ? 'Load learners' : 'Refresh'}
          </Button>
          <span className="font-mono text-xs text-faint" data-testid="admin-count">
            {load.total !== null &&
              `showing ${rows.length} of ${load.total} learner${load.total === 1 ? '' : 's'}`}
          </span>
        </div>
        {load.error && (
          <Callout tone="bad" className="mt-4">
            Couldn’t load learners: {load.error}. Check that your email is in the admin list in <code>firestore.rules</code> and
            that the rules are published.
          </Callout>
        )}
        <Card className="mt-4 overflow-x-auto !p-0">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-line font-mono text-[11px] uppercase tracking-wide text-faint">
                <th className="px-4 py-2 font-normal">Learner</th>
                <th className="px-3 py-2 font-normal">Last active</th>
                <th className="px-3 py-2 font-normal">Days</th>
                {allModules.map((m) => (
                  <th key={m.id} className="px-3 py-2 font-normal" title={m.title}>
                    {m.short}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.uid}>
                  <td className="px-4 py-2">
                    <div className="font-medium">{r.displayName ?? '—'}</div>
                    <div className="font-mono text-[11px] text-faint">{r.email ?? r.uid}</div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-muted">{timeAgo(r.lastActive)}</td>
                  <td className="px-3 py-2 font-mono text-xs tabular-nums text-muted">{r.activeDays}</td>
                  {allModules.map((m) => {
                    const s = r.summaries[m.id];
                    const p = pct(s);
                    return (
                      <td
                        key={m.id}
                        className="px-3 py-2 font-mono text-xs tabular-nums"
                        title={s ? `${s.completed}/${s.total} ${s.unit ?? ''}${s.dueForReview ? ` · ${s.dueForReview} due` : ''}` : 'not started'}
                      >
                        {p === null ? <span className="text-faint">—</span> : <span>{p}%</span>}
                        {s?.dueForReview ? <span className="ml-1 text-warn">·{s.dueForReview}</span> : null}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {load.state === 'idle' && (
                <tr>
                  <td colSpan={3 + allModules.length} className="px-4 py-6 text-center text-muted">
                    Press “Load learners” to fetch the list (each learner costs one Firestore read).
                  </td>
                </tr>
              )}
              {load.state === 'done' && !load.error && rows.length === 0 && (
                <tr>
                  <td colSpan={3 + allModules.length} className="px-4 py-6 text-center text-muted">
                    No one has signed in yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
        {load.next !== null && (load.total === null || rows.length < load.total) && (
          <Button size="sm" className="mt-3" disabled={load.state === 'loading'} onClick={more}>
            Load more
          </Button>
        )}
        <p className="mt-3 text-xs text-faint">
          % = completed / total as each module reports it; ·n = reviews due. Notes, drafts and code never leave learners’ devices.
        </p>
      </>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-12">
      <p className="eyebrow">Admin</p>
      <h1 className="mt-2 text-2xl font-semibold">All learners</h1>
      {body}
      <Link to="/settings#cloud" className="mt-8 inline-block text-xs text-muted underline hover:text-ink">
        ← Cloud sync settings
      </Link>
    </div>
  );
}
