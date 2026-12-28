import type { ProblemExtra } from '../../types';

const x: ProblemExtra = {
  id: 'food-delivery',
  plain:
    "A cart is a draft from one restaurant. At checkout it becomes an order with copied prices. The order moves through fixed statuses and refuses illegal moves. A swappable rule picks a delivery partner, and listeners hear about every change.",
  terms: [
    { term: 'Snapshot', means: 'A copy of data taken at one moment. Later changes to the source do not affect it.' },
    { term: 'Decorator', means: 'A class that wraps another object of the same interface and adds a little behaviour on top.' },
    { term: 'Compare-and-set (CAS)', means: 'An atomic "change it only if it still has the value I expect". Only one thread can win.' },
    { term: 'Optimistic lock', means: 'Save only if the row version is still the one you read. Otherwise reload and try again.' },
    { term: 'Observer', means: 'Listeners register once and get told about every change. The sender does not know who they are.' },
  ],
  framework: {
    functional: [
      'Browse restaurants and menus. Build a cart from one restaurant.',
      'Check out with a delivery fee and an optional coupon.',
      'Move the order through PLACED, ACCEPTED, READY, PICKED_UP, DELIVERED.',
      'Cancel only before the food is READY.',
      'Assign one delivery partner when the restaurant accepts.',
      'Notify customer, restaurant and partner on every change.',
    ],
    nonFunctional: [
      'A partner never gets two orders by accident, even under heavy load.',
      'Status updates from different apps never overwrite each other silently.',
      'A slow notification never slows or fails an order update.',
    ],
    outOfScope: [
      'Payments and refunds. Assume a payment service confirms before PLACED.',
      'Live map tracking and route planning.',
      'Search and ranking of restaurants.',
    ],
    nouns: [
      { noun: 'restaurant', becomes: 'class', classId: 'restaurant', why: 'It owns a menu and a pickup location.' },
      { noun: 'menu item', becomes: 'class', classId: 'menu-item', why: 'It has a price and availability that change over time.' },
      { noun: 'cart', becomes: 'class', classId: 'cart', why: 'A draft with its own rule: one restaurant only.' },
      { noun: 'order', becomes: 'class', classId: 'order', why: 'A frozen record with a lifecycle and a version.' },
      { noun: 'status', becomes: 'enum', classId: 'order-status', why: 'A fixed set of values with legal moves between them.' },
      { noun: 'delivery partner', becomes: 'class', classId: 'partner', why: 'Shared between orders, so it guards its own busy flag.' },
      { noun: 'coupon discount', becomes: 'class', classId: 'coupon', why: 'A price rule that wraps other price rules.' },
      { noun: 'notification', becomes: 'class', classId: 'order-listener', why: 'Many channels react to the same event, so it is an interface.' },
      { noun: 'delivery fee', becomes: 'field', why: 'Just a number inside `BasePrice`.' },
      { noun: 'location', becomes: 'field', why: 'A `GeoPoint` value on restaurants and partners. No behaviour of its own here.' },
      { noun: 'customer', becomes: 'field', why: 'Only an id on the cart and order. Profiles belong to another service.' },
      { noun: 'app', becomes: 'skip', why: 'The mobile app is a client of the API, not part of the domain model.' },
    ],
    patterns: [
      { pattern: 'State (enum form)', classIds: ['order', 'order-status'], why: 'The order\'s legal moves depend on its current status. An enum with a transition table is enough here.' },
      { pattern: 'Strategy', classIds: ['assign-strategy', 'nearest'], why: 'The brief says the partner rule may change. Each rule is a class.' },
      { pattern: 'Decorator', classIds: ['price-calc', 'base-price', 'coupon'], why: 'Price rules add up one after another. Each wraps the previous one.' },
      { pattern: 'Observer', classIds: ['order-service', 'order-listener', 'notifier'], why: 'Many parties react to each change. New channels are new listeners.' },
    ],
    api: [
      { sig: 'Order checkout(Cart cart)', does: 'Prices the cart, saves a frozen order as PLACED, notifies listeners.' },
      { sig: 'Order updateStatus(String orderId, OrderStatus next)', does: 'Checks the move, assigns a partner on ACCEPTED, saves with a version check, notifies.' },
      { sig: 'Order cancel(String orderId)', does: 'Same as updateStatus with CANCELLED. Fails after READY.' },
    ],
  },
  code: [
    {
      classId: 'order-service',
      code: `@Service
public class OrderService {
  private final OrderRepository repo;
  private final PriceCalculator pricing;
  private final PartnerAssignmentStrategy assigner;
  private final List<OrderListener> listeners; // Spring injects every listener bean

  public Order checkout(Cart cart) {
    Order order = repo.save(Order.from(cart, pricing.price(cart)));
    listeners.forEach(l -> l.onStatusChanged(order, null, OrderStatus.PLACED));
    return order;
  }
  @Retryable(retryFor = OptimisticLockingFailureException.class, maxAttempts = 3)
  public Order updateStatus(String orderId, OrderStatus next) {
    Order order = repo.findById(orderId).orElseThrow();
    OrderStatus from = order.moveTo(next); // throws if the move is illegal
    DeliveryPartner partner = null;
    if (next == OrderStatus.ACCEPTED) {
      partner = assigner.assign(order).orElseThrow(() -> new NoPartnerException(orderId));
      order.assignPartner(partner.id());
    }
    Order saved;
    try {
      saved = repo.save(order); // UPDATE ... WHERE id = ? AND version = ?
    } catch (OptimisticLockingFailureException e) {
      if (partner != null) partner.release(orderId); // give the partner back
      throw e; // @Retryable reloads the order and checks the move again
    }
    listeners.forEach(l -> l.onStatusChanged(saved, from, next));
    return saved;
  }
}`,
      notes: [
        { line: 13, text: 'A retry starts from a fresh read, not from stale data' },
        { line: 16, text: 'The business rule is checked again on every try' },
        { line: 26, text: 'Undo the reservation, or the partner stays stuck as busy' },
        { line: 29, text: 'Listeners run only after the save worked' },
      ],
    },
    {
      classId: 'order',
      code: `@Entity
public class Order {
  @Id private String id = UUID.randomUUID().toString();
  private String customerId, restaurantId;
  private GeoPoint pickup;
  @ElementCollection private List<OrderLine> lines;
  private Money total;
  @Enumerated(EnumType.STRING) private OrderStatus status = OrderStatus.PLACED;
  private String partnerId;
  @Version private long version;

  public static Order from(Cart cart, Bill bill) {
    var o = new Order();
    o.customerId = cart.customerId();
    o.restaurantId = cart.restaurant().id();
    o.pickup = cart.restaurant().location();
    o.lines = cart.lines().entrySet().stream() // copy name and price now
        .map(e -> new OrderLine(e.getKey().name(), e.getKey().price(), e.getValue())).toList();
    o.total = bill.total();
    return o;
  }
  public OrderStatus moveTo(OrderStatus next) {
    if (!status.canMoveTo(next)) throw new IllegalStateException(status + " -> " + next);
    OrderStatus from = status;
    status = next;
    return from;
  }
  public void assignPartner(String partnerId) {
    if (this.partnerId != null) throw new IllegalStateException("partner already set");
    this.partnerId = partnerId;
  }
}`,
      notes: [
        { line: 10, text: 'JPA bumps this on every save and checks it in the WHERE' },
        { line: 17, text: 'A snapshot: later menu changes cannot touch this order' },
        { line: 23, text: 'The order refuses illegal moves itself' },
        { line: 29, text: 'Set once. A second assignment is a bug, so fail loudly.' },
      ],
    },
    {
      classId: 'order-status',
      code: `public enum OrderStatus {
  PLACED, ACCEPTED, READY, PICKED_UP, DELIVERED, CANCELLED;

  private static final Map<OrderStatus, Set<OrderStatus>> NEXT = Map.of(
      PLACED, EnumSet.of(ACCEPTED, CANCELLED),
      ACCEPTED, EnumSet.of(READY, CANCELLED),
      READY, EnumSet.of(PICKED_UP),
      PICKED_UP, EnumSet.of(DELIVERED),
      DELIVERED, EnumSet.noneOf(OrderStatus.class),
      CANCELLED, EnumSet.noneOf(OrderStatus.class));

  public boolean canMoveTo(OrderStatus next) {
    return NEXT.get(this).contains(next);
  }

  public boolean isFinal() {
    return NEXT.get(this).isEmpty();
  }
}`,
      notes: [
        { line: 4, text: 'The whole lifecycle in one table you can read at a glance' },
        { line: 7, text: 'No CANCELLED after READY: the food is already made' },
        { line: 13, text: 'One lookup answers "is this move legal?"' },
      ],
    },
    {
      classId: 'coupon',
      code: `public interface PriceCalculator {
  Bill price(Cart cart);
}

public class BasePrice implements PriceCalculator {
  private final Money deliveryFee;
  public BasePrice(Money deliveryFee) { this.deliveryFee = deliveryFee; }
  @Override
  public Bill price(Cart cart) {
    return Bill.of("Items", cart.subtotal()).withLine("Delivery fee", deliveryFee);
  }
}

public class CouponDiscount implements PriceCalculator {
  private final PriceCalculator inner;
  public CouponDiscount(PriceCalculator inner) { this.inner = inner; }
  @Override
  public Bill price(Cart cart) {
    Bill bill = inner.price(cart); // whatever is wrapped runs first
    Coupon c = cart.coupon();
    if (c == null || cart.subtotal().isLessThan(c.minOrder())) return bill;
    Money off = cart.subtotal().percent(c.percent()).min(c.maxOff());
    return bill.withLine("Coupon " + c.code(), off.negate());
  }
}

@Configuration
class PricingConfig {
  @Bean PriceCalculator pricing() {
    return new CouponDiscount(new BasePrice(Money.of(30))); // wrap order matters
  }
}`,
      notes: [
        { line: 15, text: 'Holds the interface, not BasePrice, so rules can stack' },
        { line: 19, text: 'Decorator: delegate first, then add its own line' },
        { line: 22, text: 'A cap stops a 50% coupon from emptying a big order' },
        { line: 30, text: 'The stack is built once. A SurgeFee would wrap here too.' },
      ],
    },
    {
      classId: 'nearest',
      code: `@Component
public class NearestPartnerStrategy implements PartnerAssignmentStrategy {
  private final PartnerDirectory directory; // geo index of online partners
  private final double maxKm;

  public NearestPartnerStrategy(PartnerDirectory directory,
      @Value("\${dispatch.max-km:5}") double maxKm) {
    this.directory = directory;
    this.maxKm = maxKm;
  }

  @Override
  public Optional<DeliveryPartner> assign(Order order) {
    List<DeliveryPartner> nearby = directory.freeWithin(order.pickup(), maxKm).stream()
        .sorted(Comparator.comparingDouble(p -> p.distanceTo(order.pickup())))
        .toList();
    for (DeliveryPartner p : nearby) {
      if (p.tryAssign(order.id())) return Optional.of(p); // we won this partner
    }
    return Optional.empty(); // everyone nearby was taken
  }
}`,
      notes: [
        { line: 14, text: 'A snapshot: a partner may be taken a moment later' },
        { line: 18, text: 'Atomic reserve. A false here just means try the next one.' },
        { line: 20, text: 'The caller decides: wait and retry, or widen the radius' },
      ],
    },
    {
      classId: 'partner',
      code: `public class DeliveryPartner {
  private final String id;
  private volatile GeoPoint location;
  private final AtomicReference<String> activeOrder = new AtomicReference<>();

  public DeliveryPartner(String id, GeoPoint location) {
    this.id = id;
    this.location = location;
  }

  // Only one order can win a free partner. Losers get false.
  public boolean tryAssign(String orderId) {
    return activeOrder.compareAndSet(null, orderId);
  }

  // Only the order that holds the partner can free them.
  public void release(String orderId) {
    activeOrder.compareAndSet(orderId, null);
  }

  public boolean isFree() { return activeOrder.get() == null; }
  public void moveTo(GeoPoint p) { location = p; }
  public double distanceTo(GeoPoint p) { return location.kmTo(p); }
  public String id() { return id; }
}`,
      notes: [
        { line: 3, text: 'volatile: GPS updates from one thread are seen by dispatch threads' },
        { line: 13, text: 'Check and set in one atomic step: no gap for a second order' },
        { line: 18, text: 'A stale release from an old order cannot free a new one' },
        { line: 21, text: 'Fine for display. Never use it to decide an assignment.' },
      ],
    },
    {
      classId: 'notifier',
      code: `public interface OrderListener {
  void onStatusChanged(Order order, OrderStatus from, OrderStatus to);
}

@Component
public class PushNotifier implements OrderListener {
  private final PushClient push;
  private final Executor executor;

  public PushNotifier(PushClient push, @Qualifier("notify") Executor executor) {
    this.push = push;
    this.executor = executor;
  }

  @Override
  public void onStatusChanged(Order order, OrderStatus from, OrderStatus to) {
    executor.execute(() -> { // never block the order thread
      String dedupKey = order.id() + ":" + to;
      push.send(order.customerId(), message(to), dedupKey);
    });
  }

  private String message(OrderStatus to) {
    return switch (to) {
      case ACCEPTED -> "The restaurant accepted your order";
      case PICKED_UP -> "Your order is on the way";
      case DELIVERED -> "Delivered. Enjoy your meal!";
      default -> "Order update: " + to;
    };
  }
}`,
      notes: [
        { line: 2, text: 'The only thing OrderService knows about notifications' },
        { line: 17, text: 'Hand off to another thread. The order update returns at once.' },
        { line: 18, text: 'Same order and status, same key: a retry does not spam' },
      ],
    },
  ],
  seq: [
    {
      title: 'Restaurant accepts; a partner is assigned',
      actors: [
        { id: 'client', label: 'restaurant app' },
        { id: 'order-service', label: ':OrderService' },
        { id: 'order', label: ':Order' },
        { id: 'nearest', label: ':NearestPartnerStrategy' },
        { id: 'partner', label: ':DeliveryPartner' },
        { id: 'notifier', label: ':PushNotifier' },
      ],
      steps: [
        { from: 'client', to: 'order-service', call: 'updateStatus(id, ACCEPTED)', say: 'The restaurant taps "accept".', codeOf: 'order-service', line: 14 },
        { from: 'order-service', to: 'order', call: 'moveTo(ACCEPTED)', say: 'The order checks the move is legal and changes its status.', codeOf: 'order', line: 23 },
        { from: 'order-service', to: 'nearest', call: 'assign(order)', say: 'The service asks the strategy for a partner.', codeOf: 'order-service', line: 19 },
        { from: 'nearest', to: 'partner', call: 'tryAssign(orderId)', say: 'The strategy tries to reserve the nearest free partner.', codeOf: 'nearest', line: 18 },
        { from: 'partner', to: 'nearest', call: 'true', ret: true, say: 'The compare-and-set wins. No other order can take this partner now.', codeOf: 'partner', line: 13 },
        { from: 'order-service', to: 'order', call: 'assignPartner(partnerId)', say: 'The order stores the partner id.', codeOf: 'order-service', line: 20 },
        { from: 'order-service', to: 'order-service', call: 'repo.save(order)', say: 'The save only works if nobody changed the order since we read it.', codeOf: 'order-service', line: 24 },
        { from: 'order-service', to: 'notifier', call: 'onStatusChanged(order, PLACED, ACCEPTED)', say: 'After the save, every listener hears about it.', codeOf: 'order-service', line: 29 },
        { from: 'notifier', to: 'client', call: 'push "accepted"', say: 'The push goes out on another thread.', codeOf: 'notifier', line: 19 },
      ],
    },
    {
      title: 'Checkout with a coupon',
      actors: [
        { id: 'client', label: 'customer app' },
        { id: 'order-service', label: ':OrderService' },
        { id: 'coupon', label: ':CouponDiscount' },
        { id: 'base-price', label: ':BasePrice' },
        { id: 'order', label: ':Order' },
      ],
      steps: [
        { from: 'client', to: 'order-service', call: 'checkout(cart)', say: 'The customer taps "place order".', codeOf: 'order-service', line: 8 },
        { from: 'order-service', to: 'coupon', call: 'price(cart)', say: 'The service prices the cart. It only sees PriceCalculator.', codeOf: 'order-service', line: 9 },
        { from: 'coupon', to: 'base-price', call: 'inner.price(cart)', say: 'The coupon asks the wrapped calculator first.', codeOf: 'coupon', line: 19 },
        { from: 'base-price', to: 'coupon', call: 'Bill(items + fee)', ret: true, say: 'The base bill has the items and the delivery fee.', codeOf: 'coupon', line: 10 },
        { from: 'coupon', to: 'coupon', call: 'percent, capped', say: 'The coupon works out its discount, capped at a maximum.', codeOf: 'coupon', line: 22 },
        { from: 'coupon', to: 'order-service', call: 'Bill(+ coupon line)', ret: true, say: 'The final bill comes back with one extra line.', codeOf: 'coupon', line: 23 },
        { from: 'order-service', to: 'order', call: 'Order.from(cart, bill)', say: 'The order copies names and prices from the cart.', codeOf: 'order', line: 17 },
      ],
    },
  ],
  responsibilities: {
    id: 'fd-resp',
    prompt: 'Drag each job to the class that should own it.',
    buckets: [
      { id: 'order-service', label: 'OrderService' },
      { id: 'order', label: 'Order' },
      { id: 'order-status', label: 'OrderStatus' },
      { id: 'partner', label: 'DeliveryPartner' },
      { id: 'coupon', label: 'CouponDiscount' },
    ],
    items: [
      { id: 'f1', text: 'Knows that READY cannot move to CANCELLED', bucket: 'order-status', why: 'Legal moves are a property of the status values themselves.' },
      { id: 'f2', text: 'Refuses a status change that is not allowed', bucket: 'order', why: 'The order guards its own state by asking its status.' },
      { id: 'f3', text: 'Copies item names and prices at checkout', bucket: 'order', why: 'The order builds its own snapshot in `Order.from`.' },
      { id: 'f4', text: 'Makes sure only one order can take it', bucket: 'partner', why: 'The busy flag is the partner\'s own data, guarded by CAS.' },
      { id: 'f5', text: 'Frees itself only for the order that holds it', bucket: 'partner', why: 'A conditional release stops an old order from freeing a new one.' },
      { id: 'f6', text: 'Adds a discount line on top of another price rule', bucket: 'coupon', why: 'That is the decorator\'s single job.' },
      { id: 'f7', text: 'Releases the reserved partner when the save conflicts', bucket: 'order-service', why: 'Only the use case knows both steps, so it owns the cleanup.' },
      { id: 'f8', text: 'Calls every listener after a successful save', bucket: 'order-service', why: 'It knows when the change is final. Listeners stay unaware of each other.' },
    ],
  },
  codeReview: [
    {
      id: 'fd-cr-check-then-act',
      q: 'Two restaurants accept orders at the same moment. What can go wrong here?',
      code: `public Optional<DeliveryPartner> assign(Order order) {
  for (DeliveryPartner p : directory.nearby(order.pickup())) {
    if (p.isFree()) {
      p.setActiveOrder(order.id());
      return Optional.of(p);
    }
  }
  return Optional.empty();
}`,
      options: [
        'Nothing: the loop returns at the first free partner, so each call assigns exactly one partner',
        'Both threads see the same partner as free, and both assign it. One partner gets two orders.',
        'Ranking only by distance sends both orders to slow partners; it should sort by rating first',
        'setActiveOrder is a plain setter, so the second write throws and that restaurant gets an error',
      ],
      answer: 1,
      why: 'Checking and then setting is two steps with a gap between them. Use `compareAndSet(null, orderId)` so the check and the set happen as one atomic step.',
    },
    {
      id: 'fd-cr-blind-update',
      q: 'This endpoint updates order status. What is wrong?',
      code: `@PutMapping("/orders/{id}/status")
public void update(@PathVariable String id, @RequestBody OrderStatus next) {
  Order o = repo.findById(id).orElseThrow();
  o.setStatus(next); // Order has no @Version field
  repo.save(o);
}`,
      options: [
        'Setting a status is not idempotent, so it should be a POST, not a PUT, to avoid unsafe retries',
        'Any move is allowed, like DELIVERED back to PLACED; and with no version, concurrent updates silently overwrite each other',
        'findById loads the full order graph on every call; it should be cached to keep the endpoint fast',
        'Nothing: JPA wraps save() in a transaction, so concurrent updates are serialised by the database',
      ],
      answer: 1,
      why: 'The setter skips the lifecycle rules. Use `order.moveTo(next)`, which asks `canMoveTo`. Add `@Version` so the second save fails instead of winning silently.',
    },
    {
      id: 'fd-cr-notify-in-tx',
      q: 'Why is this a problem in production?',
      code: `@Transactional
public Order updateStatus(String id, OrderStatus next) {
  Order o = repo.findById(id).orElseThrow();
  o.moveTo(next);
  smsClient.send(o.customerPhone(), "Status: " + next); // ~2s, may throw
  pushClient.send(o.customerId(), "Status: " + next);
  return repo.save(o);
}`,
      options: [
        'SMS and push are sent one after another; sending them in parallel would halve the latency',
        'Messages go out before the commit: a slow SMS holds a DB connection, and a failed SMS rolls back a real status change',
        'repo.save comes last, so the change is lost if push fails; moving save above the sends fixes it',
        'The clients are built per request; a shared static notifier would reuse connections and fix the delay',
      ],
      answer: 1,
      why: 'Side effects must follow the commit and must not decide it. Save first, then tell `OrderListener`s, each sending on its own thread.',
    },
  ],
};
export default x;
