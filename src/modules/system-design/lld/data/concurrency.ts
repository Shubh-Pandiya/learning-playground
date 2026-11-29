import type { ConcurrencyTopic, StateMachine } from '../types';

export const CONCURRENCY: ConcurrencyTopic[] = [
  {
    id: 'check-then-act',
    title: 'Race conditions and check-then-act',
    hook: 'Two users see seat A7 as free, both click "Book", both get a confirmation. Every LLD problem with a shared resource has this bug until you design it out.',
    body: [
      'A race condition is when correctness depends on the interleaving of threads. The most common shape in LLD answers is **check-then-act**: read a condition (`isFree()`), then act on it (`book()`), with a gap in between where another thread can invalidate the check. **Read-modify-write** (`count++`, `balance -= amt`) is the same bug in one line: it is a load, an add and a store.',
      'The fix is to make the check and the act one atomic step: hold a lock across both, use a compare-and-set (`AtomicReference.compareAndSet(FREE, held)`), use an atomic map operation (`putIfAbsent`), or push the decision into the database with a conditional `UPDATE … WHERE status = \'FREE\'` or a unique constraint.',
      'Making each method `synchronized` on its own does not help: `isFree()` and `book()` are each atomic, but the sequence is not. Atomicity has to cover the whole invariant.',
    ],
    bullets: [
      'Look for: `if (map.get(k) == null) map.put(k, v)`, `if (!seat.isBooked()) seat.book()`, `if (balance >= amt) balance -= amt`.',
      'Lazy initialisation (`if (instance == null) instance = new …`) is check-then-act too.',
      'Thread-safe classes compose into thread-unsafe sequences.',
    ],
    code: `// BROKEN: two threads can both pass the check
if (seat.getStatus() == FREE) {
    seat.setStatus(HELD);           // gap above lets another thread in
    holds.put(seat.id(), userId);
}

// FIXED: check and act in one atomic step
if (seat.status().compareAndSet(FREE, HELD)) {
    holds.put(seat.id(), userId);
} else {
    throw new SeatUnavailableException(seat.id());
}`,
    insight: 'In an interview, name the race before the interviewer does: point at the exact two lines with a gap between them and say which atomic primitive closes it.',
  },
  {
    id: 'visibility',
    title: 'Visibility, volatile and happens-before',
    hook: 'A worker loops on `while (running)` and never stops after another thread sets `running = false`. Nothing is wrong with the logic; the write is simply never guaranteed to be seen.',
    body: [
      'Under the Java Memory Model (JLS chapter 17), a write by one thread is guaranteed visible to a read by another only if the write **happens-before** the read. Without that edge, the JIT may hoist the read out of the loop and CPUs may reorder or buffer stores, so a thread can see stale values forever or see a half-published object.',
      'Happens-before edges come from: program order within one thread; unlocking a monitor before a later lock of the same monitor; a `volatile` write before a later read of that variable; `Thread.start()` before the started thread\'s actions; a thread\'s actions before another thread returns from `join()` on it; and the `java.util.concurrent` hand-offs (putting into a `BlockingQueue`, completing a `Future`). Properly constructed objects\' `final` fields are visible without synchronization if `this` does not escape the constructor.',
      '`volatile` gives visibility and ordering, **not atomicity**: `volatileCount++` is still a lost-update race. Use it for flags and for safely publishing an immutable object reference; use atomics or locks for compound updates.',
    ],
    code: `class ConfigHolder {
    private volatile Config current;          // safe publication
    void reload() { current = Config.load(); } // writer: build fully, then publish
    Config get() { return current; }           // readers always see a complete Config
}

class Poller implements Runnable {
    private volatile boolean running = true;  // without volatile: may loop forever
    public void run() { while (running) poll(); }
    void stop() { running = false; }
}`,
    insight: 'Every concurrency answer is two questions: is the update atomic, and is the result visible? Locks answer both; `volatile` answers only the second.',
  },
  {
    id: 'locks',
    title: '`synchronized` vs `ReentrantLock` vs read-write and stamped locks',
    hook: 'Picking a lock is a requirements question: do you need a timeout, interruptibility, multiple wait conditions, or many concurrent readers?',
    body: [
      '`synchronized` is reentrant, block-structured and released automatically even when an exception is thrown. It is the right default for short critical sections. Since JDK 24 (JEP 491) it no longer pins virtual threads to their carrier; on JDK 21–23, blocking inside `synchronized` pins, which is a reason to prefer `ReentrantLock` there.',
      '`ReentrantLock` adds `tryLock(timeout)`, `lockInterruptibly()`, an optional fairness policy and multiple `Condition`s (for example `notFull` and `notEmpty` on one buffer). The price: you must `unlock()` in a `finally` block yourself.',
      '`ReentrantReadWriteLock` allows many readers or one writer, useful for read-mostly state such as a routing table or an in-memory catalogue; a write lock can be downgraded to a read lock, but upgrading read to write deadlocks. `StampedLock` adds optimistic reads (`tryOptimisticRead()` then `validate(stamp)`) that take no lock at all, but it is not reentrant and has no `Condition`s.',
    ],
    code: `private final ReentrantLock lock = new ReentrantLock();

boolean reserve(Seat seat, Duration wait) throws InterruptedException {
    if (!lock.tryLock(wait.toMillis(), TimeUnit.MILLISECONDS)) {
        return false;                     // back off instead of blocking forever
    }
    try {
        return seat.tryHold();
    } finally {
        lock.unlock();                    // always in finally
    }
}`,
    insight: 'Start with `synchronized` on the smallest scope that covers the invariant; reach for `ReentrantLock` only when you can name the feature you need (timeout, interrupt, conditions).',
  },
  {
    id: 'cas-optimistic',
    title: 'Atomics, CAS and optimistic locking',
    hook: 'Most contention is rare. Optimistic concurrency bets on that: do the work without locking, then commit only if nobody changed the data in the meantime.',
    body: [
      'Atomic classes (`AtomicInteger`, `AtomicLong`, `AtomicReference`) use hardware **compare-and-swap**: "set to new only if it is still expected". On failure you re-read and retry, usually via `updateAndGet` or `accumulateAndGet`. For hot counters written by many threads, `LongAdder` spreads updates across cells and beats `AtomicLong`.',
      'The same idea at the database level is a **version column**: `UPDATE booking SET status = ?, version = version + 1 WHERE id = ? AND version = ?`. Zero rows updated means someone else won; reload and retry or report a conflict. JPA does this with `@Version` and throws `OptimisticLockException` (Spring wraps it as `ObjectOptimisticLockingFailureException`).',
      'Optimistic is ideal for low contention and short work. Under heavy contention retries waste work and can starve one thread; switch to a lock or a queue there. CAS on references can suffer ABA (value changed A to B to A); `AtomicStampedReference` or a version number fixes it.',
    ],
    code: `@Entity
class Wallet {
    @Id Long id;
    @Version long version;     // JPA adds "AND version = ?" to every UPDATE
    long balancePaise;
}

@Retryable(retryFor = ObjectOptimisticLockingFailureException.class, maxAttempts = 3)
@Transactional
public void debit(long walletId, long paise) {
    Wallet w = wallets.findById(walletId).orElseThrow();
    if (w.balancePaise < paise) throw new InsufficientFundsException();
    w.balancePaise -= paise;   // flush fails if another tx committed first
}`,
    insight: 'Optimistic vs pessimistic is a bet on contention: say how often two writers collide on the same row, then pick.',
  },
  {
    id: 'deadlock',
    title: 'Deadlock: Coffman conditions, lock ordering and `tryLock`',
    hook: 'Transfer A→B locks A then B; transfer B→A locks B then A. Run them together and both threads wait forever.',
    body: [
      'A deadlock needs all four **Coffman conditions**: mutual exclusion (a resource is held exclusively), hold and wait (a thread holds one lock while waiting for another), no preemption (locks cannot be taken away), and circular wait (a cycle of threads each waiting on the next). Break any one and deadlock is impossible.',
      'The practical fix is a **global lock order**, which breaks circular wait: always lock accounts in ascending id order, whatever the direction of the transfer. Where an order is hard to define, `tryLock` with a timeout breaks hold-and-wait: on failure, release everything, back off with jitter and retry.',
      'Databases detect deadlocks and abort one transaction (PostgreSQL raises `40P01`, MySQL error 1213), so the application must retry. In the JVM, a thread dump (`jstack` or `jcmd <pid> Thread.print`) reports "Found one Java-level deadlock" with the cycle.',
    ],
    code: `void transfer(Account from, Account to, Money amt) {
    Account first  = from.id() < to.id() ? from : to;   // global order by id
    Account second = first == from ? to : from;
    synchronized (first) {
        synchronized (second) {
            from.debit(amt);
            to.credit(amt);
        }
    }
}`,
    insight: 'Never call out to unknown code (listeners, callbacks, remote calls) while holding a lock: you cannot know what it locks, so you cannot keep a global order.',
  },
  {
    id: 'thread-pools',
    title: 'Thread pools, bounded queues and rejection policies',
    hook: '`Executors.newFixedThreadPool(20)` looks safe, until a slow downstream makes its unbounded queue hold two million tasks and the service dies with an `OutOfMemoryError`.',
    body: [
      '`ThreadPoolExecutor` runs up to `corePoolSize` threads, then **queues** tasks, and creates threads beyond core (up to `maximumPoolSize`) only when the queue is full. So with an unbounded `LinkedBlockingQueue` (what `newFixedThreadPool` uses) the maximum is never reached and memory is the only limit. `newCachedThreadPool` has the opposite risk: a `SynchronousQueue` and an effectively unbounded thread count.',
      'Build pools explicitly with a **bounded** `ArrayBlockingQueue` and a deliberate `RejectedExecutionHandler`: `AbortPolicy` (default; throws `RejectedExecutionException`), `CallerRunsPolicy` (the submitting thread runs the task, a simple form of backpressure), `DiscardPolicy` and `DiscardOldestPolicy` (silently drop; only for work that is safe to lose).',
      'Size CPU-bound pools near the core count and I/O-bound pools by Little\'s law (threads ≈ throughput × latency). On JDK 21+, virtual threads (`Executors.newVirtualThreadPerTaskExecutor()`) remove the thread-count limit for blocking I/O, so bound the scarce downstream resource with a `Semaphore` or connection pool instead.',
    ],
    code: `ThreadPoolExecutor notificationPool = new ThreadPoolExecutor(
    8, 32,                                   // core, max
    60, TimeUnit.SECONDS,                    // idle timeout for non-core threads
    new ArrayBlockingQueue<>(1_000),         // bounded: memory cannot explode
    new ThreadFactoryBuilder().setNameFormat("notify-%d").build(), // Guava
    new ThreadPoolExecutor.CallerRunsPolicy()); // backpressure when saturated`,
    insight: 'Every queue in a design needs a bound and a policy for "full": block, reject, drop or shed load. Saying which one, and why, is an SDE-3 signal.',
  },
  {
    id: 'producer-consumer',
    title: 'Producer–consumer with `BlockingQueue`',
    hook: 'Order placement must return fast, but sending confirmations, updating search and pushing analytics are slow. Decouple them with a queue between producers and consumers.',
    body: [
      'A `BlockingQueue` encapsulates the lock and the two wait conditions for you: `put()` blocks when full, `take()` blocks when empty, and `offer(e, timeout)` and `poll(timeout)` give up after a deadline. Everything put into the queue happens-before it is taken, so consumers see fully built objects.',
      'Choose `ArrayBlockingQueue` for a fixed bound with one lock, `LinkedBlockingQueue` with an explicit capacity for separate put and take locks (higher throughput), `PriorityBlockingQueue` for priority (unbounded, so guard it), and `DelayQueue` for "run at time T", such as releasing expired seat holds.',
      'Shut down cleanly with a **poison pill** (one per consumer) or by interrupting consumers and restoring the interrupt flag. In-process queues lose messages on a crash, so anything that must survive a restart (payment events) belongs in Kafka, SQS or an outbox table.',
    ],
    code: `BlockingQueue<OrderPlaced> events = new LinkedBlockingQueue<>(10_000);

// producer (request thread): fail fast instead of blocking the request
if (!events.offer(evt, 50, TimeUnit.MILLISECONDS)) metrics.increment("events.dropped");

// consumer
while (!Thread.currentThread().isInterrupted()) {
    OrderPlaced e = events.take();      // blocks while empty
    if (e == OrderPlaced.POISON) break;
    notifier.sendConfirmation(e);
}`,
    insight: 'A bounded queue turns a speed mismatch into an explicit decision; an unbounded one turns it into an outage later.',
  },
  {
    id: 'chm',
    title: '`ConcurrentHashMap` and atomic `compute` / `merge`',
    hook: '"I used `ConcurrentHashMap`, so it is thread-safe." Not if you call `get` and then `put`.',
    body: [
      '`ConcurrentHashMap` makes each single operation thread-safe and lets reads proceed without locking, but a `get` followed by a `put` is still check-then-act. Use its atomic compound operations instead: `putIfAbsent`, `computeIfAbsent`, `compute`, `merge`, and `replace(k, old, new)`.',
      'The remapping function runs while the bin is locked, so keep it short, free of I/O, and never let it modify the same map (that can throw `IllegalStateException: Recursive update` or deadlock). Null keys and values are not allowed, and `size()` is only an estimate under concurrent updates.',
      '`Collections.synchronizedMap` locks the whole map on every call and still needs external synchronization for compound actions and iteration; prefer `ConcurrentHashMap` for shared caches, rate-limit counters and session registries.',
    ],
    code: `ConcurrentHashMap<String, LongAdder> hitsPerUser = new ConcurrentHashMap<>();
ConcurrentHashMap<String, TokenBucket> buckets = new ConcurrentHashMap<>();

void record(String userId) {
    hitsPerUser.computeIfAbsent(userId, k -> new LongAdder()).increment();
}

boolean allow(String userId) {
    TokenBucket b = buckets.computeIfAbsent(userId, k -> new TokenBucket(100, 10));
    return b.tryConsume();   // the bucket itself must be thread-safe
}`,
    insight: 'A thread-safe container does not make the objects inside it thread-safe: the map hands every thread the same `TokenBucket`.',
  },
  {
    id: 'immutability',
    title: 'Immutability and thread confinement',
    hook: 'The cheapest lock is the one you never need: data that cannot change, or data only one thread can see.',
    body: [
      'An immutable object (all fields `final`, no setters, defensive copies of mutable inputs such as `List.copyOf(lines)`, `this` not leaked during construction) is thread-safe by construction and can be shared freely. Records, `String`, `BigDecimal`, `java.time` types and `DateTimeFormatter` are immutable; `SimpleDateFormat` is not, which is a classic production bug when it is shared as a static field.',
      'To change shared state, build a new immutable snapshot and swap one reference atomically (`volatile` field or `AtomicReference`): readers see either the old or the new configuration, never a mix. This copy-on-write approach is how `CopyOnWriteArrayList` works and suits read-mostly data such as feature flags and routing tables.',
      '**Confinement** means not sharing at all: local variables (stack confinement), request-scoped objects, or `ThreadLocal`. With pooled threads, always `remove()` a `ThreadLocal` in a `finally`, or it leaks values into the next request; with virtual threads, prefer passing context explicitly or `ScopedValue` on recent JDKs.',
    ],
    code: `record PricingRules(Map<Sku, Money> prices, Instant loadedAt) {
    PricingRules {
        prices = Map.copyOf(prices);       // defensive, unmodifiable copy
    }
}

class PricingService {
    private final AtomicReference<PricingRules> rules = new AtomicReference<>(PricingRules.load());
    Money price(Sku sku) { return rules.get().prices().get(sku); }   // lock-free read
    void reload() { rules.set(PricingRules.load()); }                 // atomic swap
}`,
    insight: 'Before adding a lock, ask whether the state must be shared and whether it must be mutable; a "no" to either removes the race entirely.',
  },
  {
    id: 'db-locking',
    title: 'Database locking: `SELECT … FOR UPDATE` vs optimistic versions',
    hook: 'Your seat-booking service runs on six pods. A `synchronized` block protects one JVM; the double booking happens across two.',
    body: [
      'Once there is more than one instance, in-JVM locks are not enough: the database (or a distributed lock with fencing tokens) must arbitrate. **Pessimistic**: `SELECT … FROM seat WHERE id = ? FOR UPDATE` inside a transaction locks the row until commit, so the second booker waits and then sees it is taken. In JPA that is `@Lock(LockModeType.PESSIMISTIC_WRITE)`. **Optimistic**: a version column, as in the CAS topic; losers get zero rows updated and retry or fail.',
      'Pick pessimistic when contention is high and retries are expensive (hot seats at a concert release, inventory of the last units); pick optimistic when conflicts are rare (profile edits, most orders). For "give me any free seat", `FOR UPDATE SKIP LOCKED` (PostgreSQL 9.5+, MySQL 8.0+) lets concurrent bookers grab different rows instead of queueing on the same one.',
      'Keep locking transactions short (no remote calls such as payment inside them: hold the seat, commit, then pay), lock rows in a consistent order to avoid deadlocks, and back everything with a **unique constraint** (for example `UNIQUE(show_id, seat_id)` on confirmed bookings) as the last line of defence.',
    ],
    code: `-- pessimistic: the second transaction blocks here until the first commits
BEGIN;
SELECT status FROM seat WHERE show_id = 42 AND seat_no = 'A7' FOR UPDATE;
UPDATE seat SET status = 'HELD', held_by = :user, hold_expires = now() + interval '10 minutes'
 WHERE show_id = 42 AND seat_no = 'A7' AND status = 'AVAILABLE';
COMMIT;

-- optimistic: no lock; 0 rows updated means someone else won
UPDATE seat SET status = 'HELD', version = version + 1
 WHERE show_id = 42 AND seat_no = 'A7' AND version = :seenVersion;`,
    insight: 'In an LLD round, show the in-memory lock for the single-process design, then say plainly that with N instances the database row (or a constraint) is the real lock.',
  },
];

