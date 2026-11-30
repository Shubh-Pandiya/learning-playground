import type { BasicLesson } from './types';

const U3 = '3. Collections';
const U4 = '4. Functional Java and streams';
const U5 = '5. Memory, GC and I/O';

export const JAVA_COLLECTIONS: BasicLesson[] = [
  {
    id: 'collections-overview', track: 'Java', unit: U3, title: 'The collections family: List, Set, Queue, Deque and Map',
    summary: 'Pick a collection by asking: order? duplicates? fast lookup? sorted?',
    why: 'Real programs hold many things at once: orders in a cart, users online, tasks waiting. A plain array has a fixed size and no helpers. Java gives you ready-made containers, but picking the wrong one makes code slow or buggy.',
    explain: [
      'A collection is an object that holds other objects. Java keeps them in the java.util package. Each one has an interface (what it can do) and classes that implement it (how it does it).',
      'List keeps items in the order you added them, allows duplicates and lets you ask for item number i. Set never holds the same item twice. Queue hands items out in a fixed order, usually first in, first out. Deque lets you add and remove at both ends.',
      'Map stores key to value pairs, like a phone book. Map is not a Collection; it is its own family. Main classes: ArrayList and LinkedList for List; HashSet, LinkedHashSet and TreeSet for Set; ArrayDeque and PriorityQueue for queues; HashMap, LinkedHashMap and TreeMap for Map.',
      'Choose by need. Need order by position and duplicates? Use ArrayList. Need "is it already there?" checks? Use HashSet. Need lookup by key? Use HashMap. Need items always sorted? Use TreeSet or TreeMap. Need a stack or queue? Use ArrayDeque.',
      'Speed in words: ArrayList get(i) takes the same tiny time for any size, which is O(1). ArrayList contains() checks every item, which is O(n). HashSet and HashMap add, contains and get are O(1) on average.',
      'TreeSet and TreeMap take O(log n) steps. For a million items that is only about 20 steps, and you get sorted order for free. LinkedList get(i) walks node by node, so it is O(n).',
      'Interview habits: declare the interface type, as in List<String> names = new ArrayList<>(). You can swap the class later without changing callers. List.of and Map.of build unmodifiable collections. Adding to them throws UnsupportedOperationException, and they reject null.',
    ],
    terms: [
      ['Interface', 'A contract listing methods, like List. It says what you can do, not how.'],
      ['Implementation', 'A real class that fulfils an interface, like ArrayList for List.'],
      ['Big-O', 'A way to say how the work grows as the collection grows.'],
      ['O(1), O(log n), O(n)', 'Same time for any size; grows very slowly; grows in step with the size.'],
      ['Unmodifiable collection', 'A collection that throws an error if you try to add, remove or change items.'],
    ],
    analogy: 'Think of a kitchen. A List is a numbered shelf where you can put two identical jars. A Set is a spice rack with one slot per spice name. A Queue is the ticket line at the counter. A Map is the labelled drawer cabinet: the label (key) finds the drawer (value).',
    scenes: [
      { line: 1, title: 'The Collection family tree', caption: 'Interfaces sit at the top. Arrows mean "is a kind of". Classes at the bottom do the real work.', zones: [
        { label: 'Root interfaces', boxes: [{ id: 'iter', text: 'Iterable (can be looped)', tone: 'muted' }, { id: 'col', text: 'Collection', tone: 'active', to: 'iter' }] },
        { label: 'Child interfaces', boxes: [{ id: 'list', text: 'List: ordered, duplicates OK', to: 'col' }, { id: 'set', text: 'Set: no duplicates', to: 'col' }, { id: 'queue', text: 'Queue: line up items', to: 'col' }, { id: 'deque', text: 'Deque: both ends', to: 'queue' }] },
        { label: 'Main classes', boxes: [{ id: 'al', text: 'ArrayList, LinkedList', tone: 'new', to: 'list' }, { id: 'hs', text: 'HashSet, LinkedHashSet, TreeSet', tone: 'new', to: 'set' }, { id: 'pq', text: 'PriorityQueue', tone: 'new', to: 'queue' }, { id: 'ad', text: 'ArrayDeque', tone: 'new', to: 'deque' }] },
      ] },
      { line: 9, title: 'Map is a separate family', caption: 'Map does not extend Collection. It stores pairs: a key and its value.', zones: [
        { label: 'Interfaces', boxes: [{ id: 'map', text: 'Map<K, V>: key -> value', tone: 'active' }, { id: 'nav', text: 'SortedMap / NavigableMap', to: 'map' }] },
        { label: 'Classes', boxes: [{ id: 'hm', text: 'HashMap: fast, no order', tone: 'new', to: 'map' }, { id: 'lhm', text: 'LinkedHashMap: keeps order', tone: 'new', to: 'hm' }, { id: 'tm', text: 'TreeMap: sorted keys', tone: 'new', to: 'nav' }] },
      ] },
      { line: 5, title: 'ArrayList keeps order and duplicates', caption: 'The variable on the stack points to an ArrayList object. Inside, slots 0, 1, 2 hold b, a, b.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'v-list', text: 'list', to: 'o-list' }] },
        { label: 'Heap', boxes: [{ id: 'o-list', text: 'ArrayList [0]=b [1]=a [2]=b', tone: 'new' }] },
      ] },
      { line: 6, title: 'HashSet drops the duplicate', caption: 'The set copies the items. The second "b" equals the first, so the set refuses it.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'v-list', text: 'list', to: 'o-list' }, { id: 'v-set', text: 'set', to: 'o-set' }] },
        { label: 'Heap', boxes: [{ id: 'o-list', text: 'ArrayList [b, a, b]', tone: 'muted' }, { id: 'o-set', text: 'HashSet {a, b} size 2', tone: 'new' }, { id: 'dup', text: 'second "b": already there', tone: 'gone' }] },
      ] },
      { line: 7, title: 'TreeSet keeps items sorted', caption: 'TreeSet places each item by comparing it. Reading it always gives a, then b.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'v-sorted', text: 'sorted', to: 'o-tree' }] },
        { label: 'Heap', boxes: [{ id: 'o-tree', text: 'TreeSet [a, b] (sorted)', tone: 'new' }] },
      ] },
      { line: 10, title: 'Map counts by key', caption: 'merge adds 1 for each word. Key "b" is seen twice, so its value becomes 2.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'v-counts', text: 'counts', to: 'o-map' }] },
        { label: 'Heap: TreeMap', boxes: [{ id: 'o-map', text: 'TreeMap', tone: 'active' }, { id: 'ka', text: 'a -> 1', tone: 'new' }, { id: 'kb', text: 'b -> 2', tone: 'new' }] },
      ] },
    ],
    code: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        List<String> list = new ArrayList<>(List.of("b", "a", "b"));
        Set<String> set = new HashSet<>(list);
        Set<String> sorted = new TreeSet<>(list);
        Deque<String> queue = new ArrayDeque<>(list);
        Map<String, Integer> counts = new TreeMap<>();
        for (String s : list) counts.merge(s, 1, Integer::sum);
        System.out.println("List keeps order + duplicates: " + list);
        System.out.println("Set drops duplicates: " + set.size());
        System.out.println("TreeSet sorts: " + sorted);
        System.out.println("Queue head: " + queue.peek());
        System.out.println("Map counts: " + counts);
    }
}`,
    codeKind: 'runnable',
    output: `List keeps order + duplicates: [b, a, b]
