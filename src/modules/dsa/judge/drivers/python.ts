// Python driver: runs a LeetCode-style Python solution against JSON-lines tests.
// Used by the Pyodide worker (browser) and by the local mutation runner (CPython).
//
// Protocol: stdin = one JSON array per test: [timed, ...args]. For every test the driver prints
// one line `@@J {"o": output, "t": ms[, "r": referenceMs][, "so": captured stdout]}` or
// `@@J {"e": "error", ...}`. Anything else on stdout is ignored.

import type { Sig } from '../types.ts';

const PRELUDE = String.raw`
import sys, json, time, io, traceback
import math, heapq, bisect, itertools, functools, collections, string, re, random, operator
from typing import *
from collections import *
from heapq import *
from bisect import *
from functools import *
from itertools import *
from math import inf
sys.setrecursionlimit(20000)

class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next

class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right
`;

const GRAPH_NODE = String.raw`
class Node:
    def __init__(self, val=0, neighbors=None):
        self.val = val
        self.neighbors = neighbors if neighbors is not None else []
`;

const RANDOM_NODE = String.raw`
class Node:
    def __init__(self, x=0, next=None, random=None):
        self.val = int(x)
        self.next = next
        self.random = random
`;

const DRIVER = String.raw`
_LIMIT = 2_000_000
_ORIG = set()

def _ll(vals):
    head = cur = None
    for v in vals:
        n = ListNode(v)
        if head is None: head = cur = n
        else:
            cur.next = n
            cur = n
    return head

def _tree(arr):
    if not arr or arr[0] is None: return None
    root = TreeNode(arr[0]); q = [root]; i = 1; h = 0
    while h < len(q) and i < len(arr):
        n = q[h]; h += 1
        if i < len(arr) and arr[i] is not None:
            n.left = TreeNode(arr[i]); q.append(n.left)
        i += 1
        if i < len(arr) and arr[i] is not None:
            n.right = TreeNode(arr[i]); q.append(n.right)
        i += 1
    return root

def _find(root, v):
    st = [root]
    while st:
        n = st.pop()
        if n is None: continue
        if n.val == v: return n
        st.append(n.left); st.append(n.right)
    return None

def _in(t, v, ctx):
    if t in ('int', 'long', 'uint32'): return int(v)
    if t == 'double': return float(v)
    if t == 'bool': return bool(v)
    if t in ('string', 'char'): return v
    if t in ('int[]', 'List<int>', 'char[]', 'string[]', 'List<string>'): return list(v)
    if t == 'double[]': return [float(x) for x in v]
    if t in ('int[][]', 'List<List<int>>', 'char[][]', 'List<List<string>>'): return [list(x) for x in v]
    if t == 'ListNode': return _ll(v)
    if t == 'ListNode[]': return [_ll(x) for x in v]
    if t == 'TreeNode':
        r = _tree(v)
        if 'tree' not in ctx: ctx['tree'] = r
        return r
    if t == 'TreeRef': return _find(ctx.get('tree'), v)
    if t == 'CycleList':
        vals, pos = v
        head = _ll(vals)
        if pos >= 0 and head is not None:
            nodes = []; c = head
            while c: nodes.append(c); c = c.next
            nodes[-1].next = nodes[pos]
        return head
    if t == 'RandomList':
        nodes = [Node(p[0]) for p in v]
        for i, p in enumerate(v):
            if i + 1 < len(nodes): nodes[i].next = nodes[i + 1]
            if p[1] is not None: nodes[i].random = nodes[p[1]]
        for n in nodes: _ORIG.add(id(n))
        ctx.setdefault('keep', []).append(nodes)
        return nodes[0] if nodes else None
    if t == 'Graph':
        nodes = [Node(i + 1) for i in range(len(v))]
        for i, nb in enumerate(v): nodes[i].neighbors = [nodes[j - 1] for j in nb]
        for n in nodes: _ORIG.add(id(n))
        ctx.setdefault('keep', []).append(nodes)
        return nodes[0] if nodes else None
    raise TypeError('unsupported type ' + t)

def _tn(x): return type(x).__name__

def _int(x, what='int'):
    if isinstance(x, bool) or not isinstance(x, int): raise TypeError('expected ' + what + ', got ' + _tn(x))
    return x

def _seq(x):
    if not isinstance(x, (list, tuple)): raise TypeError('expected a list, got ' + _tn(x))
    return x

def _out(t, x):
    if t in ('int', 'long'): return _int(x)
    if t == 'uint32':
        _int(x)
        if not (0 <= x < 2**32): raise ValueError('expected an unsigned 32-bit value, got ' + str(x))
        return x
    if t == 'double':
        if isinstance(x, bool) or not isinstance(x, (int, float)): raise TypeError('expected float, got ' + _tn(x))
        return float(x)
    if t == 'bool':
        if not isinstance(x, bool): raise TypeError('expected bool, got ' + _tn(x))
        return x
    if t == 'string':
        if not isinstance(x, str): raise TypeError('expected str, got ' + _tn(x))
        return x
    if t == 'char':
        if not isinstance(x, str) or len(x) != 1: raise TypeError('expected a single character')
        return x
    if t in ('int[]', 'List<int>'): return [_int(y) for y in _seq(x)]
    if t == 'double[]': return [_out('double', y) for y in _seq(x)]
    if t in ('char[]', 'string[]', 'List<string>'): return [_out('string', y) for y in _seq(x)]
    if t in ('int[][]', 'List<List<int>>'): return [[_int(z) for z in _seq(y)] for y in _seq(x)]
    if t in ('char[][]', 'List<List<string>>'): return [[_out('string', z) for z in _seq(y)] for y in _seq(x)]
    if t == 'ListNode':
        out = []
        while x is not None:
            out.append(x.val); x = x.next
            if len(out) > _LIMIT: raise ValueError('returned list has a cycle')
        return out
    if t == 'TreeNode':
        out = []; q = [x]; h = 0
        while h < len(q):
            n = q[h]; h += 1
            if n is None: out.append(None); continue
            out.append(n.val); q.append(n.left); q.append(n.right)
            if len(q) > _LIMIT: raise ValueError('returned tree has a cycle')
        while out and out[-1] is None: out.pop()
        return out
    if t == 'TreeVal': return None if x is None else x.val
    if t == 'RandomList':
        nodes = []; idx = {}
        while x is not None:
            if id(x) in _ORIG: raise ValueError('returned an original node: the list must be a deep copy')
            idx[id(x)] = len(nodes); nodes.append(x); x = x.next
            if len(nodes) > _LIMIT: raise ValueError('returned list has a cycle')
        out = []
        for n in nodes:
            if n.random is not None and id(n.random) not in idx: raise ValueError('random pointer leaves the copied list')
            out.append([n.val, None if n.random is None else idx[id(n.random)]])
        return out
    if t == 'Graph':
        if x is None: return []
        seen = {id(x): x}; st = [x]
        while st:
            n = st.pop()
            if id(n) in _ORIG: raise ValueError('returned an original node: the graph must be a deep copy')
            for m in n.neighbors:
                if id(m) not in seen: seen[id(m)] = m; st.append(m)
        byval = {}
        for n in seen.values():
            if n.val in byval: raise ValueError('two cloned nodes share value ' + str(n.val))
            byval[n.val] = n
        if sorted(byval) != list(range(1, len(byval) + 1)): raise ValueError('cloned node values are not 1..n')
        return [[m.val for m in byval[i].neighbors] for i in range(1, len(byval) + 1)]
    if t == 'void': return None
    raise TypeError('unsupported type ' + t)

def _where(e, fname):
    tb = [f for f in traceback.extract_tb(e.__traceback__) if f.filename == fname]
    return (' (line %d)' % tb[-1].lineno) if tb else ''

def _err(e, fname='solution.py'):
    if isinstance(e, RecursionError): return 'RecursionError: maximum recursion depth exceeded' + _where(e, fname)
    return type(e).__name__ + ': ' + str(e) + _where(e, fname)

def _load(src, fname):
    ns = {'__name__': '__lp_' + fname.replace('.', '_')}
    for k, v in list(globals().items()):
        if not k.startswith('_') or k in ('__builtins__',): ns[k] = v
    exec(compile(src, fname, 'exec'), ns)
    return ns

def _callable(ns, cls, name):
    if cls in ns and isinstance(ns[cls], type):
        f = getattr(ns[cls](), name, None)
        if f is None: raise AttributeError('class %s has no method %s' % (cls, name))
        return f
    if name in ns and callable(ns[name]): return ns[name]
    raise NameError('define class %s with method %s' % (cls, name))

def _run(ns, a):
    _ORIG.clear()
    k = SIG['kind']
    if k == 'fn':
        ctx = {}
        args = [_in(p['type'], v, ctx) for p, v in zip(SIG['params'], a)]
        f = _callable(ns, SIG.get('cls', 'Solution'), SIG['fn'])
        t0 = time.perf_counter(); res = f(*args); dt = time.perf_counter() - t0
        if SIG['ret'] == 'void': return _out(SIG['params'][SIG['inplace']]['type'], args[SIG['inplace']]), dt
        return _out(SIG['ret'], res), dt
    if k == 'roundtrip':
        ctx = {}
        x = _in(SIG['encode']['param']['type'], a[0], ctx)
        enc = _callable(ns, SIG['cls'], SIG['encode']['name'])
        dec = _callable(ns, SIG['cls'], SIG['decode']['name'])
        t0 = time.perf_counter(); s = enc(x)
        if not isinstance(s, str): raise TypeError('%s must return a str, got %s' % (SIG['encode']['name'], _tn(s)))
        res = dec(s); dt = time.perf_counter() - t0
        return _out(SIG['encode']['param']['type'], res), dt
    ops, opargs = a[0], a[1]
    cls = ns.get(SIG['cls'])
    if not isinstance(cls, type): raise NameError('define class ' + SIG['cls'])
    meth = {m['name']: m for m in SIG['methods']}
    out = [None]; dt = 0.0
    ctx = {}
    t0 = time.perf_counter(); obj = cls(*[_in(p['type'], v, ctx) for p, v in zip(SIG['ctor'], opargs[0])]); dt += time.perf_counter() - t0
    for op, av in zip(ops[1:], opargs[1:]):
        m = meth[op]
        f = getattr(obj, op, None)
        if f is None: raise AttributeError('class %s has no method %s' % (SIG['cls'], op))
        conv = [_in(p['type'], v, ctx) for p, v in zip(m['params'], av)]
        t0 = time.perf_counter(); r = f(*conv); dt += time.perf_counter() - t0
        out.append(_out(m['ret'], r))
    return out, dt

def _emit(d):
    _REAL.write('\n@@J ' + json.dumps(d, allow_nan=False) + '\n')
    _REAL.flush()

def _main():
    try:
        user = _load(__lp_user, 'solution.py')
    except BaseException as e:
        _emit({'e': 'Compile error: ' + _err(e) if not isinstance(e, SyntaxError) else 'SyntaxError: %s (line %s)' % (e.msg, e.lineno), 'fatal': 1})
        return
    ref = _load(__lp_ref, 'reference.py') if __lp_ref else None
    src = globals().get('__lp_stdin')
    lines = src.splitlines() if src is not None else sys.stdin
    for line in lines:
        line = line.strip()
        if not line: continue
        a = json.loads(line)
        d = {}
        if a[0] and ref is not None:
            try:
                _, rt = _run(ref, a[1:])
                d['r'] = rt * 1000
            except BaseException as e:
                d['re'] = _err(e, 'reference.py')
            _emit({'ref': d.get('r', -1)})
        cap = io.StringIO()
        sys.stdout = cap
        try:
            o, dt = _run(user, a[1:])
            d['o'] = o; d['t'] = dt * 1000
        except BaseException as e:
            d['e'] = _err(e)
        finally:
            sys.stdout = _REAL
        so = cap.getvalue()
        if so: d['so'] = so[:2000]
        try:
            _emit(d)
        except ValueError as e:
            _emit({'e': 'output is not serializable: ' + str(e), 't': d.get('t')})

_REAL = sys.stdout
_main()
`;

