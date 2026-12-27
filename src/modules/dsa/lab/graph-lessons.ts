import type { GraphViz, Tone, TreeNodeViz, TreeViz } from '../engine/types';
import type { LabLesson, LabStep } from './model';
import { array, integers, LabInputError, mapping, partsAt, queue, step } from './model.ts';

type BstNode = { key: number; left: BstNode | null; right: BstNode | null };

function bstLesson(input: string, operation: string): LabStep[] {
  const [seed, target] = partsAt(input);
  const keys = seed === 'none' ? [] : integers(seed);
  const [key] = integers(target, 1, 1);
  let root: BstNode | null = null;
  const frames: LabStep[] = [];
  function record(note: string, current?: BstNode, tone: Tone = 'active') {
    const nodes: TreeNodeViz[] = [];
    function walk(node: BstNode | null) {
      if (!node) return;
      nodes.push({
        id: String(node.key), label: String(node.key),
        children: [node.left ? String(node.left.key) : null, node.right ? String(node.right.key) : null],
      });
      walk(node.left);
      walk(node.right);
    }
    walk(root);
    const id = current ? String(current.key) : null;
    const tree: TreeViz = {
      kind: 'tree', name: 'Binary search tree', root: root ? String(root.key) : null, nodes,
      binary: true, pointers: { current: id }, tones: id === null ? {} : { [id]: tone }, badges: {},
    };
    frames.push(step(note, tree));
  }
  function locate(value: number, trace = false) {
    let node = root;
    let parent: BstNode | null = null;
    let side: 'left' | 'right' = 'left';
    while (node && node.key !== value) {
      parent = node;
      side = value < node.key ? 'left' : 'right';
      if (trace) record(`${value} is ${side === 'left' ? 'smaller' : 'larger'} than ${node.key}; follow the ${side} child.`, node);
      node = node[side];
    }
    return { node, parent, side };
  }
  for (const value of keys) {
    const { node, parent, side } = locate(value);
    if (node) continue;
    const leaf: BstNode = { key: value, left: null, right: null };
    if (parent) parent[side] = leaf;
    else root = leaf;
  }
  record(`Start with the tree built in input order. Target: ${key}.`);
  const { node, parent, side } = locate(key, true);
  const replace = (child: BstNode | null) => {
    if (parent) parent[side] = child;
    else root = child;
  };
  if (operation === 'Insert') {
    if (node) record(`${key} is already present; this BST stores each key once.`, node, 'warn');
    else {
      const leaf = { key, left: null, right: null };
      replace(leaf);
      record(parent ? `Insert ${key} at the empty ${side} child of ${parent.key}.` : `Insert ${key} as the root.`, leaf, 'good');
    }
  } else if (operation === 'Search') {
    if (node) record(`Found ${key}: the key matches.`, node, 'good');
    else record(`${key} is absent: the next child is empty.`, parent ?? undefined, 'warn');
  } else if (operation === 'Delete') {
    if (!node) record(`${key} is absent; nothing to delete.`, parent ?? undefined, 'warn');
    else {
      record(`Found ${key}; inspect its children before unlinking it.`, node);
      if (!node.left || !node.right) {
        const child = node.left ?? node.right;
        replace(child);
        record(child ? `Delete ${key} and promote its only child, ${child.key}.` : `Delete the leaf ${key}.`, child ?? undefined, 'good');
      } else {
        let successor = node.right;
        let successorParent = node;
        while (successor.left) {
          record(`Look left from ${successor.key} for the smallest key in the right subtree.`, successor);
          successorParent = successor;
          successor = successor.left;
        }
        record(`${successor.key} is the in-order successor; it has no left child.`, successor);
        if (successorParent !== node) {
          successorParent.left = successor.right;
          successor.right = node.right;
        }
        successor.left = node.left;
        replace(successor);
        record(`Move ${successor.key} into ${key}’s old position, preserving both ordered subtrees.`, successor, 'good');
      }
    }
  } else throw new LabInputError('Choose Insert, Search, or Delete.');
  return frames;
}

type TrieNode = { id: string; letter: string; children: Map<string, TrieNode>; terminal: boolean };

