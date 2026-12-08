import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useDdia } from './store';

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="min-w-0 space-y-3 rounded-xl border border-line bg-surface p-4 sm:p-5"><h2 className="font-mono text-base font-semibold">{title}</h2>{children}</section>;
}
export function Page({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6 sm:px-6">
    <Link to="/ddia" className="text-sm text-accent underline">DDIA roadmap</Link>
    <header className="max-w-3xl"><p className="eyebrow">DDIA / mechanisms before products</p><h1 className="mt-2 font-mono text-2xl font-semibold sm:text-3xl">{title}</h1><p className="mt-3 text-sm leading-relaxed text-muted">{sub}</p></header>
    {children}
  </div>;
}
export const words = (text: string) => text.trim() ? text.trim().split(/\s+/).length : 0;
export function Draft({ id, label, rows = 4 }: { id: string; label: string; rows?: number }) {
  const value = useDdia((s) => s.progress.drafts[id] ?? ''), save = useDdia((s) => s.draft);
  return <label className="block space-y-2 text-sm"><span>{label}</span>
    <textarea rows={rows} value={value} onChange={(e) => save(id, e.target.value)} className="block w-full resize-y rounded-lg border border-line bg-paper p-3 leading-relaxed focus:border-accent" />
    <span className="block text-xs text-faint">Device-only draft · {words(value)} words. Writing length is a practice aid, not a grade.</span>
  </label>;
}
