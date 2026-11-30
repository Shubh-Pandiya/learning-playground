import { useEffect, useId, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Button, Callout, Card, CodeBlock, StepControls, Tag, useStepper } from '@/shared/ui';
import type { Topic } from './data';
import { Incident, Prediction, Recall } from './exercises';
import { useJava } from './store';
import { WORKED_EXAMPLES, type CodeStep } from './worked-examples';

function StateDiagram({ step }: { step: CodeStep }) {
  const reduced = useReducedMotion();
  const marker = useId().replace(/:/g, '');
  const centers = [100, 330, 560];
  return <div className="overflow-x-auto rounded-lg border border-line bg-sunken bg-grid">
    <svg viewBox="0 0 660 210" role="img" aria-label={`${step.title}. ${step.nodes.join('. ')}. Relationship: ${step.edge}.`}
      className="min-w-[550px] w-full">
      <defs><marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="rgb(var(--c-accent))" />
      </marker></defs>
      <text x="330" y="34" textAnchor="middle" fill="rgb(var(--c-muted))" fontSize="13">{step.edge}</text>
      {[0, 1].map((i) => <g key={i}>
        <path d={`M ${centers[i] + 90} 102 L ${centers[i + 1] - 90} 102`} stroke="rgb(var(--c-accent))"
          strokeWidth="2" strokeDasharray="5 4" markerEnd={`url(#${marker})`} />
        {!reduced && <motion.circle r="4" cy={102} fill="rgb(var(--c-accent))"
          initial={{ cx: centers[i] + 90 }} animate={{ cx: centers[i + 1] - 94 }}
          transition={{ duration: 1.4, repeat: Infinity, ease: 'linear' }} />}
      </g>)}
      {step.nodes.map((node, i) => {
        const words = node.split(' ');
        const lines: string[] = [];
        for (const word of words) {
          if (!lines.length || lines[lines.length - 1].length + word.length > 23) lines.push(word);
          else lines[lines.length - 1] += ` ${word}`;
        }
        return <g key={i}>
          <rect x={centers[i] - 90} y="58" width="180" height="106" rx="12"
            fill={`rgb(var(--c-${i === step.active ? 'accent' : 'surface'})${i === step.active ? ' / 0.1' : ''})`}
            stroke={`rgb(var(--c-${i === step.active ? 'accent' : 'line'}))`} strokeWidth={i === step.active ? 2 : 1} />
          {lines.map((line, n) => <text key={n} x={centers[i]} y={98 - (lines.length - 1) * 8 + n * 17}
            textAnchor="middle" fill={`rgb(var(--c-${i === step.active ? 'accent' : 'ink'}))`} fontSize="12"
            fontFamily="monospace">{line}</text>)}
          <text x={centers[i]} y="186" textAnchor="middle" fill="rgb(var(--c-muted))" fontSize="11">
            {i === step.active ? 'Current focus' : 'Related state'}
          </text>
        </g>;
      })}
    </svg>
  </div>;
}

export function WorkedLesson({ topic }: { topic: Topic }) {
  const example = WORKED_EXAMPLES[topic.id];
  const state = useJava();
  const [unlocked, setUnlocked] = useState(false);
  const [visited, setVisited] = useState<Set<number>>(() => new Set([0]));
  const stepper = useStepper(example.steps.length, { intervalMs: 3000 });
  const step = example.steps[stepper.step];
  useEffect(() => {
    setVisited((current) => new Set([...current, stepper.step]));
  }, [stepper.step]);
  const learned = visited.size === example.steps.length || !!state.studied[topic.id];
  return <section className="space-y-5" aria-label="Code-linked interview lesson">
    <Callout tone="tip" title="In plain English">
      <p className="text-sm font-semibold">{example.hook}</p>
      <p className="mt-2 text-sm">{example.analogy}</p>
      <p className="mt-2 text-xs text-muted">{example.terms}</p>
    </Callout>
    <p className="text-sm"><strong>How to study this topic:</strong> {example.method} Teach first: read the code, step through every state change, then answer the check. After that, solve the example with one step removed.</p>
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-mono font-semibold">1. Read the code and watch it run</h2>
        <Tag tone="info">Worked example</Tag>
      </div>
      <p className="text-xs leading-relaxed text-muted">{example.assumptions} This is a read-only teaching example, not a browser Java runtime.</p>
      <CodeBlock language="java" code={example.code} highlightLines={[step.line]}
        annotations={{ [step.line]: step.title }} />
      <div className="space-y-4">
        <h3 className="font-mono text-sm">2. Follow the highlighted code line</h3>
        <p className="text-xs text-muted">Arrows connect related state in this explanatory model; they are not CPU timing or a live network. Use Previous/Next to inspect each change.</p>
        <StateDiagram step={step} />
        <div className="flex flex-wrap gap-2" aria-label="Code trace steps">
          {example.steps.map((frame, i) => <Button key={i} size="sm" active={stepper.step === i}
            onClick={() => { stepper.pause(); stepper.goTo(i); }}>L{frame.line}: {frame.title}</Button>)}
        </div>
        <p className="min-h-12 text-sm leading-relaxed" aria-live="polite"><strong>{step.title}.</strong> {step.explain}</p>
        <StepControls stepper={stepper} caption={`Line ${step.line}: ${step.title}`} />
        <Button variant="primary" disabled={visited.size !== example.steps.length}
          onClick={() => state.study(topic.id)}>{state.studied[topic.id] ? 'Code mechanism explored' : 'Finish all steps and schedule review'}</Button>
      </div>
      <div className="space-y-2 border-t border-line pt-4">
        <p className="eyebrow">Check yourself (after the walk-through)</p>
        {!learned ? <p className="text-sm text-muted">Step through every line above first. The check opens when you have seen them all.</p>
          : <Prediction question={example.prediction} onGraded={(grade, confident, correct) => {
            state.grade(`${topic.id}:worked`, grade, confident, correct);
            setUnlocked(true);
          }} />}
      </div>
    </Card>
    {unlocked && <>
      <Card className="space-y-4">
        <h2 className="font-mono font-semibold">3. Complete the missing step</h2>
        <p className="text-sm text-muted">The guidance is smaller now. Choose the missing operation, then explain why the alternatives fail.</p>
        <CodeBlock language="java" code={example.faded.code} />
        <Prediction question={example.faded} onGraded={(grade, confident, correct) => state.grade(`${topic.id}:faded`, grade, confident, correct)} />
      </Card>
      <Card className="space-y-4">
        <h2 className="font-mono font-semibold">4. Spot the interview bug</h2>
        <Incident topic={topic} onGraded={(grade, confident, correct) => {
          state.grade(`${topic.id}:drill`, grade, confident, correct);
          if (correct) state.solve(topic.id);
        }} />
      </Card>
      <Card className="space-y-4">
        <h2 className="font-mono font-semibold">5. Answer the follow-up without the diagram</h2>
        <Recall topic={{ ...topic, recall: example.followup }} onGraded={(grade, confident, correct) =>
          state.grade(`${topic.id}:followup`, grade, confident, correct)} />
      </Card>
    </>}
  </section>;
}
