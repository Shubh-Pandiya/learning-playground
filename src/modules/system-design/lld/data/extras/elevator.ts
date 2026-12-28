import type { ProblemExtra } from '../../types';

const x: ProblemExtra = {
  id: 'elevator',
  plain:
    "Hall buttons go to a dispatcher that picks one car; buttons inside a car go straight to that car. Each car keeps its stops in two sorted sets and serves them in LOOK order. A car's behaviour lives in state classes, so a door cannot open while moving. Each car has one thread that changes it; everyone else sends it commands.",
  terms: [
    { term: 'Hall call / car call', means: "A hall call is \"floor 7, going down\" from a landing. A car call is a floor pressed inside a car." },
    { term: 'LOOK', means: "Keep going in one direction while stops remain ahead, then turn around. No floor waits more than one sweep." },
    { term: 'State pattern', means: "One class per state. The car hands every event to its current state object and swaps that object on a transition." },
    { term: 'Thread confinement', means: "Only one thread ever changes an object. Others send it messages, so its fields need no locks." },
    { term: 'Snapshot', means: "An immutable copy of a car's floor, direction and load, published after each tick for other threads to read." },
  ],
  framework: {
    functional: [
      "Hall buttons call a car to go up or down; a car panel picks a destination.",
      "Each hall call is assigned to exactly one car by a replaceable policy.",
      "A car serves its stops in an efficient order, and no floor starves.",
      "Doors never open while moving, and an obstructed door reopens.",
      "Floor and in-car displays show position and direction live.",
    ],
    nonFunctional: [
      "Buttons fire from many threads; a car's state must never be corrupted.",
      "Dispatch policy is testable offline, without threads or hardware.",
      "New modes (maintenance, fire service) are added without editing every class.",
    ],
    outOfScope: [
      "Motor control and sensor drivers. `Door` and the tick hide the hardware.",
      "Destination kiosks and VIP cars (extensions).",
      "Standby controller failover.",
    ],
    nouns: [
      { noun: 'building', becomes: 'class', classId: 'system', why: "The facade panels call. It creates the cars and holds the dispatch policy." },
      { noun: 'elevator car', becomes: 'class', classId: 'car', why: "Owns its floor, direction, stops and state, and one thread that changes them." },
      { noun: 'hall button / car panel press', becomes: 'class', classId: 'request', why: "One immutable record. The two kinds differ in data and routing, not behaviour." },
      { noun: 'up / down', becomes: 'enum', classId: 'direction', why: "Shared by requests, cars and the stop queue. `NONE` means idle." },
      { noun: 'assignment policy', becomes: 'class', classId: 'dispatcher', why: "The brief says \"replaceable\", so it is an interface." },
      { noun: 'efficient order', becomes: 'class', classId: 'stops', why: "LOOK ordering needs its own data structure: two sorted sets." },
      { noun: 'door', becomes: 'class', classId: 'door', why: "Hides the hardware and reports an obstruction on close." },
      { noun: 'moving / doors open / idle', becomes: 'class', classId: 'state', why: "Behaviour depends on the state, so each state is a class." },
      { noun: 'display', becomes: 'class', classId: 'listener', why: "Displays react to car events. Observer, not polling." },
      { noun: 'floor', becomes: 'field', why: "An `int` on the car and on the request. Floors have no behaviour." },
      { noun: 'position', becomes: 'skip', why: "Same as the car's current floor. It shows up in the status snapshot." },
    ],
    patterns: [
      { pattern: 'Strategy', classIds: ['dispatcher', 'nearest'], why: "Nearest car, zoning and peak modes are swappable policies behind `select`." },
      { pattern: 'State', classIds: ['state', 'idle', 'moving', 'doors-open'], why: "Each state handles every event. Illegal actions are simply not implemented in that state." },
      { pattern: 'Observer', classIds: ['listener', 'display'], why: "The car pushes floor and state changes. It never knows who listens." },
      { pattern: 'Facade', classIds: ['system'], why: "Panels call one `submit` method. Routing and dispatch stay hidden." },
    ],
    api: [
      { sig: 'void ElevatorSystem.submit(Request r)', does: "Routes a car call to its car, or dispatches a hall call to the best car." },
      { sig: 'void ElevatorSystem.start()', does: "Starts one thread per car." },
      { sig: 'ElevatorCar Dispatcher.select(Request r, List<ElevatorCar> cars)', does: "Picks the car for a hall call, using status snapshots only." },
      { sig: 'void ElevatorCar.submit(Command c)', does: "Puts a command on the car's inbox. Safe from any thread." },
      { sig: 'CarStatus ElevatorCar.status()', does: "The latest immutable snapshot: floor, direction, accepts calls, pending stops." },
    ],
  },
  code: [
    {
      classId: 'system',
      code: `public class ElevatorSystem {
  private final List<ElevatorCar> cars;
  private final Dispatcher dispatcher;
  private final Set<HallCall> activeHallCalls = ConcurrentHashMap.newKeySet();
  private final ExecutorService carThreads;

  public ElevatorSystem(int carCount, Dispatcher dispatcher, List<ElevatorListener> ls) {
    this.cars = IntStream.range(0, carCount).mapToObj(i -> new ElevatorCar(i, ls)).toList();
    this.dispatcher = dispatcher;
    this.carThreads = Executors.newFixedThreadPool(carCount);
  }

  public void start() { cars.forEach(carThreads::execute); }

  public void submit(Request r) {
    if (r.source() == Source.CAR) {
      cars.get(r.carId()).submit(new AddStop(r.floor(), Direction.NONE));
      return;
    }
    if (!activeHallCalls.add(new HallCall(r.floor(), r.direction()))) return;
    ElevatorCar car = dispatcher.select(r, cars);
    car.submit(new AddStop(r.floor(), r.direction()));
  }
}`,
      notes: [
        { line: 8, text: "The system creates its cars: the composition in the diagram." },
        { line: 17, text: "A car call needs no decision. The passenger is already in that car." },
        { line: 20, text: "Five people pressing \"down\" on floor 7 dispatch once. The entry is cleared when a car serves it." },
        { line: 22, text: "The system never touches the car's fields. It only posts a command." },
      ],
    },
    {
      classId: 'nearest',
      code: `public class NearestCarDispatcher implements Dispatcher {
  private static final int REVERSE_PENALTY = 10;
  private static final int STOP_PENALTY = 1;

  public ElevatorCar select(Request r, List<ElevatorCar> cars) {
    return cars.stream()
        .filter(c -> c.status().acceptsHallCalls())
        .min(Comparator.comparingInt(c -> cost(c.status(), r)))
        .orElseThrow(() -> new NoCarAvailableException(r));
  }

  private int cost(CarStatus s, Request r) {
    int cost = Math.abs(s.floor() - r.floor()) + s.pendingStops() * STOP_PENALTY;
    if (s.direction() == Direction.NONE) return cost;
    boolean ahead = s.direction() == Direction.UP
        ? r.floor() >= s.floor() : r.floor() <= s.floor();
    if (!ahead || s.direction() != r.direction()) cost += REVERSE_PENALTY;
    return cost;
  }
}`,
      notes: [
        { line: 7, text: "A car in maintenance or fire mode says no here. The dispatcher never checks a mode by name." },
        { line: 8, text: "It reads snapshots only. A snapshot may be one tick old, which can make a choice slightly worse, never unsafe." },
        { line: 13, text: "Distance plus a small cost for every stop the car already has." },
        { line: 17, text: "A car moving away, or passing in the other direction, must turn around first. That costs extra." },
      ],
    },
    {
      classId: 'car',
      code: `public class ElevatorCar implements Runnable {
  private final int id;
  private final BlockingQueue<Command> inbox = new LinkedBlockingQueue<>();
  private final StopQueue stops = new StopQueue();
  private final List<ElevatorListener> listeners;
  private int floor;
  private Direction direction = Direction.NONE;
  private CarState state = IdleState.INSTANCE;
  private volatile CarStatus status;
  public void submit(Command c) { inbox.add(c); }
  public CarStatus status() { return status; }

  public void run() {
    while (!Thread.currentThread().isInterrupted()) {
      for (Command c; (c = inbox.poll()) != null; ) handle(c);
      state.onTick(this);
      status = new CarStatus(id, floor, direction, state.acceptsHallCalls(), stops.size());
      sleepOneTick();
    }
  }

  private void handle(Command c) {
    if (c instanceof AddStop a) {
      stops.add(a.floor(), a.directionFrom(floor));
      state.onStopAdded(this);
    } else if (c instanceof DoorButton) state.onDoorButton(this);
  }
  void setState(CarState s) {
    state = s;
    listeners.forEach(l -> l.onStateChanged(id, s.name()));
  }
}`,
      notes: [
        { line: 9, text: "The only field other threads read. A new immutable record each tick, so a reader never sees half an update." },
        { line: 10, text: "Any thread may call this. It only adds to a thread-safe queue." },
        { line: 15, text: "Only this thread changes floor, stops and state, so they need no locks." },
        { line: 28, text: "States call this and small helpers like `stops()`, `moveOneFloor()` and `openDoors()`. The constructor and those one-liners are not shown." },
      ],
    },
    {
      classId: 'stops',
      code: `public class StopQueue {
  private final TreeSet<Integer> up = new TreeSet<>();
  private final TreeSet<Integer> down = new TreeSet<>();

  public void add(int floor, Direction d) {
    (d == Direction.DOWN ? down : up).add(floor);
  }

  public OptionalInt next(int floor, Direction d) {
    Integer n = d == Direction.DOWN ? aheadDown(floor) : aheadUp(floor);
    if (n == null) n = d == Direction.DOWN ? aheadUp(floor) : aheadDown(floor);
    return n == null ? OptionalInt.empty() : OptionalInt.of(n);
  }

  private Integer aheadUp(int floor) {
    Integer n = up.ceiling(floor);
    if (n == null && !down.isEmpty() && down.last() > floor) n = down.last();
    return n;
  }

  private Integer aheadDown(int floor) {
    Integer n = down.floor(floor);
    if (n == null && !up.isEmpty() && up.first() < floor) n = up.first();
    return n;
  }

  public void remove(int floor) { up.remove(floor); down.remove(floor); }
  public boolean isEmpty() { return up.isEmpty() && down.isEmpty(); }
  public int size() { return up.size() + down.size(); }
}`,
      notes: [
        { line: 6, text: "A sorted set also ignores repeated presses of the same floor." },
        { line: 11, text: "Nothing left ahead, so turn around. This is the LOOK rule." },
        { line: 16, text: "`ceiling` is the nearest up stop at or above this floor, in O(log n)." },
        { line: 17, text: "No up stops ahead, but a down call higher up: go up to it, then turn." },
      ],
    },
    {
      classId: 'idle',
      code: `public final class IdleState implements CarState {
  public static final IdleState INSTANCE = new IdleState();

  public void onStopAdded(ElevatorCar car) {
    int target = car.stops().next(car.floor(), Direction.NONE).orElseThrow();
    if (target == car.floor()) {
      car.stops().remove(target);
      car.openDoors();
      return;
    }
    car.setDirection(target > car.floor() ? Direction.UP : Direction.DOWN);
    car.setState(MovingState.INSTANCE);
  }

  public void onDoorButton(ElevatorCar car) { car.openDoors(); }
  public void onTick(ElevatorCar car) { }
  public boolean acceptsHallCalls() { return true; }
}`,
      notes: [
        { line: 2, text: "Idle has no fields, so one shared instance serves every car." },
        { line: 6, text: "Called from the floor the car is parked at: just open the doors." },
        { line: 12, text: "The transition. From the next tick, `MovingState` handles every event." },
      ],
    },
    {
      classId: 'moving',
      code: `public final class MovingState implements CarState {
  public static final MovingState INSTANCE = new MovingState();

  public void onTick(ElevatorCar car) {
    OptionalInt next = car.stops().next(car.floor(), car.direction());
    if (next.isEmpty()) {
      car.setDirection(Direction.NONE);
      car.setState(IdleState.INSTANCE);
      return;
    }
    int target = next.getAsInt();
    if (target != car.floor()) {
      car.setDirection(target > car.floor() ? Direction.UP : Direction.DOWN);
      car.moveOneFloor();
    }
    if (car.floor() == target) {
      car.stops().remove(target);
      car.openDoors();
    }
  }

  public void onDoorButton(ElevatorCar car) { }
  public void onStopAdded(ElevatorCar car) { }
  public boolean acceptsHallCalls() { return true; }
}`,
      notes: [
        { line: 5, text: "Ask the stop queue for the next LOOK stop on every tick, so a new stop ahead is picked up." },
        { line: 14, text: "One floor per tick. `moveOneFloor` also tells listeners the new floor." },
        { line: 18, text: "Arrived: the car switches to a new `DoorsOpenState`." },
        { line: 22, text: "The door button does nothing here. Opening while moving is impossible by construction." },
      ],
    },
    {
      classId: 'doors-open',
      code: `public final class DoorsOpenState implements CarState {
  private static final int DWELL_TICKS = 3;
  private long openedAt;

  public DoorsOpenState(long now) { this.openedAt = now; }

  public void onTick(ElevatorCar car) {
    if (car.ticks() - openedAt < DWELL_TICKS) return;
    if (!car.door().close()) {
      openedAt = car.ticks();
      return;
    }
    boolean done = car.stops().isEmpty();
    if (done) car.setDirection(Direction.NONE);
    car.setState(done ? IdleState.INSTANCE : MovingState.INSTANCE);
  }

  public void onDoorButton(ElevatorCar car) { openedAt = car.ticks(); }
  public void onStopAdded(ElevatorCar car) { }
  public boolean acceptsHallCalls() { return true; }
}`,
      notes: [
        { line: 3, text: "This state has data, so the car creates a new instance at each stop. Only the car's thread touches it." },
        { line: 9, text: "`close()` returns false when something blocks the door. Stay open and wait another dwell." },
        { line: 15, text: "Leave for Moving or Idle depending on whether stops remain." },
        { line: 18, text: "Here the door button keeps the doors open longer." },
      ],
    },
  ],
  seq: [
    {
      title: 'Someone presses "down" on floor 7',
      actors: [
        { id: 'client', label: 'Hall panel' },
        { id: 'system', label: ':ElevatorSystem' },
        { id: 'nearest', label: ':NearestCarDispatcher' },
        { id: 'car', label: 'car 2 :ElevatorCar' },
        { id: 'stops', label: ':StopQueue' },
        { id: 'idle', label: ':IdleState' },
      ],
      steps: [
        { from: 'client', to: 'system', call: 'submit(hall(7, DOWN))', say: "The hall panel sends a request. This is the first press, so it is recorded as active.", codeOf: 'system', line: 20 },
        { from: 'system', to: 'nearest', call: 'select(r, cars)', say: "A hall call needs a decision, so the system asks the dispatcher.", codeOf: 'system', line: 21 },
        { from: 'nearest', to: 'car', call: 'status()', say: "The dispatcher reads each car's latest snapshot. It never locks a car.", codeOf: 'nearest', line: 8 },
        { from: 'nearest', to: 'system', call: 'car 2', ret: true, say: "Car 2 is idle on floor 4, so it has the lowest cost.", codeOf: 'nearest', line: 8 },
        { from: 'system', to: 'car', call: 'submit(AddStop(7, DOWN))', say: "The system posts a command to car 2's inbox and returns at once.", codeOf: 'car', line: 10 },
        { from: 'car', to: 'stops', call: 'add(7, DOWN)', say: "On its own thread, car 2 takes the command and adds the stop.", codeOf: 'car', line: 24 },
        { from: 'car', to: 'idle', call: 'onStopAdded(this)', say: "The car hands the event to its current state, Idle.", codeOf: 'car', line: 25 },
        { from: 'idle', to: 'car', call: 'setState(MOVING)', say: "Idle points the car up toward 7 and switches it to Moving.", codeOf: 'idle', line: 12 },
      ],
    },
    {
      title: 'Car 2 reaches floor 7',
      actors: [
        { id: 'car', label: 'car 2 :ElevatorCar' },
        { id: 'moving', label: ':MovingState' },
        { id: 'stops', label: ':StopQueue' },
        { id: 'doors-open', label: ':DoorsOpenState' },
      ],
      steps: [
        { from: 'car', to: 'moving', call: 'onTick(this)', say: "Every tick, the car's thread hands the tick to the current state.", codeOf: 'car', line: 16 },
        { from: 'moving', to: 'stops', call: 'next(6, UP)', say: "Moving asks for the next stop. The car is on floor 6, going up.", codeOf: 'moving', line: 5 },
        { from: 'stops', to: 'moving', call: '7', ret: true, say: "No up stops remain, but there is a down call above at 7. Go there, then turn.", codeOf: 'stops', line: 17 },
        { from: 'moving', to: 'car', call: 'moveOneFloor()', say: "The car moves to floor 7 and the displays are told.", codeOf: 'moving', line: 14 },
        { from: 'moving', to: 'stops', call: 'remove(7)', say: "This is the target, so the stop is removed.", codeOf: 'moving', line: 17 },
        { from: 'moving', to: 'car', call: 'openDoors()', say: "The doors open and the car switches to a new DoorsOpen state.", codeOf: 'moving', line: 18 },
        { from: 'car', to: 'doors-open', call: 'onTick(this)', say: "Three ticks later the dwell is over, and the door closes cleanly.", codeOf: 'doors-open', line: 9 },
        { from: 'doors-open', to: 'car', call: 'setState(IDLE)', say: "No stops are left, so the car becomes Idle with no direction.", codeOf: 'doors-open', line: 15 },
      ],
    },
  ],
  responsibilities: {
    id: 'el-resp',
    prompt: "Drag each responsibility to the class that should own it.",
    buckets: [
      { id: 'system', label: 'ElevatorSystem', sub: 'routing facade' },
      { id: 'nearest', label: 'NearestCarDispatcher', sub: 'which car' },
      { id: 'car', label: 'ElevatorCar', sub: 'one car, one thread' },
      { id: 'stops', label: 'StopQueue', sub: 'which stop next' },
      { id: 'moving', label: 'MovingState', sub: 'behaviour while moving' },
    ],
    items: [
      { id: 'r1', text: "Sends a car call straight to its car", bucket: 'system', why: "Routing by request kind is the facade's job. There is nothing to decide." },
      { id: 'r2', text: "Dispatches a repeated hall button press only once", bucket: 'system', why: "Only the entry point sees every press before any car does." },
      { id: 'r3', text: "Scores cars by distance, direction and pending stops", bucket: 'nearest', why: "That is the policy. Another dispatcher would score differently." },
      { id: 'r4', text: "Is the only thread that changes floor and stops", bucket: 'car', why: "The car owns its state and confines it to its own thread." },
      { id: 'r5', text: "Publishes an immutable status after each tick", bucket: 'car', why: "Only the owner thread can take a consistent snapshot of its own fields." },
      { id: 'r6', text: "Picks the next floor in LOOK order", bucket: 'stops', why: "Ordering is a data-structure question: sorted sets with `ceiling` and `floor`." },
      { id: 'r7', text: "Ignores repeated presses of the same floor", bucket: 'stops', why: "A sorted set stores each floor once, for free." },
      { id: 'r8', text: "Ignores the door button", bucket: 'moving', why: "In the State pattern, the illegal action is just an empty method in that state." },
      { id: 'r9', text: "Moves the car one floor per tick", bucket: 'moving', why: "Motion is what this state does on a tick. Idle and DoorsOpen do something else." },
    ],
  },
  codeReview: [
    {
      id: 'el-cr-thread-per-request',
      q: "To make requests independent, this code starts a thread per hall call. What goes wrong?",
      code: `public void submit(Request r) {
  ElevatorCar car = dispatcher.select(r, cars);
  new Thread(() -> {
    car.getStops().add(r.floor());
    while (car.getFloor() != r.floor()) car.moveOneFloor();
    car.getDoor().open();
  }).start();
}`,
      options: [
        'Nothing: each request has its own thread and its own target floor, so the calls cannot interfere with each other',
        'Several threads now drive one car: they race on the floor and the stops, and may open the door mid-move',
        'Only the cost of thread creation: at rush hour this spawns too many threads, so use a fixed pool',
        'select() should run inside the new thread so the choice uses the car\'s latest floor',
      ],
      answer: 1,
      why: "Two calls for car 2 mean two threads moving the same car toward different floors. Line 6 can open the door while the other thread runs line 5. A pool would not fix that. Give each car one thread and post commands to it.",
    },
    {
      id: 'el-cr-mode-ifs',
      q: "The car uses an enum and if-checks. A teammate now adds a `FIRE_SERVICE` mode. What is the design risk?",
      code: `public void onDoorButton() {
  if (state == State.MOVING) return;
  if (state == State.MAINTENANCE) return;
  door.open();
}

public void onTick() {
  if (state == State.MOVING) moveOneFloor();
  else if (state == State.DOORS_OPEN) closeAfterDwell();
}`,
      options: [
        'None: an enum is the safest way to model states, since the compiler checks every branch',
        "Every event method needs a new check; forgetting one (say, the door rule) is a safety bug",
        '`==` on enums compares references, so a mode loaded from config may not match; use `equals` instead',
        '`onTick` and `onDoorButton` are not synchronized, so a new mode adds a race on `state`',
      ],
      answer: 1,
      why: "Each mode's rules are spread over every method. A new mode must touch them all, and the compiler will not flag a missed one. With state classes, a new mode is one class that must implement every event. An enum is still fine when the machine is small and stable.",
    },
    {
      id: 'el-cr-dispatcher-writes',
      q: "This dispatcher adds the stop itself to save a step. What breaks?",
      code: `public ElevatorCar select(Request r, List<ElevatorCar> cars) {
  ElevatorCar best = nearest(r, cars);
  best.getStops().add(r.floor(), r.direction());
  return best;
}`,
      options: [
        'Nothing: it saves a method call, and the car picks up the new stop on its next tick',
        "A panel thread now writes the car's `TreeSet` while the car's thread reads it, breaking the one-writer rule",
        'The dispatcher should return the floor, not the car, so the caller decides which car to command',
        '`getStops()` returns a defensive copy, so the added stop is silently dropped and the car never stops at that floor',
      ],
      answer: 1,
      why: "`TreeSet` is not thread-safe. Line 3 runs on a panel thread while the car thread iterates the same set. A dispatcher should only choose; the system then posts a command to the car's inbox.",
    },
  ],
};

export default x;
