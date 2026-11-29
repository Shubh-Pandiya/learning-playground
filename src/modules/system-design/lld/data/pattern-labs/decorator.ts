import type { PatternLab } from '../../types';

const lab: PatternLab = {
  id: 'decorator',
  plain:
    "You want to add extras like retries, metrics or caching to an HTTP client. Different callers want different mixes. Instead of one class per mix, wrap the client in small layers that each add one extra.",
  analogy: {
    title: 'Gift wrapping',
    text: "The gift stays the same. You can add a box, then paper, then a ribbon, in any order you like. Each layer adds something, and it is still a gift you can hand over.",
  },
  terms: [
    { term: 'Component', means: "The shared interface, like `HttpClient`. Both the real client and every wrapper implement it." },
    { term: 'Decorator', means: "A wrapper that implements the same interface, holds the inner object and adds one behavior." },
    { term: 'Wrapping order', means: "The outer layer runs first. Changing the order changes the result." },
  ],
  before: {
    title: 'One client class with flags for every extra',
    code: `@Component
public class PartnerHttpClient {
  private final JdkHttpClient http;
  private final MeterRegistry registry;
  private final Map<Key, Response> cache = new HashMap<>();
  private boolean retry, metrics, caching; // set per partner

  public Response send(Request r) {
    if (caching && r.isGet() && cache.containsKey(r.key())) return cache.get(r.key());
    long start = System.nanoTime();
    Response res = null;
    for (int i = 0; i < (retry ? 3 : 1); i++) {
      res = http.send(r);
      if (res.status() < 500) break;
    }
    if (metrics) {
      registry.timer("partner.http").record(Duration.ofNanos(System.nanoTime() - start));
    }
    if (caching && r.isGet()) cache.put(r.key(), res);
    return res;
  }
}

// the other attempt, already in the codebase:
class RetryingMeteredCachingHttpClient extends RetryingMeteredHttpClient { }`,
    smells: [
      { line: 5, text: 'Unbounded HashMap shared by all request threads' },
      { line: 6, text: 'Flags on a shared singleton bean: every partner gets the same mix' },
      { line: 9, text: 'Caching, retry and metrics are tangled in one method' },
      { line: 25, text: 'Subclassing needs one class per combination: 2^n classes' },
    ],
  },
  after: {
    title: 'Small decorators, stacked at wiring time',
    code: `public interface HttpClient {
  Response send(Request r);
}

public abstract class HttpClientDecorator implements HttpClient {
  protected final HttpClient inner;
  protected HttpClientDecorator(HttpClient inner) { this.inner = inner; }
  public Response send(Request r) { return inner.send(r); }
}

class RetryingClient extends HttpClientDecorator {
  private final int maxAttempts;
  RetryingClient(HttpClient inner, int maxAttempts) {
    super(inner); this.maxAttempts = maxAttempts;
  }
  public Response send(Request r) {
    Response res = inner.send(r);
    for (int i = 1; i < maxAttempts && res.status() >= 500; i++) {
      res = inner.send(r);
    }
    return res;
  }
}

class MetricsClient extends HttpClientDecorator {
  private final Timer timer;
  MetricsClient(HttpClient inner, MeterRegistry registry) {
    super(inner); this.timer = registry.timer("partner.http");
  }
  public Response send(Request r) {
    return timer.record(() -> inner.send(r));
  }
}

@Configuration
class PartnerClients {
  @Bean HttpClient ratesClient(MeterRegistry reg) {
    return new MetricsClient(new RetryingClient(new JdkHttpClient(), 3), reg);
  }
  @Bean HttpClient bookingClient(MeterRegistry reg) {
    return new MetricsClient(new JdkHttpClient(), reg); // POSTs: no retry
  }
}`,
    added: [1, 2, 5, 6, 7, 8, 11, 16, 17, 18, 19, 25, 30, 31, 37, 38, 40, 41],
    notes: [
      { line: 6, text: 'A decorator is an HttpClient and also has one' },
      { line: 8, text: 'Default is to forward; subclasses override only what they add' },
      { line: 18, text: 'Retry only on 5xx, up to maxAttempts' },
      { line: 38, text: 'Wiring decides the stack: metrics outside, retry inside' },
      { line: 41, text: 'Bookings are POSTs: no retry layer, so no double booking' },
    ],
  },
  changes: [
    "Each extra became one small class that does one thing.",
    "Each partner gets its own stack, decided in one config class. No flags, no subclass per mix.",
    "A `CachingClient` can be added later the same way, without touching the others.",
    "The cost: the stack order is a real decision, and a debugger shows several layers per call.",
  ],
  seq: {
    title: 'ratesClient.send(req) with one retry',
    actors: [
      { id: 'client', label: 'RatesService' },
      { id: 'metrics', label: ':MetricsClient' },
      { id: 'retry', label: ':RetryingClient' },
      { id: 'jdk', label: ':JdkHttpClient' },
    ],
    steps: [
      { from: 'client', to: 'metrics', call: 'send(req)', say: 'The service calls send(). It only knows the HttpClient interface.', line: 30 },
      { from: 'metrics', to: 'retry', call: 'send(req)', say: 'The metrics layer starts a timer and passes the call inward.', line: 31 },
      { from: 'retry', to: 'jdk', call: 'send(req)', say: 'The retry layer makes the first real attempt.', line: 17 },
      { from: 'jdk', to: 'retry', call: '503', ret: true, say: 'The partner is busy and answers 503.', line: 17 },
      { from: 'retry', to: 'jdk', call: 'send(req)', say: 'The status is 5xx, so the retry layer tries again.', line: 19 },
      { from: 'jdk', to: 'retry', call: '200', ret: true, say: 'The second attempt succeeds.', line: 19 },
      { from: 'retry', to: 'metrics', call: '200', ret: true, say: 'The retry layer returns the good response.', line: 21 },
      { from: 'metrics', to: 'client', call: '200', ret: true, say: 'The timer stops: one sample that covers both attempts.', line: 31 },
    ],
  },
  complete: {
    prompt: "Two boxes are hidden. Drag in the interface everyone shares and the base class that holds the wrapped client.",
    hide: ['component', 'decorator'],
    decoys: ['RetryingMetricsHttpClient', 'HttpClientAdapter', 'HttpClientProxyFactory'],
    why: "`HttpClient` is the component: the real client and every wrapper implement it. `HttpClientDecorator` holds `inner` and forwards by default. A combined `RetryingMetricsHttpClient` is the subclass explosion the pattern avoids.",
  },
  misuse: [
    {
      id: 'dpl-decorator-m1',
      q: 'This caching decorator wraps the shared partner client. What is wrong?',
      code: `class CachingClient extends HttpClientDecorator {
  private final Map<String, Response> cache = new HashMap<>();
  CachingClient(HttpClient inner) { super(inner); }

  public Response send(Request r) {
    return cache.computeIfAbsent(r.url(), u -> inner.send(r));
  }
}`,
      options: [
        'Nothing; `computeIfAbsent` makes it thread-safe',
        'It caches every method including POST, keys only by URL, never evicts, and uses a plain HashMap across threads',
        'A decorator must not hold state',
        'It should extend JdkHttpClient instead',
      ],
      answer: 1,
      why: "`computeIfAbsent` is atomic only on a `ConcurrentHashMap`, not on `HashMap`. Even then, caching POSTs is wrong, and a URL-only key ignores headers like the tenant. Cache only GETs, key by URL plus relevant headers, and use a bounded cache like Caffeine with a TTL.",
    },
    {
      id: 'dpl-decorator-m2',
      q: 'The report file is often cut off at the end. Why?',
      code: `FileOutputStream file = new FileOutputStream("report.csv");
BufferedOutputStream out = new BufferedOutputStream(file);
out.write(header);
out.write(rows);
file.close();`,
      options: [
        'The file system is slow',
        'The inner stream was closed, so bytes still in the outer buffer were never flushed',
        '`BufferedOutputStream` drops data larger than 8 KB',
        '`write` must be called once',
      ],
      answer: 1,
      why: "`BufferedOutputStream` is a decorator that holds bytes in memory. Closing the inner `FileOutputStream` skips the buffer. Close the outermost layer, best with try-with-resources on `out`. It flushes, then closes the inner stream for you.",
    },
  ],
  lookalike: [
    {
      id: 'dpl-decorator-l1',
      q: "You add `@Transactional` to a service method. Spring wraps the bean so a transaction opens before the call and commits after. The caller never sees the wrapper. Which pattern is this?",
      options: ['Decorator', 'Proxy', 'Adapter', 'Facade'],
      answer: 1,
      why: "The shape is the same as Decorator, which is the tempting answer. But the framework creates it, the caller cannot see it, and its job is to control access to the call. That is a Proxy. A decorator is wired explicitly to add a feature.",
    },
    {
      id: 'dpl-decorator-l2',
      q: "One export job compresses then encrypts its output stream. Another job only compresses. Which pattern fits?",
      options: ['Decorator', 'Chain of Responsibility', 'Proxy', 'Builder'],
      answer: 0,
      why: "Same stream interface, extra behavior per layer, mixed per job: Decorator, just like `GZIPOutputStream` around a `FileOutputStream`. A chain lets one handler handle and stop; here every layer runs.",
    },
  ],
  mistakes: [
    "Forgetting to forward one method of a wide interface, so that method silently skips the inner object.",
    "Getting the order wrong, for example caching outside auth, which serves one user's data to another.",
    "Code that checks `instanceof JdkHttpClient`; after wrapping, the check fails.",
    "Closing the inner stream instead of the outermost one.",
  ],
  interview: [
    {
      q: 'Why use decorators instead of subclasses?',
      a: "With three optional extras, subclasses need up to eight classes, one per mix. Decorators need three, combined at runtime. You can also wrap classes you do not own or that are `final`. Each decorator is tested alone with a mock inner client.",
      followUps: ['What if the interface has 20 methods?', 'How would you add a decorator to every bean of a type?'],
      seniorSignal: "Mentions the forwarding base class for wide interfaces, and AOP or a `BeanPostProcessor` when every bean needs the same wrapper.",
    },
    {
      q: 'Why does wrapping order matter? Give an example.',
      a: "The outer layer sees one call; inner layers see every call the outer one makes. Metrics outside retry records one sample per logical call. Metrics inside retry records every attempt. In Resilience4j, a retry outside a circuit breaker retries calls the breaker already rejected. State the order you want and why.",
      followUps: ['Where would you put a cache relative to auth?', 'Which order does Resilience4j use for its annotations?'],
      seniorSignal: "Treats order as a design decision with a stated reason, and checks it with tests.",
    },
    {
      q: 'Decorator and Proxy look the same in code. How do you tell them apart?',
      a: "Both implement the same interface and hold the target. A decorator adds a feature, is wired by the client and is often stacked. A proxy controls access, like transactions, security or lazy loading. A framework usually creates it, and the caller does not know it exists.",
      followUps: ['Is a Spring `@Cacheable` bean a proxy or a decorator?', 'Why does self-invocation skip a proxy?'],
      seniorSignal: "Answers with intent and who creates the wrapper, not with structure.",
    },
    {
      q: 'Where does the JDK use decorators?',
      a: "`java.io` is built on them: `BufferedInputStream`, `GZIPInputStream` and `DataInputStream` all wrap another `InputStream`. `Collections.unmodifiableList()` and `synchronizedList()` wrap a list with the same interface. Closing the outermost stream closes the whole chain.",
      followUps: ['Is `InputStreamReader` a decorator?', 'Is `unmodifiableList` a copy?'],
      seniorSignal: "Notes that `InputStreamReader` is an adapter (bytes to chars), and that `unmodifiableList` is a view, not a copy.",
    },
  ],
};
export default lab;