function trieLesson(input: string, operation: string): LabStep[] {
  const [seed, text] = partsAt(input);
  const words = seed === 'none' ? [] : seed.split(',').map((word) => word.trim());
  if (words.length > 5 || [...words, text].some((word) => !/^[a-z]{1,6}$/.test(word))) {
    throw new LabInputError('Use up to 5 comma-separated starting words (or none) and one target, each 1–6 lowercase letters.');
  }
  let nextId = 0;
  const makeNode = (letter: string): TrieNode => ({
    id: String(nextId++), letter, children: new Map(), terminal: false,
  });
  const root = makeNode('');
  const frames: LabStep[] = [];
  function record(note: string, current: TrieNode, tone: Tone = 'active') {
    const nodes: TreeNodeViz[] = [];
    const badges: Record<string, string> = {};
    function walk(node: TrieNode) {
      nodes.push({
        id: node.id, label: node.letter || '∅', edge: node.letter || undefined,
        children: [...node.children.values()].map((child) => child.id),
      });
      if (node.terminal) badges[node.id] = 'word';
      for (const child of node.children.values()) walk(child);
    }
    walk(root);
    const tree: TreeViz = {
      kind: 'tree', name: 'Trie (word marks a complete entry)', root: root.id, nodes, binary: false,
      pointers: { current: current.id }, tones: { [current.id]: tone }, badges,
    };
    frames.push(step(note, tree));
  }
  function insert(word: string, trace = false) {
    let node = root;
    for (let i = 0; i < word.length; i++) {
      const letter = word[i];
      let child = node.children.get(letter);
      const existing = Boolean(child);
      if (!child) {
        child = makeNode(letter);
        node.children.set(letter, child);
      }
      node = child;
      if (trace) record(`${existing ? 'Follow' : 'Create'} the “${letter}” edge for “${word.slice(0, i + 1)}”.`, node);
    }
    const existed = node.terminal;
    node.terminal = true;
    if (trace) record(existed ? `“${word}” was already stored.` : `Mark “${word}” as a complete word.`, node, 'good');
  }
  words.forEach((word) => insert(word));
  record(`Start at the root with no letters read. Target: “${text}”.`, root);
  if (operation === 'Insert') insert(text, true);
  else if (operation === 'Search' || operation === 'Prefix') {
    let node = root;
    for (let i = 0; i < text.length; i++) {
      const letter = text[i];
      const child = node.children.get(letter);
      if (!child) {
        record(`No “${letter}” edge here: “${text}” is not ${operation === 'Search' ? 'a stored word' : 'a stored prefix'}.`, node, 'bad');
        return frames;
      }
      node = child;
      record(`Follow “${letter}” to “${text.slice(0, i + 1)}”.`, node);
    }
    if (operation === 'Prefix') record(`“${text}” is a prefix of at least one stored word.`, node, 'good');
    else record(node.terminal ? `Found the complete word “${text}”.` : `“${text}” is only a prefix, not a stored word.`, node, node.terminal ? 'good' : 'warn');
  } else throw new LabInputError('Choose Insert, Search, or Prefix.');
  return frames;
}

type Edge = { from: string; to: string; weight: number; index: number };
type Graph = { vertices: string[]; edges: Edge[]; adj: Map<string, Edge[]>; directed: boolean; weighted: boolean };
type GraphState = { tones?: Record<string, Tone>; badges?: Record<string, string>; edgeTones?: Map<number, Tone> };
const vertexName = /^[A-Za-z][A-Za-z0-9]{0,3}$/;
const edgeName = (edge: Edge, directed = true) => `${edge.from}${directed ? ' → ' : ' — '}${edge.to}`;

