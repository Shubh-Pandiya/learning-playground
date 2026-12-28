import type { ProblemExtra } from '../../types';

const x: ProblemExtra = {
  id: 'logger',
  plain:
    "Code asks a factory for a logger by name. Each logger checks its level first, so a disabled call costs almost nothing. An enabled call becomes an immutable record. The record goes to appenders (where it is written), each using a layout (how it looks), and then up to the parent logger. A slow file sits behind an async appender with a bounded queue that drops low-severity lines when full.",
  terms: [
    { term: 'Appender', means: "Where a log line goes: console, file or network. One class per destination." },
    { term: 'Layout', means: "How a log line looks, such as a text pattern or JSON. Any appender can use any layout." },
    { term: 'Additivity', means: "After a logger's own appenders run, the record also goes to its parent's appenders. One appender on root serves every logger." },
    { term: 'MDC', means: "Mapped Diagnostic Context. A per-thread map, such as the request id, copied into every record made on that thread." },
    { term: 'Backpressure', means: "Making a fast producer wait for a slow consumer. Here, a full queue makes the request thread wait." },
  ],
  framework: {
    functional: [
      "Code gets a logger by name and logs at TRACE, DEBUG, INFO, WARN or ERROR.",
      "Each logger has a level. A logger with no level of its own uses its parent package's level.",
      "Lines go to the console and to a file that rolls over by size. More destinations come later.",
      "The line format is configurable: time, level, thread, logger, request id, message.",
      "The request id appears on every line logged while handling that request.",
      "Levels can change at runtime without a restart.",
    ],
    nonFunctional: [
      "A disabled log call costs almost nothing: no string building, no allocation.",
      "A slow disk must not slow request threads.",
      "Under overload, INFO and below may be dropped and counted. WARN and ERROR must not be lost.",
      "Many threads log at once, and two lines never mix in the middle.",
    ],
    outOfScope: [
      "Shipping and searching logs (ELK, Kafka). We only keep the `Appender` interface open for it.",
      "Parsing XML or YAML. The factory receives an already parsed `LoggingConfig`.",
      "Metrics and tracing, apart from a dropped-lines counter.",
    ],
    nouns: [
      { noun: 'Logger', becomes: 'class', classId: 'logger', why: "The API app code calls. It holds a level, filters and appenders." },
      { noun: 'Getting a logger by name', becomes: 'class', classId: 'factory', why: "Creating and caching one logger per name is its own job." },
      { noun: 'TRACE ... ERROR', becomes: 'enum', classId: 'level', why: "A fixed, ordered set with no behaviour. One comparison decides if a call is enabled." },
      { noun: 'One log event', becomes: 'class', classId: 'record', why: "An immutable value, so another thread can write it later safely." },
      { noun: 'Console / file / later sinks', becomes: 'class', classId: 'appender', why: "Destinations grow, so they sit behind one interface." },
      { noun: 'File that rolls over', becomes: 'class', classId: 'rolling', why: "Real logic: size checks, renaming and a lock around writes." },
      { noun: 'Output format', becomes: 'class', classId: 'layout', why: "A second axis that changes on its own, separate from the destination." },
      { noun: 'Per-request context', becomes: 'class', classId: 'mdc', why: "A per-thread map with put, copy and clear. It needs care with thread pools." },
      { noun: 'Not slowing requests', becomes: 'class', classId: 'async', why: "A queue plus a worker thread, wrapped around any appender." },
      { noun: 'Logger name', becomes: 'field', why: "A string on `Logger` and on `LogRecord`. It has no behaviour." },
      { noun: 'Timestamp', becomes: 'field', why: "An `Instant` on the record, taken when the call is made." },
      { noun: 'Parent package', becomes: 'field', why: "A `parent` reference on `Logger`. The dotted name gives the tree for free." },
      { noun: 'The disk', becomes: 'skip', why: "A detail hidden inside the file appender. Nothing else should know about it." },
    ],
    patterns: [
      { pattern: 'Chain of Responsibility', classIds: ['logger', 'filter', 'threshold'], why: "Filters accept, deny or pass along. Records also walk up the logger tree to parent appenders." },
      { pattern: 'Decorator', classIds: ['async', 'appender'], why: "`AsyncAppender` is an `Appender` that wraps another one and adds a queue. Any sink can become async." },
      { pattern: 'Strategy (two axes)', classIds: ['appender', 'layout', 'console', 'rolling', 'pattern'], why: "Where and how vary on their own. N destinations and M formats need N + M classes." },
      { pattern: 'Factory with a cache', classIds: ['factory', 'logger'], why: "One logger per name, created once with `computeIfAbsent` and shared." },
    ],
    api: [
      { sig: 'Logger LoggerFactory.getLogger(Class<?> c)', does: "Returns the cached logger for the class name, creating it and its parents on first use." },
      { sig: 'Logger LoggerFactory.getLogger(String name)', does: "Same, by dotted name, like `com.shop.order`." },
      { sig: 'void LoggerFactory.reconfigure(LoggingConfig next)', does: "Swaps in a new config and updates the level of every logger already handed out." },
      { sig: 'void Logger.info(String fmt, Object... args)', does: "Logs if INFO is enabled. `{}` placeholders are filled only after the level check." },
      { sig: 'boolean Logger.isEnabled(LogLevel l)', does: "Guards expensive arguments: `if (log.isEnabled(DEBUG)) log.debug(...)`." },
    ],
  },
  code: [
    {
      classId: 'factory',
      code: `public final class LoggerFactory {
  private static final String ROOT = "ROOT";
  private final ConcurrentMap<String, Logger> cache = new ConcurrentHashMap<>();
  private volatile LoggingConfig config;

  public LoggerFactory(LoggingConfig config) { this.config = config; }

  public Logger getLogger(Class<?> c) { return getLogger(c.getName()); }

  public Logger getLogger(String name) {
    Logger hit = cache.get(name);                    // after startup this always hits
    if (hit != null) return hit;
    Logger parent = name.equals(ROOT) ? null : getLogger(parentOf(name));
    LoggingConfig c = config;
    return cache.computeIfAbsent(name,
        n -> new Logger(n, parent, c.levelFor(n), c.appendersFor(n)));
  }

  public void reconfigure(LoggingConfig next) {
    config = next;                                   // loggers created from now on
    cache.forEach((n, l) -> l.setLevel(next.levelFor(n)));   // loggers callers already hold
  }

  private static String parentOf(String name) {     // "com.shop.order" -> "com.shop"
    int dot = name.lastIndexOf('.');
    return dot < 0 ? ROOT : name.substring(0, dot);
  }
}`,
      notes: [
        { line: 11, text: "The common case is a plain read. No lock and no lambda once the logger exists." },
        { line: 13, text: "Parents are created first, outside `computeIfAbsent`. The mapping function must not touch the same map." },
        { line: 15, text: "50 threads asking at once still get one instance: `computeIfAbsent` runs the lambda once per key." },
        { line: 21, text: "Callers keep their logger references, so a reload updates those objects in place." },
      ],
    },
    {
      classId: 'logger',
      code: `public class Logger {
  private final String name;
  private final Logger parent;                       // null only for ROOT
  private volatile LogLevel level;                   // effective level, already inherited
  private volatile boolean additive = true;
  private final CopyOnWriteArrayList<Appender> appenders;
  private final List<Filter> filters = new CopyOnWriteArrayList<>();

  Logger(String name, Logger parent, LogLevel level, List<Appender> own) {
    this.name = name; this.parent = parent; this.level = level;
    this.appenders = new CopyOnWriteArrayList<>(own);
  }

  public boolean isEnabled(LogLevel l) { return l.compareTo(level) >= 0; }
  public void info(String fmt, Object... args) { log(LogLevel.INFO, fmt, args); }
  public void error(String fmt, Object... args) { log(LogLevel.ERROR, fmt, args); }
  void setLevel(LogLevel l) { level = l; }           // visible to every thread at once

  private void log(LogLevel l, String fmt, Object[] args) {
    if (!isEnabled(l)) return;                       // disabled: one read, no garbage
    LogRecord r = LogRecord.of(name, l, fmt, args);
    for (Filter f : filters) {
      Decision d = f.decide(r);
      if (d == Decision.DENY) return;
      if (d == Decision.ACCEPT) break;               // NEUTRAL asks the next filter
    }
    for (Logger x = this; x != null; x = x.parent) {
      for (Appender a : x.appenders) a.append(r);    // own appenders, then the parent's
      if (!x.additive) break;
    }
  }
}`,
      notes: [
        { line: 4, text: "`volatile` so a runtime level change is seen by all threads without a lock." },
        { line: 20, text: "The level check comes before any work. A disabled call allocates nothing except the varargs array." },
        { line: 22, text: "The filter chain: the first ACCEPT or DENY wins. NEUTRAL passes the record on." },
        { line: 27, text: "Chain of Responsibility up the package tree. That is how one root file appender serves everyone." },
      ],
    },
    {
      classId: 'record',
      code: `public record LogRecord(Instant timestamp, LogLevel level, String loggerName,
                        String thread, String message, Map<String, String> mdc) {

  public static LogRecord of(String logger, LogLevel l, String fmt, Object[] args) {
    return new LogRecord(
        Instant.now(), l, logger,
        Thread.currentThread().getName(),
        format(fmt, args),                          // now: args may change after we return
        MDC.getCopy());                             // now: the request clears its MDC later
  }

  /** "order {} paid {}" with [42, 99.0] gives "order 42 paid 99.0". */
  static String format(String fmt, Object[] args) {
    StringBuilder sb = new StringBuilder(fmt.length() + 32);
    int from = 0;
    for (Object arg : args) {
      int at = fmt.indexOf("{}", from);
      if (at < 0) break;
      sb.append(fmt, from, at).append(arg);
      from = at + 2;
    }
    return sb.append(fmt, from, fmt.length()).toString();
  }
}`,
      notes: [
        { line: 1, text: "A record: immutable, so the async worker can write it later with no locking." },
        { line: 8, text: "Formatting happens here, after the level check but before the hand-off. The worker never touches live objects." },
        { line: 9, text: "A copy, not the live map. Pooled threads reuse and clear the live map." },
        { line: 19, text: "`toString` on arguments runs only for enabled calls. That is why `{}` beats string `+`." },
      ],
    },
    {
      classId: 'mdc',
      code: `public final class MDC {
  private static final ThreadLocal<Map<String, String>> CTX =
      ThreadLocal.withInitial(HashMap::new);

  public static void put(String k, String v) { CTX.get().put(k, v); }
  public static Map<String, String> getCopy() { return Map.copyOf(CTX.get()); }
  public static void clear() { CTX.remove(); }

  /** Carries the caller's context into a pool thread, and cleans up after. */
  public static Runnable wrap(Runnable task) {
    Map<String, String> captured = getCopy();        // on the submitting thread
    return () -> {
      CTX.set(new HashMap<>(captured));              // on the worker thread
      try { task.run(); } finally { clear(); }
    };
  }
}

@Component
class RequestIdFilter extends OncePerRequestFilter {
  protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res,
      FilterChain chain) throws ServletException, IOException {
    String rid = Optional.ofNullable(req.getHeader("X-Request-Id"))
        .orElseGet(() -> UUID.randomUUID().toString());
    MDC.put("rid", rid);
    try {
      chain.doFilter(req, res);
    } finally {
      MDC.clear();                                   // Tomcat reuses this thread
    }
  }
}`,
      notes: [
        { line: 2, text: "One map per thread. The request id never has to be passed as a parameter." },
        { line: 14, text: "Clear in `finally`: pool threads are reused, and the next task must not inherit this id." },
        { line: 25, text: "Filled once per request, so every line in the request carries `rid`." },
        { line: 29, text: "Without this, the next request on this Tomcat thread logs the old request id." },
      ],
    },
    {
      classId: 'filter',
      code: `public enum Decision { ACCEPT, DENY, NEUTRAL }

public interface Filter {
  Decision decide(LogRecord r);
}

public class ThresholdFilter implements Filter {
  private final LogLevel min;

  public ThresholdFilter(LogLevel min) { this.min = min; }

  public Decision decide(LogRecord r) {
    return r.level().compareTo(min) < 0 ? Decision.DENY : Decision.NEUTRAL;
  }
}

/** Keeps 1 in N low-level records from a noisy logger. A new rule is a new class. */
public class SamplingFilter implements Filter {
  private final AtomicLong seen = new AtomicLong();
  private final int everyN;

  public SamplingFilter(int everyN) { this.everyN = everyN; }

  public Decision decide(LogRecord r) {
    if (r.level().compareTo(LogLevel.WARN) >= 0) return Decision.NEUTRAL;
    return seen.incrementAndGet() % everyN == 0 ? Decision.NEUTRAL : Decision.DENY;
  }
}`,
      notes: [
        { line: 1, text: "Three answers: log now, drop now, or let the next filter decide." },
        { line: 13, text: "Passing returns NEUTRAL, not ACCEPT, so later filters in the chain still run." },
        { line: 19, text: "Filters are shared by many threads, so the counter is atomic." },
        { line: 25, text: "Never sample away a WARN or ERROR." },
      ],
    },
    {
      classId: 'async',
      code: `public class AsyncAppender implements Appender {
  private final Appender delegate;
  private final ArrayBlockingQueue<LogRecord> queue;
  private final OverflowPolicy policy;               // BLOCK or DROP
  private final int reserve;                         // last 20% kept for WARN and ERROR
  private final AtomicLong dropped = new AtomicLong();   // exported as a metric
  private final Thread worker = new Thread(this::drain, "log-async");
  public AsyncAppender(Appender delegate, int capacity, OverflowPolicy policy) {
    this.delegate = delegate; this.policy = policy;
    this.queue = new ArrayBlockingQueue<>(capacity); this.reserve = capacity / 5;
  }

  public void append(LogRecord r) {                  // runs on the request thread
    boolean low = r.level().compareTo(LogLevel.WARN) < 0;
    if (low && policy == OverflowPolicy.DROP) {
      if (queue.remainingCapacity() <= reserve || !queue.offer(r)) dropped.incrementAndGet();
      return;
    }
    try { queue.put(r); }                            // WARN/ERROR: wait for space
    catch (InterruptedException e) { Thread.currentThread().interrupt(); }
  }
  private void drain() {                             // the only consumer
    try {
      while (true) delegate.append(queue.take());
    } catch (InterruptedException stopping) {
      for (LogRecord r; (r = queue.poll()) != null; ) delegate.append(r);   // flush the tail
    }
    delegate.stop();                                 // after the tail, never before
  }
  public void start() { delegate.start(); worker.start(); }
  public void stop() { worker.interrupt(); }         // drain() flushes, then stops delegate
}`,
      notes: [
        { line: 3, text: "Bounded on purpose. An unbounded queue turns a slow disk into an OutOfMemoryError." },
        { line: 16, text: "Above 80% full, INFO and below are dropped and counted. `offer` never waits." },
        { line: 19, text: "WARN and ERROR use `put`: they may wait for room, but they are never dropped." },
        { line: 26, text: "On shutdown, the worker writes what is left. The last lines often explain the crash." },
      ],
    },
    {
      classId: 'rolling',
      code: `@RequiredArgsConstructor
public class RollingFileAppender implements Appender {
  private final Layout layout;
  private final Path file;
  private final long maxBytes;
  private final ReentrantLock lock = new ReentrantLock();
  private OutputStream out;                          // guarded by lock
  private long written;                              // guarded by lock

  public void append(LogRecord r) {
    byte[] line = layout.format(r).getBytes(UTF_8); // format outside the lock
    lock.lock();
    try {
      if (written + line.length > maxBytes) rollOver();
      out.write(line);
      written += line.length;
    } catch (IOException e) {
      System.err.println("log write failed: " + e);   // never throw into business code
    } finally {
      lock.unlock();
    }
  }

  private void rollOver() throws IOException {      // caller holds the lock
    out.close();
    Path old = file.resolveSibling(file.getFileName() + "." + Instant.now().toEpochMilli());
    Files.move(file, old);
    out = Files.newOutputStream(file, CREATE_NEW);
    written = 0;
  }
  // start() opens the file and reads its size. stop() closes it. Both take the lock.
}`,
      notes: [
        { line: 11, text: "Formatting is the slow part, and it needs no shared state. Keep it out of the lock." },
        { line: 12, text: "One lock per file: a line is written whole, and rollover never races a write." },
        { line: 18, text: "Logging must never break the request. Report the failure and carry on." },
        { line: 27, text: "Rename, then open a fresh file. Behind `AsyncAppender`, only the worker thread gets here." },
      ],
    },
  ],
  seq: [
    {
      title: 'log.info through an async rolling file',
      actors: [
        { id: 'client', label: ':OrderService' },
        { id: 'logger', label: ':Logger' },
        { id: 'record', label: ':LogRecord' },
        { id: 'filter', label: ':ThresholdFilter' },
        { id: 'async', label: ':AsyncAppender' },
        { id: 'rolling', label: ':RollingFileAppender' },
      ],
      steps: [
        { from: 'client', to: 'logger', call: 'info("order {} paid", id)', say: 'The service logs that an order was paid.', codeOf: 'logger', line: 15 },
        { from: 'logger', to: 'logger', call: 'isEnabled(INFO)', say: 'One comparison. The level is INFO, so the call goes on.', codeOf: 'logger', line: 20 },
        { from: 'logger', to: 'record', call: 'LogRecord.of(name, INFO, fmt, args)', say: 'The logger builds an immutable record with the text and a copy of the MDC.', codeOf: 'record', line: 4 },
        { from: 'logger', to: 'filter', call: 'decide(r)', say: 'The filter chain looks at the record.', codeOf: 'logger', line: 23 },
        { from: 'filter', to: 'logger', call: 'NEUTRAL', ret: true, say: 'INFO is above the minimum, so the filter passes it on.', codeOf: 'filter', line: 13 },
        { from: 'logger', to: 'async', call: 'append(r)', say: 'The root logger holds the async appender, so the record goes there.', codeOf: 'logger', line: 28 },
        { from: 'async', to: 'async', call: 'queue.offer(r)', say: 'The record is queued in microseconds. The request thread returns.', codeOf: 'async', line: 16 },
        { from: 'async', to: 'rolling', call: 'append(queue.take())', say: 'Later, the worker thread takes the record and passes it to the file appender.', codeOf: 'async', line: 24 },
        { from: 'rolling', to: 'rolling', call: 'rollOver()', say: 'If the file is past its size limit, it is renamed and a new one is opened.', codeOf: 'rolling', line: 14 },
      ],
    },
    {
      title: 'The disk stalls and the queue fills',
      actors: [
        { id: 'client', label: ':OrderService' },
        { id: 'logger', label: ':Logger' },
        { id: 'async', label: ':AsyncAppender' },
        { id: 'rolling', label: ':RollingFileAppender' },
      ],
      steps: [
        { from: 'async', to: 'rolling', call: 'append(r)', say: 'The worker is stuck inside a slow disk write, so the queue stops draining.', codeOf: 'rolling', line: 15 },
        { from: 'client', to: 'logger', call: 'info("cart {}", id)', say: 'A request logs an INFO line.', codeOf: 'logger', line: 15 },
        { from: 'logger', to: 'async', call: 'append(r)', say: 'The record reaches the async appender.', codeOf: 'logger', line: 28 },
        { from: 'async', to: 'async', call: 'remainingCapacity() <= reserve', say: 'The queue is over 80% full, so the INFO line is dropped and counted.', codeOf: 'async', line: 16 },
        { from: 'async', to: 'logger', call: 'return', ret: true, say: 'The request thread is not slowed down at all.', codeOf: 'async', line: 17 },
        { from: 'client', to: 'logger', call: 'error("payment failed {}", id)', say: 'Another request logs an ERROR.', codeOf: 'logger', line: 16 },
        { from: 'logger', to: 'async', call: 'append(r)', say: 'The ERROR reaches the async appender.', codeOf: 'logger', line: 28 },
        { from: 'async', to: 'async', call: 'queue.put(r)', say: 'It goes into the reserved space, or waits for room. It is never dropped.', codeOf: 'async', line: 19 },
        { from: 'async', to: 'rolling', call: 'append(queue.take())', say: 'The disk recovers and the worker drains the queue in order.', codeOf: 'async', line: 24 },
      ],
    },
  ],
  responsibilities: {
    id: 'l-resp',
    prompt: 'Drag each responsibility to the class that should own it.',
    buckets: [
      { id: 'factory', label: 'LoggerFactory', sub: 'one logger per name' },
      { id: 'logger', label: 'Logger', sub: 'the API app code calls' },
      { id: 'async', label: 'AsyncAppender', sub: 'queue + worker' },
      { id: 'rolling', label: 'RollingFileAppender', sub: 'the file' },
      { id: 'mdc', label: 'MDC', sub: 'per-thread context' },
    ],
    items: [
      { id: 'r1', text: 'Returns the same logger every time for the same name', bucket: 'factory', why: "It owns the cache, and `computeIfAbsent` creates each logger once." },
      { id: 'r2', text: 'Pushes a new level to loggers callers already hold', bucket: 'factory', why: "Only the factory knows every logger it handed out." },
      { id: 'r3', text: 'Skips a disabled call with a single comparison', bucket: 'logger', why: "The level is a field of the logger, checked before any work." },
      { id: 'r4', text: 'Passes the record up to the parent logger\'s appenders', bucket: 'logger', why: "Each logger knows its parent and whether it is additive." },
      { id: 'r5', text: 'Drops INFO lines when the queue is over 80% full', bucket: 'async', why: "The overflow policy belongs to the class that owns the queue." },
      { id: 'r6', text: 'Writes the records still queued at shutdown', bucket: 'async', why: "Only the worker of the queue can drain it before the delegate stops." },
      { id: 'r7', text: 'Renames the file and opens a new one past maxBytes', bucket: 'rolling', why: "Rollover is file logic, done under the same lock as writes." },
      { id: 'r8', text: 'Stops two lines from mixing in the middle', bucket: 'rolling', why: "Its lock makes each write whole. The logger knows nothing about files." },
      { id: 'r9', text: 'Remembers the request id for the current thread', bucket: 'mdc', why: "A `ThreadLocal` map, filled at the start of each request and cleared at the end." },
    ],
  },
  codeReview: [
    {
      id: 'l-cr-live-mdc',
      q: 'Under load, some async log lines show another request\'s id, or none. Why?',
      code: `public static LogRecord of(String logger, LogLevel l, String fmt, Object[] args) {
  return new LogRecord(Instant.now(), l, logger,
      Thread.currentThread().getName(),
      format(fmt, args),
      MDC.liveMap());          // the thread's own HashMap, not a copy
}`,
      options: [
        'Instant.now() is not thread-safe, so concurrent calls can return another thread\'s timestamp',
        'The record keeps the request thread\'s live MDC map; by the time the worker formats it, the map was cleared or reused',
        'The thread name is read on the request thread; it should be read on the worker so it matches',
        'MDC uses a plain HashMap; a ConcurrentHashMap would stop the wrong ids from showing up',
      ],
      answer: 1,
      why: "The worker reads the map later, on another thread. The request thread has moved on by then. Copy the MDC when the record is made. A `ConcurrentHashMap` would stop corruption but still show the wrong id.",
    },
    {
      id: 'l-cr-recursive',
      q: 'This getLogger creates parents lazily. What goes wrong?',
      code: `public Logger getLogger(String name) {
  return cache.computeIfAbsent(name, n -> {
    Logger parent = n.equals(ROOT) ? null : getLogger(parentOf(n));
    return new Logger(n, parent, config.levelFor(n), config.appendersFor(n));
  });
}`,
      options: [
        'Nothing: computeIfAbsent is atomic, so each logger and its parents are created exactly once',
        'The lambda calls getLogger, which modifies the same map inside computeIfAbsent; that can throw "Recursive update" or hang',
        'computeIfAbsent runs the lambda on every call, so a new Logger is built and config re-read each time',
        'The parent is created before the child, so the child misses later level changes on the parent',
      ],
      answer: 1,
      why: "The mapping function must not modify the map. On Java 9+ this can throw `IllegalStateException: Recursive update`; on Java 8 it could spin forever. Create the parent first, outside the lambda.",
    },
    {
      id: 'l-cr-unbounded',
      q: 'A teammate makes logging "never block". What happens when the disk slows down for a minute?',
      code: `public class BackgroundLogger {
  private final BlockingQueue<String> queue = new LinkedBlockingQueue<>();

  public void info(String fmt, Object... args) {
    queue.offer(Instant.now() + " INFO " + String.format(fmt, args));
  }

  void drain() throws InterruptedException {
    while (true) file.write(queue.take());
  }
}`,
      options: [
        'Nothing: offer never blocks, so requests stay fast and the writer catches up when the disk recovers',
        'The queue is unbounded, so it grows until the JVM runs out of memory; it also formats lines even when INFO is off',
        'LinkedBlockingQueue is not safe with many producers, so lines from different requests interleave',
        'take() spins on an empty queue, so the writer thread burns a full core while the disk is slow',
      ],
      answer: 1,
      why: "An unbounded queue only delays the failure, and an OOM takes down the whole service. Use a bounded queue with a clear policy: drop and count low levels, keep WARN and ERROR. Check the level before formatting.",
    },
  ],
};

export default x;
