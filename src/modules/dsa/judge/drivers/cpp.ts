// C++ driver (single main.cpp, C++17): runs a LeetCode-style C++ solution on JSON-lines tests.
// Same protocol as drivers/python.ts. Used by Judge0 (browser) and the local mutation runner.

import type { JType, Param, Sig } from '../types.ts';
import { headerComments } from './python.ts';
import { sigClass } from './java.ts';

const HEAD = `#include <algorithm>
#include <array>
#include <bitset>
#include <chrono>
#include <climits>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <deque>
#include <exception>
#include <functional>
#include <iostream>
#include <iterator>
#include <list>
#include <map>
#include <memory>
#include <numeric>
#include <queue>
#include <set>
#include <sstream>
#include <stack>
#include <stdexcept>
#include <string>
#include <tuple>
#include <unordered_map>
#include <unordered_set>
#include <utility>
#include <vector>
#include <pthread.h>
using namespace std;

struct ListNode { int val; ListNode *next; ListNode() : val(0), next(nullptr) {} ListNode(int x) : val(x), next(nullptr) {} ListNode(int x, ListNode *next) : val(x), next(next) {} };
struct TreeNode { int val; TreeNode *left; TreeNode *right; TreeNode() : val(0), left(nullptr), right(nullptr) {} TreeNode(int x) : val(x), left(nullptr), right(nullptr) {} TreeNode(int x, TreeNode *left, TreeNode *right) : val(x), left(left), right(right) {} };
`;

const GRAPH_NODE = `class Node { public: int val; vector<Node*> neighbors; Node() { val = 0; neighbors = vector<Node*>(); } Node(int _val) { val = _val; neighbors = vector<Node*>(); } Node(int _val, vector<Node*> _neighbors) { val = _val; neighbors = _neighbors; } };
`;
const RANDOM_NODE = `class Node { public: int val; Node* next; Node* random; Node(int _val) { val = _val; next = NULL; random = NULL; } };
`;