function readGraph(input: string, directed: boolean, weighted = false, withStart = false) {
  const fields = input.split(';').map((part) => part.trim());
  if (fields.length !== (withStart ? 3 : 2) || !fields.every(Boolean)) {
    throw new LabInputError(`Use vertices ; edges${withStart ? ' ; start vertex' : ''}. Use “none” for no edges.`);
  }
  const [list, edgeList, start] = fields;
  const vertices = list.split(',').map((vertex) => vertex.trim());
  if (vertices.length > 8 || vertices.some((vertex) => !vertexName.test(vertex)) || new Set(vertices).size !== vertices.length) {
    throw new LabInputError('List 1–8 distinct comma-separated vertices, each 1–4 letters or digits and starting with a letter.');
  }
  const adj = new Map<string, Edge[]>(vertices.map((vertex) => [vertex, []]));
  if (withStart && !adj.has(start)) throw new LabInputError('The start vertex must appear in the vertex list.');
  const pieces = edgeList === 'none' ? [] : edgeList.split(',');
  if (pieces.length > 14) throw new LabInputError('Use at most 14 edges.');
  const seen = new Set<string>();
  const edgeFormat = weighted
    ? /^([A-Za-z][A-Za-z0-9]{0,3})\s*-\s*([A-Za-z][A-Za-z0-9]{0,3})\s*:\s*(-?\d+)$/
    : /^([A-Za-z][A-Za-z0-9]{0,3})\s*-\s*([A-Za-z][A-Za-z0-9]{0,3})$/;
  const edges = pieces.map((piece, index) => {
    const match = edgeFormat.exec(piece.trim());
    if (!match) throw new LabInputError(`Write edges as ${weighted ? 'A-B:3 (integer weight)' : 'A-B'}, separated by commas.`);
    const [, from, to, rawWeight] = match;
    if (!adj.has(from) || !adj.has(to)) throw new LabInputError(`Both endpoints of ${piece.trim()} must be listed as vertices.`);
    if (from === to) throw new LabInputError(`Self-loops are not supported in this diagram (${from}-${to}).`);
    const key = directed || from < to ? `${from}-${to}` : `${to}-${from}`;
    if (seen.has(key)) throw new LabInputError(`List the edge ${piece.trim()} only once.`);
    seen.add(key);
    const weight = weighted ? Number(rawWeight) : 1;
    if (weight < -99 || weight > 99) throw new LabInputError('Edge weights must be integers from −99 to 99.');
    const edge = { from, to, weight, index };
    adj.get(from)!.push(edge);
    if (!directed) adj.get(to)!.push({ ...edge, from: to, to: from });
    return edge;
  });
  const graph: Graph = { vertices, edges, adj, directed, weighted };
  return { graph, start };
}

function graphView(graph: Graph, { tones = {}, badges = {}, edgeTones }: GraphState = {}): GraphViz {
  return {
    kind: 'graph', name: `${graph.directed ? 'Directed' : 'Undirected'} ${graph.weighted ? 'weighted ' : ''}graph`,
    directed: graph.directed,
    nodes: graph.vertices.map((id) => ({ id, label: id })),
    edges: graph.edges.map((edge) => ({
      from: edge.from, to: edge.to, label: graph.weighted ? String(edge.weight) : undefined, tone: edgeTones?.get(edge.index),
    })),
    tones: { ...tones }, badges: { ...badges },
  };
}

function graphStructure(input: string, operation: string): LabStep[] {
  if (operation !== 'Directed' && operation !== 'Undirected') throw new LabInputError('Choose Undirected or Directed.');
  const { graph } = readGraph(input, operation === 'Directed');
  const building: Graph = { ...graph, edges: [], adj: new Map(graph.vertices.map((vertex) => [vertex, []])) };
  const rows = () => graph.vertices.map((vertex) => [vertex, building.adj.get(vertex)!.map((edge) => edge.to).join(', ') || '∅'] as const);
  const frames = [step('Create one adjacency list for every vertex, including isolated vertices.', graphView(building), mapping('Adjacency list', rows()))];
  for (const edge of graph.edges) {
    building.edges.push(edge);
    building.adj.get(edge.from)!.push(edge);
    if (!graph.directed) building.adj.get(edge.to)!.push({ ...edge, from: edge.to, to: edge.from });
    frames.push(step(
      graph.directed
        ? `Add ${edgeName(edge)} to ${edge.from}’s outgoing neighbors only.`
        : `Add ${edgeName(edge, false)} in both neighbor lists, but draw one edge.`,
      graphView(building, { edgeTones: new Map([[edge.index, 'active']]) }), mapping('Adjacency list', rows(), edge.from),
    ));
  }
  return frames;
}

