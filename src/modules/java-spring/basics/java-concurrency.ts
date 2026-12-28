import type { BasicLesson } from './types';

const U6 = '6. Concurrency';
const U7 = '7. Modern Java (8 to 21)';

export const JAVA_CONCURRENCY: BasicLesson[] = [
  {
    id: 'threads-lifecycle', track: 'Java', unit: U6, title: 'Threads: creating them and their life cycle',
    summary: 'A thread is one path of work inside your program. start() creates it; it moves through six states until it ends.',
    why: 'A normal program does one thing at a time. If it waits 2 seconds for a network reply, everything else waits too. Threads let one program do several things at once, and use every CPU core.',
    explain: [
      'A process is a running program, like one java command. It gets its own memory from the operating system. A thread is one path of execution inside that process.',
      'One process can have many threads. All threads share the same heap, so they can see the same objects. Each thread has its own stack for its own method calls and local variables.',
      'To create a thread, you write the job as a Runnable and give it to a Thread object. You can also extend Thread, but a Runnable is more flexible and is what thread pools accept.',
      'Calling start() asks the JVM to create a real operating-system thread. That new thread then calls run(). If you call run() yourself, it is just a normal method call on the current thread. Calling start() twice throws IllegalThreadStateException.',
      'A thread is always in one of six states. NEW: created, not started. RUNNABLE: running, or ready and waiting for a CPU. BLOCKED: waiting to enter a synchronized lock. WAITING: waiting with no time limit, like join() or wait(). TIMED_WAITING: waiting with a limit, like sleep(ms). TERMINATED: run() has finished.',
      'join() makes the current thread wait until another thread finishes. sleep(ms) pauses the current thread but keeps any locks it holds. interrupt() politely asks a thread to stop; a sleeping thread wakes with InterruptedException.',
      'The JVM exits when only daemon threads are left. Daemon threads are background helpers; you must call setDaemon(true) before start(). In real apps you rarely create threads by hand. You hand tasks to a thread pool (an ExecutorService) instead.',
    ],
    terms: [
      ['Process', 'A running program with its own memory, given by the operating system.'],
      ['Thread', 'One path of execution inside a process. Threads share the heap but each has its own stack.'],
      ['Runnable', 'An interface with one method, run(). It describes the job a thread should do.'],
      ['start() vs run()', 'start() creates a new thread that calls run(). Calling run() directly runs it on the current thread.'],
      ['join()', 'Wait here until that other thread has finished.'],
      ['Daemon thread', 'A background thread that does not keep the JVM alive.'],
      ['Thread pool', 'A set of reusable threads that run tasks you submit (ExecutorService).'],
    ],
    analogy: 'A restaurant is the process. The kitchen (heap) is shared by all cooks. Each cook is a thread with their own notepad (stack). Hiring a cook is new Thread; telling them "start cooking" is start(). Waiting at the pass for one cook to finish a dish is join(). The night cleaner is a daemon thread: when every real cook goes home, the restaurant closes even if the cleaner is still there.',
    scenes: [
      { line: 4, title: 'new Thread: state NEW', caption: 'Creating a Thread object only makes an object on the heap. No real thread exists yet.', zones: [
        { label: 'Thread main', boxes: [{ id: 'm1', text: 't = new Thread(task, "worker-1")', tone: 'active', to: 'tobj' }] },
        { label: 'Heap', boxes: [{ id: 'tobj', text: 'Thread object "worker-1"', tone: 'new', to: 'task' }, { id: 'task', text: 'Runnable task (the job)', tone: 'muted' }] },
        { label: 'State machine', boxes: [{ id: 'st-new', text: 'NEW: created, not started', tone: 'active' }] },
      ] },
      { line: 6, title: 'start(): a real thread is born', caption: 'start() returns at once. A new thread with its own stack starts and calls task.run().', zones: [
        { label: 'Thread main', boxes: [{ id: 'm1', text: 't.start() returns immediately', tone: 'active', to: 'w1' }] },
        { label: 'Thread worker-1', boxes: [{ id: 'w1', text: 'own stack: task.run()', tone: 'new' }] },
        { label: 'State machine', boxes: [{ id: 'st-new', text: 'NEW', tone: 'muted', to: 'st-run' }, { id: 'st-run', text: 'RUNNABLE: running or ready to run', tone: 'active' }] },
      ] },
      { line: 7, title: 'join(): main waits', caption: 'main is WAITING inside join(). worker-1 prints its line, run() ends, and the thread becomes TERMINATED.', zones: [
        { label: 'Thread main', boxes: [{ id: 'm1', text: 'WAITING in t.join()', tone: 'muted', to: 'w1' }] },
        { label: 'Thread worker-1', boxes: [{ id: 'w1', text: 'prints "task runs in worker-1"', tone: 'active' }] },
        { label: 'State machine', boxes: [{ id: 'st-run', text: 'RUNNABLE', tone: 'muted', to: 'st-term' }, { id: 'st-term', text: 'TERMINATED: run() finished', tone: 'new' }] },
      ] },
      { line: 9, title: 'run() is just a method call', caption: 'Calling run() directly does not create a thread. The job runs on main, so it prints "main".', zones: [
        { label: 'Thread main', boxes: [{ id: 'm1', text: 'calls run() on its own stack', tone: 'active', to: 'out' }] },
        { label: 'Thread worker-2', boxes: [{ id: 'w2', text: 'never started: stays NEW', tone: 'gone' }] },
        { label: 'Console', boxes: [{ id: 'out', text: 'task runs in main', tone: 'new' }] },
      ] },
      { line: 20, title: 'sleep(): TIMED_WAITING', caption: 'The sleeper is inside sleep(5000). main loops until it can see that state, so the print is not timing dependent.', zones: [
        { label: 'Thread main', boxes: [{ id: 'm1', text: 'checks sleeper.getState()', tone: 'active', to: 'sl' }] },
        { label: 'Thread sleeper (daemon)', boxes: [{ id: 'sl', text: 'Thread.sleep(5000)', tone: 'active' }] },
        { label: 'State machine', boxes: [{ id: 'st-run', text: 'RUNNABLE', tone: 'muted', to: 'st-tw' }, { id: 'st-tw', text: 'TIMED_WAITING: sleep(ms), join(ms)', tone: 'active' }] },
      ] },
      { title: 'All six states', caption: 'Every waiting state returns to RUNNABLE when the wait ends. A thread is TERMINATED only once.', zones: [
        { label: 'State machine', boxes: [
          { id: 's1', text: 'NEW', to: 's2' },
          { id: 's2', text: 'RUNNABLE', tone: 'active', to: 's6' },
          { id: 's3', text: 'BLOCKED: wants a synchronized lock', to: 's2' },
          { id: 's4', text: 'WAITING: join(), wait() (no limit)', to: 's2' },
          { id: 's5', text: 'TIMED_WAITING: sleep(ms), wait(ms)', to: 's2' },
          { id: 's6', text: 'TERMINATED', tone: 'muted' },
        ] },
      ] },
      { line: 22, title: 'interrupt() wakes the sleeper', caption: 'sleep throws InterruptedException. The catch block prints and run() ends. join() then returns.', zones: [
        { label: 'Thread main', boxes: [{ id: 'm1', text: 'sleeper.interrupt(); join()', tone: 'active', to: 'sl' }] },
        { label: 'Thread sleeper (daemon)', boxes: [{ id: 'sl', text: 'catch InterruptedException', tone: 'active' }] },
        { label: 'State machine', boxes: [{ id: 'st-term', text: 'TERMINATED', tone: 'new' }] },
      ] },
    ],
    code: `public class Main {
    public static void main(String[] args) throws InterruptedException {
        Runnable task = () -> System.out.println("task runs in " + Thread.currentThread().getName());
        Thread t = new Thread(task, "worker-1");
        System.out.println("state: " + t.getState());
        t.start();
        t.join();
        System.out.println("state: " + t.getState());
        new Thread(task, "worker-2").run();

        Thread sleeper = new Thread(() -> {
            try {
                Thread.sleep(5_000);
            } catch (InterruptedException e) {
                System.out.println("sleeper woken by interrupt");
            }
        }, "sleeper");
        sleeper.setDaemon(true);
        sleeper.start();
        while (sleeper.getState() != Thread.State.TIMED_WAITING) Thread.onSpinWait();
        System.out.println("sleeper: " + sleeper.getState() + ", daemon=" + sleeper.isDaemon());
        sleeper.interrupt();
        sleeper.join();
        System.out.println("sleeper: " + sleeper.getState());
    }
}`,
    codeKind: 'runnable',
    output: 'state: NEW\ntask runs in worker-1\nstate: TERMINATED\ntask runs in main\nsleeper: TIMED_WAITING, daemon=true\nsleeper woken by interrupt\nsleeper: TERMINATED',
    mistakes: [
      ['Calling thread.run() and expecting parallel work.', 'Call start(). run() is a plain method call on the current thread.'],
      ['Using Thread.sleep() to "wait until the other thread is done".', 'Use join(), a CountDownLatch or a Future. Sleep guesses; join knows.'],
      ['Swallowing InterruptedException with an empty catch.', 'Stop the work, or restore the flag with Thread.currentThread().interrupt().'],
      ['Creating a new Thread for every request.', 'Use a thread pool (ExecutorService) so threads are reused.'],
    ],
    quiz: [
      { prompt: 'What prints? Thread t = new Thread(() -> System.out.println(Thread.currentThread().getName()), "w"); t.run();', options: ['w', 'main', 'Nothing, it throws'], answer: 1, why: 'run() is a normal method call, so the code runs on the calling thread, main.' },
      { prompt: 'A thread is inside Thread.sleep(1000). What state is it in?', options: ['BLOCKED', 'WAITING', 'TIMED_WAITING', 'RUNNABLE'], answer: 2, why: 'Sleeping with a time limit is TIMED_WAITING. BLOCKED is only for waiting on a synchronized lock.' },
      { prompt: 'Only daemon threads are still running. What does the JVM do?', options: ['Waits for them to finish', 'Exits', 'Turns them into user threads'], answer: 1, why: 'Daemon threads do not keep the JVM alive. It exits when no user (non-daemon) thread is left.' },
      { prompt: 'What does t.join() do?', options: ['Starts t', 'Makes the current thread wait until t has finished', 'Merges t into the main thread'], answer: 1, why: 'join() blocks the caller until t is TERMINATED.' },
    ],
    deep: ['executors'],
  },
  {
    id: 'race-synchronized', track: 'Java', unit: U6, title: 'Race conditions and synchronized',
    summary: 'count++ is three steps. Two threads can mix those steps and lose updates. synchronized lets only one thread in at a time.',
    why: 'Two threads updating the same object can silently corrupt it. A bank balance or a counter ends up wrong, and only sometimes, so it is hard to find. You need a way to let one thread at a time touch shared data.',
    explain: [
      'count++ looks like one step, but the CPU does three: read count, add 1, write it back. This pattern is called read-modify-write.',
      'If Thread A reads 0 and Thread B also reads 0 before A writes, both write 1. Two increments happened but the value grew by one. This is a lost update, and the bug is called a race condition.',
      'The code that touches shared data is the critical section. Only one thread should be inside it at a time. That rule is called mutual exclusion.',
      'Every Java object has a built-in lock called a monitor. A synchronized instance method locks the monitor of this. A synchronized (obj) block locks the monitor of obj. Other threads wanting the same monitor become BLOCKED until it is released.',
      'A static synchronized method locks the Class object, such as Main.class. So a static synchronized method and an instance synchronized method do not block each other.',
      'Monitors are reentrant: a thread that already holds a lock can enter another synchronized method on the same object. The JVM keeps a hold count and frees the lock when it drops to zero.',
      'synchronized also gives visibility. Everything a thread wrote before unlocking is seen by the next thread that locks the same monitor. Both readers and writers must use the same lock.',
    ],
    terms: [
      ['Race condition', 'A bug where the result depends on how threads happen to interleave.'],
      ['Read-modify-write', 'Read a value, change it, write it back. Unsafe if another thread can step in between.'],
      ['Critical section', 'The code that touches shared data and must run by one thread at a time.'],
      ['Monitor', 'The built-in lock inside every Java object, used by synchronized.'],
      ['Reentrant', 'A thread that holds a lock can take it again without blocking itself.'],
    ],
    analogy: 'A shared whiteboard holds a tally (count). Two people each read "0", walk away to add 1, and both write "1". One tally is lost. A synchronized block is a single marker pen (the monitor): only the person holding the pen may read and write the tally. Everyone else queues (BLOCKED) until the pen is put down.',
    scenes: [
      { line: 5, title: 'count++ is three steps', caption: 'The CPU copies count into a register (a tiny slot inside the CPU), adds 1, and writes it back. Another thread can act between any two steps.', zones: [
        { label: 'Thread A', boxes: [{ id: 'a1', text: '1. read count -> 0', tone: 'active', to: 'cnt' }, { id: 'a2', text: '2. add 1 -> 1 (in a register)', tone: 'muted' }, { id: 'a3', text: '3. write 1 back', tone: 'muted' }] },
        { label: 'Main memory/heap', boxes: [{ id: 'cnt', text: 'count = 0' }] },
      ] },
      { line: 5, title: 'B reads before A writes', caption: 'Thread B reads count while A still holds its new value privately. B also sees 0.', zones: [
        { label: 'Thread A', boxes: [{ id: 'a2', text: 'add 1 -> 1 (not written yet)', tone: 'active' }] },
        { label: 'Thread B', boxes: [{ id: 'b1', text: 'read count -> 0', tone: 'active', to: 'cnt' }] },
        { label: 'Main memory/heap', boxes: [{ id: 'cnt', text: 'count = 0' }] },
      ] },
      { line: 5, title: 'Both write 1: lost update', caption: 'Two increments ran but count is 1. Repeat this 200,000 times and the total comes out short.', zones: [
        { label: 'Thread A', boxes: [{ id: 'a3', text: 'write 1', tone: 'active', to: 'cnt' }] },
        { label: 'Thread B', boxes: [{ id: 'b3', text: 'write 1', tone: 'active', to: 'cnt' }] },
        { label: 'Main memory/heap', boxes: [{ id: 'cnt', text: 'count = 1 (should be 2)', tone: 'active' }, { id: 'lost', text: 'one increment lost', tone: 'gone' }] },
      ] },
      { line: 7, title: 'synchronized: one at a time', caption: 'Thread A owns the monitor of the object. Thread B wants the same monitor and is BLOCKED at the door.', zones: [
        { label: 'Thread A', boxes: [{ id: 'a1', text: 'inside safeIncrement(): count++', tone: 'active', to: 'mon' }] },
        { label: 'Thread B', boxes: [{ id: 'b1', text: 'BLOCKED: waiting for monitor', tone: 'muted', to: 'mon' }] },
        { label: 'Main memory/heap', boxes: [{ id: 'mon', text: 'monitor of s: owner = A', tone: 'active' }, { id: 'cnt', text: 'count = 0 -> 1', tone: 'new' }] },
      ] },
      { line: 7, title: 'Unlock hands over', caption: 'A leaves the method and releases the monitor. B gets it and sees A\'s write, so it reads 1 and writes 2.', zones: [
        { label: 'Thread A', boxes: [{ id: 'a1', text: 'left the method: lock released', tone: 'muted' }] },
        { label: 'Thread B', boxes: [{ id: 'b1', text: 'owns monitor: read 1, write 2', tone: 'active', to: 'mon' }] },
        { label: 'Main memory/heap', boxes: [{ id: 'mon', text: 'monitor of s: owner = B', tone: 'active' }, { id: 'cnt', text: 'count = 2', tone: 'new' }] },
      ] },
      { line: 10, title: 'Which object is locked?', caption: 'A block locks the object you name. A static synchronized method locks the Class object instead.', zones: [
        { label: 'Thread A', boxes: [{ id: 'a1', text: 'synchronized (lock) { count++; }', tone: 'active', to: 'lk' }] },
        { label: 'Main memory/heap', boxes: [{ id: 'lk', text: 'monitor of lock object', tone: 'active' }, { id: 'th', text: 'monitor of this (sync method)', tone: 'muted' }, { id: 'cls', text: 'monitor of Main.class (static)', tone: 'muted' }] },
      ] },
      { line: 29, title: 'Results', caption: 'The unsafe count is never more than 200000 and usually less. Both locked versions are always exact.', zones: [
        { label: 'Console', boxes: [{ id: 'o1', text: 'unsafe <= 200000: true', tone: 'muted' }, { id: 'o2', text: 'synchronized method: 200000', tone: 'new' }, { id: 'o3', text: 'synchronized block: 200000', tone: 'new' }] },
      ] },
    ],
    code: `public class Main {
    private int count = 0;
    private final Object lock = new Object();

    void unsafeIncrement() { count++; }

    synchronized void safeIncrement() { count++; }

    void blockIncrement() {
        synchronized (lock) {
            count++;
        }
    }

    static int race(Main m, Runnable inc) throws InterruptedException {
        Runnable work = () -> { for (int i = 0; i < 100_000; i++) inc.run(); };
        Thread a = new Thread(work), b = new Thread(work);
        a.start();
        b.start();
        a.join();
        b.join();
        return m.count;
    }

    public static void main(String[] args) throws InterruptedException {
        Main u = new Main();
        System.out.println("unsafe <= 200000: " + (race(u, u::unsafeIncrement) <= 200_000));
        Main s = new Main();
        System.out.println("synchronized method: " + race(s, s::safeIncrement));
        Main k = new Main();
        System.out.println("synchronized block: " + race(k, k::blockIncrement));
    }
}`,
    codeKind: 'runnable',
    output: 'unsafe <= 200000: true\nsynchronized method: 200000\nsynchronized block: 200000',
    mistakes: [
      ['Locking writes but reading the field without the lock.', 'Use the same lock for reads and writes, or the reader may see stale values.'],
      ['Synchronizing on different objects (for example, a new Object() per call).', 'All threads must lock the same shared object.'],
      ['Assuming a static synchronized and an instance synchronized method exclude each other.', 'They lock different monitors: the Class object vs this.'],
      ['Doing slow IO inside a synchronized block.', 'Keep the critical section tiny. Do slow work outside the lock.'],
    ],
    quiz: [
      { prompt: 'Two threads each run count++ 1,000 times on a plain int with no locking. What is the final value?', options: ['Always 2000', 'Always 1000', 'At most 2000, often less'], answer: 2, why: 'Lost updates make the result unpredictable but never higher than 2000.' },
      { prompt: 'Which monitor does a static synchronized method lock?', options: ['this', 'The Class object, e.g. Main.class', 'No monitor; static methods cannot be synchronized'], answer: 1, why: 'Static methods have no this, so they lock the Class object.' },
      { prompt: 'A thread inside synchronized method a() calls synchronized method b() on the same object. What happens?', options: ['Deadlock with itself', 'It enters b(); monitors are reentrant', 'IllegalMonitorStateException'], answer: 1, why: 'The thread already owns the monitor, so it re-enters and the hold count goes up.' },
      { prompt: 'What state is a thread in while it waits to enter a synchronized block?', options: ['WAITING', 'BLOCKED', 'TIMED_WAITING'], answer: 1, why: 'Waiting for a monitor to become free is the BLOCKED state.' },
    ],
    deep: ['locks', 'jmm'],
  },
  {
    id: 'volatile-jmm', track: 'Java', unit: U6, title: 'volatile, visibility and happens-before',
    summary: 'Threads may see old copies of a field. volatile makes every read and write go through shared memory in order, but it is not a lock.',
    why: 'You set running = false in one thread, and another thread loops forever anyway. Nothing is "wrong" in the code you see. The CPU and the JIT kept an old copy. You need rules that say when one thread\'s write must be visible to another.',
    explain: [
      'Each CPU core has its own small, fast cache. A thread may read a field from that cache instead of main memory. The JIT (the JVM compiler that speeds up hot code) may even read a field once and reuse the value in a loop.',
      'So one thread can write false while another keeps seeing true. This is the visibility problem. The code is correct for one thread but broken for two.',
      'The compiler and the CPU may also reorder independent instructions to run faster. Another thread can then see ready = true before data = 42 was written.',
      'Marking a field volatile fixes both. Every read sees the latest write. Writes before a volatile write cannot move after it, and reads after a volatile read cannot move before it.',
      'volatile does not make count++ atomic. Two threads can still both read 5 and both write 6. Use AtomicInteger or a lock for read-modify-write.',
      'The Java Memory Model (JMM) uses happens-before rules. If A happens-before B, B sees everything A wrote. Unlocking a monitor happens-before the next lock of it. A volatile write happens-before every later read of that field. t.start() happens-before the code inside t. Everything a thread does happens-before another thread returns from join() on it.',
      'Double-checked locking for a lazy singleton needs a volatile field. Without it, another thread can see a non-null reference to a half-built object. The constructor\'s writes and the reference write can be reordered.',
    ],
    terms: [
      ['CPU cache', 'Small fast memory inside each core. It can hold a copy of a field.'],
      ['Visibility', 'Whether a write by one thread can be seen by another thread.'],
      ['Reordering', 'The compiler or CPU running independent instructions in a different order than written.'],
      ['volatile', 'A field keyword: reads see the latest write, and no reordering across it. Not atomic.'],
      ['Java Memory Model (JMM)', 'The rules that say what values a thread is allowed to see.'],
      ['Happens-before', 'A guarantee that everything written before action A is visible after action B.'],
    ],
    analogy: 'Two people share a notice board (main memory) but each keeps a photo of it on their phone (CPU cache). One person changes the board to "STOP". The other keeps checking the photo and never stops. volatile means "never trust the photo, always look at the board". It still does not stop two people from both writing "6" at the same moment; for that you need a lock.',
    scenes: [
      { line: 9, title: 'Without volatile: a cached copy', caption: 'Imagine running is not volatile. The worker reads it from its core\'s cache, or the JIT reads it once for the whole loop.', zones: [
        { label: 'Thread A (worker)', boxes: [{ id: 'wa', text: 'while (running) ...', tone: 'active', to: 'ca' }] },
        { label: 'CPU cache A', boxes: [{ id: 'ca', text: 'running = true (copy)', tone: 'active' }] },
        { label: 'Main memory/heap', boxes: [{ id: 'mm', text: 'running = true' }] },
        { label: 'Thread B (main)', boxes: [{ id: 'mb', text: 'sleep(100)', tone: 'muted' }] },
      ] },
      { line: 16, title: 'main writes false; worker never sees it', caption: 'The new value is in memory, but the worker keeps using its stale copy. The loop can spin forever.', zones: [
        { label: 'Thread A (worker)', boxes: [{ id: 'wa', text: 'still looping', tone: 'active', to: 'ca' }] },
        { label: 'CPU cache A', boxes: [{ id: 'ca', text: 'running = true (stale)', tone: 'gone' }] },
        { label: 'Main memory/heap', boxes: [{ id: 'mm', text: 'running = false', tone: 'new' }] },
        { label: 'Thread B (main)', boxes: [{ id: 'mb', text: 'running = false', tone: 'active', to: 'mm' }] },
      ] },
      { line: 2, title: 'volatile: always the latest value', caption: 'With volatile, every read sees the latest write. The worker sees false and stops, so join() returns.', zones: [
        { label: 'Thread A (worker)', boxes: [{ id: 'wa', text: 'reads running fresh: false -> stop', tone: 'active', to: 'mm' }] },
        { label: 'CPU cache A', boxes: [{ id: 'ca', text: 'old copy not trusted', tone: 'muted' }] },
        { label: 'Main memory/heap', boxes: [{ id: 'mm', text: 'volatile running = false', tone: 'active' }] },
        { label: 'Thread B (main)', boxes: [{ id: 'mb', text: 'volatile write', to: 'mm' }] },
      ] },
      { line: 26, title: 'Reordering danger', caption: 'If ready were a plain field, the two writes could be reordered. The reader could see ready = true but data = 0.', zones: [
        { label: 'Thread B (main)', boxes: [{ id: 'b1', text: 'ready = true (moved first!)', tone: 'gone', to: 'mready' }, { id: 'b2', text: 'data = 42 (not yet)', tone: 'muted' }] },
        { label: 'Main memory/heap', boxes: [{ id: 'mready', text: 'ready = true' }, { id: 'mdata', text: 'data = 0', tone: 'gone' }] },
        { label: 'Thread A (reader)', boxes: [{ id: 'r1', text: 'sees ready, reads data = 0', tone: 'gone', to: 'mdata' }] },
      ] },
      { line: 27, title: 'volatile write publishes everything before it', caption: 'data = 42 cannot move below the volatile write. A thread that reads ready = true is guaranteed to see 42.', zones: [
        { label: 'Thread B (main)', boxes: [{ id: 'b2', text: 'data = 42', tone: 'muted' }, { id: 'b1', text: 'volatile ready = true', tone: 'active', to: 'mready' }] },
        { label: 'Main memory/heap', boxes: [{ id: 'mdata', text: 'data = 42', tone: 'new' }, { id: 'mready', text: 'ready = true', tone: 'new' }] },
        { label: 'Thread A (reader)', boxes: [{ id: 'r1', text: 'read ready = true', to: 'mready' }, { id: 'r2', text: 'happens-before: data is 42', tone: 'active', to: 'mdata' }] },
      ] },
      { title: 'volatile is not atomic', caption: 'Both threads read the fresh value 5, add 1, and write 6. Visibility is fine, but one update is still lost.', zones: [
        { label: 'Thread A', boxes: [{ id: 'a', text: 'read 5, write 6', tone: 'active', to: 'm' }] },
        { label: 'Thread B', boxes: [{ id: 'b', text: 'read 5, write 6', tone: 'active', to: 'm' }] },
        { label: 'Main memory/heap', boxes: [{ id: 'm', text: 'volatile count = 6 (should be 7)', tone: 'gone' }] },
      ] },
    ],
    code: `public class Main {
    private static volatile boolean running = true;
    private static int data = 0;
    private static volatile boolean ready = false;

    public static void main(String[] args) throws InterruptedException {
        Thread worker = new Thread(() -> {
            long spins = 0;
            while (running) {
                spins++;
            }
            System.out.println("worker saw running=false and stopped");
        });
        worker.start();
        Thread.sleep(100);
        running = false;
        worker.join();

        Thread reader = new Thread(() -> {
            while (!ready) {
                Thread.onSpinWait();
            }
            System.out.println("reader sees data = " + data);
        });
        reader.start();
        data = 42;
        ready = true;
        reader.join();
        System.out.println("main done");
    }
}`,
    codeKind: 'runnable',
    output: 'worker saw running=false and stopped\nreader sees data = 42\nmain done',
    mistakes: [
      ['Using volatile int count and count++ from many threads.', 'volatile is not atomic. Use AtomicInteger, LongAdder or a lock.'],
      ['Writing a stop flag as a plain boolean.', 'Make the flag volatile (or AtomicBoolean) so the loop sees the change.'],
      ['Double-checked locking without volatile on the instance field.', 'Declare it volatile, or use a static holder class or an enum singleton.'],
      ['Thinking "it worked on my laptop" proves thread safety.', 'Reason with happens-before rules. Bugs may only appear on other CPUs or after JIT warm-up.'],
    ],
    quiz: [
      { prompt: 'What does volatile guarantee?', options: ['Atomic count++', 'Visibility of the latest write and no reordering across it', 'Mutual exclusion like synchronized'], answer: 1, why: 'volatile gives visibility and ordering only. It does not lock and does not make compound actions atomic.' },
      { prompt: 'Thread B writes data = 42, then volatile ready = true. Thread A reads ready == true. What does A see in data?', options: ['42 is guaranteed', '0 or 42', 'Always 0'], answer: 0, why: 'A volatile write happens-before a later read of the same field, so all earlier writes are visible.' },
      { prompt: 'Which pair is NOT a happens-before rule?', options: ['Unlock of a monitor -> later lock of the same monitor', 't.start() -> code inside t', 'Two plain writes in different threads -> each other'], answer: 2, why: 'Plain writes in different threads have no ordering guarantee at all.' },
      { prompt: 'Why must the instance field be volatile in double-checked locking?', options: ['So the constructor runs once', 'So no thread sees a reference to a half-built object', 'To make the method faster'], answer: 1, why: 'Without volatile, publishing the reference can be reordered before the constructor\'s writes.' },
    ],
    deep: ['jmm'],
  },
  {
    id: 'atomics-cas', track: 'Java', unit: U6, title: 'Atomics and compare-and-set (CAS)',
    summary: 'AtomicInteger updates a value safely without a lock, using a CPU instruction that says "change it only if it is still what I saw".',
    why: 'A lock around count++ works, but threads queue and sleep while they wait. For one simple variable that is heavy. Atomics give the same safety with a single hardware instruction and no blocking.',
    explain: [
      'The java.util.concurrent.atomic package has AtomicInteger, AtomicLong, AtomicBoolean and AtomicReference. Each wraps one value and updates it atomically, meaning as one step no thread can split.',
      'The core trick is compare-and-set (CAS). You say: "if the value is still 5, make it 6". The CPU checks and writes in one instruction. It returns true if it wrote, false if someone else changed the value first.',
      'incrementAndGet() is a CAS loop. Read the current value, try CAS(old, old + 1), and if it fails, read again and retry. No thread ever sleeps; a loser just tries again. This style is called lock-free.',
      'Atomic fields also act like volatile, so reads always see the latest value.',
      'The ABA problem: a thread reads A, others change it to B and back to A, and the CAS still succeeds. For counters this is harmless. For linked structures, use AtomicStampedReference, which adds a version number.',
      'Under heavy contention, many threads keep failing CAS on the same value. LongAdder fixes this by giving threads separate cells to add into. sum() adds the cells together. It is great for statistics, but sum() is not an exact snapshot while updates continue.',
    ],
    terms: [
      ['Atomic', 'Happens as one indivisible step. No other thread can see a half-done state.'],
      ['CAS (compare-and-set)', 'One CPU instruction: write the new value only if the current value equals the expected one.'],
      ['Lock-free', 'Threads never block; a thread that loses just retries.'],
      ['Contention', 'Many threads trying to update the same thing at the same time.'],
      ['ABA problem', 'A value changes A -> B -> A, so a CAS cannot tell it was changed.'],
      ['LongAdder', 'A counter that spreads updates across cells to reduce contention.'],
    ],
    analogy: 'You edit a shared online document. Before saving, the editor checks "is the version still 5, the one I opened?" If yes, it saves as version 6. If someone saved first, it says "conflict", you reload, redo your edit and try again. That check-then-save is CAS. LongAdder is like each person keeping their own tally sheet and adding the sheets together at the end.',
    scenes: [
      { line: 22, title: 'CAS succeeds', caption: 'Expected 5, actual 5. They match, so the CPU writes 6 and returns true.', zones: [
        { label: 'Thread main', boxes: [{ id: 'm', text: 'compareAndSet(expected 5, new 6)', tone: 'active', to: 'chk' }] },
        { label: 'CPU (one instruction)', boxes: [{ id: 'chk', text: 'actual 5 == expected 5 -> write', tone: 'active', to: 'mem' }] },
        { label: 'Main memory/heap', boxes: [{ id: 'mem', text: 'value: 5 -> 6', tone: 'new' }] },
      ] },
      { line: 23, title: 'CAS fails', caption: 'Expected 5, but the actual value is 6. Nothing is written and the call returns false.', zones: [
        { label: 'Thread main', boxes: [{ id: 'm', text: 'compareAndSet(expected 5, new 7)', tone: 'active', to: 'chk' }] },
        { label: 'CPU (one instruction)', boxes: [{ id: 'chk', text: 'actual 6 != expected 5 -> no write', tone: 'gone' }] },
        { label: 'Main memory/heap', boxes: [{ id: 'mem', text: 'value: 6 (unchanged)' }] },
      ] },
      { line: 10, title: 'Two threads race on incrementAndGet', caption: 'Both read 7 and both try CAS(7, 8). The CPU lets only one of them win.', zones: [
        { label: 'Thread A', boxes: [{ id: 'a', text: 'read 7; try CAS(7, 8)', tone: 'active', to: 'mem' }] },
        { label: 'Thread B', boxes: [{ id: 'b', text: 'read 7; try CAS(7, 8)', tone: 'active', to: 'mem' }] },
        { label: 'Main memory/heap', boxes: [{ id: 'mem', text: 'count = 7' }] },
      ] },
      { line: 10, title: 'One wins, the other retries', caption: 'B wrote 8. A\'s CAS fails because the actual value is 8, so A reads again and tries CAS(8, 9). No update is lost.', zones: [
        { label: 'Thread A', boxes: [{ id: 'a', text: 'CAS(7, 8) failed', tone: 'gone' }, { id: 'a2', text: 'retry: read 8; CAS(8, 9) ok', tone: 'new', to: 'mem' }] },
        { label: 'Thread B', boxes: [{ id: 'b', text: 'CAS(7, 8) won', tone: 'muted' }] },
        { label: 'Main memory/heap', boxes: [{ id: 'mem', text: 'count = 8 -> 9', tone: 'active' }] },
      ] },
      { line: 28, title: 'Your own CAS loop', caption: 'Read, compute, CAS. If another thread changed the value meanwhile, loop and try again. Here it succeeds first time.', zones: [
        { label: 'Thread main', boxes: [{ id: 'l1', text: 'old = get() -> 6', tone: 'muted' }, { id: 'l2', text: 'next = 12', tone: 'muted' }, { id: 'l3', text: 'CAS(6, 12) true -> exit loop', tone: 'active', to: 'mem' }] },
        { label: 'Main memory/heap', boxes: [{ id: 'mem', text: 'value = 12', tone: 'new' }] },
      ] },
      { line: 11, title: 'LongAdder: separate cells', caption: 'Each busy thread adds into its own cell, so they rarely fight. sum() adds base and all cells.', zones: [
        { label: 'Thread A', boxes: [{ id: 'a', text: 'hits.increment()', to: 'ca' }] },
        { label: 'Thread B', boxes: [{ id: 'b', text: 'hits.increment()', to: 'cb' }] },
        { label: 'LongAdder (heap)', boxes: [{ id: 'base', text: 'base', tone: 'muted' }, { id: 'ca', text: 'cell 1: A adds here', tone: 'active' }, { id: 'cb', text: 'cell 2: B adds here', tone: 'active' }, { id: 'sum', text: 'sum() = base + cells = 200000', tone: 'new' }] },
      ] },
    ],
    code: `import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.LongAdder;

public class Main {
    public static void main(String[] args) throws InterruptedException {
        AtomicInteger count = new AtomicInteger(0);
        LongAdder hits = new LongAdder();
        Runnable work = () -> {
            for (int i = 0; i < 100_000; i++) {
                count.incrementAndGet();
                hits.increment();
            }
        };
        Thread a = new Thread(work), b = new Thread(work);
        a.start();
        b.start();
        a.join();
        b.join();
        System.out.println("atomic: " + count.get() + ", adder: " + hits.sum());

        AtomicInteger value = new AtomicInteger(5);
        System.out.println("CAS 5->6: " + value.compareAndSet(5, 6));
        System.out.println("CAS 5->7: " + value.compareAndSet(5, 7));
        int old, next;
        do {
            old = value.get();
            next = old * 2;
        } while (!value.compareAndSet(old, next));
        System.out.println("doubled: " + value.get());
    }
}`,
    codeKind: 'runnable',
    output: 'atomic: 200000, adder: 200000\nCAS 5->6: true\nCAS 5->7: false\ndoubled: 12',
    mistakes: [
      ['Writing if (a.get() == 0) a.set(1) and calling it atomic.', 'The check and the set are two steps. Use a.compareAndSet(0, 1).'],
      ['Updating two atomics and expecting them to change together.', 'Each atomic is safe alone. For several values, use a lock or one AtomicReference to an immutable object.'],
      ['Using AtomicLong for a hot metrics counter hit by many threads.', 'Use LongAdder; it scales better under contention.'],
    ],
    quiz: [
      { prompt: 'value is 6. What does value.compareAndSet(5, 7) return, and what is value after?', options: ['true, 7', 'false, 6', 'false, 7'], answer: 1, why: 'Expected 5 does not match actual 6, so nothing is written and it returns false.' },
      { prompt: 'What does incrementAndGet() do when its CAS fails?', options: ['Blocks until the lock is free', 'Reads the new value and retries', 'Throws an exception'], answer: 1, why: 'It is a lock-free CAS loop: on failure it rereads and tries again.' },
      { prompt: 'Which is the best fit for a request counter updated by hundreds of threads?', options: ['volatile long', 'LongAdder', 'synchronized on every read'], answer: 1, why: 'LongAdder spreads updates over cells and avoids CAS fights. volatile long++ is not atomic.' },
      { prompt: 'What is the ABA problem?', options: ['Two locks taken in opposite order', 'A value goes A -> B -> A so a CAS cannot see it changed', 'A thread waits forever for a CPU'], answer: 1, why: 'CAS compares values only. AtomicStampedReference adds a version to detect it.' },
    ],
    deep: ['jmm'],
  },
  {
    id: 'locks', track: 'Java', unit: U6, title: 'ReentrantLock, tryLock and ReadWriteLock',
    summary: 'Explicit locks do what synchronized does, plus timeouts, fairness, many readers and several wait conditions.',
    why: 'synchronized cannot give up. A thread that wants the lock waits forever, and you cannot say "try for 100 ms then do something else". It also treats readers like writers. java.util.concurrent.locks gives you those extra controls.',
    explain: [
      'ReentrantLock works like synchronized: one owner at a time, reentrant, and unlock happens-before the next lock. But you call lock() and unlock() yourself.',
      'Always call unlock() in a finally block. If the code throws and you skip unlock(), the lock stays held forever and every other thread hangs.',
      'tryLock() returns false at once if the lock is taken. tryLock(100, MILLISECONDS) waits up to that time. lockInterruptibly() lets another thread interrupt the wait. These help you avoid deadlocks and stuck requests.',
      'new ReentrantLock(true) makes a fair lock: the longest-waiting thread gets it next. The default is unfair, which is faster because a running thread may grab the lock first. Fair locks avoid starvation but lower throughput.',
      'A ReadWriteLock has two locks. Many threads can hold the read lock together, or exactly one thread can hold the write lock. This suits data read often and changed rarely, like a cache. You cannot upgrade a read lock to a write lock while holding it.',
      'A Condition is a named waiting room attached to a lock: lock.newCondition(). await() and signal() replace wait() and notify(). One lock can have several, such as notFull and notEmpty.',
      'Choose synchronized for simple cases: it is shorter and cannot be left locked. Choose ReentrantLock when you need tryLock, timeouts, interruptible waits, fairness or several conditions.',
    ],
    terms: [
      ['ReentrantLock', 'An explicit lock object with lock()/unlock(). The same thread may lock it again.'],
      ['tryLock', 'Try to get the lock; return false instead of waiting forever.'],
      ['Fair lock', 'Hands the lock to the thread that waited longest.'],
      ['Starvation', 'A thread never gets its turn because others keep winning.'],
      ['ReadWriteLock', 'Many readers at once, or one writer alone.'],
      ['Condition', 'A wait/notify queue tied to one Lock: await() and signal().'],
    ],
    analogy: 'A library study room has a key at the desk (ReentrantLock). You must return the key when you leave, even if you leave in a hurry (unlock in finally). tryLock is asking "is the key free? I will wait 5 minutes, then go elsewhere". A fair desk serves the queue in order. A museum exhibit is a ReadWriteLock: many visitors can look at once, but when a cleaner (writer) comes, everyone else must be out.',
    scenes: [
      { line: 10, title: 'lock()', caption: 'main becomes the owner. The lock remembers who owns it and how many times (the hold count).', zones: [
        { label: 'Thread main', boxes: [{ id: 'm', text: 'lock.lock()', tone: 'active', to: 'lk' }] },
        { label: 'ReentrantLock (fair)', boxes: [{ id: 'lk', text: 'owner = main, holds = 1', tone: 'new' }, { id: 'q', text: 'wait queue: empty', tone: 'muted' }] },
        { label: 'Main memory/heap', boxes: [{ id: 'bal', text: 'balance = 100' }] },
      ] },
      { line: 12, title: 'Critical section', caption: 'Only the owner runs this code. Other threads calling lock() would wait in the queue.', zones: [
        { label: 'Thread main', boxes: [{ id: 'm', text: 'balance -= 30', tone: 'active', to: 'bal' }] },
        { label: 'ReentrantLock (fair)', boxes: [{ id: 'lk', text: 'owner = main, holds = 1' }] },
        { label: 'Main memory/heap', boxes: [{ id: 'bal', text: 'balance = 70', tone: 'new' }] },
      ] },
      { line: 15, title: 'unlock() in finally', caption: 'finally runs even if the code above throws. The lock is always released.', zones: [
        { label: 'Thread main', boxes: [{ id: 'm', text: 'finally { lock.unlock(); }', tone: 'active', to: 'lk' }] },
        { label: 'ReentrantLock (fair)', boxes: [{ id: 'lk', text: 'owner = none', tone: 'new' }] },
      ] },
      { line: 21, title: 'tryLock with a timeout', caption: 'main holds the lock and waits in join(). The other thread will wait at most 100 ms.', zones: [
        { label: 'Thread main', boxes: [{ id: 'm', text: 'holds lock; waits in join()', tone: 'muted', to: 'lk' }] },
        { label: 'Thread other', boxes: [{ id: 'o', text: 'tryLock(100 ms)...', tone: 'active', to: 'lk' }] },
        { label: 'ReentrantLock (fair)', boxes: [{ id: 'lk', text: 'owner = main', tone: 'active' }, { id: 'q', text: 'queue: other (max 100 ms)', tone: 'new' }] },
      ] },
      { line: 21, title: 'Give up instead of hanging', caption: 'Time is up. tryLock returns false and the thread can do something else, like return an error.', zones: [
        { label: 'Thread other', boxes: [{ id: 'o', text: 'tryLock -> false: no hang', tone: 'active' }] },
        { label: 'ReentrantLock (fair)', boxes: [{ id: 'lk', text: 'owner = main' }, { id: 'q', text: 'queue: empty', tone: 'muted' }] },
      ] },
      { line: 31, title: 'ReadWriteLock: readers share', caption: 'One read lock is held. Any number of readers could join it, but no writer may enter. Even this thread cannot upgrade.', zones: [
        { label: 'Thread main', boxes: [{ id: 'r', text: 'holds read lock', to: 'rl' }] },
        { label: 'ReadWriteLock', boxes: [{ id: 'rl', text: 'read lock: count = 1', tone: 'active' }, { id: 'wl', text: 'write lock: tryLock -> false', tone: 'gone' }] },
        { label: 'Rule', boxes: [{ id: 'rule', text: 'many readers OR one writer', tone: 'muted' }] },
      ] },
      { line: 33, title: 'Readers gone: writer enters', caption: 'With the read count back to 0, the write lock is free and tryLock succeeds.', zones: [
        { label: 'Thread main', boxes: [{ id: 'r', text: 'writeLock().tryLock()', to: 'wl' }] },
        { label: 'ReadWriteLock', boxes: [{ id: 'rl', text: 'read lock: count = 0', tone: 'muted' }, { id: 'wl', text: 'write lock: acquired', tone: 'new' }] },
      ] },
    ],
    code: `import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.ReentrantLock;
import java.util.concurrent.locks.ReentrantReadWriteLock;

public class Main {
    static final ReentrantLock lock = new ReentrantLock(true);
    static int balance = 100;

    public static void main(String[] args) throws InterruptedException {
        lock.lock();
        try {
            balance -= 30;
            System.out.println("balance: " + balance + ", fair=" + lock.isFair());
        } finally {
            lock.unlock();
        }

        lock.lock();
        Thread other = new Thread(() -> {
            try {
                System.out.println("other got lock: " + lock.tryLock(100, TimeUnit.MILLISECONDS));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        other.start();
        other.join();
        lock.unlock();
        ReentrantReadWriteLock rw = new ReentrantReadWriteLock();
        rw.readLock().lock();
        System.out.println("readers: " + rw.getReadLockCount() + ", writer can enter: " + rw.writeLock().tryLock());
        rw.readLock().unlock();
        System.out.println("after readers leave, writer can enter: " + rw.writeLock().tryLock());
    }
}`,
    codeKind: 'runnable',
    output: 'balance: 70, fair=true\nother got lock: false\nreaders: 1, writer can enter: false\nafter readers leave, writer can enter: true',
    mistakes: [
      ['Calling unlock() at the end of the try block instead of in finally.', 'Put lock() just before try and unlock() in finally.'],
      ['Making every lock fair "to be safe".', 'Fair locks are slower. Use them only when starvation is a real problem.'],
      ['Taking the read lock, then the write lock, to "upgrade".', 'That blocks forever. Release the read lock first, or use the write lock from the start.'],
      ['Ignoring the result of tryLock() and running the critical section anyway.', 'Only enter the critical section (and unlock) if tryLock returned true.'],
    ],
    quiz: [
      { prompt: 'Why must unlock() be in a finally block?', options: ['It is faster there', 'So the lock is released even if an exception is thrown', 'The compiler requires it'], answer: 1, why: 'Without finally, an exception would skip unlock() and leave the lock held forever.' },
      { prompt: 'Which can ReentrantLock do that synchronized cannot?', options: ['Be reentrant', 'Give up after a timeout with tryLock', 'Make writes visible to the next owner'], answer: 1, why: 'Both are reentrant and both give visibility. Only explicit locks offer tryLock and timeouts.' },
      { prompt: 'A ReadWriteLock currently has 3 readers. What can happen next?', options: ['A 4th reader enters', 'A writer enters alongside them', 'Nothing until all 3 leave'], answer: 0, why: 'Readers share. A writer must wait until the read count drops to 0.' },
      { prompt: 'What does new ReentrantLock(true) change?', options: ['Makes the lock reentrant', 'Gives the lock to the longest-waiting thread', 'Makes it a read lock'], answer: 1, why: 'true means fair ordering. Reentrancy is always on.' },
    ],
    deep: ['locks'],
  },
  {
    id: 'wait-notify', track: 'Java', unit: U6, title: 'wait/notify and the producer-consumer pattern',
    summary: 'One thread waits until there is work; another adds work and wakes it. Use a while loop, or let a BlockingQueue do it all.',
    why: 'A consumer thread needs the next item, but the queue is empty. Checking again and again in a loop burns 100% of a CPU core. You want the thread to sleep until a producer adds something, then wake up.',
    explain: [
      'The producer-consumer pattern has producers that add items to a shared buffer and consumers that take them out. If the buffer is empty, consumers must wait. If it is full, producers must wait.',
      'wait(), notify() and notifyAll() are methods on every object. You may only call them while holding that object\'s monitor, inside synchronized. Otherwise you get IllegalMonitorStateException.',
      'wait() does two things at once. It releases the monitor and puts the thread in that object\'s wait set (WAITING state). Releasing the lock is what lets the producer get in.',
      'notifyAll() wakes every thread in the wait set. Each woken thread must take the monitor again before it continues, so it is BLOCKED until the notifier leaves synchronized. notify() wakes only one, which can wake the wrong kind of thread.',
      'Always wait in a while loop, never an if. A thread can wake without a notify (a spurious wakeup). Another consumer may also take the item first. The while loop re-checks the condition after every wake-up.',
      'In real code, use a BlockingQueue. put() waits while the queue is full and take() waits while it is empty. ArrayBlockingQueue is bounded; LinkedBlockingQueue is optionally bounded. Inside, they use a lock and two Conditions.',
    ],
    terms: [
      ['Producer-consumer', 'Some threads make items, others use them, with a shared buffer in between.'],
      ['wait()', 'Release this object\'s monitor and sleep until notified.'],
      ['notifyAll()', 'Wake every thread waiting on this object\'s monitor.'],
      ['Wait set', 'The list of threads waiting on an object after calling wait().'],
      ['Spurious wakeup', 'A thread waking from wait() even though nobody notified it.'],
      ['BlockingQueue', 'A thread-safe queue whose put() and take() wait for space or items.'],
    ],
    analogy: 'A takeaway counter has room for one bag. The customer (consumer) sees no bag, so they sit in the waiting area and free the counter (wait). The cook (producer) puts a bag down and calls "order up!" (notifyAll). Everyone who was waiting stands up, but each walks back and looks again (the while loop), because someone else may have taken that bag.',
    scenes: [
      { line: 15, title: 'Consumer finds the box empty', caption: 'main takes the monitor, sees an empty box and calls wait(). That releases the monitor and parks main in the wait set.', zones: [
        { label: 'Consumer (main)', boxes: [{ id: 'c', text: 'box empty -> box.wait()', tone: 'active', to: 'ws' }] },
        { label: 'Producer thread', boxes: [{ id: 'p', text: 'starting...', tone: 'muted' }] },
        { label: 'Monitor of box (heap)', boxes: [{ id: 'mon', text: 'lock: free again', tone: 'new' }, { id: 'ws', text: 'wait set: [main]', tone: 'new' }, { id: 'bx', text: 'box: []' }] },
      ] },
      { line: 8, title: 'Producer adds an item', caption: 'The free monitor lets the producer in. It adds 1. main is still WAITING.', zones: [
        { label: 'Consumer (main)', boxes: [{ id: 'c', text: 'WAITING', tone: 'muted' }] },
        { label: 'Producer thread', boxes: [{ id: 'p', text: 'holds lock: box.add(1)', tone: 'active', to: 'bx' }] },
        { label: 'Monitor of box (heap)', boxes: [{ id: 'mon', text: 'lock owner: producer' }, { id: 'ws', text: 'wait set: [main]' }, { id: 'bx', text: 'box: [1]', tone: 'new' }] },
      ] },
      { line: 9, title: 'notifyAll() wakes the waiters', caption: 'main leaves the wait set, but it must get the monitor back first. It is BLOCKED until the producer exits synchronized.', zones: [
        { label: 'Consumer (main)', boxes: [{ id: 'c', text: 'woken: BLOCKED for the lock', tone: 'active', to: 'mon' }] },
        { label: 'Producer thread', boxes: [{ id: 'p', text: 'box.notifyAll()', tone: 'active', to: 'ws' }] },
        { label: 'Monitor of box (heap)', boxes: [{ id: 'mon', text: 'lock owner: producer' }, { id: 'ws', text: 'wait set: []', tone: 'new' }, { id: 'bx', text: 'box: [1]' }] },
      ] },
      { line: 15, title: 'Re-check with while', caption: 'main gets the lock back and tests the condition again. Only now is it safe to remove the item.', zones: [
        { label: 'Consumer (main)', boxes: [{ id: 'c', text: 'while: box not empty -> take 1', tone: 'active', to: 'bx' }] },
        { label: 'Why while, not if?', boxes: [{ id: 'w1', text: 'spurious wakeup: nobody notified', tone: 'gone' }, { id: 'w2', text: 'another consumer took it first', tone: 'gone' }] },
        { label: 'Monitor of box (heap)', boxes: [{ id: 'bx', text: 'box: []', tone: 'new' }] },
      ] },
      { line: 7, title: 'Producer waits when full', caption: 'The box holds one item. If it is full, the producer waits until the consumer takes and notifies.', zones: [
        { label: 'Producer thread', boxes: [{ id: 'p', text: 'box full -> box.wait()', tone: 'active', to: 'ws' }] },
        { label: 'Monitor of box (heap)', boxes: [{ id: 'ws', text: 'wait set: [producer]', tone: 'new' }, { id: 'bx', text: 'box: [2]' }] },
      ] },
      { line: 33, title: 'BlockingQueue does all of it', caption: 'put() blocks while full and take() blocks while empty. No synchronized, wait or notify in your code.', zones: [
        { label: 'Producer p2', boxes: [{ id: 'p2', text: 'q.put("c"): waits for space', tone: 'muted', to: 'q' }] },
        { label: 'ArrayBlockingQueue(2)', boxes: [{ id: 'q', text: '[a, b] (full)', tone: 'active' }, { id: 'inner', text: 'inside: lock + 2 Conditions', tone: 'muted' }] },
        { label: 'Consumer (main)', boxes: [{ id: 'c', text: 'q.take() -> "a", then b, c', tone: 'active', to: 'q' }] },
      ] },
    ],
    code: `import java.util.ArrayDeque;
import java.util.concurrent.*;
public class Main {
    static final ArrayDeque<Integer> box = new ArrayDeque<>(); // holds at most 1 item
    static void put(int x) throws InterruptedException {
        synchronized (box) {
            while (box.size() == 1) box.wait();
            box.add(x);
            box.notifyAll();
        }
    }

    static int take() throws InterruptedException {
        synchronized (box) {
            while (box.isEmpty()) box.wait();
            int x = box.remove();
            box.notifyAll();
            return x;
        }
    }

    public static void main(String[] args) throws Exception {
        Thread producer = new Thread(() -> {
            try { for (int i = 1; i <= 3; i++) put(i); } catch (InterruptedException e) { }
        });
        producer.start();
        for (int i = 0; i < 3; i++) System.out.println("took " + take());
        BlockingQueue<String> q = new ArrayBlockingQueue<>(2);
        Thread p2 = new Thread(() -> {
            try { q.put("a"); q.put("b"); q.put("c"); } catch (InterruptedException e) { }
        });
        p2.start();
        System.out.println("queue took " + q.take() + q.take() + q.take());
    }
}`,
    codeKind: 'runnable',
    output: 'took 1\ntook 2\ntook 3\nqueue took abc',
    mistakes: [
      ['if (queue.isEmpty()) wait();', 'Use while (queue.isEmpty()) wait(); to survive spurious wakeups and competing consumers.'],
      ['Calling wait() or notify() outside synchronized.', 'Hold the same object\'s monitor, or you get IllegalMonitorStateException.'],
      ['Using notify() when producers and consumers share one wait set.', 'Use notifyAll(), or Conditions, so the right kind of thread wakes.'],
      ['Hand-writing wait/notify queues in application code.', 'Use a BlockingQueue such as ArrayBlockingQueue.'],
    ],
    quiz: [
      { prompt: 'What does wait() do with the monitor?', options: ['Keeps holding it while sleeping', 'Releases it, then must re-acquire it before returning', 'Destroys it'], answer: 1, why: 'Releasing it lets the producer in. The waiter takes it back before wait() returns.' },
      { prompt: 'Why use while instead of if around wait()?', options: ['while is faster', 'The condition may still be false after waking (spurious wakeup or another consumer)', 'if does not compile with wait()'], answer: 1, why: 'Waking up is only a hint. The loop re-checks the real condition.' },
      { prompt: 'An ArrayBlockingQueue(2) holds 2 items. What does put() do?', options: ['Throws an exception', 'Waits until space frees up', 'Grows the queue'], answer: 1, why: 'put() blocks while full. offer() would return false instead.' },
    ],
    deep: ['locks'],
  },
  {
    id: 'deadlock', track: 'Java', unit: U6, title: 'Deadlock, livelock and starvation',
    summary: 'Two threads each hold a lock the other needs, so both wait forever. Always take locks in the same global order.',
    why: 'A money transfer locks two accounts. If one thread transfers A to B and another B to A, each may grab one account and wait for the other. The app freezes with no error and no CPU use. You must design lock order so this cannot happen.',
    explain: [
      'A deadlock is a set of threads each waiting for a lock that another thread in the set holds. None of them can ever continue.',
      'It needs four conditions at once. Mutual exclusion: a lock has one owner. Hold and wait: a thread keeps one lock while waiting for another. No preemption: nobody can take a lock away. Circular wait: the waits form a cycle.',
      'Break any one condition and deadlock is impossible. The usual fix breaks circular wait: give locks a global order and always take them in that order. In the code, every thread locks the account with the smaller id first.',
      'Another fix breaks hold and wait: use tryLock with a timeout. If the second lock is not free, release the first, wait a little, and retry.',
      'Livelock: threads keep reacting to each other and retrying, so they stay busy but make no progress. Starvation: one thread never gets the lock or CPU because others always win.',
      'To detect a deadlock, take a thread dump with jstack <pid> or jcmd <pid> Thread.print. It lists every thread\'s state and held locks, and prints "Found one Java-level deadlock". In code, ThreadMXBean.findDeadlockedThreads() does the same check.',
    ],
    terms: [
      ['Deadlock', 'Threads wait for each other\'s locks forever.'],
      ['Circular wait', 'T1 waits for T2, T2 waits for T1 (or a longer loop).'],
      ['Lock ordering', 'A fixed global order for taking locks, so no cycle can form.'],
      ['Livelock', 'Threads keep retrying and reacting to each other but never progress.'],
      ['Starvation', 'A thread never gets the resource because others always get it first.'],
      ['Thread dump', 'A snapshot of every thread\'s stack, state and locks (jstack, jcmd).'],
    ],
    analogy: 'Two cars meet on a narrow one-lane bridge, one from each end (each holds half the bridge). Each waits for the other to back up. Nobody does, so they wait forever: deadlock. The fix is a rule: "cars always enter from the north end first" (lock ordering). Livelock is two people in a hallway who both step aside the same way, again and again.',
    scenes: [
      { line: 11, title: 'The bug: locking "from" first', caption: 'If line 11 locked from and line 12 locked to, T1 could hold account 1 while T2 holds account 2. Each waits for the other: a cycle.', zones: [
        { label: 'Thread T1: a -> b', boxes: [{ id: 't1', text: 'holds acct 1, wants acct 2', tone: 'gone', to: 'l2' }] },
        { label: 'Locks (heap)', boxes: [{ id: 'l1', text: 'acct 1 lock: owner T1', to: 't1' }, { id: 'l2', text: 'acct 2 lock: owner T2', to: 't2' }] },
        { label: 'Thread T2: b -> a', boxes: [{ id: 't2', text: 'holds acct 2, wants acct 1', tone: 'gone', to: 'l1' }] },
      ] },
      { title: 'Four conditions, all needed', caption: 'A deadlock needs all four at once. Remove any one and it cannot happen.', zones: [
        { label: 'Coffman conditions', boxes: [{ id: 'c1', text: '1. Mutual exclusion: one owner per lock' }, { id: 'c2', text: '2. Hold and wait: keep one, wait for more', tone: 'active' }, { id: 'c3', text: '3. No preemption: no one steals locks' }, { id: 'c4', text: '4. Circular wait: T1 -> T2 -> T1', tone: 'active' }] },
      ] },
      { line: 9, title: 'Fix: a global order', caption: 'Both threads compute the same order: the smaller id first. T2 transferring b to a still locks account 1 first.', zones: [
        { label: 'Thread T1: a -> b', boxes: [{ id: 't1', text: 'first = acct 1, second = acct 2', tone: 'active' }] },
        { label: 'Thread T2: b -> a', boxes: [{ id: 't2', text: 'first = acct 1, second = acct 2', tone: 'active' }] },
      ] },
      { line: 11, title: 'Only one thread holds anything', caption: 'T1 got account 1. T2 waits for account 1 while holding nothing, so there is no cycle.', zones: [
        { label: 'Thread T1: a -> b', boxes: [{ id: 't1', text: 'holds acct 1', tone: 'active', to: 'l2' }] },
        { label: 'Locks (heap)', boxes: [{ id: 'l1', text: 'acct 1 lock: owner T1', tone: 'active' }, { id: 'l2', text: 'acct 2 lock: free', tone: 'muted' }] },
        { label: 'Thread T2: b -> a', boxes: [{ id: 't2', text: 'BLOCKED on acct 1, holds nothing', tone: 'muted', to: 'l1' }] },
      ] },
      { line: 12, title: 'T1 finishes, T2 proceeds', caption: 'T1 takes account 2, moves the money, and releases both. Then T2 gets account 1, then 2.', zones: [
        { label: 'Thread T1: a -> b', boxes: [{ id: 't1', text: 'done: released both', tone: 'muted' }] },
        { label: 'Locks (heap)', boxes: [{ id: 'l1', text: 'acct 1 lock: owner T2', tone: 'active' }, { id: 'l2', text: 'acct 2 lock: owner T2', tone: 'active' }] },
        { label: 'Thread T2: b -> a', boxes: [{ id: 't2', text: 'holds both: transfers 1', tone: 'active', to: 'l2' }] },
      ] },
      { title: 'Detecting a deadlock', caption: 'A frozen app with low CPU suggests a deadlock. A thread dump shows which thread holds and waits for which lock.', zones: [
        { label: 'Terminal', boxes: [{ id: 'cmd', text: 'jstack <pid>  or  jcmd <pid> Thread.print', tone: 'active', to: 'dump' }] },
        { label: 'Thread dump', boxes: [{ id: 'dump', text: 'Found one Java-level deadlock', tone: 'gone' }, { id: 'd1', text: 'T1 BLOCKED waiting for <0x..2>' }, { id: 'd2', text: 'T2 BLOCKED waiting for <0x..1>' }] },
      ] },
    ],
    code: `public class Main {
    static class Account {
        final int id;
        int balance = 1000;
        Account(int id) { this.id = id; }
    }

    static void transfer(Account from, Account to, int amount) {
        Account first = from.id < to.id ? from : to;
        Account second = from.id < to.id ? to : from;
        synchronized (first) {
            synchronized (second) {
                from.balance -= amount;
                to.balance += amount;
            }
        }
    }

    public static void main(String[] args) throws InterruptedException {
        Account a = new Account(1), b = new Account(2);
        Thread t1 = new Thread(() -> { for (int i = 0; i < 10_000; i++) transfer(a, b, 1); });
        Thread t2 = new Thread(() -> { for (int i = 0; i < 10_000; i++) transfer(b, a, 1); });
        t1.start();
        t2.start();
        t1.join();
        t2.join();
        System.out.println("a=" + a.balance + ", b=" + b.balance);
        System.out.println("total=" + (a.balance + b.balance) + ", no deadlock");
    }
}`,
    codeKind: 'runnable',
    output: 'a=1000, b=1000\ntotal=2000, no deadlock',
    mistakes: [
      ['Locking parameters in the order they were passed (from, then to).', 'Order locks by a stable key such as an id, the same way in every thread.'],
      ['Calling unknown or overridable code while holding a lock.', 'That code may take other locks. Call it after releasing yours.'],
      ['Restarting the app to "fix" a freeze without looking.', 'Take a thread dump first; it names the threads and locks in the cycle.'],
    ],
    quiz: [
      { prompt: 'Which condition does global lock ordering break?', options: ['Mutual exclusion', 'No preemption', 'Circular wait'], answer: 2, why: 'If everyone takes locks in the same order, no cycle of waits can form.' },
      { prompt: 'How does tryLock with a timeout help avoid deadlock?', options: ['It makes locks fair', 'A thread can give up and release what it holds, breaking hold-and-wait', 'It detects cycles automatically'], answer: 1, why: 'On timeout you release your first lock and retry, so you never hold one lock while waiting forever.' },
      { prompt: 'Threads keep politely backing off and retrying, always colliding. CPU is busy but nothing finishes. What is it?', options: ['Deadlock', 'Livelock', 'Starvation'], answer: 1, why: 'Livelock means active but no progress. Deadlock threads are blocked and idle.' },
      { prompt: 'Which tool shows "Found one Java-level deadlock"?', options: ['javac', 'A thread dump from jstack or jcmd Thread.print', 'The garbage collector log'], answer: 1, why: 'The thread dump analyses monitors and reports cycles.' },
    ],
    deep: ['locks'],
  },
  {
    id: 'executors-thread-pools', track: 'Java', unit: U6, title: 'Executors and thread pools',
    summary: 'A thread pool keeps a few threads alive and feeds them tasks from a queue. Know how a task flows: core threads, queue, extra threads, reject.',
    why: 'Creating an OS thread is slow and each one reserves memory for its stack. A server that starts a new thread per request falls over under load. A pool reuses a fixed set of threads and puts a limit on how much work runs at once.',
    explain: [
      'An ExecutorService takes tasks and runs them on its own threads. execute(Runnable) just runs a task. submit(Callable) takes a task that returns a value. It gives back a Future that will hold the result.',
      'The Executors class has factory methods. newFixedThreadPool(n): n threads and an unbounded queue. newCachedThreadPool(): creates threads as needed and reuses idle ones for 60 seconds. newSingleThreadExecutor(): one thread, tasks run in order. newScheduledThreadPool(n): runs tasks after a delay or on a fixed rate.',
      'All of them are built on ThreadPoolExecutor. Its parameters are corePoolSize, maximumPoolSize, keepAliveTime, a work queue and a rejection policy.',
      'A new task flows like this. If fewer than core threads exist, start a new thread for it. Otherwise put it in the queue. If the queue is full, start an extra thread up to max. If that is also full, reject the task.',
      'Extra threads above core die after keepAliveTime of idleness. The default rejection policy, AbortPolicy, throws RejectedExecutionException. CallerRunsPolicy runs the task on the caller thread, which slows the caller down. DiscardPolicy and DiscardOldestPolicy drop tasks.',
      'Beware: newFixedThreadPool uses an unbounded queue, so tasks can pile up until memory runs out. newCachedThreadPool can create thousands of threads. In production, build a ThreadPoolExecutor with a bounded queue.',
      'Always shut a pool down. shutdown() stops new tasks and lets queued ones finish. awaitTermination() waits for that. shutdownNow() interrupts running tasks. Sizing: CPU-bound work needs about one thread per core. IO-bound work needs more, roughly cores x (1 + wait time / compute time).',
    ],
    terms: [
      ['ExecutorService', 'An object that runs submitted tasks on a managed set of threads.'],
      ['Core pool size', 'Threads the pool keeps even when idle.'],
      ['Maximum pool size', 'The most threads the pool may ever have.'],
      ['Work queue', 'Where tasks wait when all core threads are busy.'],
      ['Rejection policy', 'What happens when threads and queue are both full.'],
      ['CPU-bound / IO-bound', 'Work limited by computing, versus work that mostly waits for disk or network.'],
    ],
    analogy: 'A bank branch has 2 permanent tellers (core threads). New customers go to a free teller. If both are busy, customers sit on 2 waiting chairs (queue). If the chairs are full, the manager opens 2 temporary counters (extra threads up to max). If those are busy too, the guard turns people away (rejection). Temporary tellers go home after a quiet spell (keepAlive).',
    scenes: [
      { line: 15, title: 'Tasks 1-2: new core threads', caption: 'The pool has fewer than 2 core threads, so each task starts a new core thread.', zones: [
        { label: 'Caller (main)', boxes: [{ id: 'm', text: 'execute(task 1), execute(task 2)', tone: 'active', to: 'c1' }] },
        { label: 'Core threads (2)', boxes: [{ id: 'c1', text: 'core-1: task 1', tone: 'new' }, { id: 'c2', text: 'core-2: task 2', tone: 'new' }] },
        { label: 'Queue (capacity 2)', boxes: [{ id: 'qe', text: 'empty', tone: 'muted' }] },
        { label: 'Extra threads (max 4)', boxes: [{ id: 'xe', text: 'none', tone: 'muted' }] },
      ] },
      { line: 15, title: 'Tasks 3-4: into the queue', caption: 'Core threads are busy. The pool queues tasks before creating extra threads.', zones: [
        { label: 'Caller (main)', boxes: [{ id: 'm', text: 'execute(task 3), execute(task 4)', tone: 'active', to: 'q3' }] },
        { label: 'Core threads (2)', boxes: [{ id: 'c1', text: 'core-1: busy', tone: 'muted' }, { id: 'c2', text: 'core-2: busy', tone: 'muted' }] },
        { label: 'Queue (capacity 2)', boxes: [{ id: 'q3', text: 'task 3', tone: 'new' }, { id: 'q4', text: 'task 4', tone: 'new' }] },
        { label: 'Extra threads (max 4)', boxes: [{ id: 'xe', text: 'none', tone: 'muted' }] },
      ] },
      { line: 15, title: 'Tasks 5-6: extra threads', caption: 'The queue is full, so the pool grows past core size, up to max (4).', zones: [
        { label: 'Caller (main)', boxes: [{ id: 'm', text: 'execute(task 5), execute(task 6)', tone: 'active', to: 'x1' }] },
        { label: 'Core threads (2)', boxes: [{ id: 'c1', text: 'core-1: busy', tone: 'muted' }, { id: 'c2', text: 'core-2: busy', tone: 'muted' }] },
        { label: 'Queue (capacity 2)', boxes: [{ id: 'q3', text: 'task 3', tone: 'muted' }, { id: 'q4', text: 'task 4', tone: 'muted' }] },
        { label: 'Extra threads (max 4)', boxes: [{ id: 'x1', text: 'thread 3: task 5', tone: 'new' }, { id: 'x2', text: 'thread 4: task 6', tone: 'new' }] },
      ] },
      { line: 18, title: 'Task 7: rejected', caption: 'Max threads and a full queue. AbortPolicy throws RejectedExecutionException.', zones: [
        { label: 'Caller (main)', boxes: [{ id: 'm', text: 'execute(task 7)', tone: 'active', to: 'rej' }] },
        { label: 'Pool: 4 of 4 busy', boxes: [{ id: 'all', text: 'no free thread', tone: 'muted' }] },
        { label: 'Queue (capacity 2)', boxes: [{ id: 'qf', text: 'full', tone: 'muted' }] },
        { label: 'Rejection policy', boxes: [{ id: 'rej', text: 'AbortPolicy: throw', tone: 'gone' }] },
      ] },
      { line: 22, title: 'shutdown and awaitTermination', caption: 'The latch opens, tasks finish, and threads take tasks 3 and 4 from the queue. shutdown() refuses new work; awaitTermination waits.', zones: [
        { label: 'Caller (main)', boxes: [{ id: 'm', text: 'shutdown(); awaitTermination(5 s)', tone: 'active', to: 'st' }] },
        { label: 'Pool', boxes: [{ id: 'st', text: 'drain queue, then threads exit', tone: 'active' }, { id: 'nw', text: 'new tasks: rejected', tone: 'gone' }] },
        { label: 'Console', boxes: [{ id: 'out', text: 'finished: true', tone: 'new' }] },
      ] },
      { line: 26, title: 'submit returns a Future', caption: 'submit() hands back a Future at once. get() waits for the pool thread to finish and returns 42.', zones: [
        { label: 'Caller (main)', boxes: [{ id: 'm', text: 'f = submit(() -> 6 * 7)', tone: 'active', to: 'fut' }] },
        { label: 'Fixed pool thread', boxes: [{ id: 'pt', text: 'computes 42', tone: 'active', to: 'fut' }] },
        { label: 'Future (heap)', boxes: [{ id: 'fut', text: 'Future<Integer>: 42', tone: 'new' }] },
      ] },
    ],
    code: `import java.util.concurrent.*;

public class Main {
    public static void main(String[] args) throws Exception {
        ThreadPoolExecutor pool = new ThreadPoolExecutor(
            2, 4, 30, TimeUnit.SECONDS, // core, max, keepAlive
            new ArrayBlockingQueue<>(2), // bounded queue
            new ThreadPoolExecutor.AbortPolicy()); // when full: throw
        CountDownLatch release = new CountDownLatch(1);
        Runnable blocker = () -> {
            try { release.await(); } catch (InterruptedException e) { }
        };
        for (int i = 1; i <= 7; i++) {
            try {
                pool.execute(blocker);
                System.out.println("task " + i + ": threads=" + pool.getPoolSize() + ", queued=" + pool.getQueue().size());
            } catch (RejectedExecutionException e) {
                System.out.println("task " + i + ": rejected");
            }
        }
        release.countDown();
        pool.shutdown();
        System.out.println("finished: " + pool.awaitTermination(5, TimeUnit.SECONDS));

        ExecutorService fixed = Executors.newFixedThreadPool(2);
        Future<Integer> f = fixed.submit(() -> 6 * 7);
        System.out.println("answer: " + f.get());
        fixed.shutdown();
    }
}`,
    codeKind: 'runnable',
    output: 'task 1: threads=1, queued=0\ntask 2: threads=2, queued=0\ntask 3: threads=2, queued=1\ntask 4: threads=2, queued=2\ntask 5: threads=3, queued=2\ntask 6: threads=4, queued=2\ntask 7: rejected\nfinished: true\nanswer: 42',
    mistakes: [
      ['Thinking the pool grows to max before queuing.', 'It queues first. Extra threads start only when the queue is full.'],
      ['Using newFixedThreadPool or newCachedThreadPool for unbounded load.', 'Use ThreadPoolExecutor with a bounded queue and a chosen rejection policy.'],
      ['Forgetting to call shutdown().', 'Non-daemon pool threads keep the JVM alive. Shut down, or use try-with-resources (Java 19+).'],
      ['Sizing an IO-heavy pool to the number of cores.', 'IO threads mostly wait, so they need more threads, or use virtual threads.'],
    ],
    quiz: [
      { prompt: 'core=2, max=4, queue capacity=10. Two core threads are busy. A 3rd task arrives. Where does it go?', options: ['A new extra thread', 'The queue', 'Rejected'], answer: 1, why: 'The pool queues first. Extra threads start only after the queue is full.' },
      { prompt: 'What is the risk of Executors.newFixedThreadPool(10) under heavy load?', options: ['It creates unlimited threads', 'Its unbounded queue can grow until OutOfMemoryError', 'It rejects tasks after 10'], answer: 1, why: 'The thread count is fixed but the LinkedBlockingQueue has no limit.' },
      { prompt: 'Which rejection policy slows the submitter down by making it do the work?', options: ['AbortPolicy', 'CallerRunsPolicy', 'DiscardPolicy'], answer: 1, why: 'CallerRunsPolicy runs the task on the calling thread, giving natural back-pressure.' },
      { prompt: 'What does shutdown() do?', options: ['Kills running tasks at once', 'Stops accepting new tasks and lets queued ones finish', 'Blocks until all tasks finish'], answer: 1, why: 'shutdown() is not blocking and does not interrupt. awaitTermination waits; shutdownNow interrupts.' },
    ],
    deep: ['executors'],
  },
  {
    id: 'future-completablefuture', track: 'Java', unit: U6, title: 'Future and CompletableFuture',
    summary: 'Future.get() blocks. CompletableFuture lets you chain steps, combine results and handle errors without blocking.',
    why: 'A page needs a user from one service and orders from another. Calling them one after another doubles the wait. A plain Future runs them in parallel, but you still block on get(). CompletableFuture lets you describe "when both are ready, combine them" up front.',
    explain: [
      'A Future is a box for a result that is not ready yet. future.get() blocks the calling thread until the result arrives. get(timeout, unit) waits only so long.',
      'CompletableFuture.supplyAsync(supplier, executor) starts work on another thread and returns at once. You then attach callbacks that run when the value is ready.',
      'thenApply(fn) transforms the value, like map. thenCompose(fn) is for a function that itself returns a CompletableFuture; it flattens the result, like flatMap. thenCombine(other, fn) waits for two futures and merges them. allOf(...) completes when all given futures complete.',
      'For errors, exceptionally(fn) supplies a fallback value when a stage failed. handle((value, ex) -> ...) runs either way and gets both. join() is like get() but throws an unchecked CompletionException.',
      'Which thread runs the work? Without an executor, async methods use ForkJoinPool.commonPool(). That pool is shared by the whole JVM and sized to CPU cores minus one. A non-async callback like thenApply runs on the thread that completed the previous stage, or on the caller if it was already done.',
      'Blocking IO on the common pool can starve every other user of it, including parallel streams. So always pass your own executor for IO work. In Spring, use a configured TaskExecutor.',
    ],
    terms: [
      ['Future', 'A handle to a result that will be ready later. get() waits for it.'],
      ['CompletableFuture', 'A Future you can chain callbacks on and complete from code.'],
      ['Callback', 'A function you hand over now that runs later when the value is ready.'],
      ['thenCompose', 'Chain a step that returns another future, without nesting futures.'],
      ['Common ForkJoinPool', 'The JVM-wide default thread pool used when you pass no executor.'],
    ],
    analogy: 'Ordering at a food court. A Future is a buzzer: you stand there holding it until it buzzes (get blocks). A CompletableFuture is telling the counter: "when the burger is ready, add cheese (thenApply), and when the fries from the other stall are also ready, put both on one tray (thenCombine)". If the grill breaks, "give me a salad instead" (exceptionally). Passing your own executor is hiring your own runners instead of borrowing the mall\'s few shared staff.',
    scenes: [
      { line: 8, title: 'Future.get() blocks', caption: 'main waits doing nothing until the pool thread finishes. Fine once, wasteful in a chain.', zones: [
        { label: 'Thread main', boxes: [{ id: 'm', text: 'f.get(): WAITING', tone: 'muted', to: 'fu' }] },
        { label: 'Pool thread io-1', boxes: [{ id: 'p1', text: 'computes "user-42"', tone: 'active', to: 'fu' }] },
        { label: 'Futures (heap)', boxes: [{ id: 'fu', text: 'Future: not done -> "user-42"', tone: 'new' }] },
      ] },
      { line: 10, title: 'supplyAsync on your executor', caption: 'Two tasks start in parallel on io threads. main gets futures back immediately and keeps going.', zones: [
        { label: 'Thread main', boxes: [{ id: 'm', text: 'supplyAsync(..., io) x2: no wait', tone: 'active', to: 'cu' }] },
        { label: 'Pool thread io-1', boxes: [{ id: 'p1', text: 'computes "Asha"', tone: 'active', to: 'cu' }] },
        { label: 'Pool thread io-2', boxes: [{ id: 'p2', text: 'computes 3', tone: 'active', to: 'co' }] },
        { label: 'Futures (heap)', boxes: [{ id: 'cu', text: 'user: "Asha"', tone: 'new' }, { id: 'co', text: 'orders: 3', tone: 'new' }] },
      ] },
      { line: 13, title: 'thenApply transforms', caption: 'The callback runs on whichever thread completed user, or on main if user was already done.', zones: [
        { label: 'Pool thread io-1', boxes: [{ id: 'p1', text: 'runs toUpperCase', tone: 'active', to: 'up' }] },
        { label: 'Futures (heap)', boxes: [{ id: 'cu', text: 'user: "Asha"', tone: 'muted', to: 'up' }, { id: 'up', text: 'upper: "ASHA"', tone: 'new' }] },
      ] },
      { line: 15, title: 'thenCompose chains an async step', caption: 'The step returns its own future. thenCompose flattens it, so you get a CompletableFuture<String>, not a future of a future.', zones: [
        { label: 'Pool thread io-3', boxes: [{ id: 'p3', text: 'computes "Hi ASHA"', tone: 'active', to: 'gr' }] },
        { label: 'Futures (heap)', boxes: [{ id: 'up', text: 'upper: "ASHA"', tone: 'muted', to: 'gr' }, { id: 'gr', text: 'greeting: "Hi ASHA"', tone: 'new' }] },
      ] },
      { line: 16, title: 'thenCombine merges two', caption: 'The combine function runs only when both greeting and orders are done. main.join() waits for the final result.', zones: [
        { label: 'Thread main', boxes: [{ id: 'm', text: 'summary.join()', tone: 'muted', to: 'su' }] },
        { label: 'Futures (heap)', boxes: [{ id: 'gr', text: 'greeting: "Hi ASHA"', to: 'su' }, { id: 'co', text: 'orders: 3', to: 'su' }, { id: 'su', text: '"Hi ASHA, orders=3"', tone: 'new' }] },
      ] },
      { line: 21, title: 'exceptionally recovers', caption: '10 / 0 throws, so the stage completes with an exception. exceptionally turns it into -1.', zones: [
        { label: 'Pool thread io-1', boxes: [{ id: 'p1', text: '10 / 0 -> ArithmeticException', tone: 'gone', to: 'fa' }] },
        { label: 'Futures (heap)', boxes: [{ id: 'fa', text: 'completed exceptionally', tone: 'gone', to: 'rc' }, { id: 'rc', text: 'exceptionally -> -1', tone: 'new' }] },
      ] },
      { title: 'No executor? The shared common pool', caption: 'supplyAsync without an executor uses ForkJoinPool.commonPool(). A few blocking IO calls can occupy all its threads.', zones: [
        { label: 'Your IO calls', boxes: [{ id: 'y', text: 'supplyAsync(() -> callHttp())', tone: 'active', to: 'fj' }] },
        { label: 'Common ForkJoinPool (JVM-wide)', boxes: [{ id: 'fj', text: 'cores - 1 threads, all blocked', tone: 'gone' }, { id: 'ps', text: 'parallel streams: stuck waiting', tone: 'gone' }] },
      ] },
    ],
    code: `import java.util.concurrent.*;

public class Main {
    public static void main(String[] args) throws Exception {
        ExecutorService io = Executors.newFixedThreadPool(4);

        Future<String> f = io.submit(() -> "user-42");
        System.out.println("Future.get: " + f.get());

        CompletableFuture<String> user = CompletableFuture.supplyAsync(() -> "Asha", io);
        CompletableFuture<Integer> orders = CompletableFuture.supplyAsync(() -> 3, io);

        CompletableFuture<String> upper = user.thenApply(String::toUpperCase);
        CompletableFuture<String> greeting = upper.thenCompose(
            name -> CompletableFuture.supplyAsync(() -> "Hi " + name, io));
        CompletableFuture<String> summary = greeting.thenCombine(orders, (g, n) -> g + ", orders=" + n);
        System.out.println(summary.join());

        CompletableFuture<Integer> failed = CompletableFuture
            .supplyAsync(() -> 10 / 0, io)
            .exceptionally(ex -> -1);
        System.out.println("recovered: " + failed.join());

        String handled = CompletableFuture.supplyAsync(() -> "ok", io)
            .handle((value, ex) -> ex == null ? "value=" + value : "error")
            .join();
        System.out.println(handled);

        CompletableFuture.allOf(user, orders, summary).join();
        System.out.println("allOf done: " + summary.isDone());
        io.shutdown();
    }
}`,
    codeKind: 'runnable',
    output: 'Future.get: user-42\nHi ASHA, orders=3\nrecovered: -1\nvalue=ok\nallOf done: true',
    mistakes: [
      ['Calling get() right after supplyAsync, step by step.', 'Chain thenApply/thenCombine and join once at the edge (or return the future).'],
      ['Running blocking HTTP or JDBC calls on the common pool.', 'Pass your own executor as the second argument to supplyAsync.'],
      ['Using thenApply with a function that returns a CompletableFuture.', 'Use thenCompose, or you get CompletableFuture<CompletableFuture<T>>.'],
      ['Forgetting error handling, so failures vanish silently.', 'Add exceptionally or handle, and log the exception.'],
    ],
    quiz: [
      { prompt: 'Which executor does CompletableFuture.supplyAsync(supplier) use with no executor argument?', options: ['A new thread per task always', 'ForkJoinPool.commonPool()', 'The caller thread'], answer: 1, why: 'The common ForkJoinPool is the default, shared by the whole JVM.' },
      { prompt: 'Your step returns CompletableFuture<Order>. Which method chains it without nesting?', options: ['thenApply', 'thenCompose', 'thenAccept'], answer: 1, why: 'thenCompose flattens a function that returns a future, like flatMap.' },
      { prompt: 'You need the result of two independent futures together. Which method?', options: ['thenCombine', 'thenCompose', 'exceptionally'], answer: 0, why: 'thenCombine waits for both and merges their values.' },
      { prompt: 'What is the difference between exceptionally and handle?', options: ['None', 'exceptionally runs only on failure; handle runs on success and failure', 'handle runs only on failure'], answer: 1, why: 'handle receives (value, exception) every time; exceptionally only when there was an exception.' },
    ],
    deep: ['executors'],
  },
  {
    id: 'concurrent-collections', track: 'Java', unit: U6, title: 'Concurrent collections: ConcurrentHashMap and friends',
    summary: 'HashMap breaks under threads. ConcurrentHashMap locks only one bin at a time, so many threads work in parallel safely.',
    why: 'A plain HashMap shared between threads can lose entries or corrupt its table. Wrapping it with one big lock is safe but makes every thread queue for every key. Concurrent collections stay correct and still let threads work in parallel.',
    explain: [
      'Collections.synchronizedMap(map) wraps every method in one lock on the whole map. Only one thread can use it at a time, even for different keys. You must also lock it yourself while iterating.',
      'ConcurrentHashMap (CHM) never locks the whole map. Like HashMap, it is an array of bins. Putting into an empty bin uses CAS with no lock at all. Otherwise it locks only the first node of that one bin.',
      'Reads like get() take no lock. Threads working on different bins never wait for each other. Like HashMap, the default capacity is 16, and a crowded bin turns into a tree at 8 entries once the table has 64 bins.',
      'compute, computeIfAbsent and merge are atomic per key. The whole read-change-write runs while that bin is locked. get-then-put from your own code is not atomic, so prefer merge for counters.',
      'CHM does not allow null keys or null values. Otherwise get() returning null could mean "missing" or "mapped to null", and another thread could change it in between. size() is only an estimate while other threads are writing. Its iterators never throw ConcurrentModificationException; they may or may not show recent changes.',
      'CopyOnWriteArrayList copies the whole array on every write. Readers and iterators use a snapshot and never lock. It suits lists that are read a lot and changed rarely, like event listeners.',
      'BlockingQueue types: ArrayBlockingQueue (bounded array), LinkedBlockingQueue (optionally bounded), PriorityBlockingQueue (ordered by priority), DelayQueue (items become available after a delay) and SynchronousQueue (no storage; a direct hand-off).',
    ],
    terms: [
      ['Bin (bucket)', 'One slot of the map\'s internal array. Keys with the same hash slot share a bin.'],
      ['ConcurrentHashMap', 'A thread-safe map that locks per bin, not the whole map.'],
      ['Atomic per key', 'The whole update for one key runs without another thread changing that key in between.'],
      ['Copy-on-write', 'Every change makes a new copy of the array; readers keep the old snapshot.'],
      ['Weakly consistent iterator', 'Never throws ConcurrentModificationException; may or may not show concurrent changes.'],
    ],
    analogy: 'A synchronizedMap is a library with one front door and one person allowed inside at a time. ConcurrentHashMap is a library with a separate small door for each shelf. Two people at different shelves never wait for each other. Two people at the same shelf take turns. CopyOnWriteArrayList is a printed notice: to change it you print a fresh copy, while people keep reading the old one.',
    scenes: [
      { line: 9, title: 'Different keys: no waiting', caption: 'Each thread locks only the bin its key lives in. Here "home" and "cart" are in different bins.', zones: [
        { label: 'Thread A', boxes: [{ id: 'a', text: 'merge("home", 1)', tone: 'active', to: 'bh' }] },
        { label: 'ConcurrentHashMap table', boxes: [{ id: 'bh', text: 'bin 3: home (locked by A)', tone: 'active' }, { id: 'bc', text: 'bin 9: cart (locked by B)', tone: 'active' }, { id: 'bo', text: 'other bins: free', tone: 'muted' }] },
        { label: 'Thread B', boxes: [{ id: 'b', text: 'compute("cart", ...)', tone: 'active', to: 'bc' }] },
      ] },
      { line: 9, title: 'Same key: atomic merge', caption: 'Both threads update "home". B waits only for bin 3. Each merge reads, adds 1 and writes without a gap.', zones: [
        { label: 'Thread A', boxes: [{ id: 'a', text: 'merge(home): holds bin 3', tone: 'active', to: 'bh' }] },
        { label: 'ConcurrentHashMap table', boxes: [{ id: 'bh', text: 'bin 3: home = 41 -> 42', tone: 'new' }, { id: 'bc', text: 'bin 9: cart (free)', tone: 'muted' }] },
        { label: 'Thread B', boxes: [{ id: 'b', text: 'merge(home): waits for bin 3', tone: 'muted', to: 'bh' }] },
      ] },
      { title: 'synchronizedMap: one lock for all', caption: 'With Collections.synchronizedMap, B waits even though it wants a different key.', zones: [
        { label: 'Thread A', boxes: [{ id: 'a', text: 'put("home")', tone: 'active', to: 'lk' }] },
        { label: 'synchronizedMap', boxes: [{ id: 'lk', text: 'one lock: owner A', tone: 'active' }, { id: 'tb', text: 'whole table', tone: 'muted' }] },
        { label: 'Thread B', boxes: [{ id: 'b', text: 'get("cart"): BLOCKED', tone: 'gone', to: 'lk' }] },
      ] },
      { line: 21, title: 'No nulls in CHM', caption: 'put with a null value throws. That keeps get() == null meaning only "absent".', zones: [
        { label: 'Thread main', boxes: [{ id: 'm', text: 'hits.put("x", null)', tone: 'active', to: 'err' }] },
        { label: 'ConcurrentHashMap table', boxes: [{ id: 'err', text: 'NullPointerException', tone: 'gone' }] },
      ] },
      { line: 27, title: 'CopyOnWriteArrayList: snapshot reads', caption: 'The loop iterates over the old array [a, b]. Each add makes a new, longer copy. No ConcurrentModificationException.', zones: [
        { label: 'Thread main', boxes: [{ id: 'it', text: 'iterator', to: 'old' }, { id: 'ad', text: 'listeners.add("a2")', tone: 'active', to: 'nw' }] },
        { label: 'Old array (snapshot)', boxes: [{ id: 'old', text: '[a, b]', tone: 'muted' }] },
        { label: 'New array', boxes: [{ id: 'nw', text: '[a, b, a2] then [a, b, a2, b2]', tone: 'new' }] },
      ] },
      { line: 32, title: 'BlockingQueue hand-off', caption: 'take() returns job-1. poll() on an empty queue returns null at once instead of waiting.', zones: [
        { label: 'Thread main', boxes: [{ id: 'm', text: 'take() then poll()', tone: 'active', to: 'q' }] },
        { label: 'LinkedBlockingQueue', boxes: [{ id: 'q', text: '[job-1] -> []', tone: 'active' }] },
        { label: 'Console', boxes: [{ id: 'o', text: 'took job-1, poll empty: null', tone: 'new' }] },
      ] },
    ],
    code: `import java.util.*;
import java.util.concurrent.*;

public class Main {
    public static void main(String[] args) throws InterruptedException {
        ConcurrentHashMap<String, Integer> hits = new ConcurrentHashMap<>();
        Runnable work = () -> {
            for (int i = 0; i < 10_000; i++) {
                hits.merge("home", 1, Integer::sum);
                hits.compute("cart", (k, v) -> v == null ? 1 : v + 1);
            }
        };
        Thread a = new Thread(work), b = new Thread(work);
        a.start();
        b.start();
        a.join();
        b.join();
        System.out.println("home=" + hits.get("home") + ", cart=" + hits.get("cart"));

        try {
            hits.put("x", null);
        } catch (NullPointerException e) {
            System.out.println("CHM rejects null values");
        }

        List<String> listeners = new CopyOnWriteArrayList<>(List.of("a", "b"));
        for (String s : listeners) listeners.add(s + "2");
        System.out.println("listeners: " + listeners);

        BlockingQueue<String> jobs = new LinkedBlockingQueue<>();
        jobs.put("job-1");
        System.out.println("took " + jobs.take() + ", poll empty: " + jobs.poll());
    }
}`,
    codeKind: 'runnable',
    output: 'home=20000, cart=20000\nCHM rejects null values\nlisteners: [a, b, a2, b2]\ntook job-1, poll empty: null',
    mistakes: [
      ['if (!map.containsKey(k)) map.put(k, v); on a ConcurrentHashMap.', 'Two steps can interleave. Use putIfAbsent, computeIfAbsent or merge.'],
      ['Trusting size() as an exact count while other threads write.', 'Treat it as an estimate. Track exact counts separately if needed.'],
      ['Using CopyOnWriteArrayList for a list that changes often.', 'Every write copies the array. Use it only when reads far outnumber writes.'],
      ['Storing null in a ConcurrentHashMap as "no value".', 'Use a sentinel value or Optional, or remove the key.'],
    ],
    quiz: [
      { prompt: 'How does ConcurrentHashMap (Java 8+) protect writes?', options: ['One lock on the whole map', 'CAS for an empty bin, otherwise a lock on that one bin', 'No protection; it is read-only'], answer: 1, why: 'Locking per bin lets threads on different bins run in parallel.' },
      { prompt: 'What does map.put("k", null) do on a ConcurrentHashMap?', options: ['Stores null', 'Removes "k"', 'Throws NullPointerException'], answer: 2, why: 'CHM rejects null keys and values, so null from get() always means "absent".' },
      { prompt: 'Which is atomic for one key on a ConcurrentHashMap?', options: ['map.put(k, map.get(k) + 1)', 'map.merge(k, 1, Integer::sum)', 'Both'], answer: 1, why: 'merge runs the whole read-change-write inside the bin lock. get then put are two separate steps.' },
      { prompt: 'You add to a CopyOnWriteArrayList while iterating it. What happens?', options: ['ConcurrentModificationException', 'The loop sees the old snapshot; the add succeeds', 'The add is ignored'], answer: 1, why: 'The iterator works on the array that existed when it started.' },
    ],
    deep: ['concurrent-collections'],
  },
  {
    id: 'thread-safety-patterns', track: 'Java', unit: U6, title: 'Thread-safety patterns and synchronizers',
    summary: 'Avoid sharing (confinement, ThreadLocal), share only immutable data, and coordinate threads with latches, barriers and semaphores.',
    why: 'Locks are easy to get wrong. The safest shared state is no shared state, or state that never changes. When threads must still coordinate, Java has ready-made tools so you do not hand-roll wait/notify.',
    explain: [
      'Thread confinement means only one thread ever touches an object. Local variables inside a method are confined automatically, because each thread has its own stack.',
      'Immutable objects cannot change after construction: final fields, no setters, and defensive copies of mutable inputs. String and records of immutable values are examples. Any number of threads can read them with no locks.',
      'ThreadLocal gives each thread its own copy of a variable. Spring uses it to hold the current transaction and the logged-in user. In a thread pool, threads are reused, so a value left behind leaks into the next task. Always call remove() in a finally block.',
      'CountDownLatch(n) is a one-time gate. Threads call countDown(); waiters in await() pass when the count reaches zero. It cannot be reset.',
      'CyclicBarrier(n) makes n threads wait for each other at a point. When the last one arrives, an optional action runs and all continue. It then resets for the next round.',
      'Semaphore(n) holds n permits. acquire() takes one, waiting if none are left; release() gives one back. Use it to limit how many threads do something at once, like 10 database calls.',
    ],
    terms: [
      ['Thread confinement', 'Keeping an object visible to only one thread, so it needs no locking.'],
      ['Immutable object', 'An object whose state never changes after it is built.'],
      ['ThreadLocal', 'A variable where each thread sees its own separate value.'],
      ['CountDownLatch', 'A one-time gate that opens when a count reaches zero.'],
      ['CyclicBarrier', 'A meeting point where a group of threads waits for each other, reusable.'],
      ['Semaphore', 'A counter of permits that limits how many threads proceed at once.'],
    ],
    analogy: 'ThreadLocal is each worker having a personal locker: same locker number, different contents per person. Clear it at the end of your shift (remove) or the next worker finds your stuff. A CountDownLatch is a rocket launch that waits for 3 "go" checks. A CyclicBarrier is friends meeting at a gate before a hike: nobody starts until all have arrived. A Semaphore is a car park with 2 spaces and a counter at the entrance.',
    scenes: [
      { line: 15, title: 'ThreadLocal: one copy per thread', caption: 'buf is one variable, but each thread gets its own StringBuilder. Nobody sees anyone else\'s.', zones: [
        { label: 'Thread w1', boxes: [{ id: 'b1', text: 'buf.get() -> "w1"', tone: 'new' }] },
        { label: 'Thread w2', boxes: [{ id: 'b2', text: 'buf.get() -> "w2"', tone: 'new' }] },
        { label: 'Thread w3', boxes: [{ id: 'b3', text: 'buf.get() -> "w3"', tone: 'new' }] },
        { label: 'Thread main', boxes: [{ id: 'bm', text: 'buf.get() -> "" (own copy)', tone: 'muted' }] },
      ] },
      { line: 16, title: 'CyclicBarrier: wait for everyone', caption: 'w1 and w2 wait at the barrier. When w3 arrives, the action prints and all three continue.', zones: [
        { label: 'Thread w1', boxes: [{ id: 't1', text: 'await(): 1 of 3, waiting', tone: 'muted', to: 'bar' }] },
        { label: 'Thread w2', boxes: [{ id: 't2', text: 'await(): 2 of 3, waiting', tone: 'muted', to: 'bar' }] },
        { label: 'Thread w3', boxes: [{ id: 't3', text: 'await(): 3 of 3 -> run action', tone: 'active', to: 'bar' }] },
        { label: 'CyclicBarrier(3)', boxes: [{ id: 'bar', text: 'opens, then resets', tone: 'new' }] },
      ] },
      { line: 17, title: 'Semaphore: only 2 at a time', caption: 'Two threads hold permits. The third waits in acquire() until one is released.', zones: [
        { label: 'Thread w1', boxes: [{ id: 't1', text: 'has a permit', tone: 'active', to: 'sem' }] },
        { label: 'Thread w2', boxes: [{ id: 't2', text: 'has a permit', tone: 'active', to: 'sem' }] },
        { label: 'Thread w3', boxes: [{ id: 't3', text: 'acquire(): waiting', tone: 'muted', to: 'sem' }] },
        { label: 'Semaphore(2)', boxes: [{ id: 'sem', text: 'free permits: 0 of 2', tone: 'active' }] },
      ] },
      { line: 22, title: 'remove() before the thread is reused', caption: 'Pool threads live on. Without remove(), the next task on w1 would find "w1" still in its buffer.', zones: [
        { label: 'Thread w1 (pooled)', boxes: [{ id: 'b1', text: 'finally: buf.remove()', tone: 'active' }, { id: 'old', text: 'without remove: stale "w1" leaks', tone: 'gone' }] },
        { label: 'Next task on w1', boxes: [{ id: 'nx', text: 'buf.get() -> fresh ""', tone: 'new' }] },
      ] },
      { line: 27, title: 'CountDownLatch: wait for all to finish', caption: 'Each worker counts down once. main passes await() when the count hits 0.', zones: [
        { label: 'Workers', boxes: [{ id: 'w', text: 'w1, w2, w3: countDown()', tone: 'active', to: 'lat' }] },
        { label: 'CountDownLatch(3)', boxes: [{ id: 'lat', text: 'count 3 -> 2 -> 1 -> 0', tone: 'new' }] },
        { label: 'Thread main', boxes: [{ id: 'm', text: 'done.await() returns', tone: 'active', to: 'lat' }] },
      ] },
      { line: 31, title: 'main has its own copy', caption: 'All permits are back. main\'s ThreadLocal value holds only what main put in it.', zones: [
        { label: 'Console', boxes: [{ id: 'o1', text: 'latch: all 3 finished' }, { id: 'o2', text: 'free permits: 2' }, { id: 'o3', text: 'main\'s own buffer: main', tone: 'new' }] },
      ] },
    ],
    code: `import java.util.concurrent.*;

public class Main {
    static final ThreadLocal<StringBuilder> buf = ThreadLocal.withInitial(StringBuilder::new);

    public static void main(String[] args) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(3);
        CountDownLatch done = new CountDownLatch(3);
        CyclicBarrier start = new CyclicBarrier(3, () -> System.out.println("barrier: all 3 arrived"));
        Semaphore permits = new Semaphore(2);
        for (int i = 1; i <= 3; i++) {
            String name = "w" + i;
            pool.execute(() -> {
                try {
                    buf.get().append(name);
                    start.await();
                    permits.acquire(); // at most 2 threads past here at once
                    permits.release();
                } catch (Exception e) {
                    throw new RuntimeException(e);
                } finally {
                    buf.remove();
                    done.countDown();
                }
            });
        }
        done.await();
        System.out.println("latch: all 3 finished");
        System.out.println("free permits: " + permits.availablePermits());
        buf.get().append("main");
        System.out.println("main's own buffer: " + buf.get());
        pool.shutdown();
    }
}`,
    codeKind: 'runnable',
    output: 'barrier: all 3 arrived\nlatch: all 3 finished\nfree permits: 2\nmain\'s own buffer: main',
    mistakes: [
      ['Setting a ThreadLocal in a pooled thread and never clearing it.', 'Call remove() in finally, or the value leaks into the next request.'],
      ['"Immutable" class with a final List field that callers can still modify.', 'Copy inputs with List.copyOf and never expose the mutable list.'],
      ['Reusing a CountDownLatch for a second round.', 'A latch is one-shot. Create a new one, or use a CyclicBarrier.'],
      ['Calling release() on a Semaphore without a matching acquire().', 'Put release() in finally right after a successful acquire().'],
    ],
    quiz: [
      { prompt: 'Why can a ThreadLocal leak data between requests in a thread pool?', options: ['ThreadLocal is shared by all threads', 'Pool threads are reused, so an un-removed value stays for the next task', 'The GC never collects ThreadLocals'], answer: 1, why: 'The value lives as long as the thread. Pooled threads live a long time, so call remove().' },
      { prompt: 'Which tool lets 3 threads wait for each other, then all continue, and can be reused?', options: ['CountDownLatch', 'CyclicBarrier', 'Semaphore'], answer: 1, why: 'A barrier is a reusable meeting point. A latch is one-shot and waiters do not count down.' },
      { prompt: 'You want at most 10 threads calling a slow API at once. Which tool?', options: ['Semaphore(10)', 'CountDownLatch(10)', 'ThreadLocal'], answer: 0, why: 'A semaphore with 10 permits limits concurrent access.' },
      { prompt: 'Why do immutable objects need no locks?', options: ['The JVM locks them automatically', 'Nothing can change, so there is no write to race with', 'They live on the stack'], answer: 1, why: 'Races need at least one writer. Immutable objects have none after construction.' },
    ],
    deep: ['locks'],
  },
  {
    id: 'java-8-to-21', track: 'Java', unit: U7, title: 'Java 8 to 21: the features interviewers ask about',
    summary: 'A timeline of what each Java version added, with tiny examples you can recognise in code.',
    why: 'Interviewers often ask "what changed after Java 8?" or "why did you move to 17 or 21?". Real codebases mix old and new styles. Knowing which version brought which feature helps you read code and explain upgrade choices.',
    explain: [
      'An LTS (long-term support) release gets years of updates, so companies run those. The LTS releases are 8, 11, 17, 21 and 25. A new version ships every six months.',
      'Java 8 (2014) changed how Java is written. It added lambdas, the Stream API, Optional, default methods in interfaces, and java.time for dates.',
      'Java 9 added the module system and factory methods like List.of, Set.of and Map.of. They create immutable collections. Java 10 added var for local variables; the compiler infers the type, and it is still static typing.',
      'Java 11 (LTS) added String helpers: isBlank, strip, lines and repeat. It also made the new HttpClient standard and added Files.readString.',
      'Java 14 made switch expressions final: arrow cases, several labels per case, and a value returned with no fall-through. Java 15 added text blocks: multi-line strings between triple quotes.',
      'Java 16 added records and pattern matching for instanceof, which tests and casts in one step. Java 17 (LTS) added sealed classes, which list exactly which classes may extend them.',
      'Java 21 (LTS) added virtual threads, pattern matching in switch, record patterns that take a record apart, and sequenced collections. Sequenced collections add getFirst, getLast and reversed to List, Deque and LinkedHashMap.',
      'Java 25 (LTS, September 2025) made ScopedValue final, while StructuredTaskScope is still a preview. Unit 14 covers Java 25 together with Spring Boot 4.',
    ],
    terms: [
      ['LTS', 'Long-term support: a release that gets fixes for years. 8, 11, 17, 21 and 25.'],
      ['Lambda', 'A short anonymous function, like n -> n * 10.'],
      ['var', 'Lets the compiler infer a local variable\'s type. The type is still fixed at compile time.'],
      ['Switch expression', 'A switch that returns a value, using case X -> result with no fall-through.'],
      ['Text block', 'A multi-line string literal written between """ quotes.'],
      ['Pattern matching', 'Test an object\'s type and pull out its parts in one step.'],
    ],
    analogy: 'Think of Java versions as phone OS updates. Java 8 was the big redesign everyone remembers (lambdas and streams). 11, 17 and 21 are the long-support updates most companies install. Each one between them adds a few handy features, which later become standard in the next long-support version.',
    scenes: [
      { line: 9, title: 'Java 8 (2014, LTS)', caption: 'Lambdas and streams turn a loop into a pipeline: 3, 1, 2 become 30, 10, 20, summed to 60.', zones: [
        { label: 'Timeline', boxes: [{ id: 'j8', text: 'Java 8: lambdas, streams, Optional', tone: 'active' }, { id: 'j8b', text: 'default methods, java.time', tone: 'active' }] },
        { label: 'Your code', boxes: [{ id: 'c', text: 'stream().mapToInt(n -> n * 10).sum()', tone: 'new', to: 'r' }] },
        { label: 'Result', boxes: [{ id: 'r', text: '60', tone: 'new' }] },
      ] },
      { line: 10, title: 'Java 9 and 10', caption: 'List.of makes an immutable list. var lets the compiler work out that name is a String.', zones: [
        { label: 'Timeline', boxes: [{ id: 'j8', text: 'Java 8', tone: 'muted' }, { id: 'j9', text: 'Java 9: modules, List.of / Map.of', tone: 'active' }, { id: 'j10', text: 'Java 10: var', tone: 'active' }] },
        { label: 'Your code', boxes: [{ id: 'c', text: 'var name = ... -> String "guest"', tone: 'new' }] },
      ] },
      { line: 12, title: 'Java 11 (LTS)', caption: 'strip removes spaces, repeat copies, isBlank checks for only whitespace.', zones: [
        { label: 'Timeline', boxes: [{ id: 'j11', text: 'Java 11 LTS: String helpers', tone: 'active' }, { id: 'j11b', text: 'HttpClient, Files.readString', tone: 'active' }] },
        { label: 'Result', boxes: [{ id: 'r', text: 'hi|abab|true', tone: 'new' }] },
      ] },
      { line: 14, title: 'Java 14 and 15', caption: 'The switch returns a value with no break and no fall-through. The text block keeps the JSON readable.', zones: [
        { label: 'Timeline', boxes: [{ id: 'j14', text: 'Java 14: switch expressions', tone: 'active' }, { id: 'j15', text: 'Java 15: text blocks """', tone: 'active' }] },
        { label: 'Result', boxes: [{ id: 'r', text: '0 {"day": "SAT"}', tone: 'new' }] },
      ] },
      { line: 22, title: 'Java 16 and 17', caption: 'instanceof Point p tests and casts in one step. Records and sealed types model data safely.', zones: [
        { label: 'Timeline', boxes: [{ id: 'j16', text: 'Java 16: records, instanceof pattern', tone: 'active' }, { id: 'j17', text: 'Java 17 LTS: sealed classes', tone: 'active' }] },
        { label: 'Heap', boxes: [{ id: 'p', text: 'Point[x=1, y=2]', tone: 'new' }] },
        { label: 'Result', boxes: [{ id: 'r', text: 'x=1', tone: 'new' }] },
      ] },
      { line: 24, title: 'Java 21 (LTS)', caption: 'switch matches the record\'s shape and pulls out x and y. reversed() and getFirst() come from sequenced collections.', zones: [
        { label: 'Timeline', boxes: [{ id: 'j21', text: 'Java 21 LTS: virtual threads', tone: 'active' }, { id: 'j21b', text: 'pattern switch, record patterns', tone: 'active' }, { id: 'j21c', text: 'sequenced collections', tone: 'active' }] },
        { label: 'Result', boxes: [{ id: 'r', text: 'point 1,2 then 3', tone: 'new' }] },
      ] },
    ],
    code: `import java.util.List;
import java.util.Optional;

public class Main {
    record Point(int x, int y) {}

    public static void main(String[] args) {
        List<Integer> nums = List.of(3, 1, 2); // Java 9
        int sum = nums.stream().mapToInt(n -> n * 10).sum(); // Java 8
        var name = Optional.ofNullable((String) null).orElse("guest"); // 8 + 10
        System.out.println(sum + " " + name);
        System.out.println("  hi  ".strip() + "|" + "ab".repeat(2) + "|" + "   ".isBlank()); // 11
        String day = "SAT";
        int hours = switch (day) { // 14
            case "SAT", "SUN" -> 0;
            default -> 8;
        };
        String json = """
            {"day": "%s"}""".formatted(day); // 15
        System.out.println(hours + " " + json);
        Object o = new Point(1, 2); // 16: record
        if (o instanceof Point p) System.out.println("x=" + p.x()); // 16
        String desc = switch (o) { // 21: pattern switch
            case Point(int x, int y) when x == y -> "diagonal";
            case Point(int x, int y) -> "point " + x + "," + y;
            default -> "other";
        };
        System.out.println(desc);
        System.out.println(List.of(1, 2, 3).reversed().getFirst()); // 21
    }
}`,
    codeKind: 'runnable',
    output: '60 guest\nhi|abab|true\n0 {"day": "SAT"}\nx=1\npoint 1,2\n3',
    mistakes: [
      ['Saying var makes Java dynamically typed.', 'var is inferred once at compile time. The type can never change.'],
      ['Calling add() on a List.of(...) list.', 'It is immutable and throws UnsupportedOperationException. Copy into new ArrayList<>(...) first.'],
      ['Saying "Java 8 is still the latest LTS".', '11, 17, 21 and 25 are newer LTS releases. Spring Boot 3 and 4 both need Java 17+.'],
    ],
    quiz: [
      { prompt: 'Which version introduced records as a final feature?', options: ['Java 8', 'Java 16', 'Java 21'], answer: 1, why: 'Records were finalised in Java 16. Record patterns in switch came in 21.' },
      { prompt: 'Which of these are LTS releases?', options: ['9, 10, 12', '8, 11, 17, 21', '14, 15, 16'], answer: 1, why: '8, 11, 17, 21 (and 25) are LTS. The others are short-lived feature releases.' },
      { prompt: 'What does var x = new ArrayList<String>(); give x?', options: ['A type that can change later', 'The fixed type ArrayList<String>', 'Object'], answer: 1, why: 'The compiler infers the type once. It is still statically typed.' },
      { prompt: 'Which Java 21 feature adds getFirst() and reversed() to List?', options: ['Sequenced collections', 'Virtual threads', 'Text blocks'], answer: 0, why: 'Sequenced collections (Java 21) add a common API for ordered collections.' },
    ],
    deep: ['language'],
  },
  {
    id: 'records-sealed', track: 'Java', unit: U7, title: 'Records, sealed types and pattern-matching switch',
    summary: 'Records are one-line data classes. Sealed types fix the list of subclasses, so a switch can cover them all with no default.',
    why: 'A plain data class needs a constructor, getters, equals, hashCode and toString: about 50 lines that are easy to get wrong. And with a class hierarchy, adding a new subclass silently breaks every if-else chain that forgot it. Records and sealed types fix both.',
    explain: [
      'record Rect(double w, double h) {} declares a data carrier. The compiler generates private final fields, a canonical constructor, accessors w() and h(), and equals, hashCode and toString.',
      'Two records are equal when all their components are equal. So two Rect(2, 3) objects are equal and have the same hashCode. That makes records good map keys and DTOs.',
      'A compact constructor, written Rect { ... } with no parameter list, runs validation before the fields are set. You can also add methods and static factories. You cannot add instance fields, and records cannot extend another class.',
      'Records are only shallowly immutable. The field cannot point to a new list, but the list it points to can still change. Copy inputs with List.copyOf to make them truly immutable.',
      'A sealed interface lists exactly which types may implement it: sealed interface Shape permits Circle, Square, Rect. Any other implementation is a compile error. Each permitted subclass must be final, sealed or non-sealed; records are final already.',
      'A switch over a sealed type can check each case with type patterns or record patterns. If you cover every permitted type, the compiler knows the switch is exhaustive and needs no default. Add a new shape later and every such switch fails to compile until you handle it.',
    ],
    terms: [
      ['Record', 'A compact, final data class whose fields, constructor, equals, hashCode and toString are generated.'],
      ['Component', 'One field listed in a record header, like w in Rect(double w, double h).'],
      ['Compact constructor', 'A record constructor without a parameter list, used to validate or normalise inputs.'],
      ['Shallow immutability', 'The fields cannot be reassigned, but objects they point to may still change.'],
      ['Sealed type', 'A class or interface that names exactly which types may extend or implement it.'],
      ['Exhaustive switch', 'A switch that handles every possible case, checked by the compiler.'],
    ],
    analogy: 'A record is a printed form: once filled in, the fields cannot be rewritten, and two forms with the same answers count as equal. If one answer is "see attached folder", someone can still change the folder (shallow immutability). A sealed type is a restaurant menu with exactly three dishes; the kitchen checklist (exhaustive switch) must have a step for each, and adding a fourth dish forces the checklist to be updated.',
    scenes: [
      { line: 8, title: 'What a record generates', caption: 'One line declares Rect. The compiler writes the boring parts for you.', zones: [
        { label: 'You write', boxes: [{ id: 'src', text: 'record Rect(double w, double h)', tone: 'active', to: 'g1' }] },
        { label: 'Compiler generates', boxes: [{ id: 'g1', text: 'private final w, h + constructor', tone: 'new' }, { id: 'g2', text: 'accessors w(), h()', tone: 'new' }, { id: 'g3', text: 'equals, hashCode, toString', tone: 'new' }] },
      ] },
      { line: 23, title: 'Equal by value', caption: 'a and b are two objects, but every component matches, so equals is true and hashCodes match.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'va', text: 'a', to: 'ra' }, { id: 'vb', text: 'b', to: 'rb' }] },
        { label: 'Heap', boxes: [{ id: 'ra', text: 'Rect[w=2.0, h=3.0]' }, { id: 'rb', text: 'Rect[w=2.0, h=3.0]' }] },
        { label: 'Result', boxes: [{ id: 'r', text: 'equals=true sameHash=true', tone: 'new' }] },
      ] },
      { line: 10, title: 'Compact constructor validates', caption: 'new Rect(-1, 2) runs the check first. It throws, so no object is ever created.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'call', text: 'new Rect(-1, 2)', tone: 'active', to: 'cc' }] },
        { label: 'Compact constructor', boxes: [{ id: 'cc', text: 'w <= 0 -> throw', tone: 'active' }, { id: 'ex', text: 'IllegalArgumentException', tone: 'gone' }] },
        { label: 'Heap', boxes: [{ id: 'none', text: 'no Rect created', tone: 'gone' }] },
      ] },
      { line: 32, title: 'Shallow immutability', caption: 'bag.items can never point elsewhere, but the ArrayList it points to still changes.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'vi', text: 'items', to: 'lst' }, { id: 'vbag', text: 'bag', to: 'bg' }] },
        { label: 'Heap', boxes: [{ id: 'bg', text: 'Bag: final items ref', to: 'lst' }, { id: 'lst', text: 'ArrayList [pen, cup]', tone: 'active' }] },
      ] },
      { line: 5, title: 'Sealed: a closed list', caption: 'Only Circle, Square and Rect may implement Shape. A Triangle elsewhere would not compile.', zones: [
        { label: 'sealed interface Shape', boxes: [{ id: 'sh', text: 'permits Circle, Square, Rect', tone: 'active' }] },
        { label: 'Allowed', boxes: [{ id: 'c', text: 'record Circle', tone: 'new' }, { id: 's', text: 'record Square', tone: 'new' }, { id: 'r', text: 'record Rect', tone: 'new' }] },
        { label: 'Rejected', boxes: [{ id: 't', text: 'class Triangle implements Shape', tone: 'gone' }] },
      ] },
      { line: 15, title: 'Exhaustive switch, no default', caption: 'The compiler sees all three permitted types covered. case Rect(double w, double h) also unpacks the fields.', zones: [
        { label: 'switch (s)', boxes: [{ id: 'k1', text: 'case Circle c -> PI * r * r' }, { id: 'k2', text: 'case Square sq -> side * side' }, { id: 'k3', text: 'case Rect(w, h) -> w * h', tone: 'active' }, { id: 'k4', text: 'no default needed', tone: 'new' }] },
        { label: 'Result', boxes: [{ id: 'out', text: '4.0, 6.0, 3.14' }] },
      ] },
    ],
    code: `import java.util.ArrayList;
import java.util.List;

public class Main {
    sealed interface Shape permits Circle, Square, Rect {}
    record Circle(double r) implements Shape {}
    record Square(double side) implements Shape {}
    record Rect(double w, double h) implements Shape {
        Rect {
            if (w <= 0 || h <= 0) throw new IllegalArgumentException("size must be > 0");
        }
    }
    record Bag(List<String> items) {}
    static double area(Shape s) {
        return switch (s) {
            case Circle c -> Math.PI * c.r() * c.r();
            case Square sq -> sq.side() * sq.side();
            case Rect(double w, double h) -> w * h;
        };
    }
    public static void main(String[] args) {
        Rect a = new Rect(2, 3), b = new Rect(2, 3);
        System.out.println(a + " equals=" + a.equals(b) + " sameHash=" + (a.hashCode() == b.hashCode()));
        for (Shape s : List.of(new Square(2), a, new Circle(1))) System.out.println(Math.round(area(s) * 100) / 100.0);
        try {
            new Rect(-1, 2);
        } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }
        List<String> items = new ArrayList<>(List.of("pen"));
        Bag bag = new Bag(items);
        items.add("cup");
        System.out.println(bag);
    }
}`,
    codeKind: 'runnable',
    output: 'Rect[w=2.0, h=3.0] equals=true sameHash=true\n4.0\n6.0\n3.14\nrejected: size must be > 0\nBag[items=[pen, cup]]',
    mistakes: [
      ['Calling getW() on a record.', 'Accessors use the component name: rect.w().'],
      ['Assuming a record with a List field is fully immutable.', 'Copy it in a compact constructor: items = List.copyOf(items);'],
      ['Adding default to a switch over a sealed type.', 'Leave it out, so the compiler flags any new subtype you forget to handle.'],
      ['Using a record as a JPA entity.', 'Entities need a no-arg constructor and mutable fields. Use records for DTOs and projections.'],
    ],
    quiz: [
      { prompt: 'new Rect(2, 3).equals(new Rect(2, 3)) for record Rect(double w, double h)?', options: ['false: different objects', 'true: records compare components', 'Compile error'], answer: 1, why: 'Records generate equals and hashCode from all components.' },
      { prompt: 'What is a compact constructor used for?', options: ['Adding new fields', 'Validating or normalising arguments before fields are set', 'Making the record mutable'], answer: 1, why: 'Rect { ... } runs checks; the fields are then assigned automatically.' },
      { prompt: 'Why can a switch over a sealed interface skip default?', options: ['Sealed types cannot be null', 'The compiler knows every permitted subtype, so it can check that all are covered', 'default is not allowed in Java 21'], answer: 1, why: 'Exhaustiveness is checked at compile time against the permits list.' },
      { prompt: 'record Bag(List<String> items). After creating bag, you add to the original list. What does bag show?', options: ['The old contents', 'The new item too', 'An exception'], answer: 1, why: 'Records are shallowly immutable. The reference is final, but the list itself can still change.' },
    ],
    deep: ['language'],
  },
  {
    id: 'virtual-threads', track: 'Java', unit: U7, title: 'Virtual threads (Java 21)',
    summary: 'Virtual threads are cheap threads managed by the JVM. When one blocks on IO, it steps off its carrier thread so another can run.',
    why: 'A web server that gives each request a thread runs out of threads at a few thousand, because each OS thread is expensive. The usual escape was complex async code with callbacks. Virtual threads let you write simple blocking code and still handle huge numbers of waiting requests.',
    explain: [
      'A platform thread is the classic Java thread. Each one is a thin wrapper around one OS thread. It reserves a large stack (about 1 MB by default) and is slow to create, so you can have thousands, not millions.',
      'A virtual thread is a lightweight thread managed by the JVM. Its stack lives on the heap and grows only as needed. You can create millions of them.',
      'Virtual threads run on a small pool of platform threads called carrier threads, a ForkJoinPool with about one per CPU core. Running on a carrier is called being mounted.',
      'When a virtual thread blocks on IO, a lock or sleep, the JVM unmounts it. It saves its stack to the heap and frees the carrier for another virtual thread. When the IO is ready, it is mounted again, maybe on a different carrier.',
      'So virtual threads help when you have many tasks that mostly wait, like HTTP calls or database queries. They do not make CPU-heavy work faster; there are still only as many carriers as cores. Spring Boot 3.2+ can use them with spring.threads.virtual.enabled=true.',
      'Create them with Thread.ofVirtual().start(...) or Executors.newVirtualThreadPerTaskExecutor(), which makes one new virtual thread per task. Never pool virtual threads. They are cheap to create; to limit access to a resource, use a Semaphore.',
      'Pinning means a virtual thread cannot unmount and holds its carrier while blocked. In Java 21 to 23, blocking inside synchronized caused pinning. Java 24 fixed that. Calls into native code still pin, and some file IO briefly occupies a carrier.',
    ],
    terms: [
      ['Platform thread', 'A normal Java thread backed one-to-one by an OS thread.'],
      ['Virtual thread', 'A lightweight JVM-managed thread whose stack lives on the heap.'],
      ['Carrier thread', 'A platform thread that runs (carries) virtual threads.'],
      ['Mount / unmount', 'Put a virtual thread onto a carrier to run, or take it off while it waits.'],
      ['Pinning', 'A virtual thread stuck to its carrier, so the carrier cannot run others while it blocks.'],
    ],
    analogy: 'Carrier threads are a few taxis. Virtual threads are passengers. When a passenger stops to wait in a long shop queue (blocking IO), they get out and the taxi picks up someone else. When they are done, any free taxi picks them up again. A platform thread is a private chauffeur who waits outside the shop the whole time. Pinning is a passenger who refuses to leave the taxi while waiting.',
    scenes: [
      { line: 8, title: 'Platform vs virtual', caption: 'A platform thread costs an OS thread and a big stack. A virtual thread is a small object on the heap.', zones: [
        { label: 'Platform threads', boxes: [{ id: 'p', text: '1 Java thread = 1 OS thread', tone: 'muted' }, { id: 'ps', text: '~1 MB stack reserved each', tone: 'muted' }] },
        { label: 'Virtual threads', boxes: [{ id: 'v', text: 'vt-1: small, JVM-managed', tone: 'new', to: 'hs' }] },
        { label: 'Heap', boxes: [{ id: 'hs', text: 'vt-1 stack chunks (grow as needed)', tone: 'new' }] },
      ] },
      { line: 13, title: 'One virtual thread per task', caption: 'The executor creates a fresh virtual thread for each of the 10,000 tasks. No pool, no queue.', zones: [
        { label: 'Thread main', boxes: [{ id: 'm', text: 'submit x 10,000', tone: 'active', to: 'v1' }] },
        { label: 'Virtual threads', boxes: [{ id: 'v1', text: 'V1', tone: 'new' }, { id: 'v2', text: 'V2', tone: 'new' }, { id: 'vn', text: '... V10000', tone: 'new' }] },
        { label: 'Carrier threads (ForkJoinPool)', boxes: [{ id: 'c1', text: 'carrier-1', tone: 'muted' }, { id: 'c2', text: 'carrier-2', tone: 'muted' }] },
      ] },
      { line: 16, title: 'Mounted: running on a carrier', caption: 'V1 runs on carrier-1 and V2 on carrier-2. Only as many run at once as there are carriers.', zones: [
        { label: 'Virtual threads', boxes: [{ id: 'v1', text: 'V1: running', tone: 'active', to: 'c1' }, { id: 'v2', text: 'V2: running', tone: 'active', to: 'c2' }, { id: 'vn', text: 'others: waiting their turn', tone: 'muted' }] },
        { label: 'Carrier threads (ForkJoinPool)', boxes: [{ id: 'c1', text: 'carrier-1' }, { id: 'c2', text: 'carrier-2' }] },
      ] },
      { line: 16, title: 'Blocking call: unmount', caption: 'V1 calls sleep (or waits for IO). Its stack is saved to the heap and carrier-1 picks up V3.', zones: [
        { label: 'Virtual threads', boxes: [{ id: 'v1', text: 'V1: blocked, unmounted', tone: 'muted', to: 'hs' }, { id: 'v3', text: 'V3: now running', tone: 'new', to: 'c1' }] },
        { label: 'Carrier threads (ForkJoinPool)', boxes: [{ id: 'c1', text: 'carrier-1: free again', tone: 'active' }] },
        { label: 'Heap', boxes: [{ id: 'hs', text: 'V1 stack saved here', tone: 'new' }] },
      ] },
      { line: 17, title: 'IO ready: mount again', caption: 'When V1\'s sleep ends, it is scheduled again, maybe on a different carrier, and returns 1.', zones: [
        { label: 'Virtual threads', boxes: [{ id: 'v1', text: 'V1: resumes, return 1', tone: 'active', to: 'c2' }] },
        { label: 'Carrier threads (ForkJoinPool)', boxes: [{ id: 'c2', text: 'carrier-2', tone: 'active' }] },
        { label: 'Heap', boxes: [{ id: 'hs', text: 'V1 stack restored', tone: 'muted' }] },
      ] },
      { title: 'Pinning caveat', caption: 'During a native call the virtual thread cannot unmount. The carrier is stuck until it returns.', zones: [
        { label: 'Virtual threads', boxes: [{ id: 'v1', text: 'V1: inside native code, blocked', tone: 'gone', to: 'c1' }] },
        { label: 'Carrier threads (ForkJoinPool)', boxes: [{ id: 'c1', text: 'carrier-1: pinned, cannot help', tone: 'gone' }] },
        { label: 'Note', boxes: [{ id: 'n', text: 'synchronized pinning fixed in Java 24', tone: 'muted' }] },
      ] },
      { line: 25, title: 'Many waits overlap', caption: '10,000 tasks that each sleep 100 ms finish in well under 10 seconds. Run one after another, they would take over 16 minutes.', zones: [
        { label: 'Console', boxes: [{ id: 'o1', text: 'tasks done: 10000', tone: 'new' }, { id: 'o2', text: '... took under 10 s: true', tone: 'new' }] },
      ] },
    ],
    code: `import java.time.Duration;
import java.util.List;
import java.util.concurrent.*;
import java.util.stream.IntStream;

public class Main {
    public static void main(String[] args) throws Exception {
        Thread vt = Thread.ofVirtual().name("vt-1").start(() -> {});
        vt.join();
        System.out.println("isVirtual: " + vt.isVirtual() + ", daemon: " + vt.isDaemon());

        long start = System.nanoTime();
        try (ExecutorService exec = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Future<Integer>> results = IntStream.range(0, 10_000)
                .mapToObj(i -> exec.submit(() -> {
                    Thread.sleep(Duration.ofMillis(100)); // blocking: the virtual thread unmounts
                    return 1;
                }))
                .toList();
            int total = 0;
            for (Future<Integer> f : results) total += f.get();
            System.out.println("tasks done: " + total);
        }
        long ms = (System.nanoTime() - start) / 1_000_000;
        System.out.println("10,000 sleeping tasks took under 10 s: " + (ms < 10_000));
    }
}`,
    codeKind: 'runnable',
    output: 'isVirtual: true, daemon: true\ntasks done: 10000\n10,000 sleeping tasks took under 10 s: true',
    mistakes: [
      ['Putting virtual threads in a fixed-size pool.', 'Create one per task (newVirtualThreadPerTaskExecutor). Limit resources with a Semaphore.'],
      ['Using virtual threads to speed up CPU-heavy work.', 'CPU work is limited by cores. Use a platform pool sized to cores, or parallel streams.'],
      ['Storing big objects in ThreadLocals with millions of virtual threads.', 'Each virtual thread gets its own copy. Keep them small, or pass data explicitly.'],
      ['Assuming nothing can pin a carrier.', 'Native calls still pin. Before Java 24, blocking inside synchronized pinned too.'],
    ],
    quiz: [
      { prompt: 'What happens when a virtual thread blocks on a socket read?', options: ['Its carrier thread blocks too', 'It unmounts, freeing the carrier for another virtual thread', 'The JVM throws an exception'], answer: 1, why: 'The JVM parks the virtual thread and saves its stack to the heap; the carrier is reused.' },
      { prompt: 'Which workload benefits most from virtual threads?', options: ['Image resizing on all cores', 'Thousands of requests each waiting on HTTP or JDBC calls', 'A single long math calculation'], answer: 1, why: 'Virtual threads shine when tasks spend most time waiting, not computing.' },
      { prompt: 'Should you create a pool of 200 virtual threads and reuse them?', options: ['Yes, pooling is always better', 'No, they are cheap; create one per task and limit resources with a Semaphore', 'Yes, because they are expensive to create'], answer: 1, why: 'Pooling defeats their purpose. Use a Semaphore to cap concurrent access to a resource.' },
      { prompt: 'What runs a virtual thread\'s code on the CPU?', options: ['A carrier (platform) thread', 'The garbage collector', 'A dedicated OS thread per virtual thread'], answer: 0, why: 'Virtual threads are mounted on carrier threads from a ForkJoinPool.' },
    ],
    deep: ['executors'],
  },
];