Set drops duplicates: 2
TreeSet sorts: [a, b]
Queue head: b
Map counts: {a=1, b=2}`,
    mistakes: [
      ['Using list.contains() inside a loop over another big list.', 'Put the items in a HashSet first. contains() then becomes O(1) instead of O(n).'],
      ['Declaring ArrayList<String> x = new ArrayList<>() everywhere.', 'Declare the interface: List<String> x = new ArrayList<>(). Callers then do not depend on the class.'],
      ['Calling add() on a list made by List.of().', 'List.of is unmodifiable. Wrap it: new ArrayList<>(List.of(...)) when you need to change it.'],
      ['Saying "Map is a Collection".', 'Map is a separate interface. You can view it as a Collection through keySet(), values() or entrySet().'],
    ],
    quiz: [
      { prompt: 'You need to store user IDs and quickly check "have we seen this ID?". Which fits best?', options: ['ArrayList', 'HashSet', 'LinkedList', 'PriorityQueue'], answer: 1, why: 'HashSet rejects duplicates and contains() is O(1) on average. A list must scan every item.' },
      { prompt: 'Which statement is true?', options: ['Map extends Collection', 'Deque extends Queue', 'Set allows duplicates if they are equal', 'List cannot hold duplicates'], answer: 1, why: 'Deque is a Queue that also works at the front. Map is its own family, and Set refuses equal items.' },
      { prompt: 'Roughly how many steps does TreeMap need to find a key among one million keys?', options: ['About 1', 'About 20', 'About 1,000,000'], answer: 1, why: 'TreeMap is O(log n). log2 of one million is about 20.' },
      { prompt: 'What happens on List.of("a").add("b")?', options: ['The list becomes [a, b]', 'It throws UnsupportedOperationException', 'It returns false and does nothing'], answer: 1, why: 'List.of returns an unmodifiable list, so any change throws.' },
    ],
    deep: ['collection-framework'],
  },
  {
    id: 'arraylist-linkedlist', track: 'Java', unit: U3, title: 'ArrayList vs LinkedList: what is inside',
    summary: 'ArrayList is a growable array. LinkedList is a chain of nodes. ArrayList wins most of the time.',
    why: 'An array in Java has a fixed size. Real lists grow and shrink. You need to know what happens inside when they grow, or your "simple add" can quietly copy thousands of items.',
    explain: [
      'ArrayList hides a normal array inside it, called the backing array. It also keeps size, the number of slots actually used.',
      'new ArrayList<>() starts with an empty shared array. On the first add, it creates a backing array with capacity 10. Capacity is the number of slots; size is how many are filled.',
      'When all slots are full, the next add grows the array. Java makes a new array about 1.5 times bigger (10, 15, 22, 33...) and copies every item across. The old array becomes garbage.',
      'get(i) is O(1): the JVM jumps straight to slot i. add at the end is O(1) on average, because growing is rare. Inserting or removing in the middle is O(n), because every later item shifts one slot.',
      'LinkedList stores each item in its own node object. A node holds the item, a prev arrow and a next arrow. The list remembers the first and last node.',
      'Adding or removing at either end of a LinkedList is O(1): just relink arrows. But get(i) is O(n), because it must walk node by node from the nearer end.',
      'In practice ArrayList usually wins, even for many inserts. Its items sit side by side in memory, so the CPU cache loads neighbours together. LinkedList nodes are scattered and each costs extra memory. For a queue or stack, prefer ArrayDeque.',
    ],
    terms: [
      ['Backing array', 'The real Java array hidden inside an ArrayList.'],
      ['Capacity', 'How many slots the backing array has. Size is how many slots are used.'],
      ['Node', 'A small object in a LinkedList holding one item plus arrows to the previous and next node.'],
      ['Amortized O(1)', 'Usually instant; an occasional slow step (like copying) averages out to constant time.'],
      ['CPU cache', 'Tiny fast memory next to the CPU. Reading items stored side by side is much faster.'],
    ],
    analogy: 'An ArrayList is a row of numbered lockers. You can open locker 7 instantly. When the row is full, you rent a row 1.5 times longer and carry every item over. A LinkedList is a treasure hunt: each clue (node) tells you where the next clue is, so finding clue 7 means following 7 clues.',
    scenes: [
      { line: 5, title: 'Empty ArrayList', caption: 'The list object exists, but no real array is made yet. size is 0.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'v-array', text: 'array', to: 'o-al' }] },
        { label: 'Heap', boxes: [{ id: 'o-al', text: 'ArrayList size=0', tone: 'new', to: 'empty' }, { id: 'empty', text: 'shared empty array {}', tone: 'muted' }] },
      ] },
      { line: 6, title: 'First add creates 10 slots', caption: 'The first add makes a backing array of capacity 10. Adds 1 to 10 just fill slots.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'v-array', text: 'array', to: 'o-al' }] },
        { label: 'Heap', boxes: [{ id: 'o-al', text: 'ArrayList size=10', to: 'arr10' }, { id: 'arr10', text: '[10,20,...,100] capacity 10 FULL', tone: 'active' }] },
      ] },
      { line: 6, title: 'The 11th add grows the array', caption: 'No room left. Java makes a new array of 15 slots, copies 10 items, then adds 110. The old array is garbage.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'v-array', text: 'array', to: 'o-al' }] },
        { label: 'Heap', boxes: [{ id: 'o-al', text: 'ArrayList size=11', to: 'arr15' }, { id: 'arr10', text: 'old array (10 slots)', tone: 'gone' }, { id: 'arr15', text: '[10,...,100,110,_,_,_,_] cap 15', tone: 'new' }] },
      ] },
      { line: 7, title: 'get(3) jumps straight there', caption: 'Slot 3 is at a known spot in memory. No walking needed, so it is O(1).', zones: [
        { label: 'Backing array', boxes: [{ id: 's0', text: '[0] 10', tone: 'muted' }, { id: 's1', text: '[1] 20', tone: 'muted' }, { id: 's2', text: '[2] 30', tone: 'muted' }, { id: 's3', text: '[3] 40  <- get(3)', tone: 'active' }] },
      ] },
      { line: 8, title: 'Insert in the middle shifts items', caption: 'add(1, 15) moves every item from slot 1 onward one step right, then writes 15. That is O(n).', zones: [
        { label: 'Backing array', boxes: [{ id: 's0', text: '[0] 10', tone: 'muted' }, { id: 's1', text: '[1] 15 (new)', tone: 'new' }, { id: 's2', text: '[2] 20 (moved from 1)', tone: 'active' }, { id: 's3', text: '[3] 30 (moved from 2)', tone: 'active' }, { id: 'more', text: '... all later items move too', tone: 'active' }] },
      ] },
      { line: 12, title: 'LinkedList: relink, do not shift', caption: 'Each node points to its neighbours. addFirst makes a new node and fixes two arrows. Nothing moves.', zones: [
        { label: 'LinkedList', boxes: [{ id: 'head', text: 'first', to: 'n5' }, { id: 'tail', text: 'last', to: 'n30' }] },
        { label: 'Heap nodes (scattered)', boxes: [{ id: 'n5', text: 'Node 5 (new)', tone: 'new', to: 'n10' }, { id: 'n10', text: 'Node 10', to: 'n20' }, { id: 'n20', text: 'Node 20', to: 'n30' }, { id: 'n30', text: 'Node 30 (next = null)' }] },
      ] },
    ],
    code: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        List<Integer> array = new ArrayList<>();          // no backing array yet
        for (int i = 1; i <= 11; i++) array.add(i * 10);   // 11th add grows 10 -> 15
        System.out.println("get(3) = " + array.get(3));
        array.add(1, 15);                                  // shifts later items right
        System.out.println("after insert: " + array.subList(0, 4));

        LinkedList<Integer> linked = new LinkedList<>(List.of(10, 20, 30));
        linked.addFirst(5);                                // just relinks arrows
        System.out.println("linked: " + linked);
        System.out.println("first = " + linked.getFirst() + ", last = " + linked.getLast());
    }
}`,
    codeKind: 'runnable',
    output: `get(3) = 40
after insert: [10, 15, 20, 30]
linked: [5, 10, 20, 30]
first = 5, last = 30`,
    mistakes: [
      ['Choosing LinkedList "because inserts are O(1)".', 'Finding the insert spot is O(n) anyway, and nodes are cache-unfriendly. Measure; ArrayList usually wins.'],
      ['Calling linkedList.get(i) inside a for loop.', 'That walks the chain every time (O(n) each, O(n^2) total). Use a for-each loop or an iterator.'],
      ['Adding a million items one by one to a default ArrayList.', 'If you know the size, use new ArrayList<>(1_000_000) to skip the repeated grow-and-copy.'],
      ['Saying the default capacity is created at construction.', 'Since Java 8 the 10-slot array is created lazily, on the first add.'],
    ],
    quiz: [
      { prompt: 'A default ArrayList holds 10 items. What happens on the 11th add?', options: ['It throws an exception', 'A new array of about 15 slots is made and items are copied', 'It links a new node at the end'], answer: 1, why: 'ArrayList grows by about 1.5 times and copies the old items into the new backing array.' },
      { prompt: 'Why is ArrayList.get(i) O(1)?', options: ['It caches the last item read', 'Array slots sit side by side, so slot i is found by arithmetic', 'It walks from the nearer end'], answer: 1, why: 'The address of slot i is start + i times slot size. No walking is needed.' },
      { prompt: 'Which operation is O(1) for LinkedList but O(n) for ArrayList?', options: ['get(i)', 'addFirst / add(0, x)', 'contains(x)'], answer: 1, why: 'Adding at the front only relinks nodes in LinkedList. ArrayList must shift every item right.' },
    ],
    deep: ['collection-framework'],
  },
  {
    id: 'hashmap-put-get', track: 'Java', unit: U3, title: 'HashMap inside: how put and get find a bucket',
    summary: 'hashCode picks a bucket. equals finds the exact key inside that bucket.',
    why: 'Searching a list for a key means checking every item. With a million users that is a million checks per lookup. HashMap turns the key into a slot number, so it jumps almost straight to the answer.',
    explain: [
      'Inside, a HashMap holds an array called the table. Each slot is a bucket. By default there are 16 buckets, and the table is only created on the first put.',
      'Step 1: Java calls key.hashCode(). It returns an int that should be the same for equal keys. For example "Aa".hashCode() is 2112.',
      'Step 2: HashMap spreads the hash: h ^ (h >>> 16). This mixes the top 16 bits into the bottom 16 bits. Small tables only use the bottom bits, so this avoids wasted buckets.',
      'Step 3: index = hash & (n - 1), where n is the table size. Because n is always a power of two, this equals hash % n but is faster. The index is the bucket number.',
      'put: if the bucket is empty, a new node (hash, key, value, next) goes there. If not, HashMap walks the nodes. A node with the same hash and equals() true gets its value replaced. Otherwise the new node is added at the end of the chain.',
      'get does the same steps. It finds the bucket, then walks it, checking hash first and then equals(). Two different keys in one bucket is a collision. "Aa" and "BB" both have hash 2112, so they share a bucket.',
      'A null key is allowed once. Its hash is treated as 0, so it always lands in bucket 0. HashMap also allows null values. That is why get() returning null can mean "missing" or "stored null"; use containsKey to tell.',
    ],
    terms: [
      ['hashCode()', 'A method that turns an object into an int. Equal objects must return the same int.'],
      ['equals()', 'A method that says whether two objects mean the same thing.'],
      ['Bucket', 'One slot of the HashMap table. It holds zero or more entries.'],
      ['Collision', 'Two different keys landing in the same bucket.'],
      ['Node', 'One entry in the map: hash, key, value and a next arrow for the chain.'],
      ['Bitwise & and >>>', '& keeps bits set in both numbers. >>> 16 slides bits 16 places right.'],
    ],
    analogy: 'A coat check with 16 numbered hooks. The attendant turns your name into a hook number (hashCode and index). Two people can get the same hook, so coats hang in a chain on it (collision). To return your coat, the attendant goes to your hook and reads each tag until the name matches (equals).',
    scenes: [
      { line: 5, title: 'Step 1: hashCode', caption: 'String computes its hash from its characters. "Aa" and "BB" both give 2112.', zones: [
        { label: 'Keys', boxes: [{ id: 'k-aa', text: '"Aa"', tone: 'active', to: 'h-aa' }, { id: 'k-bb', text: '"BB"', tone: 'active', to: 'h-bb' }, { id: 'k-cat', text: '"cat"', to: 'h-cat' }] },
        { label: 'hashCode()', boxes: [{ id: 'h-aa', text: '2112', tone: 'new' }, { id: 'h-bb', text: '2112 (same!)', tone: 'new' }, { id: 'h-cat', text: '98262', tone: 'new' }] },
      ] },
      { line: 6, title: 'Step 2: spread the bits', caption: 'h ^ (h >>> 16) mixes high bits into low bits. 2112 has no high bits, so it stays 2112.', zones: [
        { label: 'Spread', boxes: [{ id: 'sp-aa', text: '2112 ^ 0 = 2112', tone: 'active' }, { id: 'sp-cat', text: '98262 ^ 1 = 98263', tone: 'active' }] },
      ] },
      { line: 12, title: 'Step 3: pick the bucket', caption: 'index = hash & 15 keeps only the low 4 bits. That gives a bucket from 0 to 15.', zones: [
        { label: 'Index math', boxes: [{ id: 'i-aa', text: 'Aa: 2112 & 15 = 0', to: 'b0' }, { id: 'i-bb', text: 'BB: 2112 & 15 = 0', to: 'b0' }, { id: 'i-cat', text: 'cat: 98263 & 15 = 7', to: 'b7' }] },
        { label: 'Table (16 buckets)', boxes: [{ id: 'b0', text: '[0]', tone: 'active' }, { id: 'b7', text: '[7]', tone: 'active' }, { id: 'bx', text: '[1..6], [8..15]', tone: 'muted' }] },
      ] },
      { line: 16, title: 'put into an empty bucket', caption: 'The first put creates the 16-slot table. Bucket 0 is empty, so a new node goes straight in.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'v-map', text: 'map', to: 'table' }] },
        { label: 'Heap: HashMap', boxes: [{ id: 'table', text: 'table[16], size=1', to: 'b0' }, { id: 'b0', text: 'bucket 0', to: 'n-aa' }] },
        { label: 'Nodes', boxes: [{ id: 'n-aa', text: 'Node(2112, "Aa", 1)', tone: 'new' }] },
      ] },
      { line: 17, title: 'Collision: chain the node', caption: '"BB" lands in bucket 0 too. Same hash, but equals("Aa") is false, so a new node joins the chain.', zones: [
        { label: 'Heap: HashMap', boxes: [{ id: 'table', text: 'table[16], size=2', to: 'b0' }, { id: 'b0', text: 'bucket 0', to: 'n-aa' }] },
        { label: 'Nodes (chain)', boxes: [{ id: 'n-aa', text: 'Node(2112, "Aa", 1)', to: 'n-bb' }, { id: 'n-bb', text: 'Node(2112, "BB", 2)', tone: 'new' }] },
      ] },
      { line: 18, title: 'null key goes to bucket 0', caption: 'HashMap treats null as hash 0. It joins the end of bucket 0.', zones: [
        { label: 'Heap: HashMap', boxes: [{ id: 'b0', text: 'bucket 0', to: 'n-aa' }] },
        { label: 'Nodes (chain)', boxes: [{ id: 'n-aa', text: 'Node "Aa" = 1', to: 'n-bb' }, { id: 'n-bb', text: 'Node "BB" = 2', to: 'n-null' }, { id: 'n-null', text: 'Node null = 0', tone: 'new' }] },
      ] },
      { line: 19, title: 'get walks the bucket', caption: 'get("BB") goes to bucket 0. "Aa" fails equals; "BB" matches, so it returns 2.', zones: [
        { label: 'Lookup', boxes: [{ id: 'q', text: 'get("BB") -> bucket 0', tone: 'active', to: 'n-aa' }] },
        { label: 'Nodes (chain)', boxes: [{ id: 'n-aa', text: '"Aa": hash same, equals false', tone: 'muted', to: 'n-bb' }, { id: 'n-bb', text: '"BB": equals true -> 2', tone: 'active' }, { id: 'n-null', text: 'null (not checked)', tone: 'muted' }] },
      ] },
    ],
    code: `import java.util.*;

public class Main {
    static int spread(Object key) {
        int h = key.hashCode();
        return h ^ (h >>> 16);                 // mix high bits into low bits
    }

    public static void main(String[] args) {
        int n = 16;                            // default bucket count
        for (String key : List.of("Aa", "BB", "cat")) {
            int index = spread(key) & (n - 1);
            System.out.println(key + " hash=" + key.hashCode() + " bucket=" + index);
        }
        Map<String, Integer> map = new HashMap<>();
        map.put("Aa", 1);
        map.put("BB", 2);                      // same bucket: chained
        map.put(null, 0);                      // null key lives in bucket 0
        System.out.println("get(BB) = " + map.get("BB"));
        System.out.println("get(null) = " + map.get(null));
        System.out.println("size = " + map.size());
    }
}`,
    codeKind: 'runnable',
    output: `Aa hash=2112 bucket=0
BB hash=2112 bucket=0
cat hash=98262 bucket=7
get(BB) = 2
get(null) = 0
size = 3`,
    mistakes: [
      ['Overriding equals() but not hashCode().', 'Always override both together. Otherwise equal keys land in different buckets and get() returns null.'],
      ['Thinking same hashCode means same key.', 'Different keys can share a hash ("Aa" and "BB"). equals() makes the final decision.'],
      ['Using map.get(k) == null to test "is the key there?".', 'A key may map to null. Use containsKey(k) when nulls are possible.'],
      ['Writing a hashCode that returns a constant.', 'It is legal but puts every key in one bucket, making lookups slow. Use Objects.hash(fields) or a record.'],
    ],
    quiz: [
      { prompt: 'In a 16-bucket HashMap, which bucket gets a key whose spread hash is 37?', options: ['37', '5', '2', '0'], answer: 1, why: '37 & 15 keeps the low 4 bits: 37 = 32 + 5, so the index is 5.' },
      { prompt: 'Two keys have the same hashCode but are not equal. What happens on put?', options: ['The second replaces the first', 'Both are stored in the same bucket chain', 'put throws an exception'], answer: 1, why: 'Same hash means same bucket. equals is false, so a new node is chained. Nothing is replaced.' },
      { prompt: 'Why is the table size always a power of two?', options: ['It saves memory', 'So hash & (n - 1) gives the same result as hash % n, but faster', 'Because Java arrays require it'], answer: 1, why: 'With n a power of two, n - 1 is all ones in the low bits. The & is a fast remainder.' },
      { prompt: 'Where does a null key go?', options: ['It is rejected with NullPointerException', 'Bucket 0', 'A random bucket'], answer: 1, why: 'HashMap gives null a hash of 0, so it always lands in bucket 0.' },
    ],
    deep: ['collections'],
  },
  {
    id: 'hashmap-resize-treeify', track: 'Java', unit: U3, title: 'HashMap resize, treeify and broken keys',
    summary: 'At 75% full the table doubles. Long chains become trees. Never change a key after putting it.',
    why: 'If buckets fill up, chains get long and lookups slow down to a list scan. HashMap fixes this by growing the table and by turning very long chains into trees. You must know the numbers; interviewers ask them often.',
    explain: [
      'The load factor is 0.75 by default. The threshold is capacity times load factor: 16 times 0.75 is 12. When size goes above 12, the 13th entry triggers a resize.',
      'Resize doubles the table: 16 becomes 32, and the new threshold is 24. Every entry must move to the new table, because the index depends on table size.',
      'Moving is cheap thanks to powers of two. Each entry checks one bit: hash & oldCap. If that bit is 0, the entry stays at the same index. If it is 1, it moves to index + oldCap.',
      'Example with oldCap 16: hash 5 stays in bucket 5. Hash 21 also sat in bucket 5, but its 16-bit is set, so it moves to bucket 21. One old chain splits into two shorter ones.',
      'Treeify: when one bucket chain grows past 8 nodes, HashMap turns it into a red-black tree. Lookup in that bucket becomes O(log n) instead of O(n). This only happens if the table has at least 64 buckets. A smaller table simply resizes instead.',
      'If a tree bucket shrinks to 6 or fewer nodes during a resize split, it turns back into a plain chain. The gap between 8 and 6 stops it flipping back and forth.',
      'Two traps. A key changed after put now has a different hash, so get() searches the wrong bucket and returns null. Use immutable keys like String or records. Also, HashMap is not thread safe; use ConcurrentHashMap when several threads write.',
    ],
    terms: [
      ['Load factor', 'How full the table may get before it grows. Default 0.75.'],
      ['Threshold', 'capacity x load factor. Going above it triggers a resize.'],
      ['Resize', 'Making a table twice as big and moving every entry into it.'],
      ['Treeify', 'Turning a long bucket chain into a red-black tree for faster lookup.'],
      ['Red-black tree', 'A self-balancing sorted tree. Finding an item takes O(log n) steps.'],
      ['Immutable', 'An object whose fields cannot change after it is created.'],
    ],
    analogy: 'A car park with 16 bays and a rule: when 12 are taken, build a car park twice as big. Each car moves to either the same bay number or bay number plus 16, decided by one digit on its ticket. If one bay gets a big pile of cars, the attendant sorts that pile alphabetically so he can find a car quickly.',
    scenes: [
      { line: 8, title: 'Threshold = 16 x 0.75 = 12', caption: 'The map can hold 12 entries before it grows. The 13th put triggers a resize.', zones: [
        { label: 'HashMap', boxes: [{ id: 'cap', text: 'capacity 16', tone: 'muted' }, { id: 'lf', text: 'load factor 0.75', tone: 'muted' }, { id: 'thr', text: 'threshold 12', tone: 'active' }, { id: 'sz', text: 'size 13 > 12 -> resize!', tone: 'new' }] },
      ] },
      { line: 12, title: 'Before resize: one bucket, two hashes', caption: 'Hash 5 and hash 21 both give index 5 in a 16-slot table, so they share a chain.', zones: [
        { label: 'Old table (16)', boxes: [{ id: 'ob5', text: 'bucket 5', tone: 'active', to: 'e5' }] },
        { label: 'Chain', boxes: [{ id: 'e5', text: 'hash 5  (binary 0_0101)', to: 'e21' }, { id: 'e21', text: 'hash 21 (binary 1_0101)' }] },
      ] },
      { line: 13, title: 'Resize splits the chain', caption: 'The new table has 32 slots. Check bit 16: 0 stays at 5, 1 moves to 5 + 16 = 21.', zones: [
        { label: 'Old table (16)', boxes: [{ id: 'ob5', text: 'bucket 5 (old)', tone: 'gone' }] },
        { label: 'New table (32)', boxes: [{ id: 'nb5', text: 'bucket 5', to: 'e5' }, { id: 'nb21', text: 'bucket 21', to: 'e21' }] },
        { label: 'Entries', boxes: [{ id: 'e5', text: 'hash 5: bit 16 = 0 -> stays', tone: 'active' }, { id: 'e21', text: 'hash 21: bit 16 = 1 -> moves', tone: 'new' }] },
      ] },
      { title: 'Treeify a crowded bucket', caption: 'When a chain grows past 8 nodes and the table has 64+ buckets, the chain becomes a sorted tree.', zones: [
        { label: 'Before: chain of 9', boxes: [{ id: 'chain', text: 'n1 -> n2 -> ... -> n9 (O(n))', tone: 'gone' }] },
        { label: 'After: red-black tree', boxes: [{ id: 'root', text: 'n5 (root)', tone: 'new', to: 'left' }, { id: 'left', text: 'n2 .. n4 on the left', tone: 'new' }, { id: 'right', text: 'n6 .. n9 on the right', tone: 'new' }] },
        { label: 'Rules', boxes: [{ id: 'r1', text: 'table < 64 -> resize instead', tone: 'muted' }, { id: 'r2', text: 'shrinks to 6 -> back to chain', tone: 'muted' }] },
      ] },
      { line: 19, title: 'Mutating a key loses it', caption: 'The entry was filed under the hash of [1, 2]. After add(3) the hash is different, so get looks in the wrong place.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'v-key', text: 'key', to: 'o-key' }] },
        { label: 'Heap', boxes: [{ id: 'o-key', text: 'ArrayList [1, 2, 3] (changed!)', tone: 'active' }, { id: 'entry', text: 'entry stored with hash of [1, 2]', tone: 'muted' }] },
        { label: 'Lookup', boxes: [{ id: 'miss', text: 'get(key): new hash -> null', tone: 'gone' }] },
      ] },
      { line: 21, title: 'Records make safe keys', caption: 'A record is immutable and gets equals and hashCode from its fields. Two equal Points find the same entry.', zones: [
        { label: 'Heap', boxes: [{ id: 'p1', text: 'Point(1, 2) used in put', tone: 'muted' }, { id: 'p2', text: 'new Point(1, 2) used in get', tone: 'active', to: 'hit' }, { id: 'hit', text: 'same hash + equals -> "ok"', tone: 'new' }] },
      ] },
    ],
    code: `import java.util.*;

public class Main {
    record Point(int x, int y) {}

    public static void main(String[] args) {
        int capacity = 16;
        int threshold = (int) (capacity * 0.75f);
        System.out.println("threshold = " + threshold);
        int oldCap = 16;
        for (int hash : new int[] {5, 21}) {
            int oldIndex = hash & (oldCap - 1);
            int newIndex = hash & (2 * oldCap - 1);
            System.out.println(hash + ": bucket " + oldIndex + " -> " + newIndex);
        }
        List<Integer> key = new ArrayList<>(List.of(1, 2));
        Map<List<Integer>, String> map = new HashMap<>();
        map.put(key, "found");
        key.add(3);                                   // key changed after put
        System.out.println("get after mutation = " + map.get(key));
        System.out.println("record key = " + Map.of(new Point(1, 2), "ok").get(new Point(1, 2)));
    }
}`,
    codeKind: 'runnable',
    output: `threshold = 12
5: bucket 5 -> 5
21: bucket 5 -> 21
get after mutation = null
record key = ok`,
    mistakes: [
      ['Saying "treeify happens at 8 entries, always".', 'Add the condition: only when the table has at least 64 buckets. Below that, HashMap resizes instead.'],
      ['Using a mutable object (like a List or an entity with setters) as a key and then changing it.', 'Use immutable keys: String, Integer, enums, records.'],
      ['Sharing a HashMap between threads that write.', 'Use ConcurrentHashMap. Plain HashMap can lose entries under concurrent writes.'],
      ['Creating new HashMap<>() then adding 10,000 known items.', 'Pre-size it to avoid repeated resizes, for example HashMap.newHashMap(10_000) in Java 19+.'],
    ],
    quiz: [
      { prompt: 'A new HashMap<>() gets entries one by one. Which put triggers the first resize?', options: ['The 12th', 'The 13th', 'The 16th', 'The 17th'], answer: 1, why: 'Threshold is 16 x 0.75 = 12. Size going above 12, at the 13th entry, triggers a resize to 32.' },
      { prompt: 'During resize from 16 to 32, an entry with hash 21 sits in bucket 5. Where does it go?', options: ['Bucket 5', 'Bucket 21', 'Bucket 10'], answer: 1, why: '21 & 16 is not 0, so it moves to old index + oldCap: 5 + 16 = 21.' },
      { prompt: 'A bucket chain reaches 9 nodes but the table has only 16 buckets. What happens?', options: ['The bucket becomes a red-black tree', 'The table resizes instead', 'Nothing ever changes'], answer: 1, why: 'Treeify needs a table of at least 64 buckets. Smaller tables resize to spread the entries.' },
      { prompt: 'You put a key, then change a field used in its hashCode. What does get(sameObject) usually return?', options: ['The value', 'null', 'It throws ConcurrentModificationException'], answer: 1, why: 'The new hash points to a different bucket, or fails the stored-hash check, so the entry is not found.' },
    ],
    deep: ['collections'],
  },
  {
    id: 'linkedhashmap-treemap', track: 'Java', unit: U3, title: 'LinkedHashMap and TreeMap: maps with order',
    summary: 'LinkedHashMap remembers order. TreeMap keeps keys sorted. HashMap gives no order at all.',
    why: 'HashMap order looks random and can change after a resize. Sometimes you need entries in the order they arrived, like a recent-items list. Other times you need sorted keys, like "the price tier just below 300".',
    explain: [
      'LinkedHashMap is a HashMap plus a doubly linked list that runs through all entries. Lookups still use buckets, so get and put stay O(1). Looping follows the linked list, so you get a stable order.',
      'By default that order is insertion order. Pass accessOrder = true to the constructor and every get or put moves the entry to the end. The front is then the least recently used entry.',
      'Override removeEldestEntry to build an LRU cache. After each put, the map asks "should I remove the eldest entry?". Return size() > max, and the oldest unused entry is dropped automatically.',
      'TreeMap stores entries in a red-black tree ordered by key. Keys are compared with compareTo or a Comparator you pass in. get, put and remove are O(log n).',
      'Sorted keys unlock range questions. floorKey(x) gives the largest key at or below x. ceilingKey(x) gives the smallest key at or above x. subMap(from, to) gives keys from "from" up to, but not including, "to". firstKey and lastKey give the ends.',
      'Quick table. HashMap: O(1), no order, one null key allowed. LinkedHashMap: O(1), insertion or access order, a bit more memory. TreeMap: O(log n), sorted by key, null keys throw NullPointerException with natural ordering.',
    ],
    terms: [
      ['Doubly linked list', 'Items joined by arrows both ways, before and after.'],
      ['Insertion order', 'The order in which keys were first put in.'],
      ['Access order', 'Order by last use: most recently read or written goes to the end.'],
      ['LRU cache', 'Least Recently Used cache: when full, it removes the item unused for the longest time.'],
      ['Comparator', 'An object that decides which of two items comes first.'],
    ],
    analogy: 'A LinkedHashMap is a hotel with numbered rooms (buckets) plus a guest book listing who checked in, in order. A TreeMap is a library shelf sorted by title: you can say "show me the book just before M" instantly, but adding a book means finding its exact place first.',
    scenes: [
      { line: 6, title: 'Buckets plus a linked list', caption: 'Entries live in buckets like HashMap. Extra before/after arrows link them in order.', zones: [
        { label: 'LinkedHashMap', boxes: [{ id: 'head', text: 'head (eldest)', to: 'ea' }, { id: 'tail', text: 'tail (newest)', to: 'eb' }] },
        { label: 'Entries', boxes: [{ id: 'ea', text: 'a = 1', tone: 'new', to: 'eb' }, { id: 'eb', text: 'b = 2', tone: 'new' }] },
      ] },
      { line: 16, title: 'get moves an entry to the end', caption: 'With access order on, get("a") unlinks "a" and puts it at the tail. Now "b" is the eldest.', zones: [
        { label: 'LinkedHashMap', boxes: [{ id: 'head', text: 'head (eldest)', to: 'eb' }, { id: 'tail', text: 'tail (newest)', to: 'ea' }] },
        { label: 'Entries', boxes: [{ id: 'eb', text: 'b = 2', tone: 'muted', to: 'ea' }, { id: 'ea', text: 'a = 1 (just used)', tone: 'active' }] },
      ] },
      { line: 17, title: 'put c evicts the eldest', caption: 'After adding "c", size is 3 > 2. removeEldestEntry returns true, so "b" is removed.', zones: [
        { label: 'LinkedHashMap', boxes: [{ id: 'head', text: 'head (eldest)', to: 'ea' }, { id: 'tail', text: 'tail (newest)', to: 'ec' }] },
        { label: 'Entries', boxes: [{ id: 'eb', text: 'b = 2 (evicted)', tone: 'gone' }, { id: 'ea', text: 'a = 1', to: 'ec' }, { id: 'ec', text: 'c = 3', tone: 'new' }] },
      ] },
      { line: 20, title: 'TreeMap: a sorted tree', caption: 'Smaller keys go left, larger keys go right. The tree rebalances itself to stay short.', zones: [
        { label: 'TreeMap (red-black tree)', boxes: [{ id: 't250', text: '250 = pro (root)', tone: 'active', to: 't100' }, { id: 't100', text: '100 = basic (left)', tone: 'new' }, { id: 't500', text: '500 = max (right)', tone: 'new' }] },
      ] },
      { line: 22, title: 'floor and ceiling of 300', caption: 'Walk the tree: 300 is above 250 and below 500. So floor is 250 and ceiling is 500.', zones: [
        { label: 'Query', boxes: [{ id: 'q', text: 'key 300 (not in map)', tone: 'active' }] },
        { label: 'TreeMap', boxes: [{ id: 't100', text: '100', tone: 'muted' }, { id: 't250', text: '250 <- floorKey(300)', tone: 'new' }, { id: 't500', text: '500 <- ceilingKey(300)', tone: 'new' }] },
      ] },
    ],
    code: `import java.util.*;

public class Main {
    static class LruCache<K, V> extends LinkedHashMap<K, V> {
        private final int max;
        LruCache(int max) { super(16, 0.75f, true); this.max = max; }   // true = access order
        @Override protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
            return size() > max;
        }
    }

    public static void main(String[] args) {
        Map<String, Integer> cache = new LruCache<>(2);
        cache.put("a", 1);
        cache.put("b", 2);
        cache.get("a");                       // a becomes most recent
        cache.put("c", 3);                    // evicts b, the least recent
        System.out.println("LRU: " + cache.keySet());

        TreeMap<Integer, String> prices = new TreeMap<>(Map.of(100, "basic", 250, "pro", 500, "max"));
        System.out.println("sorted: " + prices.keySet());
        System.out.println("floor(300) = " + prices.floorKey(300));
        System.out.println("ceiling(300) = " + prices.ceilingKey(300));
        System.out.println("subMap = " + prices.subMap(100, 500));
    }
}`,
    codeKind: 'runnable',
    output: `LRU: [a, c]
sorted: [100, 250, 500]
floor(300) = 250
ceiling(300) = 500
subMap = {100=basic, 250=pro}`,
    mistakes: [
      ['Relying on HashMap iteration order in tests or output.', 'Use LinkedHashMap for insertion order or TreeMap for sorted order.'],
      ['Building an LRU cache by hand with a list and a map.', 'Extend LinkedHashMap with accessOrder = true and override removeEldestEntry.'],
      ['Putting a null key into a TreeMap with natural ordering.', 'TreeMap must compare keys, so null throws NullPointerException. Use a sentinel value or HashMap.'],
      ['Expecting subMap(100, 500) to include 500.', 'The end is exclusive. Use subMap(100, true, 500, true) to include both ends.'],
    ],
    quiz: [
      { prompt: 'LinkedHashMap(16, 0.75f, true) holds a, b, c (in that order). You call get("a"). What is the iteration order?', options: ['a, b, c', 'b, c, a', 'c, b, a'], answer: 1, why: 'With access order, a used entry moves to the end. "a" goes last.' },
      { prompt: 'TreeMap keys are 10, 20, 30. What is floorKey(25)?', options: ['20', '30', 'null'], answer: 0, why: 'floorKey returns the largest key less than or equal to 25, which is 20.' },
      { prompt: 'Which map gives O(1) lookup AND a predictable loop order?', options: ['HashMap', 'LinkedHashMap', 'TreeMap'], answer: 1, why: 'LinkedHashMap uses buckets for O(1) lookup plus a linked list for order. TreeMap is O(log n).' },
    ],
    deep: ['collection-framework'],
  },
  {
    id: 'sets', track: 'Java', unit: U3, title: 'Sets: HashSet, LinkedHashSet and TreeSet',
    summary: 'A HashSet is a HashMap that only uses keys. equals and hashCode decide what a duplicate is.',
    why: 'You often need "each thing once": unique emails, visited pages, tags. Checking a list for duplicates is slow and easy to forget. A Set does it on every add.',
    explain: [
      'A Set holds each item at most once. add() returns true if the item went in and false if an equal item was already there.',
      'HashSet is built on a HashMap. Your item becomes the key, and every value is the same shared dummy object called PRESENT. So everything you learned about buckets, hashCode and equals applies.',
      'How does a HashSet spot a duplicate? It finds the bucket with hashCode, then checks equals against each item there. Two objects with the same fields are only duplicates if the class overrides equals and hashCode.',
      'A plain class without those overrides compares by identity: two separate objects are always different. A record overrides both for you, using all its fields.',
      'LinkedHashSet keeps insertion order, like LinkedHashMap. TreeSet keeps items sorted, using a TreeMap inside. TreeSet decides duplicates with compareTo or a Comparator, not equals.',
      'Speed: HashSet and LinkedHashSet add, remove and contains are O(1) on average. TreeSet is O(log n), but gives first(), last(), floor() and ceiling().',
    ],
    terms: [
      ['Set', 'A collection that never holds two equal items.'],
      ['PRESENT', 'The one dummy object HashSet stores as the value for every key in its HashMap.'],
      ['Identity', 'Being the very same object in memory, checked with ==.'],
      ['Record', 'A short class for data. Java writes equals, hashCode and toString from its fields.'],
      ['compareTo', 'A method that says if this item is smaller, equal or larger than another (negative, 0, positive).'],
    ],
    analogy: 'A guest list at a party door. The bouncer looks up your name (hashCode finds the page, equals checks the line). If your name is there, you are not added again. A LinkedHashSet is the same list written in arrival order. A TreeSet is the list kept in alphabetical order.',
    scenes: [
      { line: 12, title: 'HashSet is a HashMap inside', caption: 'The set owns a hidden HashMap. Items become keys; every value is the same dummy PRESENT.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'v-users', text: 'users', to: 'o-set' }] },
        { label: 'Heap', boxes: [{ id: 'o-set', text: 'HashSet', tone: 'new', to: 'o-map' }, { id: 'o-map', text: 'HashMap (empty)', tone: 'new' }, { id: 'present', text: 'PRESENT (shared dummy)', tone: 'muted' }] },
      ] },
      { line: 13, title: 'First add goes in', caption: 'map.put(user, PRESENT) returns null, meaning "new key", so add returns true.', zones: [
        { label: 'Heap: inner HashMap', boxes: [{ id: 'bucket', text: 'bucket for hash("a@x.com")', to: 'u1' }, { id: 'u1', text: 'User(a@x.com) -> PRESENT', tone: 'new' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: 'true', tone: 'new' }] },
      ] },
      { line: 14, title: 'Equal user is rejected', caption: 'A second User object with the same email has the same hash, and equals is true. The set keeps the first one.', zones: [
        { label: 'Heap: inner HashMap', boxes: [{ id: 'bucket', text: 'same bucket', to: 'u1' }, { id: 'u1', text: 'User(a@x.com) -> PRESENT', tone: 'active' }, { id: 'u2', text: 'new User(a@x.com): equal', tone: 'gone' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: 'false', tone: 'new' }] },
      ] },
      { line: 17, title: 'No equals override: both kept', caption: 'Badge uses identity. Two separate "gold" badges are different objects, so the set keeps both.', zones: [
        { label: 'Heap', boxes: [{ id: 'b1', text: 'Badge@1 "gold"', tone: 'active' }, { id: 'b2', text: 'Badge@2 "gold"', tone: 'new' }] },
        { label: 'Set check', boxes: [{ id: 'chk', text: 'b1.equals(b2)? false (==)', tone: 'active', to: 'b2' }] },
      ] },
      { line: 20, title: 'Order: linked vs tree', caption: 'LinkedHashSet remembers arrival order. TreeSet sorts by compareTo, so apple comes first.', zones: [
        { label: 'LinkedHashSet', boxes: [{ id: 'l1', text: 'pear', to: 'l2' }, { id: 'l2', text: 'apple', to: 'l3' }, { id: 'l3', text: 'fig' }] },
        { label: 'TreeSet', boxes: [{ id: 't1', text: 'apple', tone: 'new' }, { id: 't2', text: 'fig', tone: 'new' }, { id: 't3', text: 'pear', tone: 'new' }] },
      ] },
    ],
    code: `import java.util.*;

public class Main {
    record User(String email) {}             // record: equals/hashCode from fields

    static class Badge {                     // no equals/hashCode override
        final String name;
        Badge(String name) { this.name = name; }
    }

    public static void main(String[] args) {
        Set<User> users = new HashSet<>();
        System.out.println(users.add(new User("a@x.com")));
        System.out.println(users.add(new User("a@x.com")));   // equal -> rejected
        Set<Badge> badges = new HashSet<>();
        badges.add(new Badge("gold"));
        badges.add(new Badge("gold"));                         // different objects -> both kept
        System.out.println("users=" + users.size() + " badges=" + badges.size());
        Set<String> linked = new LinkedHashSet<>(List.of("pear", "apple", "fig"));
        Set<String> tree = new TreeSet<>(linked);
        System.out.println(linked + " " + tree);
    }
}`,
    codeKind: 'runnable',
    output: `true
false
users=1 badges=2
[pear, apple, fig] [apple, fig, pear]`,
    mistakes: [
      ['Putting your own class into a HashSet without equals and hashCode.', 'Override both (or use a record). Otherwise "duplicates" are kept.'],
      ['Changing a field of an object already inside a HashSet.', 'It may become unfindable and impossible to remove. Remove it, change it, then add it back.'],
      ['Expecting a HashSet to print in insertion order.', 'Use LinkedHashSet for arrival order or TreeSet for sorted order.'],
    ],
    quiz: [
      { prompt: 'What does HashSet store as the value in its inner HashMap?', options: ['The item again', 'A shared dummy object (PRESENT)', 'The item\'s hashCode'], answer: 1, why: 'HashSet only needs keys. Every value is the same dummy object, PRESENT.' },
      { prompt: 'A class has no equals/hashCode override. You add two objects with identical fields to a HashSet. Size?', options: ['1', '2', 'It throws an exception'], answer: 1, why: 'Without overrides, equals compares identity. Two separate objects are different, so both stay.' },
      { prompt: 'What does TreeSet use to decide two items are duplicates?', options: ['equals()', 'hashCode()', 'compareTo() or its Comparator returning 0'], answer: 2, why: 'TreeSet is built on a sorted tree. Items that compare as 0 count as the same.' },
    ],
    deep: ['collection-framework'],
  },
  {
    id: 'queues-deques', track: 'Java', unit: U3, title: 'Queues, Deques, stacks and PriorityQueue',
    summary: 'ArrayDeque is your stack and your queue. PriorityQueue always hands out the smallest item first.',
    why: 'Many problems need "who is next?": jobs waiting, undo history, tasks by urgency. Using a list and removing from the front is slow and messy. Java has containers built for exactly this.',
    explain: [
      'A Queue gives items out in a fixed order. Most queues are FIFO: first in, first out. offer() adds at the tail, poll() removes the head, and peek() looks at the head without removing it.',
      'offer, poll and peek return false or null when they cannot act. add, remove and element throw an exception instead. Pick one style and stick to it.',
      'A Deque (say "deck") works at both ends. Used with push and pop, it is a stack: LIFO, last in, first out. Used with offer and poll, it is a FIFO queue.',
      'ArrayDeque is a circular array with head and tail indexes. Adding or removing at either end is O(1) with no shifting. Prefer it over the old Stack class, which locks on every call. Also prefer it over LinkedList, which creates a node per item. ArrayDeque rejects null.',
      'PriorityQueue is a binary heap stored in an array. The array is read as a tree: the children of slot i sit at slots 2i+1 and 2i+2. The smallest item is always at slot 0, so peek is O(1).',
      'offer puts the item at the end and sifts it up, swapping with its parent while it is smaller. poll removes slot 0, moves the last item to the top and sifts it down. Both are O(log n).',
      'Printing or looping a PriorityQueue shows the array order, which is not sorted. Only repeated poll() gives sorted order. Later you will meet BlockingQueue: a thread-safe queue whose take() waits until an item arrives.',
    ],
    terms: [
      ['FIFO', 'First in, first out, like a ticket line.'],
      ['LIFO', 'Last in, first out, like a stack of plates.'],
      ['Circular array', 'An array whose end wraps around to the start, so head and tail can move without shifting items.'],
      ['Binary heap', 'A tree kept in an array where each parent is smaller than its children.'],
      ['Sift up / sift down', 'Swapping an item with its parent or child until the heap rule holds again.'],
      ['BlockingQueue', 'A thread-safe queue where take() waits for an item and put() can wait for space.'],
    ],
    analogy: 'ArrayDeque used as a stack is a pile of plates: you take the top one. Used as a queue it is a ticket line. A PriorityQueue is a hospital emergency room: the most urgent patient (smallest number) is always seen next, no matter who arrived first.',
    scenes: [
      { line: 8, title: 'Stack: push onto the front', caption: 'push adds at the head. After A, B, C the head is C.', zones: [
        { label: 'ArrayDeque as stack', boxes: [{ id: 'c', text: 'C  <- head (top)', tone: 'new' }, { id: 'b', text: 'B' }, { id: 'a', text: 'A' }] },
      ] },
      { line: 9, title: 'pop takes the newest', caption: 'pop removes the head. C came in last and goes out first: LIFO.', zones: [
        { label: 'ArrayDeque as stack', boxes: [{ id: 'c', text: 'C (popped)', tone: 'gone' }, { id: 'b', text: 'B  <- new head', tone: 'active' }, { id: 'a', text: 'A' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: 'stack pop: C', tone: 'new' }] },
      ] },
      { line: 15, title: 'Queue: offer at tail, poll at head', caption: 'offer adds at the tail. poll removes the head. A came first and leaves first: FIFO.', zones: [
        { label: 'ArrayDeque as queue', boxes: [{ id: 'qa', text: 'A (polled)', tone: 'gone' }, { id: 'qb', text: 'B  <- head', tone: 'active' }, { id: 'qc', text: 'C  <- tail' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: 'queue poll: A', tone: 'new' }] },
      ] },
      { line: 17, title: 'Heap: array read as a tree', caption: 'After building, slot 0 holds the smallest. Children of slot i are 2i+1 and 2i+2.', zones: [
        { label: 'Array', boxes: [{ id: 'arr', text: '[1, 3, 8, 5]', tone: 'active' }] },
        { label: 'Same data as a tree', boxes: [{ id: 'h0', text: 'slot 0: 1 (root)', tone: 'new', to: 'h1' }, { id: 'h1', text: 'slot 1: 3', to: 'h3' }, { id: 'h2', text: 'slot 2: 8 (child of 0)' }, { id: 'h3', text: 'slot 3: 5 (child of 1)' }] },
      ] },
      { line: 19, title: 'Printing is not sorted', caption: 'toString shows array order [1, 3, 8, 5]. Only the top is guaranteed smallest.', zones: [
        { label: 'Screen', boxes: [{ id: 'out', text: 'heap array: [1, 3, 8, 5]', tone: 'new' }] },
        { label: 'Note', boxes: [{ id: 'note', text: '8 before 5: heap order, not sorted', tone: 'active' }] },
      ] },
      { line: 21, title: 'poll and sift down', caption: 'poll removes 1. The last item, 5, moves to the top, then swaps down with 3. Next poll returns 3.', zones: [
        { label: 'Before', boxes: [{ id: 'gone1', text: '1 removed', tone: 'gone' }, { id: 'top5', text: '5 moved to slot 0', tone: 'active', to: 'c3' }] },
        { label: 'After sift down', boxes: [{ id: 'c3', text: 'slot 0: 3', tone: 'new' }, { id: 'c5', text: 'slot 1: 5' }, { id: 'c8', text: 'slot 2: 8' }] },
      ] },
    ],
    code: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Deque<String> stack = new ArrayDeque<>();
        stack.push("A");
        stack.push("B");
        stack.push("C");
        System.out.println("stack pop: " + stack.pop());      // LIFO

        Deque<String> queue = new ArrayDeque<>();
        queue.offer("A");
        queue.offer("B");
        queue.offer("C");
        System.out.println("queue poll: " + queue.poll());    // FIFO

        PriorityQueue<Integer> heap = new PriorityQueue<>(List.of(5, 1, 8, 3));
        System.out.println("smallest first: " + heap.peek());
        System.out.println("heap array: " + heap);           // not sorted!
        List<Integer> order = new ArrayList<>();
        while (!heap.isEmpty()) order.add(heap.poll());
        System.out.println("poll order: " + order);
    }
}`,
    codeKind: 'runnable',
    output: `stack pop: C
