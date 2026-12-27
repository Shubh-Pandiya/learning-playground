import type { GridViz, HeapViz, ListViz, SetViz, Tone, TreeViz } from '../engine/types.ts';
import { array, grid, integers, LabInputError, mapping, partsAt, queue, step } from './model.ts';
import type { LabLesson, LabStep } from './model.ts';

function choice(operation: string, options: readonly string[]): string {
  if (!operation) return options[0];
  if (!options.includes(operation)) throw new LabInputError(`Choose ${options.join(', ')}.`);
  return operation;
}

const arrayOps = ['Read', 'Insert', 'Delete'] as const;
const arrays: LabLesson = {
  id: 'arrays',
  title: 'Arrays',
  analogy: 'An array is a row of numbered lockers. You can go straight to locker 3, but making room in the middle means shifting what is already there.',
  detail: 'Read an index, or watch a middle insertion or deletion move the suffix one cell at a time. Indexes start at 0.',
  cost: 'Index access: O(1). This middle insert or delete: O(n) worst case. Insertion assumes there is room for one more item.',
  pattern: 'two-pointers',
  example: '10,20,30,40; 1,99',
  inputLabel: 'Values; index, new value (used only for Insert)',
  operations: arrayOps,
  run(input, operation) {
    const op = choice(operation, arrayOps);
    const [text, command] = partsAt(input);
    const values: (number | string)[] = integers(text);
    const [i, value] = integers(command, 2, 2);
    if (i < 0 || i > values.length || (i === values.length && op !== 'Insert')) {
      throw new LabInputError(`Index must be from 0 to ${values.length - (op === 'Insert' ? 0 : 1)} for ${op.toLowerCase()}.`);
    }
    const frames = [step('Each cell has a fixed index.', array('Array', values))];
    if (op === 'Read') {
      frames.push(step(`Go straight to index ${i}; it holds ${values[i]}.`, array('Array', values, { index: i }, { [i]: 'good' })));
    } else if (op === 'Insert') {
      values.push('—');
      frames.push(step('Open one empty cell at the end.', array('Array', values, { gap: values.length - 1 })));
      for (let j = values.length - 1; j > i; j--) {
        values[j] = values[j - 1];
        values[j - 1] = '—';
        frames.push(step(`Move ${values[j]} from ${j - 1} to ${j}; the gap moves left.`, array('Array', values, { gap: j - 1 }, { [j]: 'active' })));
      }
      values[i] = value;
      frames.push(step(`Write ${value} at index ${i}.`, array('Array', values, { inserted: i }, { [i]: 'good' })));
    } else {
      const removed = values[i];
      values[i] = '—';
      frames.push(step(`Remove ${removed} from index ${i}.`, array('Array', values, { gap: i })));
      for (let j = i + 1; j < values.length; j++) {
        values[j - 1] = values[j];
        values[j] = '—';
        frames.push(step(`Move ${values[j - 1]} from ${j} to ${j - 1}; the gap moves right.`, array('Array', values, { gap: j }, { [j - 1]: 'active' })));
      }
      values.pop();
      frames.push(step('Drop the empty last cell.', array('Array', values)));
    }
    return frames;
  },
};

const strings: LabLesson = {
  id: 'strings',
  title: 'Strings',
  analogy: 'Think of a printed word: to reverse it, read the letters from the end and write them on a fresh strip of paper.',
  detail: 'Reverse a string without changing the original. Each diagram cell is one Unicode code point, which is not always a whole visible character (for example, a letter plus a combining accent).',
  cost: 'O(n) time and O(n) extra space for the code points and output.',
  pattern: 'two-pointers',
  example: 'CODE',
  inputLabel: 'Text, 1–12 Unicode code points',
  run(input) {
    const chars = Array.from(input);
    if (!chars.length || chars.length > 12 || !input.trim() || /[\r\n\t]/.test(input)) {
      throw new LabInputError('Enter 1 to 12 Unicode code points on one line, with at least one non-space character and no tabs.');
    }
    const display = (c: string) => c === ' ' ? '␠' : c;
    const result: string[] = [];
    const snapshot = (note: string, r?: number) => step(note,
      array('Original', chars.map(display), r === undefined ? {} : { read: r }),
      array('Reversed', result.map(display), r === undefined ? {} : { write: result.length - 1 }));
    const frames = [snapshot('The original string stays unchanged.')];
    for (let i = chars.length - 1; i >= 0; i--) {
      result.push(chars[i]);
      frames.push(snapshot(`Read ${JSON.stringify(chars[i])} at index ${i} and append it to the new string.`, i));
    }
    frames.push(snapshot(`Reversed text: ${JSON.stringify(result.join(''))}.`));
    return frames;
  },
};

const hashOps = ['Add', 'Search', 'Delete'] as const;

