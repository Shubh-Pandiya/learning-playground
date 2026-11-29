import { CheckCircle2 } from 'lucide-react';
import { Rich } from '../../ui/Rich';
import { REL_KINDS } from '../types';
import { UML, UML_EXERCISE } from '../data/uml';
import { useLld } from '../store';
import { RelGlyph, UmlMarkers } from '../ui/Uml';
import { MiniUml, SortBoard } from '../ui/Mini';
import { LldPage, Section } from '../ui/Page';

export function UmlPage() {
  const mark = useLld((s) => s.mark);
  const done = useLld((s) => !!s.done.uml);
  return (
    <LldPage
      eyebrow="LLD foundations · 1 of 4"
      title="Six arrows, six different promises"
      intro="A class diagram is a list of promises about lifecycle and coupling. Interviewers probe the arrows more than the boxes: “why composition and not aggregation?” is really “who creates and destroys this object?”."
      right={done ? <span className="flex items-center gap-1.5 text-[12.5px] text-ok"><CheckCircle2 size={15} /> completed</span> : undefined}
    >
      <UmlMarkers />
      <Section title="Notation at a glance" sub="Direction convention used everywhere in this track: from = child / whole / holder">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {REL_KINDS.map((k) => (
            <div key={k.k} className="flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5">
              <RelGlyph kind={k.k} w={70} />
              <div>
                <div className="font-mono text-[12.5px] font-semibold">{k.label}</div>
                <div className="text-[11.5px] leading-snug text-muted">{k.hint} · <code className="text-[11px]">{k.java}</code></div>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <div className="mt-8 space-y-6">
        {UML.map((t) => {
          const k = REL_KINDS.find((x) => x.k === t.kind)!;
          return (
            <Section key={t.kind} title={k.label} sub={k.hint}>
              <div className="grid gap-3 lg:grid-cols-[1fr_380px]">
                <div className="space-y-2 text-[13px] leading-relaxed">
                  <p><Rich text={t.meaning} /></p>
                  <p className="text-muted"><b className="text-ink">Lifecycle: </b><Rich text={t.lifecycle} /></p>
                  <p className="text-muted"><b className="text-ink">In Java: </b><Rich text={t.javaShape} /></p>
                  <p className="rounded-lg border border-bad/35 bg-bad/[0.05] px-3 py-2 text-[12.5px]"><b className="text-bad">Common mistake: </b><Rich text={t.mistakes} /></p>
                </div>
                <MiniUml d={t.example} height={210} />
              </div>
            </Section>
          );
        })}
      </div>

      {UML_EXERCISE.items.length > 0 && (
        <Section className="mt-8" title="Drill: classify the relationship" sub="Drag each scenario to its arrow. Wrong placements bounce back; right ones explain themselves.">
          <SortBoard ex={UML_EXERCISE} onDone={() => { mark('uml'); mark(`ex:${UML_EXERCISE.id}`); }} />
        </Section>
      )}
    </LldPage>
  );
}