export const MACHINES: StateMachine[] = [
  {
    id: 'order',
    title: 'Order lifecycle',
    context: 'An e-commerce order from checkout to delivery. Payment arrives by webhook and may be duplicated or late; cancellation after payment must refund. Model it as an enum plus a transition table (or the State pattern) so illegal moves fail loudly.',
    states: [
      { id: 'created', label: 'CREATED' },
      { id: 'paid', label: 'PAID' },
      { id: 'shipped', label: 'SHIPPED' },
      { id: 'delivered', label: 'DELIVERED' },
      { id: 'cancelled', label: 'CANCELLED', terminal: true },
      { id: 'refunded', label: 'REFUNDED', terminal: true },
    ],
    initial: 'created',
    events: ['pay', 'cancel', 'ship', 'deliver', 'refund'],
    transitions: [
      { from: 'created', event: 'pay', to: 'paid', note: 'Payment webhook confirmed; reserve stock for real.' },
      { from: 'created', event: 'cancel', to: 'cancelled', note: 'Nothing captured yet, so nothing to refund; release reserved stock.' },
      { from: 'paid', event: 'ship', to: 'shipped', note: 'Handed to the courier with an AWB number.' },
      { from: 'paid', event: 'cancel', to: 'refunded', note: 'Cancelling a paid order issues a full refund through the gateway.' },
      { from: 'shipped', event: 'deliver', to: 'delivered', note: 'Courier proof of delivery received.' },
      { from: 'delivered', event: 'refund', to: 'refunded', note: 'Return accepted within the return window.' },
    ],
    rejects: [
      { state: 'created', event: 'ship', why: 'Cannot ship an unpaid order. If cash-on-delivery is added, model it as its own event or state, not as a bypass.' },
      { state: 'paid', event: 'pay', why: 'A duplicate payment webhook. The transition is rejected, but the handler must be **idempotent**: return 200 to the gateway and do nothing, or the gateway keeps retrying.' },
      { state: 'shipped', event: 'cancel', why: 'The parcel is with the courier. Cancelling now needs a return-to-origin flow; until delivery, the customer can refuse it, which comes back as a return.' },
      { state: 'cancelled', event: 'pay', why: 'A late payment for a cancelled order. Do not resurrect the order: record the payment and trigger an automatic refund.' },
      { state: 'delivered', event: 'cancel', why: 'After delivery, the only way back is a return (`refund`), which carries its own checks such as the return window and item condition.' },
      { state: 'refunded', event: 'refund', why: 'Already refunded. Refund requests need an idempotency key so a retried API call cannot pay the customer twice.' },
    ],
    insight: 'Persist the status with a version column and apply transitions as `UPDATE … WHERE id = ? AND status = ?`. The state machine defines which moves are legal; the conditional update makes them safe when webhooks and user clicks race.',
  },
  {
    id: 'seat-hold',
    title: 'Seat hold with expiry',
    context: 'One seat for one show in a booking system. A user holds a seat for 10 minutes while paying; the hold either becomes a booking or expires. Holds race with other users and with the expiry job.',
    states: [
      { id: 'available', label: 'AVAILABLE' },
      { id: 'held', label: 'HELD' },
      { id: 'booked', label: 'BOOKED' },
    ],
    initial: 'available',
    events: ['hold', 'confirm', 'release', 'expire', 'cancel'],
    transitions: [
      { from: 'available', event: 'hold', to: 'held', note: 'Atomic `AVAILABLE→HELD` (CAS or conditional `UPDATE`); store `heldBy` and `expiresAt`.' },
      { from: 'held', event: 'confirm', to: 'booked', note: 'Payment succeeded and the caller is the holder and the hold has not expired.' },
      { from: 'held', event: 'release', to: 'available', note: 'User backs out or payment fails.' },
      { from: 'held', event: 'expire', to: 'available', note: 'The expiry job (or a `DelayQueue`) frees the seat after 10 minutes.' },
      { from: 'booked', event: 'cancel', to: 'available', note: 'Booking cancelled within policy; refund is a separate flow.' },
    ],
    rejects: [
      { state: 'held', event: 'hold', why: 'Another user holds the seat. The CAS from `AVAILABLE` fails, so the second user gets "seat just taken" instead of a silent overwrite.' },
      { state: 'available', event: 'confirm', why: 'The hold expired before payment completed. Confirm must check holder and expiry; the payment is refunded or the user is offered another seat.' },
      { state: 'booked', event: 'hold', why: 'The seat is sold. This is the double-booking bug the whole design prevents.' },
      { state: 'booked', event: 'expire', why: 'The expiry timer fired late for a hold that was already confirmed. The job must use `UPDATE … WHERE status = \'HELD\' AND hold_id = ?` so a stale timer cannot free a sold seat.' },
      { state: 'available', event: 'release', why: 'Nothing to release; a duplicate or late "back" click should be a harmless no-op in the API.' },
    ],
    insight: 'Every transition out of `HELD` races with every other one (confirm vs expire vs release). Make each one a conditional update keyed by the hold id, and exactly one of them wins.',
  },
  {
    id: 'vending',
    title: 'Vending machine',
    context: 'The textbook State pattern problem: the same button does different things depending on the machine\'s state. Each state becomes a class (`IdleState`, `HasCreditState`, …) implementing one `VendingState` interface.',
    states: [
      { id: 'idle', label: 'Idle' },
      { id: 'credit', label: 'HasCredit' },
      { id: 'dispensing', label: 'Dispensing' },
      { id: 'out', label: 'OutOfService' },
    ],
    initial: 'idle',
    events: ['insertCoin', 'select', 'cancel', 'dispensed', 'fault', 'service'],
    transitions: [
      { from: 'idle', event: 'insertCoin', to: 'credit', note: 'Credit is recorded; the display shows the balance.' },
      { from: 'credit', event: 'insertCoin', to: 'credit', note: 'More credit; same state.' },
      { from: 'credit', event: 'select', to: 'dispensing', note: 'Guard: credit ≥ price and slot in stock; otherwise the state shows a message and stays.' },
      { from: 'credit', event: 'cancel', to: 'idle', note: 'All credit is returned.' },
      { from: 'dispensing', event: 'dispensed', to: 'idle', note: 'Item dropped; change is returned.' },
      { from: 'dispensing', event: 'fault', to: 'out', note: 'Motor jam detected; credit is refunded and a technician is alerted.' },
      { from: 'out', event: 'service', to: 'idle', note: 'Technician resets the machine.' },
    ],
    rejects: [
      { state: 'idle', event: 'select', why: 'No credit. `IdleState.select()` just shows the price; no `if (state == …)` checks anywhere else.' },
      { state: 'dispensing', event: 'insertCoin', why: 'The coin acceptor is disabled while dispensing, so the coin drops to the return tray.' },
      { state: 'dispensing', event: 'cancel', why: 'The item is already committed to the motor; cancelling now would refund money for an item the user also gets.' },
      { state: 'out', event: 'insertCoin', why: 'Out of service: coins are returned immediately and the display says so.' },
      { state: 'idle', event: 'dispensed', why: 'A spurious sensor signal with no sale in progress; log it as a hardware anomaly.' },
    ],
    insight: 'The State pattern pays off when many events behave differently per state. With 4 states and 6 events, a 24-cell `switch` becomes 4 small classes, and adding `Maintenance` is one new class.',
  },
  {
    id: 'atm',
    title: 'ATM session',
    context: 'One customer session at an ATM: card, PIN, withdrawal. Money movement must stay consistent with the bank host even when the customer walks away or the dispenser fails.',
    states: [
      { id: 'idle', label: 'Idle' },
      { id: 'card', label: 'CardInserted' },
      { id: 'auth', label: 'Authenticated' },
      { id: 'dispensing', label: 'Dispensing' },
      { id: 'retained', label: 'CardRetained', terminal: true },
    ],
    initial: 'idle',
    events: ['insertCard', 'pinOk', 'pinWrong', 'pinLocked', 'withdraw', 'cashTaken', 'eject', 'timeout'],
    transitions: [
      { from: 'idle', event: 'insertCard', to: 'card', note: 'Card read; session starts with attempts = 0.' },
      { from: 'card', event: 'pinOk', to: 'auth', note: 'The host verified the PIN.' },
      { from: 'card', event: 'pinWrong', to: 'card', note: 'Wrong PIN, attempts left; the counter lives on the bank host, not the ATM.' },
      { from: 'card', event: 'pinLocked', to: 'retained', note: 'Third wrong PIN: the host blocks the card and the ATM keeps it.' },
      { from: 'card', event: 'eject', to: 'idle', note: 'Customer cancels before authenticating.' },
      { from: 'auth', event: 'withdraw', to: 'dispensing', note: 'The host approves and debits first, then the ATM counts notes.' },
      { from: 'auth', event: 'eject', to: 'idle', note: 'Customer ends the session.' },
      { from: 'dispensing', event: 'cashTaken', to: 'idle', note: 'The card was returned before cash was presented, so the session ends.' },
      { from: 'dispensing', event: 'timeout', to: 'idle', note: 'Cash not taken in 30 s: notes are retracted and a reversal is sent to the host.' },
    ],
    rejects: [
      { state: 'idle', event: 'withdraw', why: 'No session: there is no authenticated account to debit.' },
      { state: 'card', event: 'withdraw', why: 'Not authenticated. Each state exposes only the operations it allows, so this button is not even shown.' },
      { state: 'auth', event: 'insertCard', why: 'The card slot is occupied by the current session.' },
      { state: 'dispensing', event: 'eject', why: 'The debit is already posted and notes are being counted; the way out is `cashTaken` or `timeout` with a reversal, never a silent cancel.' },
      { state: 'dispensing', event: 'withdraw', why: 'One transaction at a time; a second withdrawal starts only after this one is settled.' },
      { state: 'auth', event: 'pinWrong', why: 'The PIN was already verified for this session; re-entry is not part of the flow.' },
    ],
    insight: 'The dangerous transitions are the ones that move money. Debit on the host before dispensing, and make every failure path after the debit (timeout, jam) post a compensating reversal: a local state machine coordinating with a remote ledger.',
  },
];
