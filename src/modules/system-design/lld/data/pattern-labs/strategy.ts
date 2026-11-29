import type { PatternLab } from '../../types';

const lab: PatternLab = {
  id: 'strategy',
  plain:
    "You have one job, like taking a payment, that can be done in several ways. Instead of one big method that checks the type and branches, put each way in its own class. The caller picks the class and calls the same method on it.",
  analogy: {
    title: 'Google Maps travel modes',
    text: "The question stays the same: how do I get from A to B? You tap car, bike or walk, and a different route planner answers. Maps does not change; only the planner you plugged in does.",
  },
  terms: [
    { term: 'Strategy', means: "An interface for one job, plus one class per way of doing it." },
    { term: 'Context', means: "The class that uses a strategy. It knows the interface, never the concrete class." },
    { term: 'OCP', means: "Open/closed principle: add new behavior by adding a class, not by editing tested code." },
  ],
  before: {
    title: 'PaymentService with a growing switch',
    code: `public class PaymentService {
  private final CardGateway cardGateway;
  private final UpiClient upiClient;
  private final WalletRepo walletRepo;

  public Receipt pay(Order order, PayMethod method) {
    switch (method) {
      case CARD:
        if (order.card() == null) throw new BadRequest("card");
        String auth = cardGateway.authorize(order.card(), order.total());
        return Receipt.card(order, auth);
      case UPI:
        String ref = upiClient.collect(order.vpa(), order.total());
        return Receipt.upi(order, ref);
      case WALLET:
        Wallet w = walletRepo.lock(order.userId());
        w.debit(order.total());
        return Receipt.wallet(order, w.balance());
      default:
        throw new IllegalArgumentException("unsupported " + method);
    }
  }
}`,
    smells: [
      { line: 2, text: 'Depends on every gateway, even ones a request never uses' },
      { line: 7, text: 'A new method (PayLater) means editing this switch: OCP broken' },
      { line: 9, text: 'Card-only validation sits in the shared class' },
      { line: 20, text: 'Mistakes surface only at runtime' },
    ],
  },
  after: {
    title: 'One class per payment method, looked up by key',
    code: `public interface PaymentStrategy {
  PayMethod method();
  Receipt pay(Order order);
}

@Component
class CardPayment implements PaymentStrategy {
  private final CardGateway gateway;
  CardPayment(CardGateway gateway) { this.gateway = gateway; }
  public PayMethod method() { return PayMethod.CARD; }
  public Receipt pay(Order o) {
    if (o.card() == null) throw new BadRequest("card");
    return Receipt.card(o, gateway.authorize(o.card(), o.total()));
  }
}

@Component
class UpiPayment implements PaymentStrategy {
  private final UpiClient upi;
  UpiPayment(UpiClient upi) { this.upi = upi; }
  public PayMethod method() { return PayMethod.UPI; }
  public Receipt pay(Order o) { return Receipt.upi(o, upi.collect(o.vpa(), o.total())); }
}

@Service
public class PaymentService {
  private final Map<PayMethod, PaymentStrategy> byMethod;

  PaymentService(List<PaymentStrategy> all) {
    byMethod = all.stream().collect(Collectors.toMap(
        PaymentStrategy::method, s -> s)); // duplicate key fails at startup
  }

  public Receipt pay(Order order, PayMethod method) {
    PaymentStrategy s = byMethod.get(method);
    if (s == null) throw new IllegalArgumentException("unsupported " + method);
    return s.pay(order);
  }
}`,
    added: [1, 2, 3, 6, 7, 10, 18, 21, 27, 29, 30, 31, 35, 37],
    notes: [
      { line: 1, text: 'The one shape every payment method shares' },
      { line: 12, text: 'Card rules now live only in CardPayment' },
      { line: 29, text: 'Spring injects every PaymentStrategy bean' },
      { line: 31, text: 'Two beans for one method fail fast at boot' },
      { line: 37, text: 'The context only delegates; it has no branches' },
    ],
  },
  changes: [
    "Each branch of the switch became its own class with its own dependencies.",
    "`PaymentService` no longer changes when a method is added: drop in a new `@Component` and it is picked up.",
    "Each strategy can be unit-tested alone with one mocked gateway.",
    "The cost: more classes, and the selection logic (the map) is now one more thing to get right.",
  ],
  seq: {
    title: 'pay(order, UPI) at runtime',
    actors: [
      { id: 'client', label: 'controller' },
      { id: 'svc', label: ':PaymentService' },
      { id: 'map', label: 'byMethod map' },
      { id: 'upi', label: ':UpiPayment' },
      { id: 'gw', label: ':UpiClient' },
    ],
    steps: [
      { from: 'client', to: 'svc', call: 'pay(order, UPI)', say: 'The controller asks the service to pay with UPI.', line: 34 },
      { from: 'svc', to: 'map', call: 'get(UPI)', say: 'The service looks up the strategy for UPI. No switch.', line: 35 },
      { from: 'map', to: 'svc', call: 'UpiPayment', ret: true, say: 'It gets back the UpiPayment bean built at startup.', line: 35 },
      { from: 'svc', to: 'upi', call: 'pay(order)', say: 'It calls the same pay() method every strategy has.', line: 37 },
      { from: 'upi', to: 'gw', call: 'collect(vpa, total)', say: 'Only UpiPayment knows how to talk to the UPI client.', line: 22 },
      { from: 'gw', to: 'upi', call: 'ref', ret: true, say: 'The UPI client returns a reference id.', line: 22 },
      { from: 'upi', to: 'client', call: 'Receipt', ret: true, say: 'A receipt flows back. The service never knew it was UPI-specific.', line: 37 },
    ],
  },
  complete: {
    prompt: "Two boxes are hidden. Drag the right class names into them so the context depends only on the abstraction.",
    hide: ['strategy', 'upi'],
    decoys: ['PaymentSwitch', 'AbstractPaymentService', 'PaymentFactorySingleton'],
    why: "The context points at the **interface** (`PaymentStrategy`); each concrete method (`UpiPayment`) implements it. A base class or a switch class would put the branching back in one place.",
  },
  misuse: [
    {
      id: 'dpl-strategy-m1',
      q: 'This is called "Strategy" in a code review. What is wrong?',
      code: `public Receipt pay(Order o, PayMethod m) {
  PaymentStrategy s;
  if (m == PayMethod.CARD) s = new CardPayment(cardGateway);
  else if (m == PayMethod.UPI) s = new UpiPayment(upiClient);
  else s = new WalletPayment(walletRepo);
  return s.pay(o);
}`,
      options: [
        'Nothing; it uses an interface',
        'The if/else is still in the context, so adding a method still edits this class; the selection should be a map built from injected beans',
        'Strategies must be singletons',
        'It should use inheritance instead',
      ],
      answer: 1,
      why: "An interface alone is not the pattern. The point is that the context stops changing when a variant is added. Here the branching just moved a few lines down.",
    },
    {
      id: 'dpl-strategy-m2',
      q: "A teammate adds a field `private Order current;` to `CardPayment` and sets it inside `pay()`. What breaks?",
      options: [
        'Nothing; each request creates a new CardPayment',
        'Spring beans are singletons, so concurrent requests overwrite `current`: a race. Strategies should be stateless; pass data as arguments',
        'It breaks the Liskov principle',
        'The map lookup fails',
      ],
      answer: 1,
      why: "Strategy beans are shared by all threads. Request state in a field leaks between requests. Keep strategies stateless or make them prototype-scoped (rarely worth it).",
    },
  ],
  lookalike: [
    {
      id: 'dpl-strategy-l1',
      q: "An order moves from CREATED to PAID to SHIPPED, and `cancel()` behaves differently in each. Which pattern fits?",
      options: ['Strategy', 'State', 'Template Method', 'Command'],
      answer: 1,
      why: "The behavior changes because the object's lifecycle moves on, and each state knows its next state. That is State. Strategy is picked from outside and does not swap itself.",
    },
    {
      id: 'dpl-strategy-l2',
      q: "Every report export does open → write header → write rows → close, but rows are CSV or Excel. Which pattern fits best?",
      options: ['Strategy', 'Template Method', 'Decorator', 'Observer'],
      answer: 1,
      why: "The skeleton is fixed and only some steps vary, so a base class with abstract steps (Template Method) is natural. Strategy would also work if you prefer composition, by passing a `RowWriter`.",
    },
  ],
  mistakes: [
    "Keeping the `if`/`switch` in the context and calling it Strategy.",
    "Storing request data in fields of a singleton strategy bean (a race between requests).",
    "Forcing every variant into one signature with many nullable parameters. Pass a small request object instead.",
    "Creating a class hierarchy for a one-line rule a lambda would cover.",
  ],
  interview: [
    {
      q: 'How does Spring pick the right strategy without a switch?',
      a: "Inject `List<PaymentStrategy>` (or `Map<String, PaymentStrategy>` keyed by bean name) into the context. At startup, build an `EnumMap` keyed by each strategy's `method()` and fail fast on duplicates. At runtime it is one map lookup. Adding a method means adding one `@Component`; no other code changes.",
      followUps: ['What if two strategies claim the same key?', 'How would you enable a strategy only for some tenants?', 'How do you test the selection logic?'],
      seniorSignal: "Mentions fail-fast validation at boot, a typed key (enum) over bean names, and feature flags or tenant config as the selector, kept outside the strategies.",
    },
    {
      q: 'Strategy vs a simple lambda: when is a full class worth it?',
      a: "A lambda (`Function<Order, Money>`) is enough when the variant is one stateless expression. Use classes when a variant has its own dependencies (a gateway client), its own validation, or needs its own tests and metrics. Many codebases mix both: a functional interface, with classes for the heavy variants.",
      followUps: ['Can a Spring bean be a lambda?', 'How do you name strategies for metrics?'],
      seniorSignal: "Judges by dependencies and testing needs, not by habit, and says when the pattern is overkill.",
    },
    {
      q: 'What changes if one strategy is slow or flaky (for example the UPI gateway)?',
      a: "Because each method is isolated in its class, you can wrap just that strategy with a timeout, retry and circuit breaker (often via a decorator or Resilience4j annotations) without touching the others. Track metrics per strategy key so one bad gateway is visible and can be disabled by config.",
      followUps: ['Where would you put the circuit breaker?', 'How would you fall back to another method?'],
      seniorSignal: "Connects the pattern to operations: per-variant isolation, metrics and a kill switch.",
    },
  ],
};
export default lab;
