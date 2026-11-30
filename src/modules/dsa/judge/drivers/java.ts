// Java driver (single Main.java, JDK 17): runs a LeetCode-style Java solution on JSON-lines tests.
// Same protocol as drivers/python.ts. Used by Judge0 (browser) and the local mutation runner.

import type { JType, Param, Sig } from '../types.ts';
import { headerComments } from './python.ts';

const IMPORTS = `import java.util.*;
import java.util.function.*;
import java.util.stream.*;
import java.io.*;
import java.math.*;
`;

const NODES = `class ListNode { int val; ListNode next; ListNode() {} ListNode(int val) { this.val = val; } ListNode(int val, ListNode next) { this.val = val; this.next = next; } }
class TreeNode { int val; TreeNode left; TreeNode right; TreeNode() {} TreeNode(int val) { this.val = val; } TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; } }
`;

const GRAPH_NODE = `class Node { public int val; public List<Node> neighbors; public Node() { val = 0; neighbors = new ArrayList<Node>(); } public Node(int _val) { val = _val; neighbors = new ArrayList<Node>(); } public Node(int _val, ArrayList<Node> _neighbors) { val = _val; neighbors = _neighbors; } }
`;
const RANDOM_NODE = `class Node { int val; Node next; Node random; public Node(int val) { this.val = val; this.next = null; this.random = null; } }
`;

