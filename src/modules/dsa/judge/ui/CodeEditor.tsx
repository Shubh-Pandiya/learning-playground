import { useRef } from 'react';
import { Highlight, type PrismTheme } from 'prism-react-renderer';
import { cn } from '@/shared/cn';
import { autoPair, deletePair, type Edit } from './autopair';

// Lightweight code editor: a transparent textarea over a Prism-highlighted <pre> (same grid cell, so they
// always line up). No dependency beyond prism-react-renderer, which the app already ships.

const theme: PrismTheme = {
  plain: { color: 'rgb(var(--c-ink))', backgroundColor: 'transparent' },
  styles: [
    { types: ['comment', 'prolog', 'doctype', 'cdata'], style: { color: 'rgb(var(--c-faint))', fontStyle: 'italic' } },
    { types: ['keyword', 'operator', 'important'], style: { color: 'rgb(var(--c-accent))' } },
    { types: ['string', 'char', 'attr-value', 'regex'], style: { color: 'rgb(var(--c-ok))' } },
    { types: ['number', 'boolean', 'constant'], style: { color: 'rgb(var(--c-violet))' } },
    { types: ['function', 'class-name', 'builtin'], style: { color: 'rgb(var(--c-info))' } },
    { types: ['punctuation'], style: { color: 'rgb(var(--c-muted))' } },
  ],
};

const INDENT = '    ';

/** Replace the selection with `text`, keeping the browser's undo stack when possible, then select `sel`. */
function insert(ta: HTMLTextAreaElement, text: string, onChange: (v: string) => void, sel?: [number, number]) {
  ta.focus();
  const { selectionStart: s, selectionEnd: e, value } = ta;
  const [a, b] = sel ?? [s + text.length, s + text.length];
  // insertText with '' is not reliably a delete; use the delete command for that.
  const ok = text ? document.execCommand?.('insertText', false, text) : s === e || document.execCommand?.('delete', false);
  if (ok) {
    ta.setSelectionRange(a, b);
    return;
  }
  onChange(value.slice(0, s) + text + value.slice(e));
  requestAnimationFrame(() => ta.setSelectionRange(a, b));
}

function apply(ta: HTMLTextAreaElement, edit: Edit, onChange: (v: string) => void) {
  if (edit.text === null) {
    ta.setSelectionRange(...edit.sel);
    return;
  }
  ta.setSelectionRange(edit.from, edit.to);
  insert(ta, edit.text, onChange, edit.sel);
}

export interface CodeEditorProps {
  value: string;
  onChange: (v: string) => void;
  language: string;
  onRun?: () => void;
  readOnly?: boolean;
  className?: string;
  /** 1-based lines to mark (e.g. a compile error). */
  markLines?: number[];
}

export function CodeEditor({ value, onChange, language, onRun, readOnly, className, markLines = [] }: CodeEditorProps) {
  const ta = useRef<HTMLTextAreaElement>(null);
  const lines = value.split('\n').length;

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      onRun?.();
      return;
    }
    if (e.key === 'Escape') {
      el.blur(); // keyboard users can leave the editor (Tab is captured for indentation)
      return;
    }
    if (readOnly || e.nativeEvent.isComposing || e.key === 'Process') return;
    const { selectionStart: s, selectionEnd: end, value: v } = el;
    const lineStart = v.lastIndexOf('\n', s - 1) + 1;
    if (e.key === 'Tab') {
      e.preventDefault();
      if (s === end && !e.shiftKey) return insert(el, INDENT, onChange);
      // (De)indent every selected line.
      const blockEnd = v.indexOf('\n', end - (end > s && v[end - 1] === '\n' ? 1 : 0));
      const stop = blockEnd === -1 ? v.length : blockEnd;
      const block = v.slice(lineStart, stop);
      const next = block
        .split('\n')
        .map((l) => (e.shiftKey ? l.replace(/^( {1,4}|\t)/, '') : INDENT + l))
        .join('\n');
      el.setSelectionRange(lineStart, stop);
      insert(el, next, onChange, [lineStart, lineStart + next.length]);
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      const line = v.slice(lineStart, s);
      let indent = /^\s*/.exec(line)![0];
      const trimmed = line.trimEnd();
      if (/[:{([]$/.test(trimmed)) indent += INDENT;
      const after = v.slice(end).match(/^[ \t]*([}\])])/);
      if (after && /[{([]$/.test(trimmed)) {
        // `{|}` → put the closer on its own line
        const base = /^\s*/.exec(line)![0];
        const pos = s + 1 + indent.length;
        insert(el, `\n${indent}\n${base}`, onChange, [pos, pos]);
        return;
      }
      insert(el, '\n' + indent, onChange);
      return;
    }
    if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const edit = autoPair(v, s, end, e.key, language);
      if (edit) {
        e.preventDefault();
        apply(el, edit, onChange);
      }
      return;
    }
    if (e.key === 'Backspace' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const edit = deletePair(v, s, end, language);
      if (edit) {
        e.preventDefault();
        apply(el, edit, onChange);
        return;
      }
    }
    if (e.key === 'Backspace' && s === end && s > lineStart) {
      const before = v.slice(lineStart, s);
      if (/^ +$/.test(before) && before.length % 4 === 0) {
        e.preventDefault();
        el.setSelectionRange(s - 4, s);
        insert(el, '', onChange);
      }
    }
  };

  const mark = new Set(markLines);
  return (
    <div className={cn('relative flex overflow-auto rounded-lg border border-line bg-sunken font-mono text-[13px] leading-5', className)}>
      <div aria-hidden className="sticky left-0 z-10 select-none border-r border-line bg-sunken px-2 py-3 text-right text-faint">
        {Array.from({ length: lines }, (_, i) => (
          <div key={i} className={cn('min-w-[2ch]', mark.has(i + 1) && 'font-semibold text-bad')}>
            {i + 1}
          </div>
        ))}
      </div>
      <div className="relative grid min-w-0 flex-1">
        <Highlight code={value} language={language} theme={theme}>
          {({ tokens, getLineProps, getTokenProps }) => (
            <pre aria-hidden className="pointer-events-none m-0 whitespace-pre px-3 py-3 [grid-area:1/1]" style={{ background: 'transparent', tabSize: 4 }}>
              {tokens.map((line, i) => (
                <div key={i} {...getLineProps({ line })} className={cn(mark.has(i + 1) && 'bg-bad/10')}>
                  {line.map((token, k) => (
                    <span key={k} {...getTokenProps({ token })} />
                  ))}
                  {line.length === 1 && line[0].empty ? '\u200b' : null}
                </div>
              ))}
              {'\n'}
            </pre>
          )}
        </Highlight>
        <textarea
          ref={ta}
          value={value}
          readOnly={readOnly}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          aria-label="Solution code"
          data-testid="code-editor"
          className="m-0 resize-none overflow-hidden whitespace-pre bg-transparent px-3 py-3 text-transparent caret-[rgb(var(--c-ink))] outline-none [grid-area:1/1] selection:bg-accent/25"
          style={{ font: 'inherit', lineHeight: 'inherit', tabSize: 4 }}
        />
      </div>
    </div>
  );
}
