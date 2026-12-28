import type { ProblemExtra } from '../../types';

const x: ProblemExtra = {
  id: 'cab-booking',
  plain:
    "A rider's request is matched to free drivers found in a grid of map cells near the pickup. The service reserves one driver with a compare-and-set that only one request can win, and offers the ride for 15 seconds. Accept and timeout both try to change that same reservation, so exactly one of them wins. The trip then follows a strict state machine, and the fare is a base rule wrapped by surge.",
  terms: [
    { term: 'CAS (compare-and-set)', means: "Change a value only if it still equals what you read. If another thread changed it first, you fail and move on." },
    { term: 'Lease', means: "A reservation with an expiry time. If nobody confirms it in time, it lapses on its own." },
    { term: 'Geo grid', means: "The map cut into small cells (geohash squares or H3 hexagons). Finding nearby drivers means reading a few cells." },
    { term: 'Decorator', means: "A class that wraps another with the same interface and adds a step, like multiplying the fare by surge." },
  ],
  framework: {
    functional: [
      "A rider requests a ride with pickup, drop and vehicle type.",
      "The ride is offered to the best nearby free driver. If they do not accept in 15 seconds, the next driver gets it.",
      "Drivers send their location every few seconds.",
      "A trip goes assigned, arrived, in progress, completed, or cancelled. Both apps see each change.",
      "The fare is base + distance + time for the vehicle type, multiplied by surge.",
    ],
    nonFunctional: [
      "A driver is never on two trips at once, even at peak load.",
      "Thousands of requests per minute per city. Finding candidates takes milliseconds.",
      "Matching and pricing rules change per city without editing dispatch code.",
    ],
    outOfScope: [
      "Payments, maps and routing. ETAs come from a separate routing service.",
      "Shared rides (pool) and scheduled rides. They are extensions for later.",
      "Running many cities: we assume one dispatcher owns each city's drivers.",
    ],
    nouns: [
      { noun: 'Rider', becomes: 'class', classId: 'rider', why: "Identity and profile. It holds no trip state, so it is never contended." },
      { noun: 'Ride request', becomes: 'class', classId: 'request', why: "Exists before any driver accepts. Offers and timeouts key on its id." },
      { noun: 'Driver', becomes: 'class', classId: 'driver', why: "The contended object. It guards its own availability with a CAS." },
      { noun: 'Mini / sedan / SUV', becomes: 'field', why: "A `type` enum value on `Vehicle`. Types differ only in data, so no subclasses." },
      { noun: 'Pickup and drop', becomes: 'field', why: "`Location` values on the request. They have no behaviour of their own." },
      { noun: 'Nearby drivers', becomes: 'class', classId: 'index', why: "A spatial lookup with constant updates. It deserves its own structure." },
      { noun: 'First suitable driver', becomes: 'class', classId: 'matching', why: "Ranking is a policy that changes per city, so it is a strategy." },
      { noun: 'Trip', becomes: 'class', classId: 'trip', why: "Created on accept. It has an id, a driver and a lifecycle." },
      { noun: 'Assigned, arrived, ...', becomes: 'enum', classId: 'status', why: "Fixed states plus a table of allowed moves." },
      { noun: 'Fare', becomes: 'class', classId: 'fare', why: "Pricing rules change often, so they sit behind one interface." },
      { noun: 'Surge', becomes: 'class', classId: 'surge', why: "A rule applied on top of any base fare: a decorator." },
      { noun: 'Both apps see each change', becomes: 'class', classId: 'notifier', why: "Many listeners react to trip events. The trip flow should not know them." },
      { noun: 'Every few seconds', becomes: 'skip', why: "A client timing detail. The server just accepts each update." },
      { noun: 'Demand is high', becomes: 'skip', why: "Measuring demand belongs to a pricing service. We only store the multiplier it gives." },
    ],
    patterns: [
      { pattern: 'Strategy', classIds: ['matching', 'nearest', 'fare', 'metered'], why: "Ranking and pricing vary per city. Each rule is one class behind an interface." },
      { pattern: 'Decorator', classIds: ['surge', 'fare'], why: "Surge wraps any fare rule. Promos and tolls stack the same way." },
      { pattern: 'Observer', classIds: ['notifier'], why: "Trip events go to rider app, driver app, SMS and analytics without the flow knowing them." },
      { pattern: 'State machine with CAS', classIds: ['trip', 'status', 'driver'], why: "A table says which moves are legal. A compare-and-set makes racing moves fail cleanly." },
    ],
    api: [
      { sig: 'void requestRide(RideRequest r)', does: "Finds candidates, reserves the first free one and sends the offer. A repeated request id is ignored." },
      { sig: 'Trip accept(String driverId, UUID reqId)', does: "Confirms the driver's reservation and creates the trip. Fails if the offer already timed out." },
      { sig: 'Money complete(String tripId, double km, long mins)', does: "Moves the trip to COMPLETED, prices it and frees the driver." },
      { sig: 'void onLocation(String driverId, Location at)', does: "Moves the driver in the location index. Called every few seconds per driver." },
    ],
  },
  code: [
    {
      classId: 'driver',
      code: `public class Driver {
  private final String id;
  private final Vehicle vehicle;
  private final double rating;
  private volatile Location location;                // written every few seconds
  private final AtomicReference<DriverState> state = new AtomicReference<>(OFFLINE);

  public boolean tryReserve(UUID reqId, Duration ttl) {
    DriverState lease = DriverState.reserved(reqId, Instant.now().plus(ttl));
    return state.compareAndSet(AVAILABLE, lease);     // only one request can win
  }
  public boolean confirm(UUID reqId) { return leaveReservation(reqId, ON_TRIP); }
  public boolean expire(UUID reqId) { return leaveReservation(reqId, AVAILABLE); }
  public void release() { state.compareAndSet(ON_TRIP, AVAILABLE); }
  public void goOnline() { state.compareAndSet(OFFLINE, AVAILABLE); }
  public boolean isAvailable() { return state.get() == AVAILABLE; }
  private boolean leaveReservation(UUID reqId, DriverState next) {
    DriverState now = state.get();
    return now.isReservedFor(reqId) && state.compareAndSet(now, next);
  }
}

public record DriverState(Kind kind, UUID reqId, Instant expiresAt) {
  enum Kind { OFFLINE, AVAILABLE, RESERVED, ON_TRIP }
  static final DriverState OFFLINE = new DriverState(Kind.OFFLINE, null, null);
  static final DriverState AVAILABLE = new DriverState(Kind.AVAILABLE, null, null);
  static final DriverState ON_TRIP = new DriverState(Kind.ON_TRIP, null, null);
  static DriverState reserved(UUID reqId, Instant until) {
    return new DriverState(Kind.RESERVED, reqId, until);
  }
  boolean isReservedFor(UUID r) { return kind == Kind.RESERVED && r.equals(reqId); }
}`,
      notes: [
        { line: 10, text: "Two requests can race for this driver. The CAS lets exactly one move it from AVAILABLE." },
        { line: 19, text: "Accept and timeout both CAS from the same reservation object, so only one of them wins." },
        { line: 25, text: "`AtomicReference` compares by reference (==), so the simple states are shared constants." },
        { line: 31, text: "The request id is the token. A late accept for an old request finds a different state and fails." },
      ],
    },
    {
      classId: 'service',
      code: `@Service @RequiredArgsConstructor
public class TripService {
  private final Map<String, Trip> trips = new ConcurrentHashMap<>();
  private final Map<UUID, RideRequest> open = new ConcurrentHashMap<>();
  private final DriverMatchingStrategy matcher;
  private final DriverRepository drivers;
  private final SurgeMeter surge;
  private final NotificationService notifier;
  private final ScheduledExecutorService timers;

  public void requestRide(RideRequest r) {
    if (open.putIfAbsent(r.id(), r) == null) offerNext(r);   // a double tap is ignored
  }
  private void offerNext(RideRequest r) {
    for (Driver d : matcher.candidates(r)) {
      if (!d.tryReserve(r.id(), Duration.ofSeconds(15))) continue;   // taken: next one
      notifier.offer(d, r);
      timers.schedule(() -> { if (d.expire(r.id())) offerNext(r); }, 15, SECONDS);
      return;
    }
    timers.schedule(() -> offerNext(r), 5, SECONDS);        // nobody free: try again soon
  }
  public Trip accept(String driverId, UUID reqId) {
    Driver d = drivers.byId(driverId);
    if (!d.confirm(reqId)) throw new OfferExpiredException(reqId);   // the timeout won
    RideRequest r = open.remove(reqId);
    Trip t = new Trip(r, d, surge.multiplierAt(r.pickup()));
    trips.put(t.id(), t);
    notifier.publish(t, TripEvent.ASSIGNED);
    return t;
  }
}`,
      notes: [
        { line: 12, text: "The request id is an idempotency key: a second tap on \"Book\" does nothing." },
        { line: 16, text: "Candidates are only hints. The reservation CAS is the real check, so losing it just means trying the next one." },
        { line: 18, text: "The timer is another thread racing the driver. It frees the driver only if the reservation is still there." },
        { line: 27, text: "Surge is read once and stored on the trip, so the rider pays what they were shown." },
      ],
    },
    {
      classId: 'nearest',
      code: `@RequiredArgsConstructor
public class NearestDriverStrategy implements DriverMatchingStrategy {
  private static final int MAX = 5;
  private final LocationIndex index;
  private final double radiusKm;

  public List<Driver> candidates(RideRequest r) {
    List<Driver> near = index.nearby(r.pickup(), radiusKm);
    if (near.isEmpty()) near = index.nearby(r.pickup(), radiusKm * 2);   // widen once
    return near.stream()
        .filter(Driver::isAvailable)                 // a hint: may change a moment later
        .filter(d -> d.vehicle().type().canServe(r.type()))   // an SUV can take a sedan ride
        .sorted(Comparator.comparingDouble(d -> d.location().distanceKm(r.pickup())))
        .limit(MAX)
        .toList();
  }
}

/** Prefers good drivers who are only a little farther away. Rolled out per city. */
@RequiredArgsConstructor
public class RatingWeightedStrategy implements DriverMatchingStrategy {
  private final NearestDriverStrategy nearest;
  private final double weight;                       // 0.1: each missing star adds 10%

  public List<Driver> candidates(RideRequest r) {
    return nearest.candidates(r).stream()
        .sorted(Comparator.comparingDouble(d ->
            d.location().distanceKm(r.pickup()) * (1 + weight * (5 - d.rating()))))
        .toList();
  }
}`,
      notes: [
        { line: 7, text: "Returns a ranked list, not one driver. The top one may be reserved by another request a moment later." },
        { line: 11, text: "Filtering on availability is cheap and removes most losers early. It is not the guarantee." },
        { line: 13, text: "Straight-line distance. An ETA strategy would call a routing service for the top few." },
        { line: 21, text: "A new ranking is a new class. `TripService` does not change." },
      ],
    },
    {
      classId: 'index',
      code: `public interface LocationIndex {
  void update(Driver d, Location at);
  List<Driver> nearby(Location at, double km);
  void remove(Driver d);
}

public class H3LocationIndex implements LocationIndex {
  private static final int RES = 8;                  // hexagons about 0.8 km apart
  private static final double CELL_KM = 0.8;
  private final H3Core h3;
  private final Map<Long, Set<Driver>> cells = new ConcurrentHashMap<>();
  private final Map<Driver, Long> cellOf = new ConcurrentHashMap<>();

  public void update(Driver d, Location at) {
    d.moveTo(at);
    long next = h3.latLngToCell(at.lat(), at.lng(), RES);
    Long prev = cellOf.put(d, next);
    if (prev != null && prev == next) return;        // most updates stop here
    cells.computeIfAbsent(next, c -> ConcurrentHashMap.newKeySet()).add(d);
    if (prev != null) cells.getOrDefault(prev, Set.of()).remove(d);
  }

  public List<Driver> nearby(Location at, double km) {
    long center = h3.latLngToCell(at.lat(), at.lng(), RES);
    Set<Driver> out = new LinkedHashSet<>();
    for (long cell : h3.gridDisk(center, (int) Math.ceil(km / CELL_KM))) {
      out.addAll(cells.getOrDefault(cell, Set.of()));
    }
    return List.copyOf(out);
  }
  // remove(d): cellOf.remove(d), then remove d from that cell's set.
}`,
      notes: [
        { line: 11, text: "One concurrent set per cell. Updates and queries touch a few cells, never the whole city." },
        { line: 18, text: "A driver usually stays in the same cell between updates, so most updates cost one map write." },
        { line: 19, text: "Add to the new cell before removing from the old. For a moment the driver is in both, never in neither." },
        { line: 26, text: "The pickup cell plus rings of neighbours. A duplicate or stale driver is harmless: the reservation CAS decides." },
      ],
    },
    {
      classId: 'trip',
      code: `public class Trip {
  private final String id = UUID.randomUUID().toString();
  private final RideRequest request;
  private final Driver driver;
  private final BigDecimal surge;                    // locked in at booking
  private final AtomicReference<TripStatus> status =
      new AtomicReference<>(TripStatus.DRIVER_ASSIGNED);

  public Trip(RideRequest request, Driver driver, BigDecimal surge) {
    this.request = request; this.driver = driver; this.surge = surge;
  }

  /** True only for the caller whose move won. Others see the new status and refresh. */
  public boolean transition(TripStatus from, TripStatus to) {
    if (!from.canMoveTo(to)) throw new IllegalStateException(from + " -> " + to);
    return status.compareAndSet(from, to);
  }

  public TripStatus status() { return status.get(); }
}

// Rider taps Cancel while the driver taps Start. Both read ARRIVED:
//   trip.transition(ARRIVED, CANCELLED)    -> true
//   trip.transition(ARRIVED, IN_PROGRESS)  -> false: the app shows "trip cancelled"`,
      notes: [
        { line: 5, text: "The multiplier shown at booking is stored here. Surge dropping mid-ride does not change the price." },
        { line: 15, text: "Illegal moves, like COMPLETED back to IN_PROGRESS, fail in one place." },
        { line: 16, text: "Racing moves from the same state: exactly one CAS succeeds. A duplicate \"end trip\" tap fails harmlessly." },
      ],
    },
    {
      classId: 'status',
      code: `public enum TripStatus {
  DRIVER_ASSIGNED, ARRIVED, IN_PROGRESS, COMPLETED, CANCELLED;

  private static final Map<TripStatus, Set<TripStatus>> NEXT = new EnumMap<>(TripStatus.class);
  static {
    NEXT.put(DRIVER_ASSIGNED, EnumSet.of(ARRIVED, CANCELLED));
    NEXT.put(ARRIVED, EnumSet.of(IN_PROGRESS, CANCELLED));     // cancelling now costs a fee
    NEXT.put(IN_PROGRESS, EnumSet.of(COMPLETED));                // no cancel once moving
    NEXT.put(COMPLETED, EnumSet.noneOf(TripStatus.class));
    NEXT.put(CANCELLED, EnumSet.noneOf(TripStatus.class));
  }

  public boolean canMoveTo(TripStatus next) { return NEXT.get(this).contains(next); }
}`,
      notes: [
        { line: 4, text: "The whole lifecycle as data. One glance shows every legal move." },
        { line: 8, text: "Once the ride has started, it can only complete." },
        { line: 13, text: "States only gate moves, so an enum table is enough. State classes would pay off if each state had rich behaviour." },
      ],
    },
    {
      classId: 'metered',
      code: `public interface FareStrategy {
  Money price(Trip t, double km, long mins);
}

public record RateCard(Money base, Money perKm, Money perMin, Money minimum) { }

@RequiredArgsConstructor
public class MeteredFare implements FareStrategy {
  private final Map<VehicleType, RateCard> rates;    // data: a city changes numbers, no deploy

  public Money price(Trip t, double km, long mins) {
    RateCard c = rates.get(t.request().type());
    Money fare = c.base()
        .plus(c.perKm().times(BigDecimal.valueOf(km)))
        .plus(c.perMin().times(BigDecimal.valueOf(mins)));
    return fare.max(c.minimum());
  }
}`,
      notes: [
        { line: 2, text: "One method for every pricing rule, so rules can wrap each other." },
        { line: 9, text: "Rates are data, not code. Changing the per-km price is a config change." },
        { line: 16, text: "A short ride still pays the minimum fare." },
      ],
    },
    {
      classId: 'surge',
      code: `@RequiredArgsConstructor
public class SurgeFare implements FareStrategy {
  private final FareStrategy inner;                  // any rule: metered, flat, airport

  public Money price(Trip t, double km, long mins) {
    Money base = inner.price(t, km, mins);
    return base.times(t.surge());                    // the multiplier the rider was shown
  }
}

@Configuration
class FareConfig {
  @Bean
  FareStrategy fares(Map<VehicleType, RateCard> rates) {
    // The order is a business rule: here the promo applies after surge.
    return new PromoFare(new SurgeFare(new MeteredFare(rates)));
  }
}`,
      notes: [
        { line: 2, text: "It is a `FareStrategy` and also holds one. That is the Decorator shape." },
        { line: 7, text: "Reads the multiplier stored on the trip, not today's live surge." },
        { line: 16, text: "Rules stack by wrapping. `PromoFare` is another decorator just like this one." },
      ],
    },
  ],
  seq: [
    {
      title: 'Two riders want the same driver',
      actors: [
        { id: 'client', label: 'apps' },
        { id: 'service', label: ':TripService' },
        { id: 'nearest', label: ':NearestDriverStrategy' },
        { id: 'driver', label: 'D:Driver' },
        { id: 'notifier', label: ':NotificationService' },
      ],
      steps: [
        { from: 'client', to: 'service', call: 'requestRide(reqA)', say: 'Rider A books a sedan.', codeOf: 'service', line: 12 },
        { from: 'service', to: 'nearest', call: 'candidates(reqA)', say: 'The service asks for nearby free drivers, best first.', codeOf: 'service', line: 15 },
        { from: 'nearest', to: 'service', call: '[D, E, F]', ret: true, say: 'Driver D is the closest.', codeOf: 'nearest', line: 10 },
        { from: 'service', to: 'driver', call: 'tryReserve(reqA, 15s)', say: 'The service tries to reserve D for A.', codeOf: 'service', line: 16 },
        { from: 'driver', to: 'service', call: 'true', ret: true, say: 'The CAS moves D from AVAILABLE to RESERVED(reqA).', codeOf: 'driver', line: 10 },
        { from: 'client', to: 'service', call: 'requestRide(reqB)', say: 'At the same moment, rider B also gets D as the top candidate.', codeOf: 'service', line: 12 },
        { from: 'service', to: 'driver', call: 'tryReserve(reqB, 15s)', say: 'B tries to reserve D too.', codeOf: 'service', line: 16 },
        { from: 'driver', to: 'service', call: 'false', ret: true, say: 'D is no longer AVAILABLE, so the CAS fails. B moves on to driver E.', codeOf: 'driver', line: 10 },
        { from: 'service', to: 'notifier', call: 'offer(D, reqA)', say: "D's app shows A's ride, and a 15-second timer starts.", codeOf: 'service', line: 17 },
        { from: 'client', to: 'service', call: 'accept("D", reqA)', say: 'D taps Accept. The reservation becomes ON_TRIP and the trip is created.', codeOf: 'service', line: 25 },
      ],
    },
    {
      title: 'Accept arrives just after the timeout',
      actors: [
        { id: 'client', label: "D's app" },
        { id: 'service', label: ':TripService' },
        { id: 'driver', label: 'D:Driver' },
      ],
      steps: [
        { from: 'service', to: 'service', call: 'timer fires at 15.00 s', say: 'Nobody accepted in time, so the timer runs.', codeOf: 'service', line: 18 },
        { from: 'service', to: 'driver', call: 'expire(reqA)', say: 'The timer asks D to drop the reservation for A.', codeOf: 'driver', line: 13 },
        { from: 'driver', to: 'service', call: 'true', ret: true, say: 'D was still RESERVED(reqA), so the CAS moves D back to AVAILABLE.', codeOf: 'driver', line: 19 },
        { from: 'service', to: 'service', call: 'offerNext(reqA)', say: "A's request is offered to the next driver.", codeOf: 'service', line: 14 },
        { from: 'client', to: 'service', call: 'accept("D", reqA) at 15.01 s', say: 'D taps Accept a moment too late.', codeOf: 'service', line: 23 },
        { from: 'service', to: 'driver', call: 'confirm(reqA)', say: 'The service tries to confirm the old reservation.', codeOf: 'service', line: 25 },
        { from: 'driver', to: 'service', call: 'false', ret: true, say: 'D is not RESERVED(reqA) any more, so the CAS fails.', codeOf: 'driver', line: 19 },
        { from: 'service', to: 'client', call: 'OfferExpiredException', ret: true, say: 'The app shows "offer expired". No driver has two trips.', codeOf: 'service', line: 25 },
      ],
    },
  ],
  responsibilities: {
    id: 'cb-resp',
    prompt: 'Drag each responsibility to the class that should own it.',
    buckets: [
      { id: 'service', label: 'TripService', sub: 'dispatch use cases' },
      { id: 'driver', label: 'Driver', sub: 'its own availability' },
      { id: 'nearest', label: 'NearestDriverStrategy', sub: 'ranking' },
      { id: 'index', label: 'LocationIndex', sub: 'where drivers are' },
      { id: 'status', label: 'TripStatus', sub: 'legal moves' },
    ],
    items: [
      { id: 'r1', text: 'Ignores a second "Book" tap for the same request', bucket: 'service', why: "It owns the open requests map, keyed by request id." },
      { id: 'r2', text: 'Moves on to the next candidate when a reservation fails', bucket: 'service', why: "Looping over candidates is the dispatch use case." },
      { id: 'r3', text: 'Starts the 15-second timer for an offer', bucket: 'service', why: "The service sends the offer, so it schedules what happens if nobody answers." },
      { id: 'r4', text: 'Lets exactly one request move it from AVAILABLE to RESERVED', bucket: 'driver', why: "The contended object guards its own state with a CAS." },
      { id: 'r5', text: 'Rejects an accept that arrives after the timeout', bucket: 'driver', why: "Its reservation carries the request id, so it can tell a late accept from a valid one." },
      { id: 'r6', text: 'Orders nearby drivers by distance from the pickup', bucket: 'nearest', why: "Ranking is a policy. Another city can plug in a different strategy." },
      { id: 'r7', text: 'Skips drivers whose car is too small for the request', bucket: 'nearest', why: "Deciding who is a suitable candidate is part of matching." },
      { id: 'r8', text: 'Moves a driver to a new cell as they drive', bucket: 'index', why: "Only the index knows how positions map to cells." },
      { id: 'r9', text: 'Says COMPLETED can never go back to IN_PROGRESS', bucket: 'status', why: "The table of allowed moves lives in one place, on the enum." },
    ],
  },
  codeReview: [
    {
      id: 'cb-cr-check-then-act',
      q: 'At peak, some drivers get two trips at once. What is wrong with this reservation?',
      code: `public class Driver {
  private volatile DriverState state = AVAILABLE;

  public boolean tryReserve(UUID reqId, Duration ttl) {
    if (state == AVAILABLE) {
      state = DriverState.reserved(reqId, Instant.now().plus(ttl));
      return true;
    }
    return false;
  }
}`,
      options: [
        'Nothing: `volatile` makes the read and the write visible to every thread at once, so the second caller sees RESERVED',
        'Check-then-act: two threads can both see AVAILABLE before either writes, and both return true',
        'Instant.now() can jump back after an NTP sync, so a fresh lease looks expired and is reused',
        'The state object is replaced, not mutated, so a thread holding the old AVAILABLE object keeps using it',
      ],
      answer: 1,
      why: "`volatile` makes each read and write visible, but the check and the write are two steps. Another thread can slip in between. Use `compareAndSet(AVAILABLE, lease)`, which checks and writes as one atomic step.",
    },
    {
      id: 'cb-cr-no-token',
      q: 'The reservation is a simple flag. What can a late accept do?',
      code: `private final AtomicBoolean reserved = new AtomicBoolean();

public boolean tryReserve() { return reserved.compareAndSet(false, true); }
public void expire()        { reserved.set(false); }
public boolean confirm()    { return reserved.get(); }   // still reserved? accept`,
      options: [
        'Nothing: AtomicBoolean is atomic, so a late accept fails once expire() has reset the flag',
        'After the timeout, rider B reserves D. D\'s late accept for rider A sees true and succeeds, so D is booked twice',
        'expire() races with tryReserve(); making it a compareAndSet(true, false) instead of a plain set closes the double booking',
        'confirm() only reads the flag; it should throw when not reserved, so late accepts are rejected',
      ],
      answer: 1,
      why: "A boolean cannot tell whose reservation it is. Store the request id in the reservation and CAS from that exact value. Then a late accept for A finds RESERVED(reqB) and fails. Making `expire` a CAS alone does not fix it.",
    },
    {
      id: 'cb-cr-global-lock',
      q: 'To stop double-booking, this was added. Why does it fail in production?',
      code: `@Service
public class TripService {
  public synchronized void requestRide(RideRequest r) {
    for (Driver d : matcher.candidates(r)) {
      if (d.isAvailable()) {
        d.markReserved(r.id());
        notifier.offer(d, r);
        return;
      }
    }
  }
}`,
      options: [
        'synchronized is much slower than ReentrantLock under contention; switching locks fixes the timeouts',
        'One lock serialises every request in the city, slow matching included; and with two instances it prevents nothing',
        'The loop over candidates throws ConcurrentModificationException when drivers go offline mid-scan',
        'markReserved should come after notifier.offer, so a driver is only marked reserved once they have seen the trip',
      ],
      answer: 1,
      why: "A JVM lock only covers one process, and it serialises all requests at peak. Reserve per driver with a CAS, or with a conditional DB update or a Redis `SET NX PX` lease across instances.",
    },
  ],
};

export default x;