const LIB = String.raw`@SuppressWarnings("unchecked")
final class LPJson {
    final String s; int i;
    LPJson(String s) { this.s = s; }
    static Object parse(String s) { return new LPJson(s).val(); }
    void ws() { while (i < s.length() && s.charAt(i) <= ' ') i++; }
    Object val() {
        ws();
        char c = s.charAt(i);
        if (c == '[') {
            i++; List<Object> a = new ArrayList<>(); ws();
            if (s.charAt(i) == ']') { i++; return a; }
            for (;;) { a.add(val()); ws(); char d = s.charAt(i++); if (d == ']') return a; }
        }
        if (c == '"') return str();
        if (c == 't') { i += 4; return Boolean.TRUE; }
        if (c == 'f') { i += 5; return Boolean.FALSE; }
        if (c == 'n') { i += 4; return null; }
        int st = i; boolean fl = false;
        while (i < s.length() && "+-0123456789.eE".indexOf(s.charAt(i)) >= 0) { if ("eE.".indexOf(s.charAt(i)) >= 0) fl = true; i++; }
        String num = s.substring(st, i);
        return fl ? (Object) Double.parseDouble(num) : (Object) Long.parseLong(num);
    }
    String str() {
        StringBuilder b = new StringBuilder(); i++;
        for (;;) {
            char c = s.charAt(i++);
            if (c == '"') return b.toString();
            if (c != '\\') { b.append(c); continue; }
            char e = s.charAt(i++);
            switch (e) {
                case 'n': b.append('\n'); break; case 't': b.append('\t'); break; case 'r': b.append('\r'); break;
                case 'b': b.append('\b'); break; case 'f': b.append('\f'); break;
                case 'u': b.append((char) Integer.parseInt(s.substring(i, i + 4), 16)); i += 4; break;
                default: b.append(e);
            }
        }
    }
}

@SuppressWarnings("unchecked")
final class LPIn {
    static List<Object> A(Object o) { return (List<Object>) o; }
    static int I(Object o) { return ((Number) o).intValue(); }
    static long L(Object o) { return ((Number) o).longValue(); }
    static int U(Object o) { return (int) ((Number) o).longValue(); }
    static double D(Object o) { return ((Number) o).doubleValue(); }
    static boolean B(Object o) { return (Boolean) o; }
    static String S(Object o) { return (String) o; }
    static char C(Object o) { return ((String) o).charAt(0); }
    static int[] IA(Object o) { List<Object> a = A(o); int[] r = new int[a.size()]; for (int i = 0; i < r.length; i++) r[i] = I(a.get(i)); return r; }
    static double[] DA(Object o) { List<Object> a = A(o); double[] r = new double[a.size()]; for (int i = 0; i < r.length; i++) r[i] = D(a.get(i)); return r; }
    static char[] CA(Object o) { List<Object> a = A(o); char[] r = new char[a.size()]; for (int i = 0; i < r.length; i++) r[i] = C(a.get(i)); return r; }
    static String[] SA(Object o) { List<Object> a = A(o); String[] r = new String[a.size()]; for (int i = 0; i < r.length; i++) r[i] = S(a.get(i)); return r; }
    static List<Integer> IL(Object o) { List<Integer> r = new ArrayList<>(); for (Object x : A(o)) r.add(I(x)); return r; }
    static List<String> SL(Object o) { List<String> r = new ArrayList<>(); for (Object x : A(o)) r.add(S(x)); return r; }
    static int[][] IAA(Object o) { List<Object> a = A(o); int[][] r = new int[a.size()][]; for (int i = 0; i < r.length; i++) r[i] = IA(a.get(i)); return r; }
    static char[][] CAA(Object o) { List<Object> a = A(o); char[][] r = new char[a.size()][]; for (int i = 0; i < r.length; i++) r[i] = CA(a.get(i)); return r; }
    static List<List<Integer>> ILL(Object o) { List<List<Integer>> r = new ArrayList<>(); for (Object x : A(o)) r.add(IL(x)); return r; }
    static List<List<String>> SLL(Object o) { List<List<String>> r = new ArrayList<>(); for (Object x : A(o)) r.add(SL(x)); return r; }
    static ListNode LN(Object o) { ListNode d = new ListNode(0), c = d; for (Object x : A(o)) { c.next = new ListNode(I(x)); c = c.next; } return d.next; }
    static ListNode[] LNA(Object o) { List<Object> a = A(o); ListNode[] r = new ListNode[a.size()]; for (int i = 0; i < r.length; i++) r[i] = LN(a.get(i)); return r; }
    static ListNode CYC(Object o) {
        List<Object> a = A(o); ListNode h = LN(a.get(0)); int pos = I(a.get(1));
        if (h != null && pos >= 0) { List<ListNode> ns = new ArrayList<>(); for (ListNode c = h; c != null; c = c.next) ns.add(c); ns.get(ns.size() - 1).next = ns.get(pos); }
        return h;
    }
    static TreeNode TN(Object o) {
        List<Object> a = A(o);
        if (a.isEmpty() || a.get(0) == null) return null;
        TreeNode root = new TreeNode(I(a.get(0))); ArrayDeque<TreeNode> q = new ArrayDeque<>(); q.add(root); int i = 1;
        while (!q.isEmpty() && i < a.size()) {
            TreeNode n = q.poll();
            if (i < a.size() && a.get(i) != null) { n.left = new TreeNode(I(a.get(i))); q.add(n.left); } i++;
            if (i < a.size() && a.get(i) != null) { n.right = new TreeNode(I(a.get(i))); q.add(n.right); } i++;
        }
        return root;
    }
    static TreeNode FIND(TreeNode root, Object v) {
        int x = I(v); ArrayDeque<TreeNode> st = new ArrayDeque<>(); if (root != null) st.push(root);
        while (!st.isEmpty()) { TreeNode n = st.pop(); if (n.val == x) return n; if (n.left != null) st.push(n.left); if (n.right != null) st.push(n.right); }
        return null;
    }
}

final class LPOut {
    static String q(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c == '\n') b.append("\\n");
            else if (c == '\r') b.append("\\r");
            else if (c == '\t') b.append("\\t");
            else if (c < 0x20) b.append(String.format("\\u%04x", (int) c));
            else b.append(c);
        }
        return b.append('"').toString();
    }
    static void num(StringBuilder b, double d) {
        if (Double.isNaN(d) || Double.isInfinite(d)) throw new ArithmeticException("returned " + d);
        if (d == Math.rint(d) && Math.abs(d) < 1e15) b.append((long) d).append(".0"); else b.append(d);
    }
    static void ser(StringBuilder b, Object x) {
        if (x == null) { b.append("null"); return; }
        if (x instanceof Integer || x instanceof Long || x instanceof Short || x instanceof Byte) { b.append(x); return; }
        if (x instanceof Double || x instanceof Float) { num(b, ((Number) x).doubleValue()); return; }
        if (x instanceof Boolean) { b.append(x); return; }
        if (x instanceof String) { b.append(q((String) x)); return; }
        if (x instanceof Character) { b.append(q(String.valueOf(x))); return; }
        if (x instanceof int[]) { int[] a = (int[]) x; b.append('['); for (int i = 0; i < a.length; i++) { if (i > 0) b.append(','); b.append(a[i]); } b.append(']'); return; }
        if (x instanceof long[]) { long[] a = (long[]) x; b.append('['); for (int i = 0; i < a.length; i++) { if (i > 0) b.append(','); b.append(a[i]); } b.append(']'); return; }
        if (x instanceof double[]) { double[] a = (double[]) x; b.append('['); for (int i = 0; i < a.length; i++) { if (i > 0) b.append(','); num(b, a[i]); } b.append(']'); return; }
        if (x instanceof char[]) { char[] a = (char[]) x; b.append('['); for (int i = 0; i < a.length; i++) { if (i > 0) b.append(','); b.append(q(String.valueOf(a[i]))); } b.append(']'); return; }
        if (x instanceof boolean[]) { boolean[] a = (boolean[]) x; b.append('['); for (int i = 0; i < a.length; i++) { if (i > 0) b.append(','); b.append(a[i]); } b.append(']'); return; }
        if (x instanceof Object[]) { Object[] a = (Object[]) x; b.append('['); for (int i = 0; i < a.length; i++) { if (i > 0) b.append(','); ser(b, a[i]); } b.append(']'); return; }
        if (x instanceof Collection) { b.append('['); boolean f = true; for (Object y : (Collection<?>) x) { if (!f) b.append(','); f = false; ser(b, y); } b.append(']'); return; }
        if (x instanceof ListNode) {
            b.append('['); int n = 0;
            for (ListNode c = (ListNode) x; c != null; c = c.next) { if (n > 0) b.append(','); b.append(c.val); if (++n > 2000000) throw new IllegalStateException("returned list has a cycle"); }
            b.append(']'); return;
        }
        if (x instanceof TreeNode) {
            List<String> out = new ArrayList<>(); ArrayList<TreeNode> q = new ArrayList<>(); q.add((TreeNode) x);
            for (int h = 0; h < q.size(); h++) {
                TreeNode n = q.get(h);
                if (n == null) { out.add("null"); continue; }
                out.add(String.valueOf(n.val)); q.add(n.left); q.add(n.right);
                if (q.size() > 4000000) throw new IllegalStateException("returned tree has a cycle");
            }
            int k = out.size(); while (k > 0 && out.get(k - 1).equals("null")) k--;
            b.append('[').append(String.join(",", out.subList(0, k))).append(']'); return;
        }
        throw new IllegalArgumentException("cannot serialize " + x.getClass().getSimpleName());
    }
    static String s(Object x) { StringBuilder b = new StringBuilder(); ser(b, x); return b.toString(); }
    static String U(int x) { return Long.toString(Integer.toUnsignedLong(x)); }
    static String TV(TreeNode n) { return n == null ? "null" : String.valueOf(n.val); }
}
`;