const LIB = String.raw`
namespace lp {
struct J { int t = 0; long long i = 0; double d = 0; bool b = false; string s; vector<J> a; }; // t: 0 null 1 int 2 dbl 3 bool 4 str 5 arr
struct P {
    const string& s; size_t i = 0;
    P(const string& s) : s(s) {}
    void ws() { while (i < s.size() && (unsigned char)s[i] <= ' ') i++; }
    static void utf8(string& o, unsigned c) {
        if (c < 0x80) o += (char)c;
        else if (c < 0x800) { o += (char)(0xC0 | (c >> 6)); o += (char)(0x80 | (c & 63)); }
        else { o += (char)(0xE0 | (c >> 12)); o += (char)(0x80 | ((c >> 6) & 63)); o += (char)(0x80 | (c & 63)); }
    }
    J val() {
        ws(); J v; char c = s[i];
        if (c == '[') { v.t = 5; i++; ws(); if (s[i] == ']') { i++; return v; } for (;;) { v.a.push_back(val()); ws(); if (s[i++] == ']') return v; } }
        if (c == '"') {
            v.t = 4; i++;
            for (;;) {
                char d = s[i++];
                if (d == '"') return v;
                if (d != '\\') { v.s += d; continue; }
                char e = s[i++];
                if (e == 'n') v.s += '\n'; else if (e == 't') v.s += '\t'; else if (e == 'r') v.s += '\r';
                else if (e == 'b') v.s += '\b'; else if (e == 'f') v.s += '\f';
                else if (e == 'u') { utf8(v.s, (unsigned)stoul(s.substr(i, 4), nullptr, 16)); i += 4; }
                else v.s += e;
            }
        }
        if (c == 't') { v.t = 3; v.b = true; i += 4; return v; }
        if (c == 'f') { v.t = 3; i += 5; return v; }
        if (c == 'n') { i += 4; return v; }
        size_t st = i; bool fl = false;
        while (i < s.size() && strchr("+-0123456789.eE", s[i])) { if (strchr(".eE", s[i])) fl = true; i++; }
        string num = s.substr(st, i - st);
        if (fl) { v.t = 2; v.d = stod(num); } else { v.t = 1; v.i = stoll(num); v.d = (double)v.i; }
        return v;
    }
};

inline void from(const J& j, int& x) { x = (int)j.i; }
inline void from(const J& j, long long& x) { x = j.i; }
inline void from(const J& j, long& x) { x = (long)j.i; }
inline void from(const J& j, unsigned& x) { x = (unsigned)j.i; }
inline void from(const J& j, double& x) { x = j.t == 1 ? (double)j.i : j.d; }
inline void from(const J& j, bool& x) { x = j.b; }
inline void from(const J& j, string& x) { x = j.s; }
inline void from(const J& j, char& x) { x = j.s.empty() ? '\0' : j.s[0]; }
inline void from(const J& j, ListNode*& x) {
    ListNode d(0); ListNode* c = &d;
    for (auto& y : j.a) { c->next = new ListNode((int)y.i); c = c->next; }
    x = d.next;
}
inline void from(const J& j, TreeNode*& x) {
    if (j.a.empty() || j.a[0].t == 0) { x = nullptr; return; }
    x = new TreeNode((int)j.a[0].i); vector<TreeNode*> q{x}; size_t h = 0, i = 1;
    while (h < q.size() && i < j.a.size()) {
        TreeNode* n = q[h++];
        if (i < j.a.size() && j.a[i].t != 0) { n->left = new TreeNode((int)j.a[i].i); q.push_back(n->left); } i++;
        if (i < j.a.size() && j.a[i].t != 0) { n->right = new TreeNode((int)j.a[i].i); q.push_back(n->right); } i++;
    }
}
template <class T> void from(const J& j, vector<T>& x) { x.clear(); x.reserve(j.a.size()); for (auto& y : j.a) { T v{}; from(y, v); x.push_back(std::move(v)); } }

inline ListNode* cyc(const J& j) {
    ListNode* h; from(j.a[0], h); long long pos = j.a[1].i;
    if (h && pos >= 0) { vector<ListNode*> ns; for (ListNode* c = h; c; c = c->next) ns.push_back(c); ns.back()->next = ns[pos]; }
    return h;
}
inline TreeNode* find(TreeNode* root, const J& v) {
    vector<TreeNode*> st; if (root) st.push_back(root);
    while (!st.empty()) { TreeNode* n = st.back(); st.pop_back(); if (n->val == (int)v.i) return n; if (n->left) st.push_back(n->left); if (n->right) st.push_back(n->right); }
    return nullptr;
}

inline string q(const string& s) {
    string o = "\"";
    for (unsigned char c : s) {
        if (c == '"' || c == '\\') { o += '\\'; o += (char)c; }
        else if (c == '\n') o += "\\n"; else if (c == '\r') o += "\\r"; else if (c == '\t') o += "\\t";
        else if (c < 0x20) { char b[8]; snprintf(b, sizeof b, "\\u%04x", c); o += b; }
        else o += (char)c;
    }
    return o + "\"";
}
inline void ser(string& o, int x) { o += to_string(x); }
inline void ser(string& o, long x) { o += to_string(x); }
inline void ser(string& o, long long x) { o += to_string(x); }
inline void ser(string& o, unsigned x) { o += to_string(x); }
inline void ser(string& o, unsigned long x) { o += to_string(x); }
inline void ser(string& o, unsigned long long x) { o += to_string(x); }
inline void ser(string& o, double x) {
    if (std::isnan(x) || std::isinf(x)) throw runtime_error("returned a non-finite number");
    char b[40]; snprintf(b, sizeof b, "%.17g", x); o += b;
}
inline void ser(string& o, float x) { ser(o, (double)x); }
inline void ser(string& o, bool x) { o += x ? "true" : "false"; }
inline void ser(string& o, char x) { o += q(string(1, x)); }
inline void ser(string& o, const string& x) { o += q(x); }
inline void ser(string& o, const char* x) { o += q(x); }
inline void ser(string& o, ListNode* x) {
    o += '['; size_t n = 0;
    for (ListNode* c = x; c; c = c->next) { if (n) o += ','; o += to_string(c->val); if (++n > 2000000) throw runtime_error("returned list has a cycle"); }
    o += ']';
}
inline void ser(string& o, TreeNode* x) {
    vector<TreeNode*> q{x}; vector<string> out;
    for (size_t h = 0; h < q.size(); h++) {
        TreeNode* n = q[h];
        if (!n) { out.push_back("null"); continue; }
        out.push_back(to_string(n->val)); q.push_back(n->left); q.push_back(n->right);
        if (q.size() > 4000000) throw runtime_error("returned tree has a cycle");
    }
    while (!out.empty() && out.back() == "null") out.pop_back();
    o += '['; for (size_t i = 0; i < out.size(); i++) { if (i) o += ','; o += out[i]; } o += ']';
}
template <class T> void ser(string& o, const vector<T>& v) { o += '['; bool f = true; for (const auto& y : v) { if (!f) o += ','; f = false; ser(o, (T)y); } o += ']'; }
template <class T> void ser(string& o, const deque<T>& v) { o += '['; bool f = true; for (const auto& y : v) { if (!f) o += ','; f = false; ser(o, y); } o += ']'; }
template <class T> string S(const T& x) { string o; ser(o, x); return o; }
inline string TV(TreeNode* n) { return n ? to_string(n->val) : string("null"); }
inline string U(unsigned long long x) { if (x > 0xFFFFFFFFull) throw runtime_error("expected an unsigned 32-bit value"); return to_string(x); }
} // namespace lp
`;

