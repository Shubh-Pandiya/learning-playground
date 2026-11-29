import { memo, useCallback, useEffect, useMemo, useState, type DragEvent } from 'react';
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  ConnectionMode,
  Controls,
  EdgeLabelRenderer,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  getSmoothStepPath,
  useNodesInitialized,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeProps,
  type EdgeTypes,
  type Node,
  type NodeChangeset,
  type NodeProps,
  type NodeTypes,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { cn } from '@/shared/cn';
import { useTheme } from '@/shared/theme/theme';
import type { RelKind, Stereo } from '../types';

export const LLD_MIME = 'application/x-lld-class';

export type UmlTone = 'ok' | 'bad' | 'warn' | 'accent' | 'info';
export interface UmlBox {
  id: string;
  name: string;
  stereo: Stereo;
  fields?: string[];
  methods?: string[];
  x: number;
  y: number;
}
export interface UmlLink {
  from: string;
  to: string;
  kind: RelKind | 'call';
  label?: string;
}

interface UmlNodeData extends Record<string, unknown> {
  box: UmlBox;
  tone?: UmlTone;
  ghost?: boolean;
  fresh?: boolean;
  active?: boolean;
  compact?: boolean;
  badge?: string;
  editable?: boolean;
}
type UmlFlowNode = Node<UmlNodeData, 'uml'>;

interface UmlEdgeData extends Record<string, unknown> {
  kind: RelKind | 'call';
  tone?: UmlTone;
  label?: string;
  ghost?: boolean;
}
type UmlFlowEdge = Edge<UmlEdgeData, 'uml'>;

const TONE_VAR: Record<UmlTone | 'ink', string> = { ink: 'var(--c-ink)', ok: 'var(--c-ok)', bad: 'var(--c-bad)', warn: 'var(--c-warn)', accent: 'var(--c-accent)', info: 'var(--c-info)' };
const toneColor = (t?: UmlTone) => `rgb(${TONE_VAR[t ?? 'ink']})`;

const RING: Record<UmlTone, string> = {
  ok: 'border-ok/70 shadow-[0_0_0_3px_rgb(var(--c-ok)/0.14)]',
  bad: 'border-bad shadow-[0_0_0_4px_rgb(var(--c-bad)/0.18)]',
  warn: 'border-warn/80 shadow-[0_0_0_3px_rgb(var(--c-warn)/0.16)]',
  accent: 'border-accent shadow-[0_0_0_3px_rgb(var(--c-accent)/0.16)]',
  info: 'border-info/70',
};
const STEREO_TAG: Partial<Record<Stereo, string>> = { interface: '«interface»', abstract: '«abstract»', enum: '«enumeration»' };
const handle = '!h-2 !w-2 !min-h-0 !min-w-0 !rounded-full !border !border-surface !bg-faint/70';

/** Estimated rendered size, used to pick which sides an edge leaves from. */
const sizeOf = (b: UmlBox, compact?: boolean) => ({
  w: compact ? 170 : 200,
  h: (compact ? 34 : 40) + ((b.fields?.length ?? 0) + (b.methods?.length ?? 0)) * (compact ? 14 : 15) + (b.fields?.length && b.methods?.length ? 8 : 0),
});