const GRAPH_LIB = String.raw`
final class LPNode {
    static Set<Node> ORIG = Collections.newSetFromMap(new IdentityHashMap<>());
    static Node GRAPH(Object o) {
        List<Object> a = LPIn.A(o); Node[] ns = new Node[a.size()];
        for (int i = 0; i < ns.length; i++) { ns[i] = new Node(i + 1); ORIG.add(ns[i]); }
        for (int i = 0; i < ns.length; i++) for (Object j : LPIn.A(a.get(i))) ns[i].neighbors.add(ns[LPIn.I(j) - 1]);
        return ns.length == 0 ? null : ns[0];
    }
    static String SG(Node x) {
        if (x == null) return "[]";
        Map<Integer, Node> byVal = new TreeMap<>(); Set<Node> seen = Collections.newSetFromMap(new IdentityHashMap<>());
        ArrayDeque<Node> st = new ArrayDeque<>(); st.push(x); seen.add(x);
        while (!st.isEmpty()) {
            Node n = st.pop();
            if (ORIG.contains(n)) throw new IllegalStateException("returned an original node: the graph must be a deep copy");
            if (byVal.put(n.val, n) != null) throw new IllegalStateException("two cloned nodes share value " + n.val);
            for (Node m : n.neighbors) if (seen.add(m)) st.push(m);
        }
        StringBuilder b = new StringBuilder("["); int k = 1;
        for (Map.Entry<Integer, Node> e : byVal.entrySet()) {
            if (e.getKey() != k++) throw new IllegalStateException("cloned node values are not 1..n");
            if (k > 2) b.append(',');
            b.append('['); boolean f = true; for (Node m : e.getValue().neighbors) { if (!f) b.append(','); f = false; b.append(m.val); } b.append(']');
        }
        return b.append(']').toString();
    }
}
`;