queue poll: A
smallest first: 1
heap array: [1, 3, 8, 5]
poll order: [1, 3, 5, 8]`,
    mistakes: [
      ['Using java.util.Stack for a stack.', 'Use Deque<T> stack = new ArrayDeque<>() with push/pop. Stack is old and synchronized.'],
      ['Looping over a PriorityQueue expecting sorted order.', 'Iteration follows the heap array. poll() repeatedly, or sort a copy.'],
      ['Adding null to an ArrayDeque or PriorityQueue.', 'Both throw NullPointerException, because null is used to mean "empty" by poll and peek.'],
      ['Mixing add/remove and offer/poll without knowing the difference.', 'add/remove/element throw when they fail; offer/poll/peek return false or null.'],
    ],
    quiz: [
      { prompt: 'Deque d = new ArrayDeque<>(); d.push(1); d.push(2); d.push(3); What does d.pop() return?', options: ['1', '3', '2'], answer: 1, why: 'push and pop work on the head, so the last pushed (3) comes out first.' },
      { prompt: 'In a PriorityQueue array, where are the children of slot 1?', options: ['Slots 2 and 3', 'Slots 3 and 4', 'Slots 1 and 2'], answer: 1, why: 'Children of slot i are 2i+1 and 2i+2. For i = 1 that is 3 and 4.' },
      { prompt: 'What is the cost of PriorityQueue.poll()?', options: ['O(1)', 'O(log n)', 'O(n log n)'], answer: 1, why: 'Removing the top needs a sift down through the tree height, which is log n.' },
      { prompt: 'Why prefer ArrayDeque over LinkedList for a queue?', options: ['LinkedList cannot act as a queue', 'ArrayDeque uses one array with no per-item node objects', 'ArrayDeque allows null'], answer: 1, why: 'ArrayDeque avoids a node object per item and keeps data close in memory. It does not allow null.' },
    ],
    deep: ['collection-framework'],
  },
  {
    id: 'comparable-comparator', track: 'Java', unit: U3, title: 'Comparable vs Comparator: deciding the order',
    summary: 'Comparable is the one built-in order of a class. Comparator is any extra order you plug in.',
    why: 'Java can sort numbers and Strings, but it cannot guess how to sort your Employee objects. By name? By salary? You must tell it, and the way you tell it can quietly change what sets and sorted maps keep.',
    explain: [
      'Sorting needs one question answered again and again: "does a come before b?". The answer is an int. Negative means a first, zero means equal, positive means b first.',
      'Comparable is the natural order, written inside the class. You implement compareTo(other). String, Integer and LocalDate already do this. A class has only one natural order.',
      'Comparator is an order written outside the class. You can have many: by department, by salary, by name length. Pass it to list.sort(...), Collections.sort(list, c), TreeSet or TreeMap.',
      'Build comparators from small parts. Comparator.comparing(Emp::dept) sorts by department. .thenComparing(Emp::salary) breaks ties by salary. .reversed() flips the whole chain built so far.',
      'To flip only one part, pass a second comparator. thenComparing(Emp::salary, Comparator.reverseOrder()) keeps departments A to Z but puts the highest salary first inside each department.',
      'Java sorts objects with TimSort, a stable sort. Stable means equal items keep their original order. That is why chaining sorts by dept then salary works as you expect.',
      'Consistency with equals matters. TreeSet and TreeMap treat "compare returns 0" as "same item". If a comparator only looks at the department, two different people in IT compare as 0, and the TreeSet silently drops one.',
    ],
    terms: [
      ['Natural order', 'The default order a class defines for itself with compareTo.'],
      ['Comparable', 'Interface with compareTo(other). Implemented inside the class.'],
      ['Comparator', 'Interface with compare(a, b). Written outside the class; you can have many.'],
      ['Stable sort', 'A sort that keeps equal items in their original order.'],
      ['Consistent with equals', 'compare returns 0 exactly when equals returns true.'],
    ],
    analogy: 'Comparable is the default seating rule printed on a class register: alphabetical by name. A Comparator is a teacher\'s ad hoc rule for one activity: "line up by height, then by age". The register rule never changes; the teacher can invent a new rule any day.',
    scenes: [
      { line: 5, title: 'compareTo answers one question', caption: 'Each compare returns a number: negative, zero or positive. The sort calls it many times.', zones: [
        { label: 'compareTo', boxes: [{ id: 'q1', text: '"Asha" vs "Ravi" -> negative', tone: 'active' }, { id: 'q2', text: '"Neha" vs "Neha" -> 0', tone: 'muted' }, { id: 'q3', text: '"Ravi" vs "Neha" -> positive', tone: 'muted' }] },
      ] },
      { line: 11, title: 'Natural order: by name', caption: 'Collections.sort uses compareTo. The list becomes Asha, Neha, Ravi.', zones: [
        { label: 'Before', boxes: [{ id: 'b1', text: 'Ravi IT 70' }, { id: 'b2', text: 'Asha HR 50' }, { id: 'b3', text: 'Neha IT 90' }] },
        { label: 'After sort', boxes: [{ id: 'a1', text: 'Asha HR 50', tone: 'new' }, { id: 'a2', text: 'Neha IT 90', tone: 'new' }, { id: 'a3', text: 'Ravi IT 70', tone: 'new' }] },
      ] },
      { line: 14, title: 'Comparator: dept, then salary', caption: 'HR comes before IT. Inside IT there is a tie, so salary decides: 70 before 90.', zones: [
        { label: 'Comparator chain', boxes: [{ id: 'c1', text: 'comparing(dept)', tone: 'active', to: 'c2' }, { id: 'c2', text: 'thenComparing(salary)', tone: 'active' }] },
        { label: 'Result', boxes: [{ id: 'r1', text: 'Asha HR 50', tone: 'new' }, { id: 'r2', text: 'Ravi IT 70', tone: 'new' }, { id: 'r3', text: 'Neha IT 90', tone: 'new' }] },
      ] },
      { line: 16, title: 'reversed() flips the order', caption: 'comparing(salary).reversed() puts the highest salary first.', zones: [
        { label: 'Result', boxes: [{ id: 'r3', text: 'Neha 90', tone: 'new' }, { id: 'r2', text: 'Ravi 70', tone: 'new' }, { id: 'r1', text: 'Asha 50', tone: 'new' }] },
      ] },
      { line: 19, title: 'TreeSet drops "equal" items', caption: 'The comparator only checks dept. Ravi vs Neha gives 0, so TreeSet treats them as the same and keeps one.', zones: [
        { label: 'TreeSet by dept', boxes: [{ id: 's2', text: 'IT: Neha (added first)', tone: 'active' }, { id: 's3', text: 'Ravi: dept IT, compare = 0 -> dropped', tone: 'gone' }, { id: 's1', text: 'HR: Asha', tone: 'new' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: 'TreeSet by dept keeps 2', tone: 'new' }] },
      ] },
    ],
    code: `import java.util.*;

