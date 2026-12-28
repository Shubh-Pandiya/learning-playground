import type { ProblemExtra } from '../../types';

const x: ProblemExtra = {
  id: 'splitwise',
  plain:
    "Friends in a group add bills. Each bill is split by a rule: equally, by exact amounts, or by percent. The group keeps a running table of who owes whom. To settle up, the app turns that table into as few payments as possible.",
  terms: [
    { term: 'Value object', means: "A small immutable object compared by its value, like `Money`. Two 10.00 INR objects are equal." },
    { term: 'Ledger', means: "The stored table of balances. Here it is one net amount per pair of users, per group." },
    { term: 'Net balance', means: "One number per person: what others owe them minus what they owe. All nets in a group add up to zero." },
    { term: 'Residue', means: "The leftover cent after rounding, like the 0.01 in 100.00 / 3. Someone must get it." },
    { term: 'Aggregate', means: "A cluster of objects changed together under one lock. Here the group, its expenses and its ledger." },
  ],
  framework: {
    functional: [
      "Users form groups, and any member can add an expense they paid.",
      "An expense is split equally, by exact amounts, or by percent.",
      "Anyone can see who owes whom in a group.",
      "Settle up suggests the fewest payments that clear the group.",
      "Edits and deletes keep an audit trail.",
    ],
    nonFunctional: [
      "Money is exact. Shares always add up to the total, and a group's balances add up to zero.",
      "Several members can add expenses to one group at the same time without losing updates.",
      "A new split rule (by shares, 2:1:1) is added without editing tested code.",
    ],
    outOfScope: [
      "Real payment gateways. Settle up only records the payments users make.",
      "Currency conversion. One currency per group for now.",
      "Login, friends lists and the mobile UI.",
    ],
    nouns: [
      { noun: 'User', becomes: 'class', classId: 'user', why: "Has identity and appears in many groups. It holds no balance." },
      { noun: 'Group', becomes: 'class', classId: 'group', why: "Owns its expenses and ledger, and is the unit we lock." },
      { noun: 'Expense', becomes: 'class', classId: 'expense', why: "An immutable fact: who paid, how much, and each share." },
      { noun: "Each person's part", becomes: 'class', classId: 'share', why: "Every split rule outputs the same `Share(user, amount)`, so the ledger never cares which rule ran." },
      { noun: 'Equal / exact / percent', becomes: 'class', classId: 'split-strategy', why: "Rules with their own validation and rounding. One strategy class per rule." },
      { noun: 'Amount', becomes: 'class', classId: 'money', why: "Needs exact decimals, a currency and a fair way to split. That is a value object, not a `double`." },
      { noun: 'Who owes whom', becomes: 'class', classId: 'ledger', why: "Read often, so it is stored and updated per expense instead of replayed." },
      { noun: 'Fewest payments', becomes: 'class', classId: 'simplifier', why: "A real algorithm (two heaps) that deserves its own tested class." },
      { noun: 'Payment suggestion', becomes: 'class', classId: 'transfer', why: "The output of settle up: from, to, amount." },
      { noun: 'Currency', becomes: 'field', why: "A field of `Money`. It has no behaviour of its own." },
      { noun: 'Date of the bill', becomes: 'field', why: "`createdAt` on the expense. Useful for history, not for any rule." },
      { noun: 'Trip / flat', becomes: 'skip', why: "Just examples of a group. A name field covers them." },
    ],
    patterns: [
      { pattern: 'Strategy', classIds: ['split-strategy', 'equal', 'exact', 'percent'], why: "Each split rule owns its validation and rounding. The service looks the rule up in a map; no switch." },
      { pattern: 'Value object', classIds: ['money', 'share', 'transfer'], why: "Immutable, compared by value, safe to share between threads." },
      { pattern: 'Aggregate with one lock', classIds: ['group', 'expense', 'ledger'], why: "The rule \"balances add to zero\" spans the expense list and the ledger, so one lock guards both." },
    ],
    api: [
      { sig: 'Expense addExpense(UUID id, String gid, User payer, Money total, SplitType type, SplitParams p)', does: "Splits the bill with the chosen rule and applies it to the group. The client-made id makes a retry harmless." },
      { sig: 'List<Transfer> settleUp(String gid)', does: "Returns the fewest payments that clear the group, from a consistent snapshot." },
      { sig: 'Money balance(String gid, User a, User b)', does: "Positive means `a` owes `b`. A direct read from the ledger." },
    ],
  },
  code: [
    {
      classId: 'money',
      code: `public record Money(BigDecimal amount, Currency currency) implements Comparable<Money> {
  public Money {
    // 10.5 becomes 10.50. More decimals than the currency allows is an error.
    amount = amount.setScale(currency.getDefaultFractionDigits(), RoundingMode.UNNECESSARY);
  }

  public Money plus(Money o) { same(o); return new Money(amount.add(o.amount), currency); }
  public Money minus(Money o) { return plus(o.negate()); }
  public Money negate() { return new Money(amount.negate(), currency); }
  public Money zero() { return new Money(BigDecimal.ZERO, currency); }
  public boolean isZero() { return amount.signum() == 0; }
  public int compareTo(Money o) { same(o); return amount.compareTo(o.amount); }

  /** 100.00 split 3 ways = [33.34, 33.33, 33.33]. The cents always add back up. */
  public List<Money> allocate(int n) {
    int scale = amount.scale();
    BigDecimal[] qr = amount.movePointRight(scale).divideAndRemainder(BigDecimal.valueOf(n));
    int extra = qr[1].intValueExact();             // 10000 cents % 3 = 1 cent left over
    List<Money> parts = new ArrayList<>();
    for (int i = 0; i < n; i++) {
      BigDecimal cents = qr[0].add(i < extra ? BigDecimal.ONE : BigDecimal.ZERO);
      parts.add(new Money(cents.movePointLeft(scale), currency));
    }
    return parts;
  }

  private void same(Money o) {
    if (!currency.equals(o.currency)) throw new IllegalArgumentException("currency mismatch");
  }
}`,
      notes: [
        { line: 4, text: "A fixed scale also makes `equals` safe: 10.5 and 10.50 become the same value." },
        { line: 17, text: "Work in whole cents: 100.00 becomes 10000, then divide with a remainder." },
        { line: 21, text: "The first `extra` people get one more cent. Nothing is lost or invented." },
        { line: 28, text: "Adding INR to EUR fails loudly instead of giving a wrong number." },
      ],
    },
    {
      classId: 'split-strategy',
      code: `public interface SplitStrategy {
  SplitType type();
  void validate(Money total, SplitParams p);
  List<Share> shares(Money total, SplitParams p);
}

public enum SplitType { EQUAL, EXACT, PERCENT }

/** Who shares the bill, plus one number per user (an exact amount or a percent). */
public record SplitParams(List<User> users, Map<User, BigDecimal> values) {
  public SplitParams {
    users = users.stream().sorted(Comparator.comparing(User::id)).toList();
    values = Map.copyOf(values);
  }
}

public record Share(User user, Money amount) { }`,
      notes: [
        { line: 2, text: "Each rule says which type it handles, so the service can build a lookup map." },
        { line: 3, text: "Validation is over the whole list (percents add to 100), so it belongs to the rule." },
        { line: 12, text: "Users sorted by id: the same bill always gives the extra cent to the same person." },
        { line: 17, text: "Every rule returns plain shares. The ledger never knows which rule ran." },
      ],
    },
    {
      classId: 'percent',
      code: `@Component
class PercentSplit implements SplitStrategy {
  private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

  public SplitType type() { return SplitType.PERCENT; }

  public void validate(Money total, SplitParams p) {
    BigDecimal sum = p.users().stream().map(p.values()::get)
        .reduce(BigDecimal.ZERO, BigDecimal::add);
    if (sum.compareTo(HUNDRED) != 0) throw new InvalidSplit("percents add to " + sum);
  }

  public List<Share> shares(Money total, SplitParams p) {
    validate(total, p);
    int scale = total.amount().scale();
    List<Share> out = new ArrayList<>();
    Money assigned = total.zero();
    for (User u : p.users()) {
      BigDecimal raw = total.amount().multiply(p.values().get(u))
          .divide(HUNDRED, scale, RoundingMode.HALF_EVEN);
      Money part = new Money(raw, total.currency());
      out.add(new Share(u, part));
      assigned = assigned.plus(part);
    }
    Money residue = total.minus(assigned);         // a cent or two lost to rounding
    Share first = out.get(0);
    out.set(0, new Share(first.user(), first.amount().plus(residue)));
    return out;
  }
}`,
      notes: [
        { line: 10, text: "The rule checks itself. A new rule brings its own check; no switch grows." },
        { line: 20, text: "`HALF_EVEN` (banker's rounding) avoids always rounding .5 up." },
        { line: 25, text: "Rounding each share can lose a cent. Measure what is missing." },
        { line: 27, text: "Give the residue to one fixed person, so shares add up to the total exactly." },
      ],
    },
    {
      classId: 'expense',
      code: `public record Expense(UUID id, User paidBy, Money total, List<Share> shares,
                      Instant createdAt) {
  public Expense {
    shares = List.copyOf(shares);                  // nobody can add a share later
    Money sum = shares.stream().map(Share::amount).reduce(total.zero(), Money::plus);
    if (!sum.equals(total))
      throw new IllegalArgumentException("shares add to " + sum + ", total is " + total);
  }

  /** Each non-payer now owes the payer their share. */
  public Stream<Share> owedToPayer() {
    return shares.stream().filter(s -> !s.user().equals(paidBy));
  }

  /** Edit or delete = apply this reversal. History is never rewritten. */
  public Expense reversal() {
    List<Share> neg = shares.stream()
        .map(s -> new Share(s.user(), s.amount().negate())).toList();
    return new Expense(UUID.randomUUID(), paidBy, total.negate(), neg, Instant.now());
  }
}`,
      notes: [
        { line: 6, text: "The core rule is enforced at birth: an expense whose shares do not add up cannot exist." },
        { line: 12, text: "The payer's own share is not a debt, so it is skipped." },
        { line: 16, text: "A delete appends a negated copy. The ledger applies it like any other expense." },
      ],
    },
    {
      classId: 'group',
      code: `public class Group {
  private final String id;
  private final Set<User> members;
  private final List<Expense> expenses = new ArrayList<>();
  private final Set<UUID> seen = new HashSet<>();
  private final BalanceSheet ledger;
  private final ReentrantLock lock = new ReentrantLock();

  public Group(String id, Set<User> members, Currency currency) {
    this.id = id;
    this.members = Set.copyOf(members);
    this.ledger = new BalanceSheet(currency);
  }

  public void addExpense(Expense e) {
    if (!members.contains(e.paidBy())) throw new IllegalArgumentException("payer not in group");
    lock.lock();
    try {
      if (!seen.add(e.id())) return;               // a client retry: already applied
      expenses.add(e);
      ledger.apply(e);
    } finally {
      lock.unlock();
    }
  }

  /** A copy made under the lock, so readers never see half an expense. */
  public BalanceSheet ledger() {
    lock.lock();
    try { return ledger.copy(); } finally { lock.unlock(); }
  }
}`,
      notes: [
        { line: 7, text: "One lock per group. Two different groups never wait for each other." },
        { line: 19, text: "Idempotency: the client sends the expense id, so a retried request is ignored." },
        { line: 21, text: "Append and apply happen together under the lock: all or nothing for readers." },
        { line: 30, text: "Callers get a snapshot, never the live map, so nobody reads it without the lock." },
      ],
    },
    {
      classId: 'ledger',
      code: `public class BalanceSheet {
  private final Currency currency;
  private final Map<UserPair, Money> owed = new HashMap<>();  // key: (lower id, higher id)

  BalanceSheet(Currency currency) { this.currency = currency; }

  public void apply(Expense e) {
    e.owedToPayer().forEach(s -> add(s.user(), e.paidBy(), s.amount()));
  }

  private void add(User debtor, User creditor, Money amt) {
    UserPair key = UserPair.of(debtor, creditor);
    Money delta = key.first().equals(debtor) ? amt : amt.negate();  // + means first owes
    if (owed.merge(key, delta, Money::plus).isZero()) owed.remove(key);
  }

  public Money between(User a, User b) {             // + means a owes b
    UserPair key = UserPair.of(a, b);
    Money v = owed.getOrDefault(key, new Money(BigDecimal.ZERO, currency));
    return key.first().equals(a) ? v : v.negate();
  }

  public Map<User, Money> netBalances() {            // + means is owed money
    Map<User, Money> net = new HashMap<>();
    owed.forEach((k, v) -> {
      net.merge(k.first(), v.negate(), Money::plus);
      net.merge(k.second(), v, Money::plus);
    });
    return net;
  }
  BalanceSheet copy() { var c = new BalanceSheet(currency); c.owed.putAll(owed); return c; }
}`,
      notes: [
        { line: 3, text: "One entry per pair, stored one way round. A owes B and B owes A cancel out in one number." },
        { line: 14, text: "When a pair is square the entry is removed, so the map only holds real debts." },
        { line: 20, text: "\"Who owes whom\" is one map read, not a replay of every expense." },
        { line: 26, text: "Collapse pairs into one net per person. This is the input settle up needs." },
      ],
    },
    {
      classId: 'simplifier',
      code: `public class DebtSimplifier {
  private record Party(User user, Money amt) { }

  public List<Transfer> simplify(Map<User, Money> net) {
    Comparator<Party> biggest = Comparator.comparing(Party::amt, Comparator.reverseOrder());
    Comparator<Party> order = biggest.thenComparing(p -> p.user().id());
    PriorityQueue<Party> creditors = new PriorityQueue<>(order);
    PriorityQueue<Party> debtors = new PriorityQueue<>(order);
    net.forEach((user, m) -> {
      int sign = m.amount().signum();
      if (sign > 0) creditors.add(new Party(user, m));              // is owed money
      else if (sign < 0) debtors.add(new Party(user, m.negate()));   // owes money
    });
    List<Transfer> out = new ArrayList<>();
    while (!debtors.isEmpty()) {
      Party d = debtors.poll(), c = creditors.poll();  // largest debt, largest credit
      Money pay = d.amt().compareTo(c.amt()) <= 0 ? d.amt() : c.amt();
      out.add(new Transfer(d.user(), c.user(), pay));
      Money dLeft = d.amt().minus(pay), cLeft = c.amt().minus(pay);
      if (!dLeft.isZero()) debtors.add(new Party(d.user(), dLeft));
      if (!cLeft.isZero()) creditors.add(new Party(c.user(), cLeft));
    }
    return out;
  }
}`,
      notes: [
        { line: 6, text: "Ties broken by id, so the same balances always give the same plan." },
        { line: 9, text: "Works on net balances. People who net to zero drop out entirely." },
        { line: 17, text: "Pay the smaller of the two. That clears at least one person per round." },
        { line: 23, text: "Each round clears someone, so at most n-1 payments. Not always the true minimum." },
      ],
    },
    {
      classId: 'service',
      code: `@Service
public class ExpenseService {
  private final Map<String, Group> groups = new ConcurrentHashMap<>();
  private final Map<SplitType, SplitStrategy> splits = new EnumMap<>(SplitType.class);
  private final DebtSimplifier simplifier;

  public ExpenseService(List<SplitStrategy> all, DebtSimplifier simplifier) {
    for (var s : all) if (splits.put(s.type(), s) != null) throw new IllegalStateException();
    this.simplifier = simplifier;
  }

  public Expense addExpense(UUID id, String gid, User payer, Money total,
                            SplitType type, SplitParams params) {
    SplitStrategy rule = Objects.requireNonNull(splits.get(type), "no rule " + type);
    List<Share> shares = rule.shares(total, params);
    Expense e = new Expense(id, payer, total, shares, Instant.now());
    group(gid).addExpense(e);
    return e;
  }

  public List<Transfer> settleUp(String gid) {
    return simplifier.simplify(group(gid).ledger().netBalances());
  }

  public Money balance(String gid, User a, User b) {
    return group(gid).ledger().between(a, b);
  }

  private Group group(String gid) {
    return Optional.ofNullable(groups.get(gid)).orElseThrow(() -> new NoSuchGroup(gid));
  }
}`,
      notes: [
        { line: 8, text: "Spring injects every `SplitStrategy` bean. Two beans for one type fail at startup." },
        { line: 14, text: "A map lookup picks the rule. Adding \"split by shares\" adds a class, not a case." },
        { line: 17, text: "The service holds no balances. The group takes its own lock inside." },
        { line: 22, text: "Settle up runs on a snapshot, so new expenses cannot change it halfway." },
      ],
    },
  ],
  seq: [
    {
      title: 'A pays 90.00, split 50% / 30% / 20% with B and C',
      actors: [
        { id: 'client', label: 'controller' },
        { id: 'service', label: ':ExpenseService' },
        { id: 'percent', label: ':PercentSplit' },
        { id: 'expense', label: ':Expense' },
        { id: 'group', label: 'trip:Group' },
        { id: 'ledger', label: ':BalanceSheet' },
      ],
      steps: [
        { from: 'client', to: 'service', call: 'addExpense(id, "trip", A, 90.00, PERCENT, p)', say: 'A adds a 90.00 dinner, split by percent.', codeOf: 'service', line: 12 },
        { from: 'service', to: 'percent', call: 'shares(90.00, p)', say: 'The service looks up the percent rule and asks it for shares.', codeOf: 'service', line: 15 },
        { from: 'percent', to: 'percent', call: 'validate(total, p)', say: 'The rule checks that 50 + 30 + 20 is 100.', codeOf: 'percent', line: 14 },
        { from: 'percent', to: 'service', call: '[A 45.00, B 27.00, C 18.00]', ret: true, say: 'It returns plain shares that add up to 90.00.', codeOf: 'percent', line: 28 },
        { from: 'service', to: 'expense', call: 'new Expense(id, A, 90.00, shares, now)', say: 'The expense checks the sum again and becomes immutable.', codeOf: 'expense', line: 6 },
        { from: 'service', to: 'group', call: 'addExpense(e)', say: 'The service hands the expense to its group.', codeOf: 'service', line: 17 },
        { from: 'group', to: 'group', call: 'lock.lock()', say: 'Only one writer per group at a time.', codeOf: 'group', line: 17 },
        { from: 'group', to: 'ledger', call: 'apply(e)', say: 'The ledger adds B owes A 27.00 and C owes A 18.00.', codeOf: 'group', line: 21 },
        { from: 'ledger', to: 'ledger', call: 'merge(pair, delta, plus)', say: 'Each pair is updated with one merge.', codeOf: 'ledger', line: 14 },
      ],
    },
    {
      title: 'Settle up the trip',
      actors: [
        { id: 'client', label: 'controller' },
        { id: 'service', label: ':ExpenseService' },
        { id: 'group', label: 'trip:Group' },
        { id: 'ledger', label: 'copy:BalanceSheet' },
        { id: 'simplifier', label: ':DebtSimplifier' },
      ],
      steps: [
        { from: 'client', to: 'service', call: 'settleUp("trip")', say: 'Someone taps "settle up".', codeOf: 'service', line: 21 },
        { from: 'service', to: 'group', call: 'ledger()', say: 'The service asks the group for its balances.', codeOf: 'service', line: 22 },
        { from: 'group', to: 'service', call: 'BalanceSheet copy', ret: true, say: 'The group copies the table under its lock and returns the copy.', codeOf: 'group', line: 30 },
        { from: 'service', to: 'ledger', call: 'netBalances()', say: 'Pairs are collapsed into one number per person.', codeOf: 'ledger', line: 23 },
        { from: 'ledger', to: 'service', call: '{A: +45, B: -27, C: -18}', ret: true, say: 'A is owed 45. B and C owe. The total is zero.', codeOf: 'ledger', line: 29 },
        { from: 'service', to: 'simplifier', call: 'simplify(net)', say: 'The simplifier gets the nets.', codeOf: 'simplifier', line: 4 },
        { from: 'simplifier', to: 'simplifier', call: 'poll debtor B, creditor A', say: 'It matches the biggest debtor with the biggest creditor.', codeOf: 'simplifier', line: 16 },
        { from: 'simplifier', to: 'service', call: '[B→A 27, C→A 18]', ret: true, say: 'Two payments clear the whole group.', codeOf: 'simplifier', line: 23 },
      ],
    },
  ],
  responsibilities: {
    id: 's-resp',
    prompt: 'Drag each responsibility to the class that should own it.',
    buckets: [
      { id: 'service', label: 'ExpenseService', sub: 'use cases' },
      { id: 'group', label: 'Group', sub: 'the aggregate' },
      { id: 'ledger', label: 'BalanceSheet', sub: 'pairwise balances' },
      { id: 'split-strategy', label: 'SplitStrategy', sub: 'one rule per class' },
      { id: 'simplifier', label: 'DebtSimplifier', sub: 'settle up' },
    ],
    items: [
      { id: 'r1', text: 'Picks the split rule for the request', bucket: 'service', why: "The service looks the rule up in its map and then delegates. It computes nothing itself." },
      { id: 'r2', text: 'Checks that percentages add up to 100', bucket: 'split-strategy', why: "Each rule owns its own validation, so a new rule brings its own check." },
      { id: 'r3', text: 'Gives the leftover rounding cent to one fixed person', bucket: 'split-strategy', why: "Rounding differs per rule (equal vs percent), so it lives with the rule." },
      { id: 'r4', text: 'Ignores a retried expense with an id it has seen', bucket: 'group', why: "The check must happen under the same lock as the append, which the group holds." },
      { id: 'r5', text: 'Appends the expense and updates balances as one step', bucket: 'group', why: "The group is the consistency boundary that owns the lock." },
      { id: 'r6', text: 'Answers "how much does B owe A?" in one read', bucket: 'ledger', why: "It stores the net per pair, so no replay is needed." },
      { id: 'r7', text: 'Turns pairwise debts into one net number per person', bucket: 'ledger', why: "It owns the pair map, so it can collapse it." },
      { id: 'r8', text: 'Matches the biggest debtor with the biggest creditor', bucket: 'simplifier', why: "That is the greedy two-heap algorithm. It is stateless and easy to test." },
      { id: 'r9', text: 'Returns at most n-1 suggested payments', bucket: 'simplifier', why: "Each round clears one person, a property of the simplifier's loop." },
    ],
  },
  codeReview: [
    {
      id: 's-cr-round-each',
      q: 'This equal split looks fine for 90.00 / 3. What breaks for 100.00 / 3?',
      code: `public List<Share> shares(Money total, SplitParams p) {
  BigDecimal n = BigDecimal.valueOf(p.users().size());
  BigDecimal each = total.amount().divide(n, 2, RoundingMode.HALF_UP);
  return p.users().stream()
      .map(u -> new Share(u, new Money(each, total.currency())))
      .toList();
}`,
      options: [
        'Nothing: HALF_UP is the right rounding mode for money, so each 33.33 share is exact',
        'Each share is 33.33, so the shares add to 99.99. A cent vanishes and the group no longer sums to zero',
        'divide() throws ArithmeticException, because 100/3 has a non-terminating decimal result',
        'BigDecimal is slow here; use double and round only when the balance is shown',
      ],
      answer: 1,
      why: "Rounding each share alone loses the residue. Use `total.allocate(n)` so the leftover cent goes to one fixed person. `divide` does not throw here, because a scale and rounding mode are given; that only happens without them.",
    },
    {
      id: 's-cr-merge-only',
      q: 'To avoid locks, a teammate makes the ledger a `ConcurrentHashMap` and drops the group lock. What is still wrong?',
      code: `public class Group {
  private final List<Expense> expenses = new ArrayList<>();
  private final ConcurrentHashMap<UserPair, Money> owed = new ConcurrentHashMap<>();

  public void addExpense(Expense e) {
    expenses.add(e);
    e.owedToPayer().forEach(s ->
        owed.merge(UserPair.of(s.user(), e.paidBy()), s.amount(), Money::plus));
  }
}`,
      options: [
        'Nothing: merge is atomic, so each expense updates the ledger exactly once with no lock',
        'merge is atomic per pair only: a reader can see an expense half applied, and parallel adds can corrupt the ArrayList',
        'ConcurrentHashMap cannot safely hold Money values, so merge may lose updates',
        'forEach over the shares is not thread-safe; a plain for loop would make the update safe',
      ],
      answer: 1,
      why: "Atomic per key is not atomic per expense. The rule \"the group sums to zero\" spans several keys and the list, so one group lock must cover them all. `ConcurrentHashMap` helps only when each key stands alone.",
    },
    {
      id: 's-cr-user-locks',
      q: 'Someone locks users instead of the group "for more parallelism". What can happen?',
      code: `public void addExpense(Expense e) {
  for (Share s : e.shares()) {
    synchronized (e.paidBy()) {
      synchronized (s.user()) {
        ledger.add(s.user(), e.paidBy(), s.amount());
      }
    }
  }
}`,
      options: [
        'It is faster and safe, because each pair of users is locked while its own share is written',
        'Deadlock: A pays and locks A then B, while B pays and locks B then A. Readers can also see half an expense',
        'Nested synchronized blocks on two different objects are not allowed, so it fails to compile',
        'It only fails when the users are in different groups, since each group has its own ledger',
      ],
      answer: 1,
      why: "Two locks taken in opposite orders is the classic deadlock. Even if you sort the locks, each share is applied separately, so readers see partial expenses. A single per-group lock is simpler and correct.",
    },
  ],
};

export default x;