const RANDOM_LIB = String.raw`
final class LPNode {
    static Set<Node> ORIG = Collections.newSetFromMap(new IdentityHashMap<>());
    static Node RL(Object o) {
        List<Object> a = LPIn.A(o); Node[] ns = new Node[a.size()];
        for (int i = 0; i < ns.length; i++) { ns[i] = new Node(LPIn.I(LPIn.A(a.get(i)).get(0))); ORIG.add(ns[i]); }
        for (int i = 0; i < ns.length; i++) { if (i + 1 < ns.length) ns[i].next = ns[i + 1]; Object r = LPIn.A(a.get(i)).get(1); if (r != null) ns[i].random = ns[LPIn.I(r)]; }
        return ns.length == 0 ? null : ns[0];
    }
    static String SR(Node x) {
        IdentityHashMap<Node, Integer> idx = new IdentityHashMap<>(); List<Node> ns = new ArrayList<>();
        for (Node c = x; c != null; c = c.next) {
            if (ORIG.contains(c)) throw new IllegalStateException("returned an original node: the list must be a deep copy");
            if (idx.containsKey(c) || ns.size() > 2000000) throw new IllegalStateException("returned list has a cycle");
            idx.put(c, ns.size()); ns.add(c);
        }
        StringBuilder b = new StringBuilder("[");
        for (int i = 0; i < ns.size(); i++) {
            Node n = ns.get(i); if (i > 0) b.append(',');
            if (n.random != null && !idx.containsKey(n.random)) throw new IllegalStateException("random pointer leaves the copied list");
            b.append('[').append(n.val).append(',').append(n.random == null ? "null" : String.valueOf(idx.get(n.random))).append(']');
        }
        return b.append(']').toString();
    }
}
`;

const MAIN = String.raw`
public class Main {
    static PrintStream OUT;
    static final int USER_FROM = __USER_FROM__, USER_TO = __USER_TO__;
    static void emit(String s) { OUT.print("\n@@J " + s + "\n"); OUT.flush(); }
    static String err(Throwable e) {
        String m = e instanceof StackOverflowError ? "StackOverflowError (recursion too deep)" : e instanceof OutOfMemoryError ? "OutOfMemoryError" : e.getClass().getSimpleName() + (e.getMessage() != null ? ": " + e.getMessage() : "");
        for (StackTraceElement f : e.getStackTrace())
            if ("Main.java".equals(f.getFileName()) && f.getLineNumber() >= USER_FROM && f.getLineNumber() <= USER_TO) { m += " (line " + (f.getLineNumber() - USER_FROM + 1) + ")"; break; }
        return m;
    }
    public static void main(String[] args) throws Exception {
        OUT = new PrintStream(new FileOutputStream(FileDescriptor.out), true, "UTF-8");
        Thread th = new Thread(null, () -> {
            try { run(); } catch (Throwable e) { emit("{\"e\":" + LPOut.q("driver error: " + e) + ",\"fatal\":1}"); }
        }, "lp", 1L << 29);
        th.start(); th.join();
        OUT.flush();
        System.exit(0);
    }
    @SuppressWarnings("unchecked")
    static void run() throws Exception {
        BufferedReader br = new BufferedReader(new InputStreamReader(System.in, "UTF-8"), 1 << 16);
        ByteArrayOutputStream cap = new ByteArrayOutputStream();
        System.setOut(new PrintStream(cap, true, "UTF-8"));
        String line;
        while ((line = br.readLine()) != null) {
            if (line.isBlank()) continue;
            List<Object> a = (List<Object>) LPJson.parse(line);
            StringBuilder d = new StringBuilder("{");
            if (LPIn.I(a.get(0)) == 1 && HAS_REF) {
                long[] ns = new long[1];
                try { callRef(a, ns); d.append("\"r\":").append(ns[0] / 1e6).append(','); emit("{\"ref\":" + ns[0] / 1e6 + "}"); }
                catch (Throwable e) { d.append("\"re\":").append(LPOut.q(err(e))).append(','); emit("{\"ref\":-1}"); }
            }
            cap.reset();
            try { long[] ns = new long[1]; String o = callUser(a, ns); d.append("\"o\":").append(o).append(",\"t\":").append(ns[0] / 1e6); }
            catch (Throwable e) { d.append("\"e\":").append(LPOut.q(err(e))); }
            System.out.flush();
            String so = cap.toString("UTF-8");
            if (!so.isEmpty()) d.append(",\"so\":").append(LPOut.q(so.length() > 2000 ? so.substring(0, 2000) : so));
            emit(d.append('}').toString());
        }
    }
`;

