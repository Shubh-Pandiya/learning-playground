import type { ProblemExtra } from '../../types';

const x: ProblemExtra = {
  id: 'lru-cache',
  plain:
    "Values live in a map. Keys also sit in a doubly linked list, ordered from most to least recently used. A second map points from each key to its list node, so moving a key to the front is O(1). When the cache is full, the key at the tail leaves. One lock covers get and put, because even a get moves a node.",
  terms: [
    { term: 'LRU (least recently used)', means: "The eviction rule: when the cache is full, drop the key nobody has touched for the longest time." },
    { term: 'Doubly linked list', means: "A list where each node points to the one before and the one after. Removing a node you already hold is O(1)." },
    { term: 'Sentinel node', means: "A dummy node at the head and one at the tail. Real nodes always have neighbours, so there are no null checks." },
    { term: 'Lock striping', means: "Split the cache into N parts by key hash, each with its own lock. Threads on different parts never wait for each other." },
    { term: 'LongAdder', means: "A counter that spreads increments over several cells. Many threads can add at once without fighting over one value." },
  ],
  framework: {
    functional: [
      "`get(key)` returns the value or empty, and counts as a use of that key.",
      "`put(key, value)` inserts a new key or updates an existing one.",
      "When the cache is full, `put` evicts the least recently used key first.",
      "The eviction policy can change from LRU to LFU without editing the cache.",
      "Callers can react to evictions and read the hit rate.",
    ],
    nonFunctional: [
      "`get` and `put` run in O(1) average time.",
      "Many request threads share one cache; the map and the list never disagree.",
      "Memory is bounded by a fixed number of entries.",
    ],
    outOfScope: [
      "Capacity in bytes instead of entries (a `Weigher` is an extension).",
      "Time-based expiry (TTL) and loading from the database on a miss.",
      "Sharing one cache across servers. That is Redis territory, not an in-process LRU.",
    ],
    nouns: [
      { noun: 'cache', becomes: 'class', classId: 'cache', why: "The contract callers use. An interface, so tests and Redis adapters can replace it." },
      { noun: 'key-value entries', becomes: 'class', classId: 'storage', why: "Where values live. Kept apart from the rule that decides which key leaves." },
      { noun: 'eviction policy', becomes: 'class', classId: 'policy', why: "The brief says \"pluggable\", which means an interface." },
      { noun: 'least recently used', becomes: 'class', classId: 'lru', why: "The first concrete policy: map plus linked list." },
      { noun: 'LFU (tomorrow)', becomes: 'class', classId: 'lfu', why: "A second policy that proves the interface is right." },
      { noun: 'recency order', becomes: 'class', classId: 'dll', why: "Needs O(1) unlink, which `java.util.LinkedList` cannot give, so we write our own list." },
      { noun: 'position in the order', becomes: 'class', classId: 'node', why: "One node per key. It stores its key so an evicted tail can be removed from the map." },
      { noun: 'capacity', becomes: 'field', why: "An `int` on the cache. It is a number, not a concept with behaviour." },
      { noun: 'value', becomes: 'field', why: "The generic `V`. The cache never looks inside it." },
      { noun: 'use (a get)', becomes: 'skip', why: "An event, not a thing. It becomes the method call `keyAccessed(key)`." },
      { noun: 'request threads', becomes: 'skip', why: "Callers, not part of the model. They shape the locking, not the classes." },
    ],
    patterns: [
      { pattern: 'Strategy', classIds: ['policy', 'lru', 'lfu'], why: "Ranking keys is one decision with several ways to make it. The cache holds only the interface." },
      { pattern: 'Builder', classIds: ['builder'], why: "Several optional settings, one readable place to set them, and callers only see `Cache`." },
      { pattern: 'Observer', classIds: ['listener'], why: "Callers get told about evictions without the cache knowing who they are." },
    ],
    api: [
      { sig: 'Optional<V> get(K key)', does: "Returns the value and marks the key as most recently used. Empty on a miss." },
      { sig: 'void put(K key, V value)', does: "Inserts or updates. If the cache is full, evicts the least recently used key first." },
      { sig: 'void remove(K key)', does: "Removes the key from storage and from the policy's order." },
      { sig: 'Cache<K, V> CacheBuilder.build()', does: "Wires capacity, policy, storage and listeners. Defaults to LRU." },
      { sig: 'double CacheStats.hitRate()', does: "Hits divided by all lookups. The number that says whether the cache is worth its memory." },
    ],
  },
  code: [
    {
      classId: 'impl',
      code: `public class InMemoryCache<K, V> implements Cache<K, V> {
  private final int capacity;
  private final Storage<K, V> storage;
  private final EvictionPolicy<K> policy;
  private final List<EvictionListener<K, V>> listeners;
  private final CacheStats stats = new CacheStats();
  private final ReentrantLock lock = new ReentrantLock();
  public Optional<V> get(K key) {
    lock.lock();
    try {
      V v = storage.get(key);
      if (v != null) policy.keyAccessed(key);
      stats.record(v != null);
      return Optional.ofNullable(v);
    } finally { lock.unlock(); }
  }

  public void put(K key, V value) {
    K victim = null; V old = null;
    lock.lock();
    try {
      if (storage.get(key) == null && storage.size() >= capacity) {
        victim = policy.evictKey();
        old = storage.remove(victim);
        stats.recordEviction();
      }
      if (storage.get(key) == null) policy.keyAdded(key); else policy.keyAccessed(key);
      storage.put(key, value);
    } finally { lock.unlock(); }
    if (victim != null) for (var l : listeners) l.onEvict(victim, old, Cause.SIZE);
  }
}`,
      notes: [
        { line: 9, text: "`get` takes the same exclusive lock as `put`. It moves a node, so it is a write." },
        { line: 22, text: "The size check, the eviction and the insert sit in one critical section. Two puts cannot both see room." },
        { line: 27, text: "An update of an existing key is a use, not an add, and never evicts." },
        { line: 30, text: "Listeners run after unlock, so a slow listener cannot stall every other thread." },
      ],
    },
    {
      classId: 'lru',
      code: `public class LruPolicy<K> implements EvictionPolicy<K> {
  private final DoublyLinkedList<K> order = new DoublyLinkedList<>();
  private final Map<K, Node<K>> index = new HashMap<>();

  public void keyAdded(K key) {
    Node<K> n = new Node<>(key);
    index.put(key, n);
    order.addFirst(n);
  }

  public void keyAccessed(K key) {
    Node<K> n = index.get(key);
    if (n == null) return;
    order.unlink(n);
    order.addFirst(n);
  }

  public void keyRemoved(K key) {
    Node<K> n = index.remove(key);
    if (n != null) order.unlink(n);
  }

  public K evictKey() {
    Node<K> last = order.removeLast();
    if (last == null) throw new IllegalStateException("evict from an empty cache");
    index.remove(last.key);
    return last.key;
  }
}`,
      notes: [
        { line: 3, text: "The index jumps straight to a key's node. Without it, finding the node is a walk." },
        { line: 14, text: "Move to front is two O(1) pointer operations on a node we already hold." },
        { line: 24, text: "The tail is always the least recently used key." },
        { line: 26, text: "The node carries its key, so we can clean the index without a reverse lookup." },
      ],
    },
    {
      classId: 'dll',
      code: `public class DoublyLinkedList<K> {
  private final Node<K> head = new Node<>(null);
  private final Node<K> tail = new Node<>(null);

  public DoublyLinkedList() {
    head.next = tail;
    tail.prev = head;
  }

  public void addFirst(Node<K> n) {
    n.prev = head;
    n.next = head.next;
    head.next.prev = n;
    head.next = n;
  }

  public void unlink(Node<K> n) {
    n.prev.next = n.next;
    n.next.prev = n.prev;
    n.prev = n.next = null;
  }

  public Node<K> removeLast() {
    if (tail.prev == head) return null;
    Node<K> last = tail.prev;
    unlink(last);
    return last;
  }
}`,
      notes: [
        { line: 2, text: "Sentinels: dummy head and tail that never hold a key." },
        { line: 13, text: "Every real node has a neighbour on both sides, so no null checks anywhere." },
        { line: 20, text: "Clear the old pointers so a stale node cannot corrupt the list later." },
        { line: 24, text: "Only the sentinels left means the list is empty." },
      ],
    },
    {
      classId: 'node',
      code: `final class Node<K> {
  final K key;
  Node<K> prev;
  Node<K> next;

  Node(K key) { this.key = key; }
}`,
      notes: [
        { line: 2, text: "The key is final. Only the links change as the node moves." },
        { line: 3, text: "Package-private fields: only the list and the policy in this package touch them." },
      ],
    },
    {
      classId: 'lfu',
      code: `public class LfuPolicy<K> implements EvictionPolicy<K> {
  private final Map<K, Integer> freq = new HashMap<>();
  private final Map<Integer, LinkedHashSet<K>> buckets = new HashMap<>();
  private int minFreq;
  public void keyAdded(K key) {
    freq.put(key, 1);
    bucket(1).add(key);
    minFreq = 1;
  }

  public void keyAccessed(K key) {
    int f = freq.get(key);
    bucket(f).remove(key);
    if (f == minFreq && bucket(f).isEmpty()) minFreq = f + 1;
    freq.put(key, f + 1);
    bucket(f + 1).add(key);
  }

  public void keyRemoved(K key) {
    Integer f = freq.remove(key);
    if (f != null) bucket(f).remove(key);
  }

  public K evictKey() {
    K victim = bucket(minFreq).iterator().next();
    keyRemoved(victim);
    return victim;
  }
  private Set<K> bucket(int f) {
    return buckets.computeIfAbsent(f, x -> new LinkedHashSet<>());
  }
}`,
      notes: [
        { line: 3, text: "Maps a count to the keys that have it. `LinkedHashSet` keeps insertion order, so ties go to the oldest key." },
        { line: 8, text: "A new key always has count 1, so it is now the lowest count." },
        { line: 14, text: "If the lowest bucket empties, the new lowest is f + 1, where this key is about to go." },
        { line: 25, text: "O(1): the first key of the lowest bucket is the victim. No scan, no heap." },
      ],
    },
    {
      classId: 'builder',
      code: `public class CacheBuilder<K, V> {
  private int capacity = 1_000;
  private EvictionPolicy<K> policy;
  private final List<EvictionListener<K, V>> listeners = new ArrayList<>();

  public CacheBuilder<K, V> capacity(int n) {
    if (n <= 0) throw new IllegalArgumentException("capacity must be > 0");
    this.capacity = n;
    return this;
  }

  public CacheBuilder<K, V> policy(EvictionPolicy<K> p) {
    this.policy = p;
    return this;
  }

  public CacheBuilder<K, V> onEvict(EvictionListener<K, V> l) {
    listeners.add(l);
    return this;
  }

  public Cache<K, V> build() {
    EvictionPolicy<K> p = policy != null ? policy : new LruPolicy<>();
    return new InMemoryCache<>(capacity, new HashMapStorage<>(), p, List.copyOf(listeners));
  }
}`,
      notes: [
        { line: 7, text: "Bad settings fail at build time, not on the first `put` in production." },
        { line: 22, text: "Returns the interface. Callers never name `InMemoryCache`." },
        { line: 23, text: "LRU is the default, so the common case is one line." },
      ],
    },
    {
      classId: 'stats',
      code: `public class CacheStats {
  private final LongAdder hits = new LongAdder();
  private final LongAdder misses = new LongAdder();
  private final LongAdder evictions = new LongAdder();

  void record(boolean hit) {
    (hit ? hits : misses).increment();
  }

  void recordEviction() { evictions.increment(); }

  public double hitRate() {
    long h = hits.sum(), m = misses.sum();
    return h + m == 0 ? 0.0 : (double) h / (h + m);
  }
}`,
      notes: [
        { line: 7, text: "`LongAdder` needs no lock. Increments spread over cells, so threads do not fight." },
        { line: 13, text: "`sum()` is not an exact snapshot while threads add. Fine for a metric." },
      ],
    },
  ],
  seq: [
    {
      title: 'A get that hits',
      actors: [
        { id: 'client', label: 'Service' },
        { id: 'impl', label: ':InMemoryCache' },
        { id: 'storage', label: ':HashMapStorage' },
        { id: 'lru', label: ':LruPolicy' },
        { id: 'dll', label: ':DoublyLinkedList' },
      ],
      steps: [
        { from: 'client', to: 'impl', call: 'get("user:42")', say: "A request thread asks for a key. The cache takes its lock first.", codeOf: 'impl', line: 9 },
        { from: 'impl', to: 'storage', call: 'get(key)', say: "Storage finds the value in O(1). It is a plain HashMap; the cache lock guards it.", codeOf: 'impl', line: 11 },
        { from: 'impl', to: 'lru', call: 'keyAccessed(key)', say: "The cache tells the policy that this key was just used.", codeOf: 'impl', line: 12 },
        { from: 'lru', to: 'dll', call: 'unlink(node)', say: "The policy finds the node through its index and takes it out of the list.", codeOf: 'lru', line: 14 },
        { from: 'lru', to: 'dll', call: 'addFirst(node)', say: "Then it puts the node right after the head. The key is now the most recent.", codeOf: 'lru', line: 15 },
        { from: 'impl', to: 'client', call: 'Optional[value]', ret: true, say: "The hit is counted, the lock is released, and the value goes back.", codeOf: 'impl', line: 14 },
      ],
    },
    {
      title: 'A put into a full cache',
      actors: [
        { id: 'client', label: 'Service' },
        { id: 'impl', label: ':InMemoryCache' },
        { id: 'storage', label: ':HashMapStorage' },
        { id: 'lru', label: ':LruPolicy' },
        { id: 'dll', label: ':DoublyLinkedList' },
        { id: 'listener', label: ':EvictionListener' },
      ],
      steps: [
        { from: 'client', to: 'impl', call: 'put("user:7", u)', say: "A new key arrives. Under the lock, the cache sees the key is new and the cache is full.", codeOf: 'impl', line: 22 },
        { from: 'impl', to: 'lru', call: 'evictKey()', say: "The cache asks the policy which key should leave.", codeOf: 'impl', line: 23 },
        { from: 'lru', to: 'dll', call: 'removeLast()', say: "The tail node is the least recently used. The list unlinks it.", codeOf: 'dll', line: 26 },
        { from: 'lru', to: 'impl', call: '"user:3"', ret: true, say: "The node carries its key, so the policy cleans its index and returns the key.", codeOf: 'lru', line: 27 },
        { from: 'impl', to: 'storage', call: 'remove("user:3")', say: "The cache removes the victim's value from storage.", codeOf: 'impl', line: 24 },
        { from: 'impl', to: 'lru', call: 'keyAdded("user:7")', say: "The new key goes to the front of the list.", codeOf: 'lru', line: 8 },
        { from: 'impl', to: 'storage', call: 'put("user:7", u)', say: "The value is stored. The lock is released right after.", codeOf: 'impl', line: 28 },
        { from: 'impl', to: 'listener', call: 'onEvict("user:3", old, SIZE)', say: "Outside the lock, listeners hear about the eviction.", codeOf: 'impl', line: 30 },
      ],
    },
  ],
  responsibilities: {
    id: 'lc-resp',
    prompt: "Drag each responsibility to the class that should own it.",
    buckets: [
      { id: 'impl', label: 'InMemoryCache', sub: 'coordinator and lock' },
      { id: 'lru', label: 'LruPolicy', sub: 'ranks keys' },
      { id: 'dll', label: 'DoublyLinkedList', sub: 'pointer work' },
      { id: 'builder', label: 'CacheBuilder', sub: 'construction' },
      { id: 'stats', label: 'CacheStats', sub: 'metrics' },
    ],
    items: [
      { id: 'r1', text: "Holds the lock during a get, because a get moves a node", bucket: 'impl', why: "The lock must cover storage and policy together. Only the coordinator sees both." },
      { id: 'r2', text: "Picks the key to evict when the cache is full", bucket: 'lru', why: "Ranking keys is the policy's single job. Swap the class to change the rule." },
      { id: 'r3', text: "Rewires prev and next pointers to move a node to the front", bucket: 'dll', why: "Generic list mechanics. The policy says what to move; the list knows how." },
      { id: 'r4', text: "Maps each key to its node for O(1) lookup", bucket: 'lru', why: "The index is LRU bookkeeping. LFU keeps different bookkeeping (counts and buckets)." },
      { id: 'r5', text: "Checks size and evicts in the same critical section as the insert", bucket: 'impl', why: "The capacity invariant spans storage and policy, so the coordinator guards it." },
      { id: 'r6', text: "Uses LRU when no policy is given", bucket: 'builder', why: "A default is a construction decision. The cache itself just uses what it receives." },
      { id: 'r7', text: "Counts hits and misses without taking a lock", bucket: 'stats', why: "Counting is its own concern, done with `LongAdder` so it never contends." },
      { id: 'r8', text: "Calls eviction listeners after unlocking", bucket: 'impl', why: "Only the coordinator knows when the lock is released." },
      { id: 'r9', text: "Rejects a capacity of zero", bucket: 'builder', why: "Validate settings once at build time, before any cache exists." },
    ],
  },
  codeReview: [
    {
      id: 'lc-cr-rwlock',
      q: "To let reads run in parallel, a teammate puts `get` under the read lock and `put` under the write lock. What breaks?",
      code: `public Optional<V> get(K key) {
  rw.readLock().lock();
  try {
    V v = storage.get(key);
    if (v != null) policy.keyAccessed(key);
    return Optional.ofNullable(v);
  } finally {
    rw.readLock().unlock();
  }
}`,
      options: [
        "Nothing; reads are safe in parallel and puts are exclusive",
        "Two gets can run `keyAccessed` at once and corrupt the list pointers",
        'It deadlocks, because a thread holding the read lock cannot take it again on a nested get',
        "It is correct but slower than a plain lock",
      ],
      answer: 1,
      why: "An LRU get moves a node: it writes four pointers. Many threads hold a read lock at the same time, so two gets can interleave those writes and lose nodes or make cycles. Line 5 is a write, so get needs the exclusive lock.",
    },
    {
      id: 'lc-cr-linkedlist',
      q: "This policy passes every test. Which requirement does it miss?",
      code: `public class LruPolicy<K> implements EvictionPolicy<K> {
  private final LinkedList<K> order = new LinkedList<>();

  public void keyAccessed(K key) {
    order.remove(key);
    order.addFirst(key);
  }

  public K evictKey() {
    return order.removeLast();
  }
}`,
      options: [
        "Thread safety; `LinkedList` should be `ArrayList`",
        "O(1) get: `remove(Object)` on line 5 walks the list, so every get is O(n)",
        'Eviction order: `removeLast` returns the most recently used key, so hot keys are evicted first',
        "None; `LinkedList` is a doubly linked list, so all operations are O(1)",
      ],
      answer: 1,
      why: "`LinkedList` is doubly linked, but it hides its nodes. To remove a key it must search for it first, which is O(n). Keep a `Map<K, Node>` into your own list so you already hold the node.",
    },
    {
      id: 'lc-cr-two-collections',
      q: "Both collections are thread-safe. Is this cache thread-safe?",
      code: `public class ConcurrentLru<K, V> {
  private final ConcurrentHashMap<K, V> map = new ConcurrentHashMap<>();
  private final ConcurrentLinkedDeque<K> order = new ConcurrentLinkedDeque<>();

  public V get(K key) {
    V v = map.get(key);
    if (v != null) {
      order.remove(key);
      order.addFirst(key);
    }
    return v;
  }
}`,
      options: [
        'Yes: every call goes to a thread-safe collection, so no reader can see a broken state',
        'No: each call is atomic, but the sequence is not, so the deque can get duplicates or lose keys',
        'No, but only because `ConcurrentHashMap.get` can return a stale value while the table is being resized',
        'Yes, as long as `order` is `volatile`, so every thread sees the latest deque reference',
      ],
      answer: 1,
      why: "Two gets on one key can both remove, then both add, leaving the key twice. An eviction can also run between lines 6 and 9. The rule \"every key is in both, once\" spans two collections, so one lock must cover both.",
    },
  ],
};

export default x;