function hashLesson(isMap: boolean): LabLesson {
  type Entry = [number, number];
  return {
    id: isMap ? 'hash-map' : 'hash-set',
    title: isMap ? 'Hash maps' : 'Hash sets',
    analogy: isMap ? 'An address book points from a name to a number. If two names share a drawer, read their labels to find the right one.' : 'A guest list asks only whether a name is present. Several guests may share a drawer, but each gets just one entry.',
    detail: 'The toy hash sends each integer key to one of four buckets using the non-negative remainder. Different keys can share a bucket (a collision); compare the keys in that chain.',
    cost: 'With a good hash and resizing to keep buckets short, search and delete are expected O(1), and insertion is expected amortized O(1). A long chain takes O(n); this fixed four-bucket demo does not resize.',
    pattern: 'hashing',
    example: isMap ? '1:10,5:50,2:20; 9:90' : '1,5,2; 9',
    inputLabel: isMap ? 'Up to 6 key:value entries; key (or key:value for Add; key alone uses value 0)' : 'Up to 6 keys; key for the chosen operation',
    operations: hashOps,
    run(input, operation) {
      const op = choice(operation, hashOps);
      const [text, query] = partsAt(input);
      function entry(token: string, optionalValue = false): Entry {
        const pair = token.split(':').map((part) => part.trim());
        if ((isMap && !optionalValue && pair.length !== 2) || pair.length > 2 || (!isMap && pair.length !== 1)) {
          throw new LabInputError(isMap ? 'Use key:value for map entries.' : 'Use one integer per set key.');
        }
        return [integers(pair[0], 1, 1)[0], pair.length === 2 ? integers(pair[1], 1, 1)[0] : 0];
      }
      const initial = isMap ? text.split(',').map((token) => entry(token)) : integers(text, 1, 6).map((key): Entry => [key, 0]);
      if (initial.length > 6) throw new LabInputError('Enter at most 6 initial entries.');
      const target = entry(query, true);
      const buckets: Entry[][] = [[], [], [], []];
      const snapshot = (note: string, bucket?: number, selected?: number) => {
        const width = Math.max(1, ...buckets.map((entries) => entries.length));
        const bucketViz: GridViz = {
          kind: 'grid', name: 'Hash buckets · chains', rowLabels: buckets.map((_, i) => `Bucket ${i}`),
          cells: buckets.map((entries) => Array.from({ length: width }, (_, i) => {
            const pair = entries[i];
            return pair ? (isMap ? `${pair[0]}:${pair[1]}` : String(pair[0])) : '—';
          })),
          pointers: bucket === undefined ? {} : { bucket: [bucket, selected ?? 0] },
          tones: bucket === undefined ? {} : { [`${bucket},${selected ?? 0}`]: 'active' },
        };
        const entries = buckets.flat();
        const activeKey = bucket === undefined || selected === undefined ? undefined : buckets[bucket][selected]?.[0];
        const setViz: SetViz = {
          kind: 'set', name: 'Set contents', items: entries.map(([key]) => String(key)),
          tones: activeKey === undefined ? {} : { [activeKey]: 'active' },
        };
        return step(note, bucketViz, isMap ? mapping('Map contents', entries, activeKey) : setViz);
      };
      const frames = [snapshot('Start with four empty buckets.')];
      function apply(pair: Entry, action: string) {
        const [key, value] = pair;
        const hash = ((key % 4) + 4) % 4;
        const chain = buckets[hash];
        frames.push(snapshot(`Hash ${key} to bucket ${hash}; other buckets are not searched.`, hash));
        let i = 0;
        for (; i < chain.length; i++) {
          if (chain[i][0] === key) {
            frames.push(snapshot(`Key ${key} matches this entry.`, hash, i));
            break;
          }
          frames.push(snapshot(`Collision: ${chain[i][0]} shares this bucket but is not ${key}. Check the next link.`, hash, i));
        }
        if (action === 'Add') {
          const exists = i < chain.length;
          if (!exists) chain.push(pair);
          else if (isMap) chain[i] = pair;
          frames.push(snapshot(isMap
            ? `${exists ? 'Update' : 'Store'} key ${key} with value ${value}.`
            : exists ? `${key} is already present; keep one copy.` : `Add ${key} to the chain.`, hash, i));
        } else if (i === chain.length) {
          frames.push(snapshot(`End of the chain: ${key} is not present.`, hash));
        } else if (action === 'Delete') {
          chain.splice(i, 1);
          frames.push(snapshot(`Remove key ${key} and keep the other entries in the chain.`, hash));
        } else {
          frames.push(snapshot(isMap ? `Found ${key}: its value is ${chain[i][1]}.` : `Found ${key}: it belongs to the set.`, hash, i));
        }
      }
      for (const pair of initial) apply(pair, 'Add');
      apply(target, op);
      return frames;
    },
  };
}

function listDiagram(
  name: string, nodes: ListViz['nodes'], pointers: ListViz['pointers'], tones: ListViz['tones'] = {},
): ListViz {
  return { kind: 'list', name, nodes: nodes.map((node) => ({ ...node })), pointers: { ...pointers }, tones: { ...tones } };
}

function linkedNodes(values: number[]): ListViz['nodes'] {
  return values.map((value, i) => ({ id: String(i), label: String(value), next: i + 1 < values.length ? String(i + 1) : null }));
}

