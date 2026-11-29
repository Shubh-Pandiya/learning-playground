import type { PatternLab } from '../../types';

const lab: PatternLab = {
  id: 'state',
  plain:
    "An order can be created, paid, shipped or cancelled. The same action, like cancel, must do different things in each case, and some actions are not allowed at all. Instead of a switch in every method, give each status its own class.",
  analogy: {
    title: 'A vending machine button',
    text: "Press the snack button before you insert a coin and nothing comes out. Insert a coin and the same button now drops a snack. The button never changes. What it does depends on the mode the machine is in, and each mode knows which mode comes next.",
  },
  terms: [
    { term: 'Context', means: "The object whose behavior changes, here `Order`. It holds the current state and passes every action to it." },
    { term: 'State object', means: "One class per status, such as `PaidState`. It decides what each action does in that status." },
    { term: 'Transition', means: "A move from one status to the next, such as PAID to SHIPPED, caused by an action." },
    { term: 'Illegal transition', means: "An action that is not allowed in the current status, such as shipping a cancelled order. It must fail loudly." },
  ],
  before: {
    title: 'Order with a status switch in every method',
    code: `public class Order {
  private final String id;
  private OrderStatus status = OrderStatus.CREATED;

  public void pay() {
    switch (status) {
      case CREATED -> status = OrderStatus.PAID;
      default -> throw new IllegalStateException("cannot pay when " + status);
    }
  }

  public void ship() {
    if (status != OrderStatus.PAID) throw new IllegalStateException("not paid");
    status = OrderStatus.SHIPPED;
  }

  public void cancel(RefundService refunds) {
    switch (status) {
      case CREATED -> status = OrderStatus.CANCELLED;
      case PAID -> { refunds.refund(id); status = OrderStatus.CANCELLED; }
      case SHIPPED -> status = OrderStatus.CANCELLED; // bug: should start a return
      default -> { }
    }
  }
}`,
    smells: [
      { line: 6, text: 'Every method switches on status; adding ON_HOLD means editing all of them' },
      { line: 13, text: 'The rules for one status are spread across many methods' },
      { line: 21, text: 'A wrong rule hides in one branch: a shipped order is silently cancelled' },
      { line: 22, text: 'Cancel on a cancelled order is ignored, not rejected' },
    ],
  },
  after: {
    title: 'Each status is a class; Order delegates to the current one',
    code: `public interface OrderState {
  OrderStatus status();
  default void pay(Order o) { reject("pay"); }
  default void ship(Order o) { reject("ship"); }
  default void cancel(Order o) { reject("cancel"); }
  private void reject(String action) {
    throw new IllegalStateException(action + " not allowed when " + status());
  }
}

final class CreatedState implements OrderState {
  public OrderStatus status() { return OrderStatus.CREATED; }
  public void pay(Order o) { o.transitionTo(new PaidState()); }
  public void cancel(Order o) { o.transitionTo(new CancelledState()); }
}

final class PaidState implements OrderState {
  public OrderStatus status() { return OrderStatus.PAID; }
  public void ship(Order o) { o.transitionTo(new ShippedState()); }
  public void cancel(Order o) {
    o.raise(new RefundRequested(o.id()));
    o.transitionTo(new CancelledState());
  }
}

final class ShippedState implements OrderState {
  public OrderStatus status() { return OrderStatus.SHIPPED; }
  public void cancel(Order o) { throw new IllegalStateException("shipped: start a return"); }
}

final class CancelledState implements OrderState {
  public OrderStatus status() { return OrderStatus.CANCELLED; }
}

public class Order {
  private final String id;
  private final List<DomainEvent> events = new ArrayList<>();
  private OrderState state = new CreatedState();
  public void pay() { state.pay(this); }
  public void ship() { state.ship(this); }
  public void cancel() { state.cancel(this); }
  void transitionTo(OrderState next) { this.state = next; }
  void raise(DomainEvent e) { events.add(e); }
  public String id() { return id; }
}`,
    added: [1, 2, 3, 4, 5, 6, 7, 11, 13, 14, 17, 19, 20, 21, 22, 26, 28, 31, 38, 39, 40, 41, 42],
    notes: [
      { line: 3, text: 'By default every action is rejected; a state opts in to what it allows' },
      { line: 13, text: 'The state itself knows its next state. This is what makes it State, not Strategy' },
      { line: 21, text: 'The refund rule lives only in PaidState; a listener does the actual refund' },
      { line: 28, text: 'A clear, specific error instead of a silent wrong move' },
      { line: 41, text: 'Order has no switch: it just passes the call to its current state' },
    ],
  },
  changes: [
    "The status switches are gone. Each status class says what each action does in that status.",
    "Anything a state does not override is rejected by the default methods, so illegal moves fail loudly.",
    "Adding ON_HOLD is one new class plus the transitions into it. The other states barely change.",
    "The cost: more classes, and the full picture of all transitions is now spread over files. A table in the docs or a test helps.",
  ],
  seq: {
    title: 'cancel() on a PAID order, then ship()',
    actors: [
      { id: 'client', label: 'OrderAdminService' },
      { id: 'order', label: ':Order' },
      { id: 'paid', label: ':PaidState' },
      { id: 'cancelled', label: ':CancelledState' },
    ],
    steps: [
      { from: 'client', to: 'order', call: 'cancel()', say: 'An admin cancels an order that is already paid.', line: 41 },
      { from: 'order', to: 'paid', call: 'cancel(this)', say: 'The order does not check its status. It hands the call to its current state.', line: 41 },
      { from: 'paid', to: 'order', call: 'raise(RefundRequested)', say: 'Paid orders need money back, so the state records a refund request.', line: 21 },
      { from: 'paid', to: 'order', call: 'transitionTo(new CancelledState())', say: 'The paid state moves the order to cancelled.', line: 22 },
      { from: 'client', to: 'order', call: 'ship()', say: 'Later, a warehouse job tries to ship the same order.', line: 40 },
      { from: 'order', to: 'cancelled', call: 'ship(this)', say: 'The order passes the call to its new current state.', line: 40 },
      { from: 'cancelled', to: 'client', call: 'IllegalStateException', ret: true, say: 'Cancelled does not allow ship, so the default method rejects it with a clear message.', line: 7 },
    ],
  },
  complete: {
    prompt: "Two boxes are hidden. Drag in the names that let Order change behavior as its status changes.",
    hide: ['state', 'paid'],
    decoys: ['OrderStatusSwitch', 'OrderStrategy', 'StateManagerSingleton'],
    why: "`Order` holds one `OrderState` and passes each action to it. `PaidState` implements that interface and moves the order on to the next state. A switch class would bring back the scattered branches, and a strategy would not know which state comes next.",
  },
  misuse: [
    {
      id: 'dpl-state-m1',
      q: "Support finds orders that went from CANCELLED to SHIPPED, even though the state classes reject that. How did it happen?",
      code: `@Entity
@Data
public class Order {
  @Id private String id;
  @Enumerated(EnumType.STRING)
  private OrderStatus status;
  public void ship() { status.state().ship(this); }
}

// in WarehouseSyncJob
Order order = orders.findById(id).orElseThrow();
order.setStatus(OrderStatus.SHIPPED);
orders.save(order);`,
      options: [
        'JPA reorders the updates',
        'Lombok `@Data` generates a public `setStatus`, so other code can skip the state rules; expose only action methods like `ship()`',
        'The enum should be stored as ORDINAL',
        'The warehouse job should use a native query',
      ],
      answer: 1,
      why: "The pattern only protects transitions if the state can change in no other way. A public setter is a back door. Remove it, keep `transitionTo` package-private, and let jobs call `ship()`. A native query would be an even bigger back door.",
    },
    {
      id: 'dpl-state-m2',
      q: "To save objects, each state is now a shared singleton. Order A suddenly shows the payment time of order B. Why?",
      code: `final class PaidState implements OrderState {
  static final PaidState INSTANCE = new PaidState();
  private Instant paidAt; // when this order was paid

  void enter(Order o) { paidAt = Instant.now(); }
  public OrderStatus status() { return OrderStatus.PAID; }
  public void ship(Order o) { o.transitionTo(ShippedState.INSTANCE); }
}`,
      options: [
        'Singletons are always wrong for states',
        'One `PaidState` object is shared by every order, so `paidAt` belongs to whoever was paid last; keep per-order data in `Order`',
        '`Instant.now()` is not thread-safe',
        'It needs `volatile` on `paidAt`',
      ],
      answer: 1,
      why: "Shared state objects are fine, and common, as long as they hold no data about one order. Per-order facts like `paidAt` belong in the context. `volatile` would only make the wrong value visible faster.",
    },
  ],
  lookalike: [
    {
      id: 'dpl-state-l1',
      q: "At checkout the user picks standard, express or same-day shipping. Each option prices delivery differently. The choice never changes by itself. Which pattern fits?",
      options: ['State', 'Strategy', 'Chain of Responsibility', 'Command'],
      answer: 1,
      why: "The caller picks the behavior, and it stays fixed. Nothing moves from one option to another as a lifecycle. That is Strategy. State is for behavior that changes because the object's own status moves on.",
    },
    {
      id: 'dpl-state-l2',
      q: "A `Ticket` has OPEN, IN_PROGRESS and DONE. Each action only changes the status; no action does different work per status. What should you build?",
      options: [
        'State pattern with three classes',
        'An enum plus an allowed-moves table, such as `EnumMap<Status, Set<Status>>`, checked in one method',
        'Strategy',
        'Observer',
      ],
      answer: 1,
      why: "With few states and no per-state behavior, classes are ceremony. A table of allowed moves keeps every rule in one place and still rejects illegal ones. Move to state classes when each status starts doing real work.",
    },
  ],
  mistakes: [
    "Leaving a public `setStatus` so other code can skip the transition rules.",
    "Storing per-order data inside shared state objects.",
    "Silently ignoring an action that is not allowed instead of throwing a clear error.",
    "Expecting the pattern to handle two pods changing the same order at once. Use a version column for that.",
  ],
  interview: [
    {
      q: 'Enum or one class per state: how do you choose?',
      a: "An enum works well when states hold no data and the rules are short. You can give each constant its own method body, or keep an `EnumMap` of allowed next states. Classes pay off when each state does real work, needs injected services, or has many actions. Spring Statemachine adds guards and actions as configuration, but it is heavy for a simple order flow. Start small and move up when the switches start to hurt.",
      followUps: ['What do enum constant-specific methods look like?', 'When would you pick Spring Statemachine?', 'How do you draw the transitions for reviewers?'],
      seniorSignal: "Chooses by data and behavior per state, not by habit, and names the lighter enum option first.",
    },
    {
      q: 'How do you store a state-pattern order in a database with JPA?',
      a: "Persist the status as an enum column with `@Enumerated(EnumType.STRING)`, not the state object. When the order loads, map the status to its state object, often a stateless singleton per status. Keep per-order data, such as `paidAt`, in the entity. Add a `@Version` column so two updates to the same order cannot both win.",
      followUps: ['Why STRING and not ORDINAL?', 'Where does the status-to-state mapping live?', 'How do you migrate when you add a status?'],
      seniorSignal: "Separates the stored status from behavior objects and adds optimistic locking for concurrent transitions.",
    },
    {
      q: 'Two pods call cancel() and ship() on the same paid order at the same time. What happens?',
      a: "Each pod loads its own copy of the order, so both see PAID and both moves look legal. In-JVM locks do not help across pods. Use optimistic locking: a `@Version` column, or `UPDATE orders SET status = ? WHERE id = ? AND status = 'PAID'`. One update wins. The loser gets a conflict, reloads, and now sees the new state, which rejects its action cleanly.",
      followUps: ['When would you use SELECT ... FOR UPDATE instead?', 'Should the loser retry automatically?', 'How do you report the conflict to the user?'],
      seniorSignal: "Knows the pattern decides behavior but the database decides who wins, and describes the reload-and-reapply path.",
    },
    {
      q: 'How do you test a state machine thoroughly?',
      a: "Write a table-driven test over every pair of state and action. For each pair, assert either the expected next state and side effects, or the expected rejection. This catches missing rules, such as cancel on SHIPPED, that one-off tests miss. Keep the same table in the docs so product and engineering agree on the rules.",
      followUps: ['How do you keep the test table and the code in sync?', 'How would you test side effects like the refund request?'],
      seniorSignal: "Tests the full state-by-action matrix, including rejections, not just the happy path.",
    },
  ],
};
export default lab;
