import type { PatternLab } from '../../types';

const lab: PatternLab = {
  id: 'proxy',
  plain:
    "Many service methods need the same wrapper work: open a transaction, check access, record metrics. Writing that by hand in every method buries the business logic. A proxy is a stand-in object that looks like the service, does the wrapper work, then calls the real service.",
  analogy: {
    title: "A celebrity's manager",
    text: "You want to book the celebrity, so you call the manager. The manager checks the date, signs the contract, then passes the job on. To you it feels like talking to the celebrity.",
  },
  terms: [
    { term: 'Proxy', means: "A stand-in with the same interface as the real object. It controls each call, then forwards it." },
    { term: 'Target', means: "The real object behind the proxy, like `OrderServiceImpl`." },
    { term: 'JDK dynamic proxy', means: "A class the JDK generates at runtime that implements your interfaces only." },
    { term: 'CGLIB proxy', means: "A generated subclass of your class. It cannot override `final` or `private` methods." },
  ],
  before: {
    title: 'Transaction code hand-written in every method',
    code: `@Service
public class OrderServiceImpl implements OrderService {
  private final PlatformTransactionManager txm;
  private final OrderRepo orders;
  private final StockRepo stock;

  public OrderId placeOrder(PlaceOrder cmd) {
    TransactionStatus tx = txm.getTransaction(TransactionDefinition.withDefaults());
    try {
      stock.reserve(cmd.items());
      OrderId id = orders.save(Order.from(cmd)).id();
      txm.commit(tx);
      return id;
    } catch (RuntimeException e) {
      txm.rollback(tx);
      throw e;
    }
  }

  public void cancelOrder(OrderId id) {
    TransactionStatus tx = txm.getTransaction(TransactionDefinition.withDefaults());
    // ...the same try, commit, rollback copied again
  }
}`,
    smells: [
      { line: 3, text: 'Infrastructure sits inside the business class' },
      { line: 8, text: 'Two lines of business logic hidden in ten lines of plumbing' },
      { line: 14, text: 'An Error skips the rollback and leaves the transaction open' },
      { line: 22, text: 'Copied into every method; one forgotten rollback is a bug' },
    ],
  },
  after: {
    title: '@Transactional and the proxy Spring builds for it',
    code: `public interface OrderService {
  OrderId placeOrder(PlaceOrder cmd);
}

@Service
class OrderServiceImpl implements OrderService {
  private final OrderRepo orders;
  private final StockRepo stock;
  OrderServiceImpl(OrderRepo o, StockRepo s) { orders = o; stock = s; }

  @Transactional
  public OrderId placeOrder(PlaceOrder cmd) {
    stock.reserve(cmd.items());
    return orders.save(Order.from(cmd)).id();
  }
}

// Roughly what Spring generates around the bean at startup:
class TxOrderServiceProxy implements OrderService {
  private final OrderServiceImpl target;
  private final PlatformTransactionManager tx;
  TxOrderServiceProxy(OrderServiceImpl t, PlatformTransactionManager m) { target = t; tx = m; }

  public OrderId placeOrder(PlaceOrder cmd) {
    TransactionStatus s = tx.getTransaction(TransactionDefinition.withDefaults());
    try {
      OrderId id = target.placeOrder(cmd);
      tx.commit(s);
      return id;
    } catch (RuntimeException | Error e) {
      tx.rollback(s);
      throw e;
    }
  }
}

@RestController
class OrderController {
  private final OrderService orders; // injected: the proxy, not the impl
  OrderController(OrderService orders) { this.orders = orders; }

  @PostMapping("/orders")
  OrderId place(@RequestBody PlaceOrder cmd) { return orders.placeOrder(cmd); }
}`,
    added: [1, 2, 11, 13, 14, 19, 20, 21, 24, 25, 27, 28, 30, 31, 39],
    notes: [
      { line: 11, text: 'One annotation replaces all the begin, commit, rollback code' },
      { line: 25, text: 'The proxy opens the transaction before the real method runs' },
      { line: 27, text: 'Forward to the real bean; its repo calls join the transaction' },
      { line: 30, text: 'Default rule: roll back on unchecked exceptions and errors only' },
      { line: 39, text: 'The controller holds the proxy and cannot tell' },
    ],
  },
  changes: [
    "`OrderServiceImpl` now holds only business logic. The transaction code lives in one generated proxy.",
    "Every caller gets the proxy injected, so no method can forget to commit or roll back.",
    "The same mechanism powers `@Cacheable`, `@Async` and `@PreAuthorize`.",
    "The cost: calls that skip the proxy, like `this.method()`, silently skip the transaction too.",
  ],
  seq: {
    title: 'POST /orders through the transaction proxy',
    actors: [
      { id: 'client', label: ':OrderController' },
      { id: 'proxy', label: ':TxOrderServiceProxy' },
      { id: 'txm', label: ':PlatformTransactionManager' },
      { id: 'real', label: ':OrderServiceImpl' },
    ],
    steps: [
      { from: 'client', to: 'proxy', call: 'placeOrder(cmd)', say: 'The controller calls what it thinks is the order service.', line: 43 },
      { from: 'proxy', to: 'txm', call: 'getTransaction(defaults)', say: 'The proxy asks the manager to open a transaction.', line: 25 },
      { from: 'txm', to: 'proxy', call: 'TransactionStatus', ret: true, say: 'A database transaction is now open on this thread.', line: 25 },
      { from: 'proxy', to: 'real', call: 'placeOrder(cmd)', say: 'The proxy forwards the call to the real bean.', line: 27 },
      { from: 'real', to: 'real', call: 'reserve + save', say: 'Stock and order writes both join the open transaction.', line: 13 },
      { from: 'real', to: 'proxy', call: 'OrderId', ret: true, say: 'The real method returns without an exception.', line: 14 },
      { from: 'proxy', to: 'txm', call: 'commit(status)', say: 'So the proxy commits both writes together.', line: 28 },
      { from: 'proxy', to: 'client', call: 'OrderId', ret: true, say: 'The controller gets the id. It never saw the transaction code.', line: 29 },
    ],
  },
  complete: {
    prompt: "Two boxes are hidden. Drag in the interface the controller depends on and the stand-in that wraps the real bean.",
    hide: ['subject', 'proxy'],
    decoys: ['OrderServiceAdapter', 'TransactionFacade', 'OrderServiceBuilder'],
    why: "`OrderService` is the subject: the proxy and the real bean both implement it, so the controller cannot tell them apart. `TxOrderServiceProxy` holds the target and the transaction manager. An adapter would change the interface; a proxy keeps it identical.",
  },
  misuse: [
    {
      id: 'dpl-proxy-m1',
      q: 'Stock is sometimes reserved but no order is saved. Why is `saveOrder` not atomic?',
      code: `@Service
public class OrderServiceImpl implements OrderService {
  public OrderId placeOrder(PlaceOrder cmd) {
    validate(cmd);
    OrderId id = saveOrder(cmd);
    emails.sendConfirmation(id);
    return id;
  }

  @Transactional
  public OrderId saveOrder(PlaceOrder cmd) {
    stock.reserve(cmd.items());
    return orders.save(Order.from(cmd)).id();
  }
}`,
      options: [
        '`@Transactional` only works on interface methods',
        '`saveOrder` is called on `this`, the raw bean, so the call never passes through the proxy and no transaction starts',
        'The email call rolls the transaction back',
        'Spring needs `REQUIRES_NEW` here',
      ],
      answer: 1,
      why: "The transaction lives in the proxy. An internal call goes straight to the target object and skips it. Move `saveOrder` to another bean, or use a `TransactionTemplate` inside the method. Changing the propagation does nothing, because the advice never runs.",
    },
    {
      id: 'dpl-proxy-m2',
      q: 'Spring Boot uses class-based (CGLIB) proxies by default. What happens when `capture()` is called?',
      code: `@Service
public class PaymentService {
  private final PaymentRepo payments;
  private final Ledger ledger;

  @Transactional
  public final void capture(PaymentId id) {
    Payment p = payments.findById(id).orElseThrow();
    p.capture();
    ledger.post(p);
  }
}`,
      options: [
        'It runs in a transaction as usual',
        'Startup fails because the method is final',
        'The subclass proxy cannot override a `final` method, so no transaction runs, and the call executes on the proxy whose fields are null',
        'Spring switches to a JDK proxy automatically',
      ],
      answer: 2,
      why: "CGLIB makes a subclass and overrides methods to add advice. A `final` method cannot be overridden, so the proxy's own copy runs. The proxy object was never injected, so `payments` is null and you often get a `NullPointerException`. Do not make proxied methods `final` or `private`.",
    },
  ],
  lookalike: [
    {
      id: 'dpl-proxy-l1',
      q: "A product page shows a 50 MB spec PDF. Load it from S3 only when someone first calls `content()`. Callers use the same `Document` interface. Which pattern fits?",
      options: ['Proxy', 'Decorator', 'Builder', 'Facade'],
      answer: 0,
      why: "A stand-in with the same interface that controls when the real object is created is a virtual Proxy. Hibernate lazy associations work this way. A decorator would add a feature to an object that already exists.",
    },
    {
      id: 'dpl-proxy-l2',
      q: "The rates client should get retry plus metrics, and the bookings client only metrics. Each stack is wired by hand in a config class. Which pattern is this?",
      options: ['Proxy', 'Decorator', 'Facade', 'Adapter'],
      answer: 1,
      why: "Explicit, stacked wrappers that add features, chosen per use: that is Decorator. A proxy is usually created by a framework and is invisible to the code that wires things.",
    },
  ],
  mistakes: [
    "Calling a `@Transactional` or `@Cacheable` method through `this` and expecting the advice to run.",
    "Making proxied methods `final` or `private`, which CGLIB cannot override.",
    "Injecting the concrete class while Spring uses interface-based JDK proxies.",
    "Catching an exception inside a `@Transactional` method and expecting a rollback.",
  ],
  interview: [
    {
      q: 'How does Spring create proxies, and what are the consequences?',
      a: "Spring uses a JDK dynamic proxy when it proxies interfaces. It uses a CGLIB subclass when it proxies the class itself; Spring Boot does this by default. A JDK proxy cannot be injected as the concrete class. A CGLIB proxy cannot intercept `final` or `private` methods, and the class must not be `final`. In both cases only calls that come through the proxy are intercepted.",
      followUps: ['What does `proxyTargetClass = true` change?', 'How would you check if a bean is a proxy?'],
      seniorSignal: "Knows the Boot default, the `final` trap and can use `AopUtils.isAopProxy()` to debug.",
    },
    {
      q: 'Why does `@Transactional` not work when a method calls another method in the same class?',
      a: "The advice lives in the proxy, and the caller got the proxy. Inside the bean, `this` is the real object, so `this.save()` goes straight to it. Fixes: move the method to another bean, use `TransactionTemplate`, or inject the bean into itself lazily. AspectJ weaving changes the bytecode and has no such limit, at the cost of a build step.",
      followUps: ['Is self-injection a good fix?', 'Does `@Async` have the same problem?'],
      seniorSignal: "Prefers splitting the bean or `TransactionTemplate` over self-injection, and knows every proxy-based annotation shares the limit.",
    },
    {
      q: 'What is a `LazyInitializationException` and how is it related to proxies?',
      a: "Hibernate returns proxies for lazy associations. The proxy loads the real data on first access, using the open session. If the session is already closed, for example after the service method returned, the proxy cannot load and throws. Fix it by fetching what you need inside the transaction, with a fetch join or an entity graph, or by returning a DTO.",
      followUps: ['Why is open-session-in-view risky?', 'How do you spot N+1 queries from lazy proxies?'],
      seniorSignal: "Fixes the query, not the symptom, and mentions disabling `spring.jpa.open-in-view`.",
    },
    {
      q: 'What risks come with remote proxies like Feign clients?',
      a: "A Feign interface makes an HTTP call look like a local method call. It hides latency, timeouts and partial failure. Callers write loops that make one call per item. Set timeouts, add retries only for safe calls, and design batch endpoints.",
      followUps: ['Where would you add a circuit breaker?', 'How do you make retries safe for POST?'],
      seniorSignal: "Treats every remote call as able to fail and designs for it, including idempotency keys.",
    },
  ],
};
export default lab;