function UmlNodeView({ data, selected }: NodeProps<UmlFlowNode>) {
  const b = data.box;
  const iface = b.stereo === 'interface';
  return (
    <div className="group relative">
      {(['Top', 'Bottom', 'Left', 'Right'] as const).map((p) => (
        <Handle key={p} id={p[0].toLowerCase()} type="source" position={Position[p]} className={cn(handle, data.editable && '!h-3 !w-3 group-hover:!bg-accent')} />
      ))}
    <div
      className={cn(
        'relative overflow-hidden rounded-md border bg-surface font-mono transition-all duration-300',
        data.compact ? 'w-[170px] text-[10px]' : 'w-[200px] text-[10.5px]',
        data.tone ? RING[data.tone] : 'border-ink/40',
        iface && !data.tone && 'border-dashed',
        selected && 'outline outline-2 outline-offset-2 outline-accent/60',
        data.ghost && 'opacity-25 grayscale',
        data.fresh && 'animate-[pulse_1.2s_ease-in-out_2]',
        data.active && 'scale-[1.04] border-accent shadow-[0_0_0_5px_rgb(var(--c-accent)/0.22)]',
      )}
    >
      <div className={cn('border-b px-2 py-1 text-center', data.tone === 'bad' ? 'border-bad/40 bg-bad/10' : iface ? 'border-line bg-info/[0.08]' : b.stereo === 'enum' ? 'border-line bg-violet/[0.08]' : b.stereo === 'abstract' ? 'border-line bg-warn/[0.07]' : 'border-line bg-sunken/70')}>
        {STEREO_TAG[b.stereo] && <div className="text-[9px] leading-tight text-faint">{STEREO_TAG[b.stereo]}</div>}
        <div className={cn('font-semibold leading-tight text-ink', b.stereo === 'abstract' && 'italic')}>{b.name}</div>
      </div>
      {!!b.fields?.length && (
        <div className="space-y-px border-b border-line/70 px-2 py-1 text-ink/80">
          {b.fields.map((f, i) => (
            <div key={i} className="truncate leading-snug" title={f}>
              {f}
            </div>
          ))}
        </div>
      )}
      {!!b.methods?.length && (
        <div className="space-y-px px-2 py-1 text-ink/80">
          {b.methods.map((m, i) => (
            <div key={i} className="truncate leading-snug" title={m}>
              {m}
            </div>
          ))}
        </div>
      )}
      {data.badge && <div className={cn('absolute right-1 top-1 rounded px-1 text-[8.5px] font-semibold uppercase', data.tone === 'bad' ? 'bg-bad text-paper' : data.tone === 'ok' ? 'bg-ok text-paper' : 'bg-warn text-paper')}>{data.badge}</div>}
    </div>
    </div>
  );
}
const UmlNode = memo(UmlNodeView);

const MARK: Record<RelKind | 'call', { start?: 'dfill' | 'dhollow'; end?: 'tri' | 'arrow'; dash?: string }> = {
  inheritance: { end: 'tri' },
  realization: { end: 'tri', dash: '6 4' },
  composition: { start: 'dfill' },
  aggregation: { start: 'dhollow' },
  association: { end: 'arrow' },
  dependency: { end: 'arrow', dash: '5 4' },
  call: { end: 'arrow', dash: '4 4' },
};
const MARK_TONES = ['ink', 'ok', 'bad', 'warn', 'accent', 'info'] as const;

/** UML arrowheads (hollow triangle, diamonds, open arrow) in every tone; render once per canvas. */
export function UmlMarkers() {
  return (
    <svg style={{ position: 'absolute', width: 0, height: 0 }} aria-hidden>
      <defs>
        {MARK_TONES.map((t) => {
          const c = `rgb(${TONE_VAR[t]})`;
          return [
            <marker key={`tri-${t}`} id={`lld-tri-${t}`} viewBox="0 0 14 14" refX="13" refY="7" markerWidth="14" markerHeight="14" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
              <path d="M1 1 L13 7 L1 13 z" style={{ fill: 'rgb(var(--c-surface))', stroke: c, strokeWidth: 1.4 }} />
            </marker>,
            <marker key={`arrow-${t}`} id={`lld-arrow-${t}`} viewBox="0 0 12 12" refX="11" refY="6" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
              <path d="M1 1 L11 6 L1 11" style={{ fill: 'none', stroke: c, strokeWidth: 1.5 }} />
            </marker>,
            <marker key={`dfill-${t}`} id={`lld-dfill-${t}`} viewBox="0 0 18 12" refX="17" refY="6" markerWidth="18" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
              <path d="M1 6 L9 1 L17 6 L9 11 z" style={{ fill: c, stroke: c, strokeWidth: 1.2 }} />
            </marker>,
            <marker key={`dhollow-${t}`} id={`lld-dhollow-${t}`} viewBox="0 0 18 12" refX="17" refY="6" markerWidth="18" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
              <path d="M1 6 L9 1 L17 6 L9 11 z" style={{ fill: 'rgb(var(--c-surface))', stroke: c, strokeWidth: 1.3 }} />
            </marker>,
          ];
        })}
      </defs>
    </svg>
  );
}