/** Java type of a value (for declarations of converted params). */
const JAVA_TYPE: Record<JType, string> = {
  int: 'int',
  long: 'long',
  uint32: 'int',
  double: 'double',
  bool: 'boolean',
  string: 'String',
  char: 'char',
  'int[]': 'int[]',
  'List<int>': 'List<Integer>',
  'double[]': 'double[]',
  'char[]': 'char[]',
  'int[][]': 'int[][]',
  'List<List<int>>': 'List<List<Integer>>',
  'char[][]': 'char[][]',
  'string[]': 'String[]',
  'List<string>': 'List<String>',
  'List<List<string>>': 'List<List<String>>',
  ListNode: 'ListNode',
  TreeNode: 'TreeNode',
  'ListNode[]': 'ListNode[]',
  CycleList: 'ListNode',
  RandomList: 'Node',
  Graph: 'Node',
  TreeRef: 'TreeNode',
  TreeVal: 'TreeNode',
  void: 'void',
};

const CONV: Partial<Record<JType, string>> = {
  int: 'LPIn.I',
  long: 'LPIn.L',
  uint32: 'LPIn.U',
  double: 'LPIn.D',
  bool: 'LPIn.B',
  string: 'LPIn.S',
  char: 'LPIn.C',
  'int[]': 'LPIn.IA',
  'List<int>': 'LPIn.IL',
  'double[]': 'LPIn.DA',
  'char[]': 'LPIn.CA',
  'int[][]': 'LPIn.IAA',
  'List<List<int>>': 'LPIn.ILL',
  'char[][]': 'LPIn.CAA',
  'string[]': 'LPIn.SA',
  'List<string>': 'LPIn.SL',
  'List<List<string>>': 'LPIn.SLL',
  ListNode: 'LPIn.LN',
  TreeNode: 'LPIn.TN',
  'ListNode[]': 'LPIn.LNA',
  CycleList: 'LPIn.CYC',
  RandomList: 'LPNode.RL',
  Graph: 'LPNode.GRAPH',
};

function serExpr(t: JType, v: string): string {
  if (t === 'uint32') return `LPOut.U(${v})`;
  if (t === 'TreeVal') return `LPOut.TV(${v})`;
  if (t === 'Graph') return `LPNode.SG(${v})`;
  if (t === 'RandomList') return `LPNode.SR(${v})`;
  if (t === 'void') return '"null"';
  if (t === 'ListNode' || t === 'TreeNode') return `(${v} == null ? "[]" : LPOut.s(${v}))`;
  return `LPOut.s(${v})`;
}

/** Converted param declarations; returns code + var names. `src(i)` = JSON expression for param i. */
function convParams(ps: Param[], src: (i: number) => string, pre: string): { code: string; names: string[] } {
  let code = '';
  let tree = '';
  const names = ps.map((p, i) => {
    const n = `${pre}${i}`;
    if (p.type === 'TreeRef') code += `        TreeNode ${n} = LPIn.FIND(${tree || 'null'}, ${src(i)});\n`;
    else {
      code += `        ${JAVA_TYPE[p.type]} ${n} = ${CONV[p.type]}(${src(i)});\n`;
      if (p.type === 'TreeNode' && !tree) tree = n;
    }
    return n;
  });
  return { code, names };
}

