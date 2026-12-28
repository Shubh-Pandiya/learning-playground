import type { ProblemExtra } from '../../types';

const x: ProblemExtra = {
  id: 'movie-booking',
  plain:
    "Theatres, screens and chairs are fixed catalog data. Each show gets its own copy of every seat, and that copy is what gets sold. Picking seats takes a 10-minute hold that expires by itself. Paying is a separate step that re-checks each seat with a version number, so a late payment can never double-book. Every charge carries an idempotency key, so a retry never bills twice.",
  terms: [
    { term: 'Hold (lease)', means: "A temporary claim on a seat, owned by one user, that expires after a TTL (time to live) unless confirmed." },
    { term: 'Optimistic locking', means: "Read a version number, then update only if the version is unchanged. No lock is held while the user thinks." },
    { term: 'Conditional update', means: "One atomic write with a condition, like `UPDATE ... WHERE status = 'AVAILABLE' AND version = ?`. Zero rows means you lost." },
    { term: 'Idempotency key', means: "A unique id sent with a charge. The gateway runs the charge once per key, so retries are safe." },
    { term: 'CAS', means: "Compare-and-set: change a value only if it still equals what you expect, in one atomic step." },
  ],
  framework: {
    functional: [
      "Browse movies by city, theatre and show time.",
      "Show the seat map of one show: available, held or booked.",
      "Hold the chosen seats for 10 minutes; nobody else can take them.",
      "Confirm the booking only after payment succeeds.",
      "Release seats by themselves when a hold expires.",
      "Price by seat type and show time (weekend, prime time).",
    ],
    nonFunctional: [
      "Never sell one seat twice, even with several app instances.",
      "Thousands of users hit one hot show at once.",
      "A retried payment must never charge twice.",
    ],
    outOfScope: [
      "Movie search and recommendations (a separate read service).",
      "Cancellations and refunds by policy (an extension).",
      "The gateway's own redirect pages and webhooks.",
    ],
    nouns: [
      { noun: 'theatre', becomes: 'class', classId: 'theatre', why: "Groups screens in a city. Users browse by it." },
      { noun: 'screen', becomes: 'class', classId: 'screen', why: "A hall with a fixed seat layout, reused by every show on it." },
      { noun: 'seat (chair)', becomes: 'class', classId: 'seat', why: "Position and type only. No status, because it is sold once per show." },
      { noun: 'movie', becomes: 'class', classId: 'movie', why: "Catalog data shared by many shows." },
      { noun: 'show time', becomes: 'class', classId: 'show', why: "A movie on a screen at a time. It owns that screening's seats." },
      { noun: 'seat in a show', becomes: 'class', classId: 'show-seat', why: "The thing actually sold. It carries status and a version." },
      { noun: 'available / booked', becomes: 'enum', classId: 'seat-status', why: "Durable sale states. Held is not stored here." },
      { noun: 'hold for 10 minutes', becomes: 'class', classId: 'seat-lock', why: "Temporary, owned, self-expiring: a lease behind an interface." },
      { noun: 'booking', becomes: 'class', classId: 'booking', why: "The record of one purchase with its own status machine." },
      { noun: 'seat type', becomes: 'field', why: "Regular, premium or recliner only changes the price. An enum field on `Seat`." },
      { noun: 'city', becomes: 'field', why: "A string on `Theatre`, used to filter." },
      { noun: 'user', becomes: 'skip', why: "Comes from auth. The booking only needs a user id." },
    ],
    patterns: [
      { pattern: 'Strategy', classIds: ['seat-lock', 'mem-lock'], why: "In-memory holds for one node, Redis holds for many. The service does not change." },
      { pattern: 'Strategy', classIds: ['pricing'], why: "Weekend, prime-time and demand rules are swappable price policies." },
      { pattern: 'Adapter', classIds: ['payment'], why: "Razorpay, Stripe or a wallet behind one `charge` and `refund` contract." },
      { pattern: 'Optimistic locking', classIds: ['show-seat'], why: "The final, durable guard: book only if still available at the version you saw." },
    ],
    api: [
      { sig: 'Booking BookingService.hold(String showId, List<String> seatIds, String userId)', does: "Holds all seats or none, fixes the price, and returns a PENDING booking." },
      { sig: 'Booking BookingService.confirm(String bookingId)', does: "Charges once, marks seats booked, and confirms. Refunds if the seats were lost." },
      { sig: 'boolean SeatLockProvider.lock(String showId, List<String> seatIds, String userId, Duration ttl)', does: "Takes every hold atomically, or none." },
      { sig: 'boolean ShowSeat.markBooked(long expectedVersion)', does: "Books the seat only if it is still available at that version." },
      { sig: 'PayResult PaymentGateway.charge(Money amount, String idemKey)', does: "Charges at most once per key." },
    ],
  },
  code: [
    {
      classId: 'service',
      code: `public class BookingService {
  private static final Duration HOLD_TTL = Duration.ofMinutes(10);
  private final SeatLockProvider locks;
  private final PricingStrategy pricing;
  private final PaymentGateway payments;
  private final ShowCatalog shows;
  private final Map<String, Booking> bookings = new ConcurrentHashMap<>();

  public Booking hold(String showId, List<String> seatIds, String userId) {
    Show show = shows.get(showId);
    List<ShowSeat> seats = show.seats(seatIds);
    if (seats.stream().anyMatch(s -> !s.isAvailable())) throw new SeatsTaken(seatIds);
    if (!locks.lock(showId, seatIds, userId, HOLD_TTL)) throw new SeatsTaken(seatIds);
    Booking b = new Booking(show, seats, userId, pricing.price(show, seats));
    bookings.put(b.id(), b);
    return b;
  }

  public Booking confirm(String bookingId) {
    Booking b = bookings.get(bookingId);
    if (!b.startPayment()) return b;
    if (!locks.isLockedBy(b.showId(), b.seatIds(), b.userId())) {
      b.expire();
      throw new HoldExpired(bookingId);
    }
    PayResult pay = payments.charge(b.amount(), bookingId);
    if (b.show().bookAll(b.seats(), b.seenVersions())) b.confirm(pay.paymentId());
    else { payments.refund(pay.paymentId()); b.fail(); }
    locks.unlock(b.showId(), b.seatIds(), b.userId());
    return b;
  }
}`,
      notes: [
        { line: 14, text: "The price is fixed now and stored. A rule change during checkout cannot change what the user pays." },
        { line: 21, text: "A double click on Pay: the second call loses the CAS and just gets the booking back." },
        { line: 26, text: "The booking id is the idempotency key. If this times out, the booking stays PAYING and a reconciliation job retries with the same key." },
        { line: 28, text: "The hold expired and someone else bought a seat while we charged. Refund that payment at once." },
      ],
    },
    {
      classId: 'mem-lock',
      code: `public class InMemorySeatLockProvider implements SeatLockProvider {
  private final ConcurrentHashMap<SeatKey, Hold> holds = new ConcurrentHashMap<>();
  private final Clock clock;

  public boolean lock(String showId, List<String> seatIds, String userId, Duration ttl) {
    Instant now = clock.instant();
    List<SeatKey> mine = new ArrayList<>();
    for (String seatId : seatIds.stream().sorted().toList()) {
      SeatKey key = new SeatKey(showId, seatId);
      Hold h = holds.compute(key, (k, cur) -> cur == null || cur.expiresAt().isBefore(now)
          ? new Hold(userId, now.plus(ttl)) : cur);
      if (!h.owner().equals(userId)) {
        mine.forEach(k -> release(k, userId));
        return false;
      }
      mine.add(key);
    }
    return true;
  }
  public void unlock(String showId, List<String> seatIds, String userId) {
    seatIds.forEach(id -> release(new SeatKey(showId, id), userId));
  }

  public boolean isLockedBy(String showId, List<String> seatIds, String userId) {
    Instant now = clock.instant();
    return seatIds.stream().map(id -> holds.get(new SeatKey(showId, id))).allMatch(h ->
        h != null && h.owner().equals(userId) && h.expiresAt().isAfter(now));
  }
  private void release(SeatKey key, String userId) {
    holds.computeIfPresent(key, (k, h) -> h.owner().equals(userId) ? null : h);
  }
}`,
      notes: [
        { line: 8, text: "Always lock in sorted order. Two users picking B7+B8 in different orders cannot each get one seat." },
        { line: 10, text: "`compute` runs atomically per key: take the seat if it is free or the old hold expired. `Hold` and `SeatKey` are small records." },
        { line: 13, text: "One seat failed, so give back the ones already taken. A hold is all or nothing." },
        { line: 30, text: "Delete only your own hold. A slow client cannot release a seat someone else now holds." },
      ],
    },
    {
      classId: 'booking',
      code: `public class Booking {
  private final String id = UUID.randomUUID().toString();
  private final Show show;
  private final List<ShowSeat> seats;
  private final List<Long> seenVersions;
  private final String userId;
  private final Money amount;
  private final AtomicReference<BookingStatus> status = new AtomicReference<>(PENDING);
  private volatile String paymentId;

  public Booking(Show show, List<ShowSeat> seats, String userId, Money amount) {
    this.show = show;
    this.seats = List.copyOf(seats);
    this.seenVersions = seats.stream().map(ShowSeat::version).toList();
    this.userId = userId;
    this.amount = amount;
  }

  public boolean startPayment() { return status.compareAndSet(PENDING, PAYING); }
  public void expire() { move(PAYING, EXPIRED); }
  public void fail() { move(PAYING, FAILED); }

  public void confirm(String paymentId) {
    this.paymentId = paymentId;
    move(PAYING, CONFIRMED);
  }

  private void move(BookingStatus from, BookingStatus to) {
    if (!status.compareAndSet(from, to))
      throw new IllegalStateException(status.get() + " cannot become " + to);
  }
}`,
      notes: [
        { line: 5, text: "The version of each seat when it was held. Confirm will only succeed if these are unchanged." },
        { line: 8, text: "Status is an `AtomicReference`, so two threads cannot both move it." },
        { line: 19, text: "Only one caller can go from PENDING to PAYING. That caller is the only one that charges." },
        { line: 29, text: "Every transition names its start state. An illegal jump, like EXPIRED to CONFIRMED, fails loudly." },
      ],
    },
    {
      classId: 'show',
      code: `public class Show {
  private final String id;
  private final Movie movie;
  private final Screen screen;
  private final Instant start;
  private final Map<String, ShowSeat> seats = new LinkedHashMap<>();

  public Show(String id, Movie movie, Screen screen, Instant start) {
    this.id = id;
    this.movie = movie;
    this.screen = screen;
    this.start = start;
    screen.seats().forEach(s -> seats.put(s.id(), new ShowSeat(s)));
  }

  public List<ShowSeat> seats(List<String> ids) {
    return ids.stream()
        .map(sid -> Optional.ofNullable(seats.get(sid)).orElseThrow(() -> new UnknownSeat(sid)))
        .toList();
  }
  public boolean bookAll(List<ShowSeat> wanted, List<Long> versions) {
    List<ShowSeat> done = new ArrayList<>();
    for (int i = 0; i < wanted.size(); i++) {
      if (!wanted.get(i).markBooked(versions.get(i))) {
        done.forEach(ShowSeat::release);
        return false;
      }
      done.add(wanted.get(i));
    }
    return true;
  }
}`,
      notes: [
        { line: 13, text: "One `ShowSeat` per physical seat, created when the show is scheduled. The map never changes after this." },
        { line: 18, text: "An unknown seat id is a client bug, so fail fast." },
        { line: 24, text: "Each seat checks its own version. In a database this loop is one transaction." },
        { line: 25, text: "One seat was lost, so undo the ones already booked. The booking gets all seats or none." },
      ],
    },
    {
      classId: 'show-seat',
      code: `public class ShowSeat {
  private final Seat seat;
  private SeatStatus status = SeatStatus.AVAILABLE;
  private long version;

  public ShowSeat(Seat seat) { this.seat = seat; }

  public synchronized boolean markBooked(long expected) {
    if (status != SeatStatus.AVAILABLE || version != expected) return false;
    status = SeatStatus.BOOKED;
    version++;
    return true;
  }

  public synchronized void release() {
    status = SeatStatus.AVAILABLE;
    version++;
  }

  public synchronized boolean isAvailable() { return status == SeatStatus.AVAILABLE; }
  public synchronized long version() { return version; }
  public SeatType type() { return seat.type(); }
}

// The same guard in a database, one statement:
// UPDATE show_seat SET status = 'BOOKED', version = version + 1
//  WHERE id = ? AND status = 'AVAILABLE' AND version = ?    -- 0 rows: lost`,
      notes: [
        { line: 9, text: "Check and write happen together under this seat's lock. Nobody can slip in between." },
        { line: 11, text: "Every change bumps the version. A booking that saw an older version will fail." },
        { line: 17, text: "Release also bumps the version, so a stale confirm cannot book a re-released seat." },
        { line: 27, text: "With several instances, this SQL is the real guard. `synchronized` only protects one JVM." },
      ],
    },
    {
      classId: 'pricing',
      code: `public interface PricingStrategy {
  Money price(Show show, List<ShowSeat> seats);
}

public class PeakAwarePricing implements PricingStrategy {
  private final Map<SeatType, Money> base;
  private final ZoneId zone;

  public Money price(Show show, List<ShowSeat> seats) {
    Money total = seats.stream().map(s -> base.get(s.type())).reduce(Money.ZERO, Money::plus);
    return isPeak(show.start()) ? total.times(1.25) : total;
  }

  private boolean isPeak(Instant start) {
    ZonedDateTime t = start.atZone(zone);
    boolean weekend = t.getDayOfWeek().getValue() >= 6;
    boolean evening = t.getHour() >= 18 && t.getHour() < 22;
    return weekend || evening;
  }
}`,
      notes: [
        { line: 2, text: "The service only knows this one method. Demand pricing would be a new class or a decorator." },
        { line: 10, text: "Base price comes from the seat type: regular, premium or recliner." },
        { line: 15, text: "Use the theatre's time zone. A server in UTC would get prime time wrong." },
      ],
    },
    {
      classId: 'payment',
      code: `public interface PaymentGateway {
  PayResult charge(Money amount, String idemKey);
  void refund(String paymentId);
}

public class FakePaymentGateway implements PaymentGateway {
  private final Map<String, PayResult> byKey = new ConcurrentHashMap<>();
  private final Set<String> refunded = ConcurrentHashMap.newKeySet();

  public PayResult charge(Money amount, String idemKey) {
    return byKey.computeIfAbsent(idemKey, k -> new PayResult(UUID.randomUUID().toString()));
  }

  public void refund(String paymentId) { refunded.add(paymentId); }
}`,
      notes: [
        { line: 2, text: "Real gateways (Razorpay, Stripe) accept this key in a header and deduplicate on it." },
        { line: 11, text: "The test fake behaves like the real thing: the same key always returns the first result." },
        { line: 14, text: "A set makes refund idempotent too. A second refund of the same payment does nothing." },
      ],
    },
  ],
  seq: [
    {
      title: 'User selects B7 and B8',
      actors: [
        { id: 'client', label: 'User' },
        { id: 'service', label: ':BookingService' },
        { id: 'show', label: ':Show' },
        { id: 'mem-lock', label: ':InMemorySeatLockProvider' },
        { id: 'pricing', label: ':PricingStrategy' },
        { id: 'booking', label: ':Booking' },
      ],
      steps: [
        { from: 'client', to: 'service', call: 'hold(show42, [B8, B7], u1)', say: "The user picks two seats and clicks Continue.", codeOf: 'service', line: 9 },
        { from: 'service', to: 'show', call: 'seats([B8, B7])', say: "The service finds the two seats for this show.", codeOf: 'service', line: 11 },
        { from: 'show', to: 'service', call: 'List<ShowSeat>', ret: true, say: "Both are still AVAILABLE, so nobody has bought them.", codeOf: 'service', line: 12 },
        { from: 'service', to: 'mem-lock', call: 'lock(show42, [B8, B7], u1, 10m)', say: "Ask for a 10-minute hold on both seats.", codeOf: 'service', line: 13 },
        { from: 'mem-lock', to: 'mem-lock', call: 'compute(B7), compute(B8)', say: "It takes B7 first, then B8, in sorted order. Each take is atomic.", codeOf: 'mem-lock', line: 10 },
        { from: 'mem-lock', to: 'service', call: 'true', ret: true, say: "Both holds belong to u1 now.", codeOf: 'mem-lock', line: 18 },
        { from: 'service', to: 'pricing', call: 'price(show, seats)', say: "Saturday evening, two premium seats: the peak price applies.", codeOf: 'service', line: 14 },
        { from: 'service', to: 'booking', call: 'new Booking(...)', say: "The booking starts PENDING with the price and the seat versions it saw.", codeOf: 'booking', line: 14 },
      ],
    },
    {
      title: 'User pays, but the hold had expired',
      actors: [
        { id: 'service', label: ':BookingService' },
        { id: 'booking', label: ':Booking' },
        { id: 'mem-lock', label: ':InMemorySeatLockProvider' },
        { id: 'payment', label: ':PaymentGateway' },
        { id: 'show', label: ':Show' },
        { id: 'show-seat', label: 'B7 :ShowSeat' },
      ],
      steps: [
        { from: 'service', to: 'booking', call: 'startPayment()', say: "The user clicks Pay. The CAS from PENDING to PAYING succeeds.", codeOf: 'service', line: 21 },
        { from: 'service', to: 'mem-lock', call: 'isLockedBy(show42, [B7, B8], u1)', say: "The hold has one second left, so the check passes.", codeOf: 'service', line: 22 },
        { from: 'service', to: 'payment', call: 'charge(amount, bookingId)', say: "The charge takes five seconds. Meanwhile the hold expires and another user books B7.", codeOf: 'service', line: 26 },
        { from: 'service', to: 'show', call: 'bookAll(seats, versions)', say: "Payment succeeded, so try to mark both seats booked.", codeOf: 'service', line: 27 },
        { from: 'show', to: 'show-seat', call: 'markBooked(3)', say: "B7 is BOOKED now at version 4, not 3.", codeOf: 'show-seat', line: 9 },
        { from: 'show-seat', to: 'show', call: 'false', ret: true, say: "The guard says no. Any seat already marked is released.", codeOf: 'show', line: 25 },
        { from: 'service', to: 'payment', call: 'refund(paymentId)', say: "u1 is refunded at once. The booking becomes FAILED.", codeOf: 'service', line: 28 },
        { from: 'service', to: 'mem-lock', call: 'unlock(show42, seats, u1)', say: "Release u1's holds only. The other user's hold on B7 is untouched.", codeOf: 'mem-lock', line: 30 },
      ],
    },
  ],
  responsibilities: {
    id: 'mb-resp',
    prompt: "Drag each responsibility to the class that should own it.",
    buckets: [
      { id: 'service', label: 'BookingService', sub: 'runs the use case' },
      { id: 'mem-lock', label: 'InMemorySeatLockProvider', sub: 'temporary holds' },
      { id: 'booking', label: 'Booking', sub: 'one purchase' },
      { id: 'show-seat', label: 'ShowSeat', sub: 'durable sale state' },
      { id: 'payment', label: 'PaymentGateway', sub: 'moves money' },
    ],
    items: [
      { id: 'r1', text: "Fixes the price at hold time", bucket: 'service', why: "It orchestrates: it asks the pricing strategy and stores the result on the booking." },
      { id: 'r2', text: "Refunds when the seats were lost after payment", bucket: 'service', why: "Only the orchestrator knows both outcomes: payment and seat booking." },
      { id: 'r3', text: "Takes holds in sorted seat order", bucket: 'mem-lock', why: "Ordering prevents two multi-seat holds from each getting half." },
      { id: 'r4', text: "Lets holds expire without a cleanup job", bucket: 'mem-lock', why: "A hold stores its expiry time. An expired hold is simply taken by the next caller." },
      { id: 'r5', text: "Releases a hold only for its owner", bucket: 'mem-lock', why: "The hold store knows who owns each hold." },
      { id: 'r6', text: "Lets only one Pay click go through", bucket: 'booking', why: "The CAS from PENDING to PAYING lives on the booking's own status." },
      { id: 'r7', text: "Remembers seat versions seen at hold time", bucket: 'booking', why: "Confirm needs them later, and the booking is what lives between the two steps." },
      { id: 'r8', text: "Refuses a seat whose version changed", bucket: 'show-seat', why: "The check and the write must be one atomic step on the seat itself." },
      { id: 'r9', text: "Charges at most once per idempotency key", bucket: 'payment', why: "Deduplication must happen where the money moves." },
    ],
  },
  codeReview: [
    {
      id: 'mb-cr-synchronized',
      q: "Production runs three instances of this service behind a load balancer. Is double booking prevented?",
      code: `public synchronized Booking hold(String showId, List<String> seatIds, String userId) {
  Show show = shows.get(showId);
  List<ShowSeat> seats = show.seats(seatIds);
  if (seats.stream().anyMatch(s -> !s.isAvailable())) throw new SeatsTaken(seatIds);
  seats.forEach(s -> heldBy.put(s, userId));
  return new Booking(show, seats, userId, pricing.price(show, seats));
}`,
      options: [
        'Yes: `synchronized` makes the hold atomic, so no two users can hold B7 at once',
        "No; each instance has its own lock and its own map, so two instances can both hold B7",
        'Yes, as long as the hold map is a `ConcurrentHashMap` that all three instances read from',
        'No, but only because `isAvailable` is read outside the lock and can see a stale seat',
      ],
      answer: 1,
      why: "A JVM lock only protects one process. User A hits instance 1 and user B hits instance 2: both see B7 free. On one instance it also makes every show wait on one lock. Use a shared hold store like Redis `SET NX PX`.",
    },
    {
      id: 'mb-cr-no-rollback',
      q: "This hold takes each seat in the order the user clicked. What can go wrong?",
      code: `public boolean lock(String showId, List<String> seatIds, String userId) {
  for (String id : seatIds) {
    if (holds.putIfAbsent(new SeatKey(showId, id), userId) != null) {
      return false;
    }
  }
  return true;
}`,
      options: [
        'Nothing: `putIfAbsent` is atomic, so whoever clicks the first seat first always ends up with the whole set of seats',
        "A failed call keeps the seats it already took, so they stay blocked; and unsorted order lets two users each grab half",
        'It should use `put`, so a user who clicks again can refresh their own hold instead of failing',
        'It only fails when the list has duplicate ids, because the second putIfAbsent finds the user\'s own hold',
      ],
      answer: 1,
      why: "A clicks B7 then B8; C clicks B8 then B7. A gets B7, C gets B8, and both fail. Line 4 returns without releasing what was taken, and there is no expiry. Sort the ids, roll back on failure, and store an expiry.",
    },
    {
      id: 'mb-cr-unlock-owner',
      q: "A user's payment finishes late and this runs. Their hold expired a minute ago and user B now holds B7. What happens?",
      code: `public void unlock(String showId, List<String> seatIds, String userId) {
  for (String id : seatIds) {
    holds.remove(new SeatKey(showId, id));
  }
}`,
      options: [
        'Nothing: the old hold already expired, so remove finds no entry and does nothing',
        "It deletes B's hold on B7, so a third user can take the seat B is paying for",
        'It throws, because the key now belongs to B and remove checks the stored owner',
        'It is safe, because `remove` is atomic and only affects this user\'s own seats',
      ],
      answer: 1,
      why: "Line 3 deletes whatever hold is there, whoever owns it. Check the owner in the same atomic step: `computeIfPresent` returning null only for your own hold. In Redis, a small Lua script compares then deletes.",
    },
  ],
};

export default x;