public class Main {
    record Emp(String name, String dept, int salary) implements Comparable<Emp> {
        public int compareTo(Emp o) { return name.compareTo(o.name); }   // natural order
    }

    public static void main(String[] args) {
        List<Emp> emps = new ArrayList<>(List.of(
                new Emp("Ravi", "IT", 70), new Emp("Asha", "HR", 50), new Emp("Neha", "IT", 90)));
        Collections.sort(emps);
        System.out.println(emps.stream().map(Emp::name).toList());

        emps.sort(Comparator.comparing(Emp::dept).thenComparing(Emp::salary));
        System.out.println(emps.stream().map(Emp::name).toList());
        emps.sort(Comparator.comparing(Emp::salary).reversed());
        System.out.println(emps.stream().map(Emp::name).toList());

        Set<Emp> byDept = new TreeSet<>(Comparator.comparing(Emp::dept));
        byDept.addAll(emps);
        System.out.println("TreeSet by dept keeps " + byDept.size());
    }
}`,
    codeKind: 'runnable',
    output: `[Asha, Neha, Ravi]
[Asha, Ravi, Neha]
[Neha, Ravi, Asha]
TreeSet by dept keeps 2`,
    mistakes: [
      ['Writing compare as "return a.salary - b.salary".', 'Subtraction can overflow. Use Integer.compare or Comparator.comparingInt(Emp::salary).'],
      ['Using a TreeSet with a comparator that ignores some fields.', 'Add tie-breakers with thenComparing so different items never compare as 0.'],
      ['Editing compareTo every time a new sort is needed.', 'Keep one natural order. Write separate Comparators for other orders.'],
    ],
    quiz: [
      { prompt: 'compare(a, b) returns -3. What does that mean?', options: ['a comes before b', 'b comes before a', 'They are equal'], answer: 0, why: 'A negative result means a is "smaller", so a sorts first.' },
      { prompt: 'A TreeSet uses Comparator.comparing(Emp::dept). You add three people: two in IT, one in HR. Size?', options: ['3', '2', '1'], answer: 1, why: 'The two IT people compare as 0, so TreeSet keeps only one of them.' },
      { prompt: 'Which builds "by dept, then highest salary first"?', options: ['comparing(dept).thenComparing(salary)', 'comparing(dept).thenComparing(salary, Comparator.reverseOrder())', 'comparing(dept).reversed().thenComparing(salary)'], answer: 1, why: 'The tie-breaker needs reverse order only for salary. reversed() on the whole chain would flip the dept order too.' },
      { prompt: 'Where do you implement Comparable?', options: ['Inside the class being sorted', 'In a separate sorter class', 'In the TreeSet'], answer: 0, why: 'Comparable is implemented by the class itself with compareTo. Comparator lives outside.' },
    ],
    deep: ['ordering'],
  },
  {
    id: 'iterators-failfast', track: 'Java', unit: U3, title: 'Iterators, fail-fast and safe removal',
    summary: 'Removing from a list inside for-each throws. Use iterator.remove() or removeIf.',
    why: 'Removing items while looping is a classic bug. The list shifts under the loop, so items get skipped or the loop crashes. Java chooses to crash early and loudly, and you need to know why and how to avoid it.',
    explain: [
      'An Iterator walks a collection one item at a time. hasNext() asks "is there more?". next() returns the next item. remove() deletes the item that next() just returned.',
      'A for-each loop is only shorthand. The compiler turns for (x : list) into an iterator with hasNext() and next() calls.',
      'Every ArrayList keeps a counter called modCount. Each add or remove on the list increases it. When an iterator starts, it saves a copy called expectedModCount.',
      'On every next(), the iterator compares the two counts. If they differ, the list was changed behind its back. It throws ConcurrentModificationException at once. This is called fail-fast.',
      'The name is misleading: it usually happens in one thread, not just with many threads. The check is best effort. For example, removing the second-to-last item may end the loop with no exception.',
      'Safe ways to remove: call iterator.remove(), which updates both counts. Or use list.removeIf(condition), which is shorter and does the whole job in one pass.',
      'Fail-safe collections avoid the error by iterating over a copy. CopyOnWriteArrayList copies its array on every write. An iterator keeps the old snapshot, so it never throws but does not see new items. It suits lists read often and changed rarely.',
    ],
    terms: [
      ['Iterator', 'An object that walks a collection: hasNext(), next(), remove().'],
      ['modCount', 'A counter inside the collection, increased by every structural change.'],
      ['ConcurrentModificationException', 'The error thrown when a collection changes during iteration, other than through the iterator.'],
      ['Fail-fast', 'Stops with an error as soon as a problem is detected.'],
      ['Snapshot', 'A frozen copy of the data taken at one moment.'],
    ],
    analogy: 'You are counting chairs in a hall with a clipboard showing "version 5". If someone moves chairs, the hall sign changes to "version 6". At your next step you see the mismatch and stop counting (fail-fast). If you move a chair yourself and update both signs, that is iterator.remove(). A fail-safe count is done from a photo taken at the start.',
    scenes: [
      { line: 8, title: 'for-each starts an iterator', caption: 'The loop creates an iterator. It copies modCount (say 0) into expectedModCount.', zones: [
        { label: 'Heap: ArrayList', boxes: [{ id: 'list', text: '[1, 2, 3, 4] modCount=0', tone: 'active' }] },
        { label: 'Iterator', boxes: [{ id: 'it', text: 'cursor=0 expected=0', tone: 'new', to: 'list' }] },
      ] },
      { line: 9, title: 'list.remove changes modCount', caption: 'Removing 2 through the list shifts items and bumps modCount to 1. The iterator still expects 0.', zones: [
        { label: 'Heap: ArrayList', boxes: [{ id: 'list', text: '[1, 3, 4] modCount=1', tone: 'active' }, { id: 'two', text: '2 removed', tone: 'gone' }] },
        { label: 'Iterator', boxes: [{ id: 'it', text: 'cursor=2 expected=0', to: 'list' }] },
      ] },
      { line: 12, title: 'next() detects it and throws', caption: 'The next call compares 1 with 0. They differ, so it throws ConcurrentModificationException.', zones: [
        { label: 'Iterator', boxes: [{ id: 'it', text: 'next(): 1 != 0', tone: 'gone' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: 'ConcurrentModificationException', tone: 'new' }] },
      ] },
      { line: 16, title: 'iterator.remove() keeps them in sync', caption: 'The iterator removes 4 itself and updates both counts. No error.', zones: [
        { label: 'Heap: ArrayList', boxes: [{ id: 'list', text: '[1, 3] modCount=2', tone: 'active' }] },
        { label: 'Iterator', boxes: [{ id: 'it2', text: 'remove(): expected=2', tone: 'new', to: 'list' }] },
      ] },
      { line: 23, title: 'Copy-on-write: loop over a snapshot', caption: 'The loop holds the old array [a, b]. Each add makes a new array. The loop never sees the new items.', zones: [
        { label: 'Iterator', boxes: [{ id: 'cit', text: 'iterating snapshot', tone: 'active', to: 'old' }] },
        { label: 'Heap', boxes: [{ id: 'old', text: 'old array [a, b]', tone: 'muted' }, { id: 'new', text: 'new array [a, b, a!, b!]', tone: 'new' }, { id: 'cow', text: 'CopyOnWriteArrayList', to: 'new' }] },
      ] },
    ],
    code: `import java.util.*;