const GRAPH_LIB = String.raw`
namespace lp {
unordered_set<Node*> ORIG;
inline void from(const J& j, Node*& x) {
    vector<Node*> ns; for (size_t i = 0; i < j.a.size(); i++) { ns.push_back(new Node((int)i + 1)); ORIG.insert(ns.back()); }
    for (size_t i = 0; i < j.a.size(); i++) for (auto& k : j.a[i].a) ns[i]->neighbors.push_back(ns[k.i - 1]);
    x = ns.empty() ? nullptr : ns[0];
}
inline string SG(Node* x) {
    if (!x) return "[]";
    map<int, Node*> byVal; unordered_set<Node*> seen{x}; vector<Node*> st{x};
    while (!st.empty()) {
        Node* n = st.back(); st.pop_back();
        if (ORIG.count(n)) throw runtime_error("returned an original node: the graph must be a deep copy");
        if (!byVal.emplace(n->val, n).second) throw runtime_error("two cloned nodes share value " + to_string(n->val));
        for (Node* m : n->neighbors) if (seen.insert(m).second) st.push_back(m);
    }
    string o = "["; int k = 1;
    for (auto& [v, n] : byVal) {
        if (v != k++) throw runtime_error("cloned node values are not 1..n");
        if (k > 2) o += ',';
        o += '['; for (size_t i = 0; i < n->neighbors.size(); i++) { if (i) o += ','; o += to_string(n->neighbors[i]->val); } o += ']';
    }
    return o + "]";
}
} // namespace lp
`;

const RANDOM_LIB = String.raw`
namespace lp {
unordered_set<Node*> ORIG;
inline void from(const J& j, Node*& x) {
    vector<Node*> ns; for (auto& p : j.a) { ns.push_back(new Node((int)p.a[0].i)); ORIG.insert(ns.back()); }
    for (size_t i = 0; i < ns.size(); i++) { if (i + 1 < ns.size()) ns[i]->next = ns[i + 1]; if (j.a[i].a[1].t != 0) ns[i]->random = ns[j.a[i].a[1].i]; }
    x = ns.empty() ? nullptr : ns[0];
}
inline string SR(Node* x) {
    unordered_map<Node*, int> idx; vector<Node*> ns;
    for (Node* c = x; c; c = c->next) {
        if (ORIG.count(c)) throw runtime_error("returned an original node: the list must be a deep copy");
        if (idx.count(c) || ns.size() > 2000000) throw runtime_error("returned list has a cycle");
        idx[c] = (int)ns.size(); ns.push_back(c);
    }
    string o = "[";
    for (size_t i = 0; i < ns.size(); i++) {
        if (i) o += ',';
        Node* r = ns[i]->random;
        if (r && !idx.count(r)) throw runtime_error("random pointer leaves the copied list");
        o += "[" + to_string(ns[i]->val) + "," + (r ? to_string(idx[r]) : string("null")) + "]";
    }
    return o + "]";
}
} // namespace lp
`;

