import type { PatternLab } from '../../types';

const lab: PatternLab = {
  id: 'singleton',
  plain:
    "Some objects are expensive to build and should exist only once, like parsed config rules. If two threads build it at the same moment, you get two copies. Singleton means one instance, built safely, reachable from one place.",
  analogy: {
    title: "The office's one printer queue",
    text: "Everyone sends print jobs to the same queue. Nobody builds a private queue at their desk. If two queues existed, jobs would collide on the same printer.",
  },
  terms: [
    { term: 'Singleton', means: "A class that allows only one object of itself per JVM, through a private constructor." },
    { term: 'Lazy init', means: "Build the object on first use instead of at startup." },
    { term: 'volatile', means: "A field keyword that makes a write by one thread visible to all other threads, fully built." },
    { term: 'Singleton scope', means: "Spring's default: the container creates one bean per application context and injects it everywhere." },
  ],
  before: {
    title: 'Hand-rolled lazy ConfigRegistry',
    code: `public class ConfigRegistry {
  private static ConfigRegistry instance;
  private final Map<String, Rule> rules = new HashMap<>();

  private ConfigRegistry() {
    rules.putAll(RuleLoader.parse("rules.yaml")); // slow: about 2 seconds
  }

  public static ConfigRegistry getInstance() {
    if (instance == null) {
      instance = new ConfigRegistry();
    }
    return instance;
  }

  public Rule rule(String key) { return rules.get(key); }

  public void reload() { rules.clear(); rules.putAll(RuleLoader.parse("rules.yaml")); }
}

@Service
public class OrderService {
  public Order place(PlaceOrder cmd) {
    Rule limit = ConfigRegistry.getInstance().rule("max-order-value");
    return Order.create(cmd, limit);
  }
}`,
    smells: [
      { line: 10, text: 'Check-then-act: two threads both see null and both build a registry' },
      { line: 18, text: 'Reload clears a shared HashMap while request threads read it' },
      { line: 24, text: 'Hidden dependency: a test cannot swap in fake rules' },
    ],
  },
  after: {
    title: 'Holder idiom, enum singleton, and injection',
    code: `public final class ConfigRegistry {
  private volatile Map<String, Rule> rules;

  private ConfigRegistry() {
    rules = Map.copyOf(RuleLoader.parse("rules.yaml"));
  }

  private static final class Holder {
    static final ConfigRegistry INSTANCE = new ConfigRegistry();
  }

  public static ConfigRegistry getInstance() {
    return Holder.INSTANCE;
  }

  public Rule rule(String key) { return rules.get(key); }

  public void reload() {
    rules = Map.copyOf(RuleLoader.parse("rules.yaml"));
  }
}

public enum MetricsRegistry {
  INSTANCE;
  private final ConcurrentMap<String, LongAdder> counters = new ConcurrentHashMap<>();
  public LongAdder counter(String name) {
    return counters.computeIfAbsent(name, k -> new LongAdder());
  }
}

@Configuration
class RegistryConfig {
  @Bean ConfigRegistry configRegistry() { return ConfigRegistry.getInstance(); }
}

@Service
public class OrderService {
  private final ConfigRegistry config;
  OrderService(ConfigRegistry config) { this.config = config; }

  public Order place(PlaceOrder cmd) {
    MetricsRegistry.INSTANCE.counter("orders.placed").increment();
    return Order.create(cmd, config.rule("max-order-value"));
  }
}`,
    added: [1, 2, 5, 8, 9, 10, 13, 19, 23, 24, 25, 27, 31, 33, 38, 39, 42, 43],
    notes: [
      { line: 9, text: 'The JVM runs this once, on first use of Holder; class init is thread-safe' },
      { line: 19, text: 'Reload builds a new immutable map, then swaps one volatile reference' },
      { line: 24, text: 'Enum: one instance guaranteed, even against reflection and serialization' },
      { line: 33, text: 'Expose it as a bean so callers get it injected, not fetched' },
      { line: 39, text: 'Tests pass a fake ConfigRegistry here' },
    ],
  },
  changes: [
    "The racy `if (instance == null)` is gone. The JVM's class loading does the locking for us.",
    "Rules are an immutable map behind a `volatile` field. A reload swaps the whole map at once, so readers never see a half-cleared map.",
    "`OrderService` gets the registry through its constructor. The dependency is visible and a test can pass a fake.",
    "The cost: a hand-rolled singleton is still global state. Inside Spring, a plain `@Component` is usually enough.",
  ],
  seq: {
    title: 'First access at boot, then one request',
    actors: [
      { id: 'boot', label: ':RegistryConfig' },
      { id: 'reg', label: 'ConfigRegistry' },
      { id: 'holder', label: 'Holder' },
      { id: 'svc', label: ':OrderService' },
      { id: 'metrics', label: 'MetricsRegistry' },
    ],
    steps: [
      { from: 'boot', to: 'reg', call: 'getInstance()', say: 'Spring asks for the registry while it builds beans at startup.', line: 33 },
      { from: 'reg', to: 'holder', call: 'Holder.INSTANCE', say: 'The first read of Holder makes the JVM load that class.', line: 13 },
      { from: 'holder', to: 'reg', call: 'new ConfigRegistry()', say: 'The JVM runs the constructor once, under its own class-init lock.', line: 9 },
      { from: 'reg', to: 'boot', call: 'INSTANCE', ret: true, say: 'The one instance becomes a Spring bean.', line: 13 },
      { from: 'svc', to: 'metrics', call: 'counter("orders.placed")', say: 'On a request, the service bumps a counter on the enum singleton.', line: 42 },
      { from: 'svc', to: 'reg', call: 'rule("max-order-value")', say: 'It reads a rule from the injected registry. No lock is taken.', line: 43 },
      { from: 'reg', to: 'svc', call: 'Rule', ret: true, say: 'The rule comes from the current immutable map.', line: 16 },
    ],
  },
  complete: {
    prompt: "Two boxes are hidden. Drag in the class that is the singleton and the class that makes it lazy and thread-safe.",
    hide: ['singleton', 'holder'],
    decoys: ['ConfigRegistryFactory', 'StaticConfigUtils', 'ConfigRegistryLock'],
    why: "`ConfigRegistry` is the singleton: private constructor, static `getInstance()`. The nested `Holder` keeps the `static final INSTANCE`, which the JVM builds on first access. No lock class is needed; class initialization is already thread-safe.",
  },
  misuse: [
    {
      id: 'dpl-singleton-m1',
      q: 'This lazy singleton passed code review. What is the bug?',
      code: `public class RateCard {
  private static RateCard instance;
  private final Map<String, Money> rates;

  private RateCard() { rates = loadRates(); }

  public static RateCard getInstance() {
    if (instance == null) {
      synchronized (RateCard.class) {
        if (instance == null) instance = new RateCard();
      }
    }
    return instance;
  }
}`,
      options: [
        'Two instances can be created when threads race',
        '`instance` is not `volatile`, so a thread can see a non-null reference to a half-built object with `rates` still null',
        'Threads deadlock on `RateCard.class`',
        'Nothing; double-checked locking is safe',
      ],
      answer: 1,
      why: "The inner null check already stops a second instance. The real bug is visibility. Without `volatile`, the reference can be published before the constructor's writes. A thread that skips the lock then reads `rates` as null. Add `volatile`, or use the holder idiom.",
    },
    {
      id: 'dpl-singleton-m2',
      q: 'The service runs as 6 pods behind a load balancer. What goes wrong?',
      code: `public enum OrderIdGenerator {
  INSTANCE;
  private final AtomicLong next = new AtomicLong(1);
  public long nextId() { return next.getAndIncrement(); }
}

// in OrderService
long id = OrderIdGenerator.INSTANCE.nextId();
orderRepo.save(new Order(id, cmd));`,
      options: [
        'Nothing; the enum is thread-safe',
        '`AtomicLong` is not thread-safe',
        'There is one generator per JVM, so each pod starts at 1 and pods hand out duplicate ids',
        'Enums cannot hold mutable fields',
      ],
      answer: 2,
      why: "The code is thread-safe inside one JVM, which is the tempting answer. But a singleton is one per process, not one per system. Six pods mean six counters. Use a database sequence, a UUID, or a Snowflake-style id with a worker id per pod.",
    },
  ],
  lookalike: [
    {
      id: 'dpl-singleton-l1',
      q: "A Spring Boot app needs one shared `RateLimiter` used by many services. Tests must replace it with a fake. What fits best?",
      options: [
        'GoF Singleton with a private constructor and static `getInstance()`',
        'A `@Component` in default singleton scope, injected through constructors',
        'A `@Scope("prototype")` bean',
        'A class with only static methods and static fields',
      ],
      answer: 1,
      why: "Spring already guarantees one bean per context. Constructor injection keeps the dependency visible, and tests can pass a fake. The GoF form works but hides the dependency behind a static call. Prototype scope would create many limiters.",
    },
    {
      id: 'dpl-singleton-l2',
      q: "`MoneyFormat` has only pure functions like `format(Money, Locale)`. It holds no state and needs no config. What is simplest?",
      options: [
        'An enum singleton',
        'A `final` class with a private constructor and static methods',
        'A Spring prototype bean',
        'A lazy singleton with the holder idiom',
      ],
      answer: 1,
      why: "With no state and no need to swap it, there is nothing to make single. Static methods, like `Math` or `Objects`, are enough. A singleton adds an instance for no gain. If it later needs config or a fake in tests, make it a bean.",
    },
  ],
  mistakes: [
    "Lazy `if (instance == null)` without any lock: two threads build two instances at startup.",
    "Double-checked locking without `volatile` on the field.",
    "Putting mutable state (a plain `HashMap` cache, a counter) in a singleton used by all request threads.",
    "Using an in-JVM singleton for something that must be unique across the cluster, such as ids or locks.",
  ],
  interview: [
    {
      q: 'Write a thread-safe lazy singleton in Java. Which form would you pick?',
      a: "There are four common forms. An eager `private static final` field is simplest and fine when startup cost is low. The holder idiom puts the field in a nested static class, so the JVM builds it lazily on first use. A single-value `enum` is lazy enough and also safe against reflection and serialization. Double-checked locking works only with a `volatile` field. I pick the enum or the holder, and inside Spring I pick neither.",
      followUps: ['Why is class initialization thread-safe?', 'When would you still need double-checked locking?', 'How does the enum resist serialization?'],
      seniorSignal: "Explains the visibility bug behind `volatile`, not just the syntax, and says that in a DI app the container should own the instance.",
    },
    {
      q: 'How is Spring singleton scope different from the GoF Singleton?',
      a: "GoF Singleton is enforced by the class itself: private constructor and a static accessor, one per classloader. Spring singleton scope is a container choice: one bean per `ApplicationContext`. The class stays a normal class with a public constructor. Two contexts give two instances, and tests can inject a mock. In both cases, all request threads share the object, so it must be stateless or thread-safe.",
      followUps: ['What happens if a singleton bean depends on a prototype bean?', 'Is a Spring singleton bean thread-safe by default?'],
      seniorSignal: "Separates 'how many' from 'who decides', and notes the prototype-into-singleton trap (use `ObjectProvider` or lookup methods).",
    },
    {
      q: 'Why do many engineers call Singleton an anti-pattern?',
      a: "A static `getInstance()` is a hidden global. You cannot see the dependency in the constructor, and tests cannot swap it. Mutable state in it becomes shared by every thread, which invites races. Tests also leak state into each other because the instance lives for the whole JVM. The fix is usually dependency injection with one instance managed by the container.",
      followUps: ['When is a singleton still a good idea?', 'How would you reset a singleton between tests?'],
      seniorSignal: "Names the real costs (hidden coupling, global mutable state, test pollution) and gives a legit use, like a stateless JDK-level registry outside DI.",
    },
    {
      q: 'How can a hand-rolled singleton end up with two instances?',
      a: "Reflection can call the private constructor with `setAccessible(true)`. Java serialization creates a new object on read unless you add `readResolve()`. Two classloaders, as in app servers or plugin systems, each load their own copy of the class. An `enum` blocks the first two by design. Nothing in the class fixes the classloader case.",
      followUps: ['How does `readResolve()` work?', 'Can a constructor guard stop reflection?'],
      seniorSignal: "Knows the enum guarantees come from the JVM spec, and that 'one per classloader' is the real promise.",
    },
  ],
};
export default lab;
