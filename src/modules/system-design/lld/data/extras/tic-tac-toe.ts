import type { ProblemExtra } from '../../types';

const x: ProblemExtra = {
  id: 'tic-tac-toe',
  plain:
    "Two players take turns marking cells on a square grid. The game checks each move, then asks a small counter object if that move finished a line. Every move is saved on a stack, so it can be undone. A computer player is just a player that asks a plug-in for its next move.",
  terms: [
    { term: 'Line counter', means: "A number per row, column and diagonal. X adds 1, O subtracts 1. Plus or minus N means a win." },
    { term: 'Command', means: "An object for one action that can do it and also undo it." },
    { term: 'Strategy', means: "An interface for one job, with one class per way of doing it. Here: how a bot picks a move." },
    { term: 'Game state', means: "Where the game is: in progress, won or draw. Only in progress accepts moves." },
  ],
  framework: {
    functional: [
      'Create a game on an N×N board with two players.',
      'Players alternate placing X or O on empty cells.',
      'Detect a win (full row, column or diagonal) or a draw.',
      'Reject wrong-turn, taken-cell, off-board and after-the-end moves.',
      'Undo the last move.',
      'Support a bot player with swappable difficulty.',
    ],
    nonFunctional: [
      'Win check is O(1) per move, even on big boards.',
      'Many games run on one server without blocking each other.',
      'A rejected move leaves the game unchanged.',
    ],
    outOfScope: [
      'Matchmaking, ratings and chat.',
      'Rendering the board in a UI.',
      'Saving games to a database.',
    ],
    nouns: [
      { noun: 'game', becomes: 'class', classId: 'game', why: 'The referee: turns, state and history.' },
      { noun: 'board', becomes: 'class', classId: 'board', why: 'Stores marks and rejects illegal cells.' },
      { noun: 'mark (X / O)', becomes: 'enum', classId: 'symbol', why: 'Two fixed values with no behaviour of their own.' },
      { noun: 'player', becomes: 'class', classId: 'player', why: 'A name plus a symbol. One class for both sides.' },
      { noun: 'move', becomes: 'class', classId: 'move', why: 'An immutable record of row, column and symbol.' },
      { noun: 'result', becomes: 'enum', classId: 'state', why: 'In progress, X won, O won or draw.' },
      { noun: 'win rule', becomes: 'class', classId: 'win-checker', why: 'Pluggable, so it gets an interface.' },
      { noun: 'bot', becomes: 'class', classId: 'bot', why: 'A player that chooses its own moves.' },
      { noun: 'cell', becomes: 'field', why: 'One slot in `Symbol[][]`. A class adds objects but no behaviour.' },
      { noun: 'turn', becomes: 'field', why: 'An index into the players list on `Game`.' },
      { noun: 'size N', becomes: 'field', why: 'An int on the board and the checker.' },
      { noun: 'screen', becomes: 'skip', why: 'Display is out of scope. The game returns state; a UI draws it.' },
    ],
    patterns: [
      { pattern: 'Strategy (win rule)', classIds: ['win-checker', 'counter'], why: 'Full lines, K in a row or other variants plug in without editing Game.' },
      { pattern: 'Command', classIds: ['command', 'game'], why: 'Each move can apply and reverse itself, so undo and redo are a stack.' },
      { pattern: 'Strategy (bot)', classIds: ['move-strategy', 'win-or-block', 'bot'], why: 'Bot difficulty is a config choice, not a subclass.' },
    ],
    api: [
      { sig: 'GameState play(Player p, int row, int col)', does: 'Validates and applies a move. Returns the new state.' },
      { sig: 'void undo()', does: 'Reverses the last move while the game is in progress.' },
      { sig: 'Player current()', does: 'Whose turn it is.' },
      { sig: 'GameState state()', does: 'In progress, X won, O won or draw.' },
    ],
  },
  code: [
    {
      classId: 'game',
      code: `public class Game {
  private final Board board;
  private final List<Player> players;
  private final WinChecker wins;
  private final Deque<MoveCommand> history = new ArrayDeque<>();
  private GameState state = GameState.IN_PROGRESS;
  private int turn;

  public synchronized GameState play(Player p, int row, int col) {
    if (state != GameState.IN_PROGRESS) throw new GameOver(state);
    if (p != players.get(turn)) throw new NotYourTurn(p.name());
    MoveCommand cmd = new MoveCommand(new Move(row, col, p.symbol()));
    boolean won = cmd.execute(board, wins);
    history.push(cmd);
    if (won) state = p.symbol() == Symbol.X ? GameState.X_WON : GameState.O_WON;
    else if (board.isFull()) state = GameState.DRAW;
    else turn = (turn + 1) % players.size();
    return state;
  }

  public synchronized void undo() {
    if (state != GameState.IN_PROGRESS) throw new GameOver(state);
    MoveCommand last = history.poll();
    if (last == null) throw new NothingToUndo();
    last.undo(board, wins);
    turn = (turn - 1 + players.size()) % players.size();
  }

  public synchronized Player current() { return players.get(turn); }
  public synchronized GameState state() { return state; }
}`,
      notes: [
        { line: 9, text: 'One lock per game: checks and changes happen as one unit' },
        { line: 10, text: 'Check order: state, then turn, then the cell (inside place)' },
        { line: 15, text: 'A win or draw is final. No more moves or undo' },
        { line: 26, text: 'Undo gives the turn back to the player who moved' },
      ],
    },
    {
      classId: 'board',
      code: `public class Board {
  private final int n;
  private final Symbol[][] cells;
  private int filled;

  public Board(int n) {
    if (n < 3) throw new IllegalArgumentException("n must be at least 3");
    this.n = n;
    this.cells = new Symbol[n][n];
  }

  public void place(int r, int c, Symbol s) {
    if (r < 0 || c < 0 || r >= n || c >= n) throw new OffBoard(r, c);
    if (cells[r][c] != null) throw new CellTaken(r, c);
    cells[r][c] = s;
    filled++;
  }

  public void clear(int r, int c) {
    cells[r][c] = null;
    filled--;
  }

  public Symbol at(int r, int c) { return cells[r][c]; }
  public boolean isFull() { return filled == n * n; }
  public int size() { return n; }
}`,
      notes: [
        { line: 3, text: 'null means empty. No Cell objects needed' },
        { line: 14, text: 'Both checks run before any change' },
        { line: 25, text: 'A counter makes "is the board full?" O(1) too' },
      ],
    },
    {
      classId: 'counter',
      code: `public interface WinChecker {
  boolean record(Move m);
  void undo(Move m);
}

public class CounterWinChecker implements WinChecker {
  private final int n;
  private final int[] rows;
  private final int[] cols;
  private int diag, anti;

  public CounterWinChecker(int n) {
    this.n = n;
    this.rows = new int[n];
    this.cols = new int[n];
  }

  public boolean record(Move m) { return add(m, m.symbol() == Symbol.X ? 1 : -1); }

  public void undo(Move m) { add(m, m.symbol() == Symbol.X ? -1 : 1); }

  private boolean add(Move m, int d) {
    int r = m.row(), c = m.col();
    rows[r] += d;
    cols[c] += d;
    if (r == c) diag += d;
    if (r + c == n - 1) anti += d;
    return Math.abs(rows[r]) == n || Math.abs(cols[c]) == n
        || (r == c && Math.abs(diag) == n) || (r + c == n - 1 && Math.abs(anti) == n);
  }
}`,
      notes: [
        { line: 8, text: 'One counter per row and per column: O(N) memory' },
        { line: 18, text: 'X pushes a line up, O pushes it down' },
        { line: 20, text: 'Undo is the same update with the sign flipped' },
        { line: 28, text: '+N or -N: one player owns every cell of that line' },
      ],
    },
    {
      classId: 'command',
      code: `public final class MoveCommand {
  private final Move move;

  public MoveCommand(Move move) { this.move = move; }

  public boolean execute(Board board, WinChecker wins) {
    board.place(move.row(), move.col(), move.symbol());
    return wins.record(move);
  }

  public void undo(Board board, WinChecker wins) {
    board.clear(move.row(), move.col());
    wins.undo(move);
  }

  public Move move() { return move; }
}`,
      notes: [
        { line: 7, text: 'If the cell is taken this throws, and the counters stay untouched' },
        { line: 13, text: 'Undo reverses the derived state too, not just the board' },
      ],
    },
    {
      classId: 'win-or-block',
      code: `public class WinOrBlockStrategy implements MoveStrategy {
  public Move choose(Board b, Symbol me) {
    int[] cell = find(b, (r, c) -> completes(b, r, c, me));
    if (cell == null) cell = find(b, (r, c) -> completes(b, r, c, me.other()));
    if (cell == null) cell = find(b, (r, c) -> true);
    return new Move(cell[0], cell[1], me);
  }

  private int[] find(Board b, BiPredicate<Integer, Integer> ok) {
    for (int r = 0; r < b.size(); r++)
      for (int c = 0; c < b.size(); c++)
        if (b.at(r, c) == null && ok.test(r, c)) return new int[] {r, c};
    return null;
  }

  private boolean completes(Board b, int r, int c, Symbol s) {
    int n = b.size(), row = 0, col = 0, d = 0, a = 0;
    for (int i = 0; i < n; i++) {
      if (b.at(r, i) == s) row++;
      if (b.at(i, c) == s) col++;
      if (r == c && b.at(i, i) == s) d++;
      if (r + c == n - 1 && b.at(i, n - 1 - i) == s) a++;
    }
    return row == n - 1 || col == n - 1 || d == n - 1 || a == n - 1;
  }
}`,
      notes: [
        { line: 3, text: 'First: a cell that wins right now' },
        { line: 4, text: 'Second: a cell the opponent would win with, so block it' },
        { line: 5, text: 'Otherwise: the first empty cell' },
        { line: 24, text: 'N-1 of my marks plus this empty cell completes the line' },
      ],
    },
    {
      classId: 'bot',
      code: `public interface MoveStrategy {
  Move choose(Board board, Symbol me);
}

public class BotPlayer extends Player {
  private final MoveStrategy strategy;

  public BotPlayer(String name, Symbol symbol, MoveStrategy strategy) {
    super(name, symbol);
    this.strategy = strategy;
  }

  // The controller calls this when current() is this bot.
  public Move nextMove(Board board) {
    return strategy.choose(board, symbol());
  }
}`,
      notes: [
        { line: 1, text: 'One job: given a board, pick a move' },
        { line: 15, text: 'Easy, medium or hard is just a different strategy object' },
      ],
    },
  ],
  seq: [
    {
      title: 'X plays the centre and wins on the diagonal',
      actors: [
        { id: 'client', label: 'controller' },
        { id: 'game', label: ':Game' },
        { id: 'command', label: ':MoveCommand' },
        { id: 'board', label: ':Board' },
        { id: 'counter', label: ':CounterWinChecker' },
      ],
      steps: [
        { from: 'client', to: 'game', call: 'play(alice, 1, 1)', say: 'Alice (X) clicks the centre cell.', codeOf: 'game', line: 9 },
        { from: 'game', to: 'game', call: 'state and turn checks', say: 'The game is on and it is her turn.', codeOf: 'game', line: 11 },
        { from: 'game', to: 'command', call: 'execute(board, wins)', say: 'The move is wrapped in a command and run.', codeOf: 'game', line: 13 },
        { from: 'command', to: 'board', call: 'place(1, 1, X)', say: 'The board checks the cell is free and stores X.', codeOf: 'command', line: 7 },
        { from: 'command', to: 'counter', call: 'record(move)', say: 'The checker updates the row, column and both diagonals.', codeOf: 'command', line: 8 },
        { from: 'counter', to: 'counter', call: 'diag = 3', say: 'The main diagonal now counts 3. That equals N.', codeOf: 'counter', line: 26 },
        { from: 'counter', to: 'command', call: 'true', ret: true, say: 'The checker reports a win.', codeOf: 'counter', line: 28 },
        { from: 'game', to: 'client', call: 'X_WON', ret: true, say: 'The state becomes X_WON. Later moves are rejected.', codeOf: 'game', line: 15 },
      ],
    },
    {
      title: 'Undo the last move',
      actors: [
        { id: 'client', label: 'controller' },
        { id: 'game', label: ':Game' },
        { id: 'command', label: ':MoveCommand' },
        { id: 'board', label: ':Board' },
        { id: 'counter', label: ':CounterWinChecker' },
      ],
      steps: [
        { from: 'client', to: 'game', call: 'undo()', say: 'Bob (O) regrets his move and taps undo.', codeOf: 'game', line: 21 },
        { from: 'game', to: 'game', call: 'history.poll()', say: 'The game takes the last command off the stack.', codeOf: 'game', line: 23 },
        { from: 'game', to: 'command', call: 'undo(board, wins)', say: 'It asks that command to reverse itself.', codeOf: 'game', line: 25 },
        { from: 'command', to: 'board', call: 'clear(0, 2)', say: 'The cell becomes empty again.', codeOf: 'command', line: 12 },
        { from: 'command', to: 'counter', call: 'undo(move)', say: 'The counters move back by one, so no ghost win remains.', codeOf: 'counter', line: 20 },
        { from: 'game', to: 'client', call: 'void', ret: true, say: 'The turn goes back to Bob.', codeOf: 'game', line: 26 },
      ],
    },
  ],
  responsibilities: {
    id: 'tt-resp',
    prompt: 'Drag each job to the class that should own it.',
    buckets: [
      { id: 'game', label: 'Game', sub: 'referee' },
      { id: 'board', label: 'Board', sub: 'grid' },
      { id: 'counter', label: 'CounterWinChecker', sub: 'win rule' },
      { id: 'command', label: 'MoveCommand', sub: 'one move' },
      { id: 'bot', label: 'BotPlayer', sub: 'computer player' },
    ],
    items: [
      { id: 'r1', text: 'Reject a move when it is not your turn', bucket: 'game', why: 'Only the game knows the turn order.' },
      { id: 'r2', text: 'Reject a move to a taken cell', bucket: 'board', why: 'The board owns the cells and their contents.' },
      { id: 'r3', text: 'Say whether the last move finished a line', bucket: 'counter', why: 'The win rule lives behind `WinChecker`.' },
      { id: 'r4', text: 'Clear one cell and fix the counters for it', bucket: 'command', why: 'A command knows how to reverse exactly what it did.' },
      { id: 'r5', text: 'Move the turn to the next player', bucket: 'game', why: 'Turn order is game state.' },
      { id: 'r6', text: 'Know when every cell is filled', bucket: 'board', why: 'It counts filled cells as it places marks.' },
      { id: 'r7', text: 'Pick a move without human input', bucket: 'bot', why: 'The bot asks its strategy; the game never knows.' },
      { id: 'r8', text: 'Refuse undo after the game is won', bucket: 'game', why: 'The state check lives in the game.' },
    ],
  },
  codeReview: [
    {
      id: 'tt-cr-counts',
      q: 'This win check is O(1). On a 3×3 board, the game reports a win too early. Why?',
      code: `public boolean record(Move m) {
  rows[m.row()]++;
  cols[m.col()]++;
  if (m.row() == m.col()) diag++;
  if (m.row() + m.col() == n - 1) anti++;
  return rows[m.row()] == n || cols[m.col()] == n || diag == n || anti == n;
}`,
      options: [
        'The anti-diagonal check `row + col == n - 1` also fires for the centre cell, counting it twice',
        'Both players add +1, so a row with X, O, X counts 3 and looks like a win',
        'The counters are ints and overflow on long games; they should be longs',
        'O(1) checks miss wins that span two rows; it must scan the whole board',
      ],
      answer: 1,
      why: 'The counters count marks, not owners. Use +1 for X and -1 for O, or one counter set per symbol. The diagonal tests are fine.',
    },
    {
      id: 'tt-cr-race',
      q: 'Under load, a player sometimes moves twice in a row. Where is the bug?',
      code: `@PostMapping("/games/{id}/moves")
public GameState move(@PathVariable String id, @RequestBody MoveReq req) {
  Game g = games.get(id);
  if (g.state() != GameState.IN_PROGRESS) throw new GameOver(g.state());
  if (g.current() != req.player()) throw new NotYourTurn();
  return g.applyUnchecked(req.player(), req.row(), req.col());
}`,
      options: [
        'games is read without a lock, so two requests can each get a different Game object',
        'The checks run in the controller, outside the game lock. Two requests both pass them before either moves',
        'The path variable is not validated, so a crafted id can point two players at one game',
        'applyUnchecked is synchronous; making it async would queue the moves in the right order',
      ],
      answer: 1,
      why: 'Each getter may be synchronized, but check and act are separate calls. Move the checks into `Game.play`, which holds the lock for the whole check-and-change.',
    },
    {
      id: 'tt-cr-undo',
      q: 'After an undo, the game later declares a win that is not on the board. Why?',
      code: `public synchronized void undo() {
  MoveCommand last = history.poll();
  if (last == null) throw new NothingToUndo();
  board.clear(last.move().row(), last.move().col());
  turn = (turn - 1 + players.size()) % players.size();
}`,
      options: [
        '`synchronized` on undo blocks moves, so a queued move lands on the old board',
        'The win counters are not reversed, so they still count the removed mark',
        'The turn math goes negative for player 0, so the wrong player moves next',
        'undo clears the cell but not the history, so the same move can be undone twice',
      ],
      answer: 1,
      why: 'The counters are derived state. Clearing the cell alone leaves them one too high. Call `last.undo(board, wins)` so both are reversed. It also misses the state check.',
    },
  ],
};

export default x;