const MAIN = String.raw`
namespace lp {
using clk = chrono::steady_clock;
inline double ms(clk::time_point a) { return chrono::duration<double, milli>(clk::now() - a).count(); }
inline void emit(const string& s) { string o = "\n@@J " + s + "\n"; fwrite(o.data(), 1, o.size(), stdout); fflush(stdout); }
__CALLERS__
void* run(void*) {
    string line;
    stringstream cap;
    while (getline(cin, line)) {
        if (line.find_first_not_of(" \t\r") == string::npos) continue;
        P p(line); J a = p.val();
        string d = "{";
        if (a.a[0].i == 1 && HAS_REF) {
            double t = 0;
            try { callRef(a.a, t); d += "\"r\":" + to_string(t) + ","; emit("{\"ref\":" + to_string(t) + "}"); }
            catch (const exception& e) { d += "\"re\":" + q(e.what()) + ","; emit("{\"ref\":-1}"); }
        }
        cap.str(""); cap.clear();
        streambuf* old = cout.rdbuf(cap.rdbuf());
        try { double t = 0; string o = callUser(a.a, t); d += "\"o\":" + o + ",\"t\":" + to_string(t); }
        catch (const exception& e) { d += "\"e\":" + q(string("exception: ") + e.what()); }
        catch (...) { d += "\"e\":\"unknown exception thrown\""; }
        cout.flush(); cout.rdbuf(old);
        string so = cap.str();
        if (!so.empty()) d += ",\"so\":" + q(so.size() > 2000 ? so.substr(0, 2000) : so);
        emit(d + "}");
    }
    return nullptr;
}
} // namespace lp

int main() {
    ios::sync_with_stdio(true);
    pthread_attr_t at; pthread_attr_init(&at); pthread_attr_setstacksize(&at, (size_t)256 << 20);
    pthread_t th;
    if (pthread_create(&th, &at, lp::run, nullptr) != 0) lp::run(nullptr); else pthread_join(th, nullptr);
    fflush(stdout);
    return 0;
}
`;

const CPP_TYPE: Record<JType, string> = {
  int: 'int',
  long: 'long long',
  uint32: 'uint32_t',
  double: 'double',
  bool: 'bool',
  string: 'string',
  char: 'char',
  'int[]': 'vector<int>',
  'List<int>': 'vector<int>',
  'double[]': 'vector<double>',
  'char[]': 'vector<char>',
  'int[][]': 'vector<vector<int>>',
  'List<List<int>>': 'vector<vector<int>>',
  'char[][]': 'vector<vector<char>>',
  'string[]': 'vector<string>',
  'List<string>': 'vector<string>',
  'List<List<string>>': 'vector<vector<string>>',
  ListNode: 'ListNode*',
  TreeNode: 'TreeNode*',
  'ListNode[]': 'vector<ListNode*>',
  CycleList: 'ListNode*',
  RandomList: 'Node*',
  Graph: 'Node*',
  TreeRef: 'TreeNode*',
  TreeVal: 'TreeNode*',
  void: 'void',
};

function serExpr(t: JType, v: string): string {
  if (t === 'uint32') return `lp::U(${v})`;
  if (t === 'TreeVal') return `lp::TV(${v})`;
  if (t === 'Graph') return `lp::SG(${v})`;
  if (t === 'RandomList') return `lp::SR(${v})`;
  if (t === 'void') return 'string("null")';
  return `lp::S(${v})`;
}

function convParams(ps: Param[], src: (i: number) => string, pre: string, ind: string): { code: string; names: string[] } {
  let code = '';
  let tree = '';
  const names = ps.map((p, i) => {
    const n = `${pre}${i}`;
    if (p.type === 'TreeRef') code += `${ind}TreeNode* ${n} = lp::find(${tree || 'nullptr'}, ${src(i)});\n`;
    else if (p.type === 'CycleList') code += `${ind}ListNode* ${n} = lp::cyc(${src(i)});\n`;
    else {
      code += `${ind}${CPP_TYPE[p.type]} ${n}; lp::from(${src(i)}, ${n});\n`;
      if (p.type === 'TreeNode' && !tree) tree = n;
    }
    return n;
  });
  return { code, names };
}