function traverse(input: string, mode: 'queue' | 'stack'): LabStep[] {
  const { graph, start } = readGraph(input, false, false, true);
  const seen = new Set([start]);
  const order: string[] = [];
  const frontier: string[] = [start];
  const activeEdges = new Map<number, Tone>();
  let head = 0;
  const frames: LabStep[] = [];
  function record(note: string, current?: string, nextEdge?: Edge) {
    const pending = mode === 'queue' ? frontier.slice(head) : [...frontier].reverse();
    const tones: Record<string, Tone> = {};
    for (const vertex of order) tones[vertex] = 'good';
    for (const vertex of pending) tones[vertex] = 'info';
    if (current) tones[current] = 'active';
    const edgeTones = new Map(activeEdges);
    if (nextEdge) edgeTones.set(nextEdge.index, 'active');
    frames.push(step(note, graphView(graph, { tones, edgeTones }), queue(mode === 'queue' ? 'FIFO frontier' : 'Active calls (top first)', pending, mode), array('Visit order', order)));
  }
  record(`Put ${start} on the ${mode} and mark it discovered.`);
  if (mode === 'queue') {
    const first = frames[0];
    first.prediction = {
      question: 'When should BFS mark a neighbor discovered?',
      options: ['When it joins the queue', 'Only after it leaves the queue'],
      answer: 0,
      why: 'Several vertices can share a neighbor. Marking it on enqueue prevents duplicate queue entries.',
    };
    while (head < frontier.length) {
      const vertex = frontier[head++];
      order.push(vertex);
      record(`Dequeue ${vertex}; visit it before expanding its neighbors.`, vertex);
      for (const edge of graph.adj.get(vertex)!) {
        if (seen.has(edge.to)) continue;
        seen.add(edge.to);
        frontier.push(edge.to);
        activeEdges.set(edge.index, 'good');
        record(`Discover ${edge.to} from ${vertex} and enqueue it.`, vertex, edge);
      }
    }
  } else {
    // Keep the active call chain, not a stack of already-marked siblings.
    function visit(vertex: string) {
      order.push(vertex);
      record(`Visit ${vertex} and follow its neighbors one branch at a time.`, vertex);
      for (const edge of graph.adj.get(vertex)!) {
        if (seen.has(edge.to)) continue;
        seen.add(edge.to);
        frontier.push(edge.to);
        activeEdges.set(edge.index, 'good');
        record(`Descend from ${vertex} into ${edge.to} before considering another neighbor.`, edge.to, edge);
        visit(edge.to);
      }
      frontier.pop();
      record(frontier.length ? `Finish ${vertex} and backtrack to ${frontier[frontier.length - 1]}.` : `Finish ${vertex}; the call stack is empty.`, vertex);
    }
    visit(start);
  }
  const unreached = graph.vertices.filter((vertex) => !seen.has(vertex));
  record(`Traversal from ${start} is complete.${unreached.length ? ` Unreachable: ${unreached.join(', ')}.` : ''}`);
  return frames;
}

function topologicalSort(input: string): LabStep[] {
  const { graph } = readGraph(input, true);
  const indegree = new Map(graph.vertices.map((vertex) => [vertex, 0]));
  for (const edge of graph.edges) indegree.set(edge.to, indegree.get(edge.to)! + 1);
  const ready = graph.vertices.filter((vertex) => indegree.get(vertex) === 0);
  const order: string[] = [];
  const done = new Set<string>();
  const edgeTones = new Map<number, Tone>();
  let head = 0;
  const frames: LabStep[] = [];
  function record(note: string, current?: string, blocked = false) {
    const tones: Record<string, Tone> = {};
    for (const vertex of graph.vertices) {
      if (done.has(vertex)) tones[vertex] = 'good';
      else if (blocked) tones[vertex] = 'bad';
      else if (indegree.get(vertex) === 0) tones[vertex] = 'info';
    }
    if (current) tones[current] = 'active';
    const badges = Object.fromEntries([...indegree].map(([vertex, count]) => [vertex, `in: ${count}`]));
    frames.push(step(note, graphView(graph, { tones, badges, edgeTones }), queue('Ready (no remaining prerequisites)', ready.slice(head)), array('Topological order', order)));
  }
  record('Count incoming edges. Only vertices with zero prerequisites are ready.');
  while (head < ready.length) {
    const vertex = ready[head++];
    done.add(vertex);
    order.push(vertex);
    record(`Take ${vertex} from the ready queue and append it to the order.`, vertex);
    for (const edge of graph.adj.get(vertex)!) {
      edgeTones.set(edge.index, 'muted');
      const count = indegree.get(edge.to)! - 1;
      indegree.set(edge.to, count);
      if (count === 0) ready.push(edge.to);
      record(`Remove ${edgeName(edge)}; ${edge.to} has ${count} remaining prerequisite${count === 1 ? '' : 's'}${count === 0 ? ' and joins the ready queue' : ''}.`, edge.to);
    }
  }
  if (order.length < graph.vertices.length) {
    record('A directed cycle blocks the remaining vertices. Some may be downstream of the cycle; no complete topological order exists.', undefined, true);
  } else record('Every vertex was scheduled after its prerequisites.');
  return frames;
}

class DisjointSets {
  parent: number[];
  size: number[];
  components: number;

  constructor(count: number) {
    this.parent = Array.from({ length: count }, (_, index) => index);
    this.size = this.parent.map(() => 1);
    this.components = count;
  }

