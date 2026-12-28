import type { ProblemExtra } from '../../types';

const x: ProblemExtra = {
  id: 'atm',
  plain:
    "The ATM sends every button press to the object for the current screen. Each customer action, like a withdrawal, is its own class. Cash comes from a chain of cassettes, biggest notes first. The bank keeps the balance and ignores repeated requests with the same id.",
  terms: [
    { term: 'State pattern', means: 'One class per screen. The ATM forwards each event to the current screen object.' },
    { term: 'Command', means: 'An action packed into an object with one `execute` method, so it can be passed around and run later.' },
    { term: 'Chain of Responsibility', means: 'A line of handlers. Each one does its part and passes the rest to the next.' },
    { term: 'Idempotency key', means: 'A unique id sent with a request. The server runs a request with the same id only once.' },
    { term: 'Reversal', means: 'A new ledger entry that gives back a debit. The old entry is never deleted.' },
  ],
  framework: {
    functional: [
      'Insert a card and enter a PIN. Three wrong PINs keep the card.',
      'Withdraw cash and check the balance. Deposits come later.',
      'Give cash with the fewest notes from the loaded cassettes.',
      'Cancel at any time, except while cash is moving.',
      'If the cash does not come out, the customer is not charged.',
    ],
    nonFunctional: [
      'Money is never lost or charged twice, even with timeouts and crashes.',
      'One ATM serves one customer, but many ATMs share one account.',
      'The bank is remote and slow. The ATM must stay responsive.',
    ],
    outOfScope: [
      'Card encryption and PIN block formats. The bank checks the PIN.',
      'The bank\'s internal network and fraud checks.',
    ],
    nouns: [
      { noun: 'ATM', becomes: 'class', classId: 'atm', why: 'The entry point for every hardware event.' },
      { noun: 'card / PIN step', becomes: 'class', classId: 'card-inserted', why: 'Each screen has its own rules, so each becomes a state class.' },
      { noun: 'transaction', becomes: 'class', classId: 'transaction', why: 'Actions grow over time. An interface lets each be a new class.' },
      { noun: 'withdrawal', becomes: 'class', classId: 'withdrawal', why: 'The main action, with real logic: plan, debit, dispense, reverse.' },
      { noun: 'cassette', becomes: 'class', classId: 'note-slot', why: 'It has a count that changes, and it is one link in the chain.' },
      { noun: 'dispenser', becomes: 'class', classId: 'cash-dispenser', why: 'It builds the chain and talks to the cash hardware.' },
      { noun: 'bank', becomes: 'class', classId: 'bank-service', why: 'A remote system. It goes behind an interface.' },
      { noun: 'visit (session)', becomes: 'class', classId: 'session', why: 'Data that must be wiped when the card comes out.' },
      { noun: 'PIN attempts', becomes: 'field', why: 'Just a counter. It lives in `Session`.' },
      { noun: 'note value', becomes: 'field', why: 'Values differ only in a number. It is `NoteSlot.denomination`, not a subclass.' },
      { noun: 'balance', becomes: 'skip', why: 'The ATM does not own it. The bank does. A local copy would go stale.' },
      { noun: 'receipt', becomes: 'skip', why: 'A small value returned by `execute`. It adds no design decision.' },
    ],
    patterns: [
      { pattern: 'State', classIds: ['atm', 'atm-state', 'idle', 'card-inserted', 'authenticated', 'tx-state'], why: 'The same button means different things per screen. Each state accepts only its own events.' },
      { pattern: 'Command', classIds: ['transaction', 'withdrawal'], why: 'A new customer action is a new class. The states only call `execute`.' },
      { pattern: 'Chain of Responsibility', classIds: ['cash-dispenser', 'note-handler', 'note-slot'], why: 'Each cassette takes what it can and passes the rest. Empty cassettes are skipped for free.' },
    ],
    api: [
      { sig: 'void insertCard(Card card)', does: 'Starts a session. Valid only on the idle screen.' },
      { sig: 'void enterPin(String pin)', does: 'Asks the bank to check the PIN. Counts failures.' },
      { sig: 'void select(Transaction tx)', does: 'Runs a transaction on a worker thread. Valid only after login.' },
      { sig: 'void cancel()', does: 'Ejects the card, unless a transaction is running.' },
    ],
  },
  code: [
    {
      classId: 'atm',
      code: `public class ATM {
  private final BankService bank;
  private final CashDispenser cash;
  private final Screen screen;
  private final ExecutorService worker = Executors.newSingleThreadExecutor();
  private AtmState state = new IdleState();
  private Session session;

  public ATM(BankService bank, CashDispenser cash, Screen screen) {
    this.bank = bank;
    this.cash = cash;
    this.screen = screen;
  }

  // Card reader, keypad and cancel button call these from their own threads.
  public synchronized void insertCard(Card card) { state.insertCard(this, card); }
  public synchronized void enterPin(String pin) { state.enterPin(this, pin); }
  public synchronized void select(Transaction tx) { state.select(this, tx); }
  public synchronized void cancel() { state.cancel(this); }

  synchronized void setState(AtmState next) { state = next; }
  void runInBackground(Runnable job) { worker.submit(job); }
  void startSession(Card card) { session = new Session(card); }
  void ejectCard() {
    session = null;
    state = new IdleState();
  }
  void show(String text) { screen.show(text); }
  Session session() { return session; }
  BankService bank() { return bank; }
  CashDispenser cash() { return cash; }
}`,
      notes: [
        { line: 6, text: 'The current screen. Every event goes to it.' },
        { line: 16, text: 'synchronized: only one event is handled at a time' },
        { line: 18, text: 'No if-checks here. The state decides if select is allowed.' },
        { line: 22, text: 'Slow bank and cash work runs here, outside the lock' },
      ],
    },
    {
      classId: 'atm-state',
      code: `public interface AtmState {
  default void insertCard(ATM atm, Card card) { reject("insert a card"); }
  default void enterPin(ATM atm, String pin) { reject("enter a PIN"); }
  default void select(ATM atm, Transaction tx) { reject("start a transaction"); }
  default void cancel(ATM atm) { reject("cancel"); }

  private void reject(String action) {
    throw new IllegalStateException("You cannot " + action + " now");
  }
}

class IdleState implements AtmState {
  @Override
  public void insertCard(ATM atm, Card card) {
    atm.startSession(card);
    atm.setState(new CardInsertedState());
  }
}`,
      notes: [
        { line: 2, text: 'By default every event is rejected' },
        { line: 7, text: 'Private interface method (Java 9+). One place for the message.' },
        { line: 14, text: 'IdleState overrides only the one event it accepts' },
      ],
    },
    {
      classId: 'authenticated',
      code: `class AuthenticatedState implements AtmState {
  @Override
  public void select(ATM atm, Transaction tx) {
    String accountId = atm.session().accountId();
    var running = new TransactionState(tx, accountId);
    atm.setState(running);
    atm.runInBackground(() -> running.run(atm));
  }

  @Override
  public void cancel(ATM atm) {
    atm.ejectCard();
  }
}`,
      notes: [
        { line: 4, text: 'Read the account while we still hold the ATM lock' },
        { line: 6, text: 'Switch to the busy screen before any money moves' },
        { line: 7, text: 'Returns at once. The keypad thread is free again.' },
      ],
    },
    {
      classId: 'tx-state',
      code: `class TransactionState implements AtmState {
  private final Transaction tx;
  private final String accountId;

  TransactionState(Transaction tx, String accountId) {
    this.tx = tx;
    this.accountId = accountId;
  }

  // Runs on the worker thread, without the ATM lock.
  void run(ATM atm) {
    try {
      Receipt receipt = tx.execute(accountId, atm.bank(), atm.cash());
      atm.show(receipt.toString());
    } catch (TxFailedException e) {
      atm.show(e.getMessage());
    } finally {
      atm.setState(new AuthenticatedState());
    }
  }

  @Override
  public void cancel(ATM atm) {
    // Cash may already be moving. Refuse until run() ends.
    atm.show("Please wait. Your transaction is in progress.");
  }
}`,
      notes: [
        { line: 13, text: 'The state does not know what the transaction does' },
        { line: 18, text: 'finally: the ATM always leaves the busy screen' },
        { line: 23, text: 'Cancel is accepted but does nothing harmful' },
      ],
    },
    {
      classId: 'withdrawal',
      code: `public record Withdrawal(String txId, long amount) implements Transaction {

  @Override
  public Receipt execute(String accountId, BankService bank, CashDispenser cash) {
    // 1. Plan the notes. Nothing moves yet.
    DispensePlan plan = cash.plan(amount)
        .orElseThrow(() -> new TxFailedException("Cannot give this amount"));

    // 2. Debit. The same txId on every retry, so the bank debits once.
    bank.debit(accountId, amount, txId);

    // 3. Push the notes out. If that fails, give the money back.
    try {
      cash.dispense(plan);
    } catch (DispenseException e) {
      bank.reverse(accountId, amount, txId);
      throw new TxFailedException("Cash not given. You were not charged.");
    }
    return new Receipt(txId, accountId, amount);
  }
}`,
      notes: [
        { line: 1, text: 'txId is created once, when the customer picks the amount' },
        { line: 6, text: 'Fail before the debit if the cassettes cannot make the amount' },
        { line: 10, text: 'Debit before dispense: the failure we can undo' },
        { line: 16, text: 'Compensation: a new reversal entry with the same txId' },
      ],
    },
    {
      classId: 'cash-dispenser',
      code: `public class CashDispenser {
  private final NoteHandler chain;
  private final CashHardware hardware;

  public CashDispenser(List<NoteSlot> slots, CashHardware hardware) {
    // Biggest note first: 2000 -> 500 -> 100.
    var sorted = slots.stream()
        .sorted(Comparator.comparingInt(NoteSlot::denomination).reversed())
        .toList();
    for (int i = 0; i + 1 < sorted.size(); i++) {
      sorted.get(i).linkTo(sorted.get(i + 1));
    }
    this.chain = sorted.get(0);
    this.hardware = hardware;
  }

  // Dry run: which notes would we give? No count changes.
  public synchronized Optional<DispensePlan> plan(long amount) {
    var notes = new LinkedHashMap<Integer, Integer>();
    long left = chain.plan(amount, notes);
    return left == 0 ? Optional.of(new DispensePlan(notes)) : Optional.empty();
  }

  public synchronized void dispense(DispensePlan plan) {
    hardware.push(plan.notes()); // may throw DispenseException
    chain.take(plan.notes());    // counts drop only after the notes are out
  }
}`,
      notes: [
        { line: 11, text: 'Build the chain once, from the loaded cassettes' },
        { line: 20, text: 'The whole chain runs from one call on the head' },
        { line: 21, text: 'Something left over means the cassettes cannot make it' },
        { line: 26, text: 'If the hardware throws, the counts stay correct' },
      ],
    },
    {
      classId: 'note-slot',
      code: `public abstract class NoteHandler {
  protected NoteHandler next;
  void linkTo(NoteHandler next) { this.next = next; }
  // Take what I can, pass the rest on. Returns the amount still left.
  abstract long plan(long amount, Map<Integer, Integer> out);
  abstract void take(Map<Integer, Integer> notes);
}

public class NoteSlot extends NoteHandler {
  private final int denomination;
  private int count;
  public NoteSlot(int denomination, int count) {
    this.denomination = denomination;
    this.count = count;
  }
  int denomination() { return denomination; }

  @Override
  long plan(long amount, Map<Integer, Integer> out) {
    int use = (int) Math.min(amount / denomination, count);
    if (use > 0) out.put(denomination, use);
    long left = amount - (long) use * denomination;
    return next == null ? left : next.plan(left, out);
  }

  @Override
  void take(Map<Integer, Integer> notes) {
    count -= notes.getOrDefault(denomination, 0);
    if (next != null) next.take(notes);
  }
}`,
      notes: [
        { line: 2, text: 'The link to the next cassette in the chain' },
        { line: 20, text: 'An empty slot gets use = 0 and passes everything on' },
        { line: 23, text: 'Pass the rest down the chain' },
      ],
    },
    {
      classId: 'bank-impl',
      code: `@Service
public class LedgerBankService implements BankService {
  private final JdbcTemplate db;
  public LedgerBankService(JdbcTemplate db) { this.db = db; }
  @Override
  @Retryable(retryFor = StaleVersionException.class, maxAttempts = 3)
  @Transactional
  public void debit(String accountId, long amount, String txId) {
    if (insertLedger(txId, accountId, amount, "DEBIT") == 0) return; // seen before
    Account acc = db.queryForObject(
        "SELECT balance, version FROM account WHERE id = ?", Account.ROW, accountId);
    if (acc.balance() < amount) throw new InsufficientFundsException(accountId);
    int rows = db.update("UPDATE account SET balance = balance - ?, version = version + 1"
        + " WHERE id = ? AND version = ?", amount, accountId, acc.version());
    if (rows == 0) throw new StaleVersionException(accountId); // rolls back, retries
  }

  @Override
  @Transactional
  public void reverse(String accountId, long amount, String txId) {
    Integer debits = db.queryForObject("SELECT count(*) FROM ledger"
        + " WHERE tx_id = ? AND kind = 'DEBIT'", Integer.class, txId);
    if (debits == 0) return; // nothing was taken, nothing to give back
    if (insertLedger(txId, accountId, amount, "REVERSAL") == 0) return; // done before
    db.update("UPDATE account SET balance = balance + ?, version = version + 1"
        + " WHERE id = ?", amount, accountId);
  }
  private int insertLedger(String txId, String acc, long amount, String kind) {
    return db.update("INSERT INTO ledger(tx_id, account_id, amount, kind) VALUES (?, ?, ?, ?)"
        + " ON CONFLICT (tx_id, kind) DO NOTHING", txId, acc, amount, kind);
  }
}`,
      notes: [
        { line: 9, text: 'Idempotency: a retry hits the unique key and stops here' },
        { line: 14, text: 'Optimistic lock: only update if nobody changed the row' },
        { line: 15, text: 'Zero rows: another debit won. Roll back and try again.' },
        { line: 23, text: 'Reverse is safe even if the debit never happened' },
      ],
    },
  ],
  seq: [
    {
      title: 'Withdraw 2600',
      actors: [
        { id: 'atm', label: ':ATM' },
        { id: 'authenticated', label: ':AuthenticatedState' },
        { id: 'tx-state', label: ':TransactionState' },
        { id: 'withdrawal', label: ':Withdrawal' },
        { id: 'cash-dispenser', label: ':CashDispenser' },
        { id: 'bank-service', label: ':BankService' },
      ],
      steps: [
        { from: 'atm', to: 'authenticated', call: 'select(atm, tx)', say: 'The customer picks 2600. The ATM passes it to the current screen.', codeOf: 'atm', line: 18 },
        { from: 'authenticated', to: 'atm', call: 'setState(running)', say: 'The menu switches the ATM to the busy screen.', codeOf: 'authenticated', line: 6 },
        { from: 'authenticated', to: 'tx-state', call: 'run(atm)', say: 'The work starts on a worker thread. The keypad is free again.', codeOf: 'authenticated', line: 7 },
        { from: 'tx-state', to: 'withdrawal', call: 'execute(acct, bank, cash)', say: 'The busy screen runs the command. It does not know it is a withdrawal.', codeOf: 'tx-state', line: 13 },
        { from: 'withdrawal', to: 'cash-dispenser', call: 'plan(2600)', say: 'First a dry run: can the cassettes make 2600?', codeOf: 'withdrawal', line: 6 },
        { from: 'cash-dispenser', to: 'withdrawal', call: 'plan {2000:1, 500:1, 100:1}', ret: true, say: 'Yes: one note of each value.', codeOf: 'cash-dispenser', line: 21 },
        { from: 'withdrawal', to: 'bank-service', call: 'debit(acct, 2600, txId)', say: 'The bank takes the money. The txId makes a retry safe.', codeOf: 'withdrawal', line: 10 },
        { from: 'withdrawal', to: 'cash-dispenser', call: 'dispense(plan)', say: 'Now the notes come out, and the counts drop.', codeOf: 'withdrawal', line: 14 },
        { from: 'tx-state', to: 'atm', call: 'setState(new AuthenticatedState())', say: 'The ATM goes back to the menu.', codeOf: 'tx-state', line: 18 },
      ],
    },
    {
      title: 'Cash jams after the debit',
      actors: [
        { id: 'withdrawal', label: ':Withdrawal' },
        { id: 'cash-dispenser', label: ':CashDispenser' },
        { id: 'bank-impl', label: ':LedgerBankService' },
      ],
      steps: [
        { from: 'withdrawal', to: 'bank-impl', call: 'debit(acct, 5000, txId)', say: 'The bank debits 5000 and stores the txId.', codeOf: 'withdrawal', line: 10 },
        { from: 'bank-impl', to: 'bank-impl', call: 'insertLedger(txId, DEBIT)', say: 'A ledger row with a unique txId is written first.', codeOf: 'bank-impl', line: 9 },
        { from: 'withdrawal', to: 'cash-dispenser', call: 'dispense(plan)', say: 'The notes are pushed out.', codeOf: 'withdrawal', line: 14 },
        { from: 'cash-dispenser', to: 'withdrawal', call: 'DispenseException', ret: true, say: 'The hardware jams. The counts were not lowered.', codeOf: 'cash-dispenser', line: 25 },
        { from: 'withdrawal', to: 'bank-impl', call: 'reverse(acct, 5000, txId)', say: 'The command asks the bank to give the money back.', codeOf: 'withdrawal', line: 16 },
        { from: 'bank-impl', to: 'bank-impl', call: 'insertLedger(txId, REVERSAL)', say: 'A reversal row is added. A second reverse would do nothing.', codeOf: 'bank-impl', line: 24 },
      ],
    },
  ],
  responsibilities: {
    id: 'atm-resp',
    prompt: 'Drag each job to the class that should own it.',
    buckets: [
      { id: 'card-inserted', label: 'CardInsertedState' },
      { id: 'tx-state', label: 'TransactionState' },
      { id: 'withdrawal', label: 'Withdrawal' },
      { id: 'note-slot', label: 'NoteSlot' },
      { id: 'bank-impl', label: 'LedgerBankService' },
    ],
    items: [
      { id: 'a1', text: 'Counts wrong PINs and keeps the card on the third', bucket: 'card-inserted', why: 'The PIN rule only applies on the PIN screen.' },
      { id: 'a2', text: 'Refuses cancel while cash is moving', bucket: 'tx-state', why: 'It is the busy screen. Only it knows a transaction is running.' },
      { id: 'a3', text: 'Moves the ATM back to the menu when the work ends', bucket: 'tx-state', why: 'It started the work, so it ends it in a finally block.' },
      { id: 'a4', text: 'Debits before dispensing and reverses on a jam', bucket: 'withdrawal', why: 'The order of money steps is the withdrawal\'s own logic.' },
      { id: 'a5', text: 'Fails early if the cassettes cannot make the amount', bucket: 'withdrawal', why: 'It calls plan before debit, so no one is charged for an impossible amount.' },
      { id: 'a6', text: 'Takes as many of its notes as fit and passes the rest', bucket: 'note-slot', why: 'Each link in the chain handles its own note value.' },
      { id: 'a7', text: 'Lowers its note count after notes leave', bucket: 'note-slot', why: 'The count is its own data. Nobody else should change it.' },
      { id: 'a8', text: 'Ignores a second debit with the same txId', bucket: 'bank-impl', why: 'Only the bank sees every request, so dedup must live there.' },
      { id: 'a9', text: 'Refuses a debit when another ATM changed the balance first', bucket: 'bank-impl', why: 'The version check runs in the bank\'s database transaction.' },
    ],
  },
  codeReview: [
    {
      id: 'atm-cr-dispense-first',
      q: 'What is the worst bug in this withdrawal?',
      code: `public Receipt execute(String acct, BankService bank, CashDispenser cash) {
  DispensePlan plan = cash.plan(amount).orElseThrow();
  cash.dispense(plan);
  bank.debit(acct, amount, UUID.randomUUID().toString());
  return new Receipt(acct, amount);
}`,
      options: [
        'plan() reserves nothing: another session can drain a cassette between plan() and dispense(), so dispensing fails half-way',
        'Cash leaves before the debit, so a failed debit loses real money; and a new random id per call makes retries charge twice',
        'debit() blocks on a slow remote bank, so the screen freezes; it should run on its own thread first',
        'The receipt is built after the cash leaves, so a crash there gives cash with no record',
      ],
      answer: 1,
      why: 'Do the step you can undo first: debit, then dispense, then reverse on failure. The txId must be made once per transaction and reused on every retry.',
    },
    {
      id: 'atm-cr-stale-balance',
      q: 'Two ATMs run this for the same joint account at the same time. What goes wrong?',
      code: `@Transactional
public void debit(String acct, long amount, String txId) {
  long balance = db.queryForObject(
      "SELECT balance FROM account WHERE id = ?", Long.class, acct);
  if (balance < amount) throw new InsufficientFundsException(acct);
  db.update("UPDATE account SET balance = ? WHERE id = ?",
      balance - amount, acct);
}`,
      options: [
        'Nothing: @Transactional makes the second ATM wait until the first one commits, because the SELECT takes a row lock on the account',
        'Both read 10,000, both pass the check, and both write their own result: one debit is lost and the balance can go negative',
        'The two UPDATEs deadlock on the account row, so one ATM gets an error and the customer must retry',
        'Each transaction reads a snapshot, so the second sees the first debit and correctly throws InsufficientFunds',
      ],
      answer: 1,
      why: '@Transactional at the default isolation does not lock the row you read. Use `WHERE version = ?`, `SELECT ... FOR UPDATE`, or one atomic `balance = balance - ? WHERE balance >= ?`.',
    },
    {
      id: 'atm-cr-cancel',
      q: 'This cancel() lives in the ATM, not in the states. What breaks?',
      code: `public synchronized void cancel() {
  session = null;
  state = new IdleState();
  cardReader.eject();
}`,
      options: [
        'Nothing: cancel must work on every screen, so one central method is simpler and safer than a copy in each state',
        'Pressed during a dispense, it ejects the card and drops the session while the worker is still moving money',
        'synchronized on the ATM makes cancel wait for the running dispense to finish, so the button feels dead',
        'Creating a new IdleState on every cancel leaks objects; states should be shared singletons',
      ],
      answer: 1,
      why: 'Cancel means different things per screen. During a transaction it must wait. Forward it to the state, and let `TransactionState` refuse it.',
    },
  ],
};
export default x;