function caller(sig: Sig, name: string, rename: (c: string) => string): string {
  let body = '';
  if (sig.kind === 'fn') {
    const { code, names } = convParams(sig.params, (i) => `a.get(${i + 1})`, 'p');
    const cls = rename(sig.cls ?? 'Solution');
    body += code;
    body += `        ${cls} obj = new ${cls}();\n        long t0 = System.nanoTime();\n`;
    const call = `obj.${sig.fn}(${names.join(', ')})`;
    if (sig.ret === 'void') {
      body += `        ${call};\n        ns[0] = System.nanoTime() - t0;\n        return ${serExpr(sig.params[sig.inplace ?? 0].type, names[sig.inplace ?? 0])};\n`;
    } else body += `        var r = ${call};\n        ns[0] = System.nanoTime() - t0;\n        return ${serExpr(sig.ret, 'r')};\n`;
  } else if (sig.kind === 'roundtrip') {
    const cls = rename(sig.cls);
    const t = sig.encode.param.type;
    body += `        ${JAVA_TYPE[t]} x = ${CONV[t]}(a.get(1));\n        ${cls} obj = new ${cls}();\n        long t0 = System.nanoTime();\n`;
    body += `        String enc = obj.${sig.encode.name}(x);\n        var r = obj.${sig.decode.name}(enc);\n        ns[0] = System.nanoTime() - t0;\n        return ${serExpr(t, 'r')};\n`;
  } else {
    const cls = rename(sig.cls);
    body += `        List<Object> ops = LPIn.A(a.get(1)), args = LPIn.A(a.get(2));\n        StringBuilder b = new StringBuilder("[null");\n`;
    const ctor = convParams(sig.ctor, (i) => `LPIn.A(args.get(0)).get(${i})`, 'c');
    body += ctor.code.replace(/^ {8}/gm, '        ');
    body += `        long t0 = System.nanoTime();\n        ${cls} obj = new ${cls}(${ctor.names.join(', ')});\n        long tot = System.nanoTime() - t0;\n`;
    body += `        for (int k = 1; k < ops.size(); k++) {\n            List<Object> av = LPIn.A(args.get(k));\n            b.append(',');\n            switch (LPIn.S(ops.get(k))) {\n`;
    for (const m of sig.methods) {
      const cv = convParams(m.params, (i) => `av.get(${i})`, 'm');
      body += `                case ${JSON.stringify(m.name)}: {\n${cv.code.replace(/^ {8}/gm, '                    ')}`;
      const call = `obj.${m.name}(${cv.names.join(', ')})`;
      if (m.ret === 'void') body += `                    t0 = System.nanoTime(); ${call}; tot += System.nanoTime() - t0;\n                    b.append("null"); break;\n                }\n`;
      else body += `                    t0 = System.nanoTime(); var r = ${call}; tot += System.nanoTime() - t0;\n                    b.append(${serExpr(m.ret, 'r')}); break;\n                }\n`;
    }
    body += `                default: throw new IllegalArgumentException("unknown operation " + ops.get(k));\n            }\n        }\n        ns[0] = tot;\n        return b.append(']').toString();\n`;
  }
  return `    static String ${name}(List<Object> a, long[] ns) {\n${body}    }\n`;
}

/** Class names declared in a Java snippet. */
function declaredClasses(src: string): string[] {
  return [...new Set([...src.matchAll(/\b(?:class|interface|enum|record)\s+([A-Z]\w*)/g)].map((m) => m[1]))];
}

/** The class the signature instantiates. */
export function sigClass(sig: Sig): string {
  return sig.kind === 'fn' ? (sig.cls ?? 'Solution') : sig.cls;
}

/** Ensure the snippet declares the signature class at top level (lang packs may be bare class bodies). */
function wrapClass(src: string, sig: Sig): string {
  const cls = sigClass(sig);
  if (new RegExp(`^\\s*(?:public\\s+|final\\s+)*class\\s+${cls}\\b`, 'm').test(src)) return src;
  return `class ${cls} {\n${src}\n}`;
}

/** Hoist `import` lines, drop `public` from top-level classes (only Main may be public). */
function tidyUser(src: string): { imports: string; body: string } {
  const imports: string[] = [];
  const body = src
    .split('\n')
    .map((l) => {
      if (/^\s*import\s+[\w.*]+\s*;\s*$/.test(l)) {
        imports.push(l.trim());
        return '';
      }
      if (/^\s*package\s+[\w.]+\s*;\s*$/.test(l)) return '';
      return l.replace(/^public\s+((?:final\s+|abstract\s+)*class\b)/, '$1');
    })
    .join('\n');
  return { imports: imports.join('\n'), body };
}

export interface JavaProgram {
  source: string;
  /** 1-based line where the user's code starts in Main.java. */
  userFrom: number;
  userTo: number;
}

