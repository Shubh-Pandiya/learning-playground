import type { ProblemExtra } from '../../types';

const x: ProblemExtra = {
  id: 'rate-limiter',
  plain:
    "A filter runs before every controller. It works out who is calling, finds the rule for the route, and asks that caller's limiter whether the request may pass. A registry creates one limiter per caller, exactly once. Each limiter is one algorithm behind the same interface, and it reads time from an injected clock so tests never sleep.",
  terms: [
    { term: 'Token bucket', means: "A bucket holds up to C tokens and refills at a steady rate. Each request takes one token or is rejected." },
    { term: 'Lazy refill', means: "Instead of a timer adding tokens, each call adds the tokens earned since the last call. Same result, no thread." },
    { term: 'Boundary burst', means: "With fixed windows, a client can send a full limit just before the reset and another just after: twice the limit." },
    { term: 'Sliding window counter', means: "Estimate the last minute as part of the previous window's count plus the current window's count. O(1) memory." },
    { term: 'computeIfAbsent', means: "A `ConcurrentHashMap` method that checks and creates a value in one atomic step per key." },
  ],
  framework: {
    functional: [
      "Check every HTTP request before the controller runs.",
      "Limit per key: user id, API key or client IP, chosen per route.",
      "Support token bucket, fixed window, sliding log and sliding counter.",
      "Read limits and algorithm from config; change them without a redeploy.",
      "Reject with HTTP 429 and a `Retry-After` header.",
    ],
    nonFunctional: [
      "Many threads hit one key at once; the limit must never leak.",
      "O(1) work per request and small memory per key.",
      "Time-based logic is testable without `Thread.sleep`.",
      "Later the API runs on several servers, so the design must allow shared state.",
    ],
    outOfScope: [
      "The Redis-backed version (an extension behind the same interface).",
      "Billing and quota reports for each plan.",
      "Blocking abusive IPs at the network edge (a WAF does that).",
    ],
    nouns: [
      { noun: 'middleware', becomes: 'class', classId: 'filter', why: "The servlet filter: the only class that knows about HTTP." },
      { noun: 'key (user, API key, IP)', becomes: 'class', classId: 'key-resolver', why: "Who is being limited varies by route, so it is an interface." },
      { noun: 'rule', becomes: 'class', classId: 'rule', why: "An immutable record: limit, window, algorithm." },
      { noun: 'algorithm name', becomes: 'enum', classId: 'algo', why: "Config names an algorithm without naming a class." },
      { noun: 'configuration', becomes: 'class', classId: 'rule-provider', why: "Rules come from YAML or a database, so the filter asks an interface." },
      { noun: 'rate limiter', becomes: 'class', classId: 'limiter', why: "The one question every algorithm answers: may this request pass?" },
      { noun: 'token bucket', becomes: 'class', classId: 'token', why: "The default algorithm: bursts up to C, then a steady rate." },
      { noun: 'limit', becomes: 'field', why: "A number on the rule. Ops tune it without touching code." },
      { noun: 'window', becomes: 'field', why: "A `Duration` on the rule." },
      { noun: 'Retry-After hint', becomes: 'skip', why: "A computed `Duration` the filter turns into a header. No class needed." },
      { noun: 'servers', becomes: 'skip', why: "Deployment, not a class. It decides where state lives (local or Redis)." },
    ],
    patterns: [
      { pattern: 'Strategy', classIds: ['limiter', 'token', 'fixed', 'swc'], why: "Four algorithms answer one question. The filter never knows which one runs." },
      { pattern: 'Factory', classIds: ['factory'], why: "The one place that turns `rule.algorithm` into a class and injects the clock." },
      { pattern: 'Chain of Responsibility', classIds: ['filter'], why: "The filter is one link in the servlet chain. It passes the request on or stops it with 429." },
      { pattern: 'Registry', classIds: ['registry'], why: "Keeps one live limiter per key and drops idle ones." },
    ],
    api: [
      { sig: 'boolean RateLimiter.tryAcquire()', does: "Returns true and uses one unit of the limit, or false if the caller must wait." },
      { sig: 'Duration RateLimiter.retryAfter()', does: "How long until the next request could pass. Goes into the `Retry-After` header." },
      { sig: 'RateLimiter LimiterRegistry.limiterFor(String key, RateLimitRule r)', does: "Returns this key's limiter, creating it once on first use." },
      { sig: 'RateLimiter LimiterFactory.create(RateLimitRule r)', does: "Builds the right algorithm for the rule, wired to the shared clock." },
      { sig: 'RateLimitRule RuleProvider.ruleFor(HttpServletRequest req)', does: "Finds the rule for this route. Returns null when the route is not limited." },
    ],
  },
  code: [
    {
      classId: 'filter',
      code: `@Component
public class RateLimitFilter extends OncePerRequestFilter {
  private final KeyResolver keys;
  private final RuleProvider rules;
  private final LimiterRegistry registry;

  public RateLimitFilter(KeyResolver keys, RuleProvider rules, LimiterRegistry registry) {
    this.keys = keys;
    this.rules = rules;
    this.registry = registry;
  }

  @Override
  protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res,
      FilterChain chain) throws ServletException, IOException {
    RateLimitRule rule = rules.ruleFor(req);
    if (rule == null) {
      chain.doFilter(req, res);
      return;
    }
    RateLimiter limiter = registry.limiterFor(keys.resolve(req), rule);
    if (limiter.tryAcquire()) {
      chain.doFilter(req, res);
      return;
    }
    long seconds = Math.max(1, (limiter.retryAfter().toMillis() + 999) / 1000);
    res.setHeader("Retry-After", String.valueOf(seconds));
    res.sendError(429, "Too many requests");
  }
}`,
      notes: [
        { line: 2, text: "Spring runs it once per request, before any controller. No controller has to remember a check." },
        { line: 21, text: "The filter sees only `RateLimiter`. It never names an algorithm." },
        { line: 26, text: "`Retry-After` is in whole seconds, rounded up, and at least 1." },
        { line: 28, text: "The chain is not called, so no business work runs for a rejected request." },
      ],
    },
    {
      classId: 'registry',
      code: `@Component
public class LimiterRegistry {
  private record Slot(RateLimiter limiter, AtomicLong lastUsed) {}

  private final ConcurrentHashMap<String, Slot> limiters = new ConcurrentHashMap<>();
  private final LimiterFactory factory;
  private final Clock clock;
  private final long idleNanos;

  public LimiterRegistry(LimiterFactory factory, Clock clock, Duration idleAfter) {
    this.factory = factory;
    this.clock = clock;
    this.idleNanos = idleAfter.toNanos();
  }

  public RateLimiter limiterFor(String key, RateLimitRule rule) {
    Slot s = limiters.computeIfAbsent(rule.id() + ":" + key,
        k -> new Slot(factory.create(rule), new AtomicLong()));
    s.lastUsed().set(clock.nanoTime());
    return s.limiter();
  }

  @Scheduled(fixedDelay = 60_000)
  public void evictIdle() {
    long cutoff = clock.nanoTime() - idleNanos;
    limiters.values().removeIf(s -> s.lastUsed().get() < cutoff);
  }
}`,
      notes: [
        { line: 17, text: "Check and create in one atomic step per key. Two first requests still get one limiter." },
        { line: 18, text: "The factory runs while the map bin is locked, so it must be fast and have no side effects." },
        { line: 26, text: "With millions of IPs the map must shrink. A limiter idle longer than its window holds no information." },
      ],
    },
    {
      classId: 'factory',
      code: `@Component
public class LimiterFactory {
  private final Clock clock;

  public LimiterFactory(Clock clock) {
    this.clock = clock;
  }

  public RateLimiter create(RateLimitRule rule) {
    return switch (rule.algorithm()) {
      case TOKEN_BUCKET -> new TokenBucketLimiter(rule, clock);
      case FIXED_WINDOW -> new FixedWindowLimiter(rule, clock);
      case SLIDING_LOG -> new SlidingWindowLogLimiter(rule, clock);
      case SLIDING_COUNTER -> new SlidingWindowCounterLimiter(rule, clock);
    };
  }
}`,
      notes: [
        { line: 3, text: "One shared clock. Tests inject a fake one and move time by hand." },
        { line: 10, text: "The only switch on the algorithm in the codebase. Holding it is the factory's job." },
        { line: 15, text: "No `default` branch: a new enum value without a case fails to compile." },
      ],
    },
    {
      classId: 'rule',
      code: `public record RateLimitRule(String id, int limit, Duration window, Algorithm algorithm) {
  public RateLimitRule {
    if (limit <= 0) throw new IllegalArgumentException("limit must be > 0");
    if (window.isZero() || window.isNegative()) {
      throw new IllegalArgumentException("window must be positive");
    }
    Objects.requireNonNull(algorithm);
  }
}

public enum Algorithm { TOKEN_BUCKET, FIXED_WINDOW, SLIDING_LOG, SLIDING_COUNTER }`,
      notes: [
        { line: 1, text: "A record is immutable, so one rule is safely shared by every thread and key." },
        { line: 3, text: "Bad config fails when the rule is loaded, not on the first request." },
        { line: 11, text: "Config names an algorithm with this enum, never with a class name." },
      ],
    },
    {
      classId: 'token',
      code: `public class TokenBucketLimiter implements RateLimiter {
  private final long capacity;
  private final double refillPerNano;
  private final Clock clock;
  private double tokens;
  private long lastRefill;
  public TokenBucketLimiter(RateLimitRule rule, Clock clock) {
    this.capacity = rule.limit();
    this.refillPerNano = (double) rule.limit() / rule.window().toNanos();
    this.clock = clock;
    this.tokens = capacity;
    this.lastRefill = clock.nanoTime();
  }

  public synchronized boolean tryAcquire() {
    refill();
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  }

  public synchronized Duration retryAfter() {
    refill();
    return Duration.ofNanos((long) Math.ceil(Math.max(0, 1 - tokens) / refillPerNano));
  }

  private void refill() {
    long now = clock.nanoTime();
    tokens = Math.min(capacity, tokens + (now - lastRefill) * refillPerNano);
    lastRefill = now;
  }
}`,
      notes: [
        { line: 11, text: "A new bucket starts full, so a fresh client can burst up to the capacity." },
        { line: 15, text: "`synchronized` on this bucket only. Other keys have other buckets and never wait." },
        { line: 24, text: "The time until one whole token exists again." },
        { line: 29, text: "Lazy refill: tokens earned since the last call, capped at capacity. No timer thread." },
      ],
    },
    {
      classId: 'fixed',
      code: `public class FixedWindowLimiter implements RateLimiter {
  private final int limit;
  private final long windowNanos;
  private final Clock clock;
  private long windowStart;
  private int count;

  public FixedWindowLimiter(RateLimitRule rule, Clock clock) {
    this.limit = rule.limit();
    this.windowNanos = rule.window().toNanos();
    this.clock = clock;
    this.windowStart = clock.nanoTime();
  }

  public synchronized boolean tryAcquire() {
    long now = clock.nanoTime();
    if (now - windowStart >= windowNanos) {
      windowStart = now - (now - windowStart) % windowNanos;
      count = 0;
    }
    if (count >= limit) return false;
    count++;
    return true;
  }

  public synchronized Duration retryAfter() {
    long left = windowStart + windowNanos - clock.nanoTime();
    return Duration.ofNanos(Math.max(0, left));
  }
}`,
      notes: [
        { line: 18, text: "Snap to the start of the current window, even if several windows passed with no traffic." },
        { line: 19, text: "The full limit comes back at once. This reset is what allows the boundary burst." },
        { line: 21, text: "Check and increment are inside one `synchronized` method, so two threads cannot both take the last slot." },
      ],
    },
    {
      classId: 'swc',
      code: `public class SlidingWindowCounterLimiter implements RateLimiter {
  private final int limit;
  private final long windowNanos;
  private final Clock clock;
  private long currStart;
  private int prevCount, currCount;
  public SlidingWindowCounterLimiter(RateLimitRule rule, Clock clock) {
    this.limit = rule.limit();
    this.windowNanos = rule.window().toNanos();
    this.clock = clock;
    this.currStart = clock.nanoTime();
  }

  public synchronized boolean tryAcquire() {
    long now = clock.nanoTime();
    long passed = (now - currStart) / windowNanos;
    if (passed >= 1) {
      prevCount = passed == 1 ? currCount : 0;
      currCount = 0;
      currStart += passed * windowNanos;
    }
    double prevWeight = 1.0 - (double) (now - currStart) / windowNanos;
    double estimate = prevCount * prevWeight + currCount;
    if (estimate >= limit) return false;
    currCount++;
    return true;
  }

  public synchronized Duration retryAfter() {
    return Duration.ofNanos(Math.max(0, windowNanos - (clock.nanoTime() - currStart)));
  }
}`,
      notes: [
        { line: 18, text: "If more than one window passed, the old count is too old to matter, so it becomes 0." },
        { line: 22, text: "The share of the previous window still inside the sliding window. 15 s into a 60 s window, it is 0.75." },
        { line: 23, text: "Assumes the previous window's requests were spread evenly. Usually within a few percent of exact." },
        { line: 30, text: "An upper bound: the next window start. The real wait may be shorter." },
      ],
    },
  ],
  seq: [
    {
      title: 'The first request for a user is allowed',
      actors: [
        { id: 'client', label: 'HTTP client' },
        { id: 'filter', label: ':RateLimitFilter' },
        { id: 'registry', label: ':LimiterRegistry' },
        { id: 'factory', label: ':LimiterFactory' },
        { id: 'token', label: ':TokenBucketLimiter' },
      ],
      steps: [
        { from: 'client', to: 'filter', call: 'GET /orders', say: "The request reaches the filter before any controller. The filter finds the rule for this route.", codeOf: 'filter', line: 16 },
        { from: 'filter', to: 'registry', call: 'limiterFor("user:42", rule)', say: "The filter resolves the key and asks for that user's limiter.", codeOf: 'filter', line: 21 },
        { from: 'registry', to: 'factory', call: 'create(rule)', say: "No limiter exists yet, so `computeIfAbsent` runs the factory. It runs at most once for this key.", codeOf: 'registry', line: 18 },
        { from: 'factory', to: 'token', call: 'new TokenBucketLimiter(rule, clock)', say: "The rule says token bucket, so the factory builds one with the shared clock.", codeOf: 'factory', line: 11 },
        { from: 'registry', to: 'filter', call: 'limiter', ret: true, say: "The registry stamps the last-used time and returns the new limiter.", codeOf: 'registry', line: 20 },
        { from: 'filter', to: 'token', call: 'tryAcquire()', say: "The filter asks whether this request may pass.", codeOf: 'filter', line: 22 },
        { from: 'token', to: 'token', call: 'refill()', say: "The bucket adds the tokens earned since the last call. A new bucket is already full.", codeOf: 'token', line: 29 },
        { from: 'token', to: 'filter', call: 'true', ret: true, say: "A token is taken and the answer is yes.", codeOf: 'token', line: 19 },
        { from: 'filter', to: 'client', call: '200 OK', ret: true, say: "The chain continues to the controller, which answers normally.", codeOf: 'filter', line: 23 },
      ],
    },
    {
      title: 'A request over the limit is rejected',
      actors: [
        { id: 'client', label: 'HTTP client' },
        { id: 'filter', label: ':RateLimitFilter' },
        { id: 'swc', label: ':SlidingWindowCounterLimiter' },
      ],
      steps: [
        { from: 'client', to: 'filter', call: 'GET /search', say: "The 101st request in the last minute arrives. The limit is 100 per minute.", codeOf: 'filter', line: 21 },
        { from: 'filter', to: 'swc', call: 'tryAcquire()', say: "The filter asks the key's sliding counter limiter.", codeOf: 'filter', line: 22 },
        { from: 'swc', to: 'swc', call: 'prev 80 x 0.5 + curr 60', say: "Halfway into the window, half of the previous 80 still count. 40 plus 60 is 100.", codeOf: 'swc', line: 23 },
        { from: 'swc', to: 'filter', call: 'false', ret: true, say: "The estimate has reached the limit, so the answer is no.", codeOf: 'swc', line: 24 },
        { from: 'filter', to: 'swc', call: 'retryAfter()', say: "The filter asks how long the client should wait.", codeOf: 'filter', line: 26 },
        { from: 'swc', to: 'filter', call: '30s', ret: true, say: "It returns the time until the next window starts.", codeOf: 'swc', line: 30 },
        { from: 'filter', to: 'client', call: '429 Retry-After: 30', ret: true, say: "The client gets 429 with a wait hint. The controller never runs.", codeOf: 'filter', line: 28 },
      ],
    },
  ],
  responsibilities: {
    id: 'rl-resp',
    prompt: "Drag each responsibility to the class that should own it.",
    buckets: [
      { id: 'filter', label: 'RateLimitFilter', sub: 'HTTP edge' },
      { id: 'registry', label: 'LimiterRegistry', sub: 'one limiter per key' },
      { id: 'factory', label: 'LimiterFactory', sub: 'builds limiters' },
      { id: 'token', label: 'TokenBucketLimiter', sub: 'one algorithm' },
      { id: 'rule', label: 'RateLimitRule', sub: 'config data' },
    ],
    items: [
      { id: 'r1', text: "Writes the 429 status and the `Retry-After` header", bucket: 'filter', why: "Only the filter knows about HTTP. The core stays usable from gRPC or a queue consumer." },
      { id: 'r2', text: "Makes sure two first requests for a key share one limiter", bucket: 'registry', why: "The registry owns the per-key map, so it owns atomic creation with `computeIfAbsent`." },
      { id: 'r3', text: "Turns the algorithm name from config into a class", bucket: 'factory', why: "Keeping the one switch in the factory means nothing else names concrete classes." },
      { id: 'r4', text: "Adds tokens for the time since the last call", bucket: 'token', why: "Refill is this algorithm's own logic. Other algorithms have no tokens." },
      { id: 'r5', text: "Holds the limit and window as immutable numbers", bucket: 'rule', why: "Data, not behaviour. Immutable, so it is shared safely across threads." },
      { id: 'r6', text: "Drops limiters that nobody used for a while", bucket: 'registry', why: "It manages the lifecycle of every limiter, so it decides when one ends." },
      { id: 'r7', text: "Passes the shared clock to every new limiter", bucket: 'factory', why: "Construction wiring belongs where construction happens." },
      { id: 'r8', text: "Keeps tokens and last-refill time consistent across threads", bucket: 'token', why: "The two fields form one invariant, so the class that owns them guards them." },
      { id: 'r9', text: "Lets requests through when the route has no rule", bucket: 'filter', why: "A routing decision at the edge, made before any limiter is looked up." },
    ],
  },
  codeReview: [
    {
      id: 'rl-cr-get-put',
      q: "`limiters` is a `ConcurrentHashMap`. What is wrong with this registry method?",
      code: `public RateLimiter limiterFor(String key, RateLimitRule rule) {
  RateLimiter l = limiters.get(key);
  if (l == null) {
    l = factory.create(rule);
    limiters.put(key, l);
  }
  return l;
}`,
      options: [
        'Nothing: `ConcurrentHashMap` makes the get and the put thread-safe, so the method is safe',
        'Check-then-act: two first requests can both see null and create limiters, so the key briefly gets double the limit',
        'It throws `ConcurrentModificationException` when another thread adds a key during the get',
        '`get` should be `containsKey`, because get returns null for both a missing key and a null value',
      ],
      answer: 1,
      why: "Each call is thread-safe on its own, but lines 2 to 5 are a sequence. Both threads pass line 3, and one `put` overwrites the other. `computeIfAbsent` makes check and create a single atomic step.",
    },
    {
      id: 'rl-cr-atomic-fields',
      q: "Both fields are thread-safe types. Is this token bucket safe?",
      code: `private final AtomicLong tokens = new AtomicLong(capacity);
private volatile long lastRefill = clock.nanoTime();

public boolean tryAcquire() {
  long now = clock.nanoTime();
  long earned = (now - lastRefill) * perSecond / 1_000_000_000L;
  if (earned > 0) {
    tokens.set(Math.min(capacity, tokens.get() + earned));
    lastRefill = now;
  }
  return tokens.getAndUpdate(t -> t > 0 ? t - 1 : 0) > 0;
}`,
      options: [
        'Yes: tokens is atomic and lastRefill is volatile, so every thread sees the latest values',
        'No: refill reads and writes two fields in separate steps, so two threads can add the same tokens or undo a take',
        'No, but only because `lastRefill` should be an AtomicLong too; then both fields are atomic',
        'Yes, as long as `nanoTime` is monotonic, so `earned` can never be negative',
      ],
      answer: 1,
      why: "Two threads can read the same `lastRefill` and both add `earned`. Line 8 is also get-then-set, so a take that lands in between is undone. The rule spans tokens and lastRefill together. Use `synchronized`, or one immutable state record in an `AtomicReference` with a CAS loop.",
    },
    {
      id: 'rl-cr-static-lock',
      q: "This version is correct. Why would you still reject it?",
      code: `public class TokenBucketLimiter implements RateLimiter {
  private static final Object LOCK = new Object();

  public boolean tryAcquire() {
    synchronized (LOCK) {
      refill();
      if (tokens < 1) return false;
      tokens -= 1;
      return true;
    }
  }
}`,
      options: [
        'A static lock is not visible to other threads until the class loads, so early calls skip it',
        "The lock is static, so every request for every key waits on one lock and the limiter becomes the bottleneck",
        'It should use a fair `ReentrantLock`, so no request is starved under heavy load',
        '`refill` should run outside the lock so the time math does not slow down other callers',
      ],
      answer: 1,
      why: "Buckets of different keys share nothing, but one static lock makes them all wait for each other. Lock on the bucket instance instead. Refill must stay inside the lock, because it writes the same fields.",
    },
  ],
};

export default x;
