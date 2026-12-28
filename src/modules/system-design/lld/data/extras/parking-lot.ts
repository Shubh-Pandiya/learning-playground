import type { ProblemExtra } from '../../types';

const x: ProblemExtra = {
  id: 'parking-lot',
  plain:
    "A lot has floors, and each floor has spots of a few sizes. A car enters at a gate and gets a ticket for a free spot that fits it. At the exit the driver pays for the time parked, and the spot becomes free again. Two gates can pick the same spot at once, so each spot claims itself in one atomic step.",
  terms: [
    { term: 'Strategy', means: "An interface for one decision, with one class per way of making it. Here: how to pick a spot, and how to price a stay." },
    { term: 'Check-then-act race', means: "Two threads both check \"is it free?\", both see yes, and both act. One spot ends up with two cars." },
    { term: 'Compare-and-set (CAS)', means: "An atomic \"if the value is still X, set it to Y\". Only one thread can win; the others get false." },
    { term: 'Free list', means: "A queue of the spots that are free right now, kept per floor and size. Finding a spot is a poll, not a scan." },
  ],
  framework: {
    functional: [
      "A vehicle enters at any entry gate and gets a ticket for a spot that fits its type.",
      "At an exit gate the driver shows the ticket, pays a fee, and the spot is freed.",
      "The fee depends on how long the vehicle stayed and on its type.",
      "Card and cash today; more payment methods later.",
      "The spot-picking policy can be swapped without editing the lot.",
    ],
    nonFunctional: [
      "Several gates work at the same time; one spot must never get two vehicles.",
      "Finding a spot is O(1) per floor, not a scan of every spot.",
      "Pricing and payment are testable without real hardware or a card terminal.",
    ],
    outOfScope: [
      "Reservations and pre-booking (mention them as an extension).",
      "A chain of lots, and persistence across lot servers.",
      "Gate hardware: barriers, cameras and printers sit behind the gate classes.",
    ],
    nouns: [
      { noun: 'lot', becomes: 'class', classId: 'lot', why: "The root that owns floors and keeps active tickets consistent." },
      { noun: 'floor', becomes: 'class', classId: 'floor', why: "Groups spots and keeps a free list per size, so a lookup is O(1)." },
      { noun: 'spot', becomes: 'class', classId: 'spot', why: "Owns its own occupancy, which is the contended state." },
      { noun: 'spot size (compact, large, EV)', becomes: 'enum', classId: 'spot-type', why: "Sizes differ only in data, not behaviour." },
      { noun: 'vehicle', becomes: 'class', classId: 'vehicle', why: "A plate plus a type. Tickets and spots refer to it." },
      { noun: 'vehicle kind (car, truck)', becomes: 'enum', classId: 'vehicle-type', why: "Used as a map key for fit rules and rates. No subclass needed." },
      { noun: 'ticket', becomes: 'class', classId: 'ticket', why: "Carries vehicle, spot and entry time from entry to exit, hours later." },
      { noun: 'entry gate', becomes: 'class', classId: 'entry', why: "A thin boundary that turns \"car at barrier\" into `lot.park(v)`." },
      { noun: 'payment', becomes: 'class', classId: 'payment', why: "An interface, because card, cash and UPI are variants of one job." },
      { noun: 'allocation policy', becomes: 'class', classId: 'alloc', why: "The brief says \"swappable\", which means an interface." },
      { noun: 'entry time', becomes: 'field', why: "A field on `Ticket`. Pricing needs it, nothing else does." },
      { noun: 'fee', becomes: 'skip', why: "A computed `Money` value returned by `PricingStrategy`. It has no identity or lifecycle." },
      { noun: 'driver', becomes: 'skip', why: "The system never needs to know who drives. The ticket is the driver's proof." },
    ],
    patterns: [
      { pattern: 'Strategy (allocation)', classIds: ['alloc', 'nearest'], why: "Nearest-first, lowest-floor-first and EV-first are swappable classes. The lot holds only the interface." },
      { pattern: 'Strategy (pricing)', classIds: ['pricing', 'hourly'], why: "Pricing rules change most often. A new rule is a new class; `ExitGate` is not edited." },
      { pattern: 'Facade / aggregate root', classIds: ['lot'], why: "Gates call one object. `ParkingLot` keeps spots and active tickets consistent behind three methods." },
    ],
    api: [
      { sig: 'Ticket park(Vehicle v)', does: "Finds a fitting spot, claims it atomically, and returns a new ticket. Throws when the lot is full." },
      { sig: 'Ticket getTicket(String id)', does: "Looks up an active ticket for the exit gate. Throws for unknown or already-used ids." },
      { sig: 'void release(Ticket t)', does: "Frees the spot and puts it back on its floor's free list. Safe to call twice." },
      { sig: 'Ticket EntryGate.issueTicket(Vehicle v)', does: "The gate's only job: call `lot.park(v)` and print the ticket." },
      { sig: 'Receipt ExitGate.processExit(String ticketId, PayMethod m)', does: "Prices the stay, charges once, then releases the spot." },
    ],
  },
  code: [
    {
      classId: 'spot',
      code: `public class ParkingSpot {
  private final String id;
  private final SpotType type;
  private final int level;
  private final AtomicReference<Vehicle> occupant = new AtomicReference<>();

  ParkingSpot(String id, SpotType type, int level) {
    this.id = id; this.type = type; this.level = level;
  }

  public boolean tryAssign(Vehicle v) {
    return fits(v.type()) && occupant.compareAndSet(null, v);
  }

  public void release() { occupant.set(null); }

  public boolean fits(VehicleType t) {
    return switch (t) {
      case MOTORBIKE -> type != SpotType.EV;
      case CAR -> type == SpotType.COMPACT || type == SpotType.LARGE;
      case EV_CAR -> type == SpotType.EV || type == SpotType.COMPACT;
      case TRUCK -> type == SpotType.LARGE;
    };
  }

  public SpotType type() { return type; }
  public int level() { return level; }
}`,
      notes: [
        { line: 5, text: "The only mutable state. `null` means free." },
        { line: 12, text: "Empty to vehicle in one atomic step. If two gates race, exactly one gets true." },
        { line: 18, text: "A switch expression over the enum: the compiler flags a new `VehicleType` with no rule." },
      ],
    },
    {
      classId: 'floor',
      code: `public class ParkingFloor {
  private final int level;
  private final Map<SpotType, Deque<ParkingSpot>> free = new EnumMap<>(SpotType.class);

  public ParkingFloor(int level, Map<SpotType, Integer> layout) {
    this.level = level;
    for (SpotType t : SpotType.values()) {
      Deque<ParkingSpot> q = new ConcurrentLinkedDeque<>();
      for (int i = 1; i <= layout.getOrDefault(t, 0); i++) {
        q.offer(new ParkingSpot(level + "-" + t + "-" + i, t, level));
      }
      free.put(t, q);
    }
  }

  public Deque<ParkingSpot> freeSpots(SpotType t) { return free.get(t); }

  public int freeCount(SpotType t) { return free.get(t).size(); }
}`,
      notes: [
        { line: 3, text: "Filled once in the constructor, then only read. Each deque inside is thread-safe." },
        { line: 10, text: "The floor creates its spots: that is the composition in the diagram." },
        { line: 18, text: "`size()` walks the deque and may be a moment stale. Fine for a display board." },
      ],
    },
    {
      classId: 'nearest',
      code: `@Component
public class NearestFirstStrategy implements SpotAllocationStrategy {
  private static final Map<VehicleType, List<SpotType>> PREFERENCE = Map.of(
      VehicleType.MOTORBIKE, List.of(SpotType.MOTORBIKE, SpotType.COMPACT),
      VehicleType.CAR, List.of(SpotType.COMPACT, SpotType.LARGE),
      VehicleType.EV_CAR, List.of(SpotType.EV, SpotType.COMPACT),
      VehicleType.TRUCK, List.of(SpotType.LARGE));

  @Override
  public Optional<ParkingSpot> findSpot(List<ParkingFloor> floors, VehicleType t) {
    for (ParkingFloor floor : floors) {
      for (SpotType size : PREFERENCE.get(t)) {
        ParkingSpot s = floor.freeSpots(size).poll();
        if (s != null) return Optional.of(s);
      }
    }
    return Optional.empty();
  }
}`,
      notes: [
        { line: 3, text: "Smallest fitting size first, so a car does not waste a truck spot." },
        { line: 11, text: "Floors are ordered from the ground up: this loop is the \"nearest\" policy." },
        { line: 13, text: "`poll()` removes the head atomically. Two gates never get the same entry." },
        { line: 17, text: "No fields change: the strategy is stateless, so all gates share one instance safely." },
      ],
    },
    {
      classId: 'lot',
      code: `public class ParkingLot {
  private final List<ParkingFloor> floors;
  private final SpotAllocationStrategy allocator;
  private final Map<String, Ticket> active = new ConcurrentHashMap<>();

  public ParkingLot(List<ParkingFloor> floors, SpotAllocationStrategy allocator) {
    this.floors = List.copyOf(floors); this.allocator = allocator;
  }

  public Ticket park(Vehicle v) {
    while (true) {
      ParkingSpot spot = allocator.findSpot(floors, v.type())
          .orElseThrow(() -> new LotFullException(v.type()));
      if (spot.tryAssign(v)) {
        Ticket t = new Ticket(UUID.randomUUID().toString(), v, spot, Instant.now());
        active.put(t.id(), t);
        return t;
      }
    }
  }

  public Ticket getTicket(String id) {
    return Optional.ofNullable(active.get(id)).orElseThrow(() -> new UnknownTicket(id));
  }

  public void release(Ticket t) {
    if (active.remove(t.id()) == null) return;
    ParkingSpot s = t.spot();
    s.release();
    floors.get(s.level()).freeSpots(s.type()).offer(s);
  }
}`,
      notes: [
        { line: 4, text: "Park and exit run on different gate threads, so a `ConcurrentHashMap`." },
        { line: 14, text: "The spot is the final judge. A stale free-list entry fails here and the loop asks again." },
        { line: 27, text: "`remove` returns null for the second caller, so a double release is a no-op." },
      ],
    },
    {
      classId: 'ticket',
      code: `public final class Ticket {
  private final String id;
  private final Vehicle vehicle;
  private final ParkingSpot spot;
  private final Instant entryTime;
  private final AtomicReference<TicketStatus> status =
      new AtomicReference<>(TicketStatus.ACTIVE);

  public Ticket(String id, Vehicle vehicle, ParkingSpot spot, Instant entryTime) {
    this.id = id; this.vehicle = vehicle; this.spot = spot; this.entryTime = entryTime;
  }

  public boolean startPaying() {
    return status.compareAndSet(TicketStatus.ACTIVE, TicketStatus.PAYING);
  }

  public void markPaid() { status.set(TicketStatus.PAID); }

  public void paymentFailed() {
    status.compareAndSet(TicketStatus.PAYING, TicketStatus.ACTIVE);
  }

  public String id() { return id; }
  public Vehicle vehicle() { return vehicle; }
  public ParkingSpot spot() { return spot; }
  public Instant entryTime() { return entryTime; }
}`,
      notes: [
        { line: 6, text: "Status is the only mutable part. Everything else is fixed at entry." },
        { line: 14, text: "A double scan at exit: only the first call gets true and goes on to charge." },
        { line: 20, text: "A declined card puts the ticket back to ACTIVE, so the driver can try again." },
      ],
    },
    {
      classId: 'exit',
      code: `@Component
public class ExitGate {
  private final ParkingLot lot;
  private final PricingStrategy pricing;
  private final PaymentProcessor payments;

  public ExitGate(ParkingLot lot, PricingStrategy pricing, PaymentProcessor payments) {
    this.lot = lot; this.pricing = pricing; this.payments = payments;
  }

  public Receipt processExit(String ticketId, PayMethod method) {
    Ticket t = lot.getTicket(ticketId);
    if (!t.startPaying()) throw new TicketInUseException(ticketId);
    try {
      Money fee = pricing.price(t, Instant.now());
      Receipt receipt = payments.charge(fee, method);
      t.markPaid();
      lot.release(t);
      return receipt;
    } catch (PaymentDeclinedException e) {
      t.paymentFailed();
      throw e;
    }
  }
}`,
      notes: [
        { line: 5, text: "Three interfaces, no concrete classes. Tests pass fakes for all three." },
        { line: 13, text: "Guard first: a second scan of the same ticket stops here, before any money moves." },
        { line: 18, text: "The spot is freed only after the charge succeeds." },
      ],
    },
    {
      classId: 'hourly',
      code: `public class HourlyPricing implements PricingStrategy {
  private final Map<VehicleType, Money> ratePerHour;
  private final Money dailyCap;

  public HourlyPricing(Map<VehicleType, Money> ratePerHour, Money dailyCap) {
    this.ratePerHour = Map.copyOf(ratePerHour);
    this.dailyCap = dailyCap;
  }

  @Override
  public Money price(Ticket t, Instant exit) {
    long minutes = Duration.between(t.entryTime(), exit).toMinutes();
    long hours = Math.max(1, (minutes + 59) / 60);
    Money rate = ratePerHour.get(t.vehicle().type());
    Money fullDays = dailyCap.times(hours / 24);
    Money lastDay = rate.times(hours % 24).min(dailyCap);
    return fullDays.plus(lastDay);
  }
}`,
      notes: [
        { line: 6, text: "Rates are data from config. Changing a number needs no deploy." },
        { line: 13, text: "Round up to whole hours, with a one-hour minimum." },
        { line: 16, text: "Each 24-hour block costs at most the daily cap." },
      ],
    },
  ],
  seq: [
    {
      title: 'A car enters at gate A',
      actors: [
        { id: 'entry', label: ':EntryGate' },
        { id: 'lot', label: ':ParkingLot' },
        { id: 'nearest', label: ':NearestFirstStrategy' },
        { id: 'floor', label: ':ParkingFloor' },
        { id: 'spot', label: 'C-12 :ParkingSpot' },
      ],
      steps: [
        { from: 'entry', to: 'lot', call: 'park(car)', say: "The gate hands the car to the lot. It does nothing else.", codeOf: 'lot', line: 10 },
        { from: 'lot', to: 'nearest', call: 'findSpot(floors, CAR)', say: "The lot asks the plugged-in policy for a spot.", codeOf: 'lot', line: 12 },
        { from: 'nearest', to: 'floor', call: 'freeSpots(COMPACT).poll()', say: "The policy takes the first free compact spot on the ground floor.", codeOf: 'nearest', line: 13 },
        { from: 'floor', to: 'nearest', call: 'C-12', ret: true, say: "The floor's queue hands out C-12. No other gate can get this entry.", codeOf: 'nearest', line: 14 },
        { from: 'nearest', to: 'lot', call: 'Optional[C-12]', ret: true, say: "The policy returns the spot to the lot.", codeOf: 'nearest', line: 14 },
        { from: 'lot', to: 'spot', call: 'tryAssign(car)', say: "The lot asks the spot to claim itself for this car.", codeOf: 'lot', line: 14 },
        { from: 'spot', to: 'lot', call: 'true', ret: true, say: "The atomic compare-and-set succeeds, so the spot is now taken.", codeOf: 'spot', line: 12 },
        { from: 'lot', to: 'lot', call: 'active.put(id, ticket)', say: "The lot creates a ticket and indexes it so any exit gate can find it.", codeOf: 'lot', line: 16 },
        { from: 'lot', to: 'entry', call: 'Ticket', ret: true, say: "The ticket goes back to the gate, which prints it.", codeOf: 'lot', line: 17 },
      ],
    },
    {
      title: 'The car exits and pays',
      actors: [
        { id: 'exit', label: ':ExitGate' },
        { id: 'lot', label: ':ParkingLot' },
        { id: 'ticket', label: ':Ticket' },
        { id: 'hourly', label: ':HourlyPricing' },
        { id: 'payment', label: ':PaymentProcessor' },
      ],
      steps: [
        { from: 'exit', to: 'lot', call: 'getTicket(id)', say: "The exit gate looks up the scanned ticket.", codeOf: 'exit', line: 12 },
        { from: 'exit', to: 'ticket', call: 'startPaying()', say: "The ticket moves from ACTIVE to PAYING. A second scan would fail here.", codeOf: 'ticket', line: 14 },
        { from: 'exit', to: 'hourly', call: 'price(ticket, now)', say: "The pricing rule works out the fee from the stay and the vehicle type.", codeOf: 'hourly', line: 11 },
        { from: 'hourly', to: 'exit', call: 'Money', ret: true, say: "It returns the fee, capped per day.", codeOf: 'hourly', line: 17 },
        { from: 'exit', to: 'payment', call: 'charge(fee, CARD)', say: "The gate charges through the payment interface. It does not know which provider runs.", codeOf: 'exit', line: 16 },
        { from: 'exit', to: 'ticket', call: 'markPaid()', say: "The ticket is marked PAID.", codeOf: 'exit', line: 17 },
        { from: 'exit', to: 'lot', call: 'release(ticket)', say: "Only now is the spot freed and put back on its floor's queue.", codeOf: 'lot', line: 30 },
      ],
    },
  ],
  responsibilities: {
    id: 'pl-resp',
    prompt: "Drag each responsibility to the class that should own it.",
    buckets: [
      { id: 'lot', label: 'ParkingLot', sub: 'root: state and tickets' },
      { id: 'spot', label: 'ParkingSpot', sub: 'one spot' },
      { id: 'nearest', label: 'NearestFirstStrategy', sub: 'allocation policy' },
      { id: 'exit', label: 'ExitGate', sub: 'checkout flow' },
      { id: 'hourly', label: 'HourlyPricing', sub: 'pricing rule' },
    ],
    items: [
      { id: 'r1', text: "Decides which free spot a car should get", bucket: 'nearest', why: "Choosing is the policy. Keeping it out of the lot is what makes it swappable." },
      { id: 'r2', text: "Makes sure two gates never put two cars in one spot", bucket: 'spot', why: "Atomicity belongs where the contended state lives: the spot's occupant field." },
      { id: 'r3', text: "Keeps the index of active tickets by id", bucket: 'lot', why: "The root keeps tickets and spot state consistent; any exit gate looks tickets up through it." },
      { id: 'r4', text: "Rounds the stay up to hours and applies the daily cap", bucket: 'hourly', why: "A pricing rule. It changes for business reasons, not for allocation or payment reasons." },
      { id: 'r5', text: "Charges first, then frees the spot", bucket: 'exit', why: "Ordering the steps of checkout is use-case orchestration, so it sits in the exit flow." },
      { id: 'r6', text: "Retries with another spot when the claim fails", bucket: 'lot', why: "The lot drives the park loop. The strategy only suggests; the spot only says yes or no." },
      { id: 'r7', text: "Knows whether a truck can use a compact spot", bucket: 'spot', why: "`fits` is a hard rule about this spot's size, checked inside `tryAssign`." },
      { id: 'r8', text: "Prefers ground-floor spots", bucket: 'nearest', why: "Floor order is exactly what the \"nearest first\" policy means. Another policy may differ." },
    ],
  },
  codeReview: [
    {
      id: 'pl-cr-race',
      q: "Two entry gates call this at the same moment. What is the bug?",
      code: `public Ticket park(Vehicle v) {
  for (ParkingFloor f : floors) {
    for (ParkingSpot s : f.spots()) {
      if (s.getOccupant() == null && s.fits(v.type())) {
        s.setOccupant(v);
        return newTicket(v, s);
      }
    }
  }
  throw new LotFullException(v.type());
}`,
      options: [
        'Nothing: each gate runs on its own thread with its own loop, so they never share a spot',
        "Check-then-act: both gates can see the spot free on line 4 and both set it on line 5",
        'The nested loop is O(n) per car, which is slow at peak, but the logic itself is correct',
        'It should check for a full lot before the loop; otherwise both gates can throw at once',
      ],
      answer: 1,
      why: "Separate threads share the same spot objects. The check and the set are two steps, so both gates can pass the check. Make the claim one atomic step (`compareAndSet(null, v)`) and retry on false. The full scan is also O(n), but slowness is not the bug.",
    },
    {
      id: 'pl-cr-release-first',
      q: "This exit code passes all happy-path tests. What goes wrong in production?",
      code: `public Receipt processExit(String ticketId, PayMethod m) {
  Ticket t = lot.getTicket(ticketId);
  lot.release(t);
  Money fee = pricing.price(t, Instant.now());
  return payments.charge(fee, m);
}`,
      options: [
        'Pricing runs after release, so the fee uses the release time instead of the real exit time',
        "The spot is freed before payment, and nothing stops a double scan from charging twice",
        '`release` is public, so another gate can free this spot while the car is still parked',
        'Instant is UTC, so fees are wrong around daylight saving; it should use LocalDateTime',
      ],
      answer: 1,
      why: "If the card is declined, the spot is already given away and the car has no valid ticket. A second scan also charges again, because no status guards the flow. Move the ticket ACTIVE to PAYING with CAS first, charge, then release.",
    },
    {
      id: 'pl-cr-static-map',
      q: "A teammate adds this to make tickets reachable from both gates. What is the best review comment?",
      code: `public class TicketStore {
  public static final Map<String, Ticket> TICKETS = new HashMap<>();
}`,
      options: [
        'Make the map `private` and add a synchronized getter so gates cannot replace it',
        'A static HashMap shared by gate threads races and leaks state across tests; keep a ConcurrentHashMap inside ParkingLot',
        'Use `Hashtable` instead: it is synchronized, so both gates can read and write tickets safely',
        'Wrap it in `Collections.synchronizedMap` and keep it static so every gate sees the same tickets',
      ],
      answer: 1,
      why: "A getter still exposes the same unsafe global map. `Hashtable` fixes the race but keeps the global state that blocks a second lot and test isolation. The lot already owns tickets, so the index belongs there.",
    },
  ],
};

export default x;