const has = (sig: Sig, t: string) => JSON.stringify(sig).includes(`"${t}"`);

/** Full Python program. `user`/`ref` are source strings (ref may be '' to skip timing). */
export function pythonProgram(sig: Sig, user: string, ref: string, stdin?: string): string {
  const node = has(sig, 'Graph') ? GRAPH_NODE : has(sig, 'RandomList') ? RANDOM_NODE : '';
  return [
    PRELUDE,
    node,
    `SIG = json.loads(${JSON.stringify(JSON.stringify(sig))})`,
    `__lp_user = ${JSON.stringify(user)}`,
    `__lp_ref = ${JSON.stringify(ref)}`,
    stdin !== undefined ? `__lp_stdin = ${JSON.stringify(stdin)}` : '',
    DRIVER,
  ].join('\n');
}

// ---------------------------------------------------------------------------- starter code

const PY_TYPE: Record<string, string> = {
  int: 'int',
  long: 'int',
  uint32: 'int',
  double: 'float',
  bool: 'bool',
  string: 'str',
  char: 'str',
  'int[]': 'List[int]',
  'List<int>': 'List[int]',
  'double[]': 'List[float]',
  'char[]': 'List[str]',
  'string[]': 'List[str]',
  'List<string>': 'List[str]',
  'int[][]': 'List[List[int]]',
  'List<List<int>>': 'List[List[int]]',
  'char[][]': 'List[List[str]]',
  'List<List<string>>': 'List[List[str]]',
  ListNode: 'Optional[ListNode]',
  'ListNode[]': 'List[Optional[ListNode]]',
  CycleList: 'Optional[ListNode]',
  TreeNode: 'Optional[TreeNode]',
  TreeRef: "'TreeNode'",
  TreeVal: "'TreeNode'",
  RandomList: "'Optional[Node]'",
  Graph: "Optional['Node']",
  void: 'None',
};

