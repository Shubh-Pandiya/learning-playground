import type { ProblemExtra } from '../../types';

const x: ProblemExtra = {
  id: 'snake-ladder',
  plain:
    "Players take turns rolling dice and moving a token along numbered cells. Some cells start a snake or a ladder, which moves you to another cell. The game asks a dice object for the roll and a rule object where you land. Both are plug-ins, so tests can control them.",
  terms: [
    { term: 'Jump', means: "A snake or a ladder. Land on its start cell and you move to its end cell." },
    { term: 'Strategy', means: "An interface for one job, with one class per way of doing it. Here: rolling and the overshoot rule." },
    { term: 'Overshoot', means: "A roll that would take you past the last cell." },
    { term: 'Test seam', means: "A place where a test can swap in its own object, like fixed dice." },
  ],
  framework: {
    functional: [
      'Build a board of N cells with snakes and ladders.',
      'Players join, then take turns in a fixed order.',
      'A turn rolls the dice, moves the player and applies any jump.',
      'The first player to reach the last cell wins.',
      'Support several dice and crooked dice.',
      'Support different overshoot rules.',
    ],
    nonFunctional: [
      'Every turn can be reproduced in a test.',
      'Many games run at once without blocking each other.',
      'A bad board is rejected when it is built, not mid-game.',
    ],
    outOfScope: [
      'Drawing the board and animations.',
      'Accounts, lobbies and chat.',
    ],
    nouns: [
      { noun: 'game', becomes: 'class', classId: 'game', why: 'Runs the turn loop.' },
      { noun: 'board', becomes: 'class', classId: 'board', why: 'Holds the size and the jumps.' },
      { noun: 'snake / ladder', becomes: 'class', classId: 'jump', why: 'One record for both. Direction is data.' },
      { noun: 'player', becomes: 'class', classId: 'player', why: 'A name and a position.' },
      { noun: 'dice', becomes: 'class', classId: 'dice', why: 'Randomness behind an interface.' },
      { noun: 'house rule', becomes: 'class', classId: 'win-rule', why: 'Overshoot behaviour varies, so it is a Strategy.' },
      { noun: 'game status', becomes: 'enum', classId: 'state', why: 'Waiting, in progress or finished.' },
      { noun: 'cell', becomes: 'field', why: 'Just an int. A missing map key is a plain cell.' },
      { noun: 'position', becomes: 'field', why: 'An int on the player.' },
      { noun: 'turn order', becomes: 'field', why: 'A `Deque<Player>` on the game.' },
      { noun: 'token colour', becomes: 'skip', why: 'Display only. Out of scope.' },
    ],
    patterns: [
      { pattern: 'Strategy (dice)', classIds: ['dice', 'standard', 'crooked'], why: 'Dice variants and test dice plug in without editing `Game`.' },
      { pattern: 'Strategy (win rule)', classIds: ['win-rule', 'exact', 'bounce'], why: 'Each overshoot rule is one small class.' },
      { pattern: 'Value object', classIds: ['jump', 'turn-result'], why: 'Immutable records, safe to share and easy to assert on.' },
    ],
    api: [
      { sig: 'void join(Player p)', does: 'Adds a player while the game is waiting.' },
      { sig: 'void start()', does: 'Starts the game. Needs at least two players.' },
      { sig: 'TurnResult playTurn(Player p)', does: 'Plays one turn for the player at the front of the queue.' },
      { sig: 'Optional<Jump> jumpAt(int pos)', does: 'The snake or ladder starting at a cell, if any.' },
    ],
  },
  code: [
    {
      classId: 'game',
      code: `public class Game {
  private final Board board;
  private final Dice dice;
  private final WinRule rule;
  private final Deque<Player> turns = new ArrayDeque<>();
  private GameState state = GameState.WAITING;
  // The constructor (not shown) takes the board, dice and rule.

  public synchronized void join(Player p) {
    if (state != GameState.WAITING) throw new AlreadyStarted();
    turns.addLast(p);
  }

  public synchronized void start() {
    if (turns.size() < 2) throw new NotEnoughPlayers();
    state = GameState.IN_PROGRESS;
  }

  public synchronized TurnResult playTurn(Player p) {
    if (state != GameState.IN_PROGRESS) throw new NotInProgress(state);
    if (turns.peekFirst() != p) throw new NotYourTurn(p.name());
    int roll = dice.roll(), from = p.position();
    int landed = rule.nextPos(from, roll, board.last());
    Optional<Jump> jump = board.jumpAt(landed);
    int to = jump.map(Jump::to).orElse(landed);
    p.moveTo(to);
    turns.pollFirst();
    if (to == board.last()) state = GameState.FINISHED;
    else turns.addLast(p);
    return new TurnResult(p, roll, from, to, jump.orElse(null));
  }
}`,
      notes: [
        { line: 19, text: 'One lock per game. The check and the move are one unit' },
        { line: 23, text: 'The rule picks the landing cell first' },
        { line: 24, text: 'Then one jump lookup. The board forbids chains' },
        { line: 28, text: 'A winner is not added back to the queue' },
      ],
    },
    {
      classId: 'board',
      code: `public class Board {
  private final int size;
  private final Map<Integer, Jump> jumps = new HashMap<>();

  public Board(int size, List<Jump> list) {
    this.size = size;
    for (Jump j : list) {
      if (j.from() <= 1 || j.from() >= size || j.to() < 1 || j.to() > size)
        throw new IllegalArgumentException("jump off the board: " + j);
      if (jumps.putIfAbsent(j.from(), j) != null)
        throw new IllegalArgumentException("two jumps start at " + j.from());
    }
    for (Jump j : list)
      if (jumps.containsKey(j.to()))
        throw new IllegalArgumentException("jump ends on another jump: " + j);
  }

  public Optional<Jump> jumpAt(int pos) { return Optional.ofNullable(jumps.get(pos)); }
  public int last() { return size; }
}`,
      notes: [
        { line: 3, text: 'Only real jumps are stored. A missing key is a plain cell' },
        { line: 8, text: 'No jump on the first or last cell, or off the board' },
        { line: 14, text: 'No chains, so no cycles like 20 → 40 → 20' },
        { line: 18, text: 'One O(1) lookup per turn' },
      ],
    },
    {
      classId: 'jump',
      code: `public record Jump(int from, int to) {
  public Jump {
    if (from == to) throw new IllegalArgumentException("a jump must move");
  }

  public boolean isLadder() { return to > from; }
  public boolean isSnake() { return to < from; }
}`,
      notes: [
        { line: 1, text: 'One record for snakes and ladders' },
        { line: 6, text: 'Direction is data, so no subclasses' },
      ],
    },
    {
      classId: 'win-rule',
      code: `public interface WinRule {
  int nextPos(int pos, int roll, int last);
}

public class ExactWin implements WinRule {
  public int nextPos(int pos, int roll, int last) {
    int target = pos + roll;
    return target > last ? pos : target;
  }
}

public class BounceBack implements WinRule {
  public int nextPos(int pos, int roll, int last) {
    int target = pos + roll;
    return target > last ? last - (target - last) : target;
  }
}`,
      notes: [
        { line: 2, text: 'Pure function: easy to test with plain numbers' },
        { line: 8, text: 'Overshoot: stay where you are' },
        { line: 15, text: 'Overshoot by k: land k cells before the end' },
      ],
    },
    {
      classId: 'dice',
      code: `public interface Dice {
  int roll();
}

public class StandardDice implements Dice {
  private final int count;
  private final RandomGenerator rng;

  public StandardDice(int count, RandomGenerator rng) {
    if (count < 1) throw new IllegalArgumentException("need at least one die");
    this.count = count;
    this.rng = rng;
  }

  public int roll() {
    int sum = 0;
    for (int i = 0; i < count; i++) sum += rng.nextInt(1, 7);
    return sum;
  }
}

public class CrookedDice implements Dice {
  private final RandomGenerator rng;

  public CrookedDice(RandomGenerator rng) { this.rng = rng; }

  public int roll() { return 2 * rng.nextInt(1, 4); }
}`,
      notes: [
        { line: 1, text: 'The test seam: tests pass a scripted Dice' },
        { line: 9, text: 'The generator is passed in. A seed replays a game' },
        { line: 17, text: 'nextInt(1, 7) gives 1 to 6' },
        { line: 27, text: 'Only 2, 4 or 6' },
      ],
    },
    {
      classId: 'player',
      code: `public class Player {
  private final String name;
  private int position;

  public Player(String name) { this.name = name; }

  public String name() { return name; }
  public int position() { return position; }
  void moveTo(int pos) { position = pos; }
}`,
      notes: [
        { line: 3, text: 'Starts at 0, off the board' },
        { line: 9, text: 'Package-private: only the game moves a player' },
      ],
    },
  ],
  seq: [
    {
      title: 'Asha rolls a 4 and climbs a ladder',
      actors: [
        { id: 'client', label: 'controller' },
        { id: 'game', label: ':Game' },
        { id: 'standard', label: ':StandardDice' },
        { id: 'exact', label: ':ExactWin' },
        { id: 'board', label: ':Board' },
        { id: 'player', label: 'asha:Player' },
      ],
      steps: [
        { from: 'client', to: 'game', call: 'playTurn(asha)', say: 'Asha taps Roll. She is on cell 3.', codeOf: 'game', line: 19 },
        { from: 'game', to: 'game', call: 'turn check', say: 'She is at the front of the queue, so it is her turn.', codeOf: 'game', line: 21 },
        { from: 'game', to: 'standard', call: 'roll()', say: 'The game asks the dice for a roll.', codeOf: 'game', line: 22 },
        { from: 'standard', to: 'game', call: '4', ret: true, say: 'The dice return 4.', codeOf: 'dice', line: 18 },
        { from: 'game', to: 'exact', call: 'nextPos(3, 4, 100)', say: '3 plus 4 is 7. That is not past 100, so she lands on 7.', codeOf: 'game', line: 23 },
        { from: 'game', to: 'board', call: 'jumpAt(7)', say: 'A ladder starts on 7 and ends on 29.', codeOf: 'game', line: 24 },
        { from: 'game', to: 'player', call: 'moveTo(29)', say: 'Asha climbs to 29.', codeOf: 'game', line: 26 },
        { from: 'game', to: 'client', call: 'TurnResult', ret: true, say: 'She goes to the back of the queue. The result goes to the UI.', codeOf: 'game', line: 30 },
      ],
    },
    {
      title: 'Ben bounces back onto a snake',
      actors: [
        { id: 'client', label: 'controller' },
        { id: 'game', label: ':Game' },
        { id: 'bounce', label: ':BounceBack' },
        { id: 'board', label: ':Board' },
      ],
      steps: [
        { from: 'client', to: 'game', call: 'playTurn(ben)', say: 'Ben is on 97 and rolls a 5.', codeOf: 'game', line: 19 },
        { from: 'game', to: 'bounce', call: 'nextPos(97, 5, 100)', say: 'The game asks the rule where he lands.', codeOf: 'game', line: 23 },
        { from: 'bounce', to: 'game', call: '98', ret: true, say: '102 is 2 past 100. So he bounces back to 98.', codeOf: 'win-rule', line: 15 },
        { from: 'game', to: 'board', call: 'jumpAt(98)', say: 'The game checks the landing cell for a jump.', codeOf: 'game', line: 24 },
        { from: 'board', to: 'game', call: 'Jump(98, 78)', ret: true, say: 'A snake head is on 98. Its tail is on 78.', codeOf: 'board', line: 18 },
        { from: 'game', to: 'client', call: 'TurnResult', ret: true, say: 'Ben slides to 78. The rule ran first, then the jump.', codeOf: 'game', line: 30 },
      ],
    },
  ],
  responsibilities: {
    id: 'sl-resp',
    prompt: 'Drag each job to the class that should own it.',
    buckets: [
      { id: 'game', label: 'Game', sub: 'turn loop' },
      { id: 'board', label: 'Board', sub: 'cells and jumps' },
      { id: 'dice', label: 'Dice', sub: 'rolling' },
      { id: 'win-rule', label: 'WinRule', sub: 'overshoot' },
      { id: 'player', label: 'Player', sub: 'one seat' },
    ],
    items: [
      { id: 'r1', text: 'Reject a roll when it is not your turn', bucket: 'game', why: 'Only the game knows the queue.' },
      { id: 'r2', text: 'Reject two jumps that start on the same cell', bucket: 'board', why: 'The board validates its jumps once, when built.' },
      { id: 'r3', text: 'Produce a number from 2 to 12', bucket: 'dice', why: 'Two standard dice. Rolling is the dice\'s only job.' },
      { id: 'r4', text: 'Decide where a roll past 100 lands', bucket: 'win-rule', why: 'That is the house rule, and it is pluggable.' },
      { id: 'r5', text: 'Remember where a token is', bucket: 'player', why: 'Position is the player\'s own data.' },
      { id: 'r6', text: 'Find the snake or ladder on a cell', bucket: 'board', why: 'The board owns the jump map.' },
      { id: 'r7', text: 'Send a player to the back of the queue', bucket: 'game', why: 'Turn order is game state.' },
      { id: 'r8', text: 'Mark the game finished', bucket: 'game', why: 'The game owns its state.' },
    ],
  },
  codeReview: [
    {
      id: 'sl-cr-cycle',
      q: 'With some custom boards, the server hangs during a turn. Why?',
      code: `int pos = rule.nextPos(p.position(), roll, board.last());
Optional<Jump> j = board.jumpAt(pos);
while (j.isPresent()) {
  pos = j.get().to();
  j = board.jumpAt(pos);
}
p.moveTo(pos);`,
      options: [
        'Optional allocates on every jump, and the GC pauses look like a hang on big boards',
        'Jumps can chain into a cycle, like 20 → 40 and 40 → 20, so the loop never ends',
        'nextPos can return a value past `board.last()`, and `jumpAt` loops forever on it',
        'moveTo should be called inside the loop so the position is saved after each jump',
      ],
      answer: 1,
      why: 'Following chains invites cycles. Reject chains when the board is built, then apply one jump per turn.',
    },
    {
      id: 'sl-cr-race',
      q: 'A double click sometimes moves a player twice. Where is the bug?',
      code: `public TurnResult playTurn(Player p) {
  if (turns.peekFirst() != p) throw new NotYourTurn(p.name());
  int roll = dice.roll(), from = p.position();
  int to = move(from, roll);
  p.moveTo(to);
  turns.pollFirst();
  turns.addLast(p);
  return new TurnResult(p, roll, from, to, null);
}`,
      options: [
        'turns is a plain deque; a ConcurrentLinkedDeque would make the turn check safe',
        'There is no lock. Both requests pass the turn check before either updates the queue',
        'dice.roll() is not thread-safe, so two requests get the same roll and both apply it',
        'TurnResult is immutable, so the second click reuses the old result and moves again',
      ],
      answer: 1,
      why: 'Check-then-act needs one lock around both. A concurrent deque makes each call safe, but not the sequence. Make `playTurn` `synchronized`.',
    },
    {
      id: 'sl-cr-random',
      q: 'Tests on this dice are flaky, and two games started together roll the same numbers. Why?',
      code: `public class StandardDice implements Dice {
  public int roll() {
    Random r = new Random(System.currentTimeMillis());
    return r.nextInt(6) + 1;
  }
}`,
      options: [
        '`nextInt(6) + 1` is off by one, so a 6 never comes up and some tests fail',
        'A new generator per roll, seeded with the clock: same millisecond means same roll, and tests cannot control it',
        'Random is not thread-safe, so it must be one static, synchronized field shared by all games',
        'currentTimeMillis repeats across JVMs; seeding with nanoTime makes the problem go away',
      ],
      answer: 1,
      why: 'Seeding with the time repeats values inside one millisecond. Build one `RandomGenerator` per game and pass it in. Tests pass scripted dice instead.',
    },
  ],
};

export default x;