  find(index: number, onFollow?: (from: number, to: number) => void, onCompress?: (node: number, root: number) => void): number {
    const path: number[] = [];
    let root = index;
    while (root !== this.parent[root]) {
      path.push(root);
      onFollow?.(root, this.parent[root]);
      root = this.parent[root];
    }
    for (const node of path) {
      if (this.parent[node] === root) continue;
      this.parent[node] = root;
      onCompress?.(node, root);
    }
    return root;
  }

  mergeRoots(a: number, b: number): number | null {
    if (a === b) return null;
    if (this.size[a] < this.size[b]) [a, b] = [b, a];
    this.parent[b] = a;
    this.size[a] += this.size[b];
    this.components--;
    return a;
  }
}

function unionFind(input: string): LabStep[] {
  const [count, list] = partsAt(input);
  const [n] = integers(count, 1, 1, 1, 8);
  const commands = list.split(',');
  if (commands.length > 10) throw new LabInputError('Use at most 10 comma-separated operations.');
  const operations = commands.map((command) => {
    const match = /^(union|find|connected)\s+(\d+)(?:\s+(\d+))?$/.exec(command.trim());
    if (!match || (match[1] === 'find') !== (match[3] === undefined)) {
      throw new LabInputError('Write operations like “union 0 1”, “find 0”, or “connected 0 1”, separated by commas.');
    }
    const [, op, first, second] = match;
    const a = Number(first);
    const b = Number(second ?? first);
    if (a >= n || b >= n) throw new LabInputError(`Use member indices from 0 to ${n - 1}.`);
    return { op, a, b };
  });
  const sets = new DisjointSets(n);
  const frames: LabStep[] = [];
  function record(note: string, index?: number, tone: Tone = 'active') {
    const forest: GraphViz = {
      kind: 'graph', name: 'Parent pointers (roots have no outgoing arrow)', directed: true,
      nodes: sets.parent.map((_, id) => ({ id: String(id), label: String(id) })),
      edges: sets.parent.flatMap((parent, id) => (id === parent ? [] : [{ from: String(id), to: String(parent) }])),
      tones: index === undefined ? {} : { [index]: tone },
      badges: Object.fromEntries(sets.parent.flatMap((parent, id) => (id === parent ? [[id, `size: ${sets.size[id]}`]] : []))),
    };
    frames.push(step(note, forest, array('Parent index', sets.parent, index === undefined ? {} : { current: index })));
  }
  function find(index: number) {
    return sets.find(index, (from, to) => record(`Follow ${from}’s parent pointer to ${to}.`, from),
      (node, root) => record(`Compress the path: point ${node} directly at root ${root}.`, node));
  }
  record(`Start with ${n} singleton sets, each member its own parent.`);
  for (const { op, a, b } of operations) {
    record(`Run ${op} ${a}${op === 'find' ? '' : ` ${b}`}.`, a);
    const first = find(a);
    if (op === 'find') record(`The representative of ${a} is ${first}.`, first, 'good');
    else {
      const second = find(b);
      if (op === 'connected') {
        record(first === second ? `${a} and ${b} are connected through root ${first}.` : `${a} and ${b} have distinct roots ${first} and ${second}.`, first, first === second ? 'good' : 'warn');
      } else {
        const root = sets.mergeRoots(first, second);
        if (root === null) record(`Both members already share root ${first}; no merge needed.`, first, 'warn');
        else record(`Attach root ${root === first ? second : first} to ${root}, the larger set’s root (first wins ties). ${sets.components} sets remain.`, root, 'good');
      }
    }
  }
  return frames;
}

