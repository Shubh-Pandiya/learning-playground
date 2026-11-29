import type { ReactNode } from 'react';
import { cn } from '@/shared/cn';

/** Scrollable page with the standard eyebrow/title header used across the LLD track. */
export function LldPage({ eyebrow, title, intro, right, children, wide }: { eyebrow: string; title: string; intro?: ReactNode; right?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className="h-full overflow-y-auto">
      <div className={cn('mx-auto px-6 py-7', wide ? 'max-w-7xl' : 'max-w-6xl')}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-3xl">
            <p className="eyebrow">{eyebrow}</p>
            <h1 className="mt-1.5 font-mono text-2xl font-semibold leading-tight">{title}</h1>
            {intro && <div className="mt-1.5 text-[14px] leading-relaxed text-muted">{intro}</div>}
          </div>
          {right}
        </div>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

export function Section({ id, title, sub, children, className }: { id?: string; title: string; sub?: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} className={cn('scroll-mt-4', className)}>
      <div className="mb-2.5 border-b border-line pb-1">
        <h2 className="font-mono text-[14px] font-semibold">{title}</h2>
        {sub && <p className="text-[12px] text-faint">{sub}</p>}
      </div>
      {children}
    </section>
  );
}
