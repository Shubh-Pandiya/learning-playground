import type { BasicLesson } from './types';

/** Model lesson: every Basics lesson follows this shape and tone. */
export const JAVA_CORE: BasicLesson[] = [
  {
    id: 'jdk-jre-jvm', track: 'Java', unit: '1. How Java runs', title: 'JDK, JRE and JVM: from .java file to running program',
    summary: 'You write text. The compiler turns it into bytecode. The JVM runs the bytecode.',
    why: 'A computer cannot read Java text. Each kind of computer also speaks a different machine language. Java solves this with one middle language (bytecode) that a program called the JVM can run on any computer.',
    explain: [
      'You write code in a file called Main.java. This is plain text.',
      'The compiler (javac) reads that text. It checks for mistakes and writes a new file, Main.class. That file holds bytecode.',
      'The JVM is a program on your computer. It reads the bytecode and runs it. Windows, Mac and Linux each have their own JVM, but they all read the same bytecode. That is why people say "write once, run anywhere".',
      'The JVM starts by running bytecode slowly, one instruction at a time. When a method runs many times, the JIT compiler turns it into fast machine code.',
      'The JDK is the full toolbox for developers: javac, the JVM, and tools. The JRE was the smaller "just run it" package. Since Java 11 you normally install only a JDK.',
    ],
    terms: [
      ['Compiler (javac)', 'A program that turns your Java text into bytecode.'],
      ['Bytecode', 'Simple instructions inside a .class file. The JVM understands them; your CPU does not.'],
      ['JVM', 'Java Virtual Machine: the program that loads and runs bytecode.'],
      ['JIT', 'Just-In-Time compiler: inside the JVM, it turns busy ("hot") methods into fast machine code while the program runs.'],
      ['JDK', 'Java Development Kit: compiler + JVM + developer tools.'],
      ['JRE', 'Java Runtime Environment: older name for the JVM + core library, without the compiler.'],
    ],
    analogy: 'A recipe written in English (your .java file) is translated into a standard picture-card format (bytecode). Any kitchen in the world has a cook (the JVM) who can follow picture cards. If you cook the same dish every day, the cook memorises it and gets faster (the JIT).',
    scenes: [
      { line: 1, title: 'You write text', caption: 'Main.java is only text on disk. Nothing runs yet.', zones: [
        { label: 'Your disk', boxes: [{ id: 'src', text: 'Main.java (text)', tone: 'active' }] },
        { label: 'Compiler', boxes: [{ id: 'javac', text: 'javac', tone: 'muted' }] },
        { label: 'JVM', boxes: [{ id: 'jvm', text: 'not started', tone: 'muted' }] },
      ] },
      { line: 1, title: 'javac compiles', caption: 'javac checks the code and writes Main.class with bytecode. A typing mistake would stop here as a compile error.', zones: [
        { label: 'Your disk', boxes: [{ id: 'src', text: 'Main.java (text)', to: 'javac' }, { id: 'cls', text: 'Main.class (bytecode)', tone: 'new' }] },
        { label: 'Compiler', boxes: [{ id: 'javac', text: 'javac: check + translate', tone: 'active', to: 'cls' }] },
        { label: 'JVM', boxes: [{ id: 'jvm', text: 'not started', tone: 'muted' }] },
      ] },
      { line: 2, title: 'JVM loads the class', caption: 'Running "java Main" starts the JVM. It loads Main.class into memory and finds main.', zones: [
        { label: 'Your disk', boxes: [{ id: 'cls', text: 'Main.class (bytecode)', to: 'loader' }] },
        { label: 'JVM', boxes: [{ id: 'loader', text: 'Class loader', tone: 'active', to: 'main' }, { id: 'main', text: 'main() found', tone: 'new' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: '(empty)', tone: 'muted' }] },
      ] },
      { line: 3, title: 'JVM runs the bytecode', caption: 'The interpreter runs each instruction. println sends text to the screen.', zones: [
        { label: 'JVM', boxes: [{ id: 'interp', text: 'Interpreter runs main()', tone: 'active', to: 'out' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: 'Hello, JVM', tone: 'new' }] },
      ] },
      { line: 3, title: 'Hot code gets faster', caption: 'If a method ran thousands of times, the JIT would compile it to machine code. The next calls skip the interpreter.', zones: [
        { label: 'JVM', boxes: [{ id: 'interp', text: 'Interpreter (slow, flexible)', tone: 'muted' }, { id: 'jit', text: 'JIT: hot method -> machine code', tone: 'active', to: 'cpu' }] },
        { label: 'CPU', boxes: [{ id: 'cpu', text: 'Runs machine code directly', tone: 'new' }] },
      ] },
    ],
    code: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello, JVM");\n    }\n}',
    codeKind: 'runnable',
    output: 'Hello, JVM',
    mistakes: [
      ['Thinking Java code runs directly on the CPU.', 'Say: javac makes bytecode; the JVM interprets it and the JIT compiles hot parts to machine code.'],
      ['Saying "the JVM compiles Java source".', 'javac compiles source. The JVM loads and runs bytecode.'],
      ['Installing only a "JRE" for development.', 'Install a JDK. It includes the compiler and the JVM.'],
    ],
    quiz: [
      { prompt: 'Which file does the JVM actually run?', options: ['Main.java', 'Main.class', 'The JDK'], answer: 1, why: 'The JVM reads bytecode from .class files. The .java file is input for javac.' },
      { prompt: 'Why can the same Main.class run on Windows and Linux?', options: ['Bytecode is machine code for every CPU', 'Each OS has its own JVM that reads the same bytecode', 'javac compiles separately for each OS at run time'], answer: 1, why: 'Bytecode is a common format. Each platform ships a JVM that understands it.' },
      { prompt: 'What does the JIT compiler do?', options: ['Checks syntax before running', 'Turns frequently used methods into fast machine code while running', 'Deletes unused objects'], answer: 1, why: 'The JIT speeds up hot code at run time. Syntax is checked by javac; deleting objects is GC work.' },
    ],
    deep: ['jvm'],
  },
  {
    id: 'stack-heap', track: 'Java', unit: '1. How Java runs', title: 'Stack and heap: where your variables and objects live',
    summary: 'Method calls and local variables live on the stack. Objects live on the heap. References are arrows between them.',
    why: 'You type int x = 4 or new int[] {10, 20}, but you cannot see where those values go. Without that picture, bugs like StackOverflowError, OutOfMemoryError and "why did my object change?" feel like magic. Knowing the stack and heap makes them obvious.',
    explain: [
      'When your program runs, the JVM uses two main memory areas. The stack holds method calls and their local variables. The heap holds objects.',
      'Each thread has its own stack. Every method call pushes a new frame on top of it. A frame holds that call\'s parameters and local variables. When the method returns, its frame is popped and those variables vanish.',
      'Objects created with new live on the heap. A variable such as scores does not hold the array itself. It holds a reference: an arrow that points to the object on the heap.',
      'Primitive locals like int x sit directly inside the frame. Many variables can point to the same heap object. All threads share one heap, but each thread keeps its own stack.',
      'When no reference points to a heap object any more, it becomes garbage. The garbage collector (GC) frees that memory later. You never free memory by hand in Java.',
      'Two famous errors come from these areas. StackOverflowError means too many frames, usually recursion with no stop. OutOfMemoryError means the heap is full of objects that are still referenced.',
      'Interviewers like the flags. -Xss sets each thread\'s stack size. -Xms and -Xmx set the starting and maximum heap size. Class information lives in a separate area called Metaspace, since Java 8.',
    ],
    terms: [
      ['Stack', 'Per-thread memory for method calls. Last in, first out, like a pile of plates.'],
      ['Stack frame', 'One method call\'s slot on the stack: its parameters and local variables.'],
      ['Heap', 'Shared memory where every object created with new lives.'],
      ['Reference', 'A value that points to an object on the heap. Draw it as an arrow.'],
      ['Thread', 'One path of execution inside your program. Each thread runs its own stack of calls.'],
      ['Garbage collector (GC)', 'The JVM part that frees heap objects nobody references any more.'],
      ['Metaspace', 'Native memory where the JVM keeps class information, separate from the heap.'],
    ],
    analogy: 'The stack is a pile of plates in a canteen. Each method call puts a plate (frame) on top, and returning takes the top plate away. The heap is a warehouse of boxes (objects). A note on a plate saying "shelf 12" is a reference. The cleaner (GC) throws away boxes that no note mentions.',
    scenes: [
      { line: 12, title: 'main gets a frame', caption: 'The JVM calls main, so a frame is pushed on the stack. The primitive x = 4 sits right inside it.', zones: [
        { label: 'Stack (main thread)', boxes: [{ id: 'fmain', text: 'frame: main()', tone: 'active' }, { id: 'x', text: 'x = 4', tone: 'new' }] },
        { label: 'Heap', boxes: [{ id: 'hempty', text: '(nothing yet)', tone: 'muted' }] },
      ] },
      { line: 13, title: 'new puts the array on the heap', caption: 'The array object is created on the heap. The variable scores only stores an arrow to it.', zones: [
        { label: 'Stack (main thread)', boxes: [{ id: 'fmain', text: 'frame: main()', tone: 'muted' }, { id: 'x', text: 'x = 4' }, { id: 'scores', text: 'scores = reference', tone: 'new', to: 'arr' }] },
        { label: 'Heap', boxes: [{ id: 'arr', text: 'int[] {10, 20}', tone: 'new' }] },
      ] },
      { line: 3, title: 'Calling square pushes a frame', caption: 'square gets its own frame on top. n is a copy of x. result lives only in this frame.', zones: [
        { label: 'Stack (main thread)', boxes: [{ id: 'fsq', text: 'frame: square()', tone: 'active' }, { id: 'n', text: 'n = 4 (copy of x)', tone: 'new' }, { id: 'result', text: 'result = 16', tone: 'new' }, { id: 'fmain', text: 'frame: main()', tone: 'muted' }, { id: 'x', text: 'x = 4', tone: 'muted' }, { id: 'scores', text: 'scores = reference', tone: 'muted', to: 'arr' }] },
        { label: 'Heap', boxes: [{ id: 'arr', text: 'int[] {10, 20}', tone: 'muted' }] },
      ] },
      { line: 14, title: 'Return pops the frame', caption: 'square returns 16. Its frame is popped, so n and result are gone. main stores 16 in y.', zones: [
        { label: 'Stack (main thread)', boxes: [{ id: 'fsq', text: 'frame: square() popped', tone: 'gone' }, { id: 'fmain', text: 'frame: main()', tone: 'active' }, { id: 'x', text: 'x = 4' }, { id: 'scores', text: 'scores = reference', to: 'arr' }, { id: 'y', text: 'y = 16', tone: 'new' }] },
        { label: 'Heap', boxes: [{ id: 'arr', text: 'int[] {10, 20}' }] },
      ] },
      { line: 18, title: 'Recursion with no stop', caption: 'depth calls itself forever. Each call pushes another frame until the stack is full. The JVM throws StackOverflowError.', zones: [
        { label: 'Stack (main thread)', boxes: [{ id: 'dn', text: 'frame: depth(~10,000)', tone: 'gone' }, { id: 'd2', text: 'frame: depth(2)', tone: 'active' }, { id: 'd1', text: 'frame: depth(1)', tone: 'active' }, { id: 'fmain', text: 'frame: main()', tone: 'muted' }] },
        { label: 'Error', boxes: [{ id: 'soe', text: 'StackOverflowError (caught in main)', tone: 'gone' }] },
      ] },
      { line: 22, title: 'main ends, the array becomes garbage', caption: 'main\'s frame is popped. No reference points to the array now, so the GC may free it later.', zones: [
        { label: 'Stack (main thread)', boxes: [{ id: 'fmain', text: 'frame: main() popped', tone: 'gone' }] },
        { label: 'Heap', boxes: [{ id: 'arr', text: 'int[] {10, 20}: unreachable', tone: 'gone' }] },
        { label: 'Garbage collector', boxes: [{ id: 'gc', text: 'frees unreachable objects', tone: 'active', to: 'arr' }] },
      ] },
    ],
    code: `public class Main {
    static int square(int n) {
        int result = n * n;
        return result;
    }

    static int depth(int n) {
        return depth(n + 1);
    }

    public static void main(String[] args) {
        int x = 4;
        int[] scores = new int[] {10, 20};
        int y = square(x);
        System.out.println("square = " + y);
        System.out.println("scores[1] = " + scores[1]);
        try {
            depth(1);
        } catch (StackOverflowError e) {
            System.out.println("Stack ran out of frames");
        }
    }
}`,
    codeKind: 'runnable',
    output: 'square = 16\nscores[1] = 20\nStack ran out of frames',
    mistakes: [
      ['Saying "the object is stored in the variable".', 'Say: the variable holds a reference; the object lives on the heap.'],
      ['Writing recursion without a base case.', 'Always add a stop condition, or use a loop. Each call adds a frame until StackOverflowError.'],
      ['Fixing OutOfMemoryError only by raising -Xmx.', 'First find what keeps objects referenced, such as an ever-growing static list or cache.'],
      ['Thinking local variables are shared between threads.', 'Each thread has its own stack, so locals are private. Heap objects can be shared.'],
    ],
    quiz: [
      { prompt: 'Where does int[] scores = new int[] {10, 20}; put the array?', options: ['In Metaspace', 'On the stack, inside main\'s frame', 'On the heap; the stack holds a reference to it'], answer: 2, why: 'Objects (arrays too) live on the heap. The local variable scores in the frame only holds the arrow.' },
      { prompt: 'What happens to square()\'s local variable result after square returns?', options: ['Its frame is popped, so result is gone', 'It moves to the heap', 'It stays until the GC runs'], answer: 0, why: 'Locals live inside the frame. Return pops the frame immediately; the GC is only for heap objects.' },
      { prompt: 'A method calls itself with no stop condition. Which error do you get?', options: ['OutOfMemoryError', 'StackOverflowError', 'NullPointerException'], answer: 1, why: 'Every call pushes a frame. The thread\'s stack fills up first, so the JVM throws StackOverflowError.' },
      { prompt: 'When can the GC free a heap object?', options: ['When no live reference points to it', 'Exactly every 10 seconds', 'When the method that created it returns'], answer: 0, why: 'Reachability decides. An object returned or stored elsewhere stays alive after its creator returns.' },
    ],
    deep: ['jvm', 'gc'],
  },
  {
    id: 'primitives-references', track: 'Java', unit: '1. How Java runs', title: 'Primitives vs references, and why Java is pass-by-value',
    summary: 'A primitive variable holds a value. A reference variable holds an arrow to an object. Assignment and method calls copy what is in the variable.',
    why: 'You copy one variable into another, change the copy, and the original changes too. Or a method "changes" an object and the caller sees nothing. Both surprises come from not knowing whether a variable holds a value or an arrow.',
    explain: [
      'Java has 8 primitive types: byte, short, int, long, float, double, char and boolean. A primitive variable holds the value itself, like 5 or true.',
      'Everything else is a reference type: String, arrays and your own classes. A reference variable holds an arrow to an object on the heap, not the object itself.',
      'Assignment always copies what is inside the variable. For int c = a, the number is copied, so changing c leaves a alone. For Box b2 = b1, the arrow is copied, so both point to one object.',
      'For objects, == asks "do both arrows point to the same object?". It does not compare contents. Two separate new Box(1) objects are different objects, so == is false.',
      'Java is always pass-by-value. When you pass an object, the method gets a copy of the reference. It can change the object through that copy. Reassigning the copy never changes the caller\'s variable.',
      'null means "this reference points to nothing". Using a field or method on null throws NullPointerException. Primitives can never be null; primitive fields start as 0 or false.',
      'Sizes are fixed on every platform. int is 32 bits, long is 64, char is 16 and double is 64. That is one reason the same bytecode behaves the same everywhere.',
    ],
    terms: [
      ['Primitive', 'One of 8 built-in value types (int, long, double, boolean...). The variable holds the value directly.'],
      ['Reference type', 'Any class, interface or array type. The variable holds an arrow to a heap object.'],
      ['Pass-by-value', 'A method receives a copy of each argument. For objects, the copy is a copy of the arrow.'],
      ['Mutate', 'Change the inside of an existing object, such as b.value = 99.'],
      ['null', 'A reference that points to no object.'],
      ['NullPointerException (NPE)', 'The error thrown when you use a field or method through a null reference.'],
    ],
    analogy: 'A primitive is a sticky note with a number written on it; copying it gives you a second note. A reference is a note with a house address. Copying it gives two notes with the same address. Painting the house (mutating) is seen by both note holders. Crossing out your note and writing a new address (reassigning) changes only your note.',
    scenes: [
      { line: 15, title: 'Copying a primitive', caption: 'c = a copies the number 5. a and c are two separate boxes.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'a', text: 'a = 5' }, { id: 'c', text: 'c = 5 (copy)', tone: 'new' }] },
        { label: 'Heap', boxes: [{ id: 'none', text: '(nothing yet)', tone: 'muted' }] },
      ] },
      { line: 16, title: 'Changing the copy', caption: 'c becomes 6. a is untouched, because it never shared anything with c.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'a', text: 'a = 5' }, { id: 'c', text: 'c = 6', tone: 'active' }] },
        { label: 'Heap', boxes: [{ id: 'none', text: '(nothing yet)', tone: 'muted' }] },
      ] },
      { line: 18, title: 'Copying a reference', caption: 'b2 = b1 copies the arrow, not the object. Now two arrows point to one Box.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'b1', text: 'b1', to: 'obj' }, { id: 'b2', text: 'b2 (copied arrow)', tone: 'new', to: 'obj' }] },
        { label: 'Heap', boxes: [{ id: 'obj', text: 'Box { value = 5 }' }] },
      ] },
      { line: 19, title: 'Mutating through b2', caption: 'b2.value = 6 changes the shared object. Reading b1.value now also gives 6.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'b1', text: 'b1', to: 'obj' }, { id: 'b2', text: 'b2', to: 'obj' }] },
        { label: 'Heap', boxes: [{ id: 'obj', text: 'Box { value = 6 }', tone: 'active' }] },
      ] },
      { line: 10, title: 'Inside change(a, b1)', caption: 'change got copies: n = 5 and b pointing to the same Box. n = 99 and b.value = 99 run, then b is pointed at a new Box.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'a', text: 'a = 5', tone: 'muted' }, { id: 'b1', text: 'b1', tone: 'muted', to: 'obj' }] },
        { label: 'Stack (change)', boxes: [{ id: 'n', text: 'n = 99 (only the copy)', tone: 'active' }, { id: 'b', text: 'b: copy of the arrow, re-aimed', tone: 'active', to: 'nb' }] },
        { label: 'Heap', boxes: [{ id: 'obj', text: 'Box { value = 99 } (mutated)', tone: 'active' }, { id: 'nb', text: 'Box { value = -1 }', tone: 'new' }] },
      ] },
      { line: 22, title: 'Back in main', caption: 'The change frame is popped. a is still 5. b1 still points to the old Box, which now holds 99. Output: 5 99.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'a', text: 'a = 5' }, { id: 'b1', text: 'b1', to: 'obj' }] },
        { label: 'Stack (change)', boxes: [{ id: 'gonef', text: 'frame popped', tone: 'gone' }] },
        { label: 'Heap', boxes: [{ id: 'obj', text: 'Box { value = 99 }', tone: 'active' }, { id: 'nb', text: 'Box { value = -1 }: garbage', tone: 'gone' }] },
      ] },
    ],
    code: `public class Main {
    static class Box {
        int value;
        Box(int value) { this.value = value; }
    }

    static void change(int n, Box b) {
        n = 99;
        b.value = 99;
        b = new Box(-1);
    }

    public static void main(String[] args) {
        int a = 5;
        int c = a;
        c = 6;
        Box b1 = new Box(5);
        Box b2 = b1;
        b2.value = 6;
        System.out.println(a + " " + b1.value);
        change(a, b1);
        System.out.println(a + " " + b1.value);
        System.out.println(b1 == b2);
        System.out.println(new Box(1) == new Box(1));
        Box empty = null;
        System.out.println(empty == null);
    }
}`,
    codeKind: 'runnable',
    output: '5 6\n5 99\ntrue\nfalse\ntrue',
    mistakes: [
      ['Using == to compare the contents of two objects.', 'Use equals(). == only checks whether both references point to the same object.'],
      ['Saying "Java passes objects by reference".', 'Say: Java passes a copy of the reference, by value. Mutation is visible to the caller; reassignment is not.'],
      ['Expecting b = new Box(...) inside a method to replace the caller\'s object.', 'Return the new object and assign it in the caller.'],
      ['Calling a method on a variable that may be null.', 'Check for null first, or design so the value is never null (for example, return Optional).'],
    ],
    quiz: [
      { prompt: 'int a = 5; int c = a; c = 6; What is a now?', options: ['6', '0', '5'], answer: 2, why: 'Assignment copied the number. a and c are separate boxes.' },
      { prompt: 'Box b2 = b1; b2.value = 6; What is b1.value?', options: ['The old value', '6', 'It does not compile'], answer: 1, why: 'b2 = b1 copied the arrow. Both point to one object, so the change is seen through b1.' },
      { prompt: 'Inside a method, b = new Box(-1) runs. What does the caller\'s variable point to afterwards?', options: ['The same object as before', 'null', 'The new Box(-1)'], answer: 0, why: 'The method only re-aimed its own copy of the reference. Java is pass-by-value.' },
      { prompt: 'Which one is a primitive type?', options: ['String', 'Integer', 'char', 'int[]'], answer: 2, why: 'char is one of the 8 primitives. String, Integer and arrays are reference types.' },
    ],
    deep: ['language'],
  },
  {
    id: 'strings-pool', track: 'Java', unit: '1. How Java runs', title: 'Strings: immutability, the string pool, == vs equals',
    summary: 'Strings never change. Literals are shared from a pool. Compare text with equals, and build text with StringBuilder.',
    why: 'Strings are the most used objects in any program, so Java stores them carefully. If you do not know how, "a" == "a" being true but new String("a") == "a" being false looks random. You may also slow your app by gluing strings in loops.',
    explain: [
      'A String is an object that holds text. Strings are immutable: once a String is created, its characters can never change.',
      'Methods like toUpperCase() or concat() do not change the string. They return a brand new String object. If you ignore the return value, nothing changes.',
      'Because strings never change, the JVM can share them safely. String literals (text in quotes in your code) go into the string pool. Each distinct literal is stored once and reused.',
      'So two variables set to "java" point to the same pooled object, and == is true. new String("java") forces a fresh object on the heap, so == against the literal is false.',
      'Always compare text with equals(). It compares the characters. == only checks whether two references point to the same object. intern() returns the pooled copy of a string, adding it if missing.',
      'Using + in a loop creates a new String every time, which wastes memory and time. StringBuilder keeps one growable buffer and appends into it. StringBuffer is the older thread-safe version and is slower.',
      'Since Java 7 the string pool lives on the heap, so unused pooled strings can be garbage collected. Immutability also makes strings safe as HashMap keys and safe to share between threads.',
    ],
    terms: [
      ['Immutable', 'Cannot be changed after it is created. "Changes" produce a new object.'],
      ['String literal', 'Text written in double quotes in your code, like "java".'],
      ['String pool', 'A JVM table of shared String objects, one per distinct literal.'],
      ['equals()', 'A method that compares two objects\' contents. For String, it compares characters.'],
      ['StringBuilder', 'A mutable text buffer for building a string step by step.'],
      ['Thread-safe', 'Safe to use from several threads at the same time without corrupting data.'],
    ],
    analogy: 'The string pool is a library with one copy of each printed book (literal). Everyone who asks for "java" gets pointed to the same shelf. new String("java") is photocopying the book: same words, different physical copy. A printed book cannot be edited (immutable). StringBuilder is a notebook you keep writing into, then print once at the end.',
    scenes: [
      { line: 3, title: 'A literal goes into the pool', caption: 'The literal "java" is stored once in the string pool. a points to it.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'a', text: 'a', tone: 'new', to: 'p1' }] },
        { label: 'String pool', boxes: [{ id: 'p1', text: '"java"', tone: 'new' }] },
        { label: 'Heap (other objects)', boxes: [{ id: 'none', text: '(nothing yet)', tone: 'muted' }] },
      ] },
      { line: 4, title: 'Same literal, same object', caption: 'b uses the same literal, so it gets the same pooled object. a == b is true.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'a', text: 'a', to: 'p1' }, { id: 'b', text: 'b', tone: 'new', to: 'p1' }] },
        { label: 'String pool', boxes: [{ id: 'p1', text: '"java"', tone: 'active' }] },
      ] },
      { line: 5, title: 'new String makes a copy', caption: 'new always creates a fresh object. c holds the same letters but points elsewhere. a == c is false; a.equals(c) is true.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'a', text: 'a', to: 'p1' }, { id: 'b', text: 'b', to: 'p1' }, { id: 'c', text: 'c', tone: 'new', to: 'h1' }] },
        { label: 'String pool', boxes: [{ id: 'p1', text: '"java"' }] },
        { label: 'Heap (other objects)', boxes: [{ id: 'h1', text: 'String "java" (separate copy)', tone: 'new' }] },
      ] },
      { line: 9, title: 'intern() finds the pooled copy', caption: 'c.intern() looks up "java" in the pool and returns that object. So a == c.intern() is true.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'a', text: 'a', to: 'p1' }, { id: 'ci', text: 'c.intern() result', tone: 'active', to: 'p1' }, { id: 'c', text: 'c', tone: 'muted', to: 'h1' }] },
        { label: 'String pool', boxes: [{ id: 'p1', text: '"java"', tone: 'active' }] },
        { label: 'Heap (other objects)', boxes: [{ id: 'h1', text: 'String "java" (separate copy)', tone: 'muted' }] },
      ] },
      { line: 10, title: '"Changing" a string makes a new one', caption: 'toUpperCase cannot edit "java". It builds a new String "JAVA". a still points to "java".', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'a', text: 'a', to: 'p1' }, { id: 's', text: 's', tone: 'new', to: 'h2' }] },
        { label: 'String pool', boxes: [{ id: 'p1', text: '"java" (unchanged)' }] },
        { label: 'Heap (other objects)', boxes: [{ id: 'h2', text: 'String "JAVA"', tone: 'new' }] },
      ] },
      { line: 14, title: 'StringBuilder appends in place', caption: 'One buffer grows as the loop appends 0, 1, 2. toString() makes the final String once.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'sb', text: 'sb', to: 'buf' }, { id: 'i', text: 'i = 2', tone: 'active' }] },
        { label: 'Heap (other objects)', boxes: [{ id: 'buf', text: 'StringBuilder buffer [0][1][2]', tone: 'active' }] },
      ] },
    ],
    code: `public class Main {
    public static void main(String[] args) {
        String a = "java";
        String b = "java";
        String c = new String("java");
        System.out.println(a == b);
        System.out.println(a == c);
        System.out.println(a.equals(c));
        System.out.println(a == c.intern());
        String s = a.toUpperCase();
        System.out.println(a + " " + s);
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 3; i++) {
            sb.append(i);
        }
        System.out.println(sb.toString());
    }
}`,
    codeKind: 'runnable',
    output: 'true\nfalse\ntrue\ntrue\njava JAVA\n012',
    mistakes: [
      ['Comparing strings with ==.', 'Use a.equals(b), or "literal".equals(x) so a null x is safe.'],
      ['Calling name.toUpperCase(); and expecting name to change.', 'Assign the result: name = name.toUpperCase();'],
      ['Building big strings with + inside a loop.', 'Use StringBuilder and call toString() once at the end.'],
      ['Writing new String("text") for no reason.', 'Use the literal "text"; it is pooled and reused.'],
    ],
    quiz: [
      { prompt: 'String a = "hi"; String b = "hi"; What is a == b?', options: ['true, both point to the pooled "hi"', 'false, they are two objects', 'It does not compile'], answer: 0, why: 'Identical literals share one pooled String object.' },
      { prompt: 'String c = new String("hi"); What is "hi" == c?', options: ['true', 'false', 'It throws an exception'], answer: 1, why: 'new always makes a separate heap object, so the references differ. "hi".equals(c) would be true.' },
      { prompt: 'String s = "a"; s.concat("b"); System.out.println(s); prints?', options: ['a', 'b', 'ab'], answer: 0, why: 'Strings are immutable. concat returned a new String that was thrown away.' },
      { prompt: 'Best way to join 10,000 numbers into one string?', options: ['new String(...) each time', '+ inside a loop', 'StringBuilder.append inside a loop'], answer: 2, why: 'StringBuilder reuses one buffer. + creates a new String on every step.' },
    ],
    deep: ['language'],
  },
  {
    id: 'wrappers-autoboxing', track: 'Java', unit: '1. How Java runs', title: 'Wrapper classes, autoboxing and the Integer cache',
    summary: 'Integer, Long, Double... wrap primitives as objects. Java boxes and unboxes for you, which hides == surprises and NullPointerExceptions.',
    why: 'A List cannot hold an int, only objects. Java solves this with wrapper classes and converts for you automatically. That hidden conversion causes classic bugs: 127 == 127 is true but 128 == 128 is false, and a null crashes your math.',
    explain: [
      'Each primitive has a wrapper class. int has Integer, long has Long, double has Double, boolean has Boolean and char has Character. A wrapper is a small immutable object holding one value.',
      'Collections like List and Map can only hold objects. So list.add(7) really runs list.add(Integer.valueOf(7)). The compiler adds that call for you; this is autoboxing.',
      'Unboxing is the reverse. int first = list.get(0) really calls list.get(0).intValue().',
      'Integer.valueOf keeps a cache of Integer objects from -128 to 127. Asking for 127 twice returns the same cached object. Asking for 128 twice creates two different objects.',
      'That is why a == b is true for 127 but c == d is false for 128. For objects, == compares references, not values. Always use equals() for wrapper values.',
      'A wrapper variable can be null; a primitive cannot. Unboxing a null Integer calls intValue() on null, so it throws NullPointerException. This often happens with map.get(key) returning null.',
      'Byte, Short, Long and Character also cache small values. Wrappers cost more memory than primitives. Prefer int for counters and math; use Integer when you need null or a collection.',
    ],
    terms: [
      ['Wrapper class', 'An object version of a primitive, such as Integer for int.'],
      ['Autoboxing', 'The compiler turning a primitive into its wrapper, by calling valueOf.'],
      ['Unboxing', 'The compiler turning a wrapper back into a primitive, by calling intValue() and friends.'],
      ['Integer cache', 'Ready-made Integer objects for -128..127 that valueOf reuses.'],
      ['NullPointerException', 'The error thrown when code uses a null reference, including unboxing null.'],
    ],
    analogy: 'A primitive is a coin in your hand. A wrapper is the coin sealed in a labelled envelope so it fits in a filing cabinet (a collection). The bank keeps pre-made envelopes for coins -128 to 127 and hands everyone the same envelope. Bigger amounts get a fresh envelope each time. Opening an empty envelope slot (null) is an error.',
    scenes: [
      { line: 7, title: 'Autoboxing on add', caption: 'list.add(7) becomes list.add(Integer.valueOf(7)). The list stores an arrow to an Integer object.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'list', text: 'list', to: 'alist' }] },
        { label: 'Heap', boxes: [{ id: 'alist', text: 'ArrayList [ ref ]', tone: 'active', to: 'i7' }] },
        { label: 'Integer cache (-128..127)', boxes: [{ id: 'i7', text: 'Integer 7', tone: 'active' }] },
      ] },
      { line: 8, title: 'Unboxing on get', caption: 'int first = list.get(0) calls intValue(). first holds the plain number 7 inside the frame.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'list', text: 'list', to: 'alist' }, { id: 'first', text: 'first = 7 (primitive)', tone: 'new' }] },
        { label: 'Heap', boxes: [{ id: 'alist', text: 'ArrayList [ ref ]', to: 'i7' }] },
        { label: 'Integer cache (-128..127)', boxes: [{ id: 'i7', text: 'Integer 7' }] },
      ] },
      { line: 9, title: '127 comes from the cache', caption: 'Both a and b get the same cached Integer 127. a == b is true.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'a', text: 'a', to: 'c127' }, { id: 'b', text: 'b', to: 'c127' }] },
        { label: 'Integer cache (-128..127)', boxes: [{ id: 'c127', text: 'Integer 127 (shared)', tone: 'active' }] },
      ] },
      { line: 10, title: '128 is outside the cache', caption: 'Each valueOf(128) makes a new object. c == d is false, but c.equals(d) is true.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'c', text: 'c', to: 'n1' }, { id: 'd', text: 'd', to: 'n2' }] },
        { label: 'Heap', boxes: [{ id: 'n1', text: 'Integer 128 (object #1)', tone: 'new' }, { id: 'n2', text: 'Integer 128 (object #2)', tone: 'new' }] },
      ] },
      { line: 16, title: 'Unboxing null crashes', caption: 'int n = missing runs missing.intValue(). missing is null, so the JVM throws NullPointerException.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'missing', text: 'missing = null', tone: 'active' }, { id: 'call', text: 'missing.intValue()', tone: 'gone' }] },
        { label: 'Error', boxes: [{ id: 'npe', text: 'NullPointerException', tone: 'gone' }] },
      ] },
    ],
    code: `import java.util.ArrayList;
import java.util.List;

public class Main {
    public static void main(String[] args) {
        List<Integer> list = new ArrayList<>();
        list.add(7);
        int first = list.get(0);
        Integer a = 127, b = 127;
        Integer c = 128, d = 128;
        System.out.println(a == b);
        System.out.println(c == d);
        System.out.println(c.equals(d));
        Integer missing = null;
        try {
            int n = missing;
        } catch (NullPointerException e) {
            System.out.println("NPE while unboxing null");
        }
        System.out.println(first + 1);
    }
}`,
    codeKind: 'runnable',
    output: 'true\nfalse\ntrue\nNPE while unboxing null\n8',
    mistakes: [
      ['Comparing Integer values with ==.', 'Use equals(), or unbox to int first. == only works by luck inside -128..127.'],
      ['Unboxing a value that might be null, such as int n = map.get(key).', 'Use map.getOrDefault(key, 0), or check for null before unboxing.'],
      ['Using Integer or Long in heavy math loops.', 'Use primitives. Boxing creates objects and slows the loop.'],
      ['Calling list.remove(1) on a List<Integer> to remove the value 1.', 'remove(int) removes by index. Use list.remove(Integer.valueOf(1)) to remove the value.'],
    ],
    quiz: [
      { prompt: 'Integer a = 127, b = 127; What is a == b?', options: ['It does not compile', 'true', 'false'], answer: 1, why: '127 is inside the Integer cache, so both get the same object.' },
      { prompt: 'Integer c = 1000, d = 1000; What is c == d?', options: ['false', 'NullPointerException', 'true'], answer: 0, why: '1000 is outside -128..127, so valueOf creates two objects. Use equals.' },
      { prompt: 'Integer x = null; int y = x; What happens?', options: ['Compile error', 'y becomes 0', 'NullPointerException at run time'], answer: 2, why: 'Unboxing calls x.intValue(), and x is null.' },
      { prompt: 'What does list.add(5) really do for a List<Integer>?', options: ['Calls Integer.valueOf(5) and stores that object', 'Fails to compile', 'Stores the primitive 5 directly'], answer: 0, why: 'Collections hold objects, so the compiler autoboxes with valueOf.' },
    ],
    deep: ['language'],
  },
  {
    id: 'classes-objects', track: 'Java', unit: '2. Classes and OOP', title: 'Classes, objects and constructors: what new really does',
    summary: 'A class is a blueprint. new builds an object in four steps: allocate, set defaults, run the constructor, return a reference.',
    why: 'Every Java program is built from objects, but new Dog("Rex", 3) hides a lot of work. If you cannot picture what new does, constructors, this and default values feel like rules to memorise. Seeing the steps makes them obvious.',
    explain: [
      'A class is a blueprint. It lists the fields (data) each object will have and the methods (behaviour) it can run.',
      'An object is one real thing built from that blueprint. You can build many objects from one class, and each has its own field values.',
      'new Dog("Rex", 3) works in four steps. The JVM allocates memory on the heap. It sets every field to a default: null, 0 or false. It runs the constructor. Then it returns a reference to the object.',
      'A constructor is special code that sets up a new object. It has the same name as the class and no return type. You can overload constructors: write several with different parameter lists.',
      'Inside a constructor or method, this means "the current object". this.name = name copies the parameter into the field. this(...) on the first line calls another constructor of the same class, so setup code is not repeated.',
      'If you write no constructor, the compiler adds a default no-argument constructor. As soon as you write any constructor yourself, that free default disappears.',
      'Calling rex.describe() passes rex in as a hidden this. That is how one method body in the class works for every object.',
    ],
    terms: [
      ['Class', 'A blueprint describing fields and methods.'],
      ['Object (instance)', 'One thing built from a class, living on the heap.'],
      ['Field', 'A variable that belongs to an object, such as name or age.'],
      ['Constructor', 'Code that runs once, during new, to set up the object. Same name as the class, no return type.'],
      ['this', 'A reference to the current object inside its own constructor or method.'],
      ['Overloading', 'Several constructors or methods with the same name but different parameter lists.'],
      ['Default constructor', 'The no-argument constructor the compiler adds only when you wrote none.'],
    ],
    analogy: 'A class is the architect\'s house plan. new is the builder: grab an empty plot (allocate), put up bare walls (defaults), do the interior the buyer asked for (constructor), then hand over the address (reference). Many houses can come from one plan. "this" is "this house" when the owner talks about it.',
    scenes: [
      { line: 21, title: 'Steps 1-2: allocate and default', caption: 'new reserves heap memory for a Dog. Fields start at defaults: name is null, age is 0.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'rex', text: 'rex (not assigned yet)', tone: 'muted' }] },
        { label: 'Heap', boxes: [{ id: 'obj', text: 'Dog { name = null, age = 0 }', tone: 'new' }] },
      ] },
      { line: 11, title: 'Step 3: the constructor runs', caption: 'Dog(String, int) runs with this pointing at the new object. It copies the parameters into the fields.', zones: [
        { label: 'Constructor frame', boxes: [{ id: 'this', text: 'this', tone: 'active', to: 'obj' }, { id: 'params', text: 'name = "Rex", age = 3' }] },
        { label: 'Heap', boxes: [{ id: 'obj', text: 'Dog { name = "Rex", age = 3 }', tone: 'active' }] },
      ] },
      { line: 21, title: 'Step 4: the reference is returned', caption: 'new hands back an arrow to the finished object. rex now holds that arrow.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'rex', text: 'rex', tone: 'new', to: 'obj' }] },
        { label: 'Heap', boxes: [{ id: 'obj', text: 'Dog { name = "Rex", age = 3 }' }] },
      ] },
      { line: 7, title: 'this(...) chains constructors', caption: 'new Dog() runs the no-arg constructor. Its first line hands off to the two-arg constructor with default values.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'rex', text: 'rex', to: 'obj' }, { id: 'stray', text: 'stray', tone: 'new', to: 'obj2' }] },
        { label: 'Constructors', boxes: [{ id: 'c0', text: 'Dog(): this("Unknown", 0)', tone: 'active', to: 'c2' }, { id: 'c2', text: 'Dog(String, int) sets fields', tone: 'active', to: 'obj2' }] },
        { label: 'Heap', boxes: [{ id: 'obj', text: 'Dog { name = "Rex", age = 3 }', tone: 'muted' }, { id: 'obj2', text: 'Dog { name = "Unknown", age = 0 }', tone: 'new' }] },
      ] },
      { line: 16, title: 'One method, many objects', caption: 'rex.describe() runs with this = rex, so it reads Rex\'s fields. The same code with stray reads stray\'s fields.', zones: [
        { label: 'describe() frame', boxes: [{ id: 'this', text: 'this', tone: 'active', to: 'obj' }] },
        { label: 'Heap', boxes: [{ id: 'obj', text: 'Dog { name = "Rex", age = 3 }', tone: 'active' }, { id: 'obj2', text: 'Dog { name = "Unknown", age = 0 }', tone: 'muted' }] },
        { label: 'Output', boxes: [{ id: 'out', text: 'Rex is 3', tone: 'new' }] },
      ] },
    ],
    code: `public class Main {
    static class Dog {
        String name;
        int age;

        Dog() {
            this("Unknown", 0);
        }

        Dog(String name, int age) {
            this.name = name;
            this.age = age;
        }

        String describe() {
            return name + " is " + age;
        }
    }

    public static void main(String[] args) {
        Dog rex = new Dog("Rex", 3);
        Dog stray = new Dog();
        System.out.println(rex.describe());
        System.out.println(stray.describe());
    }
}`,
    codeKind: 'runnable',
    output: 'Rex is 3\nUnknown is 0',
    mistakes: [
      ['Giving a constructor a return type, like void Dog().', 'Constructors have no return type. With void it becomes an ordinary method that new never calls.'],
      ['Writing name = name; when the parameter has the same name as the field.', 'Write this.name = name; otherwise you assign the parameter to itself.'],
      ['Adding a constructor with parameters, then calling new Dog().', 'Once you write any constructor, the default disappears. Add a no-arg constructor yourself if you need one.'],
      ['Copy-pasting setup code across constructors.', 'Chain them with this(...) so one constructor does the real work.'],
    ],
    quiz: [
      { prompt: 'In what order does new Dog("Rex", 3) work?', options: ['Run constructor, allocate memory, return reference', 'Allocate memory, set defaults, run constructor, return reference', 'Return a reference, then allocate later'], answer: 1, why: 'Memory and defaults come first, so the constructor has an object to fill in. The reference is returned last.' },
      { prompt: 'A class has only the constructor Dog(String name). What does new Dog() do?', options: ['Compile error: no matching constructor', 'Creates a Dog with name null', 'Uses the default constructor'], answer: 0, why: 'Writing any constructor removes the compiler\'s free default constructor.' },
      { prompt: 'Inside a constructor, what does this point to?', options: ['The code that called new', 'The class itself', 'The object being created'], answer: 2, why: 'this is a reference to the current object, here the one under construction.' },
      { prompt: 'What does an int field hold before the constructor assigns it?', options: ['Random leftover memory', '0', 'null'], answer: 1, why: 'The JVM sets fields to defaults first: 0 for numbers, false for boolean, null for references.' },
    ],
    deep: ['jvm'],
  },
  {
    id: 'static-final', track: 'Java', unit: '2. Classes and OOP', title: 'static and final: shared by the class, assigned once',
    summary: 'static means one copy for the whole class. final means it can be assigned only once.',
    why: 'Some data belongs to the whole class, not to one object, such as a count of all objects created. Some values must never change after setup. static and final express these two ideas, and interviewers love to mix them up.',
    explain: [
      'A normal (instance) field gets one copy per object. A static field has one copy for the whole class, shared by every object.',
      'A static method also belongs to the class. You call it as Counter.total(), with no object. Because there is no object, a static method cannot use this or instance fields directly.',
      'A static block runs once, when the class is initialised. That happens on its first real use, such as the first new or first static method call. So "main starts" prints before "Counter class loaded".',
      'final means "assign once". A final local variable or field gets exactly one value. A final instance field must be set by the end of every constructor; a static final one by the end of class initialisation.',
      'final on a reference freezes the arrow, not the object. A final List can still have items added. You just cannot point the variable at another list.',
      'A final method cannot be overridden by a subclass. A final class cannot be extended at all; String is a final class.',
      'static final together makes a constant, such as static final int MAX = 10. By convention, constants use UPPER_SNAKE_CASE names.',
    ],
    terms: [
      ['Instance field', 'A field with one copy per object.'],
      ['Static field', 'A field with one copy per class, shared by all objects.'],
      ['Static method', 'A method that belongs to the class and runs without an object.'],
      ['Static block', 'static { ... } code that runs once when the class is initialised.'],
      ['final', 'Can be assigned only once (variable), not overridden (method), not extended (class).'],
      ['Constant', 'A static final field whose value never changes, like MAX.'],
    ],
    analogy: 'A classroom whiteboard is static: one board, every student sees and changes the same thing. Each student\'s notebook is an instance field. A roll number written in pen is final: set once, never rewritten. The static block is the janitor setting up the room once, before the first class starts.',
    scenes: [
      { line: 27, title: 'Counter is not initialised yet', caption: 'main runs first. Counter has not been used, so its static block has not run.', zones: [
        { label: 'Class area (one copy)', boxes: [{ id: 'cls', text: 'Counter: not initialised', tone: 'muted' }] },
        { label: 'Output', boxes: [{ id: 'o1', text: 'main starts', tone: 'new' }] },
      ] },
      { line: 8, title: 'First use runs the static block', caption: 'new Counter() is the first use. The JVM sets created = 0, runs the static block once, and sets PREFIX.', zones: [
        { label: 'Class area (one copy)', boxes: [{ id: 'created', text: 'static created = 0', tone: 'new' }, { id: 'prefix', text: 'static final PREFIX = "C-"', tone: 'new' }] },
        { label: 'Output', boxes: [{ id: 'o1', text: 'main starts', tone: 'muted' }, { id: 'o2', text: 'Counter class loaded', tone: 'new' }] },
      ] },
      { line: 13, title: 'The constructor bumps the shared count', caption: 'created++ changes the one shared copy. The object\'s final id is set from it, once.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'a', text: 'a', to: 'objA' }] },
        { label: 'Heap (objects)', boxes: [{ id: 'objA', text: 'Counter { final id = 1 }', tone: 'new' }] },
        { label: 'Class area (one copy)', boxes: [{ id: 'created', text: 'static created = 1', tone: 'active' }, { id: 'prefix', text: 'PREFIX = "C-"', tone: 'muted' }] },
      ] },
      { line: 29, title: 'Second object, same static field', caption: 'b gets its own id field. Both objects share the single created counter, now 2.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'a', text: 'a', to: 'objA' }, { id: 'b', text: 'b', tone: 'new', to: 'objB' }] },
        { label: 'Heap (objects)', boxes: [{ id: 'objA', text: 'Counter { final id = 1 }' }, { id: 'objB', text: 'Counter { final id = 2 }', tone: 'new' }] },
        { label: 'Class area (one copy)', boxes: [{ id: 'created', text: 'static created = 2', tone: 'active' }, { id: 'prefix', text: 'PREFIX = "C-"', tone: 'muted' }] },
      ] },
      { line: 31, title: 'A static method needs no object', caption: 'Counter.total() is called on the class. It reads the static field and has no this.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'call', text: 'Counter.total()', tone: 'active', to: 'created' }] },
        { label: 'Class area (one copy)', boxes: [{ id: 'created', text: 'static created = 2', tone: 'active' }] },
        { label: 'Output', boxes: [{ id: 'o3', text: 'C-1 C-2', tone: 'muted' }, { id: 'o4', text: 'total = 2', tone: 'new' }] },
      ] },
    ],
    code: `public class Main {
    static class Counter {
        static int created = 0;
        static final String PREFIX;
        final int id;

        static {
            PREFIX = "C-";
            System.out.println("Counter class loaded");
        }

        Counter() {
            created++;
            id = created;
        }

        String label() {
            return PREFIX + id;
        }

        static int total() {
            return created;
        }
    }

    public static void main(String[] args) {
        System.out.println("main starts");
        Counter a = new Counter();
        Counter b = new Counter();
        System.out.println(a.label() + " " + b.label());
        System.out.println("total = " + Counter.total());
    }
}`,
    codeKind: 'runnable',
    output: 'main starts\nCounter class loaded\nC-1 C-2\ntotal = 2',
    mistakes: [
      ['Storing per-user or per-request data in a static field.', 'Static is shared by everyone. Keep per-object data in instance fields.'],
      ['Using this or an instance field inside a static method.', 'Pass the object in as a parameter, or make the method an instance method.'],
      ['Thinking a final List cannot change.', 'final only freezes the reference. Use List.of or List.copyOf for a list that cannot change.'],
    ],
    quiz: [
      { prompt: 'Two Counter objects exist. How many copies of static int created exist?', options: ['One', 'None until total() is called', 'Two'], answer: 0, why: 'Static fields belong to the class, so there is exactly one copy.' },
      { prompt: 'Why can\'t a static method use this?', options: ['Because this is private', 'It would be too slow', 'It runs without any object, so there is no current object'], answer: 2, why: 'A static method is called on the class. No object is involved, so this has nothing to point to.' },
      { prompt: 'final List<String> names = new ArrayList<>(); names.add("x"); What happens?', options: ['It works: the list changes, the reference does not', 'UnsupportedOperationException', 'Compile error'], answer: 0, why: 'final freezes the variable\'s arrow. The ArrayList object itself is still mutable.' },
      { prompt: 'When does a static block run?', options: ['Every time an object is created', 'Once, when the class is first used', 'Only if the class contains main'], answer: 1, why: 'Class initialisation happens once, on first real use. That is why "main starts" printed first.' },
    ],
    deep: ['language'],
  },
  {
    id: 'encapsulation', track: 'Java', unit: '2. Classes and OOP', title: 'Encapsulation and access modifiers: guard your data',
    summary: 'Keep fields private. Let methods change them, and check the rules on the way in.',
    why: 'If any code can write account.balance = -5000, your rules can be skipped by anyone. Bugs then appear far from their cause. Encapsulation hides the data and forces every change through methods that check the rules.',
    explain: [
      'Encapsulation means an object keeps its data private and offers methods to work with it. Outside code says what it wants. The object decides how, and checks the rules.',
      'Mark fields private. Then only code inside the same class can read or write them. Writing acc.balance = 1_000_000 from Main does not even compile.',
      'Expose behaviour, not raw fields. deposit(amount) rejects zero or negative amounts before touching balance. The rule lives in exactly one place.',
      'A getter returns a field value, like getBalance(). A setter changes one, like setName(). Add only the ones you need. balance has a getter but no setter, so only deposit can change it.',
      'Java has four access levels. private: same class only. No keyword (package-private): same package. protected: same package plus subclasses. public: everyone.',
      'Encapsulation lets you change the inside later without breaking callers. For example, you could store balance in paise instead of rupees. In interviews, link it to invariants: rules that must always stay true for an object.',
    ],
    terms: [
      ['Encapsulation', 'Hiding an object\'s data and allowing changes only through its methods.'],
      ['private', 'Visible only inside the same class.'],
      ['Getter / setter', 'Methods that read (getX) or change (setX) one field.'],
      ['Package', 'A named folder of related classes, such as com.shop.billing.'],
      ['Access modifier', 'The keyword that sets who can see a member: private, protected, public, or none.'],
      ['Invariant', 'A rule that must always be true for an object, such as "balance is never negative".'],
    ],
    analogy: 'A bank account is a locker behind a counter. The locker (private field) is out of reach. The teller (deposit method) takes your money, checks it, then updates the locker. You can ask to see your balance (getter). You cannot climb over the counter and write a new number (no public field, no setter).',
    scenes: [
      { line: 3, title: 'Create the account', caption: 'acc points to a BankAccount. Its fields are private, drawn inside the object\'s wall.', zones: [
        { label: 'Main (outside code)', boxes: [{ id: 'acc', text: 'acc', tone: 'new', to: 'obj' }] },
        { label: 'BankAccount object', boxes: [{ id: 'obj', text: 'private owner = "Asha"', tone: 'new' }, { id: 'bal', text: 'private balance = 0', tone: 'new' }] },
      ] },
      { line: 4, title: 'deposit(500) passes the check', caption: 'The call goes through the public method. The rule check passes, so balance changes.', zones: [
        { label: 'Main (outside code)', boxes: [{ id: 'call', text: 'acc.deposit(500)', tone: 'active', to: 'check' }] },
        { label: 'Rules (inside the class)', boxes: [{ id: 'check', text: 'amount > 0? yes', tone: 'active', to: 'bal' }] },
        { label: 'BankAccount object', boxes: [{ id: 'bal', text: 'private balance = 500', tone: 'active' }] },
      ] },
      { line: 6, title: 'deposit(-100) is rejected', caption: 'The check fails and throws IllegalArgumentException. balance stays 500.', zones: [
        { label: 'Main (outside code)', boxes: [{ id: 'call', text: 'acc.deposit(-100)', tone: 'active', to: 'check' }] },
        { label: 'Rules (inside the class)', boxes: [{ id: 'check', text: 'amount > 0? no: throw', tone: 'gone' }] },
        { label: 'BankAccount object', boxes: [{ id: 'bal', text: 'private balance = 500', tone: 'muted' }] },
      ] },
      { line: 10, title: 'Direct access is blocked', caption: 'Writing the private field from Main is a compile error. The only door is the public methods.', zones: [
        { label: 'Main (outside code)', boxes: [{ id: 'hack', text: 'acc.balance = 1_000_000', tone: 'gone', to: 'wall' }] },
        { label: 'Compiler', boxes: [{ id: 'wall', text: 'error: balance has private access', tone: 'gone' }] },
        { label: 'BankAccount object', boxes: [{ id: 'bal', text: 'private balance = 500', tone: 'muted' }] },
      ] },
      { line: 11, title: 'Getters give read-only access', caption: 'getOwner() and getBalance() return values. There is no setter, so callers can read but not overwrite.', zones: [
        { label: 'Main (outside code)', boxes: [{ id: 'get', text: 'getOwner(), getBalance()', tone: 'active', to: 'bal' }] },
        { label: 'BankAccount object', boxes: [{ id: 'bal', text: 'owner = "Asha", balance = 500' }] },
        { label: 'Output', boxes: [{ id: 'out', text: 'Asha has 500', tone: 'new' }] },
      ] },
    ],
    code: `public class Main {
    public static void main(String[] args) {
        BankAccount acc = new BankAccount("Asha");
        acc.deposit(500);
        try {
            acc.deposit(-100);
        } catch (IllegalArgumentException e) {
            System.out.println("Rejected: " + e.getMessage());
        }
        // acc.balance = 1_000_000; does not compile: balance is private
        System.out.println(acc.getOwner() + " has " + acc.getBalance());
    }
}

class BankAccount {
    private final String owner;
    private int balance;

    BankAccount(String owner) {
        this.owner = owner;
    }

    public String getOwner() { return owner; }

    public int getBalance() { return balance; }

    public void deposit(int amount) {
        if (amount <= 0) {
            throw new IllegalArgumentException("amount must be positive");
        }
        balance += amount;
    }
}`,
    codeKind: 'runnable',
    output: 'Rejected: amount must be positive\nAsha has 500',
    mistakes: [
      ['Making fields public "to save time".', 'Keep fields private and expose meaningful methods such as deposit or withdraw.'],
      ['Generating a setter for every field automatically.', 'Add setters only where change is allowed, and validate inside them.'],
      ['Returning a private mutable list straight from a getter.', 'Return an unmodifiable copy, so callers cannot change your internals.'],
      ['Thinking protected means "subclasses only".', 'protected also allows every class in the same package.'],
    ],
    quiz: [
      { prompt: 'balance is private in BankAccount. Main writes acc.balance = 5;. What happens?', options: ['Compile error', 'Exception at run time', 'It works'], answer: 0, why: 'private members are visible only inside their own class. The compiler rejects the access.' },
      { prompt: 'Which access level allows the same package plus subclasses in other packages?', options: ['private', 'package-private (no keyword)', 'protected', 'public'], answer: 2, why: 'protected = package access + subclass access. public is everyone.' },
      { prompt: 'Why does BankAccount have getBalance() but no setBalance()?', options: ['Java forbids setters for int fields', 'So balance changes only through deposit, which checks the rules', 'Getters run faster than setters'], answer: 1, why: 'Leaving out the setter forces every change through the rule-checking method, protecting the invariant.' },
    ],
    deep: ['interfaces'],
  },
  {
    id: 'inheritance', track: 'Java', unit: '2. Classes and OOP', title: 'Inheritance: extends, super and constructor chaining',
    summary: 'A subclass reuses and extends a parent class. Parent constructors run first. Every class ends at Object.',
    why: 'Many classes share the same basics. A Dog and a Cat both have a name and can speak. Copy-pasting that code into every class means fixing each bug many times. Inheritance lets one class reuse and extend another.',
    explain: [
      'class Dog extends Animal means Dog inherits Animal\'s fields and methods. Animal is the parent (superclass); Dog is the child (subclass). A Dog is-an Animal.',
      'A class can extend only one class. If you write no extends, the class extends Object. So every class has Object at the top of its family tree.',
      'Constructors are not inherited, but they chain. The first line of every constructor calls a parent constructor with super(...). If you do not write it, the compiler inserts super() with no arguments.',
      'So new Dog("Rex") runs Animal\'s constructor body first, then Dog\'s. The parent part of the object is always ready before the child part.',
      'A child can override a method: same name and parameters, new body. @Override asks the compiler to check that you really overrode something. super.speak() calls the parent\'s version from inside the child.',
      'An override cannot make access more restrictive than the parent\'s. private, static and final methods cannot be overridden.',
      'Use inheritance only for a true is-a relation. For has-a, prefer composition: keep another object in a field and call it. Composition is easier to change, hence the advice "favour composition over inheritance".',
    ],
    terms: [
      ['Superclass / subclass', 'The parent class being extended / the child class that extends it.'],
      ['extends', 'The keyword that makes one class inherit from another.'],
      ['super', 'Refers to the parent: super(...) calls its constructor, super.m() calls its method.'],
      ['Override', 'A subclass method with the same name and parameters that replaces the parent\'s version.'],
      ['Object', 'java.lang.Object, the root class every class extends.'],
      ['Composition', 'Building a class by holding other objects in fields (has-a) instead of extending.'],
    ],
    analogy: 'A child inherits the family house rules from the parent and can add or change some (override). Before the child\'s room is set up, the parent\'s foundation must be built (parent constructor first). Composition is hiring a cook instead of becoming one: a Car has an Engine; it is not an Engine.',
    scenes: [
      { line: 3, title: 'One object with two layers', caption: 'new Dog("Rex") creates a single object. It has an Animal part and a Dog part.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'd', text: 'd (waiting for new)', tone: 'muted' }] },
        { label: 'Heap', boxes: [{ id: 'obj', text: 'Dog object: [Animal part][Dog part]', tone: 'new' }] },
        { label: 'Constructors', boxes: [{ id: 'dogc', text: 'Dog("Rex") called', tone: 'active' }] },
      ] },
      { line: 25, title: 'super(name) goes up first', caption: 'The first thing Dog\'s constructor does is call Animal\'s constructor.', zones: [
        { label: 'Constructors', boxes: [{ id: 'dogc', text: 'Dog(name): super(name)', tone: 'active', to: 'animc' }, { id: 'animc', text: 'Animal(name)', tone: 'new' }] },
        { label: 'Heap', boxes: [{ id: 'obj', text: 'Dog { name = null }' }] },
      ] },
      { line: 15, title: 'The parent part is built', caption: 'Animal sets name and prints first. The Dog constructor is still waiting.', zones: [
        { label: 'Constructors', boxes: [{ id: 'animc', text: 'Animal(name) runs', tone: 'active', to: 'obj' }, { id: 'dogc', text: 'Dog(name) waiting', tone: 'muted' }] },
        { label: 'Heap', boxes: [{ id: 'obj', text: 'Dog { name = "Rex" }', tone: 'active' }] },
        { label: 'Output', boxes: [{ id: 'o1', text: 'Animal constructor', tone: 'new' }] },
      ] },
      { line: 26, title: 'Then the child part', caption: 'Control returns to Dog\'s constructor, which prints. new returns the reference to d.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'd', text: 'd', tone: 'new', to: 'obj' }] },
        { label: 'Heap', boxes: [{ id: 'obj', text: 'Dog { name = "Rex" }' }] },
        { label: 'Output', boxes: [{ id: 'o1', text: 'Animal constructor', tone: 'muted' }, { id: 'o2', text: 'Dog constructor', tone: 'new' }] },
      ] },
      { line: 31, title: 'The override calls up with super', caption: 'd.speak() runs Dog\'s override. It first calls super.speak(), then adds its own line.', zones: [
        { label: 'Calls', boxes: [{ id: 'call', text: 'd.speak()', to: 'dogs' }, { id: 'dogs', text: 'Dog.speak() (override)', tone: 'active', to: 'anims' }, { id: 'anims', text: 'super.speak() = Animal.speak()', tone: 'active' }] },
        { label: 'Output', boxes: [{ id: 'o3', text: '...', tone: 'new' }, { id: 'o4', text: 'Rex says Woof', tone: 'new' }] },
      ] },
      { line: 6, title: 'Object is the root', caption: 'Animal has no extends, so its parent is java.lang.Object. Every class ends there.', zones: [
        { label: 'Family tree', boxes: [{ id: 'dogk', text: 'Dog', to: 'animk' }, { id: 'animk', text: 'Animal', to: 'objk' }, { id: 'objk', text: 'java.lang.Object', tone: 'active' }] },
      ] },
    ],
    code: `public class Main {
    public static void main(String[] args) {
        Dog d = new Dog("Rex");
        d.speak();
        System.out.println(d.name + " is an Animal: " + (d instanceof Animal));
        System.out.println("Parent of Animal: " + Animal.class.getSuperclass().getName());
    }
}

class Animal {
    protected final String name;

    Animal(String name) {
        this.name = name;
        System.out.println("Animal constructor");
    }

    void speak() {
        System.out.println("...");
    }
}

class Dog extends Animal {
    Dog(String name) {
        super(name);
        System.out.println("Dog constructor");
    }

    @Override
    void speak() {
        super.speak();
        System.out.println(name + " says Woof");
    }
}`,
    codeKind: 'runnable',
    output: 'Animal constructor\nDog constructor\n...\nRex says Woof\nRex is an Animal: true\nParent of Animal: java.lang.Object',
    mistakes: [
      ['Extending a class just to reuse a few of its methods.', 'Ask "is it really an X?" If not, use composition: hold the other object in a field.'],
      ['Leaving out @Override and misspelling the method name.', 'Always add @Override; the compiler then catches the typo.'],
      ['Expecting the child constructor to run first.', 'Parent constructors always run first, through super(...).'],
      ['Calling an overridable method from a constructor.', 'Avoid it. The child\'s override would run before the child\'s fields are set.'],
    ],
    quiz: [
      { prompt: 'What prints first for new Dog("Rex")?', options: ['Animal constructor', 'Nothing, constructors are inherited', 'Dog constructor'], answer: 0, why: 'Dog\'s constructor calls super(name) first, so Animal\'s body runs before Dog\'s.' },
      { prompt: 'How many classes can one Java class extend directly?', options: ['Two', 'Any number', 'One'], answer: 2, why: 'Java allows single class inheritance. (A class can implement many interfaces.)' },
      { prompt: 'A class has no extends clause. What is its parent?', options: ['java.lang.Object', 'The other class in the same file', 'It has none'], answer: 0, why: 'Every class without extends implicitly extends Object.' },
      { prompt: 'A Car needs an Engine. Which design is better?', options: ['class Car extends Engine', 'class Car with a private Engine field', 'class Engine extends Car'], answer: 1, why: 'A car has an engine; it is not an engine. That is composition.' },
    ],
    deep: ['interfaces'],
  },
  {
    id: 'polymorphism', track: 'Java', unit: '2. Classes and OOP', title: 'Polymorphism: overloading, overriding and dynamic dispatch',
    summary: 'The reference type decides what you may call. The real object decides which overridden method runs.',
    why: 'You want one piece of code, such as "print the area of every shape", to work even for shapes added next year. Without polymorphism you write if-else chains on the type everywhere. Polymorphism lets each object answer in its own way.',
    explain: [
      'Polymorphism means "many forms": one call, different behaviour depending on the object. Java has two kinds.',
      'Compile-time polymorphism is overloading. Several methods share a name but take different parameters. The compiler picks one from the argument types, before the program runs. add(2, 3) and add("2", "3") call different methods.',
      'Runtime polymorphism is overriding. Shape s = new Rect(2, 3) involves two types. The reference type, Shape, is what the compiler sees. The object type, Rect, is what really sits on the heap.',
      'The compiler only lets you use methods and fields that the reference type declares. But when s.area() runs, the JVM checks the actual object and calls its version. This is dynamic dispatch.',
      'So the same line s.area() gives 6 for a Rect and 16 for a Square. New shape classes work without changing the calling code.',
      'Casting changes the type you view an object through. Upcasting, from Square to Shape, is automatic and safe. Downcasting, from Shape to Square, needs a cast and throws ClassCastException if the object is something else.',
      'Check first with instanceof. Since Java 16, if (s instanceof Square sq) tests and casts in one step. Fields and static methods are not polymorphic; the reference type decides them.',
    ],
    terms: [
      ['Overloading', 'Same method name, different parameter lists. Chosen by the compiler.'],
      ['Overriding', 'A subclass replaces a parent method with the same signature. Chosen at run time.'],
      ['Reference type', 'The declared type of the variable, such as Shape in Shape s.'],
      ['Object type', 'The real class of the object on the heap, such as Rect.'],
      ['Dynamic dispatch', 'The JVM choosing the overridden method from the object type at run time.'],
      ['ClassCastException', 'The error when you cast an object to a type it is not.'],
      ['instanceof', 'An operator that checks whether an object is of a given type.'],
    ],
    analogy: 'A universal TV remote is the reference type: it only has the buttons it was designed with. The TV it points at is the object type. Pressing "power" (calling area()) makes a Sony or an LG respond in its own way. You cannot press a button the remote does not have, even if the TV supports it.',
    scenes: [
      { line: 6, title: 'Overloading is picked at compile time', caption: 'The compiler looks at the argument types and fixes which add to call. Nothing is decided at run time.', zones: [
        { label: 'Compiler', boxes: [{ id: 'c1', text: 'add(2, 3) -> add(int, int)', tone: 'active' }, { id: 'c2', text: 'add("2", "3") -> add(String, String)', tone: 'active' }] },
        { label: 'Output', boxes: [{ id: 'o1', text: '5 23', tone: 'new' }] },
      ] },
      { line: 7, title: 'One variable, two types', caption: 'The compiler sees s as a Shape. The heap holds a Rect.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 's', text: 'Shape s (reference type)', tone: 'new', to: 'rect' }] },
        { label: 'Heap', boxes: [{ id: 'rect', text: 'Rect object (w = 2, h = 3)', tone: 'new' }] },
      ] },
      { line: 8, title: 'Dynamic dispatch picks Rect.area()', caption: 's.area() is resolved at run time. The JVM follows the arrow and finds Rect\'s override.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 's', text: 'Shape s', to: 'rect' }] },
        { label: 'Heap', boxes: [{ id: 'rect', text: 'Rect object (w = 2, h = 3)', tone: 'active' }] },
        { label: 'JVM', boxes: [{ id: 'jvm', text: 'object is Rect -> Rect.area()', tone: 'active' }] },
        { label: 'Output', boxes: [{ id: 'o2', text: 'Rect area 6', tone: 'new' }] },
      ] },
      { line: 10, title: 'Same line, different object', caption: 's now points to a Square. The same call runs Square.area().', zones: [
        { label: 'Stack (main)', boxes: [{ id: 's', text: 'Shape s', to: 'sq' }] },
        { label: 'Heap', boxes: [{ id: 'rect', text: 'Rect object: unreachable', tone: 'gone' }, { id: 'sq', text: 'Square object (side = 4)', tone: 'active' }] },
        { label: 'Output', boxes: [{ id: 'o3', text: 'Square area 16', tone: 'new' }] },
      ] },
      { line: 11, title: 'instanceof checks, then casts', caption: 'The pattern sq gives a Square view of the same object, so side can be read.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 's', text: 'Shape s', to: 'sq' }, { id: 'sqv', text: 'Square sq (same object)', tone: 'new', to: 'sq' }] },
        { label: 'Heap', boxes: [{ id: 'sq', text: 'Square object (side = 4)' }] },
        { label: 'Output', boxes: [{ id: 'o4', text: 'side = 4', tone: 'new' }] },
      ] },
      { line: 15, title: 'A wrong downcast fails', caption: 'Casting a Square to Rect compiles, because both are Shapes. At run time the JVM refuses.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 's', text: 'Shape s', to: 'sq' }, { id: 'bad', text: '(Rect) s', tone: 'gone', to: 'sq' }] },
        { label: 'Heap', boxes: [{ id: 'sq', text: 'Square object (side = 4)' }] },
        { label: 'Error', boxes: [{ id: 'cce', text: 'ClassCastException', tone: 'gone' }] },
      ] },
    ],
    code: `public class Main {
    static int add(int a, int b) { return a + b; }
    static String add(String a, String b) { return a + b; }

    public static void main(String[] args) {
        System.out.println(add(2, 3) + " " + add("2", "3"));
        Shape s = new Rect(2, 3);
        System.out.println(s.getClass().getSimpleName() + " area " + s.area());
        s = new Square(4);
        System.out.println(s.getClass().getSimpleName() + " area " + s.area());
        if (s instanceof Square sq) {
            System.out.println("side = " + sq.side);
        }
        try {
            Rect r = (Rect) s;
        } catch (ClassCastException e) {
            System.out.println("A Square is not a Rect");
        }
    }
}

class Shape { int area() { return 0; } }

class Rect extends Shape {
    final int w, h;
    Rect(int w, int h) { this.w = w; this.h = h; }
    @Override int area() { return w * h; }
}

class Square extends Shape {
    final int side;
    Square(int side) { this.side = side; }
    @Override int area() { return side * side; }
}`,
    codeKind: 'runnable',
    output: '5 23\nRect area 6\nSquare area 16\nside = 4\nA Square is not a Rect',
    mistakes: [
      ['Thinking overloading is decided at run time.', 'The compiler picks overloads from argument types. Only overriding is dynamic.'],
      ['Downcasting without checking the type.', 'Use if (x instanceof Type t) before treating x as that type.'],
      ['Writing if (shape is Rect) ... else if (shape is Square) ... everywhere.', 'Put the behaviour in an overridden method and just call shape.area().'],
      ['Expecting fields or static methods to be overridden.', 'Only instance methods use dynamic dispatch. Fields and static methods follow the reference type.'],
    ],
    quiz: [
      { prompt: 'Shape s = new Square(4); Which area() runs for s.area()?', options: ['Square.area()', 'Compile error', 'Shape.area()'], answer: 0, why: 'Dynamic dispatch uses the object type, which is Square.' },
      { prompt: 'Which choice is made by the compiler, not at run time?', options: ['Rect.area() vs Square.area()', 'Throwing ClassCastException', 'add(int, int) vs add(String, String)'], answer: 2, why: 'Overload selection uses static argument types at compile time.' },
      { prompt: 's points to a Square. What does Rect r = (Rect) s; do?', options: ['Compile error', 'Throws ClassCastException at run time', 'Turns the Square into a Rect'], answer: 1, why: 'The cast compiles because a Shape might be a Rect. The JVM checks the real object and refuses.' },
      { prompt: 'Shape s = new Rect(2, 3); Can you write s.w?', options: ['No, Shape does not declare w', 'Only after the program starts', 'Yes, the object has w'], answer: 0, why: 'The compiler only allows what the reference type declares. Cast or use instanceof first.' },
    ],
    deep: ['interfaces'],
  },
  {
    id: 'abstraction-interfaces', track: 'Java', unit: '2. Classes and OOP', title: 'Abstraction: abstract classes vs interfaces',
    summary: 'An interface is a contract many classes can sign. An abstract class is a half-built parent that shares state and code.',
    why: 'Callers should not care how a payment is processed, only that it can be. Abstraction lets you write code against "what it can do" and swap the "how" freely. Java has two tools for this, and interviews always ask when to use which.',
    explain: [
      'Abstraction means showing what something does and hiding how it does it. In Java you express it with abstract classes and interfaces.',
      'An abstract class cannot be created with new. It can have fields, constructors and normal methods, plus abstract methods with no body. A subclass must implement every abstract method, or be abstract too.',
      'An interface is a contract: a list of methods a class promises to provide. Its methods are public and abstract by default. Any field in an interface is a public static final constant.',
      'Since Java 8, interfaces can also have default methods (with a body) and static methods. Since Java 9 they can have private methods to share code between defaults. An interface still has no instance fields and no constructor.',
      'A class extends one class but can implement many interfaces. Use an interface for a capability many unrelated classes share, like Comparable or Runnable. Use an abstract class to share state and code among close relatives.',
      'Two interfaces may give the same default method, like Swimmer and Flyer both defining move(). The class must then override it, or it does not compile. Inside, Swimmer.super.move() calls one specific version.',
      'Real code often combines both. An interface defines the contract, an abstract base class holds shared code, and concrete classes fill in details. Spring is built on programming to interfaces.',
    ],
    terms: [
      ['Abstraction', 'Exposing what an object does while hiding how it does it.'],
      ['Abstract class', 'A class marked abstract. It cannot be instantiated and may contain abstract methods.'],
      ['Abstract method', 'A method with no body. Subclasses must provide one.'],
      ['Interface', 'A contract of methods (plus constants, default and static methods) a class can implement.'],
      ['implements', 'The keyword a class uses to promise it fulfils an interface.'],
      ['Default method', 'An interface method with a body that implementing classes get for free.'],
      ['Concrete class', 'A normal class with no missing methods, so you can create it with new.'],
    ],
    analogy: 'An interface is a job description: "must be able to drive". Anyone can sign it, and one person can hold many job descriptions. An abstract class is a half-built franchise shop: walls, till and rules are ready (state and code), but each owner must finish the menu (abstract methods). You can join only one franchise.',
    scenes: [
      { line: 13, title: 'The interface is the contract', caption: 'Payable lists what every payment must offer. amount() has no body; receipt() and currency() do.', zones: [
        { label: 'interface Payable', boxes: [{ id: 'amt', text: 'int amount(): abstract', tone: 'active' }, { id: 'rcpt', text: 'receipt(): default (has a body)' }, { id: 'cur', text: 'currency(): static' }] },
      ] },
      { line: 18, title: 'The abstract class adds state', caption: 'Payment implements Payable, stores amount and has a constructor. process() is left abstract for subclasses.', zones: [
        { label: 'interface Payable', boxes: [{ id: 'pay', text: 'Payable (contract)' }] },
        { label: 'abstract class Payment', boxes: [{ id: 'pmt', text: 'Payment implements Payable', tone: 'active', to: 'pay' }, { id: 'fld', text: 'private final int amount' }, { id: 'abs', text: 'abstract void process()', tone: 'new' }] },
        { label: 'class CardPayment', boxes: [{ id: 'card', text: 'CardPayment extends Payment', to: 'pmt' }] },
      ] },
      { line: 3, title: 'Only concrete classes are created', caption: 'new Payment(...) would not compile. new CardPayment(250) works, and p can be typed as the abstract parent.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'p', text: 'Payment p', tone: 'new', to: 'obj' }, { id: 'bad', text: 'new Payment(250): not allowed', tone: 'gone' }] },
        { label: 'Heap', boxes: [{ id: 'obj', text: 'CardPayment { amount = 250 }', tone: 'new' }] },
      ] },
      { line: 27, title: 'The concrete method runs', caption: 'p.process() dispatches to CardPayment\'s version.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'p', text: 'Payment p', to: 'obj' }] },
        { label: 'Heap', boxes: [{ id: 'obj', text: 'CardPayment { amount = 250 }', tone: 'active' }] },
        { label: 'Output', boxes: [{ id: 'o1', text: 'Charging card 250', tone: 'new' }] },
      ] },
      { line: 14, title: 'A default method uses the contract', caption: 'receipt() lives in the interface. It calls amount() and currency() without knowing the concrete class.', zones: [
        { label: 'interface Payable', boxes: [{ id: 'rcpt', text: 'receipt()', tone: 'active', to: 'amt' }, { id: 'amt', text: 'amount() -> 250' }, { id: 'cur', text: 'currency() -> "INR"' }] },
        { label: 'Output', boxes: [{ id: 'o2', text: 'Paid 250 INR', tone: 'new' }] },
      ] },
      { line: 33, title: 'Diamond: two defaults, one name', caption: 'Swimmer and Flyer both define move(). Duck must override it and choose with X.super.move().', zones: [
        { label: 'Interfaces', boxes: [{ id: 'sw', text: 'Swimmer.move() = "swim"' }, { id: 'fl', text: 'Flyer.move() = "fly"' }] },
        { label: 'class Duck', boxes: [{ id: 'dm', text: 'Duck.move() override', tone: 'active', to: 'sw' }, { id: 'dm2', text: 'also calls Flyer.super.move()', tone: 'active', to: 'fl' }] },
        { label: 'Output', boxes: [{ id: 'o3', text: 'swim and fly', tone: 'new' }] },
      ] },
    ],
    code: `public class Main {
    public static void main(String[] args) {
        Payment p = new CardPayment(250);
        p.process();
        System.out.println(p.receipt());
        System.out.println(Payable.currency());
        Duck d = new Duck();
        System.out.println(d.move());
    }
}

interface Payable {
    int amount();
    default String receipt() { return "Paid " + amount() + " " + currency(); }
    static String currency() { return "INR"; }
}

abstract class Payment implements Payable {
    private final int amount;
    Payment(int amount) { this.amount = amount; }
    public int amount() { return amount; }
    abstract void process();
}

class CardPayment extends Payment {
    CardPayment(int amount) { super(amount); }
    void process() { System.out.println("Charging card " + amount()); }
}

interface Swimmer { default String move() { return "swim"; } }
interface Flyer { default String move() { return "fly"; } }
class Duck implements Swimmer, Flyer {
    public String move() { return Swimmer.super.move() + " and " + Flyer.super.move(); }
}`,
    codeKind: 'runnable',
    output: 'Charging card 250\nPaid 250 INR\nINR\nswim and fly',
    mistakes: [
      ['Calling new on an abstract class.', 'Create a concrete subclass (or an anonymous class) that fills in the abstract methods.'],
      ['Putting changing state in an interface, like int count = 0;.', 'Interface fields are always constants. Keep state in classes.'],
      ['Choosing an abstract class just to share one helper method.', 'Prefer an interface with a default method. It keeps the single extends slot free.'],
      ['Being surprised by the compile error when two interfaces have the same default method.', 'Override it in the class and pick one with X.super.method(), or combine them.'],
    ],
    quiz: [
      { prompt: 'Which of these can an interface NOT have?', options: ['default methods', 'static methods', 'instance fields stored per object', 'constants'], answer: 2, why: 'Interface fields are always public static final constants. Per-object state belongs in classes.' },
      { prompt: 'A class needs to fit two unrelated contracts. What can it do?', options: ['Implement two interfaces', 'Neither is allowed in Java', 'Extend two abstract classes'], answer: 0, why: 'Java allows one superclass but many interfaces.' },
      { prompt: 'Duck implements Swimmer and Flyer, both with a default move(). Duck does not override move(). Result?', options: ['Swimmer\'s move wins because it is listed first', 'Compile error: Duck must override move()', 'Runtime error when move() is called'], answer: 1, why: 'The compiler cannot choose between two equal defaults, so the class must resolve the conflict.' },
      { prompt: 'Can an abstract class have a constructor?', options: ['Yes, subclasses call it with super(...)', 'Only if it has no abstract methods', 'No, because it cannot be instantiated'], answer: 0, why: 'Payment has a constructor that sets amount. CardPayment calls it via super(amount).' },
    ],
    deep: ['interfaces'],
  },
  {
    id: 'enums', track: 'Java', unit: '2. Classes and OOP', title: 'Enums: a fixed set of objects',
    summary: 'An enum is a class with a fixed list of instances. Each constant is one object, created once.',
    why: 'Many values come from a small fixed list: order status, coffee size, day of the week. Plain strings or ints let typos like "MEDUIM" or 7 slip through. An enum turns the list into a real type, so the compiler rejects anything else.',
    explain: [
      'An enum is a class with a fixed set of instances, written as a list of constants. enum Size { SMALL, MEDIUM, LARGE } creates exactly three Size objects.',
      'Each constant is created once, when the enum class is initialised. There is exactly one MEDIUM object in the JVM, so comparing enums with == is safe and correct.',
      'Enums can have fields, constructors and methods. SMALL(200) passes 200 to the constructor. The constructor is always private, so nobody can create more constants with new.',
      'values() returns all constants in declaration order. valueOf("MEDIUM") finds one by its exact name and throws IllegalArgumentException for an unknown name. ordinal() gives the position, starting at 0.',
      'switch works naturally on enums. A switch expression must cover every constant, so the compiler complains when a new constant is added and a case is missing.',
      'Every enum extends java.lang.Enum, so it cannot extend another class. It can implement interfaces. A one-constant enum is the simplest thread-safe singleton.',
      'For maps and sets keyed by an enum, use EnumMap and EnumSet. They are backed by arrays or bit flags, so they are very fast.',
    ],
    terms: [
      ['Enum', 'A special class whose instances are a fixed list of named constants.'],
      ['Enum constant', 'One named instance of the enum, such as SMALL.'],
      ['ordinal()', 'The 0-based position of a constant in its declaration.'],
      ['values() / valueOf()', 'Get all constants in order / get one constant by its exact name.'],
      ['Switch expression', 'A switch that returns a value, written with case X -> result.'],
      ['Singleton', 'A class that has exactly one instance in the whole program.'],
    ],
    analogy: 'A coffee shop menu board lists exactly three cup sizes. Each size is one real cup design kept on the shelf (one object per constant). Each has its own volume printed on it (a field). Asking for "medium" by name finds that cup; asking for "jumbo" gets "no such size" (IllegalArgumentException).',
    scenes: [
      { line: 7, title: 'Constants are built once', caption: 'When Size is first used, its constructor runs once per constant. Three objects exist from then on.', zones: [
        { label: 'Constructor', boxes: [{ id: 'ctor', text: 'Size(int ml): this.ml = ml', tone: 'active' }] },
        { label: 'Enum Size (fixed objects)', boxes: [{ id: 'small', text: 'SMALL { ml = 200, ordinal 0 }', tone: 'new' }, { id: 'medium', text: 'MEDIUM { ml = 350, ordinal 1 }', tone: 'new' }, { id: 'large', text: 'LARGE { ml = 500, ordinal 2 }', tone: 'new' }] },
      ] },
      { line: 21, title: 'values() walks them in order', caption: 'values() returns all constants in declaration order. The loop variable s points to each one.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 's', text: 's (loop variable)', tone: 'active', to: 'small' }] },
        { label: 'Enum Size (fixed objects)', boxes: [{ id: 'small', text: 'SMALL { ml = 200, ordinal 0 }', tone: 'active' }, { id: 'medium', text: 'MEDIUM { ml = 350, ordinal 1 }', tone: 'muted' }, { id: 'large', text: 'LARGE { ml = 500, ordinal 2 }', tone: 'muted' }] },
      ] },
      { line: 13, title: 'switch on the enum', caption: 'price(s) switches on the constant. Every constant has a case, so no default is needed.', zones: [
        { label: 'switch (size)', boxes: [{ id: 'c1', text: 'SMALL -> "Rs 100"', tone: 'active' }, { id: 'c2', text: 'MEDIUM -> "Rs 150"', tone: 'muted' }, { id: 'c3', text: 'LARGE -> "Rs 180"', tone: 'muted' }] },
        { label: 'Output', boxes: [{ id: 'o1', text: 'SMALL 200ml Rs 100 ordinal=0', tone: 'new' }] },
      ] },
      { line: 24, title: 'valueOf finds by name', caption: 'valueOf("MEDIUM") returns the existing MEDIUM object. It does not create a new one.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'order', text: 'order', tone: 'new', to: 'medium' }] },
        { label: 'Enum Size (fixed objects)', boxes: [{ id: 'small', text: 'SMALL', tone: 'muted' }, { id: 'medium', text: 'MEDIUM { ml = 350, ordinal 1 }', tone: 'active' }, { id: 'large', text: 'LARGE', tone: 'muted' }] },
      ] },
      { line: 25, title: '== is safe for enums', caption: 'order and Size.MEDIUM point to the same single object, so == is true.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'order', text: 'order', to: 'medium' }, { id: 'ref', text: 'Size.MEDIUM', to: 'medium' }] },
        { label: 'Enum Size (fixed objects)', boxes: [{ id: 'medium', text: 'MEDIUM (the only one)', tone: 'active' }] },
        { label: 'Output', boxes: [{ id: 'o2', text: 'true', tone: 'new' }] },
      ] },
    ],
    code: `public class Main {
    enum Size {
        SMALL(200), MEDIUM(350), LARGE(500);

        private final int ml;

        Size(int ml) { this.ml = ml; }

        int ml() { return ml; }
    }

    static String price(Size size) {
        return switch (size) {
            case SMALL -> "Rs 100";
            case MEDIUM -> "Rs 150";
            case LARGE -> "Rs 180";
        };
    }

    public static void main(String[] args) {
        for (Size s : Size.values()) {
            System.out.println(s + " " + s.ml() + "ml " + price(s) + " ordinal=" + s.ordinal());
        }
        Size order = Size.valueOf("MEDIUM");
        System.out.println(order == Size.MEDIUM);
    }
}`,
    codeKind: 'runnable',
    output: 'SMALL 200ml Rs 100 ordinal=0\nMEDIUM 350ml Rs 150 ordinal=1\nLARGE 500ml Rs 180 ordinal=2\ntrue',
    mistakes: [
      ['Using String or int constants for a fixed set of choices.', 'Use an enum, so the compiler rejects invalid values.'],
      ['Saving ordinal() to a database.', 'Save name() instead. Reordering constants changes every ordinal.'],
      ['Passing user input straight to valueOf.', 'Handle IllegalArgumentException, or check the name against values() first.'],
    ],
    quiz: [
      { prompt: 'How many Size.MEDIUM objects exist in one running JVM?', options: ['One per thread', 'One per use', 'Exactly one'], answer: 2, why: 'Each constant is created once when the enum is initialised and reused everywhere.' },
      { prompt: 'What does Size.valueOf("medium") (lowercase) do?', options: ['Returns MEDIUM', 'Throws IllegalArgumentException', 'Returns null'], answer: 1, why: 'valueOf needs the exact constant name, including case.' },
      { prompt: 'What is Size.LARGE.ordinal()?', options: ['2', '500', '3'], answer: 0, why: 'Ordinals start at 0: SMALL 0, MEDIUM 1, LARGE 2.' },
      { prompt: 'Can other code write new Size(600)?', options: ['Only inside main', 'Yes', 'No, enum constructors are always private'], answer: 2, why: 'Enum constructors are private, so the set of constants is fixed.' },
    ],
    deep: ['language'],
  },
  {
    id: 'equals-hashcode', track: 'Java', unit: '2. Classes and OOP', title: 'equals and hashCode: the contract and the HashSet bug',
    summary: 'equals decides if two objects mean the same thing. hashCode picks the bucket. Override both together, or hash collections break.',
    why: 'You add two "equal" points to a HashSet and get size 2. Or you put a key in a HashMap and cannot find it again. Both bugs come from equals and hashCode disagreeing. Nearly every Java interview asks about this pair.',
    explain: [
      'Every class inherits equals() and hashCode() from Object. The default equals is identity: it is true only for the very same object, just like ==.',
      'Usually you want value equality: two Points with the same x and y should be equal. So you override equals to compare those fields.',
      'Hash-based collections such as HashSet and HashMap call hashCode() first. The hash picks a bucket, a slot in an internal array. Only objects in that bucket are then compared with equals.',
      'The contract: if a.equals(b) is true, a.hashCode() must equal b.hashCode(). The reverse is not required. Different objects may share a hash code; that is a collision.',
      'Override equals but forget hashCode, and two equal objects keep different default hash codes. They usually land in different buckets, equals is never called, and duplicates appear.',
      'equals must also be consistent. a.equals(a) is true, a.equals(b) matches b.equals(a), and x.equals(null) is false. Use the same fields in both methods; Objects.hash(x, y) is an easy correct hashCode.',
      'Do not change fields used in hashCode while the object sits in a set or is a map key. Records generate correct equals and hashCode for you.',
    ],
    terms: [
      ['Identity', 'Being the very same object in memory. == checks identity.'],
      ['equals()', 'A method that decides whether two objects should count as equal.'],
      ['hashCode()', 'A method that returns an int used to pick a bucket in hash collections.'],
      ['Bucket', 'One slot in a HashMap or HashSet\'s internal array. It holds entries with matching hash positions.'],
      ['Hash collision', 'Two different objects whose hash codes lead to the same bucket.'],
      ['Record', 'A short class form (record Point(int x, int y)) with generated equals, hashCode and toString.'],
    ],
    analogy: 'A HashSet is a wall of mailboxes. hashCode is the mailbox number; equals is reading the name on each letter inside. If two letters for the same person get different mailbox numbers, nobody ever compares names, and the person gets two mailboxes. That is the duplicate bug.',
    scenes: [
      { line: 26, title: 'RawPoint #1 goes in', caption: 'RawPoint has no hashCode override, so its default hash puts it in some bucket, say A.', zones: [
        { label: 'HashSet raw (buckets)', boxes: [{ id: 'ba', text: 'bucket A: RawPoint(1, 2) #1', tone: 'new' }, { id: 'bb', text: 'bucket B: empty', tone: 'muted' }] },
      ] },
      { line: 27, title: 'RawPoint #2 lands elsewhere', caption: 'A different object gets a different default hash. It goes to bucket B, equals is never asked, and you have a duplicate.', zones: [
        { label: 'HashSet raw (buckets)', boxes: [{ id: 'ba', text: 'bucket A: RawPoint(1, 2) #1' }, { id: 'bb', text: 'bucket B: RawPoint(1, 2) #2', tone: 'gone' }] },
        { label: 'Result', boxes: [{ id: 'r1', text: 'raw size = 2 (duplicate)', tone: 'gone' }] },
      ] },
      { line: 29, title: 'Point hashes its fields', caption: 'Point.hashCode() is Objects.hash(1, 2). The same fields always give the same bucket.', zones: [
        { label: 'HashSet good (buckets)', boxes: [{ id: 'bc', text: 'bucket C: Point(1, 2)', tone: 'new' }] },
      ] },
      { line: 30, title: 'Same bucket, then equals', caption: 'The second Point(1, 2) hashes to bucket C too. equals compares x and y, finds a match, and add returns false.', zones: [
        { label: 'Incoming', boxes: [{ id: 'np', text: 'new Point(1, 2)', tone: 'active', to: 'bc' }] },
        { label: 'HashSet good (buckets)', boxes: [{ id: 'bc', text: 'bucket C: Point(1, 2)', tone: 'active' }] },
        { label: 'equals check', boxes: [{ id: 'eq', text: 'x == x && y == y -> true: not added', tone: 'gone' }] },
      ] },
      { line: 33, title: 'Lookups work too', caption: 'contains(new Point(1, 2)) hashes to bucket C and equals finds the stored point.', zones: [
        { label: 'Lookup', boxes: [{ id: 'q', text: 'contains(new Point(1, 2))', tone: 'active', to: 'bc' }] },
        { label: 'HashSet good (buckets)', boxes: [{ id: 'bc', text: 'bucket C: Point(1, 2)', tone: 'active' }] },
        { label: 'Output', boxes: [{ id: 'o', text: 'raw 2, good 1, contains true', tone: 'new' }] },
      ] },
    ],
    code: `import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

public class Main {
    static class RawPoint {
        final int x, y;
        RawPoint(int x, int y) { this.x = x; this.y = y; }
    }

    static class Point {
        final int x, y;
        Point(int x, int y) { this.x = x; this.y = y; }
        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof Point p)) return false;
            return x == p.x && y == p.y;
        }

        @Override public int hashCode() { return Objects.hash(x, y); }
    }

    public static void main(String[] args) {
        Set<RawPoint> raw = new HashSet<>();
        raw.add(new RawPoint(1, 2));
        raw.add(new RawPoint(1, 2));
        Set<Point> good = new HashSet<>();
        good.add(new Point(1, 2));
        good.add(new Point(1, 2));
        System.out.println("raw size = " + raw.size());
        System.out.println("good size = " + good.size());
        System.out.println(good.contains(new Point(1, 2)));
    }
}`,
    codeKind: 'runnable',
    output: 'raw size = 2\ngood size = 1\ntrue',
    mistakes: [
      ['Overriding equals without hashCode.', 'Always override both, using the same fields. Or use a record.'],
      ['Writing equals(Point other) instead of equals(Object o).', 'That overloads instead of overriding. Use equals(Object o) with @Override.'],
      ['Changing a hashCode field while the object is inside a HashSet.', 'Use immutable keys, or remove the object, change it, and add it again.'],
      ['Assuming equal hash codes mean equal objects.', 'Hash codes can collide. Only equals decides equality.'],
    ],
    quiz: [
      { prompt: 'A class overrides equals but not hashCode. You add two equal objects to a HashSet. Size?', options: ['Usually 2', 'Compile error', '1'], answer: 0, why: 'Default hash codes differ, so the objects go to different buckets and equals is never compared.' },
      { prompt: 'If a.hashCode() == b.hashCode(), then...', options: ['a.equals(b) must be true', 'a.equals(b) may be true or false', 'a == b must be true'], answer: 1, why: 'Collisions are allowed. Only "equal objects must have equal hashes" is required.' },
      { prompt: 'What does Object\'s default equals compare?', options: ['Identity: whether it is the same object', 'The hash codes', 'All fields'], answer: 0, why: 'Object.equals is identity, the same as ==.' },
      { prompt: 'Adding to a HashSet, which happens first?', options: ['toString', 'equals against every element', 'hashCode to choose a bucket'], answer: 2, why: 'hashCode narrows the search to one bucket; equals then checks only that bucket.' },
    ],
    deep: ['language', 'collections'],
  },
  {
    id: 'immutability', track: 'Java', unit: '2. Classes and OOP', title: 'Immutable classes: the recipe and why it matters',
    summary: 'An immutable object never changes after construction. Build one with final fields, no setters and defensive copies.',
    why: 'When an object can change, any code holding a reference can change it behind your back. That causes bugs across threads and broken HashMap keys. An immutable object can never change, so you can share it freely.',
    explain: [
      'An immutable object\'s state never changes after its constructor finishes. String, Integer and LocalDate are all immutable.',
      'The recipe has five steps. Make the class final, so no subclass can add mutability. Make every field private final. Provide no setters. Copy mutable inputs in the constructor. Never hand out a mutable internal object.',
      'Defensive copies matter most. If the constructor just stored the caller\'s list, the caller could add "Hacking" later and change your object. List.copyOf(skills) stores your own unmodifiable copy.',
      'To "change" an immutable object, return a new one, like withName(...). String.toUpperCase() works the same way.',
      'Why bother? Immutable objects are thread-safe with no locks, because nothing can change. They are safe HashMap keys, since their hashCode never changes. They are also easy to cache and reason about.',
      'Know three kinds of list. List.of and List.copyOf make unmodifiable lists. Collections.unmodifiableList(list) is only a read-only view; the original can still change underneath. Writing to either throws UnsupportedOperationException.',
      'Java records are a short way to write immutable data classes, with final fields and generated accessors. They still need defensive copies for mutable fields such as lists.',
    ],
    terms: [
      ['Immutable object', 'An object whose state cannot change after it is constructed.'],
      ['Defensive copy', 'Copying a mutable input or output so outside code cannot change your internals.'],
      ['Unmodifiable list', 'A list that throws an exception on add, remove or set.'],
      ['View', 'A wrapper that shows another collection\'s data live, without copying it.'],
      ['UnsupportedOperationException', 'The error thrown when you try to change an unmodifiable collection.'],
      ['Record', 'A compact class form with final fields and generated equals, hashCode and toString.'],
    ],
    analogy: 'An immutable object is a printed certificate. To correct a name, you print a new certificate (withName); you never scribble on the old one. A defensive copy is photocopying the documents someone hands you, so their later edits do not change your file.',
    scenes: [
      { line: 6, title: 'The caller has a mutable list', caption: 'skills points to an ArrayList the caller can still change.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'skills', text: 'skills', to: 'list1' }] },
        { label: 'Heap', boxes: [{ id: 'list1', text: 'ArrayList ["Java"] (mutable)', tone: 'new' }] },
      ] },
      { line: 26, title: 'The constructor copies it', caption: 'List.copyOf makes a separate unmodifiable list. The Employee points only to its own copy.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'skills', text: 'skills', to: 'list1' }, { id: 'e', text: 'e', tone: 'new', to: 'emp1' }] },
        { label: 'Heap', boxes: [{ id: 'list1', text: 'ArrayList ["Java"] (mutable)' }, { id: 'emp1', text: 'Employee { name = "Asha" }', tone: 'new', to: 'copy' }, { id: 'copy', text: 'own copy ["Java"] (unmodifiable)', tone: 'new' }] },
      ] },
      { line: 8, title: 'Caller changes its own list', caption: 'Adding "Hacking" changes only the caller\'s ArrayList. The employee still prints [Java].', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'skills', text: 'skills', to: 'list1' }, { id: 'e', text: 'e', to: 'emp1' }] },
        { label: 'Heap', boxes: [{ id: 'list1', text: 'ArrayList ["Java", "Hacking"]', tone: 'active' }, { id: 'emp1', text: 'Employee { name = "Asha" }', to: 'copy' }, { id: 'copy', text: 'own copy ["Java"] (unchanged)' }] },
      ] },
      { line: 11, title: 'Writing through the getter fails', caption: 'skills() returns the unmodifiable copy. add("SQL") throws UnsupportedOperationException.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'call', text: 'e.skills().add("SQL")', tone: 'gone', to: 'copy' }] },
        { label: 'Heap', boxes: [{ id: 'copy', text: 'own copy ["Java"] (unmodifiable)' }] },
        { label: 'Error', boxes: [{ id: 'err', text: 'UnsupportedOperationException', tone: 'gone' }] },
      ] },
      { line: 15, title: '"Changing" returns a new object', caption: 'withName builds a new Employee. Both share the unmodifiable list safely, and e is untouched.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'e', text: 'e', to: 'emp1' }, { id: 'promoted', text: 'promoted', tone: 'new', to: 'emp2' }] },
        { label: 'Heap', boxes: [{ id: 'emp1', text: 'Employee { name = "Asha" }', to: 'copy' }, { id: 'emp2', text: 'Employee { name = "Asha K" }', tone: 'new', to: 'copy' }, { id: 'copy', text: '["Java"] (shared, cannot change)' }] },
      ] },
    ],
    code: `import java.util.ArrayList;
import java.util.List;

public class Main {
    public static void main(String[] args) {
        List<String> skills = new ArrayList<>(List.of("Java"));
        Employee e = new Employee("Asha", skills);
        skills.add("Hacking");
        System.out.println(e.skills());
        try {
            e.skills().add("SQL");
        } catch (UnsupportedOperationException ex) {
            System.out.println("Cannot change skills");
        }
        Employee promoted = e.withName("Asha K");
        System.out.println(e.name() + " / " + promoted.name());
    }
}

final class Employee {
    private final String name;
    private final List<String> skills;

    Employee(String name, List<String> skills) {
        this.name = name;
        this.skills = List.copyOf(skills);
    }

    String name() { return name; }
    List<String> skills() { return skills; }
    Employee withName(String newName) { return new Employee(newName, skills); }
}`,
    codeKind: 'runnable',
    output: '[Java]\nCannot change skills\nAsha / Asha K',
    mistakes: [
      ['Storing the caller\'s mutable list directly in a final field.', 'Copy it with List.copyOf in the constructor.'],
      ['Believing final fields alone make a class immutable.', 'final freezes references only. What they point to must also be unchangeable or copied.'],
      ['Using Collections.unmodifiableList as a snapshot of a list you keep changing.', 'It is a live view. Use List.copyOf for a true snapshot.'],
    ],
    quiz: [
      { prompt: 'Suppose the constructor did this.skills = skills (no copy). The caller then adds "Hacking". What does e.skills() show?', options: ['[Java]', '[Java, Hacking]', 'It throws an exception'], answer: 1, why: 'Without a copy, both point to the same ArrayList, so the caller\'s change leaks in.' },
      { prompt: 'Why are immutable objects thread-safe without locks?', options: ['Their state never changes, so threads cannot conflict', 'They live on the stack', 'The JVM locks them automatically'], answer: 0, why: 'Conflicts need a write. If nothing can be written, many threads can read safely.' },
      { prompt: 'What does List.of("a").add("b") do?', options: ['Adds "b"', 'Returns a new list', 'Throws UnsupportedOperationException'], answer: 2, why: 'List.of creates an unmodifiable list.' },
    ],
    deep: ['language'],
  },
  {
    id: 'inner-classes', track: 'Java', unit: '2. Classes and OOP', title: 'Nested classes: static nested, inner, local and anonymous',
    summary: 'Classes can live inside classes. Only inner (non-static) classes secretly hold a reference to an outer object.',
    why: 'Sometimes a helper class only makes sense next to one other class, or you need a one-off object for a callback. Java lets you declare classes inside classes. The four kinds differ in one key way: whether they secretly hold the outer object.',
    explain: [
      'A nested class is a class declared inside another class. Java has four kinds: static nested, inner, local and anonymous.',
      'A static nested class is a normal class placed inside another for grouping. It has no link to any outer object. You create it with new Helper(). Map.Entry and most Builders are static nested classes.',
      'An inner class (non-static) belongs to one outer object. Each inner object keeps a hidden reference to it. So it can use the outer object\'s fields directly, like count++ inside Clicker.',
      'Because of that hidden link, you create an inner object from an outer one: outer.new Clicker(). While the inner object is alive, the outer object cannot be garbage collected.',
      'This can cause a memory leak. If a long-lived list holds inner objects, each one silently keeps its whole outer object alive. Prefer static nested classes unless you really need the outer object.',
      'A local class is declared inside a method and used only there. An anonymous class has no name; it is declared and created in one expression, often to implement an interface once.',
      'Local and anonymous classes can use the method\'s local variables only if they are effectively final. For interfaces with one method, a lambda is usually shorter than an anonymous class.',
    ],
    terms: [
      ['Static nested class', 'A class inside another class, marked static. No link to an outer object.'],
      ['Inner class', 'A non-static nested class. Each instance holds a hidden reference to an outer object.'],
      ['Local class', 'A named class declared inside a method body.'],
      ['Anonymous class', 'A class with no name, declared and instantiated in one expression.'],
      ['Effectively final', 'A local variable that is never reassigned after it gets its value.'],
      ['Lambda', 'Short syntax like (a, b) -> a - b for implementing a one-method interface.'],
      ['Memory leak', 'Objects you no longer need stay reachable, so the GC can never free them.'],
    ],
    analogy: 'A static nested class is a shop inside a mall that runs on its own. An inner class is a kiosk chained to one specific store: it can use the store\'s stock, but the store cannot close while the kiosk is still chained to it. An anonymous class is a one-day pop-up stall with no name board.',
    scenes: [
      { line: 17, title: 'Static nested: no outer needed', caption: 'new Helper() works straight from static main. The Helper object has no link to any Main object.', zones: [
        { label: 'Heap', boxes: [{ id: 'helper', text: 'Helper object (no outer link)', tone: 'new' }] },
        { label: 'Output', boxes: [{ id: 'o1', text: 'static nested: no outer needed', tone: 'new' }] },
      ] },
      { line: 19, title: 'Inner object linked to outer', caption: 'outer.new Clicker() creates a Clicker holding a hidden arrow to outer.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'outer', text: 'outer', to: 'o' }, { id: 'c', text: 'c', tone: 'new', to: 'cl' }] },
        { label: 'Heap', boxes: [{ id: 'o', text: 'Main { count = 0 }' }, { id: 'cl', text: 'Clicker { hidden Main.this }', tone: 'new', to: 'o' }] },
      ] },
      { line: 13, title: 'click() changes the outer field', caption: 'count++ inside Clicker follows the hidden arrow and updates outer.count. After two clicks it is 2.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'c', text: 'c', to: 'cl' }] },
        { label: 'Heap', boxes: [{ id: 'cl', text: 'Clicker { hidden Main.this }', tone: 'active', to: 'o' }, { id: 'o', text: 'Main { count = 2 }', tone: 'active' }] },
      ] },
      { line: 23, title: 'A local class lives in the method', caption: 'Greeter is visible only inside main. It is created and used right there.', zones: [
        { label: 'Inside main()', boxes: [{ id: 'gk', text: 'class Greeter (local)', tone: 'new' }, { id: 'g', text: 'new Greeter().greet("Asha")', tone: 'active' }] },
        { label: 'Output', boxes: [{ id: 'o3', text: 'local class greets Asha', tone: 'new' }] },
      ] },
      { line: 27, title: 'An anonymous class implements Comparator', caption: 'The compiler makes a nameless class (Main$1) and creates one object of it.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'cmp', text: 'byLength', tone: 'new', to: 'anon' }, { id: 'names', text: 'names', to: 'list' }] },
        { label: 'Heap', boxes: [{ id: 'anon', text: 'Main$1 implements Comparator', tone: 'new' }, { id: 'list', text: '[Priya, Al, Ravi]' }] },
      ] },
      { line: 31, title: 'sort calls compare', caption: 'names.sort asks the anonymous object to compare lengths. Result: [Al, Ravi, Priya].', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'names', text: 'names', to: 'list' }] },
        { label: 'Heap', boxes: [{ id: 'anon', text: 'compare(a, b): length difference', tone: 'active' }, { id: 'list', text: '[Al, Ravi, Priya]', tone: 'active' }] },
      ] },
      { title: 'How inner classes leak', caption: 'A long-lived list keeps an inner object. Its hidden arrow keeps the outer object and all its data alive.', zones: [
        { label: 'Long-lived (static)', boxes: [{ id: 'reg', text: 'static listeners list', tone: 'active', to: 'inner' }] },
        { label: 'Heap', boxes: [{ id: 'inner', text: 'inner listener object', to: 'big' }, { id: 'big', text: 'outer object + big data: kept', tone: 'gone' }] },
      ] },
    ],
    code: `import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class Main {
    private int count = 0;

    static class Helper {
        String help() { return "static nested: no outer needed"; }
    }

    class Clicker {
        void click() { count++; }
    }

    public static void main(String[] args) {
        System.out.println(new Helper().help());
        Main outer = new Main();
        Clicker c = outer.new Clicker();
        c.click();
        c.click();
        System.out.println("outer.count = " + outer.count);
        class Greeter {
            String greet(String n) { return "local class greets " + n; }
        }
        System.out.println(new Greeter().greet("Asha"));
        Comparator<String> byLength = new Comparator<>() {
            public int compare(String a, String b) { return a.length() - b.length(); }
        };
        List<String> names = new ArrayList<>(List.of("Priya", "Al", "Ravi"));
        names.sort(byLength);
        System.out.println("anonymous class sorted: " + names);
    }
}`,
    codeKind: 'runnable',
    output: 'static nested: no outer needed\nouter.count = 2\nlocal class greets Asha\nanonymous class sorted: [Al, Ravi, Priya]',
    mistakes: [
      ['Using an inner class that never touches the outer object.', 'Make it static nested to avoid the hidden reference and possible leaks.'],
      ['Writing new Clicker() inside static main.', 'An inner class needs an outer object: outer.new Clicker(). Or make the class static.'],
      ['Reassigning a local variable that an anonymous class or lambda uses.', 'Keep it effectively final, or copy it into a new variable first.'],
      ['Writing an anonymous class for a one-method interface.', 'Use a lambda, for example Comparator.comparingInt(String::length).'],
    ],
    quiz: [
      { prompt: 'Which nested class holds a hidden reference to an outer object?', options: ['Inner (non-static) class', 'Neither', 'Static nested class'], answer: 0, why: 'Each inner object stores Outer.this so it can reach the outer object\'s fields.' },
      { prompt: 'Why can inner classes cause memory leaks?', options: ['They are stored in Metaspace', 'Each inner object keeps its outer object reachable', 'They can never be garbage collected'], answer: 1, why: 'The hidden reference keeps the outer object alive as long as the inner one is.' },
      { prompt: 'From static main, how do you create a Clicker (an inner class of Main)?', options: ['outer.new Clicker()', 'Clicker.create()', 'new Clicker()'], answer: 0, why: 'An inner object must be tied to an outer object, so you create it through one.' },
    ],
    deep: ['language'],
  },
  {
    id: 'exceptions', track: 'Java', unit: '2. Classes and OOP', title: 'Exceptions: throw, catch, finally and stack unwinding',
    summary: 'A thrown exception pops frames off the stack until some method catches it. finally and try-with-resources clean up on the way.',
    why: 'Things go wrong: a file is missing, a balance is too low, input is bad. Returning error codes from every method clutters the code and is easy to ignore. Exceptions carry the problem up the call stack to the one place that can handle it.',
    explain: [
      'An exception is an object that signals something went wrong. When code throws one, normal flow stops at once.',
      'The JVM then unwinds the stack. It looks in the current method for a matching catch. If there is none, it pops that frame and checks the caller, then the caller\'s caller, and so on.',
      'Lines after the throw, in every popped frame, never run. That is why "payment done" and "never printed" are skipped. If no method catches it, the thread ends and a stack trace is printed.',
      'The family tree: Throwable is the root. Error means serious JVM trouble such as OutOfMemoryError; do not catch it. Exception is for problems a program can handle. RuntimeException, a kind of Exception, usually signals a bug.',
      'Checked exceptions are Exception types that are not RuntimeException, like IOException. The compiler forces you to catch them or declare them with throws. Unchecked exceptions (RuntimeException and Error) need neither.',
      'throw raises a problem: throw new X(...). throws, in a method signature, warns callers which checked exceptions may come out. finally runs whether the try finished, threw or returned, so use it for cleanup.',
      'try-with-resources closes files and connections for you, even on errors. Any class implementing AutoCloseable works. For your own errors, extend Exception (checked) or RuntimeException (unchecked) and give a clear message.',
    ],
    terms: [
      ['Exception', 'An object describing a problem. Throwing it stops normal flow.'],
      ['Stack unwinding', 'Popping frames one by one while searching for a matching catch.'],
      ['Stack trace', 'The printed list of method calls that were active when the exception was thrown.'],
      ['Checked exception', 'An exception the compiler makes you catch or declare with throws, like IOException.'],
      ['Unchecked exception', 'RuntimeException or Error and their subclasses. No catch or throws is required.'],
      ['finally', 'A block that always runs after try/catch, used for cleanup.'],
      ['try-with-resources', 'try (Resource r = ...) { } which calls r.close() automatically at the end.'],
    ],
    analogy: 'An exception is a complaint passed up an office ladder. The clerk (withdraw) cannot fix it, so it goes to the supervisor (pay), who also cannot, then to the manager (main) who handles it (catch). Each person who passes it on stops their own work. Whatever happens, the cleaner tidies the room at the end (finally).',
    scenes: [
      { title: 'The exception family tree', caption: 'Arrows point to the parent type. Checked exceptions are Exception types outside RuntimeException.', zones: [
        { label: 'Hierarchy', boxes: [{ id: 'thr', text: 'Throwable', tone: 'active' }, { id: 'err', text: 'Error: OutOfMemoryError...', tone: 'muted', to: 'thr' }, { id: 'exc', text: 'Exception (checked): IOException...', to: 'thr' }, { id: 'rte', text: 'RuntimeException (unchecked): NPE...', to: 'exc' }, { id: 'mine', text: 'InsufficientFundsException (checked)', tone: 'new', to: 'exc' }] },
      ] },
      { line: 23, title: 'The happy path', caption: 'pay(50) calls withdraw. Nothing goes wrong, so both frames finish and are popped normally.', zones: [
        { label: 'Stack', boxes: [{ id: 'wd', text: 'withdraw(100, 50)', tone: 'active' }, { id: 'pay', text: 'pay(50)' }, { id: 'main', text: 'main (inside try)', tone: 'muted' }] },
        { label: 'Output', boxes: [{ id: 'o1', text: 'withdrew 50', tone: 'new' }, { id: 'o2', text: 'payment done', tone: 'new' }] },
      ] },
      { line: 11, title: 'withdraw throws', caption: 'amount 500 > balance 100. An exception object is created on the heap and thrown.', zones: [
        { label: 'Stack', boxes: [{ id: 'wd', text: 'withdraw(100, 500): throw', tone: 'active', to: 'ex' }, { id: 'pay', text: 'pay(500)' }, { id: 'main', text: 'main (inside try)', tone: 'muted' }] },
        { label: 'Heap', boxes: [{ id: 'ex', text: 'InsufficientFunds: need 500, have 100', tone: 'new' }] },
      ] },
      { line: 17, title: 'Unwinding pops frames', caption: 'withdraw and pay have no catch, so both frames are popped. "payment done" never runs.', zones: [
        { label: 'Stack', boxes: [{ id: 'wd', text: 'withdraw: popped', tone: 'gone' }, { id: 'pay', text: 'pay: popped, rest skipped', tone: 'gone' }, { id: 'main', text: 'main: has a matching catch?', tone: 'active' }] },
        { label: 'Heap', boxes: [{ id: 'ex', text: 'InsufficientFunds: need 500, have 100', tone: 'active' }] },
      ] },
      { line: 27, title: 'main catches it', caption: 'The catch type matches. e points to the exception object, and the handler prints its message.', zones: [
        { label: 'Stack', boxes: [{ id: 'main', text: 'main: catch block', tone: 'active' }, { id: 'e', text: 'e', to: 'ex' }] },
        { label: 'Heap', boxes: [{ id: 'ex', text: 'InsufficientFunds: need 500, have 100' }] },
        { label: 'Output', boxes: [{ id: 'o3', text: 'caught: need 500, have 100', tone: 'new' }] },
      ] },
      { line: 29, title: 'finally always runs', caption: 'Success, exception or return: the finally block runs either way.', zones: [
        { label: 'Stack', boxes: [{ id: 'main', text: 'main: finally block', tone: 'active' }] },
        { label: 'Output', boxes: [{ id: 'o4', text: 'finally always runs', tone: 'new' }] },
      ] },
      { line: 31, title: 'try-with-resources closes for you', caption: 'The reader is opened, used, then close() is called automatically at the closing brace.', zones: [
        { label: 'Stack', boxes: [{ id: 'r', text: 'r', to: 'reader' }] },
        { label: 'Resource', boxes: [{ id: 'reader', text: 'BufferedReader: read "line one"', tone: 'active' }, { id: 'closed', text: 'close() called automatically', tone: 'new' }] },
      ] },
    ],
    code: `import java.io.BufferedReader;
import java.io.IOException;
import java.io.StringReader;

public class Main {
    static class InsufficientFundsException extends Exception {
        InsufficientFundsException(String msg) { super(msg); }
    }
    static void withdraw(int balance, int amount) throws InsufficientFundsException {
        if (amount > balance) {
            throw new InsufficientFundsException("need " + amount + ", have " + balance);
        }
        System.out.println("withdrew " + amount);
    }

    static void pay(int amount) throws InsufficientFundsException {
        withdraw(100, amount);
        System.out.println("payment done");
    }

    public static void main(String[] args) throws IOException {
        try {
            pay(50);
            pay(500);
            System.out.println("never printed");
        } catch (InsufficientFundsException e) {
            System.out.println("caught: " + e.getMessage());
        } finally {
            System.out.println("finally always runs");
        }
        try (BufferedReader r = new BufferedReader(new StringReader("line one"))) {
            System.out.println("read: " + r.readLine());
        }
    }
}`,
    codeKind: 'runnable',
    output: 'withdrew 50\npayment done\ncaught: need 500, have 100\nfinally always runs\nread: line one',
    mistakes: [
      ['Catching Exception or Throwable everywhere "just in case".', 'Catch the specific exceptions you can handle. Let the rest propagate.'],
      ['Leaving a catch block empty.', 'At least log the error with context, or rethrow it.'],
      ['Closing files in finally by hand.', 'Use try-with-resources; it closes even when an exception is thrown.'],
      ['Using exceptions for normal control flow, like ending a loop.', 'Use ordinary checks. Exceptions are slow and hide your intent.'],
    ],
    quiz: [
      { prompt: 'withdraw throws inside pay(500). Which code runs next?', options: ['"never printed" in main', '"payment done" in pay', 'The catch block in main'], answer: 2, why: 'pay has no catch, so its frame is popped. main\'s matching catch runs next.' },
      { prompt: 'Which one is a checked exception?', options: ['NullPointerException', 'IOException', 'ArithmeticException', 'OutOfMemoryError'], answer: 1, why: 'IOException extends Exception but not RuntimeException. The others are unchecked.' },
      { prompt: 'When does a finally block run?', options: ['In both cases, even after a return', 'Only when an exception is thrown', 'Only when no exception is thrown'], answer: 0, why: 'finally runs whatever happened in try or catch.' },
      { prompt: 'What is the difference between throw and throws?', options: ['throws raises an exception; throw declares it', 'They mean the same thing', 'throw raises an exception; throws in a signature declares what may come out'], answer: 2, why: 'throw new X() is the action. throws X in the method signature is the warning to callers.' },
    ],
    deep: ['language'],
  },
  {
    id: 'generics', track: 'Java', unit: '2. Classes and OOP', title: 'Generics: type parameters, bounds, wildcards and erasure',
    summary: 'Generics let one class or method work with many types while the compiler checks them. They are erased at run time.',
    why: 'Before generics, a List held plain Objects. You cast every item you read, and a wrong cast crashed only at run time. Generics move that check to the compiler, so the mistake shows up while you type.',
    explain: [
      'Generics let a class or method take a type parameter, written in angle brackets. Box<T> means "a box of some type T". Box<String> is a box of Strings, so get() returns a String with no cast.',
      'The compiler now checks types for you. Putting an Integer into a List<String> is a compile error, not a runtime crash. The empty <> on the right (the diamond) lets the compiler infer the type.',
      'Bounded types limit what T can be. <T extends Comparable<T>> means "any T that can compare itself". That is why max can call compareTo. Without the bound, the compiler would refuse.',
      'List<Integer> is not a List<Number>, even though Integer is a Number. Otherwise someone could add a Double into your list of Integers. Wildcards give you flexibility safely.',
      'List<? extends Number> accepts a List<Integer> or List<Double>, but only for reading. List<? super Integer> accepts a List<Integer>, List<Number> or List<Object>, for adding Integers.',
      'Remember PECS: Producer Extends, Consumer Super. If the list gives you items, use extends. If you put items into it, use super.',
      'Generics exist only at compile time. Afterwards the compiler removes them; this is type erasure. At run time Box<Integer> and Box<String> are the same class, so new T() and instanceof List<String> are not allowed.',
    ],
    terms: [
      ['Generics', 'Classes and methods that take types as parameters, like List<String>.'],
      ['Type parameter', 'A placeholder type such as T, filled in when the class is used.'],
      ['Bounded type', 'A type parameter with a limit, such as T extends Comparable<T>.'],
      ['Wildcard (?)', 'An unknown type in a parameter, optionally bounded: ? extends X or ? super X.'],
      ['PECS', 'Producer Extends, Consumer Super: the rule for choosing a wildcard.'],
      ['Type erasure', 'The compiler removing generic types after checking them, so they do not exist at run time.'],
    ],
    analogy: 'A generic Box<T> is a lunch box with a label slot. Write "Fruit" on the label and the guard (compiler) stops anyone putting shoes in it, so you never check when you open it. At the warehouse (run time) all lunch boxes look the same; the labels were only for the guard (erasure).',
    scenes: [
      { line: 27, title: 'T is filled in with String', caption: 'Box<String> tells the compiler T = String. get() therefore returns a String, with no cast.', zones: [
        { label: 'Compiler', boxes: [{ id: 'chk', text: 'Box<String>: T = String', tone: 'active' }] },
        { label: 'Stack (main)', boxes: [{ id: 'name', text: 'name', to: 'box' }, { id: 's', text: 's = name.get() (no cast)', tone: 'new' }] },
        { label: 'Heap', boxes: [{ id: 'box', text: 'Box { value = "Asha" }' }] },
      ] },
      { line: 11, title: 'A bound unlocks compareTo', caption: 'Because T extends Comparable<T>, max may call compareTo. Integer and String both qualify.', zones: [
        { label: 'Compiler', boxes: [{ id: 'bound', text: '<T extends Comparable<T>>', tone: 'active' }, { id: 'm1', text: 'max(3, 9): T = Integer -> 9' }, { id: 'm2', text: 'max("apple", "pear"): T = String' }] },
        { label: 'Output', boxes: [{ id: 'o2', text: '9 pear', tone: 'new' }] },
      ] },
      { line: 22, title: 'super lets you write', caption: 'addOne takes List<? super Integer>. A List<Number> qualifies, and adding an Integer is safe.', zones: [
        { label: 'addOne frame', boxes: [{ id: 'sink', text: 'sink: List<? super Integer>', tone: 'active', to: 'list' }] },
        { label: 'Heap', boxes: [{ id: 'list', text: 'List<Number> [2.5, 4, 1]', tone: 'active' }] },
        { label: 'Compiler', boxes: [{ id: 'ok', text: 'sink.add(1): allowed', tone: 'new' }] },
      ] },
      { line: 17, title: 'extends lets you read', caption: 'sum takes List<? extends Number>. Every item is some Number, so reading is safe. Adding is blocked.', zones: [
        { label: 'sum frame', boxes: [{ id: 'nums', text: 'nums: List<? extends Number>', tone: 'active', to: 'list' }] },
        { label: 'Heap', boxes: [{ id: 'list', text: 'List<Number> [2.5, 4, 1]' }] },
        { label: 'Compiler', boxes: [{ id: 'read', text: 'Number n = item: allowed', tone: 'new' }, { id: 'nowrite', text: 'nums.add(...): compile error', tone: 'gone' }] },
      ] },
      { line: 33, title: 'Erasure: one class at run time', caption: 'Both boxes are plain Box objects at run time. The type arguments were checked, then erased.', zones: [
        { label: 'Compile time', boxes: [{ id: 'bi', text: 'Box<Integer>', to: 'raw' }, { id: 'bs', text: 'Box<String>', to: 'raw' }] },
        { label: 'Run time', boxes: [{ id: 'raw', text: 'Box (one class)', tone: 'active' }] },
        { label: 'Output', boxes: [{ id: 'o4', text: 'true', tone: 'new' }] },
      ] },
    ],
    code: `import java.util.ArrayList;
import java.util.List;

public class Main {
    static class Box<T> {
        private final T value;
        Box(T value) { this.value = value; }
        T get() { return value; }
    }

    static <T extends Comparable<T>> T max(T a, T b) {
        return a.compareTo(b) >= 0 ? a : b;
    }

    static double sum(List<? extends Number> nums) {
        double total = 0;
        for (Number n : nums) total += n.doubleValue();
        return total;
    }

    static void addOne(List<? super Integer> sink) {
        sink.add(1);
    }

    public static void main(String[] args) {
        Box<String> name = new Box<>("Asha");
        String s = name.get();
        System.out.println(s.toUpperCase());
        System.out.println(max(3, 9) + " " + max("apple", "pear"));
        List<Number> numbers = new ArrayList<>(List.of(2.5, 4));
        addOne(numbers);
        System.out.println(numbers + " sum=" + sum(numbers));
        System.out.println(new Box<>(1).getClass() == new Box<>("x").getClass());
    }
}`,
    codeKind: 'runnable',
    output: 'ASHA\n9 pear\n[2.5, 4, 1] sum=7.5\ntrue',
    mistakes: [
      ['Using raw types like List list = new ArrayList();.', 'Always give the type, like List<String>. Raw types switch off the compiler\'s checks.'],
      ['Passing a List<Integer> where List<Number> is required.', 'Declare the parameter as List<? extends Number> when you only read.'],
      ['Trying new T() or instanceof List<String>.', 'Types are erased. Pass a Class<T> or a Supplier<T> when you must create a T.'],
      ['Adding items to a List<? extends Number>.', 'extends is for reading. Use ? super Integer when you need to add Integers.'],
    ],
    quiz: [
      { prompt: 'Which parameter type lets a method safely add Integers to the list it receives?', options: ['List<? super Integer>', 'List<?>', 'List<? extends Number>'], answer: 0, why: 'Consumer Super: any List<? super Integer> can hold an Integer.' },
      { prompt: 'Is List<Integer> a subtype of List<Number>?', options: ['Yes, because Integer extends Number', 'No; accept List<? extends Number> to allow both', 'Only at run time'], answer: 1, why: 'If it were, you could add a Double into a list of Integers. Wildcards solve this safely.' },
      { prompt: 'new Box<>(1).getClass() == new Box<>("x").getClass() is...', options: ['true, because of type erasure', 'false, they are different classes', 'a compile error'], answer: 0, why: 'Generic type arguments are erased, so both objects are of the single class Box.' },
      { prompt: 'What does PECS stand for?', options: ['Public Extends, Class Super', 'Parameter Equals, Cast Safe', 'Producer Extends, Consumer Super'], answer: 2, why: 'Read from a producer with extends; write to a consumer with super.' },
    ],
    deep: ['language'],
  },
  {
    id: 'design-patterns', track: 'Java', unit: '2. Classes and OOP', title: 'Design patterns you will be asked about',
    summary: 'Singleton, Factory, Builder, Strategy, Observer, Decorator, Proxy and Template method, in plain words, with where Java and Spring use them.',
    why: 'Interviewers ask "which design patterns have you used?" and expect names with real examples. Patterns are simply named solutions to common design problems. Knowing the names lets you discuss design quickly and spot them inside Java and Spring.',
    explain: [
      'A design pattern is a proven, reusable shape for a common design problem. The classic 23 come from the "Gang of Four" (GoF) book. You need only a handful for interviews.',
      'Singleton: exactly one instance. The safest Java forms are an enum with one constant, or a static holder class that the JVM initialises lazily and thread-safely. Spring beans are singletons by default, managed by the container.',
      'Factory: one method decides which object to create, so callers do not use new directly. Examples are List.of(...), Calendar.getInstance() and Spring\'s BeanFactory.',
      'Builder: create an object step by step with readable named calls, then call build(). It replaces constructors with many confusing parameters. Examples: StringBuilder, HttpClient.newBuilder() and Lombok\'s @Builder.',
      'Strategy: put each interchangeable algorithm behind one interface and choose one at run time. Comparator is a sorting strategy. In the code, each DiscountStrategy is a strategy, so total() needs no if-else chain.',
      'Observer: listeners subscribe and get notified when something happens, like Spring\'s @EventListener. Decorator wraps an object to add behaviour, keeping its interface, like BufferedReader around a Reader. Proxy stands in front of an object to control access; Spring\'s @Transactional works through a proxy.',
      'Template method: a base class fixes the steps of an algorithm and lets others fill in some steps. JdbcTemplate handles connections and cleanup; you supply only the SQL and row mapping. In interviews, give one real example per pattern.',
    ],
    terms: [
      ['Design pattern', 'A named, reusable solution shape for a common design problem.'],
      ['GoF', 'Gang of Four: the four authors of the 1994 book that named 23 classic patterns.'],
      ['Singleton', 'A class with exactly one instance.'],
      ['Factory', 'A method or object whose job is creating other objects.'],
      ['Builder', 'An object that collects settings step by step, then builds the final object.'],
      ['Strategy', 'Interchangeable algorithms behind one interface, picked at run time.'],
      ['Proxy', 'A stand-in object that receives calls first, then forwards them to the real object.'],
    ],
    analogy: 'Ordering food: the menu card form you fill line by line is a Builder. The kitchen deciding which chef cooks your dish is a Factory. Choosing "cash, card or UPI" at the till is Strategy. The restaurant\'s one head chef is a Singleton. The waiter who takes your order before the kitchen sees it is a Proxy.',
    scenes: [
      { line: 30, title: 'The Builder collects settings', caption: 'Each call sets one value and returns the builder, so calls chain. discount keeps its default "NONE".', zones: [
        { label: 'Order.Builder', boxes: [{ id: 'bi', text: 'item = "Shoes"', tone: 'new' }, { id: 'bp', text: 'price = 1000', tone: 'new' }, { id: 'bd', text: 'discount = "NONE" (default)', tone: 'muted' }] },
      ] },
      { line: 25, title: 'build() makes the final object', caption: 'build() calls the private Order constructor once. The Order has final fields and no setters.', zones: [
        { label: 'Order.Builder', boxes: [{ id: 'build', text: 'build()', tone: 'active', to: 'orderA' }] },
        { label: 'Heap', boxes: [{ id: 'orderA', text: 'Order { Shoes, 1000, NONE }', tone: 'new' }] },
        { label: 'Stack (main)', boxes: [{ id: 'a', text: 'a', to: 'orderA' }] },
      ] },
      { line: 31, title: 'Same builder, extra option', caption: 'The second order sets discount too. No 3- or 4-argument constructor overloads are needed.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'a', text: 'a', to: 'orderA' }, { id: 'b', text: 'b', tone: 'new', to: 'orderB' }] },
        { label: 'Heap', boxes: [{ id: 'orderA', text: 'Order { Shoes, 1000, NONE }' }, { id: 'orderB', text: 'Order { Shoes, 1000, FESTIVE }', tone: 'new' }] },
      ] },
      { line: 17, title: 'Strategy is looked up, not if-else', caption: 'total() fetches the strategy for its discount name and calls apply. Each strategy is a small object.', zones: [
        { label: 'Order b', boxes: [{ id: 'tot', text: 'total(): STRATEGIES.get("FESTIVE")', tone: 'active', to: 'fest' }] },
        { label: 'Strategies (Map)', boxes: [{ id: 'none', text: 'NONE: price -> price', tone: 'muted' }, { id: 'fest', text: 'FESTIVE: price * 80 / 100', tone: 'active' }] },
        { label: 'Output', boxes: [{ id: 'o1', text: 'Shoes 1000', tone: 'muted' }, { id: 'o2', text: 'Shoes 800', tone: 'new' }] },
      ] },
      { title: 'Where Spring uses these', caption: 'You use these patterns daily through Spring, often without noticing.', zones: [
        { label: 'Spring examples', boxes: [{ id: 'sp1', text: 'Singleton: default bean scope' }, { id: 'sp2', text: 'Factory: BeanFactory creates beans' }, { id: 'sp3', text: 'Proxy: @Transactional, @Async', tone: 'active' }, { id: 'sp4', text: 'Observer: @EventListener' }, { id: 'sp5', text: 'Template method: JdbcTemplate' }] },
      ] },
    ],
    code: `import java.util.Map;

public class Main {
    interface DiscountStrategy { int apply(int price); }

    static final Map<String, DiscountStrategy> STRATEGIES = Map.of(
            "NONE", price -> price,
            "FESTIVE", price -> price * 80 / 100);

    static class Order {
        final String item;
        final int price;
        final String discount;

        private Order(Builder b) { item = b.item; price = b.price; discount = b.discount; }

        int total() { return STRATEGIES.get(discount).apply(price); }
        static class Builder {
            private String item;
            private int price;
            private String discount = "NONE";
            Builder item(String item) { this.item = item; return this; }
            Builder price(int price) { this.price = price; return this; }
            Builder discount(String d) { this.discount = d; return this; }
            Order build() { return new Order(this); }
        }
    }

    public static void main(String[] args) {
        Order a = new Order.Builder().item("Shoes").price(1000).build();
        Order b = new Order.Builder().item("Shoes").price(1000).discount("FESTIVE").build();
        System.out.println(a.item + " " + a.total());
        System.out.println(b.item + " " + b.total());
    }
}`,
    codeKind: 'runnable',
    output: 'Shoes 1000\nShoes 800',
    mistakes: [
      ['Writing a lazy singleton with a plain if (instance == null) check in multithreaded code.', 'Use an enum or a static holder class; both are thread-safe.'],
      ['Adding patterns everywhere to look clever.', 'Use one only when it removes a real problem, like a long if-else chain or an 8-argument constructor.'],
      ['Naming a pattern in an interview without an example.', 'Pair each with a real one: Comparator (Strategy), BufferedReader (Decorator), @Transactional (Proxy).'],
    ],
    quiz: [
      { prompt: 'A Comparator passed to list.sort is an example of which pattern?', options: ['Singleton', 'Strategy', 'Builder'], answer: 1, why: 'The sorting algorithm stays the same; the comparison rule is a swappable strategy.' },
      { prompt: 'A constructor takes 8 parameters, 5 of them optional. Which pattern helps most?', options: ['Builder', 'Observer', 'Proxy'], answer: 0, why: 'A builder sets only what you need, by name, then builds once.' },
      { prompt: 'How does Spring apply @Transactional to your bean?', options: ['Through a static singleton', 'By editing your class file', 'Through a proxy object in front of your bean'], answer: 2, why: 'Callers talk to a proxy, which starts the transaction and then calls your real method.' },
      { prompt: 'What is the simplest thread-safe Singleton in Java?', options: ['An enum with one constant', 'A lazy if (instance == null) check', 'A public static field set in main'], answer: 0, why: 'The JVM creates enum constants once, safely, during class initialisation.' },
    ],
    deep: ['patterns'],
  },
  {
    id: 'object-class-methods', track: 'Java', unit: '2. Classes and OOP', title: 'Object\'s methods: toString, equals, hashCode, getClass and clone',
    summary: 'Every object inherits methods from Object. Know what each default does, and that clone() makes a shallow copy.',
    why: 'Every class you write silently inherits methods from Object. They control how your objects print, compare, hash and copy. If you do not know them, logs show Team@1b6d3586 and copies share data by accident.',
    explain: [
      'java.lang.Object is the root of every class, so every object has its methods. The important ones are toString, equals, hashCode, getClass and clone.',
      'toString() returns text for printing. The default is the class name, an @ sign and the hash code in hex, like Team@1b6d3586. Override it so logs and debuggers show useful data.',
      'equals() and hashCode() decide equality and hash buckets. Their defaults use identity. a.equals(deep) is false here because Team does not override equals.',
      'getClass() returns the runtime class of the object. It is final, so no class can fake it. getClass().getSimpleName() gives "Team".',
      'clone() makes a field-by-field copy. The class must implement Cloneable, or super.clone() throws CloneNotSupportedException. Object.clone is protected, so you override it as public.',
      'That copy is shallow. Primitive fields are copied, but reference fields copy only the arrow. So the clone shares the members list, and adding "Ravi" to one shows up in both.',
      'A deep copy also copies the inner objects, like new ArrayList<>(members). Many teams skip clone and write a copy constructor instead. finalize() is deprecated; use try-with-resources for cleanup. wait and notify also live on Object, for threads.',
    ],
    terms: [
      ['toString()', 'Returns a text form of the object, used by println and string concatenation.'],
      ['getClass()', 'Returns the object\'s real runtime class. It cannot be overridden.'],
      ['Cloneable', 'A marker interface that allows Object.clone() to copy the object.'],
      ['Shallow copy', 'A new object whose reference fields still point to the same inner objects.'],
      ['Deep copy', 'A new object whose inner mutable objects are copied too.'],
      ['Copy constructor', 'A constructor that builds a new object from an existing one, like Team(Team other).'],
      ['finalize()', 'An old Object method run before garbage collection. Deprecated and unreliable.'],
    ],
    analogy: 'A shallow copy is photocopying a folder\'s cover page that says "papers are in cabinet 3". Both copies send you to the same cabinet, so changes there show in both. A deep copy also photocopies every paper in the cabinet into a new cabinet.',
    scenes: [
      { line: 25, title: 'The original team', caption: 'a points to a Team object, which points to its own ArrayList holding "Asha".', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'a', text: 'a', to: 'team' }] },
        { label: 'Heap', boxes: [{ id: 'team', text: 'Team { name = "Core", members }', tone: 'new', to: 'list' }, { id: 'list', text: 'ArrayList ["Asha"]', tone: 'new' }] },
      ] },
      { line: 26, title: 'clone(): a shallow copy', caption: 'A new Team object is made, but its members field copies the arrow. Both teams share one list.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'a', text: 'a', to: 'team' }, { id: 'shallow', text: 'shallow', tone: 'new', to: 'team2' }] },
        { label: 'Heap', boxes: [{ id: 'team', text: 'Team "Core" (original)', to: 'list' }, { id: 'team2', text: 'Team "Core" (clone)', tone: 'new', to: 'list' }, { id: 'list', text: 'ArrayList ["Asha"] (shared!)', tone: 'active' }] },
      ] },
      { line: 27, title: 'deepCopy(): a new list too', caption: 'deepCopy builds a new Team and a new ArrayList with the same names.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'deep', text: 'deep', tone: 'new', to: 'team3' }] },
        { label: 'Heap', boxes: [{ id: 'team3', text: 'Team "Core" (deep copy)', tone: 'new', to: 'list2' }, { id: 'list2', text: 'ArrayList ["Asha"] (own copy)', tone: 'new' }] },
      ] },
      { line: 28, title: 'Change the original list', caption: 'Adding "Ravi" changes the shared list. The clone sees it; the deep copy does not.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'a', text: 'a', to: 'team' }, { id: 'shallow', text: 'shallow', to: 'team2' }, { id: 'deep', text: 'deep', to: 'team3' }] },
        { label: 'Heap', boxes: [{ id: 'team', text: 'Team (original)', to: 'list' }, { id: 'team2', text: 'Team (clone)', to: 'list' }, { id: 'list', text: 'ArrayList ["Asha", "Ravi"]', tone: 'active' }, { id: 'team3', text: 'Team (deep copy)', to: 'list2' }, { id: 'list2', text: 'ArrayList ["Asha"]' }] },
      ] },
      { line: 29, title: 'toString shows the result', caption: 'println calls the overridden toString. Without it you would see Team@ and a hex number.', zones: [
        { label: 'Output', boxes: [{ id: 'o1', text: 'original: Core[Asha, Ravi]' }, { id: 'o2', text: 'shallow: Core[Asha, Ravi]', tone: 'active' }, { id: 'o3', text: 'deep: Core[Asha]', tone: 'new' }] },
      ] },
      { line: 33, title: 'getClass and default equals', caption: 'getClass gives the real class. Team did not override equals, so a.equals(deep) checks identity and is false.', zones: [
        { label: 'Checks', boxes: [{ id: 'gc', text: 'a.getClass() -> Team' }, { id: 'same', text: 'shallow.members == a.members -> true', tone: 'active' }, { id: 'eq', text: 'a.equals(deep) -> false (identity)', tone: 'gone' }] },
      ] },
    ],
    code: `import java.util.ArrayList;
import java.util.List;

public class Main {
    static class Team implements Cloneable {
        String name;
        List<String> members = new ArrayList<>();
        Team(String name) { this.name = name; }

        @Override public String toString() { return name + members; }

        @Override public Team clone() throws CloneNotSupportedException {
            return (Team) super.clone();
        }

        Team deepCopy() {
            Team t = new Team(name);
            t.members = new ArrayList<>(members);
            return t;
        }
    }

    public static void main(String[] args) throws Exception {
        Team a = new Team("Core");
        a.members.add("Asha");
        Team shallow = a.clone();
        Team deep = a.deepCopy();
        a.members.add("Ravi");
        System.out.println("original: " + a);
        System.out.println("shallow: " + shallow);
        System.out.println("deep: " + deep);
        System.out.println(a.getClass().getSimpleName() + " shares list? " + (shallow.members == a.members));
        System.out.println(a.equals(deep) + " " + a.equals(a));
    }
}`,
    codeKind: 'runnable',
    output: 'original: Core[Asha, Ravi]\nshallow: Core[Asha, Ravi]\ndeep: Core[Asha]\nTeam shares list? true\nfalse true',
    mistakes: [
      ['Printing objects without overriding toString.', 'Override toString, or use a record, so logs show real data.'],
      ['Assuming clone() gives an independent copy.', 'It is shallow. Copy mutable fields yourself, or use a copy constructor.'],
      ['Calling super.clone() in a class that does not implement Cloneable.', 'It throws CloneNotSupportedException. Implement Cloneable, or avoid clone.'],
      ['Relying on finalize() to release files or connections.', 'It is deprecated and may never run. Use try-with-resources.'],
    ],
    quiz: [
      { prompt: 'After a shallow clone, you add an item to the original\'s list. Does the clone see it?', options: ['No', 'Yes, both share one list', 'Only after garbage collection'], answer: 1, why: 'A shallow copy copies the reference, so both objects point to the same list.' },
      { prompt: 'What does the default Object.toString() print?', options: ['ClassName@ followed by the hash in hex', 'An empty string', 'All field values'], answer: 0, why: 'Without an override you get something like Team@1b6d3586.' },
      { prompt: 'Which Object method is final and returns the runtime class?', options: ['toString()', 'clone()', 'getClass()'], answer: 2, why: 'getClass() cannot be overridden, so it always reports the real class.' },
      { prompt: 'Team does not override equals. a.equals(deep), where deep has the same data, returns...', options: ['true', 'false', 'a compile error'], answer: 1, why: 'The default equals checks identity, and deep is a different object.' },
    ],
    deep: ['language'],
  },
];
