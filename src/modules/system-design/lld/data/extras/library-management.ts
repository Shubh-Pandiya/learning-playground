import type { ProblemExtra } from '../../types';

const x: ProblemExtra = {
  id: 'library-management',
  plain:
    "A book title can have many physical copies. Members borrow a copy for two weeks and pay a fine if they are late. If every copy is out, they join a waiting line for the title. When a copy comes back, the first person in line gets it and receives an email.",
  terms: [
    { term: 'Title vs copy', means: "`Book` is the title with its ISBN. `BookItem` is one physical copy with a barcode." },
    { term: 'Hold', means: "A place in the waiting line for a title. It turns ready when a copy is set aside for you." },
    { term: 'Check-then-act', means: "Reading a value, then acting on it, while another thread changes it in between." },
    { term: 'Observer', means: "A class announces events to a list of listeners. It does not know who they are." },
  ],
  framework: {
    functional: [
      'Search books by title or author.',
      'Borrow a copy for 14 days, within a per-member limit.',
      'Return a copy. Charge a fine if it is late.',
      'Reserve a title when no copy is free. First in line gets the next copy.',
      'Tell members when a hold is ready or a loan is overdue.',
    ],
    nonFunctional: [
      'Two members never get the same copy.',
      'Checkout stays fast. Email never slows it down.',
      'Fine rules change without editing the Library class.',
    ],
    outOfScope: [
      'Paying fines. We only record the amount owed.',
      'Many branches and transfers between them.',
      'Login and librarian admin screens.',
    ],
    nouns: [
      { noun: 'library', becomes: 'class', classId: 'library', why: 'The entry point that runs every use case.' },
      { noun: 'book', becomes: 'class', classId: 'book', why: 'The title. It owns its copies and its waiting line.' },
      { noun: 'copy', becomes: 'class', classId: 'item', why: 'Loans and losses happen to one physical copy.' },
      { noun: 'copy state', becomes: 'enum', classId: 'status', why: 'Available, loaned, on hold or lost. Pure data.' },
      { noun: 'member', becomes: 'class', classId: 'member', why: 'Has an identity and enforces its own loan limit.' },
      { noun: 'loan', becomes: 'class', classId: 'loan', why: 'Links a copy, a member and a due date.' },
      { noun: 'reservation', becomes: 'class', classId: 'reservation', why: 'A place in line that later points at a copy.' },
      { noun: 'fine rule', becomes: 'class', classId: 'fine-policy', why: 'It will change, so it goes behind an interface.' },
      { noun: 'fine amount', becomes: 'field', why: 'Just a `Money` owed on the member. No behaviour of its own.' },
      { noun: 'due date', becomes: 'field', why: 'An `Instant` on the loan.' },
      { noun: 'author', becomes: 'field', why: 'A list of names on Book. A class only if we store author bios.' },
      { noun: 'shelf', becomes: 'field', why: 'A location string on the copy. No behaviour.' },
      { noun: 'librarian', becomes: 'skip', why: 'A user who calls the same API. It is a login role, not a domain class.' },
    ],
    patterns: [
      { pattern: 'Strategy', classIds: ['fine-policy', 'per-day'], why: 'Fine rules change often. Each rule is a class; the library only sees the interface.' },
      { pattern: 'Observer', classIds: ['listener', 'email', 'library'], why: 'The library announces events. Email, SMS or push subscribe without the library knowing them.' },
      { pattern: 'Facade', classIds: ['library'], why: 'Desk and app call one class. It hides the catalog, books, members and loans behind a few methods.' },
    ],
    api: [
      { sig: 'Loan checkout(String memberId, String isbn)', does: 'Lends a free copy, or the copy on hold for this member.' },
      { sig: 'Money returnCopy(String barcode)', does: 'Closes the loan, records any fine, and passes the copy to the next in line.' },
      { sig: 'Reservation reserve(String memberId, String isbn)', does: 'Joins the waiting line when no copy is free.' },
      { sig: 'List<Book> search(String query)', does: 'Finds titles whose title or authors match every word.' },
      { sig: 'void subscribe(LoanListener l)', does: 'Registers a channel for hold-ready and overdue notices.' },
    ],
  },
  code: [
    {
      classId: 'library',
      code: `public class Library {
  private final Catalog catalog;
  private final Map<String, Member> members = new ConcurrentHashMap<>();
  private final Map<String, Loan> active = new ConcurrentHashMap<>();
  private final FinePolicy fines;
  private final List<LoanListener> listeners = new CopyOnWriteArrayList<>();
  private final Clock clock;

  public Loan checkout(String memberId, String isbn) {
    Member m = members.get(memberId);
    if (!m.tryTakeSlot()) throw new LimitReached(memberId);
    Optional<BookItem> item = catalog.book(isbn).lendTo(m);
    if (item.isEmpty()) { m.freeSlot(); throw new NoCopyFree(isbn); }
    Loan loan = new Loan(item.get(), m, clock.instant(), Duration.ofDays(14));
    active.put(item.get().barcode(), loan);
    return loan;
  }

  public Money returnCopy(String barcode) {
    Loan loan = active.remove(barcode);
    if (loan == null) throw new UnknownLoan(barcode);
    Instant now = clock.instant();
    loan.close(now);
    Money fine = fines.fineFor(loan, now);
    loan.member().addFine(fine);
    loan.member().freeSlot();
    Book book = catalog.book(loan.item().isbn());
    book.onReturn(loan.item(), now).ifPresent(r -> listeners.forEach(l -> l.onHoldReady(r)));
    return fine;
  }
}`,
      notes: [
        { line: 11, text: 'Take a loan slot first. It is atomic inside Member.' },
        { line: 13, text: 'No copy found: give the slot back, or the count leaks' },
        { line: 20, text: 'remove() is atomic. A second scan of the same barcode gets null' },
        { line: 28, text: 'Listeners run after the book lock is released' },
      ],
    },
    {
      classId: 'book',
      code: `public class Book {
  private final String isbn;
  private final String title;
  private final List<String> authors;
  private final List<BookItem> copies = new ArrayList<>();
  private final Deque<Reservation> holds = new ArrayDeque<>();
  private final ReentrantLock lock = new ReentrantLock();

  public Optional<BookItem> lendTo(Member m) {
    lock.lock();
    try {
      Optional<BookItem> item = find(c -> c.isHeldFor(m.id()))
          .or(() -> find(BookItem::isAvailable));
      item.ifPresent(BookItem::markLoaned);
      return item;
    } finally { lock.unlock(); }
  }

  public Optional<Reservation> onReturn(BookItem item, Instant now) {
    lock.lock();
    try {
      Reservation next = holds.pollFirst();
      if (next == null) item.markAvailable();
      else next.ready(item, now.plus(Duration.ofDays(3)));
      return Optional.ofNullable(next);
    } finally { lock.unlock(); }
  }

  private Optional<BookItem> find(Predicate<BookItem> p) {
    return copies.stream().filter(p).findFirst();
  }
}`,
      notes: [
        { line: 7, text: 'One lock per title guards the copies and the holds queue' },
        { line: 12, text: 'A copy set aside for this member wins over a shelf copy' },
        { line: 14, text: 'Pick and mark happen under the same lock: no double loan' },
        { line: 22, text: 'Returned copy goes to the first person in line' },
      ],
    },
    {
      classId: 'item',
      code: `public class BookItem {
  private final String barcode;
  private final String isbn;
  private ItemStatus status = ItemStatus.AVAILABLE;
  private String heldFor;

  // Mutators are only called while the owning Book's lock is held.
  public boolean isAvailable() { return status == ItemStatus.AVAILABLE; }

  public boolean isHeldFor(String memberId) {
    return status == ItemStatus.ON_HOLD && memberId.equals(heldFor);
  }

  public void markLoaned() {
    if (status == ItemStatus.LOANED) throw new IllegalStateException(barcode);
    status = ItemStatus.LOANED;
    heldFor = null;
  }

  public void holdFor(String memberId) {
    status = ItemStatus.ON_HOLD;
    heldFor = memberId;
  }

  public void markAvailable() {
    status = ItemStatus.AVAILABLE;
    heldFor = null;
  }
}`,
      notes: [
        { line: 3, text: 'The ISBN as a plain id, not a Book reference: no cycle' },
        { line: 7, text: 'No locks here. The Book lock protects these fields' },
        { line: 15, text: 'A guard: loaning a loaned copy is a bug, so fail loudly' },
      ],
    },
    {
      classId: 'member',
      code: `public class Member {
  private final String id;
  private final String email;
  private final int maxLoans;
  private final AtomicInteger loans = new AtomicInteger();
  private final AtomicReference<Money> unpaid = new AtomicReference<>(Money.ZERO);

  public boolean tryTakeSlot() {
    if (unpaid.get().isPositive()) return false;
    while (true) {
      int n = loans.get();
      if (n >= maxLoans) return false;
      if (loans.compareAndSet(n, n + 1)) return true;
    }
  }

  public void freeSlot() { loans.decrementAndGet(); }

  public void addFine(Money fine) {
    unpaid.accumulateAndGet(fine, Money::plus);
  }
}`,
      notes: [
        { line: 9, text: 'Members with unpaid fines cannot borrow' },
        { line: 13, text: 'CAS: only succeeds if nobody changed the count since line 11' },
        { line: 20, text: 'Atomic add, safe from the desk and the app at once' },
      ],
    },
    {
      classId: 'per-day',
      code: `public interface FinePolicy {
  Money fineFor(Loan loan, Instant returnedAt);
}

public class PerDayFine implements FinePolicy {
  private final Money perDay;
  private final Money cap;
  private final int graceDays;

  public PerDayFine(Money perDay, Money cap, int graceDays) {
    this.perDay = perDay;
    this.cap = cap;
    this.graceDays = graceDays;
  }

  @Override
  public Money fineFor(Loan loan, Instant returnedAt) {
    long late = loan.daysLate(returnedAt) - graceDays;
    if (late <= 0) return Money.ZERO;
    return perDay.times(late).min(cap);
  }
}`,
      notes: [
        { line: 1, text: 'The one shape every fine rule shares' },
        { line: 10, text: 'Rates come from config, not from code' },
        { line: 20, text: 'Per-day amount, never above the cap' },
      ],
    },
    {
      classId: 'catalog',
      code: `public class Catalog {
  private final Map<String, Book> books = new ConcurrentHashMap<>();
  private final Map<String, Set<String>> byWord = new ConcurrentHashMap<>();

  public void add(Book b) {
    books.put(b.isbn(), b);
    String text = b.title() + " " + String.join(" ", b.authors());
    for (String w : words(text)) {
      byWord.computeIfAbsent(w, k -> ConcurrentHashMap.newKeySet()).add(b.isbn());
    }
  }

  public Book book(String isbn) {
    Book b = books.get(isbn);
    if (b == null) throw new UnknownBook(isbn);
    return b;
  }

  public List<Book> search(String query) {
    Set<String> hits = null;
    for (String w : words(query)) {
      Set<String> ids = byWord.getOrDefault(w, Set.of());
      if (hits == null) hits = new HashSet<>(ids);
      else hits.retainAll(ids);
    }
    return hits == null ? List.of() : hits.stream().map(books::get).toList();
  }

  private static List<String> words(String s) {
    return Arrays.stream(s.toLowerCase().split("\\\\W+")).filter(w -> !w.isEmpty()).toList();
  }
}`,
      notes: [
        { line: 3, text: 'Inverted index: each word maps to the ISBNs that contain it' },
        { line: 9, text: 'Atomic create-if-missing, safe when two books are added at once' },
        { line: 24, text: 'Keep only books that match every word' },
      ],
    },
    {
      classId: 'email',
      code: `public interface LoanListener {
  default void onHoldReady(Reservation r) {}
  default void onDueSoon(Loan loan) {}
  default void onOverdue(Loan loan) {}
}

@Component
public class EmailNotifier implements LoanListener {
  private final MailClient mail;
  private final Executor pool;

  public EmailNotifier(MailClient mail, Executor pool) {
    this.mail = mail;
    this.pool = pool;
  }

  @Override
  public void onHoldReady(Reservation r) {
    pool.execute(() -> mail.send(r.member().email(),
        "Your hold is ready", "Pick it up before " + r.expiresAt()));
  }

  @Override
  public void onOverdue(Loan loan) {
    pool.execute(() -> mail.send(loan.member().email(),
        "Book overdue", "Please return " + loan.item().barcode()));
  }
}`,
      notes: [
        { line: 2, text: 'Default methods: a listener overrides only what it needs' },
        { line: 19, text: 'Sent on another thread. The return desk never waits for SMTP' },
      ],
    },
  ],
  seq: [
    {
      title: 'Bob borrows the last copy',
      actors: [
        { id: 'client', label: 'app' },
        { id: 'library', label: ':Library' },
        { id: 'member', label: ':Member' },
        { id: 'book', label: ':Book' },
        { id: 'item', label: ':BookItem' },
      ],
      steps: [
        { from: 'client', to: 'library', call: 'checkout("bob", isbn)', say: 'Bob taps borrow in the app.', codeOf: 'library', line: 9 },
        { from: 'library', to: 'member', call: 'tryTakeSlot()', say: 'The library asks Bob for a free loan slot.', codeOf: 'library', line: 11 },
        { from: 'member', to: 'member', call: 'loans.compareAndSet(2, 3)', say: 'Bob has 2 of 5 loans. The count moves to 3 atomically.', codeOf: 'member', line: 13 },
        { from: 'library', to: 'book', call: 'lendTo(bob)', say: 'The library asks the title for a copy.', codeOf: 'library', line: 12 },
        { from: 'book', to: 'book', call: 'lock.lock()', say: 'The book takes its lock. Alice must wait if she asks now.', codeOf: 'book', line: 10 },
        { from: 'book', to: 'item', call: 'markLoaned()', say: 'The last free copy is marked loaned while the lock is held.', codeOf: 'book', line: 14 },
        { from: 'book', to: 'library', call: 'Optional[item]', ret: true, say: 'The lock is released and the copy comes back.', codeOf: 'book', line: 16 },
        { from: 'library', to: 'client', call: 'Loan', ret: true, say: 'A loan due in 14 days is stored by barcode and returned.', codeOf: 'library', line: 16 },
      ],
    },
    {
      title: 'A late copy comes back while Carol waits',
      actors: [
        { id: 'client', label: 'desk' },
        { id: 'library', label: ':Library' },
        { id: 'per-day', label: ':PerDayFine' },
        { id: 'book', label: ':Book' },
        { id: 'email', label: ':EmailNotifier' },
      ],
      steps: [
        { from: 'client', to: 'library', call: 'returnCopy("0042")', say: 'The desk scans the barcode of a late copy.', codeOf: 'library', line: 19 },
        { from: 'library', to: 'library', call: 'active.remove("0042")', say: 'The loan leaves the index. A second scan would find nothing.', codeOf: 'library', line: 20 },
        { from: 'library', to: 'per-day', call: 'fineFor(loan, now)', say: 'The configured fine rule prices the late days.', codeOf: 'library', line: 24 },
        { from: 'per-day', to: 'library', call: 'Money(30)', ret: true, say: 'Three days late at 10 each, under the cap.', codeOf: 'per-day', line: 20 },
        { from: 'library', to: 'book', call: 'onReturn(item, now)', say: 'The title decides where the copy goes.', codeOf: 'library', line: 28 },
        { from: 'book', to: 'book', call: 'holds.pollFirst()', say: 'Carol is first in line, so the copy is held for her.', codeOf: 'book', line: 22 },
        { from: 'library', to: 'email', call: 'onHoldReady(carolsHold)', say: 'After the lock is released, the notifier is told.', codeOf: 'library', line: 28 },
        { from: 'email', to: 'library', call: 'void', ret: true, say: 'The notifier returns at once. The email goes out on another thread.', codeOf: 'email', line: 19 },
      ],
    },
  ],
  responsibilities: {
    id: 'lm-resp',
    prompt: 'Drag each job to the class that should own it.',
    buckets: [
      { id: 'library', label: 'Library', sub: 'runs use cases' },
      { id: 'book', label: 'Book', sub: 'the title' },
      { id: 'item', label: 'BookItem', sub: 'one copy' },
      { id: 'member', label: 'Member', sub: 'the borrower' },
      { id: 'fine-policy', label: 'FinePolicy', sub: 'fine rule' },
    ],
    items: [
      { id: 'r1', text: 'Pick a free copy and mark it loaned, atomically', bucket: 'book', why: 'The book owns all its copies and the lock that covers them.' },
      { id: 'r2', text: 'Keep the line of people waiting for a title', bucket: 'book', why: 'Holds are for the title, and they must change under the same lock as the copies.' },
      { id: 'r3', text: 'Know whether it is on hold for a given member', bucket: 'item', why: 'The hold marker is the copy\'s own state.' },
      { id: 'r4', text: 'Refuse to be loaned twice', bucket: 'item', why: 'A copy guards its own status transitions.' },
      { id: 'r5', text: 'Enforce the maximum number of open loans', bucket: 'member', why: 'The limit and the counter belong to the borrower.' },
      { id: 'r6', text: 'Compute how much a late return costs', bucket: 'fine-policy', why: 'The rule changes often, so it lives behind its own interface.' },
      { id: 'r7', text: 'Find the active loan for a scanned barcode', bucket: 'library', why: 'The library keeps the index of active loans.' },
      { id: 'r8', text: 'Tell listeners that a hold is ready', bucket: 'library', why: 'The library publishes events; it does not send email itself.' },
      { id: 'r9', text: 'Block borrowing while fines are unpaid', bucket: 'member', why: 'The member knows what it owes and checks it in `tryTakeSlot`.' },
    ],
  },
  codeReview: [
    {
      id: 'lm-cr-race',
      q: 'This passes every unit test. What breaks in production?',
      code: `public Loan checkout(Member m, Book book) {
  BookItem free = book.copies().stream()
      .filter(BookItem::isAvailable)
      .findFirst()
      .orElseThrow(() -> new NoCopyFree(book.isbn()));
  free.setStatus(ItemStatus.LOANED);
  return new Loan(free, m, clock.instant(), Duration.ofDays(14));
}`,
      options: [
        'Nothing: the stream is lazy and stops at the first free copy, so each call gets its own copy',
        'Two threads can both find the same free copy before either marks it: two loans for one copy',
        'findFirst() scans every copy each time, so checkout slows down for books with many copies',
        'setStatus on a stream element changes a copy, not the stored BookItem, so it stays available',
      ],
      answer: 1,
      why: 'Finding (line 3) and marking (line 6) are separate steps with no lock. This is check-then-act. Tests run one thread, so they never see it. Do both under the book lock, or use a conditional update in SQL.',
    },
    {
      id: 'lm-cr-leak',
      q: 'After a busy week, members cannot borrow even with zero books at home. Why?',
      code: `public Loan checkout(String memberId, String isbn) {
  Member m = members.get(memberId);
  if (!m.tryTakeSlot()) throw new LimitReached(memberId);
  BookItem item = catalog.book(isbn).lendTo(m)
      .orElseThrow(() -> new NoCopyFree(isbn));
  Loan loan = new Loan(item, m, clock.instant(), Duration.ofDays(14));
  active.put(item.barcode(), loan);
  return loan;
}`,
      options: [
        'tryTakeSlot is not atomic, so two concurrent borrows by one member can both pass the limit check',
        'When no copy is free, the slot taken on line 3 is never given back, so the counter drifts up',
        'members.get returns a cached Member, so the slot count is never reloaded from storage',
        'The member should be reloaded from the database on each call, or the counter goes stale',
      ],
      answer: 1,
      why: 'Each "no copy free" attempt leaks one slot. The member eventually hits the limit with no loans. Free the slot on failure, as the real code does. The CAS itself is fine.',
    },
    {
      id: 'lm-cr-lock-io',
      q: 'Returns of popular books are slow, and borrows of those books time out. What is wrong?',
      code: `public void onReturn(BookItem item, Instant now) {
  lock.lock();
  try {
    Reservation next = holds.pollFirst();
    if (next == null) { item.markAvailable(); return; }
    next.ready(item, now.plus(Duration.ofDays(3)));
    mailClient.send(next.member().email(), "Your hold is ready");
  } finally {
    lock.unlock();
  }
}`,
      options: [
        'pollFirst removes the hold before the member collects it; peekFirst would keep the queue correct and fast',
        'Email is sent while holding the book lock, so every borrower of this title waits for the mail server',
        'ReentrantLock is unfair under load; a synchronized block would let borrowers in sooner',
        'The 3-day hold window is too long, so popular copies sit idle while borrowers queue up',
      ],
      answer: 1,
      why: 'Network calls under a lock make lock hold time depend on SMTP. Return the reservation, unlock, then publish the event. The notifier sends on its own pool.',
    },
  ],
};

export default x;