const listOps = ['Delete', 'Search', 'Prepend'] as const;
const linkedList: LabLesson = {
  id: 'linked-list',
  title: 'Singly linked lists',
  analogy: 'A scavenger hunt clue tells you where the next clue is. To skip a clue, change the previous clue to point past it.',
  detail: 'Follow next links from the head to find the first matching value. Delete by bypassing that node, including changing the head when necessary, or prepend a new head.',
  cost: 'Search and delete by value: O(n) time. Prepend or bypass a node given its predecessor: O(1) time. Each node stores one next link.',
  pattern: 'linked-list',
  example: '3,7,7,9; 7',
  inputLabel: 'List values; target value (or new head for Prepend)',
  operations: listOps,
  run(input, operation) {
    const op = choice(operation, listOps);
    const [text, targetText] = partsAt(input);
    const nodes = linkedNodes(integers(text));
    const [target] = integers(targetText, 1, 1);
    let head: string | null = nodes[0].id;
    const snapshot = (note: string, current?: string | null, prev?: string | null, tone: Tone = 'active') =>
      step(note, listDiagram('List', nodes, { head, ...(current === undefined ? {} : { current }), ...(prev === undefined ? {} : { prev }) },
        current === undefined || current === null ? {} : { [current]: tone }));
    const frames = [snapshot('The head is the entry point. Follow each arrow to the next node.')];
    if (op === 'Prepend') {
      nodes.unshift({ id: 'new', label: String(target), next: head });
      frames.push(snapshot(`Point the new node ${target} at the old head.`, 'new'));
      head = 'new';
      frames.push(snapshot('Move the head to the new node.', head, undefined, 'good'));
      return frames;
    }
    const byId = new Map(nodes.map((node) => [node.id, node]));
    let prev: string | null = null;
    let current: string | null = head;
    while (current !== null) {
      const node: ListViz['nodes'][number] = byId.get(current)!;
      if (Number(node.label) === target) {
        frames.push(snapshot(`Found the first ${target}.`, current, prev, 'good'));
        if (op === 'Delete') {
          if (prev === null) head = node.next;
          else byId.get(prev)!.next = node.next;
          nodes.splice(nodes.indexOf(node), 1);
          frames.push(snapshot(prev === null ? 'Move the head to the removed node’s successor.' :
            'Link the predecessor directly to the removed node’s successor.', node.next, prev));
        }
        return frames;
      }
      frames.push(snapshot(`${node.label} is not ${target}; follow its next link.`, current, prev));
      prev = current;
      current = node.next;
    }
    frames.push(snapshot(`Reached the end without finding ${target}.`, null, prev));
    return frames;
  },
};

const stackOps = ['Push', 'Pop', 'Peek'] as const;
const dequeOps = ['Enqueue', 'Dequeue', 'Push front', 'Pop back'] as const;

function endLesson(stack: boolean): LabLesson {
  const operations = stack ? stackOps : dequeOps;
  return {
    id: stack ? 'stack' : 'queue-deque',
    title: stack ? 'Stacks' : 'Queues and deques',
    analogy: stack ? 'With a pile of plates, the last plate put on top is the first one you take off.' : 'A checkout line serves the first person who arrived. A deque is a line with doors at both ends.',
    detail: stack ? 'Push adds to the top, pop removes from the top, and peek reads it without removing anything.' : 'A queue adds at the back and removes at the front. A deque additionally supports adding at the front and removing from the back.',
    cost: stack ? 'Peek and pop are O(1); push is amortized O(1) with a resizable array.' : 'A circular buffer provides O(1) removal at either end and amortized O(1) insertion if it can grow. These diagrams show logical order, not the circular buffer layout.',
    pattern: stack ? 'stack' : 'tree-bfs',
    example: '4,7,9; 2',
    inputLabel: stack ? 'Values, bottom to top; new value for Push' : 'Values, front to back; new value for Enqueue or Push front',
    operations,
    run(input, operation) {
      const op = choice(operation, operations);
      const [text, extra] = partsAt(input);
      const items = integers(text);
      const [value] = integers(extra, 1, 1);
      const title = stack ? 'Stack' : 'Queue / deque';
      const snapshot = (note: string, active = -1) => step(note, queue(title, items, stack ? 'stack' : 'queue', active));
      const frames = [snapshot(stack ? 'Only the top is available.' : 'The front is on the left; the back is on the right.')];
      const front = op === 'Dequeue' || op === 'Push front';
      const end = front ? 'front' : stack ? 'top' : 'back';
      const index = front ? 0 : items.length - 1;
      if (op === 'Push' || op === 'Enqueue' || op === 'Push front') {
        if (front) items.unshift(value);
        else items.push(value);
        frames.push(snapshot(`Add ${value} at the ${end}.`, front ? 0 : items.length - 1));
      } else {
        frames.push(snapshot(`The ${end} item is ${items[index]}.`, index));
        if (op !== 'Peek') {
          const removed = front ? items.shift() : items.pop();
          frames.push(snapshot(`Remove ${removed} from the ${end}.`));
        }
      }
      return frames;
    },
  };
}

const minHeap: LabLesson = {
  id: 'heap',
  title: 'Heaps and priority queues',
  analogy: 'A repair crew tackles the most urgent job first, not necessarily the one that arrived first. Here, a smaller number means higher priority.',
  detail: 'Build a min-heap by inserting each value, then remove the minimum. Only parents must be no larger than their children; the array itself need not be sorted.',
  cost: 'Peek: O(1). Each insert and extract-min: O(log n). This repeated-insert build costs O(n log n) worst case; bottom-up heapify can build in O(n).',
  pattern: 'heap',
  example: '7,3,5,1,4,2',
  inputLabel: 'Priorities, in arrival order',
  run(input) {
    const values = integers(input);
    const heap: number[] = [];
    const snapshot = (note: string, a?: number, b?: number) => {
      const tones: HeapViz['tones'] = {};
      if (a !== undefined) tones[a] = 'active';
      if (b !== undefined) tones[b] = 'warn';
      const diagram: HeapViz = { kind: 'heap', name: 'Min-heap', values: heap.map(String), tones };
      return step(note, diagram);
    };
    const frames = [snapshot('Start with an empty priority queue.')];
    for (const value of values) {
      let i = heap.push(value) - 1;
      frames.push(snapshot(`Append ${value} at the next open position.`, i));
      while (i > 0) {
        const parent = Math.floor((i - 1) / 2);
        if (heap[parent] <= heap[i]) {
          frames.push(snapshot(`${heap[parent]} is no larger than ${heap[i]}; stop bubbling up.`, i, parent));
          break;
        }
        const larger = heap[parent];
        [heap[i], heap[parent]] = [heap[parent], heap[i]];
        frames.push(snapshot(`Swap ${value} with the larger parent ${larger}.`, parent, i));
        i = parent;
      }
    }
    const min = heap[0];
    frames.push(snapshot(`${min} is the minimum because it is at the root.`, 0));
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      frames.push(snapshot(`Remove ${min}; move the last value ${last} to the root.`, 0));
      let i = 0;
      while (2 * i + 1 < heap.length) {
        const left = 2 * i + 1;
        const right = left + 1;
        const child = right < heap.length && heap[right] < heap[left] ? right : left;
        if (heap[i] <= heap[child]) {
          frames.push(snapshot(`${heap[i]} is no larger than its smallest child ${heap[child]}; stop sinking.`, i, child));
          break;
        }
        const smaller = heap[child];
        [heap[i], heap[child]] = [heap[child], heap[i]];
        frames.push(snapshot(`Swap ${last} with its smaller child ${smaller}.`, child, i));
        i = child;
      }
    }
    frames.push(snapshot(`Extracted ${min}. The remaining values satisfy the heap rule.`));
    return frames;
  },
};