function caller(sig: Sig, name: string, ns: string): string {
  const I = '    ';
  let body = '';
  if (sig.kind === 'fn') {
    const { code, names } = convParams(sig.params, (i) => `a[${i + 1}]`, 'p', I);
    body += code + `${I}${ns}${sig.cls ?? 'Solution'} obj;\n${I}auto t0 = clk::now();\n`;
    const call = `obj.${sig.fn}(${names.join(', ')})`;
    if (sig.ret === 'void') body += `${I}${call};\n${I}t = ms(t0);\n${I}return ${serExpr(sig.params[sig.inplace ?? 0].type, names[sig.inplace ?? 0])};\n`;
    else body += `${I}auto r = ${call};\n${I}t = ms(t0);\n${I}return ${serExpr(sig.ret, 'r')};\n`;
  } else if (sig.kind === 'roundtrip') {
    const tp = sig.encode.param.type;
    body += `${I}${CPP_TYPE[tp]} x; lp::from(a[1], x);\n${I}${ns}${sig.cls} obj;\n${I}auto t0 = clk::now();\n`;
    body += `${I}string enc = obj.${sig.encode.name}(x);\n${I}auto r = obj.${sig.decode.name}(enc);\n${I}t = ms(t0);\n${I}return ${serExpr(tp, 'r')};\n`;
  } else {
    body += `${I}const vector<J>& ops = a[1].a; const vector<J>& args = a[2].a;\n${I}string b = "[null";\n`;
    const ctor = convParams(sig.ctor, (i) => `args[0].a[${i}]`, 'c', I);
    body += ctor.code;
    body += `${I}auto t0 = clk::now();\n${I}auto* obj = new ${ns}${sig.cls}(${ctor.names.join(', ')});\n${I}t = ms(t0);\n`;
    body += `${I}for (size_t k = 1; k < ops.size(); k++) {\n${I}    const vector<J>& av = args[k].a; const string& op = ops[k].s;\n${I}    b += ',';\n`;
    sig.methods.forEach((m, mi) => {
      const II = I + '        ';
      const cv = convParams(m.params, (i) => `av[${i}]`, 'm', II);
      body += `${I}    ${mi ? 'else ' : ''}if (op == ${JSON.stringify(m.name)}) {\n${cv.code}`;
      const call = `obj->${m.name}(${cv.names.join(', ')})`;
      if (m.ret === 'void') body += `${II}t0 = clk::now(); ${call}; t += ms(t0);\n${II}b += "null";\n${I}    }\n`;
      else body += `${II}t0 = clk::now(); auto r = ${call}; t += ms(t0);\n${II}b += ${serExpr(m.ret, 'r')};\n${I}    }\n`;
    });
    body += `${I}    else throw runtime_error("unknown operation " + op);\n${I}}\n${I}return b + "]";\n`;
  }
  return `string ${name}(const vector<J>& a, double& t) {\n${body}}\n`;
}

/** Ensure the snippet declares the signature class (lang packs may be bare class bodies). */
function wrapClass(src: string, sig: Sig): string {
  const cls = sigClass(sig);
  if (new RegExp(`^\\s*(?:class|struct)\\s+${cls}\\b`, 'm').test(src)) return src;
  return `class ${cls} {\npublic:\n${src}\n};`;
}

export interface CppProgram {
  source: string;
  userFrom: number;
  userTo: number;
}