/** Full Main.java. `ref` (a reference solution, wrapped and renamed Ref_*) enables relative timing. */
export function javaProgram(sig: Sig, user: string, ref: string, wrapRef = true): JavaProgram {
  const u = tidyUser(user);
  const s = JSON.stringify(sig);
  const node = s.includes('"Graph"') ? GRAPH_NODE + GRAPH_LIB : s.includes('"RandomList"') ? RANDOM_NODE + RANDOM_LIB : '';
  let refSrc = '';
  if (ref) {
    const r = tidyUser(wrapRef ? wrapClass(ref, sig) : ref);
    refSrc = r.body;
    for (const c of declaredClasses(refSrc)) refSrc = refSrc.replace(new RegExp(`\\b${c}\\b`, 'g'), `Ref_${c}`);
  }
  const head = IMPORTS + (u.imports ? u.imports + '\n' : '') + NODES + node + LIB + '\n';
  const userFrom = head.split('\n').length;
  const userTo = userFrom + u.body.split('\n').length - 1;
  const tail =
    '\n' +
    refSrc +
    '\n' +
    MAIN.replace('__USER_FROM__', String(userFrom)).replace('__USER_TO__', String(userTo)) +
    `    static final boolean HAS_REF = ${ref ? 'true' : 'false'};\n` +
    caller(sig, 'callUser', (c) => c) +
    (ref ? caller(sig, 'callRef', (c) => `Ref_${c}`) : '    static String callRef(List<Object> a, long[] ns) { return null; }\n') +
    '}\n';
  return { source: head + u.body + tail, userFrom, userTo };
}

/** Bare lang-pack snippet → a user-style program body (class Solution { … } or the design class). */
export function javaRefAsUser(sig: Sig, ref: string): string {
  return wrapClass(ref, sig);
}

// ---------------------------------------------------------------------------- starter code

const J_HEADERS: Record<string, string> = {
  ListNode: `/**
 * Definition for singly-linked list.
 * public class ListNode {
 *     int val;
 *     ListNode next;
 *     ListNode() {}
 *     ListNode(int val) { this.val = val; }
 *     ListNode(int val, ListNode next) { this.val = val; this.next = next; }
 * }
 */
`,
  TreeNode: `/**
 * Definition for a binary tree node.
 * public class TreeNode {
 *     int val;
 *     TreeNode left;
 *     TreeNode right;
 *     TreeNode() {}
 *     TreeNode(int val) { this.val = val; }
 *     TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
 * }
 */
`,
  Graph: `/*
// Definition for a Node.
class Node {
    public int val;
    public List<Node> neighbors;
    public Node() { val = 0; neighbors = new ArrayList<Node>(); }
    public Node(int _val) { val = _val; neighbors = new ArrayList<Node>(); }
    public Node(int _val, ArrayList<Node> _neighbors) { val = _val; neighbors = _neighbors; }
}
*/
`,
  RandomList: `/*
// Definition for a Node.
class Node {
    int val;
    Node next;
    Node random;

    public Node(int val) {
        this.val = val;
        this.next = null;
        this.random = null;
    }
}
*/
`,
};

const jp = (ps: Param[]) => ps.map((p) => `${JAVA_TYPE[p.type]} ${p.name}`).join(', ');
const jdefault = (t: JType) =>
  t === 'void' ? '' : ['int', 'long', 'uint32', 'char'].includes(t) ? ' return 0;' : t === 'double' ? ' return 0.0;' : t === 'bool' ? ' return false;' : ' return null;';

export function javaStarter(sig: Sig): string {
  const head = headerComments(sig, J_HEADERS);
  if (sig.kind === 'fn') {
    return `${head}class ${sig.cls ?? 'Solution'} {\n    public ${JAVA_TYPE[sig.ret]} ${sig.fn}(${jp(sig.params)}) {\n        \n    }\n}\n`;
  }
  if (sig.kind === 'roundtrip') {
    const t = JAVA_TYPE[sig.encode.param.type];
    return `${head}public class ${sig.cls} {\n\n    public String ${sig.encode.name}(${t} ${sig.encode.param.name}) {\n        \n    }\n\n    public ${t} ${sig.decode.name}(String ${sig.decode.param.name}) {\n        \n    }\n}\n`;
  }
  const methods = sig.methods.map((m) => `    public ${JAVA_TYPE[m.ret]} ${m.name}(${jp(m.params)}) {\n        \n    }\n`).join('\n');
  return `${head}class ${sig.cls} {\n\n    public ${sig.cls}(${jp(sig.ctor)}) {\n        \n    }\n\n${methods}}\n`;
}

export { jdefault as _javaDefault };