function shortestPaths(input: string, algorithm: 'dijkstra' | 'bellman-ford'): LabStep[] {
  const { graph, start } = readGraph(input, true, true, true);
  if (algorithm === 'dijkstra' && graph.edges.some((edge) => edge.weight < 0)) {
    throw new LabInputError('Dijkstra requires nonnegative weights. Try Bellman–Ford for negative edges.');
  }
  const distance = new Map<string, number>(graph.vertices.map((vertex) => [vertex, Infinity]));
  distance.set(start, 0);
  const predecessor = new Map<string, Edge>();
  const settled = new Set<string>();
  const affected = new Set<string>();
  const frames: LabStep[] = [];
  function record(note: string, current?: string, edge?: Edge, tone: Tone = 'active') {
    const tones: Record<string, Tone> = {};
    for (const vertex of settled) tones[vertex] = 'good';
    const edgeTones = new Map<number, Tone>();
    for (const e of predecessor.values()) {
      if (!affected.has(e.to)) edgeTones.set(e.index, 'good');
    }
    for (const vertex of affected) tones[vertex] = 'bad';
    if (current) tones[current] = tone;
    if (edge) edgeTones.set(edge.index, tone);
    const badges = Object.fromEntries(graph.vertices.map((vertex) => [
      vertex, affected.has(vertex) ? '−∞' : distance.get(vertex) === Infinity ? '∞' : String(distance.get(vertex)),
    ]));
    frames.push(step(note, graphView(graph, { tones, badges, edgeTones }), mapping(`Distance from ${start}`, Object.entries(badges), current)));
  }
  const canRelax = (edge: Edge) => distance.get(edge.from)! + edge.weight < distance.get(edge.to)!;
  function relax(edge: Edge, showUnchanged: boolean) {
    if (!canRelax(edge)) {
      if (showUnchanged) record(`Via ${edge.from}, ${edge.to} does not get a shorter distance.`, edge.to, edge);
      return false;
    }
    const total = distance.get(edge.from)! + edge.weight;
    distance.set(edge.to, total);
    predecessor.set(edge.to, edge);
    record(`Relax ${edgeName(edge)}: ${edge.to} gets distance ${distance.get(edge.from)} + (${edge.weight}) = ${total}.`, edge.to, edge);
    return true;
  }
  record(`Distance to ${start} is 0; all other distances start at ∞. Green edges show current predecessors.`);
  if (algorithm === 'dijkstra') {
    for (;;) {
      let next: string | undefined;
      let best = Infinity;
      for (const vertex of graph.vertices) {
        const value = distance.get(vertex)!;
        if (!settled.has(vertex) && value < best) {
          next = vertex;
          best = value;
        }
      }
      if (next === undefined) break;
      settled.add(next);
      record(`Scan unsettled vertices: ${next} has the smallest tentative distance (${best}). Its distance is final.`, next);
      for (const edge of graph.adj.get(next)!) relax(edge, true);
    }
    record('No unsettled vertex has a finite distance. Any vertex still at ∞ is unreachable.');
  } else {
    for (let pass = 1; pass < graph.vertices.length; pass++) {
      record(`Pass ${pass}: try to relax every edge in input order.`);
      let changed = false;
      for (const edge of graph.edges) if (relax(edge, false)) changed = true;
      if (!changed) {
        record('No distance improved this pass, so distances are final. ∞ means unreachable.');
        return frames;
      }
    }
    record('Check the edges once more without changing distances. Any further improvement signals a reachable negative cycle.');
    const pending: string[] = [];
    for (const edge of graph.edges) {
      if (!canRelax(edge) || affected.has(edge.to)) continue;
      affected.add(edge.to);
      pending.push(edge.to);
      record(`${edgeName(edge)} can still improve: ${edge.to} is affected by a reachable negative cycle.`, edge.to, edge, 'bad');
    }
    for (let i = 0; i < pending.length; i++) {
      for (const edge of graph.adj.get(pending[i])!) {
        if (affected.has(edge.to)) continue;
        affected.add(edge.to);
        pending.push(edge.to);
        record(`${edge.to} is reachable from affected vertex ${edge.from}; its distance is also unbounded below.`, edge.to, edge, 'bad');
      }
    }
    if (affected.size) record('−∞ marks vertices with no finite shortest distance because a reachable negative cycle can lower their costs indefinitely.');
    else record('No further improvement is possible. Distances are final; ∞ means unreachable.');
  }
  return frames;
}