function range(values: number[], text: string): [number, number] {
  const [left, right] = integers(text, 2, 2);
  if (left < 0 || right < left || right >= values.length) {
    throw new LabInputError(`Use a range with 0 ≤ left ≤ right ≤ ${values.length - 1}.`);
  }
  return [left, right];
}

function updateAndRange(input: string) {
  const pieces = input.split(';').map((part) => part.trim());
  if (pieces.length !== 3 || !pieces.every(Boolean)) {
    throw new LabInputError('Use values; index,new value; left,right (three parts separated by semicolons).');
  }
  const values = integers(pieces[0]);
  const [index, value] = integers(pieces[1], 2, 2);
  if (index < 0 || index >= values.length) throw new LabInputError(`Update index must be from 0 to ${values.length - 1}.`);
  const [left, right] = range(values, pieces[2]);
  return { values, index, value, left, right };
}

const rangeInputLabel = 'Values; index,new value; left,right (zero-based, inclusive range)';

const segmentTree: LabLesson = {
  id: 'segment-tree',
  title: 'Segment trees',
  analogy: 'Imagine tallying sales by shop, by neighborhood, and for the whole city. A sale changes only its shop and the totals above it.',
  detail: 'Build a tree of sums for nested ranges, replace a value, then sum an inclusive range using the largest fully covered nodes.',
  cost: 'Build: O(n) time and space. A point update or range-sum query: O(log n) time and O(log n) recursive stack space.',
  pattern: 'prefix-sum',
  example: '2,1,4,3,5; 2,8; 1,3',
  inputLabel: rangeInputLabel,
  run(input) {
    const { values, index, value, left, right } = updateAndRange(input);
    interface Segment { id: string; l: number; r: number; sum: number | null; children: Segment[] }
    const segments: Segment[] = [];
    function make(l: number, r: number): Segment {
      const node: Segment = { id: `${l}-${r}`, l, r, sum: null, children: [] };
      segments.push(node);
      if (l !== r) {
        const mid = Math.floor((l + r) / 2);
        node.children = [make(l, mid), make(mid + 1, r)];
      }
      return node;
    }
    const root = make(0, values.length - 1);
    const snapshot = (note: string, node?: Segment, tone: Tone = 'active', querying = false, total?: number) => {
      const tree: TreeViz = {
        kind: 'tree', name: 'Segment tree · sum per range', root: root.id, binary: true,
        nodes: segments.map(({ id, sum, children }) => ({ id, label: sum === null ? '—' : String(sum), children: children.map((child) => child.id) })),
        badges: Object.fromEntries(segments.map(({ id, l, r }) => [id, l === r ? `${l}` : `${l}–${r}`])),
        pointers: {}, tones: node ? { [node.id]: tone } : {},
      };
      return step(note, array('Values', values, querying ? { left, right } : {}, {}, querying ? [left, right] : null),
        tree, ...(total === undefined ? [] : [array('Sum so far', [total])]));
    };
    const frames = [snapshot('Split each range in half until a leaf covers one index.')];
    function build(node: Segment): number {
      node.sum = node.children.length ? build(node.children[0]) + build(node.children[1]) : values[node.l];
      frames.push(snapshot(node.children.length
        ? `Add the two child sums for range [${node.l}, ${node.r}]: ${node.sum}.`
        : `Leaf ${node.l} stores ${node.sum}.`, node));
      return node.sum;
    }
    build(root);
    frames.push(snapshot(`Replace index ${index}: ${values[index]} → ${value}. Follow the ranges that contain that index.`));
    values[index] = value;
    function update(node: Segment) {
      if (node.children.length) {
        const [a, b] = node.children;
        frames.push(snapshot(`Range [${node.l}, ${node.r}] contains index ${index}. Descend into the child that contains it.`, node));
        update(index <= a.r ? a : b);
        node.sum = a.sum! + b.sum!;
        frames.push(snapshot(`Refresh the sum for [${node.l}, ${node.r}]: ${node.sum}.`, node, 'good'));
      } else {
        node.sum = value;
        frames.push(snapshot(`Set leaf ${index} to ${value}.`, node, 'good'));
      }
    }
    update(root);
    let total = 0;
    frames.push(snapshot(`Find the sum for [${left}, ${right}] with no overlap between the pieces we add.`, undefined, 'active', true, total));
    function query(node: Segment) {
      const label = `[${node.l}, ${node.r}]`;
      if (node.r < left || node.l > right) {
        frames.push(snapshot(`Skip ${label}; it is outside the query.`, node, 'muted', true, total));
      } else if (left <= node.l && node.r <= right) {
        total += node.sum!;
        frames.push(snapshot(`Use the whole ${label} sum of ${node.sum}; there is no need to inspect its children.`, node, 'good', true, total));
      } else {
        frames.push(snapshot(`${label} overlaps partly; inspect both children.`, node, 'active', true, total));
        for (const child of node.children) query(child);
      }
    }
    query(root);
    frames.push(snapshot(`Range [${left}, ${right}] sums to ${total} after the update.`, undefined, 'active', true, total));
    return frames;
  },
};

