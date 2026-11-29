import { useCallback, useMemo, useRef, useState } from 'react';
import { MousePointerClick } from 'lucide-react';
import { CodeBlock } from '@/shared/ui';
import { useExtra } from '../data/code';
import { useLld } from '../store';
import type { LldProblem } from '../types';
import { CodeQuiz, NoteList, useScrollToActive } from '../ui/Code';
import { SeqView } from '../ui/Seq';
import { UmlCanvas } from '../ui/Uml';
import { Section } from '../ui/Page';
import '../ui/prism-java';

/** Java beside the UML: click a class to read its code; watch calls run through the code; review buggy snippets. */
export function LldCode({ p }: { p: LldProblem }) {
  const x = useExtra(p.id);
  const mark = useLld((s) => s.mark);
  const grade = useLld((s) => s.grade);
  const [sel, setSel] = useState<string | null>(null);
  const [focus, setFocus] = useState<number | null>(null);
  const withCode = useMemo(() => new Set(x?.code.map((c) => c.classId) ?? []), [x]);
  const badges = useMemo(() => Object.fromEntries([...withCode].map((id) => [id, '</>'])), [withCode]);
  const ghost = useMemo(() => new Set(p.classes.filter((c) => !withCode.has(c.id)).map((c) => c.id)), [p, withCode]);
  const links = useMemo(() => p.rels.map((r) => ({ from: r.from, to: r.to, kind: r.kind, label: r.label })), [p]);
  const codeMap = useMemo(() => Object.fromEntries(x?.code.map((c) => [c.classId, c.code]) ?? []), [x]);
  const nameOf = useCallback((id: string) => p.classes.find((c) => c.id === id)?.name ?? id, [p]);
  const onDone = useCallback(() => mark(`code:${p.id}`), [mark, p.id]);
  const codeRef = useRef<HTMLDivElement>(null);
  useScrollToActive(codeRef, `${sel}-${focus}`);
  if (x === undefined) return <div className="p-6 font-mono text-[12px] text-faint">loading…</div>;
  if (x === null) return <div className="p-6 text-[13px] text-muted">Code for this problem is coming soon.</div>;
  const cur = x.code.find((c) => c.classId === sel) ?? x.code[0];

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-7xl space-y-6 px-6 py-5">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col overflow-hidden rounded-xl border border-line">
            <div className="flex items-center gap-1.5 border-b border-line bg-surface px-3 py-1.5 font-mono text-[11.5px] text-muted">
              <MousePointerClick size={12} /> Click a class marked &lt;/&gt; to read its Java
            </div>
            <div className="h-[520px]">
              <UmlCanvas boxes={p.classes} links={links} badges={badges} ghost={ghost} nodeTone={{ [cur.classId]: 'accent' }} selected={cur.classId} onSelect={(id) => id && withCode.has(id) && (setSel(id), setFocus(null))} interactive fitKey={`code-${p.id}`} />
            </div>
          </div>
          <div className="min-w-0">
            <div className="mb-1.5 flex flex-wrap gap-1">
              {x.code.map((c) => (
                <button key={c.classId} onClick={() => (setSel(c.classId), setFocus(null))} className={`rounded-md border px-2 py-0.5 font-mono text-[11px] ${c.classId === cur.classId ? 'border-accent bg-accent/10 text-accent' : 'border-line text-muted hover:text-ink'}`}>
                  {nameOf(c.classId)}
                </button>
              ))}
            </div>
            <div ref={codeRef}>
              <CodeBlock code={cur.code} language="java" highlightLines={focus ? [focus] : cur.notes.map((n) => n.line)} className="max-h-[440px] text-[11.5px]" />
            </div>
            <NoteList notes={cur.notes} tone="ok" focus={focus} onFocus={setFocus} />
          </div>
        </div>

        <Section title="Watch it run" sub="Each arrow is a method call; the code pane shows the class and the line executing">
          <div className="space-y-4">
            {x.seq.map((d) => (
              <SeqView key={d.title} d={d} code={codeMap} codeName={nameOf} onDone={onDone} />
            ))}
          </div>
        </Section>

        <Section title="Code review: what is wrong here?" sub="Bugs interviewers love: races, leaked state, wrong data structures">
          <div className="grid gap-3 lg:grid-cols-2">
            {x.codeReview.map((q) => (
              <CodeQuiz key={q.id} item={q} onGraded={(g) => (grade(q.id, g), onDone())} />
            ))}
          </div>
        </Section>
      </div>
    </div>
  );
}