function minimumSpanningTree(input: string): LabStep[] {
  const { graph } = readGraph(input, false, true);
  const sorted = [...graph.edges].sort((a, b) => a.weight - b.weight || a.index - b.index);
  const index = new Map(graph.vertices.map((vertex, i) => [vertex, i]));
  const sets = new DisjointSets(graph.vertices.length);
  const edgeTones = new Map<number, Tone>();
  const chosen: string[] = [];
  let total = 0;
  const frames: LabStep[] = [];
  function record(note: string, edge?: Edge, tone?: Tone) {
    const tones = new Map(edgeTones);
    if (edge && tone) tones.set(edge.index, tone);
    const badges = Object.fromEntries(graph.vertices.map((vertex, i) => {
      let root = i;
      while (sets.parent[root] !== root) root = sets.parent[root];
      return [vertex, `set: ${graph.vertices[root]}`];
    }));
    frames.push(step(note, graphView(graph, { edgeTones: tones, badges }), array(`Chosen edges (total weight ${total})`, chosen)));
  }
  record('Start with each vertex in its own component. Consider edges from cheapest to most expensive; ties keep input order.');
  for (const edge of sorted) {
    record(`Consider ${edgeName(edge, false)} at weight ${edge.weight}.`, edge, 'active');
    const a = sets.find(index.get(edge.from)!);
    const b = sets.find(index.get(edge.to)!);
    if (sets.mergeRoots(a, b) === null) {
      edgeTones.set(edge.index, 'muted');
      record(`Skip ${edgeName(edge, false)}: its endpoints are already connected, so it would close a cycle.`, edge, 'bad');
    } else {
      edgeTones.set(edge.index, 'good');
      total += edge.weight;
      chosen.push(edgeName(edge, false));
      record(`Keep ${edgeName(edge, false)} to join two components. Running weight: ${total}.`, edge, 'good');
    }
    if (sets.components === 1) break;
  }
  record(sets.components === 1
    ? `Minimum spanning tree: ${chosen.length} edges, total weight ${total}.`
    : `No spanning tree exists: the graph has ${sets.components} components. Minimum spanning forest weight: ${total}.`);
  return frames;
}

const graphInput = 'Vertices ; edges A-B (or none)';
const weightedInput = 'Vertices ; weighted edges A-B:3 (or none)';
const traversalExample = 'A,B,C,D,E,F ; A-B,A-C,B-D,C-D,D-E ; A';

export const graphStructures: LabLesson[] = [
  {
    id: 'bst', title: 'Binary search tree', pattern: 'bst',
    analogy: 'At each fork in a filing room, smaller drawer numbers are on the left and larger numbers are on the right.',
    detail: 'Build a tree in input order, then follow one branch at a time. If deletion leaves two children, move the smallest key from the right subtree into the gap.',
    cost: 'An operation takes O(h) time and O(1) auxiliary space, where h is the number of levels; h is Θ(log n) when balanced and Θ(n) when skewed. Node storage is Θ(n). Costs exclude trace snapshots.',
    example: '8,3,12,1,6,10,14,11 ; 8', inputLabel: 'Starting integers (or none) ; one target integer',
    operations: ['Delete', 'Search', 'Insert'], run: bstLesson,
  },
  {
    id: 'trie', title: 'Trie', pattern: 'trie',
    analogy: 'A library index shares a hallway for every common beginning. A sticker on the door says a complete word ends there.',
    detail: 'Follow one edge per letter. Search needs a word marker at the end; prefix lookup only needs the path.',
    cost: 'Insert and successful lookup take Θ(L) time for L letters (lookup can stop sooner). Insert adds up to L nodes; lookup uses O(1) auxiliary space. The trie stores one node per distinct prefix and one root.',
    example: 'cat,car,dog ; ca', inputLabel: 'Starting words (or none) ; lowercase word or prefix',
    operations: ['Prefix', 'Search', 'Insert'], run: trieLesson,
  },
  {
    id: 'graph', title: 'Graph and adjacency list', pattern: 'graph-traversal',
    analogy: 'A street map can have one-way roads, two-way roads, and isolated places with no roads at all.',
    detail: 'An adjacency list stores only a vertex’s outgoing neighbors. An undirected edge goes in both lists; a directed edge goes in only one.',
    cost: 'Building and storing adjacency lists uses Θ(V + E) time and space. Enumerating the neighbors of u takes Θ(1 + outdegree(u)).',
    example: 'A,B,C,D,E ; A-B,A-C,C-D', inputLabel: graphInput,
    operations: ['Undirected', 'Directed'], run: graphStructure,
  },
  {
    id: 'union-find', title: 'Union–find', pattern: 'union-find',
    analogy: 'Friend groups pick a spokesperson. To merge two groups, the smaller group’s spokesperson reports to the larger one’s.',
    detail: 'Find follows parent links to a representative and shortens the path. Union joins roots by size; connected checks whether two roots agree.',
    cost: 'Initialization and storage are Θ(n). Find, union, and connected cost O(α(n)) amortized each with union by size and path compression; α is inverse Ackermann. A single operation costs O(log n) worst case.',
    example: '6 ; union 0 1, union 2 3, union 0 2, find 3, connected 1 3, connected 1 5',
    inputLabel: 'Member count ; union 0 1, find 0, connected 0 1',
    run: unionFind,
  },
];