const fenwickTree: LabLesson = {
  id: 'fenwick-tree',
  title: 'Fenwick trees',
  analogy: 'Think of a cashier keeping totals for different-sized bundles of receipts. To total the first few receipts, gather the right bundles from right to left.',
  detail: 'A Fenwick tree (binary indexed tree) stores partial sums in an array. Its 1-based cell i covers a block ending at i of length i & -i, the value of its lowest set bit. Add that length to reach the next block affected by an update; subtract it to walk a prefix.',
  cost: 'Linear build and storage: O(n). A point update or prefix/range sum: O(log n) time and O(1) extra working space.',
  pattern: 'prefix-sum',
  example: '2,1,4,3,5; 2,8; 1,3',
  inputLabel: rangeInputLabel,
  run(input) {
    const { values, index, value, left, right } = updateAndRange(input);
    const bit = Array<number>(values.length + 1).fill(0);
    const lowBit = (i: number) => i & -i;
    const snapshot = (note: string, cell?: number, next?: number, result?: number) => {
      const pointers: Record<string, number> = {};
      if (cell !== undefined && cell > 0) pointers.cell = cell;
      if (next !== undefined && next > 0 && next < bit.length) pointers.next = next;
      return step(note, array('Values · zero-based', values, {}, {}, cell ? [cell - lowBit(cell), cell - 1] : null),
        array('Fenwick cells · 1-based', ['—', ...bit.slice(1)], pointers),
        ...(result === undefined ? [] : [array('Sum', [result])]));
    };
    const frames = [snapshot('Cell 0 is unused. The highlighted span in Values shows the current cell’s block.')];
    for (let i = 1; i < bit.length; i++) {
      bit[i] += values[i - 1];
      const parent = i + lowBit(i);
      frames.push(snapshot(`Add value ${values[i - 1]} to cell ${i}, completing its block sum of ${bit[i]}.`, i));
      if (parent < bit.length) {
        bit[parent] += bit[i];
        frames.push(snapshot(`Pass that block sum to cell ${parent}, which covers a larger block.`, i, parent));
      }
    }
    const delta = value - values[index];
    values[index] = value;
    frames.push(snapshot(`Set index ${index} to ${value}; each covering cell changes by ${delta}.`, index + 1));
    for (let i = index + 1; i < bit.length; i += lowBit(i)) {
      bit[i] += delta;
      frames.push(snapshot(`Cell ${i} becomes ${bit[i]}. Its block length is ${lowBit(i)}, so the next candidate is ${i + lowBit(i)}.`, i, i + lowBit(i)));
    }
    function prefix(count: number): number {
      let sum = 0;
      frames.push(snapshot(`Compute the total of the first ${count} values.`, undefined, undefined, sum));
      for (let i = count; i > 0; i -= lowBit(i)) {
        sum += bit[i];
        frames.push(snapshot(`Take cell ${i} (${bit[i]}); skip its ${lowBit(i)} values to reach ${i - lowBit(i)}.`, i, i - lowBit(i), sum));
      }
      return sum;
    }
    const end = prefix(right + 1);
    const before = prefix(left);
    frames.push(snapshot(`Range [${left}, ${right}]: subtract the prefix before the range, ${end} − ${before} = ${end - before}.`, undefined, undefined, end - before));
    return frames;
  },
};

const matrix: LabLesson = {
  id: 'matrix',
  title: 'Matrices',
  analogy: 'A spreadsheet has both rows and columns. Transposing it turns every row into a column, like switching which side of a seating plan you read from.',
  detail: 'Copy each cell at (row, column) to (column, row). A rectangular matrix swaps its dimensions when transposed; this is a transpose, not a rotation.',
  cost: 'An r × c matrix takes O(r × c) time to transpose and O(r × c) space for the new matrix.',
  pattern: 'matrix',
  example: '1,2,3; 4,5,6',
  inputLabel: '1–4 rows separated by semicolons; 1–5 comma-separated integers per row',
  run(input) {
    const rows = input.split(';');
    if (rows.length > 4) throw new LabInputError('Enter at most 4 matrix rows.');
    const source = rows.map((row) => integers(row, 1, 5));
    const width = source[0].length;
    if (source.some((row) => row.length !== width)) throw new LabInputError('Each matrix row must have the same number of columns.');
    const target = Array.from({ length: width }, () => Array<number | string>(source.length).fill('—'));
    const snapshot = (note: string, row?: number, col?: number) => step(note,
      grid('Original', source, row === undefined || col === undefined ? undefined : [row, col]),
      grid('Transpose', target, row === undefined || col === undefined ? undefined : [col, row]));
    const frames = [snapshot(`The ${source.length} × ${width} input becomes a ${width} × ${source.length} output.`)];
    for (let r = 0; r < source.length; r++) {
      for (let c = 0; c < width; c++) {
        target[c][r] = source[r][c];
        frames.push(snapshot(`Copy ${source[r][c]} from (${r}, ${c}) to (${c}, ${r}).`, r, c));
      }
    }
    frames.push(snapshot('The original rows are now columns.'));
    return frames;
  },
};