const pyParams = (ps: { name: string; type: string }[]) => ps.map((p) => `, ${p.name}: ${PY_TYPE[p.type]}`).join('');

const PY_HEADERS: Record<string, string> = {
  ListNode: `# Definition for singly-linked list.
# class ListNode:
#     def __init__(self, val=0, next=None):
#         self.val = val
#         self.next = next
`,
  TreeNode: `# Definition for a binary tree node.
# class TreeNode:
#     def __init__(self, val=0, left=None, right=None):
#         self.val = val
#         self.left = left
#         self.right = right
`,
  Graph: `"""
# Definition for a Node.
class Node:
    def __init__(self, val = 0, neighbors = None):
        self.val = val
        self.neighbors = neighbors if neighbors is not None else []
"""
`,
  RandomList: `"""
# Definition for a Node.
class Node:
    def __init__(self, x: int, next: 'Node' = None, random: 'Node' = None):
        self.val = int(x)
        self.next = next
        self.random = random
"""
`,
};

export function headerComments(sig: Sig, table: Record<string, string>): string {
  const s = JSON.stringify(sig);
  let h = '';
  if (/"(ListNode|ListNode\[\]|CycleList)"/.test(s)) h += table.ListNode;
  if (/"(TreeNode|TreeRef|TreeVal)"/.test(s)) h += table.TreeNode;
  if (s.includes('"Graph"')) h += table.Graph;
  if (s.includes('"RandomList"')) h += table.RandomList;
  return h ? h + '\n' : '';
}

export function pythonStarter(sig: Sig): string {
  const head = headerComments(sig, PY_HEADERS);
  if (sig.kind === 'fn') {
    return `${head}class ${sig.cls ?? 'Solution'}:\n    def ${sig.fn}(self${pyParams(sig.params)}) -> ${PY_TYPE[sig.ret === 'void' ? 'void' : sig.ret]}:\n        \n`;
  }
  if (sig.kind === 'roundtrip') {
    const t = PY_TYPE[sig.encode.param.type];
    return `${head}class ${sig.cls}:\n    def ${sig.encode.name}(self, ${sig.encode.param.name}: ${t}) -> str:\n        \n\n    def ${sig.decode.name}(self, ${sig.decode.param.name}: str) -> ${t}:\n        \n`;
  }
  const methods = sig.methods
    .map((m) => `    def ${m.name}(self${pyParams(m.params)}) -> ${PY_TYPE[m.ret]}:\n        \n`)
    .join('\n');
  return `${head}class ${sig.cls}:\n\n    def __init__(self${pyParams(sig.ctor)}):\n        \n\n${methods}`;
}