import java.util.concurrent.CopyOnWriteArrayList;

public class Main {
    public static void main(String[] args) {
        List<Integer> nums = new ArrayList<>(List.of(1, 2, 3, 4));
        try {
            for (Integer n : nums) {
                if (n == 2) nums.remove(n);          // changes modCount
            }
        } catch (ConcurrentModificationException e) {
            System.out.println("for-each remove -> " + e.getClass().getSimpleName());
        }
        Iterator<Integer> it = nums.iterator();
        while (it.hasNext()) {
            if (it.next() % 2 == 0) it.remove();      // safe: iterator removes
        }
        System.out.println("after iterator.remove: " + nums);
        nums.removeIf(n -> n == 3);
        System.out.println("after removeIf: " + nums);

        List<String> cow = new CopyOnWriteArrayList<>(List.of("a", "b"));
        for (String s : cow) cow.add(s + "!");        // loop sees the old snapshot
        System.out.println("copy-on-write: " + cow);
    }
}`,
    codeKind: 'runnable',
    output: `for-each remove -> ConcurrentModificationException
after iterator.remove: [1, 3]
after removeIf: [1]
copy-on-write: [a, b, a!, b!]`,
    mistakes: [
      ['Calling list.remove(x) inside a for-each loop.', 'Use list.removeIf(...) or an explicit Iterator with it.remove().'],
      ['Thinking ConcurrentModificationException only happens with threads.', 'It most often happens in a single thread that changes the list while looping.'],
      ['Using CopyOnWriteArrayList for a list that changes constantly.', 'Every write copies the whole array. Use it only when reads far outnumber writes.'],
    ],
    quiz: [
      { prompt: 'What does a for-each loop over a List compile into?', options: ['An index loop with get(i)', 'An Iterator with hasNext() and next()', 'A stream'], answer: 1, why: 'For-each over any Iterable uses its iterator.' },
      { prompt: 'Why does iterator.remove() not throw ConcurrentModificationException?', options: ['It ignores modCount', 'It updates expectedModCount to match modCount', 'It copies the list first'], answer: 1, why: 'The iterator changes the list and its own expected count together, so they stay equal.' },
      { prompt: 'You loop over a CopyOnWriteArrayList [a, b] and add an item each time. What happens?', options: ['ConcurrentModificationException', 'An infinite loop', 'The loop sees only a and b; the list ends with 4 items'], answer: 2, why: 'The iterator works on a snapshot. New items go into a new array that the loop never sees.' },
    ],
    deep: ['collection-framework', 'concurrent-collections'],
  },
  {
    id: 'lambdas-functional-interfaces', track: 'Java', unit: U4, title: 'Lambdas, functional interfaces and method references',
    summary: 'A lambda is a short way to pass behaviour. It fills the one empty method of a functional interface.',
    why: 'Often you want to hand a small piece of behaviour to someone else: "sort by this", "keep items that match this". Before Java 8 that needed a whole anonymous class, five lines for one idea. Lambdas say it in one line.',
    explain: [
      'A functional interface is an interface with exactly one abstract method. Runnable, Comparator and Predicate are examples. @FunctionalInterface asks the compiler to check that rule.',
      'A lambda is an object that implements that one method. Its syntax is parameters, an arrow, then a body: name -> "Hi " + name. Use braces and return for more than one statement.',
      'java.util.function gives ready-made shapes. Function<T, R> takes T and returns R. Predicate<T> returns a boolean. Consumer<T> takes a value and returns nothing. Supplier<T> takes nothing and returns T. BiFunction<T, U, R> takes two inputs.',
      'A method reference is a shorter lambda that just calls an existing method. There are four kinds. Static: Math::max. Bound instance: System.out::println. Unbound instance: String::length, where the object comes in as the first argument. Constructor: ArrayList::new.',
      'A lambda can use local variables from around it. This is called capturing. Those variables must be effectively final: assigned once and never changed. The lambda keeps a copy of the value, so a later change would be confusing.',
      'Under the hood, javac does not create a class file per lambda. It uses invokedynamic, and the JVM builds the implementation at run time. A lambda that captures nothing can be reused as one shared object.',
    ],
    terms: [
      ['Functional interface', 'An interface with exactly one abstract method.'],
      ['Lambda', 'A short block of code you can pass around as a value: (args) -> body.'],
      ['Method reference', 'A shortcut like String::length for a lambda that only calls one method.'],
      ['Capture', 'When a lambda uses a local variable defined outside it.'],
      ['Effectively final', 'A variable that is never reassigned after its first value, even without the final keyword.'],
    ],
    analogy: 'A functional interface is a job post with exactly one duty, like "greet the visitor". A lambda is the note you hand over saying how to do that duty. A method reference is saying "do it the way Ravi does" instead of writing the steps again. A captured variable is a word printed on the note; you cannot change it after handing the note over.',
    scenes: [
      { line: 6, title: 'One abstract method', caption: 'Greeter has exactly one abstract method. That makes it a functional interface, so a lambda can fill it.', zones: [
        { label: 'Interface', boxes: [{ id: 'iface', text: 'Greeter.greet(String) : String', tone: 'active' }] },
        { label: 'Rule', boxes: [{ id: 'rule', text: 'exactly one abstract method', tone: 'muted' }] },
      ] },
      { line: 10, title: 'Lambda captures prefix', caption: 'The lambda becomes an object on the heap. It stores a copy of prefix, which is effectively final.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'v-prefix', text: 'prefix', to: 's-hi' }, { id: 'v-g', text: 'g', to: 'lam' }] },
        { label: 'Heap', boxes: [{ id: 's-hi', text: '"Hi "', tone: 'muted' }, { id: 'lam', text: 'lambda object (Greeter)', tone: 'new', to: 's-hi' }] },
      ] },
      { line: 11, title: 'Calling the lambda', caption: 'g.greet("Asha") runs the lambda body: "Hi " + "Asha".', zones: [
        { label: 'Stack', boxes: [{ id: 'call', text: 'g.greet("Asha")', tone: 'active', to: 'lam' }] },
        { label: 'Heap', boxes: [{ id: 'lam', text: 'body: prefix + name', tone: 'active' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: 'Hi Asha', tone: 'new' }] },
      ] },
      { line: 13, title: 'Four kinds of method reference', caption: 'Each reference matches the shape of its interface. The compiler checks parameter and return types.', zones: [
        { label: 'Method references', boxes: [{ id: 'm1', text: 'Math::max (static)', to: 'f4' }, { id: 'm2', text: 'System.out::println (bound)', to: 'f2' }, { id: 'm3', text: 'String::length (unbound)', to: 'f1' }, { id: 'm4', text: 'ArrayList::new (constructor)', to: 'f3' }] },
        { label: 'Interfaces', boxes: [{ id: 'f1', text: 'Function<String, Integer>' }, { id: 'f2', text: 'Consumer<String>' }, { id: 'f3', text: 'Supplier<List<String>>' }, { id: 'f4', text: 'BiFunction<Integer, Integer, Integer>' }] },
      ] },
      { line: 22, title: 'Using them', caption: 'apply, test, accept and get are the single methods. length.apply("Ravi") is 4 and isLong.test(4) is true.', zones: [
        { label: 'Calls', boxes: [{ id: 'c1', text: 'length.apply("Ravi") -> 4', tone: 'active' }, { id: 'c2', text: 'isLong.test(4) -> true', tone: 'active' }, { id: 'c3', text: 'max.apply(3, 9) -> 9', tone: 'active' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: 'length=4 long=true', tone: 'new' }] },
      ] },
    ],
    code: `import java.util.*;
import java.util.function.*;

public class Main {
    @FunctionalInterface
    interface Greeter { String greet(String name); }          // one abstract method

    public static void main(String[] args) {
        String prefix = "Hi ";                                  // effectively final
        Greeter g = name -> prefix + name;
        System.out.println(g.greet("Asha"));

        Function<String, Integer> length = String::length;     // unbound instance method
        Predicate<Integer> isLong = n -> n > 3;
        Consumer<String> printer = System.out::println;         // bound instance method
        Supplier<List<String>> maker = ArrayList::new;          // constructor
        BiFunction<Integer, Integer, Integer> max = Math::max;  // static method

        List<String> names = maker.get();
        names.add("Ravi");
        names.add("Neha");
        printer.accept("length=" + length.apply("Ravi") + " long=" + isLong.test(4));
        printer.accept("max=" + max.apply(3, 9) + " names=" + names);
    }
}`,
    codeKind: 'runnable',
    output: `Hi Asha