export const sequenceStructures: LabLesson[] = [
  arrays, strings, hashLesson(true), hashLesson(false), linkedList, endLesson(true), endLesson(false),
  minHeap, segmentTree, fenwickTree, matrix,
];

const sortOps = ['Insertion sort', 'Merge sort', 'Quicksort'] as const;
const sorting: LabLesson = {
  id: 'sorting',
  title: 'Sorting',
  analogy: 'Organize a deck by inserting cards into a sorted hand, merging sorted piles, or splitting cards into groups around a chosen card.',
  detail: 'Compare stable insertion sort and merge sort (equal items keep their relative order) with in-place partitioning in quicksort, which need not be stable.',
  cost: 'Insertion: O(n) best, O(n²) worst, O(1) extra space. Merge: O(n log n) time, O(n) extra space. This last-pivot quicksort: O(n log n) average time on random input, O(n²) worst (including all-equal input), and O(log n) average / O(n) worst stack space.',
  pattern: 'two-pointers',
  example: '5,2,4,2,1',
  inputLabel: 'Values to sort in ascending order',
  operations: sortOps,
  run(input, operation) {
    const op = choice(operation, sortOps);
    const values = integers(input);
    const swap = (a: number, b: number) => { [values[a], values[b]] = [values[b], values[a]]; };
    const frames: LabStep[] = [step('Start with the original, unsorted values.', array('Values', values))];

    if (op === 'Insertion sort') {
      for (let i = 1; i < values.length; i++) {
        frames.push(step(`Insert ${values[i]} into the sorted prefix on the left.`, array('Values', values, { moving: i }, {}, [0, i - 1])));
        let j = i;
        while (j > 0) {
          frames.push(step(`Compare ${values[j - 1]} and ${values[j]}. Only swap if the left value is larger.`,
            array('Values', values, { left: j - 1, moving: j })));
          if (values[j - 1] <= values[j]) break;
          swap(j - 1, j);
          j--;
          frames.push(step(`The moving value ${values[j]} steps one place left.`, array('Values', values, { moving: j }, {}, [0, i])));
        }
        frames.push(step(`The prefix through index ${i} is sorted.`, array('Values', values, {}, {}, [0, i])));
      }
    } else if (op === 'Merge sort') {
      function sort(l: number, r: number) {
        if (l === r) return;
        const m = Math.floor((l + r) / 2);
        frames.push(step(`Split [${l}, ${r}] between ${m} and ${m + 1}.`, array('Values', values, { split: m }, {}, [l, r])));
        sort(l, m);
        sort(m + 1, r);
        const left = values.slice(l, m + 1);
        const right = values.slice(m + 1, r + 1);
        let a = 0, b = 0;
        for (let out = l; out <= r; out++) {
          const oldA = a, oldB = b;
          const takeLeft = b === right.length || (a < left.length && left[a] <= right[b]);
          const note = a === left.length ? 'The left pile is empty.' : b === right.length ? 'The right pile is empty.' :
            `Compare ${left[a]} from the left and ${right[b]} from the right${left[a] === right[b] ? ' (ties go left)' : ''}.`;
          values[out] = takeLeft ? left[a++] : right[b++];
          frames.push(step(`${note} Write ${values[out]} from the ${takeLeft ? 'left' : 'right'} pile at index ${out}.`,
            array('Left pile', left, oldA < left.length ? { next: oldA } : {}),
            array('Right pile', right, oldB < right.length ? { next: oldB } : {}),
            array('Values', values, { written: out }, { [out]: 'good' }, [l, out])));
        }
      }
      sort(0, values.length - 1);
    } else {
      function sort(l: number, r: number) {
        if (l >= r) return;
        const pivot = values[r];
        let boundary = l;
        frames.push(step(`Choose the last value ${pivot} as the pivot for [${l}, ${r}].`,
          array('Values', values, { pivot: r, boundary }, {}, [l, r])));
        for (let scan = l; scan < r; scan++) {
          const value = values[scan];
          const smaller = value < pivot;
          const action = !smaller ? 'Leave it on the not-smaller side.' :
            scan === boundary ? 'It is already at the boundary; extend the smaller side.' : `Swap it into index ${boundary}; extend the smaller side.`;
          if (smaller) swap(scan, boundary++);
          frames.push(step(`${value} ${smaller ? 'is' : 'is not'} smaller than ${pivot}. ${action}`,
            array('Values', values, { scanned: scan, pivot: r, boundary }, {}, [l, r])));
        }
        swap(boundary, r);
        frames.push(step(`Put ${pivot} at its final index ${boundary}. Continue on the two sides.`,
          array('Values', values, { pivot: boundary }, { [boundary]: 'good' }, [l, r])));
        sort(l, boundary - 1);
        sort(boundary + 1, r);
      }
      sort(0, values.length - 1);
    }
    frames.push(step('The values are in ascending order.', array('Sorted', values)));
    return frames;
  },
};

function sortedInput(input: string): [number[], number] {
  const [text, query] = partsAt(input);
  const values = integers(text);
  if (values.some((value, i) => i > 0 && value < values[i - 1])) {
    throw new LabInputError('Enter values in nondecreasing order (smallest to largest).');
  }
  return [values, integers(query, 1, 1, -198, 198)[0]];
}

