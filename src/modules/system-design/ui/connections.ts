import type { GEdge, GNode } from '../types';

/** Keyboard alternative to dragging between handles: who a node can connect to and what it is already wired to. */

export interface ConnectTarget {
  id: string;
  name: string;
}

export interface NodeConnection {
  edgeId: string;
  dir: 'out' | 'in';
  otherId: string;
  name: string;
}

interface GraphLike {
  nodes: GNode[];
  edges: GEdge[];
}

/** Visible names, with " (2)", " (3)"… appended when several nodes share one so options stay distinguishable. */
export function displayNames(nodes: GNode[], nameOf: (n: GNode) => string): Map<string, string> {
  const total = new Map<string, number>();
  for (const n of nodes) total.set(nameOf(n), (total.get(nameOf(n)) ?? 0) + 1);
  const seen = new Map<string, number>();
  const out = new Map<string, string>();
  for (const n of nodes) {
    const base = nameOf(n);
    const i = (seen.get(base) ?? 0) + 1;
    seen.set(base, i);
    out.set(n.id, (total.get(base) ?? 0) > 1 ? `${base} (${i})` : base);
  }
  return out;
}

/** Other nodes `id` has no outgoing edge to yet, in canvas order. */
export function connectTargets(g: GraphLike, id: string, nameOf: (n: GNode) => string): ConnectTarget[] {
  const names = displayNames(g.nodes, nameOf);
  const linked = new Set(g.edges.filter((e) => e.from === id).map((e) => e.to));
  return g.nodes.filter((n) => n.id !== id && !linked.has(n.id)).map((n) => ({ id: n.id, name: names.get(n.id) ?? n.id }));
}

/** Outgoing edges first, then incoming. */
export function connectionsOf(g: GraphLike, id: string, nameOf: (n: GNode) => string): NodeConnection[] {
  const names = displayNames(g.nodes, nameOf);
  const out: NodeConnection[] = [];
  for (const e of g.edges) if (e.from === id) out.push({ edgeId: e.id, dir: 'out', otherId: e.to, name: names.get(e.to) ?? e.to });
  for (const e of g.edges) if (e.to === id) out.push({ edgeId: e.id, dir: 'in', otherId: e.from, name: names.get(e.from) ?? e.from });
  return out;
}

export const connectionCount = (g: { edges: GEdge[] }, id: string) => g.edges.filter((e) => e.from === id || e.to === id).length;

/** "<label>, <kind>, <n> connections"; the kind is dropped when it would just repeat the label. */
export function nodeAriaLabel(label: string, kind: string, connections: number): string {
  const parts = [label];
  if (kind && kind.toLowerCase() !== label.toLowerCase()) parts.push(kind);
  parts.push(`${connections} connection${connections === 1 ? '' : 's'}`);
  return parts.join(', ');
}