/** Full main.cpp. The reference (if any) lives in `namespace ref_` for relative timing. */
export function cppProgram(sig: Sig, user: string, ref: string, wrapRef = true): CppProgram {
  const s = JSON.stringify(sig);
  const node = s.includes('"Graph"') ? GRAPH_NODE : s.includes('"RandomList"') ? RANDOM_NODE : '';
  const nodeLib = s.includes('"Graph"') ? GRAPH_LIB : s.includes('"RandomList"') ? RANDOM_LIB : '';
  const head = HEAD + node + '\n';
  const userFrom = head.split('\n').length;
  const userTo = userFrom + user.split('\n').length - 1;
  const refSrc = ref ? `namespace ref_ {\n${wrapRef ? wrapClass(ref, sig) : ref}\n} // namespace ref_\n` : '';
  const callers =
    caller(sig, 'callUser', '::') +
    (ref ? caller(sig, 'callRef', 'ref_::') : 'string callRef(const vector<J>&, double&) { return ""; }\n');
  const source =
    head +
    user +
    '\n' +
    refSrc +
    LIB +
    nodeLib +
    `namespace lp { const bool HAS_REF = ${ref ? 'true' : 'false'}; }\n` +
    MAIN.replace('__CALLERS__', () => callers);
  return { source, userFrom, userTo };
}

export function cppRefAsUser(sig: Sig, ref: string): string {
  return wrapClass(ref, sig);
}

// ---------------------------------------------------------------------------- starter code

const C_HEADERS: Record<string, string> = {
  ListNode: `/**
 * Definition for singly-linked list.
 * struct ListNode {
 *     int val;
 *     ListNode *next;
 *     ListNode() : val(0), next(nullptr) {}
 *     ListNode(int x) : val(x), next(nullptr) {}
 *     ListNode(int x, ListNode *next) : val(x), next(next) {}
 * };
 */
`,
  TreeNode: `/**
 * Definition for a binary tree node.
 * struct TreeNode {
 *     int val;
 *     TreeNode *left;
 *     TreeNode *right;
 *     TreeNode() : val(0), left(nullptr), right(nullptr) {}
 *     TreeNode(int x) : val(x), left(nullptr), right(nullptr) {}
 *     TreeNode(int x, TreeNode *left, TreeNode *right) : val(x), left(left), right(right) {}
 * };
 */
`,
  Graph: `/*
// Definition for a Node.
class Node {
public:
    int val;
    vector<Node*> neighbors;
    Node() { val = 0; neighbors = vector<Node*>(); }
    Node(int _val) { val = _val; neighbors = vector<Node*>(); }
    Node(int _val, vector<Node*> _neighbors) { val = _val; neighbors = _neighbors; }
};
*/
`,
  RandomList: `/*
// Definition for a Node.
class Node {
public:
    int val;
    Node* next;
    Node* random;

    Node(int _val) {
        val = _val;
        next = NULL;
        random = NULL;
    }
};
*/
`,
};

const isScalar = (t: JType) => ['int', 'long', 'uint32', 'double', 'bool', 'char'].includes(t) || t.endsWith('*');
const cp = (ps: Param[]) =>
  ps
    .map((p) => {
      const t = CPP_TYPE[p.type];
      return isScalar(p.type) || t.endsWith('*') ? `${t} ${p.name}` : `${t}& ${p.name}`;
    })
    .join(', ');

export function cppStarter(sig: Sig): string {
  const head = headerComments(sig, C_HEADERS);
  if (sig.kind === 'fn') {
    return `${head}class ${sig.cls ?? 'Solution'} {\npublic:\n    ${CPP_TYPE[sig.ret]} ${sig.fn}(${cp(sig.params)}) {\n        \n    }\n};\n`;
  }
  if (sig.kind === 'roundtrip') {
    const t = CPP_TYPE[sig.encode.param.type];
    const arg = t.endsWith('*') ? `${t} ${sig.encode.param.name}` : `${t}& ${sig.encode.param.name}`;
    return `${head}class ${sig.cls} {\npublic:\n    string ${sig.encode.name}(${arg}) {\n        \n    }\n\n    ${t} ${sig.decode.name}(string ${sig.decode.param.name}) {\n        \n    }\n};\n`;
  }
  const methods = sig.methods.map((m) => `    ${CPP_TYPE[m.ret]} ${m.name}(${cp(m.params)}) {\n        \n    }\n`).join('\n');
  return `${head}class ${sig.cls} {\npublic:\n    ${sig.cls}(${cp(sig.ctor)}) {\n        \n    }\n\n${methods}};\n`;
}