function UmlEdgeView({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected }: EdgeProps<UmlFlowEdge>) {
  const d = data!;
  const m = MARK[d.kind];
  const [path, lx, ly] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 10, offset: 18 });
  const t = d.tone ?? (d.kind === 'call' ? 'accent' : 'ink');
  const tt = t === 'ink' ? 'ink' : t;
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        style={{ stroke: toneColor(t === 'ink' ? undefined : t), strokeWidth: selected ? 2.4 : d.kind === 'call' ? 2 : 1.4, strokeOpacity: d.ghost ? 0.2 : t === 'ink' ? 0.75 : 0.95, strokeDasharray: m.dash, animation: d.kind === 'call' ? 'lld-dash 0.6s linear infinite' : undefined }}
        markerStart={m.start ? `url(#lld-${m.start}-${tt})` : undefined}
        markerEnd={m.end ? `url(#lld-${m.end}-${tt})` : undefined}
        interactionWidth={14}
      />
      {d.label && !d.ghost && (
        <EdgeLabelRenderer>
          <div
            className={cn('pointer-events-none absolute rounded border bg-surface px-1 font-mono text-[9.5px] leading-tight', d.kind === 'call' ? 'border-accent/60 font-semibold text-accent' : 'border-line text-muted')}
            style={{ transform: `translate(-50%,-50%) translate(${lx}px,${ly}px)` }}
          >
            {d.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
const UmlEdge = memo(UmlEdgeView);

const nodeTypes: NodeTypes = { uml: UmlNode };
const edgeTypes: EdgeTypes = { uml: UmlEdge };

function sides(a: UmlBox, b: UmlBox, compact?: boolean) {
  const sa = sizeOf(a, compact);
  const sb = sizeOf(b, compact);
  const dx = b.x + sb.w / 2 - (a.x + sa.w / 2);
  const dy = b.y + sb.h / 2 - (a.y + sa.h / 2);
  if (Math.abs(dx) > Math.abs(dy) * 1.1) return dx > 0 ? { sourceHandle: 'r', targetHandle: 'l' } : { sourceHandle: 'l', targetHandle: 'r' };
  return dy > 0 ? { sourceHandle: 'b', targetHandle: 't' } : { sourceHandle: 't', targetHandle: 'b' };
}

export const relKey = (from: string, to: string) => `${from}>${to}`;

export interface UmlCanvasProps {
  boxes: UmlBox[];
  links: (UmlLink & { tone?: UmlTone; ghost?: boolean })[];
  nodeTone?: Record<string, UmlTone | undefined>;
  ghost?: Set<string>;
  fresh?: Set<string>;
  active?: Set<string>;
  badges?: Record<string, string>;
  compact?: boolean;
  /** Pan/zoom/drag enabled (problem canvases). Mini diagrams are static. */
  interactive?: boolean;
  editable?: boolean;
  selected?: string | null;
  onSelect?: (id: string | null) => void;
  onEdgeClick?: (key: string) => void;
  onMove?: (id: string, x: number, y: number) => void;
  onConnect?: (from: string, to: string) => void;
  onDropClass?: (id: string, x: number, y: number) => void;
  onDeleteNodes?: (ids: string[]) => void;
  onDeleteEdges?: (keys: string[]) => void;
  fitKey?: string;
}

function Inner(p: UmlCanvasProps) {
  const rf = useReactFlow();
  const theme = useTheme((s) => s.theme);
  const byId = useMemo(() => new Map(p.boxes.map((b) => [b.id, b])), [p.boxes]);
  const built = useMemo<UmlFlowNode[]>(
    () =>
      p.boxes.map((b) => ({
        id: b.id,
        type: 'uml',
        position: { x: b.x, y: b.y },
        selected: p.selected === b.id,
        deletable: !!p.editable,
        draggable: !!p.interactive,
        data: { box: b, tone: p.nodeTone?.[b.id], ghost: p.ghost?.has(b.id), fresh: p.fresh?.has(b.id), active: p.active?.has(b.id), compact: p.compact, badge: p.badges?.[b.id], editable: p.editable },
      })),
    [p.boxes, p.selected, p.editable, p.interactive, p.nodeTone, p.ghost, p.fresh, p.active, p.compact, p.badges],
  );
  const [nodes, setNodes] = useState<UmlFlowNode[]>(built);
  useEffect(() => {
    setNodes((prev) => {
      const old = new Map(prev.map((n) => [n.id, n]));
      return built.map((n) => {
        const o = old.get(n.id);
        return o ? { ...o, ...n, measured: o.measured } : n;
      });
    });
  }, [built]);
  const edges = useMemo<UmlFlowEdge[]>(
    () =>
      p.links.flatMap((l, i) => {
        const a = byId.get(l.from);
        const b = byId.get(l.to);
        if (!a || !b) return [];
        return [{ id: l.kind === 'call' ? `call-${i}` : relKey(l.from, l.to), source: l.from, target: l.to, type: 'uml' as const, deletable: !!p.editable && l.kind !== 'call', ...sides(a, b, p.compact), data: { kind: l.kind, tone: l.tone, label: l.label, ghost: l.ghost } }];
      }),
    [p.links, byId, p.editable, p.compact],
  );
  const onNodesChange = useCallback((c: NodeChangeset<UmlFlowNode>) => setNodes((ns) => c.applyTo(ns)), []);
  const inited = useNodesInitialized();
  useEffect(() => {
    if (!inited) return;
    const t = setTimeout(() => rf.fitView({ padding: p.compact ? 0.12 : 0.14, duration: p.compact ? 0 : 300, maxZoom: p.compact ? 1 : 1.05 }), 40);
    return () => clearTimeout(t);
  }, [p.fitKey, inited, rf, p.compact]);

  const { onDropClass } = p;
  const onDrop = useCallback(
    (e: DragEvent) => {
      const id = e.dataTransfer.getData(LLD_MIME);
      if (!id || !onDropClass) return;
      e.preventDefault();
      const pos = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      onDropClass(id, Math.round(pos.x - 100), Math.round(pos.y - 30));
    },
    [rf, onDropClass],
  );

  return (
    <div
      className={cn('relative h-full w-full', p.interactive ? 'bg-sunken/60' : 'bg-sunken/40')}
      onDragOver={(e) => {
        if (p.editable && e.dataTransfer.types.includes(LLD_MIME)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={onDrop}
    >
      <style>{'@keyframes lld-dash { to { stroke-dashoffset: -16; } }'}</style>
      <UmlMarkers />
      <ReactFlow<UmlFlowNode, UmlFlowEdge>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        className={theme === 'dark' ? 'dark' : undefined}
        connectionMode={ConnectionMode.Loose}
        onNodesChange={onNodesChange}
        onNodeDragStop={(_, n) => p.onMove?.(n.id, Math.round(n.position.x), Math.round(n.position.y))}
        onNodeClick={(_, n) => p.onSelect?.(n.id)}
        onPaneClick={() => p.onSelect?.(null)}
        onEdgeClick={(_, e) => p.onEdgeClick?.(e.id)}
        onConnect={(c: Connection) => {
          if (c.source && c.target && c.source !== c.target) p.onConnect?.(c.source, c.target);
        }}
        onNodesDelete={(ns) => p.onDeleteNodes?.(ns.map((n) => n.id))}
        onEdgesDelete={(es) => p.onDeleteEdges?.(es.map((e) => e.id))}
        nodesConnectable={!!p.editable}
        connectionRadius={28}
        nodesDraggable={!!p.interactive}
        elementsSelectable={!!p.interactive}
        panOnDrag={!!p.interactive}
        zoomOnScroll={!!p.interactive}
        zoomOnPinch={!!p.interactive}
        zoomOnDoubleClick={false}
        preventScrolling={!!p.interactive}
        deleteKeyCode={p.editable ? ['Backspace', 'Delete'] : null}
        minZoom={0.25}
        maxZoom={1.8}
        fitView
        fitViewOptions={{ padding: 0.14, maxZoom: p.compact ? 1 : 1.05 }}
        proOptions={{ hideAttribution: true }}
        style={{ background: 'transparent' }}
      >
        {p.interactive && <Background bgColor="transparent" variant={BackgroundVariant.Dots} gap={22} size={1.3} color="rgb(var(--c-faint) / 0.4)" />}
        {p.interactive && <Controls showInteractive={false} position="bottom-right" />}
      </ReactFlow>
    </div>
  );
}

export function UmlCanvas(props: UmlCanvasProps) {
  return (
    <ReactFlowProvider>
      <Inner {...props} />
    </ReactFlowProvider>
  );
}

/** Tiny inline notation sample for a relationship kind (legend, popover, UML page). */
export function RelGlyph({ kind, tone, w = 64 }: { kind: RelKind; tone?: UmlTone; w?: number }) {
  const m = MARK[kind];
  const t = tone ?? 'ink';
  return (
    <svg width={w} height={14} className="shrink-0 overflow-visible">
      <line x1={m.start ? 2 : 2} y1={7} x2={w - 2} y2={7} markerStart={m.start ? `url(#lld-${m.start}-${t})` : undefined} markerEnd={m.end ? `url(#lld-${m.end}-${t})` : undefined} style={{ stroke: toneColor(tone), strokeWidth: 1.4, strokeDasharray: m.dash }} />
    </svg>
  );
}