export const graphAlgorithms: LabLesson[] = [
  {
    id: 'bfs', title: 'Breadth-first search', pattern: 'graph-traversal',
    analogy: 'News spreads to your immediate neighbors before it reaches your neighbors’ neighbors.',
    detail: 'Use a FIFO queue and mark vertices on discovery. The first discovery minimizes the number of edges from the start in an unweighted graph.',
    cost: 'Θ(V + E) worst-case time on adjacency lists and O(V) auxiliary space. The search itself only expands reachable vertices and their edges.',
    example: traversalExample, inputLabel: `${graphInput} ; start (undirected)`,
    run: (input) => traverse(input, 'queue'),
  },
  {
    id: 'dfs', title: 'Depth-first search', pattern: 'graph-traversal',
    analogy: 'Explore a maze corridor all the way before backtracking to the last junction with another option.',
    detail: 'Follow the first undiscovered neighbor in input order. Remember active calls so you can return for the other branches.',
    cost: 'Θ(V + E) worst-case time on adjacency lists and O(V) auxiliary space for visited vertices and the call stack.',
    example: traversalExample, inputLabel: `${graphInput} ; start (undirected)`,
    run: (input) => traverse(input, 'stack'),
  },
  {
    id: 'topological-sort', title: 'Topological sort', pattern: 'topo-sort',
    analogy: 'Take a class only after completing every prerequisite. If two classes require each other first, the schedule gets stuck.',
    detail: 'Kahn’s algorithm uses a queue of vertices with no remaining incoming edges. Edges point from a prerequisite to its dependent.',
    cost: 'Θ(V + E) time on adjacency lists and O(V) auxiliary space for indegrees, the queue, and the order.',
    example: 'A,B,C,D,E ; A-C,B-C,C-D,B-E', inputLabel: `${graphInput} (directed)`,
    run: topologicalSort,
  },
  {
    id: 'dijkstra', title: 'Dijkstra’s shortest paths', pattern: 'weighted-graph', problemId: 'network-delay-time',
    analogy: 'Always visit the cheapest known stop first. When no road refunds money, a later stop cannot offer a cheaper route back.',
    detail: 'Scan for the smallest unsettled distance, finalize it, then try improving distances along its outgoing edges. Zero weights are allowed; negative weights are not.',
    cost: 'This scan-based implementation takes Θ(V² + E) worst-case time and O(V) auxiliary space, excluding the input adjacency lists and snapshots.',
    example: 'A,B,C,D,E ; A-B:5,A-C:1,C-B:2,C-D:6,B-D:1 ; A', inputLabel: `${weightedInput} ; start (directed, nonnegative)`,
    run: (input) => shortestPaths(input, 'dijkstra'),
  },
  {
    id: 'bellman-ford', title: 'Bellman–Ford shortest paths', pattern: 'weighted-graph', problemId: 'cheapest-flights-within-k-stops',
    analogy: 'Travel credits can make some legs cost less than zero. If a reachable loop pays out every lap, there is no lowest price for destinations you can reach afterward.',
    detail: 'Try every directed edge in each of up to V − 1 passes. If an edge can still improve a distance, propagate the negative-cycle effect to all downstream vertices.',
    cost: 'O(V + VE) worst-case time including setup (O(VE) when E ≥ 1), and O(V) auxiliary space, excluding the adjacency lists and snapshots.',
    example: 'A,B,C,D,E ; A-B:4,A-C:5,B-C:-2,C-D:3 ; A', inputLabel: `${weightedInput} ; start (directed, signed weights)`,
    run: (input) => shortestPaths(input, 'bellman-ford'),
  },
  {
    id: 'mst', title: 'Minimum spanning tree (Kruskal)', pattern: 'weighted-graph', problemId: 'min-cost-to-connect-all-points',
    analogy: 'Run cable between offices. Pick the cheapest link that connects two separate groups; an extra link within a group is unnecessary.',
    detail: 'Sort undirected edges by weight and use union–find to skip cycle-forming links. A disconnected graph yields a minimum spanning forest instead.',
    cost: 'O(V + E log E) time for E ≥ 2, dominated by sorting; union–find operations take O(α(V)) amortized each. O(V + E) auxiliary space for the sorted edge copy and sets.',
    example: 'A,B,C,D,E ; A-B:1,B-C:2,A-C:3,C-D:4,B-D:7,D-E:2', inputLabel: `${weightedInput} (undirected)`,
    run: minimumSpanningTree,
  },
];

export const graphLessons: LabLesson[] = [...graphStructures, ...graphAlgorithms];