const binarySearch: LabLesson = {
  id: 'binary-search',
  title: 'Binary search',
  analogy: 'Open a dictionary near the middle. If the word comes later, you never need to open the earlier half again.',
  detail: 'Look for any occurrence of the target in a sorted array. Compare with the middle of the active range, then shrink that range until you find a match or run out of candidates.',
  cost: 'O(log n) time and O(1) extra space for the iterative search, assuming the input is already sorted. This lab also validates the input once.',
  pattern: 'binary-search',
  example: '1,3,5,7,9,12,15; 12',
  inputLabel: 'Sorted values; target',
  run(input) {
    const [values, target] = sortedInput(input);
    let lo = 0, hi = values.length - 1;
    const frames = [step(`Search for ${target}. Every index starts as a candidate.`, array('Sorted values', values, { lo, hi }, {}, [lo, hi]))];
    while (lo <= hi) {
      const mid = lo + Math.floor((hi - lo) / 2);
      const value = values[mid];
      const diagram = array('Sorted values', values, { lo, mid, hi }, { [mid]: value === target ? 'good' : 'active' }, [lo, hi]);
      if (value === target) {
        frames.push(step(`Found ${target} at index ${mid}.`, diagram));
        return frames;
      }
      const goRight = value < target;
      frames.push({
        ...step(`Compare the middle value ${value} at index ${mid} with target ${target}.`, diagram),
        prediction: {
          question: `Which bound moves after comparing ${value} with ${target}?`,
          options: [`The lower bound moves to ${mid + 1}`, `The upper bound moves to ${mid - 1}`],
          answer: goRight ? 0 : 1,
          why: goRight ? `${value} and all values to its left are too small.` : `${value} and all values to its right are too large.`,
        },
      });
      if (goRight) lo = mid + 1;
      else hi = mid - 1;
      if (lo <= hi) {
        frames.push(step(goRight ? 'Discard the middle and everything to its left.' : 'Discard the middle and everything to its right.',
          array('Sorted values', values, { lo, hi }, {}, [lo, hi])));
      }
    }
    frames.push(step(`The candidate range is empty. ${target} is not present.`, array('Sorted values', values)));
    return frames;
  },
};

const twoPointers: LabLesson = {
  id: 'two-pointers',
  title: 'Two pointers',
  analogy: 'Two people stand at opposite ends of a line sorted by height. If their combined height is too small, replacing the shorter person with someone farther in is the only useful move.',
  detail: 'Find two distinct positions in a sorted array whose values sum to the target. Move the left pointer when the sum is too small and the right pointer when it is too big.',
  cost: 'O(n) time and O(1) extra space with sorted input. Sorting an unsorted input would be a separate cost.',
  pattern: 'two-pointers',
  example: '1,2,4,6,9; 10',
  inputLabel: 'Sorted values; target sum',
  run(input) {
    const [values, target] = sortedInput(input);
    let left = 0, right = values.length - 1;
    const frames = [step(`Find two distinct positions that add to ${target}.`, array('Values', values, { left, right }))];
    while (left < right) {
      const sum = values[left] + values[right];
      const diagram = array('Values', values, { left, right }, { [left]: sum === target ? 'good' : 'active', [right]: sum === target ? 'good' : 'active' });
      if (sum === target) {
        frames.push(step(`Found a pair: ${values[left]} + ${values[right]} = ${target} at indexes ${left} and ${right}.`, diagram));
        return frames;
      }
      frames.push(step(`${values[left]} + ${values[right]} = ${sum}. ${sum < target
        ? 'Too small: even the largest remaining partner cannot work with this left value. Move the left pointer inward.'
        : 'Too large: even the smallest remaining partner cannot work with this right value. Move the right pointer inward.'}`, diagram));
      if (sum < target) left++;
      else right--;
    }
    frames.push(step('The pointers met. No pair at distinct positions adds to the target.', array('Values', values, { left, right })));
    return frames;
  },
};

const slidingWindow: LabLesson = {
  id: 'sliding-window',
  title: 'Sliding window',
  analogy: 'Slide a three-day frame along a calendar: remove the day that leaves on the left and add the new day on the right.',
  detail: 'Find the contiguous window of exactly k values with the largest sum. After the first window, use only the outgoing and incoming values to update the sum. On ties, keep the earliest window.',
  cost: 'O(n) time and O(1) extra working space. Recounting each window from scratch would take O(nk) time in the worst case.',
  pattern: 'sliding-window',
  example: '2,-1,5,1,4,-2; 3',
  inputLabel: 'Values; window size k',
  run(input) {
    const [text, kText] = partsAt(input);
    const values = integers(text);
    const [k] = integers(kText, 1, 1, 1, values.length);
    let total = 0;
    const snapshot = (note: string, l: number, r: number, pointers: Record<string, number> = {}, best?: number) =>
      step(note, array('Values', values, pointers, {}, [l, r]), array('Window sum', [total]),
        ...(best === undefined ? [] : [array('Best sum', [best])]));
    const frames = [step(`Accumulate the first ${k} values.`, array('Values', values))];
    for (let r = 0; r < k; r++) {
      total += values[r];
      frames.push(snapshot(`Add ${values[r]} at index ${r}; running sum ${total}.`, 0, r, { add: r }));
    }
    let best = total;
    let start = 0;
    frames.push(snapshot(`The first full window sets the best sum to ${best}.`, 0, k - 1, {}, best));
    for (let r = k; r < values.length; r++) {
      const outgoing = r - k;
      total += values[r] - values[outgoing];
      const improved = total > best;
      if (improved) {
        best = total;
        start = outgoing + 1;
      }
      frames.push(snapshot(`Subtract ${values[outgoing]} and add ${values[r]}: sum ${total}. ${improved ? 'This is a new best.' : 'Keep the previous best.'}`,
        outgoing + 1, r, { out: outgoing, in: r }, best));
    }
    total = best;
    frames.push(snapshot(`Best window: indexes ${start} to ${start + k - 1}, sum ${best}.`, start, start + k - 1, {}, best));
    return frames;
  },
};

