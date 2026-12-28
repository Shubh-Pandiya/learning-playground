import type { ProblemExtra } from '../../types';

const x: ProblemExtra = {
  id: 'vending-machine',
  plain:
    "The machine is always in one of four modes: idle, has money, dispensing, or sold out. Each mode is a small class that decides what a button press does. The machine just forwards every press to the current mode. Money is counted in whole paise, and change is planned before the product drops.",
  terms: [
    { term: 'State pattern', means: "Each mode of an object is its own class. The object forwards every call to its current mode object." },
    { term: 'Context', means: "The object that holds the current state and forwards calls to it. Here it is `VendingMachine`." },
    { term: 'Float', means: "The coins and notes physically inside the machine. Change can only be paid from these." },
    { term: 'Canonical coin set', means: "A coin set where taking the largest coin first always gives the fewest coins, like 1, 2, 5, 10." },
    { term: 'Event loop', means: "One thread that runs queued events one at a time, so two events never touch the same data at once." },
  ],
  framework: {
    functional: [
      "A user inserts coins or notes, and the balance goes up.",
      "A user selects a slot code like B4 and gets the product and the change.",
      "A user can cancel before dispensing and gets the money back.",
      "The machine refuses a sale it cannot give exact change for.",
      "A sold-out machine rejects money up front.",
      "An operator refills slots and coins, and changes prices remotely.",
    ],
    nonFunctional: [
      "Money is exact: no rounding errors, ever.",
      "Coin, keypad and refill events arrive on different threads, and none may be lost.",
      "A new mode (maintenance) or coin set (new country) is added without editing tested code.",
    ],
    outOfScope: [
      "Card and UPI payments. I will show where they would plug in.",
      "Fleet management and the backend that collects telemetry.",
      "Motor and sensor drivers. They sit behind small hardware interfaces.",
    ],
    nouns: [
      { noun: 'Vending machine', becomes: 'class', classId: 'machine', why: "The entry point. It holds the current state, the balance and the inventory." },
      { noun: 'Idle / has money / sold out', becomes: 'class', classId: 'state', why: "Modes with different rules for the same button. Each becomes a class behind `VendingState`." },
      { noun: 'Slot (B4)', becomes: 'class', classId: 'slot', why: "A spiral with a product and a count. It must guard its count against a refill thread." },
      { noun: 'Product', becomes: 'class', classId: 'product', why: "Catalogue data (sku, name, price) shared by several slots." },
      { noun: 'Coin / note', becomes: 'enum', classId: 'denomination', why: "A fixed set of values. One enum with a value is enough; no subclass per coin." },
      { noun: 'Change', becomes: 'class', classId: 'change', why: "An algorithm with real variants (greedy, DP), so it becomes a strategy interface." },
      { noun: 'Price', becomes: 'field', why: "A `Money` value on `Product`. It has no behaviour of its own." },
      { noun: 'Balance', becomes: 'field', why: "A `Money` field on the machine. It is per-sale data, so it does not live in a state." },
      { noun: 'Display', becomes: 'skip', why: "A thin hardware adapter the machine writes to. Off the diagram to keep the focus on states." },
      { noun: 'Operator', becomes: 'skip', why: "An actor, not an object. Refill and reprice are just methods it calls." },
    ],
    patterns: [
      { pattern: 'State', classIds: ['machine', 'state', 'idle', 'has-money', 'dispensing', 'out-of-stock'], why: "The same button does different things per mode. Each mode class answers every event and picks the next mode." },
      { pattern: 'Strategy', classIds: ['change', 'greedy', 'dp'], why: "Change-making differs by coin set and float. The acceptor depends on the interface, so a deployment swaps the algorithm." },
      { pattern: 'Flyweight (shared states)', classIds: ['state'], why: "States keep no fields. One instance of each serves every machine, so transitions allocate nothing." },
    ],
    api: [
      { sig: 'void insert(Denomination d)', does: "Queues a coin or note event. The current state decides whether to credit it." },
      { sig: 'void select(String code)', does: "Queues a selection. In `HasMoneyState` it checks price, change and stock, then dispenses." },
      { sig: 'void cancel()', does: "Queues a cancel. Only `HasMoneyState` has anything to refund." },
      { sig: 'void refill(String code, int qty)', does: "Operator call. Adds stock to a slot; a sold-out machine goes back to idle." },
    ],
  },
  code: [
    {
      classId: 'machine',
      code: `public class VendingMachine {
  private final Inventory inventory;
  private final PaymentAcceptor payment;
  private final Display display;
  private final Motor motor;
  private final ExecutorService loop = Executors.newSingleThreadExecutor();
  private VendingState state;
  private Money balance = Money.ZERO;
  private Slot selected;

  public VendingMachine(Inventory inv, PaymentAcceptor pay, Display display, Motor motor) {
    this.inventory = inv; this.payment = pay; this.display = display; this.motor = motor;
    this.state = inv.isEmpty() ? VendingState.OUT_OF_STOCK : VendingState.IDLE;
  }

  public void insert(Denomination d) { loop.execute(() -> state.insert(this, d)); }
  public void select(String code) { loop.execute(() -> state.select(this, code)); }
  public void cancel() { loop.execute(() -> state.cancel(this)); }

  void setState(VendingState next) {
    state = next;
    display.show(next, balance);
    if (next == VendingState.DISPENSING) loop.execute(() -> state.dispense(this));
  }

  void show(String msg) { display.show(msg); }
  Money balance() { return balance; }  void setBalance(Money b) { balance = b; }
  Slot selected() { return selected; }  void setSelected(Slot s) { selected = s; }
  Inventory inventory() { return inventory; }
  PaymentAcceptor payment() { return payment; }
  Motor motor() { return motor; }
}`,
      notes: [
        { line: 6, text: "One thread runs every event. Coin, keypad and door threads only queue work, so state and balance never race." },
        { line: 16, text: "No `if (status == ...)`: the machine forwards the event to whatever state it holds." },
        { line: 22, text: "The machine updates the display after each transition, so states never call hardware." },
        { line: 23, text: "Dispensing is queued as the next event, after the current `select` finishes." },
      ],
    },
    {
      classId: 'state',
      code: `public interface VendingState {
  // One shared instance per state. They hold no fields, so every machine can use them.
  VendingState IDLE = new IdleState();
  VendingState HAS_MONEY = new HasMoneyState();
  VendingState DISPENSING = new DispensingState();
  VendingState OUT_OF_STOCK = new OutOfStockState();

  void insert(VendingMachine m, Denomination d);
  void select(VendingMachine m, String code);
  void dispense(VendingMachine m);
  void cancel(VendingMachine m);
}`,
      notes: [
        { line: 2, text: "Stateless states: per-sale data (balance, selected slot) lives in the machine." },
        { line: 8, text: "The machine is a parameter, not a field. That is what makes sharing safe." },
        { line: 11, text: "Every state must answer every event, even if the answer is \"not now\"." },
      ],
    },
    {
      classId: 'idle',
      code: `final class IdleState implements VendingState {
  public void insert(VendingMachine m, Denomination d) {
    if (!m.payment().accept(d)) return;            // fake coin: the hardware returns it
    m.setBalance(m.balance().plus(d.value()));
    m.setState(HAS_MONEY);
  }

  public void select(VendingMachine m, String code) { m.show("Insert money first"); }
  public void dispense(VendingMachine m) { }       // nothing selected yet
  public void cancel(VendingMachine m) { }         // nothing to refund
}`,
      notes: [
        { line: 5, text: "The state itself picks the next state. The machine never decides." },
        { line: 8, text: "Select while idle is an explicit, testable rule, not a missing switch case." },
      ],
    },
    {
      classId: 'has-money',
      code: `final class HasMoneyState implements VendingState {
  public void insert(VendingMachine m, Denomination d) {
    if (m.payment().accept(d)) m.setBalance(m.balance().plus(d.value()));
  }

  public void select(VendingMachine m, String code) {
    Slot slot = m.inventory().slot(code);
    if (slot == null) { m.show("No slot " + code); return; }
    Money price = slot.product().price();          // read once for this sale
    if (m.balance().lessThan(price)) { m.show("Insert " + price.minus(m.balance())); return; }
    Money change = m.balance().minus(price);
    if (!m.payment().canPay(change)) { m.show("Exact change only"); return; }
    if (!slot.tryTake()) { m.show(code + " is sold out"); return; }
    m.setBalance(change);                          // what is left is the change owed
    m.setSelected(slot);
    m.setState(DISPENSING);
  }

  public void dispense(VendingMachine m) { m.show("Select a product"); }

  public void cancel(VendingMachine m) {
    m.payment().payOut(m.balance());
    m.setBalance(Money.ZERO);
    m.setState(IDLE);
  }
}`,
      notes: [
        { line: 9, text: "The price is read once. A remote price change cannot alter it mid-sale." },
        { line: 12, text: "Change is checked before stock is taken. An impossible change refuses the sale." },
        { line: 13, text: "Atomic take: a refill on another thread cannot corrupt the count." },
        { line: 22, text: "Refund uses the same change calculator as a normal payout." },
      ],
    },
    {
      classId: 'dispensing',
      code: `final class DispensingState implements VendingState {
  public void insert(VendingMachine m, Denomination d) {
    m.show("Busy, coin returned");                 // not accepted, so it drops to the tray
  }
  public void select(VendingMachine m, String code) { m.show("Please wait"); }
  public void cancel(VendingMachine m) { m.show("Too late to cancel"); }

  public void dispense(VendingMachine m) {
    m.motor().spin(m.selected().code());           // the product falls
    List<Denomination> coins = m.payment().payOut(m.balance());
    m.show("Take your change: " + coins);
    m.setBalance(Money.ZERO);
    m.setSelected(null);
    m.setState(m.inventory().isEmpty() ? OUT_OF_STOCK : IDLE);
  }
}`,
      notes: [
        { line: 2, text: "Insert during dispense is a written rule, not an accident." },
        { line: 10, text: "Pays exactly the change that `select` already proved was possible." },
        { line: 14, text: "The last sale can move the machine to sold out." },
      ],
    },
    {
      classId: 'slot',
      code: `public class Slot {
  private final String code;
  private volatile Product product;                // immutable; a reprice swaps it
  private final AtomicInteger count;

  public Slot(String code, Product product, int count) {
    this.code = code;
    this.product = product;
    this.count = new AtomicInteger(count);
  }

  /** Takes one unit only if one is left. Safe against a refill on another thread. */
  public boolean tryTake() {
    while (true) {
      int c = count.get();
      if (c == 0) return false;
      if (count.compareAndSet(c, c - 1)) return true;   // lost the race? read again
    }
  }

  public void add(int qty) { count.addAndGet(qty); }

  void reprice(Money price) { product = product.withPrice(price); }

  public String code() { return code; }
  public Product product() { return product; }
}

public record Product(String sku, String name, Money price) {
  Product withPrice(Money p) { return new Product(sku, name, p); }
}`,
      notes: [
        { line: 3, text: "`volatile` makes a new product reference visible to the sale thread at once." },
        { line: 17, text: "Compare-and-set: decrement only if nobody changed the count since we read it." },
        { line: 21, text: "A refill just adds. `addAndGet` is atomic, so no update is lost." },
        { line: 29, text: "Price is `Money` in paise, never `double`." },
      ],
    },
    {
      classId: 'payment',
      code: `public class PaymentAcceptor {
  // \`float\` is a Java keyword, so the UML field is called cashFloat here.
  private final Map<Denomination, Integer> cashFloat = new EnumMap<>(Denomination.class);
  private final ChangeCalculator change;
  private final CoinMech coinMech;

  public PaymentAcceptor(ChangeCalculator change, CoinMech coinMech) {
    this.change = change;
    this.coinMech = coinMech;
  }

  public boolean accept(Denomination d) {
    if (!coinMech.validate(d)) return false;       // fake coin
    cashFloat.merge(d, 1, Integer::sum);
    return true;
  }

  public boolean canPay(Money amount) {
    return change.compute(amount, Map.copyOf(cashFloat)).isPresent();
  }

  public List<Denomination> payOut(Money amount) {
    Map<Denomination, Integer> plan = change.compute(amount, Map.copyOf(cashFloat))
        .orElseThrow(() -> new IllegalStateException("cannot pay " + amount));
    List<Denomination> out = new ArrayList<>();
    plan.forEach((d, n) -> {
      cashFloat.merge(d, -n, Integer::sum);
      for (int i = 0; i < n; i++) { coinMech.eject(d); out.add(d); }
    });
    return out;
  }
}`,
      notes: [
        { line: 4, text: "Depends on the interface. Greedy or DP is chosen per deployment." },
        { line: 14, text: "An inserted coin joins the float at once, so it can be used for change." },
        { line: 19, text: "Same calculator, same float as `payOut`. Both run on the event-loop thread." },
        { line: 27, text: "Coins leave the float only when they are physically ejected." },
      ],
    },
    {
      classId: 'dp',
      code: `public final class BoundedDpChange implements ChangeCalculator {
  private static final int INF = Integer.MAX_VALUE / 2;

  @Override
  public Optional<Map<Denomination, Integer>> compute(Money amount,
      Map<Denomination, Integer> cashFloat) {
    int target = Math.toIntExact(amount.minor());
    List<Denomination> ds = List.copyOf(cashFloat.keySet());
    int n = ds.size();
    int[][] best = new int[n + 1][target + 1];     // fewest coins using the first i types
    Arrays.fill(best[0], INF);
    best[0][0] = 0;
    for (int i = 1; i <= n; i++) {
      int v = ds.get(i - 1).minor(), have = cashFloat.get(ds.get(i - 1));
      for (int a = 0; a <= target; a++) {
        best[i][a] = best[i - 1][a];
        for (int k = 1; k <= have && k * v <= a; k++)   // use k coins, never more than we have
          best[i][a] = Math.min(best[i][a], best[i - 1][a - k * v] + k);
      }
    }
    if (best[n][target] >= INF) return Optional.empty();   // no exact change possible
    Map<Denomination, Integer> plan = new EnumMap<>(Denomination.class);
    for (int i = n, a = target; i > 0; i--) {      // walk back to find each k
      int v = ds.get(i - 1).minor(), k = 0;
      while (best[i - 1][a - k * v] + k != best[i][a]) k++;
      if (k > 0) plan.put(ds.get(i - 1), k);
      a -= k * v;
    }
    return Optional.of(plan);
  }
}`,
      notes: [
        { line: 10, text: "`best[i][a]` = fewest coins that make amount `a` from the first `i` coin types." },
        { line: 17, text: "The bound `k <= have` is what greedy ignores. Owing 6 with no 1s, this finds 2+2+2." },
        { line: 21, text: "Empty means \"refuse the sale\". The caller checks this before dispensing." },
        { line: 25, text: "Rebuild the plan: find how many coins of each type the best answer used." },
      ],
    },
  ],
  seq: [
    {
      title: 'Insert a 50 note, then select B4 (price 35)',
      actors: [
        { id: 'client', label: 'user' },
        { id: 'machine', label: ':VendingMachine' },
        { id: 'idle', label: ':IdleState' },
        { id: 'has-money', label: ':HasMoneyState' },
        { id: 'payment', label: ':PaymentAcceptor' },
        { id: 'slot', label: 'B4:Slot' },
      ],
      steps: [
        { from: 'client', to: 'machine', call: 'insert(NOTE_50)', say: 'The user feeds a 50 note. The machine queues the event.', codeOf: 'machine', line: 16 },
        { from: 'machine', to: 'idle', call: 'insert(this, NOTE_50)', say: 'The machine is idle, so IdleState handles it.', codeOf: 'idle', line: 2 },
        { from: 'idle', to: 'payment', call: 'accept(NOTE_50)', say: 'The note is checked and added to the float.', codeOf: 'idle', line: 3 },
        { from: 'idle', to: 'machine', call: 'setState(HAS_MONEY)', say: 'Balance is 50. Idle moves the machine to HasMoney.', codeOf: 'idle', line: 5 },
        { from: 'client', to: 'machine', call: 'select("B4")', say: 'The user presses B4.', codeOf: 'machine', line: 17 },
        { from: 'machine', to: 'has-money', call: 'select(this, "B4")', say: 'Now the HasMoney state answers the same kind of call.', codeOf: 'has-money', line: 6 },
        { from: 'has-money', to: 'payment', call: 'canPay(15)', say: 'Before anything drops, it checks that 15 in change can be paid.', codeOf: 'has-money', line: 12 },
        { from: 'has-money', to: 'slot', call: 'tryTake()', say: 'It takes one unit from B4, atomically.', codeOf: 'has-money', line: 13 },
        { from: 'slot', to: 'has-money', call: 'true', ret: true, say: 'One unit was left, so the take succeeds.', codeOf: 'slot', line: 17 },
        { from: 'has-money', to: 'machine', call: 'setState(DISPENSING)', say: 'The sale is safe. The machine moves to Dispensing.', codeOf: 'has-money', line: 16 },
      ],
    },
    {
      title: 'Dispense B4 and pay 15 in change',
      actors: [
        { id: 'machine', label: ':VendingMachine' },
        { id: 'dispensing', label: ':DispensingState' },
        { id: 'payment', label: ':PaymentAcceptor' },
        { id: 'dp', label: ':BoundedDpChange' },
        { id: 'client', label: 'user' },
      ],
      steps: [
        { from: 'machine', to: 'dispensing', call: 'dispense(this)', say: 'The queued dispense event runs next on the loop thread.', codeOf: 'machine', line: 23 },
        { from: 'dispensing', to: 'dispensing', call: 'motor.spin("B4")', say: 'The spiral turns and the product falls.', codeOf: 'dispensing', line: 9 },
        { from: 'dispensing', to: 'payment', call: 'payOut(15)', say: 'It asks the acceptor for the change.', codeOf: 'dispensing', line: 10 },
        { from: 'payment', to: 'dp', call: 'compute(15, float)', say: 'The DP plans the fewest coins using only coins in the machine.', codeOf: 'payment', line: 23 },
        { from: 'dp', to: 'payment', call: '{COIN_10: 1, COIN_5: 1}', ret: true, say: 'The plan is one 10 and one 5.', codeOf: 'dp', line: 29 },
        { from: 'payment', to: 'client', call: '[COIN_10, COIN_5]', ret: true, say: 'The coins are ejected and leave the float.', codeOf: 'payment', line: 28 },
        { from: 'dispensing', to: 'machine', call: 'setState(IDLE)', say: 'Stock is left, so the machine goes back to idle.', codeOf: 'dispensing', line: 14 },
      ],
    },
  ],
  responsibilities: {
    id: 'vm-resp',
    prompt: 'Drag each responsibility to the class that should own it.',
    buckets: [
      { id: 'machine', label: 'VendingMachine', sub: 'context' },
      { id: 'has-money', label: 'HasMoneyState', sub: 'a concrete state' },
      { id: 'slot', label: 'Slot', sub: 'one spiral' },
      { id: 'payment', label: 'PaymentAcceptor', sub: 'cash and float' },
      { id: 'change', label: 'ChangeCalculator', sub: 'strategy' },
    ],
    items: [
      { id: 'r1', text: 'Holds the current state and forwards every event to it', bucket: 'machine', why: "That is the context's whole job in the State pattern." },
      { id: 'r2', text: 'Runs all events on one thread, in order', bucket: 'machine', why: "The machine owns the event loop, so states can assume no other event runs at the same time." },
      { id: 'r3', text: 'Refuses a sale when the balance is below the price', bucket: 'has-money', why: "Only the has-money mode can sell. Other states never see a price check." },
      { id: 'r4', text: 'Moves the machine to Dispensing after a successful select', bucket: 'has-money', why: "States own their transitions; the machine never branches on status." },
      { id: 'r5', text: 'Decrements the count only if a unit is left', bucket: 'slot', why: "The count is the shared data, so the slot guards it with a compare-and-set." },
      { id: 'r6', text: 'Knows how many 5-rupee coins are physically inside', bucket: 'payment', why: "The acceptor owns the float. Nobody else touches the coin hardware." },
      { id: 'r7', text: 'Rejects a fake coin', bucket: 'payment', why: "Validation is a hardware detail behind the acceptor." },
      { id: 'r8', text: 'Finds the fewest coins for 15 from a limited float', bucket: 'change', why: "An algorithm with variants (greedy, DP) sits behind the strategy interface." },
      { id: 'r9', text: 'Returns "impossible" when exact change cannot be made', bucket: 'change', why: "`Optional.empty()` from the calculator lets the state refuse the sale cleanly." },
    ],
  },
  codeReview: [
    {
      id: 'vm-cr-check-then-act',
      q: 'A sale and a refill run on different threads. What is wrong with this `Slot`?',
      code: `public class Slot {
  private final AtomicInteger count = new AtomicInteger();

  public boolean tryTake() {
    if (count.get() > 0) {
      count.decrementAndGet();
      return true;
    }
    return false;
  }
}`,
      options: [
        'Nothing: AtomicInteger makes every call thread-safe, so the check and the take are safe together',
        'Check, then decrement, as two steps: two buyers can both see 1 and both decrement, so the count goes to -1',
        'A plain `volatile int` would be safer, because AtomicInteger caches its value per thread',
        'decrementAndGet should be getAndDecrement, so a refill sees the count before the take',
      ],
      answer: 1,
      why: "Each call on an `AtomicInteger` is atomic, but a check followed by an act is not. Use a compare-and-set loop or `getAndUpdate(c -> c > 0 ? c - 1 : c) > 0`. `volatile` only fixes visibility, not the race.",
    },
    {
      id: 'vm-cr-change-last',
      q: 'This `HasMoneyState.select` passes every unit test with plenty of coins. What goes wrong in the field?',
      code: `public void select(VendingMachine m, String code) {
  Slot slot = m.inventory().slot(code);
  Money price = slot.product().price();
  if (m.balance().lessThan(price)) { m.show("Insert more"); return; }
  if (!slot.tryTake()) { m.show("Sold out"); return; }
  m.setBalance(m.balance().minus(price));
  m.setSelected(slot);
  m.setState(DISPENSING);
}`,
      options: [
        'The price is read before tryTake, so a price change mid-sale charges the old price',
        'Change is never checked. With a low float, payOut later throws after the product has dropped, so the user loses money',
        'tryTake runs after the balance check; it should run first so a sold-out slot is caught early',
        'setSelected runs after setBalance, so a crash between them takes money without a product',
      ],
      answer: 1,
      why: "Change must be proved possible with `canPay` before stock is taken. Otherwise the sale commits and the payout fails. Moving `tryTake` earlier is the tempting fix, but it still never checks the float.",
    },
    {
      id: 'vm-cr-stateful-state',
      q: 'Two machines share the `VendingState` constants. A teammate adds a field to `IdleState`. What breaks?',
      code: `final class IdleState implements VendingState {
  private Money credit = Money.ZERO;

  public void insert(VendingMachine m, Denomination d) {
    credit = credit.plus(d.value());
    m.setState(HAS_MONEY);
  }
  // ...
}`,
      options: [
        'Nothing: each machine creates its own IdleState when it starts, so credit is per machine',
        'The state is shared, so both machines add to the same credit. Per-sale data must live in the machine',
        'IdleState must be an enum constant; a final class with a field cannot be shared safely',
        'credit is not volatile, so one machine\'s insert is invisible to the other\'s sale',
      ],
      answer: 1,
      why: "`IDLE` is one shared instance, so the field leaks money between machines. Keep states stateless and put balance in the context. Making the field `volatile` hides nothing: it is still shared.",
    },
  ],
};

export default x;