length=4 long=true
max=9 names=[Ravi, Neha]`,
    mistakes: [
      ['Changing a local variable that a lambda uses (prefix = "Hello").', 'Compile error. Make a new final variable, or keep changing state in a field or an AtomicInteger.'],
      ['Adding a second abstract method to an interface used with lambdas.', 'A lambda can only fill one method. Mark the interface @FunctionalInterface so the compiler warns you.'],
      ['Writing x -> foo(x) everywhere.', 'Use a method reference like this::foo or Foo::bar when it reads more clearly.'],
    ],
    quiz: [
      { prompt: 'Which interface fits "take an order, return true if it is valid"?', options: ['Supplier<Order>', 'Predicate<Order>', 'Consumer<Order>'], answer: 1, why: 'Predicate takes one value and returns a boolean.' },
      { prompt: 'What kind of method reference is String::length used as Function<String, Integer>?', options: ['Static method', 'Unbound instance method: the String comes in as the argument', 'Constructor reference'], answer: 1, why: 'The object to call length() on is supplied later, as the first argument.' },
      { prompt: 'int count = 0; list.forEach(x -> count++); What happens?', options: ['count ends as list size', 'Compile error: count must be effectively final', 'Runtime exception'], answer: 1, why: 'A captured local variable cannot be changed, inside or outside the lambda.' },
      { prompt: 'Which is a functional interface?', options: ['An interface with two abstract methods', 'Runnable, with only run()', 'Any class with one method'], answer: 1, why: 'Runnable has exactly one abstract method, run(). Functional interfaces must be interfaces.' },
    ],
    deep: ['streams'],
  },
  {
    id: 'streams-basics', track: 'Java', unit: U4, title: 'Streams: a lazy assembly line for data',
    summary: 'Source, then lazy steps, then one terminal step that pulls items through one at a time.',
    why: 'Loops that filter, transform and collect data get long and hide the intent. A stream lets you write what you want: "keep names starting with a, make them upper case, take two". The library does the looping.',
    explain: [
      'A stream pipeline has three parts. A source, like list.stream(). Zero or more intermediate operations, like filter and map. And one terminal operation, like toList, count or forEach.',
      'Intermediate operations are lazy. Calling filter or map only adds a step to the plan; nothing runs yet. The terminal operation starts the work.',
      'Items flow vertically, one at a time. The first item goes through filter, then map, then to the end. Only then does the second item start. Java does not filter the whole list first and then map the whole list.',
      'Some operations short-circuit: they stop early. limit(2) stops pulling once it has two items. findFirst, anyMatch and allMatch can stop early too. So later items may never be touched at all.',
      'Common steps: filter keeps matching items. map turns each item into another. sorted orders them and distinct drops duplicates using equals. limit(n) keeps the first n. sorted must see every item before it can pass any on.',
      'A stream is single-use. After a terminal operation it is consumed, and using it again throws IllegalStateException. A stream also never changes its source list; it produces new results.',
    ],
    terms: [
      ['Stream', 'A one-time pipeline that moves items from a source through steps to a result.'],
      ['Intermediate operation', 'A lazy step that returns a new stream: filter, map, sorted, distinct, limit.'],
      ['Terminal operation', 'The final step that starts the work and gives a result: toList, count, forEach.'],
      ['Lazy', 'Not done until the result is actually needed.'],
      ['Short-circuit', 'Stopping early once the answer is known.'],
    ],
    analogy: 'A factory assembly line. The source is the delivery door. Each station (filter, map) is set up in advance but idle. When the shipping clerk (terminal operation) asks for goods, one item at a time rolls through every station. If the clerk only needs two boxes (limit), the line stops after two.',
    scenes: [
      { line: 7, title: 'Building the plan', caption: 'stream, filter, map and limit only connect stations. Nothing has printed yet.', zones: [
        { label: 'Source', boxes: [{ id: 'src', text: 'asha, ravi, neha, arun, amit', to: 'f' }] },
        { label: 'Pipeline (idle)', boxes: [{ id: 'f', text: 'filter(startsWith a)', tone: 'muted', to: 'm' }, { id: 'm', text: 'map(toUpperCase)', tone: 'muted', to: 'l' }, { id: 'l', text: 'limit(2)', tone: 'muted', to: 't' }] },
        { label: 'Terminal', boxes: [{ id: 't', text: 'toList() starts it', tone: 'active' }] },
      ] },
      { line: 8, title: '"asha" goes all the way', caption: 'The first item passes filter, then map, then reaches the result. Only then does the next item start.', zones: [
        { label: 'Pipeline', boxes: [{ id: 'f', text: 'filter asha: yes', tone: 'active', to: 'm' }, { id: 'm', text: 'map asha -> ASHA', tone: 'active', to: 'r' }] },
        { label: 'Result', boxes: [{ id: 'r', text: '[ASHA]', tone: 'new' }] },
      ] },
      { line: 8, title: 'ravi and neha stop at filter', caption: 'They fail the filter, so map never sees them.', zones: [
        { label: 'Pipeline', boxes: [{ id: 'f', text: 'filter ravi: no, neha: no', tone: 'active' }, { id: 'm', text: 'map (not called)', tone: 'muted' }, { id: 'drop', text: 'ravi, neha dropped', tone: 'gone' }] },
        { label: 'Result', boxes: [{ id: 'r', text: '[ASHA]' }] },
      ] },
      { line: 10, title: 'limit(2) short-circuits', caption: 'arun passes and becomes the second result. limit is satisfied, so "amit" is never even filtered.', zones: [
        { label: 'Pipeline', boxes: [{ id: 'm', text: 'map arun -> ARUN', tone: 'active', to: 'r' }, { id: 'amit', text: 'amit: never touched', tone: 'gone' }] },
        { label: 'Result', boxes: [{ id: 'r', text: '[ASHA, ARUN]', tone: 'new' }] },
      ] },
      { line: 17, title: 'A used stream is closed', caption: 'count() consumed stream s. Calling count() again throws IllegalStateException.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'v-s', text: 's', to: 'o-s' }] },
        { label: 'Heap', boxes: [{ id: 'o-s', text: 'Stream (already consumed)', tone: 'gone' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: 'reuse -> IllegalStateException', tone: 'new' }] },
      ] },
    ],
    code: `import java.util.*;
import java.util.stream.*;

public class Main {
    public static void main(String[] args) {
        List<String> names = List.of("asha", "ravi", "neha", "arun", "amit");
        List<String> result = names.stream()
                .filter(n -> { System.out.println("filter " + n); return n.startsWith("a"); })
                .map(n -> { System.out.println("map " + n); return n.toUpperCase(); })
                .limit(2)
                .toList();
        System.out.println(result);

        Stream<String> s = names.stream().filter(n -> n.length() == 4);
        System.out.println("count = " + s.count());
        try {
            s.count();
        } catch (IllegalStateException e) {
            System.out.println("reuse -> IllegalStateException");
        }
        System.out.println(Stream.of(3, 1, 3, 2).distinct().sorted().toList());
    }
}`,
    codeKind: 'runnable',
    output: `filter asha
map asha
filter ravi
filter neha
filter arun
map arun
[ASHA, ARUN]
count = 5
reuse -> IllegalStateException
[1, 2, 3]`,
    mistakes: [
      ['Writing a pipeline with no terminal operation and expecting it to run.', 'Nothing happens until a terminal operation such as toList, count or forEach.'],
      ['Storing a stream in a field and using it twice.', 'Streams are single-use. Keep the source collection, and call .stream() again.'],
      ['Changing outside variables or the source list from inside map or filter.', 'Keep lambdas free of side effects. Collect results with a terminal operation instead.'],
    ],
    quiz: [
      { prompt: 'list.stream().filter(x -> { print(x); return true; }); with no terminal operation. What prints?', options: ['Every item', 'Nothing', 'Only the first item'], answer: 1, why: 'Intermediate operations are lazy. Without a terminal operation nothing runs.' },
      { prompt: 'For items a, b with filter then map, in what order do the prints happen?', options: ['filter a, filter b, map a, map b', 'filter a, map a, filter b, map b', 'map a, map b, filter a, filter b'], answer: 1, why: 'Streams process vertically: each item goes through the whole pipeline before the next starts.' },
      { prompt: 'What happens when you call a terminal operation on the same stream twice?', options: ['It recomputes the result', 'It returns the cached result', 'IllegalStateException'], answer: 2, why: 'A stream is consumed by its terminal operation and cannot be reused.' },
    ],
    deep: ['streams'],
  },
  {
    id: 'streams-collectors', track: 'Java', unit: U4, title: 'Collectors, reduce, flatMap and number streams',
    summary: 'collect turns a stream into a List, Set, Map or String. groupingBy is the SQL GROUP BY of Java.',
    why: 'After filtering and mapping, you need a real result: a list, a count per department, a comma-separated string. Writing those loops by hand is repetitive and easy to get wrong. Collectors package the common shapes.',
    explain: [
      'collect(collector) is a terminal operation. The Collectors class has ready-made collectors. stream.toList() (Java 16+) returns an unmodifiable list; Collectors.toList() and toSet() give modifiable ones in practice.',
      'Collectors.toMap(keyFn, valueFn) builds a Map. If two items produce the same key, it throws IllegalStateException with "Duplicate key". Pass a third argument, a merge function, to decide which value wins.',
      'groupingBy(classifier) groups items into a Map<key, List<item>>. Add a second collector to change what each group holds: counting() gives a Long count, mapping(...) transforms items. You can also pass TreeMap::new to get sorted keys.',
      'partitioningBy(predicate) is groupingBy with only two keys, false and true. joining(", ") glues strings together with a separator.',
      'reduce(identity, op) folds all items into one value. reduce(0, Integer::sum) starts at 0 and adds each item. The identity must not change the result: 0 for sum, 1 for product.',
      'flatMap turns each item into a stream and joins them all into one. A list of lists becomes one flat stream of items.',
      'IntStream, LongStream and DoubleStream hold primitive numbers, so there is no boxing into Integer objects. mapToInt gives an IntStream with sum(), average() and max(). average returns an OptionalDouble, because an empty stream has no average.',
    ],
    terms: [
      ['Collector', 'A recipe that tells collect how to build the final result.'],
      ['Merge function', 'A function that decides the value when two items have the same key.'],
      ['Reduce', 'Combining all items into one value, step by step.'],
      ['flatMap', 'Map each item to a stream, then flatten all those streams into one.'],
      ['Boxing', 'Wrapping a primitive like int into an object like Integer. It costs memory and time.'],
    ],
    analogy: 'Collectors are the sorting bins at the end of a post office line. groupingBy is one bin per city. counting is writing the number of letters on each bin. partitioningBy is two bins: "local" and "abroad". joining is stapling the letters into one bundle. flatMap is opening every parcel and putting its letters on the belt.',
    scenes: [
      { line: 11, title: 'groupingBy + counting', caption: 'Each employee goes to the bin for its department. counting stores how many landed there.', zones: [
        { label: 'Stream', boxes: [{ id: 'e1', text: 'Asha IT', to: 'it' }, { id: 'e2', text: 'Ravi HR', to: 'hr' }, { id: 'e3', text: 'Neha IT', to: 'it' }, { id: 'e4', text: 'Arun HR', to: 'hr' }] },
        { label: 'TreeMap result', boxes: [{ id: 'hr', text: 'HR = 2', tone: 'new' }, { id: 'it', text: 'IT = 2', tone: 'new' }] },
      ] },
      { line: 14, title: 'partitioningBy: two bins', caption: 'salary >= 65 is true for Asha and Neha. The others go to the false bin.', zones: [
        { label: 'false', boxes: [{ id: 'f1', text: 'Ravi (50)' }, { id: 'f2', text: 'Arun (60)' }] },
        { label: 'true', boxes: [{ id: 't1', text: 'Asha (70)', tone: 'new' }, { id: 't2', text: 'Neha (90)', tone: 'new' }] },
      ] },
      { line: 17, title: 'toMap meets a duplicate key', caption: 'Asha and Neha both map to key IT. With no merge function, toMap throws.', zones: [
        { label: 'Building map', boxes: [{ id: 'k1', text: 'IT -> Asha', tone: 'muted' }, { id: 'k2', text: 'HR -> Ravi', tone: 'muted' }, { id: 'k3', text: 'IT -> Neha ??', tone: 'gone' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: 'IllegalStateException', tone: 'new' }] },
      ] },
      { line: 22, title: 'Merge function decides', caption: 'Math::max keeps the larger salary when keys clash: IT keeps 90, HR keeps 60.', zones: [
        { label: 'Clashes', boxes: [{ id: 'c1', text: 'IT: max(70, 90)', tone: 'active', to: 'r1' }, { id: 'c2', text: 'HR: max(50, 60)', tone: 'active', to: 'r2' }] },
        { label: 'Result', boxes: [{ id: 'r1', text: 'IT = 90', tone: 'new' }, { id: 'r2', text: 'HR = 60', tone: 'new' }] },
      ] },
      { line: 26, title: 'flatMap flattens', caption: 'Each inner list becomes its own small stream. flatMap joins them into one stream: 1, 2, 3.', zones: [
        { label: 'Before', boxes: [{ id: 'l1', text: '[1, 2]', to: 'flat' }, { id: 'l2', text: '[3]', to: 'flat' }] },
        { label: 'After flatMap', boxes: [{ id: 'flat', text: '1 -> 2 -> 3 (one stream)', tone: 'new' }] },
      ] },
      { line: 27, title: 'IntStream: numbers without boxes', caption: 'mapToInt gives plain ints. average() returns OptionalDouble 67.5.', zones: [
        { label: 'IntStream', boxes: [{ id: 'nums', text: '70, 50, 90, 60 (int)', tone: 'active', to: 'avg' }] },
        { label: 'Result', boxes: [{ id: 'avg', text: 'average = 270 / 4 = 67.5', tone: 'new' }] },
      ] },
    ],
    code: `import java.util.*;
import java.util.stream.*;

public class Main {
    record Emp(String name, String dept, int salary) {}

    public static void main(String[] args) {
        List<Emp> emps = List.of(new Emp("Asha", "IT", 70), new Emp("Ravi", "HR", 50),
                new Emp("Neha", "IT", 90), new Emp("Arun", "HR", 60));
        Map<String, Long> perDept = emps.stream()
                .collect(Collectors.groupingBy(Emp::dept, TreeMap::new, Collectors.counting()));
        System.out.println("groupingBy: " + perDept);
        Map<Boolean, List<String>> rich = emps.stream().collect(Collectors.partitioningBy(
                e -> e.salary() >= 65, Collectors.mapping(Emp::name, Collectors.toList())));
        System.out.println("partitioningBy: " + rich);
        try {
            emps.stream().collect(Collectors.toMap(Emp::dept, Emp::name));
        } catch (IllegalStateException e) {
            System.out.println("toMap duplicate key -> IllegalStateException");
        }
        Map<String, Integer> topPay = emps.stream()
                .collect(Collectors.toMap(Emp::dept, Emp::salary, Math::max, TreeMap::new));
        System.out.println("toMap with merge: " + topPay);
        System.out.println(emps.stream().map(Emp::name).collect(Collectors.joining(", ")));
        System.out.println("reduce: " + emps.stream().map(Emp::salary).reduce(0, Integer::sum));
        System.out.println("flatMap: " + Stream.of(List.of(1, 2), List.of(3)).flatMap(List::stream).toList());
        System.out.println("average: " + emps.stream().mapToInt(Emp::salary).average().orElse(0));
    }
}`,
    codeKind: 'runnable',
    output: `groupingBy: {HR=2, IT=2}
