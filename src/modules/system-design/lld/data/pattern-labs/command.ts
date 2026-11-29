import type { PatternLab } from '../../types';

const lab: PatternLab = {
  id: 'command',
  plain:
    "Sometimes you do not want to do the work right now. You want to queue it, retry it, log it or undo it. So you wrap the request in an object: what to do, with which data, and who does it. Anyone can run that object later by calling `execute()`.",
  analogy: {
    title: 'An order slip in a restaurant',
    text: "The waiter writes your order on a slip and pins it to the kitchen rail. The waiter does not cook. Cooks take slips in order. A slip can wait, can be redone if a plate drops, and stays as a record of what was ordered.",
  },
  terms: [
    { term: 'Command', means: "An object that holds one request: the action, its data and who does it. It has an `execute()` method." },
    { term: 'Invoker', means: "The part that runs commands without knowing what they do, such as a job queue. Here `JobRunner`." },
    { term: 'Receiver', means: "The class that does the real work when the command runs, such as `PaymentService`." },
    { term: 'Idempotency key', means: "A unique id sent with a request, so running it twice has the same effect as running it once." },
  ],
  before: {
    title: 'AdminController that retries and audits by hand',
    code: `@RestController
@RequiredArgsConstructor
public class AdminController {
  private final PaymentService payments;
  private final InvoiceService invoices;
  private final AuditLog audit;

  @PostMapping("/admin/payments/{id}/refund")
  public void refund(@PathVariable String id, @RequestBody Money amount) {
    for (int attempt = 1; ; attempt++) {
      try {
        payments.refund(id, amount);
        audit.record("refund", id);
        return;
      } catch (GatewayTimeoutException e) {
        if (attempt == 3) throw e;
        sleep(1000L * attempt);
      }
    }
  }

  @PostMapping("/admin/invoices/{id}/resend")
  public void resendInvoice(@PathVariable String id) {
    invoices.resend(id); // no retry here: copy-paste drifted
    audit.record("resend-invoice", id);
  }
}`,
    smells: [
      { line: 10, text: 'Retry logic is written inside the endpoint, once per action' },
      { line: 12, text: 'No idempotency key: if a timed-out call actually worked, the retry refunds twice' },
      { line: 17, text: 'Sleeps on a request thread; the admin waits and the server pool drains' },
      { line: 24, text: 'The second action forgot retries: each copy drifts' },
    ],
  },
  after: {
    title: 'Requests become Command objects run by a JobRunner',
    code: `public interface Command {
  void execute();
  String idempotencyKey();
}

record RefundCommand(String paymentId, Money amount, String idempotencyKey,
    PaymentService payments) implements Command {
  public void execute() { payments.refund(paymentId, amount, idempotencyKey); }
}

record ResendInvoiceCommand(String invoiceId, String idempotencyKey, InvoiceService invoices)
    implements Command { public void execute() { invoices.resend(invoiceId); } }

@Component
@RequiredArgsConstructor
public class JobRunner {
  private final BlockingQueue<Command> queue = new LinkedBlockingQueue<>(10_000);
  private final AuditLog audit;

  public void submit(Command c) {
    if (!queue.offer(c)) throw new TooBusyException("job queue full");
  }
  @Scheduled(fixedDelay = 100)
  void drain() {
    for (Command c; (c = queue.poll()) != null; ) {
      for (int attempt = 1; attempt <= 3; attempt++) {
        try { c.execute(); audit.ok(c); break; }
        catch (RuntimeException e) { audit.failed(c, attempt, e); }
      }
    }
  }
}

@RestController
@RequiredArgsConstructor
public class AdminController {
  private final JobRunner runner;
  private final PaymentService payments;
  @PostMapping("/admin/payments/{id}/refund")
  public ResponseEntity<Void> refund(@PathVariable String id, @RequestBody Money amount,
      @RequestHeader("Idempotency-Key") String key) {
    runner.submit(new RefundCommand(id, amount, key, payments));
    return ResponseEntity.accepted().build();
  }
}`,
    added: [1, 2, 3, 4, 6, 7, 8, 11, 12, 16, 17, 20, 21, 23, 24, 25, 26, 27, 28, 37, 42, 43],
    notes: [
      { line: 6, text: 'The record accessor idempotencyKey() also implements the interface method' },
      { line: 17, text: 'A bounded queue: when full, submit() fails fast instead of eating memory' },
      { line: 27, text: 'The runner only knows execute(). Retry and audit are written once for every command' },
      { line: 42, text: 'The controller builds the command and hands it over; it does no work itself' },
      { line: 43, text: '202 Accepted: the work will happen soon, not during this request' },
    ],
  },
  changes: [
    "Each admin action became a small record with its data and its receiver.",
    "Retry and audit moved into `JobRunner`, so every command gets them, including ones added next year.",
    "The idempotency key travels with the command, so a retry after a timeout cannot refund twice.",
    "The cost: the queue lives in memory and is lost on restart, and failed commands need a dead-letter table. Persist commands as data when that matters.",
  ],
  seq: {
    title: 'An admin refund, with one retry',
    actors: [
      { id: 'client', label: 'admin UI' },
      { id: 'ctrl', label: ':AdminController' },
      { id: 'runner', label: ':JobRunner' },
      { id: 'cmd', label: ':RefundCommand' },
      { id: 'pay', label: ':PaymentService' },
    ],
    steps: [
      { from: 'client', to: 'ctrl', call: 'refund(id, amount, key)', say: 'The admin clicks refund. The controller will not call the payment service itself.', line: 40 },
      { from: 'ctrl', to: 'cmd', call: 'new RefundCommand(..)', say: 'It packs the request into an object: payment id, amount, key, and who does the work.', line: 42 },
      { from: 'ctrl', to: 'runner', call: 'submit(cmd)', say: 'It drops that object into the runner queue.', line: 42 },
      { from: 'ctrl', to: 'client', call: '202 Accepted', ret: true, say: 'The admin gets an answer at once. The refund will run soon.', line: 43 },
      { from: 'runner', to: 'cmd', call: 'execute()', say: 'A scheduler thread takes the command and calls execute(). It does not know this is a refund.', line: 27 },
      { from: 'cmd', to: 'pay', call: 'refund(id, amount, key)', say: 'The command calls the class that does the real work.', line: 8 },
      { from: 'pay', to: 'runner', call: 'GatewayTimeoutException', ret: true, say: 'The bank gateway times out. The runner records attempt 1 as failed.', line: 28 },
      { from: 'runner', to: 'cmd', call: 'execute()', say: 'The runner tries again with the very same command object.', line: 27 },
      { from: 'cmd', to: 'pay', call: 'refund(id, amount, key)', say: 'Same key, so the gateway will not refund twice if attempt 1 secretly worked.', line: 8 },
      { from: 'pay', to: 'runner', call: 'ok', ret: true, say: 'This time it works, and the runner writes the success to the audit log.', line: 27 },
    ],
  },
  complete: {
    prompt: "Two boxes are hidden. Drag in the names that let the runner queue and retry any admin action without knowing what it does.",
    hide: ['command', 'invoker'],
    decoys: ['RefundHelper', 'AdminActionSwitch', 'PaymentFacade'],
    why: "The runner (**invoker**) holds a queue of the **interface** `Command` and only calls `execute()`. Each concrete command knows its receiver. A switch over action names would make the runner know every action again.",
  },
  misuse: [
    {
      id: 'dpl-command-m1',
      q: "Two admins refund two different payments within the same second. Payment A is refunded twice and payment B never. Why?",
      code: `@RestController
@RequiredArgsConstructor
public class AdminController {
  private final JobRunner runner;
  private final MutableRefundCommand refund; // a singleton bean with setters

  @PostMapping("/admin/payments/{id}/refund")
  public void refund(@PathVariable String id, @RequestBody Money amount) {
    refund.setPaymentId(id);
    refund.setAmount(amount);
    runner.submit(refund);
  }
}`,
      options: [
        'The queue is not thread-safe',
        'One shared command object is changed by both requests, and the queue holds the same instance twice; create a new immutable command per request',
        '`@PostMapping` methods must be synchronized',
        'The runner should be a prototype bean',
      ],
      answer: 1,
      why: "A command is a value that describes one request. Here both requests write into the same bean, and the last write wins before the runner reads it. `LinkedBlockingQueue` is thread-safe; the bug is the shared object inside it.",
    },
    {
      id: 'dpl-command-m2',
      q: "The runner retried `execute()` after a timeout, but the first try had already saved. Then the admin clicked undo. What price does the product have now?",
      code: `class ChangePriceCommand implements UndoableCommand {
  private final ProductRepo repo;
  private final String sku; private final Money newPrice;
  private Money oldPrice; // set by execute(), read by undo()
  public void execute() {
    Product p = repo.find(sku);
    oldPrice = p.price();
    p.setPrice(newPrice);
    repo.save(p);
  }
  public void undo() {
    Product p = repo.find(sku);
    p.setPrice(oldPrice);
    repo.save(p);
  }
}`,
      options: [
        'The original price: undo always restores it',
        'Still the new price: the retry read the new price into `oldPrice`, so undo writes the new price back',
        'Null, because `oldPrice` was never set',
        'It throws, because commands cannot be retried',
      ],
      answer: 1,
      why: "The second `execute()` overwrote `oldPrice` with the already-changed value. Undo then restores the wrong thing. Capture the old value once, or make `execute()` a no-op when the price already equals `newPrice`. Retries and undo must be designed together.",
    },
  ],
  lookalike: [
    {
      id: 'dpl-command-l1',
      q: "A report endpoint returns CSV or PDF, chosen by a `format` parameter. The work runs right away in the request. What fits best?",
      options: ['Command', 'Strategy', 'Observer', 'Chain of Responsibility'],
      answer: 1,
      why: "This is about **how** to do one job now, chosen by the caller. That is Strategy. Command shines when the request must be stored, queued, retried or undone later.",
    },
    {
      id: 'dpl-command-l2',
      q: "In a pricing admin tool, a user makes several price edits and must be able to undo and redo them in order. What fits best?",
      options: ['Command, with undo and redo stacks', 'State', 'Observer', 'Template Method'],
      answer: 0,
      why: "Each edit becomes a command object that knows how to apply and reverse itself. An undo stack and a redo stack replay them in order. State would model the lifecycle of one object, not a history of actions.",
    },
  ],
  mistakes: [
    "Reusing one mutable command object for many requests instead of creating a new immutable one each time.",
    "Putting beans, entities or lambdas into commands that are saved to a database. Store ids and data instead.",
    "Retrying without an idempotency key, so a slow success turns into a double refund.",
    "Writing `undo()` for side effects you cannot take back, such as an email. Use a compensating command.",
  ],
  interview: [
    {
      q: 'Where does Java itself use the Command pattern?',
      a: "`Runnable` and `Callable` are commands: an object with one method that does the work. `ExecutorService` is the invoker. It queues them and runs them on its threads without knowing what they do. A `ThreadPoolExecutor` has a bounded queue and a rejection policy, just like `JobRunner`. The difference is that its queue is in memory and is lost on restart.",
      followUps: ['Which rejection policy would you use for admin jobs?', 'Why is an unbounded queue risky?', 'How do you shut the pool down without losing work?'],
      seniorSignal: "Maps the roles onto `ExecutorService` and talks about queue bounds, rejection policies and graceful shutdown.",
    },
    {
      q: 'Commands must survive a restart. How do you store them?',
      a: "Save the command as data in a `jobs` table: type, JSON payload, status, attempts, next run time and idempotency key. Workers pick rows with `SELECT ... FOR UPDATE SKIP LOCKED` and run them. The worker looks up the receiver bean by command type at run time. Delivery is at least once, so the receiver must ignore a repeated key. After N failures the row moves to a dead-letter status for a human.",
      followUps: ['Why not use Java serialization for the payload?', 'How do two workers avoid picking the same row?', 'When would you switch to a broker or Quartz?'],
      seniorSignal: "Stores data not objects, uses SKIP LOCKED or a broker, and designs for at-least-once with idempotent receivers and a dead-letter path.",
    },
    {
      q: 'How would you design undo and redo?',
      a: "Each command has `execute()` and `undo()`, and keeps what it needs to reverse itself. Keep two stacks. After execute, push onto the undo stack and clear the redo stack. Undo pops one command, calls `undo()`, and pushes it onto redo. For effects outside your control, like a card charge, there is no undo; you run a new compensating command, such as a refund.",
      followUps: ['Why clear the redo stack on a new command?', 'How do you merge many small edits into one undo step?'],
      seniorSignal: "Separates true undo of local state from compensation of external effects, and handles the redo-stack rule.",
    },
    {
      q: 'Command vs event: what is the difference?',
      a: "A command is a request to one receiver: refund this payment. It can fail, and someone cares about the result. An event is a fact that already happened: order placed. Any number of listeners may react, and the publisher does not wait for them. Naming follows this: commands are verbs (`RefundPayment`), events are past tense (`PaymentRefunded`).",
      followUps: ['Can a command handler publish events?', 'Who owns the schema of a command vs an event?'],
      seniorSignal: "Uses the one-receiver vs many-listeners test and the naming convention used in CQRS and event-driven systems.",
    },
  ],
};
export default lab;
