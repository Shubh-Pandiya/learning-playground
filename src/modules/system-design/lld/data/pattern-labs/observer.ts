import type { PatternLab } from '../../types';

const lab: PatternLab = {
  id: 'observer',
  plain:
    "When something happens, like an order being placed, several other parts of the system must react. The code that places the order should not call each one by name. It announces the event once, and whoever signed up gets told.",
  analogy: {
    title: 'A YouTube channel and its subscribers',
    text: "The channel does not know who its viewers are. People press subscribe to join a list. When a new video goes up, everyone on the list gets a notification. A new viewer can join, or leave, and the channel changes nothing.",
  },
  terms: [
    { term: 'Subject', means: "The object where the event happens. It keeps a list of who wants to know, here `OrderService`." },
    { term: 'Observer', means: "Also called a listener. An object that signed up to be told about an event, such as `EmailNotifier`." },
    { term: 'Event', means: "A small read-only object that says what happened, such as `OrderPlaced` with the order id and total." },
    { term: 'Subscribe', means: "Adding a listener to the subject's list. Unsubscribe removes it again." },
  ],
  before: {
    title: 'OrderService that calls every downstream team',
    code: `@Service
public class OrderService {
  private final OrderRepository orders;
  private final EmailClient email;
  private final LoyaltyService loyalty;
  private final AnalyticsClient analytics;
  private final CacheManager cache;

  @Transactional
  public Order placeOrder(PlaceOrder cmd) {
    Order order = orders.save(Order.from(cmd));
    email.sendConfirmation(order.id());
    loyalty.credit(order.customerId(), order.total());
    analytics.track("order_placed", order.id(), order.total());
    cache.getCache("customer-orders").evict(order.customerId());
    return order;
  }
}`,
    smells: [
      { line: 4, text: 'Checkout depends on the client of every team that cares about orders' },
      { line: 12, text: 'A slow SMTP call holds the DB transaction and the user waits' },
      { line: 13, text: 'If loyalty throws, the whole order rolls back' },
      { line: 15, text: 'Each new reaction, like fraud scoring, edits this method' },
    ],
  },
  after: {
    title: 'OrderService announces OrderPlaced to its listeners',
    code: `public record OrderPlaced(String orderId, String customerId, Money total, Instant at) {}

public interface OrderListener {
  void onOrderPlaced(OrderPlaced e);
}

@Component
class EmailNotifier implements OrderListener {
  private final EmailClient email;
  EmailNotifier(EmailClient email) { this.email = email; }
  public void onOrderPlaced(OrderPlaced e) { email.sendConfirmation(e.orderId()); }
}

@Component
class LoyaltyListener implements OrderListener {
  private final LoyaltyService loyalty;
  LoyaltyListener(LoyaltyService loyalty) { this.loyalty = loyalty; }
  public void onOrderPlaced(OrderPlaced e) { loyalty.credit(e.customerId(), e.total()); }
}

@Slf4j
@Service
public class OrderService {
  private final OrderRepository orders;
  private final Executor events;
  private final List<OrderListener> listeners = new CopyOnWriteArrayList<>();

  OrderService(OrderRepository orders, Executor events, List<OrderListener> beans) {
    this.orders = orders; this.events = events; listeners.addAll(beans);
  }

  public void subscribe(OrderListener l) { listeners.add(l); }

  public Order placeOrder(PlaceOrder cmd) {
    Order order = orders.save(Order.from(cmd));
    var e = new OrderPlaced(order.id(), order.customerId(), order.total(), Instant.now());
    for (OrderListener l : listeners) {
      events.execute(() -> {
        try { l.onOrderPlaced(e); }
        catch (RuntimeException ex) { log.warn("listener {} failed", l, ex); }
      });
    }
    return order;
  }
}`,
    added: [1, 3, 4, 5, 7, 8, 11, 14, 15, 18, 25, 26, 28, 29, 32, 36, 37, 38, 39, 40, 41],
    notes: [
      { line: 1, text: 'The event is an immutable record: safe to hand to many threads' },
      { line: 26, text: 'A thread-safe list: subscribe() can run while a notify loop is reading it' },
      { line: 35, text: 'No @Transactional here: save() commits before anyone is told' },
      { line: 38, text: 'Each listener runs on a pool thread, so a slow one cannot block checkout' },
      { line: 40, text: 'One failing listener is logged; the others and the order are unaffected' },
    ],
  },
  changes: [
    "`OrderService` now knows only `OrderListener` and `OrderPlaced`. Email, loyalty and analytics teams plug in their own `@Component`.",
    "A new reaction is a new listener class. Checkout code does not change.",
    "Listeners run on a thread pool after the save, so a slow or broken email server no longer slows or fails checkout.",
    "The cost: if the pod dies right after the save, the in-memory tasks are lost. For must-not-lose reactions, use an outbox table.",
  ],
  seq: {
    title: 'placeOrder(cmd) with two listeners',
    actors: [
      { id: 'client', label: 'controller' },
      { id: 'svc', label: ':OrderService' },
      { id: 'repo', label: ':OrderRepository' },
      { id: 'pool', label: 'events executor' },
      { id: 'email', label: ':EmailNotifier' },
      { id: 'loyalty', label: ':LoyaltyListener' },
    ],
    steps: [
      { from: 'client', to: 'svc', call: 'placeOrder(cmd)', say: 'The controller asks the service to place an order.', line: 34 },
      { from: 'svc', to: 'repo', call: 'save(order)', say: 'The order is saved and committed first.', line: 35 },
      { from: 'repo', to: 'svc', call: 'Order', ret: true, say: 'The saved order comes back with its id.', line: 35 },
      { from: 'svc', to: 'pool', call: 'execute(task) x2', say: 'For each listener on the list, the service hands one small task to a thread pool.', line: 38 },
      { from: 'svc', to: 'client', call: 'Order', ret: true, say: 'The user gets a reply right away. No email has been sent yet.', line: 43 },
      { from: 'pool', to: 'email', call: 'onOrderPlaced(e)', say: 'A pool thread gives the event to the email listener.', line: 39 },
      { from: 'pool', to: 'loyalty', call: 'onOrderPlaced(e)', say: 'Another pool thread gives the same event to loyalty.', line: 39 },
      { from: 'email', to: 'pool', call: 'SmtpTimeoutException', ret: true, say: 'The email server times out. The error is logged and nothing else is affected.', line: 40 },
    ],
  },
  complete: {
    prompt: "Two boxes are hidden. Drag in the names that let OrderService tell others about a new order without knowing who they are.",
    hide: ['observer', 'event'],
    decoys: ['EmailService', 'OrderNotificationManager', 'AbstractOrderService'],
    why: "The subject holds a list of the **interface** `OrderListener`, not of concrete classes. It passes an immutable **event** `OrderPlaced`. A manager class that calls every team would just move the coupling into a new god class.",
  },
  misuse: [
    {
      id: 'dpl-observer-m1',
      q: "After moving to Spring events, checkout p99 jumps to 4 s, and SMTP errors still roll back orders. Why?",
      code: `@Transactional
public Order placeOrder(PlaceOrder cmd) {
  Order order = orders.save(Order.from(cmd));
  publisher.publishEvent(new OrderPlaced(order.id(), order.customerId(),
      order.total(), Instant.now()));
  return order;
}

@Component
class EmailNotifier {
  @EventListener
  public void on(OrderPlaced e) {
    smtp.send(confirmationFor(e)); // takes up to 4 s
  }
}`,
      options: [
        '`publishEvent` is async by default, so the error comes from another thread',
        '`@EventListener` runs on the caller\'s thread, inside its transaction; use `@TransactionalEventListener(phase = AFTER_COMMIT)` plus `@Async`',
        'Spring retries the listener 3 times by default',
        'Records cannot be used as Spring events',
      ],
      answer: 1,
      why: "Spring calls plain listeners synchronously, one after another, on the publisher's thread. So the user waits for SMTP, and an exception travels back into the transaction. `AFTER_COMMIT` waits for the commit, and `@Async` moves the work to another thread. Since Spring 4.2 any object, including a record, can be an event.",
    },
    {
      id: 'dpl-observer-m2',
      q: "Each WebSocket session subscribes a pusher to a singleton `PriceFeed`. After a day the heap is full, and sometimes `onTick` throws `ConcurrentModificationException`. What is wrong?",
      code: `@Component
public class PriceFeed {
  private final List<PriceListener> listeners = new ArrayList<>();
  public void subscribe(PriceListener l) { listeners.add(l); }
  public void onTick(Tick t) {
    for (PriceListener l : listeners) l.onPrice(t);
  }
}
class SessionPusher implements PriceListener {
  private final WebSocketSession session;
  SessionPusher(PriceFeed feed, WebSocketSession s) {
    this.session = s;
    feed.subscribe(this);
  }
  public void onPrice(Tick t) { send(session, t); }
}`,
      options: [
        'The feed should be a prototype bean',
        'Closed sessions are never unsubscribed, so the list keeps them alive forever; and `ArrayList` is changed while another thread loops over it',
        'Ticks should be sent in a batch',
        'Nothing; the garbage collector frees closed sessions',
      ],
      answer: 1,
      why: "A long-lived subject holds strong references to every listener. Without `unsubscribe` on session close, dead sessions stay reachable: the lapsed listener leak. The GC cannot free what is still in a list. Use `CopyOnWriteArrayList` so subscribing during a loop is safe.",
    },
  ],
  lookalike: [
    {
      id: 'dpl-observer-l1',
      q: "When a payment succeeds, the ledger service of another team must get it. It runs in its own deployment and may be down for 10 minutes. Nothing may be lost. What fits?",
      options: [
        'In-process Observer listeners',
        'An outbox table written in the payment transaction, relayed to a broker such as Kafka',
        'Chain of Responsibility',
        'A synchronous REST call inside the transaction',
      ],
      answer: 1,
      why: "Observer lives inside one JVM. If the pod crashes, pending notifications are gone, and it cannot reach another service. An outbox row commits with the payment, and the broker keeps the message until the ledger is back. A REST call would fail the payment whenever the ledger is down.",
    },
    {
      id: 'dpl-observer-l2',
      q: "When a user changes their email address, the search index, the CRM sync and the audit log must all update. More reactions will come later. Which pattern fits?",
      options: ['Chain of Responsibility', 'Observer', 'Template Method', 'Decorator'],
      answer: 1,
      why: "Every reaction must run, and none of them can stop the others. That is Observer. In a Chain of Responsibility, handlers run in order and one can stop the request, which is wrong here.",
    },
  ],
  mistakes: [
    "Using plain `@EventListener` for slow side effects, so they run inside the caller's transaction and thread.",
    "Never unsubscribing short-lived listeners from a long-lived subject (a memory leak).",
    "Letting one listener's exception stop the other listeners, or roll back the publisher.",
    "Using in-memory events for reactions that must never be lost. Use an outbox and a broker.",
  ],
  interview: [
    {
      q: 'How would you build this with Spring instead of a hand-written listener list?',
      a: "Inject `ApplicationEventPublisher` into `OrderService` and call `publishEvent(new OrderPlaced(..))`. Spring keeps the listener list for you. Listeners are beans with `@EventListener` methods. By default they run synchronously on the publisher's thread, inside its transaction. For side effects use `@TransactionalEventListener(phase = AFTER_COMMIT)`, often with `@Async`, so they run only after a successful commit and off the request thread.",
      followUps: ['What happens to an AFTER_COMMIT event if the transaction rolls back?', 'How do you control the order of two listeners?', 'Which thread pool does @Async use?'],
      seniorSignal: "Knows the synchronous default, the transaction phase options, and that `@Async` needs a bounded, named executor, not the default.",
    },
    {
      q: 'An AFTER_COMMIT listener sends the order email. How can the email still be lost?',
      a: "The commit happens first, then the listener runs in memory. If the pod is killed between the two, nothing remembers the email. The fix is a transactional outbox. Write an `outbox` row in the same transaction as the order. A relay or Debezium reads new rows and publishes them to a broker. Consumers must be idempotent, because delivery is at least once.",
      followUps: ['Why not publish to Kafka inside the transaction?', 'How do consumers detect duplicates?', 'How do you clean up the outbox table?'],
      seniorSignal: "Names the dual-write problem, the outbox fix and at-least-once delivery with idempotent consumers.",
    },
    {
      q: 'You hand-roll a subject class. What can go wrong with the listener list?',
      a: "Listeners may subscribe while another thread is notifying, so a plain `ArrayList` can throw `ConcurrentModificationException`. `CopyOnWriteArrayList` fits, because reads are frequent and writes are rare. Short-lived listeners must unsubscribe, or the subject keeps them alive forever. A listener that throws must not stop the rest, so wrap each call. A slow listener should run on its own bounded executor.",
      followUps: ['Why not just use Collections.synchronizedList?', 'When would weak references help?', 'What if the executor queue fills up?'],
      seniorSignal: "Covers thread safety, the lapsed listener leak, exception isolation and back-pressure on the executor.",
    },
    {
      q: 'When is Observer the wrong choice?',
      a: "When the caller needs the result, a direct call is clearer. When steps must happen in a strict order, or all-or-nothing with the main write, hidden listeners hurt. Event chains, where one listener publishes another event, make bugs hard to trace. Use explicit calls for the core flow and events only for side effects.",
      followUps: ['How do you trace an event through several listeners?', 'Would you use events inside a single aggregate?'],
      seniorSignal: "Keeps the core flow explicit and uses events for side effects, and mentions tracing and correlation ids.",
    },
  ],
};
export default lab;