partitioningBy: {false=[Ravi, Arun], true=[Asha, Neha]}
toMap duplicate key -> IllegalStateException
toMap with merge: {HR=60, IT=90}
Asha, Ravi, Neha, Arun
reduce: 270
flatMap: [1, 2, 3]
average: 67.5`,
    mistakes: [
      ['Using toMap(key, value) when keys can repeat.', 'Pass a merge function, or use groupingBy if you want all values per key.'],
      ['Adding to the list returned by stream.toList().', 'It is unmodifiable. Use collect(Collectors.toCollection(ArrayList::new)) when you need to change it.'],
      ['Summing with map(...).reduce(0, Integer::sum) on huge data.', 'Use mapToInt(...).sum(). It avoids boxing every number into an Integer.'],
    ],
    quiz: [
      { prompt: 'Collectors.toMap(Emp::dept, Emp::name) sees two employees in "IT". What happens?', options: ['The last one wins', 'IllegalStateException: duplicate key', 'Both are stored in a list'], answer: 1, why: 'Without a merge function, toMap refuses duplicate keys and throws.' },
      { prompt: 'What type does groupingBy(Emp::dept, counting()) produce?', options: ['Map<String, Integer>', 'Map<String, Long>', 'Map<String, List<Emp>>'], answer: 1, why: 'counting() returns a Long per group.' },
      { prompt: 'Stream.of(List.of(1, 2), List.of(3)).flatMap(List::stream).toList() gives?', options: ['[[1, 2], [3]]', '[1, 2, 3]', '[3, 1, 2]'], answer: 1, why: 'flatMap turns each list into a stream and joins them into one flat stream.' },
      { prompt: 'Why does IntStream.average() return OptionalDouble?', options: ['Average can be negative', 'An empty stream has no average', 'To avoid overflow'], answer: 1, why: 'There is nothing to divide for an empty stream, so the result may be absent.' },
    ],
    deep: ['streams'],
  },
  {
    id: 'optional', track: 'Java', unit: U4, title: 'Optional: a box that may be empty',
    summary: 'Optional makes "maybe no result" visible in the return type, so callers cannot forget it.',
    why: 'A method that returns null when nothing is found is a trap. The caller forgets to check, and later a NullPointerException crashes far from the real cause. Optional puts "might be missing" right in the method signature.',
    explain: [
      'Optional<T> is a small box. It either holds one value or is empty. A method returning Optional<User> tells every caller: "you may get no user".',
      'Make one with Optional.of(value) when the value is surely not null; of(null) throws at once. Optional.ofNullable(value) gives an empty box for null. Optional.empty() is the empty box.',
      'Work with the value without unwrapping it. map(fn) transforms the value if present. filter(test) empties the box if the test fails. Both do nothing on an empty box.',
      'Get the value out at the end. orElse(x) returns x when empty. orElseGet(supplier) calls the supplier only when empty. orElseThrow() throws NoSuchElementException, or your own exception.',
      'Key interview point: orElse is eager. Its argument is computed before the call, even when the box is full. If that argument is a slow or side-effecting call, use orElseGet, which is lazy.',
      'Use Optional as a return type. Do not use it for fields, method parameters or collections. It is not serializable, it adds an object, and an empty list already means "nothing". Never return null from a method that returns Optional.',
    ],
    terms: [
      ['Optional<T>', 'A container that holds one value of type T or nothing.'],
      ['NullPointerException', 'The error when you call a method on a null reference.'],
      ['Eager', 'Computed right away, whether needed or not.'],
      ['Supplier', 'A lambda with no input that produces a value when asked.'],
      ['NoSuchElementException', 'The error when you ask for a value that is not there.'],
    ],
    analogy: 'Optional is a parcel box from a delivery app. The box may contain your order or be empty. You can say "if there is something, gift-wrap it" (map). orElse is ordering a backup pizza before you open the box. orElseGet is calling for pizza only after you see the box is empty.',
    scenes: [
      { line: 7, title: 'ofNullable wraps the lookup', caption: 'users.get(1) is "asha", so the box is full. users.get(2) is null, so the box is empty.', zones: [
        { label: 'findName(1)', boxes: [{ id: 'full', text: 'Optional["asha"]', tone: 'new' }] },
        { label: 'findName(2)', boxes: [{ id: 'empty', text: 'Optional.empty', tone: 'muted' }] },
      ] },
      { line: 16, title: 'map works inside the box', caption: 'map(toUpperCase) changes "asha" to "ASHA". orElse is not needed because the box is full.', zones: [
        { label: 'Box', boxes: [{ id: 'full', text: 'Optional["asha"]', to: 'mapped' }, { id: 'mapped', text: 'Optional["ASHA"]', tone: 'new' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: 'ASHA', tone: 'new' }] },
      ] },
      { line: 19, title: 'orElse is eager', caption: 'fallback() runs before orElse is even called. The box is full, so the "guest" result is thrown away.', zones: [
        { label: 'Order of work', boxes: [{ id: 'fb', text: '1. fallback() runs -> "guest"', tone: 'active' }, { id: 'oe', text: '2. orElse("guest")', to: 'full' }] },
        { label: 'Box', boxes: [{ id: 'full', text: 'Optional["asha"] -> asha', tone: 'new' }, { id: 'wasted', text: '"guest" wasted', tone: 'gone' }] },
      ] },
      { line: 21, title: 'orElseGet is lazy', caption: 'The box is full, so the supplier is never called. Nothing extra prints.', zones: [
        { label: 'Box', boxes: [{ id: 'full', text: 'Optional["asha"] -> asha', tone: 'new' }] },
        { label: 'Supplier', boxes: [{ id: 'sup', text: 'Main::fallback (not called)', tone: 'muted' }] },
      ] },
      { line: 24, title: 'orElseThrow on an empty box', caption: 'findName(2) is empty, so the supplied exception is thrown and caught.', zones: [
        { label: 'Box', boxes: [{ id: 'empty', text: 'Optional.empty', tone: 'gone', to: 'ex' }] },
        { label: 'Exception', boxes: [{ id: 'ex', text: 'NoSuchElementException', tone: 'new' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: 'user 2 not found', tone: 'new' }] },
      ] },
    ],
    code: `import java.util.*;

public class Main {
    static Map<Integer, String> users = Map.of(1, "asha");

    static Optional<String> findName(int id) {
        return Optional.ofNullable(users.get(id));                 // empty if missing
    }

    static String fallback() {
        System.out.println("  fallback() called");
        return "guest";
    }

    public static void main(String[] args) {
        System.out.println(findName(1).map(String::toUpperCase).orElse("NONE"));
        System.out.println(findName(2).isPresent());
        System.out.println("orElse:");
        System.out.println(findName(1).orElse(fallback()));          // eager: always runs
        System.out.println("orElseGet:");
        System.out.println(findName(1).orElseGet(Main::fallback));   // lazy: only if empty
        System.out.println(findName(1).filter(n -> n.length() > 5).orElse("too short"));
        try {
            findName(2).orElseThrow(() -> new NoSuchElementException("user 2 not found"));
        } catch (NoSuchElementException e) {
            System.out.println(e.getMessage());
        }
    }
}`,
    codeKind: 'runnable',
    output: `ASHA
false
orElse:
  fallback() called
asha
orElseGet:
asha
too short
user 2 not found`,
    mistakes: [
      ['Calling optional.get() without checking.', 'Use orElse, orElseGet, orElseThrow or ifPresent. get() on empty throws NoSuchElementException.'],
      ['orElse(callDatabase()) as a default.', 'The call runs every time. Use orElseGet(() -> callDatabase()).'],
      ['Using Optional for fields or method parameters.', 'Use it for return values. For fields, allow null inside the class; for parameters, overload the method.'],
      ['Returning null from a method declared to return Optional.', 'Return Optional.empty(). Callers trust Optional never to be null.'],
    ],
    quiz: [
      { prompt: 'Optional.of(null) does what?', options: ['Returns an empty Optional', 'Throws NullPointerException', 'Returns Optional[null]'], answer: 1, why: 'of requires a non-null value. Use ofNullable when the value might be null.' },
      { prompt: 'opt is full. Does slow() run in opt.orElse(slow())?', options: ['Yes, arguments are computed before the call', 'No, orElse skips it', 'Only in debug mode'], answer: 0, why: 'orElse is eager: Java evaluates slow() first, then passes the result. orElseGet is lazy.' },
      { prompt: 'Optional.of("hi").filter(s -> s.length() > 5) gives?', options: ['Optional["hi"]', 'Optional.empty', 'false'], answer: 1, why: 'filter empties the box when the test fails.' },
      { prompt: 'Where is Optional recommended?', options: ['Entity fields', 'Method return types', 'Method parameters'], answer: 1, why: 'Optional was designed to signal "maybe no result" from a method.' },
    ],
    deep: ['streams'],
  },
  {
    id: 'gc-generations', track: 'Java', unit: U5, title: 'Garbage collection: who is still reachable?',
    summary: 'The GC frees objects nothing can reach. Most objects die young, so the heap is split by age.',
    why: 'In C you must free memory by hand; forget, and memory leaks; free too early, and the program crashes. Java frees memory for you. But a GC pause can freeze your app, and leaks still happen, so you need to know how it decides.',
    explain: [
      'The garbage collector (GC) finds objects that can no longer be reached and reuses their memory. It starts from GC roots: local variables on every thread stack, static fields, and running threads.',
      'From the roots it follows every reference arrow and marks what it reaches. Anything unmarked is garbage. Two objects pointing only at each other are still garbage, because no root reaches them.',
      'Most objects die young: a temp array in one request, a String built for one log line. So the heap is split. The young generation has Eden plus two survivor spaces, S0 and S1. The old generation holds long-lived objects.',
      'New objects go into Eden. When Eden fills, a minor GC runs. It copies live objects to an empty survivor space, adds 1 to their age, then wipes Eden in one go. Dead objects cost nothing; only live ones are copied.',
      'Objects that survive many minor GCs (up to age 15 by default) are promoted to the old generation. When the old generation fills, a major or full GC cleans it. That is slower, because old data is big.',
      'Most collectors pause your threads for some steps. This is a stop-the-world pause. G1, the default collector, splits the heap into equal regions and cleans the most garbage-filled regions first, aiming for pauses under 200 ms. ZGC does most work alongside your threads, keeping pauses around a millisecond.',
      'Java can still leak memory. A leak is an object you no longer need that is still reachable. Common causes: a static List or Map that only grows, listeners never removed, and caches without a size limit.',
    ],
    terms: [
      ['Garbage collector (GC)', 'Part of the JVM that finds unused objects and frees their memory.'],
      ['GC root', 'A starting point that is always alive: stack variables, static fields, active threads.'],
      ['Reachable', 'Can be found by following references from some GC root.'],
      ['Eden / survivor / old generation', 'Heap areas for brand-new, recently surviving and long-lived objects.'],
      ['Minor GC / full GC', 'Cleaning only the young generation / cleaning the whole heap.'],
      ['Stop-the-world pause', 'A moment when the JVM stops all your threads so the GC can work safely.'],
      ['Memory leak', 'Objects you no longer need that stay reachable, so they are never freed.'],
    ],
    analogy: 'The heap is an office. GC roots are the employees at their desks. Any file an employee can reach through a chain of folders is kept; files nobody can reach go to the shredder. New papers land on the inbox tray (Eden). Papers still in use after a few cleanups move to a filing cabinet (old generation). A leak is a "keep forever" box (static list) that someone keeps filling.',
    scenes: [
      { line: 15, title: 'Two arrows, one object', caption: 'order and alias are stack variables (GC roots). Both point to the same heap object.', zones: [
        { label: 'Stack (main) = roots', boxes: [{ id: 'v-order', text: 'order', to: 'obj' }, { id: 'v-alias', text: 'alias', to: 'obj' }] },
        { label: 'Heap', boxes: [{ id: 'obj', text: 'Object', tone: 'new' }] },
      ] },
      { line: 18, title: 'No arrows left: garbage', caption: 'order and alias are now null. No root reaches the object, so the next GC may free it.', zones: [
        { label: 'Stack (main) = roots', boxes: [{ id: 'v-order', text: 'order = null', tone: 'muted' }, { id: 'v-alias', text: 'alias = null', tone: 'muted' }] },
        { label: 'Heap', boxes: [{ id: 'obj', text: 'Object (unreachable)', tone: 'gone' }] },
      ] },
      { line: 8, title: 'New objects land in Eden', caption: 'Every temp array is born in Eden. Most die when handleRequest returns.', zones: [
        { label: 'Eden', boxes: [{ id: 't1', text: 'temp #1 (dead)', tone: 'gone' }, { id: 't2', text: 'temp #2 (dead)', tone: 'gone' }, { id: 't100', text: 'temp #100 (in cache)', tone: 'active' }, { id: 't101', text: 'temp #101 (new)', tone: 'new' }] },
        { label: 'Survivor S0 / S1', boxes: [{ id: 's', text: '(empty)', tone: 'muted' }] },
        { label: 'Old gen', boxes: [{ id: 'o', text: '(empty)', tone: 'muted' }] },
      ] },
      { line: 19, title: 'Minor GC copies the living', caption: 'Eden is full. Live arrays are copied to S0 with age 1. Eden is then wiped in one go.', zones: [
        { label: 'Eden', boxes: [{ id: 'eden', text: 'wiped clean', tone: 'gone' }] },
        { label: 'Survivor S0', boxes: [{ id: 't100', text: 'temp #100 age 1', tone: 'new' }] },
        { label: 'Old gen', boxes: [{ id: 'o', text: '(empty)', tone: 'muted' }] },
      ] },
      { line: 10, title: 'Aging and promotion', caption: 'Each minor GC moves survivors between S0 and S1 and adds 1 to their age. Old enough objects move to the old generation.', zones: [
        { label: 'Survivor S1', boxes: [{ id: 'young', text: 'temp #3000 age 2', tone: 'active' }] },
        { label: 'Old gen', boxes: [{ id: 't100', text: 'temp #100 (promoted)', tone: 'new' }, { id: 't200', text: 'temp #200 (promoted)', tone: 'new' }] },
      ] },
      { line: 4, title: 'The leak: a static root', caption: 'The static cache is a GC root. Everything it holds stays reachable forever, even if nobody reads it.', zones: [
        { label: 'GC roots', boxes: [{ id: 'cache', text: 'static cache (100 arrays)', tone: 'active', to: 't100' }] },
        { label: 'Old gen', boxes: [{ id: 't100', text: 'arrays #100..#10000', tone: 'active' }, { id: 'grow', text: 'grows every request', tone: 'gone' }] },
      ] },
      { title: 'G1: heap split into regions', caption: 'G1 labels each region Eden, survivor or old. It cleans the regions with the most garbage first to keep pauses short.', zones: [
        { label: 'G1 regions', boxes: [{ id: 'r1', text: 'E', tone: 'new' }, { id: 'r2', text: 'O (90% garbage) clean first', tone: 'gone' }, { id: 'r3', text: 'S', tone: 'active' }, { id: 'r4', text: 'O (10% garbage)', tone: 'muted' }, { id: 'r5', text: 'free', tone: 'muted' }] },
        { label: 'ZGC', boxes: [{ id: 'z', text: 'works alongside app threads', tone: 'active' }, { id: 'z2', text: 'pauses ~1 ms', tone: 'new' }] },
      ] },
    ],
    code: `import java.util.*;

public class Main {
    static List<byte[]> cache = new ArrayList<>();     // static field = GC root
    static int created = 0;

    static void handleRequest(int i) {
        byte[] temp = new byte[1024];                  // short-lived: dies young
        created++;
        if (i % 100 == 0) cache.add(temp);             // kept forever: a leak
    }

    public static void main(String[] args) {
        Object order = new Object();                   // reachable from main's stack
        Object alias = order;                          // two arrows, one object
        order = null;
        System.out.println("still reachable: " + (alias != null));
        alias = null;                                  // no arrows left: garbage
        for (int i = 1; i <= 10_000; i++) handleRequest(i);
        System.out.println("arrays created: " + created);
        System.out.println("arrays kept by static cache: " + cache.size());
        System.out.println("arrays now garbage: " + (created - cache.size()));
    }
}`,
    codeKind: 'runnable',
    output: `still reachable: true