const prefixSums: LabLesson = {
  id: 'prefix-sum',
  title: 'Prefix sums',
  analogy: 'An odometer keeps the total distance driven. Subtract the reading at the start of a trip from the reading at the end to get just that trip’s distance.',
  detail: 'Build a prefix array with a leading 0. Prefix[i] is the sum of the first i values, so Prefix[right + 1] minus Prefix[left] gives the sum of the inclusive range.',
  cost: 'O(n) time and space to build. Each inclusive range sum is O(1) after that. Changing a value can require rebuilding O(n) entries.',
  pattern: 'prefix-sum',
  example: '2,-1,5,1,4; 1,3',
  inputLabel: 'Values; left,right (zero-based, inclusive range)',
  run(input) {
    const [text, bounds] = partsAt(input);
    const values = integers(text);
    const [left, right] = range(values, bounds);
    const prefix = [0];
    const frames = [step('The sum of zero values is 0.', array('Values', values), array('Prefix', prefix))];
    for (let i = 0; i < values.length; i++) {
      prefix.push(prefix[i] + values[i]);
      frames.push(step(`Add ${values[i]} at index ${i} to prefix[${i}]: ${prefix[i]} + (${values[i]}) = ${prefix[i + 1]}.`,
        array('Values', values, { next: i }), array('Prefix', prefix, { write: i + 1 })));
    }
    const total = prefix[right + 1] - prefix[left];
    frames.push(step(`Range [${left}, ${right}] sums to ${prefix[right + 1]} − (${prefix[left]}) = ${total}.`,
      array('Values', values, { left, right }, {}, [left, right]),
      array('Prefix', prefix, { before: left, after: right + 1 }), array('Range sum', [total])));
    return frames;
  },
};

const monotonicStack: LabLesson = {
  id: 'monotonic-stack',
  title: 'Monotonic stack',
  analogy: 'You’re waiting for a warmer day. A new warm day answers the most recent cooler days waiting on the stack, until it meets one at least as warm.',
  detail: 'Find the next strictly greater value to the right of each position. The stack stores unresolved indexes, with their values in nonincreasing order from bottom to top. Equal values are not greater.',
  cost: 'O(n) time because each index is pushed once and popped at most once. O(n) space for the stack and answers.',
  pattern: 'monotonic-stack',
  example: '3,1,2,2,5,4',
  inputLabel: 'Values in their original order',
  run(input) {
    const values = integers(input);
    const pending: number[] = [];
    const answers: (number | string)[] = values.map(() => '?');
    const snapshot = (note: string, i?: number, resolved?: number) =>
      step(note, array('Values', values, i === undefined ? {} : { current: i }),
        queue('Unresolved stack · index: value', pending.map((index) => `${index}: ${values[index]}`), 'stack', pending.length - 1),
        array('Next greater value', answers, {}, resolved === undefined ? {} : { [resolved]: 'good' }));
    const frames = [snapshot('No positions are resolved yet.')];
    for (let i = 0; i < values.length; i++) {
      while (pending.length && values[i] > values[pending[pending.length - 1]]) {
        const index = pending.pop()!;
        answers[index] = values[i];
        frames.push(snapshot(`${values[i]} is the first greater value to the right of index ${index}. Pop that index.`, i, index));
      }
      const top = pending[pending.length - 1];
      pending.push(i);
      frames.push(snapshot(`${top === undefined ? 'The stack was empty.' : `${values[i]} is no greater than the value ${values[top]} at the old top.`} Push index ${i} to wait for its next greater value.`, i));
    }
    for (const index of pending) answers[index] = '—';
    frames.push(snapshot('No greater value exists to the right of any index still on the stack.'));
    return frames;
  },
};

const fastSlow: LabLesson = {
  id: 'fast-slow',
  title: 'Fast and slow pointers',
  analogy: 'Two walkers start together. One takes two steps each time the other takes one, so when the faster walker reaches the end, the other is halfway along.',
  detail: 'Find the middle of a singly linked list in one pass. With an even number of nodes, this loop returns the second of the two middle nodes.',
  cost: 'O(n) time and O(1) extra working space for the walk; the pointers follow links without counting or indexing the list.',
  pattern: 'fast-slow',
  example: '1,2,3,4,5,6',
  inputLabel: 'List values in link order',
  run(input) {
    const nodes = linkedNodes(integers(input));
    interface Link { id: string; label: string; next: Link | null }
    let head: Link | null = null;
    for (let i = nodes.length - 1; i >= 0; i--) {
      head = { id: nodes[i].id, label: nodes[i].label, next: head };
    }
    let slow = head!;
    let fast: Link | null = slow;
    const snapshot = (note: string, final = false) =>
      step(note, listDiagram('List', nodes, { slow: slow.id, fast: fast?.id ?? null }, final ? { [slow.id]: 'good' } : {}));
    const frames = [snapshot('Start both pointers at the head.')];
    while (fast?.next) {
      slow = slow.next!;
      fast = fast.next.next;
      frames.push(snapshot('Follow one link with slow and two links with fast.'));
    }
    frames.push(snapshot(`${fast === null ? 'Fast is past the last node.' : 'Fast is at the last node.'} Slow is at the middle, holding ${slow.label}.`, true));
    return frames;
  },
};

export const sequenceAlgorithms: LabLesson[] = [
  sorting, binarySearch, twoPointers, slidingWindow, prefixSums, monotonicStack, fastSlow,
];