arrays created: 10000
arrays kept by static cache: 100
arrays now garbage: 9900`,
    mistakes: [
      ['Calling System.gc() to "fix" memory.', 'It is only a hint and may cause a full pause. Find what keeps objects reachable instead.'],
      ['Believing Java cannot leak memory.', 'Anything reachable stays. Bound your caches, remove listeners and clear static collections.'],
      ['Saying the GC uses reference counting.', 'Java GCs trace reachability from roots. That is why cycles of unreachable objects are still collected.'],
      ['Making every object long-lived by caching "just in case".', 'Short-lived objects are cheap: minor GC only pays for live ones. Long-lived ones fill the old generation.'],
    ],
    quiz: [
      { prompt: 'Objects A and B point to each other, but no variable or static field reaches either. Are they garbage?', options: ['No, they reference each other', 'Yes, they are unreachable from GC roots', 'Only after a full GC is requested'], answer: 1, why: 'Java traces from roots. A cycle nobody can reach is garbage.' },
      { prompt: 'Where is a brand-new object usually created?', options: ['Old generation', 'Eden', 'Survivor S1'], answer: 1, why: 'New objects are allocated in Eden, part of the young generation.' },
      { prompt: 'Why is a minor GC usually fast?', options: ['It only copies the few live objects; dead ones cost nothing', 'It runs on the GPU', 'It skips the stack'], answer: 0, why: 'Most young objects are dead. Copying the few survivors and wiping Eden is cheap.' },
      { prompt: 'Which is a classic Java memory leak?', options: ['A local variable going out of scope', 'A static Map that keeps growing', 'An object with a cycle to itself'], answer: 1, why: 'Static fields are GC roots, so everything in that map stays reachable forever.' },
    ],
    deep: ['gc'],
  },
  {
    id: 'class-loading', track: 'Java', unit: U5, title: 'Class loading: how a .class file becomes a live class',
    summary: 'Classes load on first use: load, link, then run static blocks once. Parent loaders are asked first.',
    why: 'The JVM does not read all your classes at startup. That would be slow for apps with thousands of classes. It loads each class when first needed, and knowing when and how explains static block order and two confusing errors.',
    explain: [
      'A class is loaded the first time it is actively used. Active use means: creating an instance, calling a static method, reading or writing a non-constant static field, Class.forName, or initializing a subclass. The class with main is loaded first.',
      'Loading: a class loader finds the .class bytes, on disk or in a JAR, and creates a Class object in memory.',
      'Linking has three steps. Verify checks that the bytecode is safe and well formed. Prepare makes room for static fields and sets them to defaults like 0 and null. Resolve turns names of other classes and methods into direct links, often lazily.',
      'Initialization runs static field assignments and static blocks, top to bottom. It happens exactly once per class, and the JVM makes it thread safe. A static final constant like int LIMIT = 10 is copied into callers at compile time, so reading it does not trigger initialization.',
      'There are three built-in loaders. Bootstrap loads core classes like java.lang.String and shows up as null. Platform loads other JDK modules like java.sql. Application, also called system, loads your classpath.',
      'Parent delegation: a loader first asks its parent to load the class. Only if the parent cannot find it does the child try. So nobody can replace java.lang.String with a fake from the classpath.',
      'ClassNotFoundException is a checked exception from loading by name at run time, like Class.forName("x"). NoClassDefFoundError is an Error: the class existed at compile time but is missing at run time. It also appears when the class\'s static initializer failed earlier.',
    ],
    terms: [
      ['Class loader', 'A JVM object that finds .class bytes and turns them into a Class in memory.'],
      ['Linking', 'Verify, prepare and resolve: making a loaded class ready to run.'],
      ['Initialization', 'Running static assignments and static blocks, once.'],
      ['Static block', 'static { ... } code inside a class that runs when the class is initialized.'],
      ['Parent delegation', 'A loader asks its parent first and only loads itself if the parent cannot.'],
      ['Compile-time constant', 'A static final primitive or String set to a fixed value. javac copies it into callers.'],
    ],
    analogy: 'A library with three desks. You ask the local desk (application loader) for a book. It first asks the city desk (platform), which first asks the national archive (bootstrap). Only if the higher desks lack it does your local desk fetch it. Before lending, staff check the book (verify), make a shelf slot (prepare) and stamp it once (initialization).',
    scenes: [
      { line: 12, title: 'Only Main is loaded', caption: 'main is running. Config has not been touched, so it is not initialized yet.', zones: [
        { label: 'JVM memory', boxes: [{ id: 'main', text: 'Main: initialized', tone: 'active' }, { id: 'cfg', text: 'Config: not yet', tone: 'muted' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: 'main starts', tone: 'new' }] },
      ] },
      { line: 13, title: 'Constants do not trigger loading', caption: 'LIMIT is a compile-time constant. javac already wrote 10 into Main, so Config stays untouched.', zones: [
        { label: 'Main bytecode', boxes: [{ id: 'inl', text: 'print "LIMIT = " + 10 (inlined)', tone: 'active' }] },
        { label: 'JVM memory', boxes: [{ id: 'cfg', text: 'Config: still not initialized', tone: 'muted' }] },
      ] },
      { line: 14, title: 'First active use: load, link, init', caption: 'Reading loadedAt needs Config. The JVM loads it, links it, then runs the static block once.', zones: [
        { label: 'Steps', boxes: [{ id: 'l', text: '1. Load Config.class bytes', to: 'v' }, { id: 'v', text: '2. Verify + prepare (loadedAt=0)', to: 'i' }, { id: 'i', text: '3. Init: static block, loadedAt=42', tone: 'active' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: 'Config static block runs', tone: 'new' }] },
      ] },
      { line: 15, title: 'Static block never reruns', caption: 'Config is already initialized. The second read just returns 42.', zones: [
        { label: 'JVM memory', boxes: [{ id: 'cfg', text: 'Config: initialized, loadedAt=42', tone: 'active' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: 'again = 42', tone: 'new' }] },
      ] },
      { line: 18, title: 'Loader hierarchy and delegation', caption: 'Each loader asks its parent first. String comes from bootstrap, which Java shows as null.', zones: [
        { label: 'Loaders', boxes: [{ id: 'app', text: 'app (your classpath)', tone: 'active', to: 'plat' }, { id: 'plat', text: 'platform (java.sql, ...)', to: 'boot' }, { id: 'boot', text: 'bootstrap (java.lang) = null', tone: 'new' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: 'app -> platform -> null', tone: 'new' }] },
      ] },
      { line: 20, title: 'Nobody finds it', caption: 'Every loader up the chain fails to find com.example.Missing, so Class.forName throws ClassNotFoundException.', zones: [
        { label: 'Loaders', boxes: [{ id: 'app', text: 'app: not found', tone: 'gone' }, { id: 'plat', text: 'platform: not found', tone: 'gone' }, { id: 'boot', text: 'bootstrap: not found', tone: 'gone' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: 'ClassNotFoundException', tone: 'new' }] },
      ] },
    ],
    code: `public class Main {
    static class Config {
        static final int LIMIT = 10;                   // compile-time constant
        static int loadedAt;
        static {
            System.out.println("Config static block runs");
            loadedAt = 42;
        }
    }

    public static void main(String[] args) {
        System.out.println("main starts");
        System.out.println("LIMIT = " + Config.LIMIT);         // inlined: no init
        System.out.println("loadedAt = " + Config.loadedAt);   // first active use
        System.out.println("again = " + Config.loadedAt);      // static block not rerun
        System.out.println("String loader: " + String.class.getClassLoader());
        ClassLoader app = ClassLoader.getSystemClassLoader();
        System.out.println(app.getName() + " -> " + app.getParent().getName() + " -> " + app.getParent().getParent());
        try {
            Class.forName("com.example.Missing");
        } catch (ClassNotFoundException e) {
            System.out.println("ClassNotFoundException: " + e.getMessage());
        }
    }
}`,
    codeKind: 'runnable',
    output: `main starts
LIMIT = 10
Config static block runs
loadedAt = 42
again = 42
String loader: null
app -> platform -> null
ClassNotFoundException: com.example.Missing`,
    mistakes: [
      ['Expecting all static blocks to run at program start.', 'Each runs when its class is first actively used, and only once.'],
      ['Treating ClassNotFoundException and NoClassDefFoundError as the same.', 'CNFE: loading by name failed. NCDFE: a class known at compile time is missing at run time, or its init failed before.'],
      ['Putting slow or failing work in a static block.', 'A throw there gives ExceptionInInitializerError, then NoClassDefFoundError on every later use. Keep static blocks simple.'],
    ],
    quiz: [
      { prompt: 'Reading Config.LIMIT, where LIMIT is static final int = 10, triggers Config\'s static block?', options: ['Yes, always', 'No, the constant was inlined by javac', 'Only the first time'], answer: 1, why: 'Compile-time constants are copied into the caller. The JVM never needs Config.' },
      { prompt: 'What does String.class.getClassLoader() return?', options: ['The application loader', 'null, meaning the bootstrap loader', 'The platform loader'], answer: 1, why: 'Core classes come from the bootstrap loader, which is shown as null.' },
      { prompt: 'Why does parent delegation exist?', options: ['To load classes faster in parallel', 'So core classes cannot be replaced by look-alikes on the classpath', 'To unload unused classes'], answer: 1, why: 'Parents are asked first, so java.lang.String always comes from bootstrap.' },
      { prompt: 'Which step sets static int fields to 0 before static blocks run?', options: ['Verify', 'Prepare', 'Initialization'], answer: 1, why: 'Prepare allocates static fields with default values. Initialization then sets real values.' },
    ],
    deep: ['jvm'],
  },
  {
    id: 'io-basics', track: 'Java', unit: U5, title: 'Java I/O: bytes, characters, buffers and files',
    summary: 'Streams move bytes, readers move characters. Buffer them, close them with try-with-resources, and use Files for everyday work.',
    why: 'Files and networks only store bytes, but your code wants text and lines. Reading one byte per disk call is painfully slow, and forgetting to close a file leaks it. Java I/O gives layers that fix each of these problems.',
    explain: [
      'A byte stream moves raw bytes: InputStream to read, OutputStream to write. Use them for images, zip files or anything that is not text.',
      'A character stream moves text: Reader and Writer. A character can take several bytes. A charset such as UTF-8 says how characters become bytes, so always choose one on purpose.',
      'Every read on an unbuffered stream can be a call to the operating system, which is slow. BufferedReader reads a big chunk (8 KB by default) into memory once. Then it hands out characters from memory. It also gives readLine().',
      'Open files hold an operating system handle, and there is a limit. try-with-resources closes anything that implements AutoCloseable when the block ends, even after an exception. Resources are closed in reverse order.',
      'For everyday work, use java.nio.file. Path is a file location. Files has helpers: writeString, readString, readAllLines, lines, size, createTempFile and deleteIfExists. Files uses UTF-8 by default.',
      'Serialization turns an object into bytes with ObjectOutputStream, and back with ObjectInputStream. The class must implement Serializable. Reading untrusted serialized data is a known security risk, so modern apps usually prefer JSON.',
    ],
    terms: [
      ['Byte stream', 'InputStream/OutputStream: reads and writes raw bytes.'],
      ['Character stream', 'Reader/Writer: reads and writes text characters.'],
      ['Charset', 'A rule for turning characters into bytes, such as UTF-8.'],
      ['Buffer', 'A block of memory that holds data in bulk to avoid many small, slow calls.'],
      ['try-with-resources', 'try (Resource r = ...) { } closes r automatically at the end of the block.'],
      ['Serialization', 'Turning an object into bytes so it can be saved or sent, and back again.'],
    ],
    analogy: 'Reading a file without a buffer is fetching water one cup at a time from a well. BufferedReader brings a full bucket to your kitchen, and you pour cups from it. try-with-resources is a tap that shuts itself when you walk away. The charset is the language the letters were written in.',
    scenes: [
      { line: 8, title: 'Create a temp file', caption: 'createTempFile makes a new empty file in the system temp folder and returns its Path.', zones: [
        { label: 'Stack (main)', boxes: [{ id: 'v-file', text: 'file', to: 'disk' }] },
        { label: 'Disk', boxes: [{ id: 'disk', text: 'notes...txt (0 bytes)', tone: 'new' }] },
      ] },
      { line: 10, title: 'Text becomes bytes', caption: 'writeString encodes characters with UTF-8. 22 letters plus 2 newlines make 23 bytes.', zones: [
        { label: 'Java', boxes: [{ id: 'txt', text: '"first line\\nsecond line\\n"', to: 'enc' }] },
        { label: 'Charset', boxes: [{ id: 'enc', text: 'UTF-8 encoder', tone: 'active', to: 'disk' }] },
        { label: 'Disk', boxes: [{ id: 'disk', text: '23 bytes: 102 105 114 ...', tone: 'new' }] },
      ] },
      { line: 15, title: 'BufferedReader reads in bulk', caption: 'One disk read fills the buffer. readLine then takes lines from memory, not the disk.', zones: [
        { label: 'Disk', boxes: [{ id: 'disk', text: '23 bytes', to: 'buf' }] },
        { label: 'BufferedReader', boxes: [{ id: 'buf', text: 'buffer (one chunk)', tone: 'active', to: 'line' }] },
        { label: 'Your code', boxes: [{ id: 'line', text: 'readLine(): "first line"', tone: 'new' }] },
      ] },
      { line: 18, title: 'try-with-resources closes it', caption: 'Leaving the block calls reader.close(). The file handle goes back to the operating system.', zones: [
        { label: 'BufferedReader', boxes: [{ id: 'buf', text: 'closed', tone: 'gone' }] },
        { label: 'Operating system', boxes: [{ id: 'fd', text: 'file handle released', tone: 'new' }] },
      ] },
      { line: 24, title: 'Byte stream sees raw bytes', caption: 'InputStream.read() returns one byte as an int. 102 is the code for the letter f.', zones: [
        { label: 'Disk', boxes: [{ id: 'disk', text: '102 105 114 ...', to: 'in' }] },
        { label: 'InputStream', boxes: [{ id: 'in', text: 'read() -> 102', tone: 'active' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: "first byte: 102 = 'f'", tone: 'new' }] },
      ] },
      { line: 28, title: 'finally deletes the file', caption: 'The finally block always runs, so the temp file is removed even if something failed.', zones: [
        { label: 'Disk', boxes: [{ id: 'disk', text: 'notes...txt deleted', tone: 'gone' }] },
        { label: 'Screen', boxes: [{ id: 'out', text: 'deleted: true', tone: 'new' }] },
      ] },
    ],
    code: `import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.List;

public class Main {
    public static void main(String[] args) throws IOException {
        Path file = Files.createTempFile("notes", ".txt");
        try {
            Files.writeString(file, "first line\\nsecond line\\n");      // text -> UTF-8 bytes
            System.out.println("bytes on disk: " + Files.size(file));

            try (BufferedReader reader = Files.newBufferedReader(file, StandardCharsets.UTF_8)) {
                String line;
                while ((line = reader.readLine()) != null) {
                    System.out.println("read: " + line);
                }
            }                                                            // reader closed here

            List<String> lines = Files.readAllLines(file);
            System.out.println("lines: " + lines.size());

            try (InputStream in = Files.newInputStream(file)) {
                int b = in.read();                                       // one raw byte
                System.out.println("first byte: " + b + " = '" + (char) b + "'");
            }
        } finally {
            Files.deleteIfExists(file);
            System.out.println("deleted: " + Files.notExists(file));
        }
    }
}`,
    codeKind: 'runnable',
    output: `bytes on disk: 23
read: first line
read: second line
lines: 2
first byte: 102 = 'f'
deleted: true`,
    mistakes: [
      ['Opening a stream and closing it by hand at the end of the method.', 'An exception skips the close. Use try-with-resources.'],
      ['Reading text with new FileReader(file) and the platform default charset.', 'Pass a charset, or use Files methods, which default to UTF-8.'],
      ['Reading a large file byte by byte with no buffer.', 'Wrap it in BufferedInputStream/BufferedReader, or use Files.lines for big text files.'],
      ['Loading a huge file with readAllLines.', 'It holds every line in memory. Stream it with Files.lines(path) inside try-with-resources.'],
    ],
    quiz: [
      { prompt: 'Which should you use to copy a PNG image?', options: ['Reader/Writer', 'InputStream/OutputStream', 'BufferedReader.readLine'], answer: 1, why: 'An image is raw bytes, not text. Character streams would try to decode it and corrupt it.' },
      { prompt: 'Why is BufferedReader faster than reading one character at a time from FileReader?', options: ['It compresses the file', 'It reads a big chunk at once, so far fewer calls reach the disk', 'It skips the charset'], answer: 1, why: 'Buffering turns many small, slow system calls into a few large ones.' },
      { prompt: 'In try (var r = Files.newBufferedReader(p)) { throw new RuntimeException(); }, is r closed?', options: ['Yes, before the exception leaves the block', 'No, exceptions skip closing', 'Only if you add finally'], answer: 0, why: 'try-with-resources always calls close, even when the block throws.' },
    ],
    deep: ['language'],
  },
];
