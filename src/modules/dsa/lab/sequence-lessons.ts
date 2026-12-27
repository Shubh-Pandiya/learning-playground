import type { GridViz, HeapViz, ListViz, SetViz, Tone, TreeViz } from '../engine/types.ts';
import { array, grid, integers, LabInputError, mapping, partsAt, queue, step } from './model.ts';
import type { LabCase, LabLesson, LabMethod, LabPractice, LabStep } from './model.ts';

function choice(operation: string, options: readonly string[]): string {
  if (!operation) return options[0];
  if (!options.includes(operation)) throw new LabInputError(`Choose ${options.join(', ')}.`);
  return operation;
}

function sequenceInput(input: string): [string, string] {
  const parts = input.split(';').map((part) => part.trim());
  if (parts.length > 2) throw new LabInputError('Use values; argument, with at most one semicolon.');
  return [parts[0], parts[1] ?? ''];
}

function optionalValues(text: string, max = 8): number[] {
  return text ? integers(text, 1, max) : [];
}

const arrayOps = ['Read', 'Insert', 'Delete', 'Update', 'Search', 'Traverse'] as const;
const arrays: LabLesson = {
  id: 'arrays',
  title: 'Arrays',
  analogy: 'An array is a row of numbered lockers. You can go straight to locker 3, but making room in the middle means shifting what is already there.',
  detail: 'Read or update a zero-based index, scan in order, or watch insertion and deletion move the suffix one cell at a time.',
  cost: 'Indexed read/write: O(1). Scan or middle insert/delete: O(n) worst case. Insertion assumes there is room for one more item.',
  pattern: 'two-pointers',
  example: '10,20,30,40; 1,99',
  inputLabel: 'Values; index (Read/Delete), index,value (Insert/Update), target (Search), or no argument (Traverse)',
  operations: arrayOps,
  run(input, operation) {
    const op = choice(operation, arrayOps);
    const [text, command] = sequenceInput(input);
    const values: (number | string)[] = optionalValues(text);
    const frames = [step('Each cell has a fixed index.', array('Array', values))];
    if (op === 'Search' || op === 'Traverse') {
      const target = op === 'Search' ? integers(command, 1, 2)[0] : undefined;
      for (let i = 0; i < values.length; i++) {
        const match = target === values[i];
        frames.push(step(match ? `Found ${target} first at index ${i}.` :
          target === undefined ? `Visit index ${i}: ${values[i]}.` : `Index ${i} holds ${values[i]}, not ${target}.`,
        array('Array', values, { index: i }, { [i]: match ? 'good' : 'active' })));
        if (match) return frames;
      }
      frames.push(step(target === undefined ? `Visited all ${values.length} cells in order.` : `${target} was not found.`, array('Array', values)));
      return frames;
    }
    const writes = op === 'Insert' || op === 'Update';
    const [i, value] = integers(command, writes ? 2 : 1, 2);
    const limit = values.length - (op === 'Insert' ? 0 : 1);
    if (limit < 0) {
      frames.push(step(`The array is empty; there is no index to ${op.toLowerCase()}.`, array('Array', values)));
      return frames;
    }
    if (i < 0 || i > limit) throw new LabInputError(`Index must be from 0 to ${limit} for ${op.toLowerCase()}.`);
    if (op === 'Read') {
      frames.push(step(`Go straight to index ${i}; it holds ${values[i]}.`, array('Array', values, { index: i }, { [i]: 'good' })));
    } else if (op === 'Update') {
      const old = values[i];
      values[i] = value;
      frames.push(step(`Overwrite index ${i}: ${old} → ${value}. No other cells move.`, array('Array', values, { index: i }, { [i]: 'good' })));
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

const stringOps = ['Reverse', 'Read', 'Search', 'Traverse', 'Replace'] as const;
const strings: LabLesson = {
  id: 'strings',
  title: 'Strings',
  analogy: 'Think of a printed word: to reverse it, read the letters from the end and write them on a fresh strip of paper.',
  detail: 'Each diagram cell is a Unicode code point, not necessarily a whole visible character. JavaScript stores strings as UTF-16 code units; this trace decodes code points and builds new text without mutating the original.',
  cost: 'Code-point lookup/search/traversal takes O(n) time in the worst case. A scan can use O(1) working space; this trace materializes code points in O(n) space. Reverse and replace need O(n) output space.',
  pattern: 'two-pointers',
  example: 'CODE',
  inputLabel: 'Up to 12 code points; append |index (Read), |code point (Search), or |index,code point (Replace)',
  operations: stringOps,
  run(input, operation) {
    const op = choice(operation, stringOps);
    const withArgument = op === 'Read' || op === 'Search' || op === 'Replace';
    const lastPipe = withArgument ? input.lastIndexOf('|') : -1;
    const priorPipe = lastPipe === input.length - 1 ? input.slice(0, -1).lastIndexOf('|') : -1;
    const delimiter = (op === 'Search' || op === 'Replace') && priorPipe >= 0 ? priorPipe : lastPipe;
    const chars = Array.from(delimiter < 0 ? input : input.slice(0, delimiter));
    const command = delimiter < 0 ? undefined : input.slice(delimiter + 1);
    if (chars.length > 12 || /[\r\n\t]/.test(input)) {
      throw new LabInputError('Enter at most 12 Unicode code points on one line, with no tabs.');
    }
    const replacement = op === 'Replace' && command !== undefined ? /^(-?\d{1,2}),(.)$/u.exec(command) : undefined;
    if (op === 'Replace' && command !== undefined && !replacement) throw new LabInputError('Use |index,code point (one character to write).');
    const index = op === 'Read' && command !== undefined ? integers(command, 1, 1)[0] : Number(replacement?.[1] ?? 0);
    const target = op === 'Search' ? command ?? chars[0] ?? 'a' : undefined;
    if (target !== undefined && Array.from(target).length !== 1) throw new LabInputError('Search for one Unicode code point.');
    const rebuild = op === 'Reverse' || op === 'Replace';
    const outputName = op === 'Reverse' ? 'Reversed' : 'Rebuilt';
    const display = (c: string) => c === ' ' ? '␠' : c;
    const result: string[] = [];
    const snapshot = (note: string, r?: number) => step(note, array('Original', chars.map(display), r === undefined ? {} : { read: r }),
      ...(rebuild ? [array(outputName, result.map(display), r === undefined ? {} : { write: result.length - 1 })] : []));
    const frames = [snapshot('The original string stays unchanged.')];
    if ((op === 'Read' || op === 'Replace') && (index < 0 || index >= chars.length)) {
      frames.push(snapshot(`Index ${index} is out of bounds; the string has ${chars.length} code points.`));
      return frames;
    }
    const finish = (note: string) => [...frames, snapshot(note)];
    for (let offset = 0; offset < chars.length; offset++) {
      const i = op === 'Reverse' ? chars.length - 1 - offset : offset;
      const char = chars[i];
      if (rebuild) {
        const next = op === 'Replace' && i === index ? replacement?.[2] ?? 'X' : char;
        result.push(next);
        frames.push(snapshot(`At index ${i}, ${next === char ? 'copy' : 'substitute'} ${JSON.stringify(next)} into the new string.`, i));
      } else {
        const found = (op === 'Read' && i === index) || (op === 'Search' && char === target);
        frames.push(snapshot(`${found ? 'Found' : 'Visit'} ${JSON.stringify(char)} at code-point index ${i}.`, i));
        if (found) return frames;
      }
    }
    return rebuild ? finish(`${outputName} text: ${JSON.stringify(result.join(''))}.`) :
      finish(op === 'Search' ? `${JSON.stringify(target)} was not found.` : `Visited ${chars.length} code points in order.`);
  },
};

const setOps = ['Add', 'Search', 'Delete', 'Traverse'] as const;
const mapOps = ['Add', 'Search', 'Delete', 'Update', 'Traverse'] as const;

function hashLesson(isMap: boolean): LabLesson {
  type Entry = [number, number];
  const operations = isMap ? mapOps : setOps;
  return {
    id: isMap ? 'hash-map' : 'hash-set',
    title: isMap ? 'Hash maps' : 'Hash sets',
    analogy: isMap ? 'An address book points from a name to a number. If two names share a drawer, read their labels to find the right one.' : 'A guest list asks only whether a name is present. Several guests may share a drawer, but each gets just one entry.',
    detail: 'The toy hash sends each integer key to one of four buckets using the non-negative remainder. Different keys can share a bucket (a collision); compare the keys in that chain.',
    cost: 'With a good hash and resizing to keep buckets short, search and delete are expected O(1), and insertion is expected amortized O(1). A long chain takes O(n); this fixed four-bucket demo does not resize.',
    pattern: 'hashing',
    example: isMap ? '1:10,5:50,2:20; 9:90' : '1,5,2; 9',
    inputLabel: isMap ? 'Up to 6 key:value entries; key (Search/Delete) or key:value (Add/Update); no argument for Traverse' :
      'Up to 6 keys; key for Add/Search/Delete, or no argument for Traverse',
    operations,
    run(input, operation) {
      const op = choice(operation, operations);
      const [text, query] = sequenceInput(input);
      function entry(token: string, optionalValue = false): Entry {
        const pair = token.split(':').map((part) => part.trim());
        if ((isMap && !optionalValue && pair.length !== 2) || pair.length > 2 || (!isMap && pair.length !== 1)) {
          throw new LabInputError(isMap ? 'Use key:value for map entries.' : 'Use one integer per set key.');
        }
        return [integers(pair[0], 1, 1)[0], pair.length === 2 ? integers(pair[1], 1, 1)[0] : 0];
      }
      const initial = !text ? [] : isMap ? text.split(',').map((token) => entry(token)) : optionalValues(text, 6).map((key): Entry => [key, 0]);
      if (initial.length > 6) throw new LabInputError('Enter at most 6 initial entries.');
      const target = op === 'Traverse' ? null : entry(query, op !== 'Update');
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
      const frames: LabStep[] = [];
      const bucketOf = (key: number) => ((key % 4) + 4) % 4;
      for (const pair of initial) {
        const chain = buckets[bucketOf(pair[0])];
        const i = chain.findIndex(([key]) => key === pair[0]);
        if (i < 0) chain.push(pair);
        else if (isMap) chain[i] = pair;
      }
      frames.push(snapshot('Start with the initial entries in four buckets. Each bucket stores a chain.'));
      function apply(pair: Entry, action: string) {
        const [key, value] = pair;
        const hash = bucketOf(key);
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
        } else if (action === 'Update') {
          const old = chain[i][1];
          chain[i] = pair;
          frames.push(snapshot(`Update key ${key}: ${old} → ${value}.`, hash, i));
        } else {
          frames.push(snapshot(isMap ? `Found ${key}: its value is ${chain[i][1]}.` : `Found ${key}: it belongs to the set.`, hash, i));
        }
      }
      if (target) apply(target, op);
      else {
        for (const [bucket, chain] of buckets.entries()) {
          if (!chain.length) frames.push(snapshot(`Bucket ${bucket} is empty.`, bucket));
          for (const [i, [key, value]] of chain.entries()) {
            frames.push(snapshot(`Visit ${isMap ? `${key}: ${value}` : key} in bucket ${bucket}.`, bucket, i));
          }
        }
        frames.push(snapshot(`Visited ${buckets.flat().length} entries in bucket order (not sorted order).`));
      }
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

const listOps = ['Delete', 'Search', 'Prepend', 'Traverse'] as const;
const linkedList: LabLesson = {
  id: 'linked-list',
  title: 'Singly linked lists',
  analogy: 'A scavenger hunt clue tells you where the next clue is. To skip a clue, change the previous clue to point past it.',
  detail: 'Follow next links from the head to find the first matching value. Delete by bypassing that node, including changing the head when necessary, or prepend a new head.',
  cost: 'Search and delete by value: O(n) time. Prepend or bypass a node given its predecessor: O(1) time. Each node stores one next link.',
  pattern: 'linked-list',
  example: '3,7,7,9; 7',
  inputLabel: 'List values; target value (or new head for Prepend); no argument for Traverse',
  operations: listOps,
  run(input, operation) {
    const op = choice(operation, listOps);
    const [text, targetText] = sequenceInput(input);
    const nodes = linkedNodes(optionalValues(text));
    const target = op === 'Traverse' ? undefined : integers(targetText, 1, 1)[0];
    let head: string | null = nodes[0]?.id ?? null;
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
      frames.push(snapshot(`${target === undefined ? `Visit ${node.label}` : `${node.label} is not ${target}`}; follow its next link.`, current, prev));
      prev = current;
      current = node.next;
    }
    frames.push(snapshot(target === undefined ? `Reached null after visiting ${nodes.length} nodes.` : `Reached the end without finding ${target}.`, null, prev));
    return frames;
  },
};

const stackOps = ['Push', 'Pop', 'Peek', 'Size', 'Is empty'] as const;
const dequeOps = ['Enqueue', 'Dequeue', 'Push front', 'Pop back', 'Peek front', 'Peek back', 'Size', 'Is empty'] as const;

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
    inputLabel: stack ? 'Values, bottom to top; add ; new value for Push' : 'Values, front to back; add ; new value for Enqueue or Push front',
    operations,
    run(input, operation) {
      const op = choice(operation, operations);
      const [text, extra] = sequenceInput(input);
      const items = optionalValues(text);
      const title = stack ? 'Stack' : 'Queue / deque';
      const snapshot = (note: string, active = -1) => step(note, queue(title, items, stack ? 'stack' : 'queue', active));
      const frames = [snapshot(stack ? 'Only the top is available.' : 'The front is on the left; the back is on the right.')];
      const front = op === 'Dequeue' || op === 'Push front' || op === 'Peek front';
      const end = front ? 'front' : stack ? 'top' : 'back';
      const index = front ? 0 : items.length - 1;
      if (op === 'Push' || op === 'Enqueue' || op === 'Push front') {
        const [value] = integers(extra, 1, 1);
        if (front) items.unshift(value);
        else items.push(value);
        frames.push(snapshot(`Add ${value} at the ${end}.`, front ? 0 : items.length - 1));
      } else if (op === 'Size' || op === 'Is empty') {
        frames.push(snapshot(op === 'Size' ? `Size is ${items.length}.` : `Is empty: ${items.length === 0}.`));
      } else if (!items.length) {
        frames.push(snapshot(`The ${title.toLowerCase()} is empty; there is no ${end} item.`));
      } else {
        frames.push(snapshot(`The ${end} item is ${items[index]}.`, index));
        if (!op.startsWith('Peek')) {
          const removed = front ? items.shift() : items.pop();
          frames.push(snapshot(`Remove ${removed} from the ${end}.`));
        }
      }
      return frames;
    },
  };
}

const heapOps = ['Build and extract', 'Heapify', 'Insert', 'Extract min', 'Peek'] as const;
const minHeap: LabLesson = {
  id: 'heap',
  title: 'Heaps and priority queues',
  analogy: 'A repair crew tackles the most urgent job first, not necessarily the one that arrived first. Here, a smaller number means higher priority.',
  detail: 'Insert and bubble up, extract and sift down, or build bottom-up from an unsorted array. Only parents must be no larger than their children; the array itself need not be sorted.',
  cost: 'Peek: O(1). Insert and extract-min: O(log n) given space to insert. Building takes O(n) by bottom-up heapify or O(n log n) by repeated insertions in the worst case.',
  pattern: 'heap',
  example: '7,3,5,1,4,2',
  inputLabel: 'Comma-separated priorities; optionally add ; priority for Insert (defaults to 0)',
  operations: heapOps,
  run(input, operation) {
    const op = choice(operation, heapOps);
    const [text, extra] = sequenceInput(input);
    const values = optionalValues(text);
    const heap = op === 'Build and extract' ? [] : [...values];
    const snapshot = (note: string, a?: number, b?: number) => {
      const tones: HeapViz['tones'] = {};
      if (a !== undefined) tones[a] = 'active';
      if (b !== undefined) tones[b] = 'warn';
      const diagram: HeapViz = { kind: 'heap', name: 'Min-heap', values: heap.map(String), tones };
      return step(note, diagram);
    };
    const frames: LabStep[] = [];
    function insert(value: number) {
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
    function sink(start: number, show = true) {
      let i = start;
      while (2 * i + 1 < heap.length) {
        const left = 2 * i + 1;
        const right = left + 1;
        const child = right < heap.length && heap[right] < heap[left] ? right : left;
        if (heap[i] <= heap[child]) {
          if (show) frames.push(snapshot(`${heap[i]} is no larger than its smallest child ${heap[child]}; stop sinking.`, i, child));
          break;
        }
        const [parent, smaller] = [heap[i], heap[child]];
        [heap[i], heap[child]] = [smaller, parent];
        if (show) frames.push(snapshot(`Swap ${parent} with its smaller child ${smaller}.`, child, i));
        i = child;
      }
    }
    if (op === 'Build and extract') {
      frames.push(snapshot('Start with an empty priority queue.'));
      for (const value of values) insert(value);
    } else {
      const show = op === 'Heapify';
      if (show) frames.push(snapshot('Copy the supplied order into the heap array. Leaves already satisfy the heap rule.'));
      for (let i = Math.floor(heap.length / 2) - 1; i >= 0; i--) {
        if (show) frames.push(snapshot(`Sift down index ${i}; both child subtrees are already heaps.`, i));
        sink(i, show);
      }
      if (show) return [...frames, snapshot('Heapify is complete; all parents satisfy the heap rule.')];
      frames.push(snapshot('The starting priorities are already arranged as a min-heap.'));
      if (op === 'Insert') {
        insert(extra ? integers(extra, 1, 1)[0] : 0);
        return frames;
      }
    }
    if (!heap.length) return [...frames, snapshot('The heap is empty; there is no minimum.')];
    const min = heap[0];
    frames.push(snapshot(`${min} is the minimum because it is at the root.`, 0));
    if (op === 'Peek') return frames;
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      frames.push(snapshot(`Remove ${min}; move the last value ${last} to the root.`, 0));
      sink(0);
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
const rangeOps = ['Update and sum', 'Build', 'Update', 'Range sum'] as const;

const segmentTree: LabLesson = {
  id: 'segment-tree',
  title: 'Segment trees',
  analogy: 'Imagine tallying sales by shop, by neighborhood, and for the whole city. A sale changes only its shop and the totals above it.',
  detail: 'Build a tree of sums for nested ranges, replace a value, then sum an inclusive range using the largest fully covered nodes.',
  cost: 'Build: O(n) time and space. A point update or range-sum query: O(log n) time and O(log n) recursive stack space.',
  pattern: 'prefix-sum',
  example: '2,1,4,3,5; 2,8; 1,3',
  inputLabel: rangeInputLabel,
  operations: rangeOps,
  run(input, operation) {
    const op = choice(operation, rangeOps);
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
    if (op === 'Build') return frames;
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
    if (op !== 'Range sum') {
      frames.push(snapshot(`Replace index ${index}: ${values[index]} → ${value}. Follow the ranges that contain that index.`));
      values[index] = value;
      update(root);
      if (op === 'Update') return frames;
    }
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
    frames.push(snapshot(`Range [${left}, ${right}] sums to ${total}${op === 'Update and sum' ? ' after the update' : ''}.`, undefined, 'active', true, total));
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
  operations: rangeOps,
  run(input, operation) {
    const op = choice(operation, rangeOps);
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
    if (op === 'Build') return frames;
    if (op !== 'Range sum') {
      const delta = value - values[index];
      values[index] = value;
      frames.push(snapshot(`Set index ${index} to ${value}; each covering cell changes by ${delta}.`, index + 1));
      for (let i = index + 1; i < bit.length; i += lowBit(i)) {
        bit[i] += delta;
        frames.push(snapshot(`Cell ${i} becomes ${bit[i]}. Its block length is ${lowBit(i)}, so the next candidate is ${i + lowBit(i)}.`, i, i + lowBit(i)));
      }
      if (op === 'Update') return frames;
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

const matrixOps = ['Transpose', 'Read', 'Update', 'Traverse'] as const;
const matrix: LabLesson = {
  id: 'matrix',
  title: 'Matrices',
  analogy: 'A spreadsheet has both rows and columns. Transposing it turns every row into a column, like switching which side of a seating plan you read from.',
  detail: 'Access a zero-based row and column, visit cells in row-major order, or transpose by copying (row, column) to (column, row).',
  cost: 'Indexed read/write: O(1). Traversal and transpose: O(rows × columns) time. Transpose uses O(rows × columns) output space.',
  pattern: 'matrix',
  example: '1,2,3; 4,5,6',
  inputLabel: '1–4 semicolon-separated rows of 1–5 integers; add |row,col (Read) or |row,col,value (Update)',
  operations: matrixOps,
  run(input, operation) {
    const op = choice(operation, matrixOps);
    const [text, command, ...extra] = input.split('|');
    if (extra.length) throw new LabInputError('Use one | between the matrix and the cell argument.');
    const rows = text.split(';');
    if (rows.length > 4) throw new LabInputError('Enter at most 4 matrix rows.');
    const source = rows.map((row) => integers(row, 1, 5));
    const width = source[0].length;
    if (source.some((row) => row.length !== width)) throw new LabInputError('Each matrix row must have the same number of columns.');
    if (op === 'Read' || op === 'Update') {
      const size = op === 'Read' ? 2 : 3;
      const [r, c, value] = command === undefined ? [0, 0, 0] : integers(command, size, size);
      if (r < 0 || r >= source.length || c < 0 || c >= width) {
        throw new LabInputError(`Use a row from 0 to ${source.length - 1} and a column from 0 to ${width - 1}.`);
      }
      const initial = step('First select the row, then the column.', grid('Matrix', source, [r, c]));
      const old = source[r][c];
      if (op === 'Update') source[r][c] = value;
      return [initial, step(op === 'Read' ? `Read (${r}, ${c}): ${old}.` : `Overwrite (${r}, ${c}): ${old} → ${value}.`, grid('Matrix', source, [r, c]))];
    }
    if (op === 'Traverse') {
      const frames = [step('Read each row left to right before advancing to the next row.', grid('Matrix', source))];
      for (let r = 0; r < source.length; r++) {
        for (let c = 0; c < width; c++) frames.push(step(`Visit (${r}, ${c}): ${source[r][c]}.`, grid('Matrix', source, [r, c])));
      }
      frames.push(step(`Visited all ${source.length * width} cells.`, grid('Matrix', source)));
      return frames;
    }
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

const method = (operation: string, time = 'O(1)', growth: LabMethod['growth'] = 'constant', space = 'O(1) extra', input?: string): LabMethod =>
  ({ operation, name: operation, time, growth, space, input });
const preset = (operation: string, input: string, label: string, note: string): LabCase => ({ operation, input, label, note });
const hashMethod = (op: string) => op === 'Traverse'
  ? method(op, 'O(n + buckets)', 'linear')
  : method(op, `Expected ${op === 'Add' ? 'amortized ' : ''}O(1); O(n) worst case`, 'linear', op === 'Add' ? 'O(n) on resize' : 'O(1) extra',
    op === 'Update' ? '-3:7,1:10,5:50; 1:99' : undefined);
const rangeMethods = (recursive: boolean) => {
  const space = recursive ? 'O(log n) call stack' : 'O(1) extra';
  return [method('Build', 'O(n)', 'linear', 'O(n) stored'), ...['Update', 'Range sum', 'Update and sum'].map((op) =>
    method(op, 'O(log n) after build', 'log', space))];
};
const rangeCases = [
  preset('Range sum', '2,-1,4,3,5; 0,-8; 0,4', 'Sum the entire unchanged range', 'Query without applying the supplied update.'),
  preset('Update and sum', '2,-1,4,3,5; 0,-8; 0,0', 'Update the first index', 'Replace a value with a negative number, then query that singleton.'),
  preset('Update', '3; 0,3; 0,0', 'Same-value update on a singleton', 'The stored sum does not change.'),
];

export const sequencePractice: LabPractice = {
  arrays: {
    methods: [method('Read'), method('Update'), method('Insert', 'O(n) worst case', 'linear'), method('Delete', 'O(n) worst case', 'linear'),
      method('Search', 'O(n) worst case', 'linear', 'O(1) extra', '10,20,20,40; 20'), method('Traverse', 'O(n)', 'linear')],
    cases: [preset('Insert', '10,20,30; 0,9', 'Insert at the start', 'Every old element moves one slot right.'),
      preset('Insert', '; 0,9', 'Insert into an empty array', 'The first new value uses index zero.'),
      preset('Delete', '10; 0', 'Delete the only value', 'There are no following values to shift.'),
      preset('Search', '10,20,20; 7', 'Search for a missing value', 'Read every occupied cell before declaring a miss.')],
  },
  strings: {
    methods: [method('Reverse', 'O(n)', 'linear', 'O(n) output'), method('Read', 'O(n) worst case', 'linear', 'O(1) to scan', 'A😊B|1'),
      method('Search', 'O(n) worst case', 'linear', 'O(1) to scan', 'A😊B|😊'), method('Traverse', 'O(n)', 'linear', 'O(1) to scan'),
      method('Replace', 'O(n)', 'linear', 'O(n) output', 'A😊B|1,é')],
    cases: [preset('Read', 'A😊B|1', 'Read a supplementary code point', 'The emoji occupies two UTF-16 code units but one code-point position.'),
      preset('Read', 'A😊B|3', 'Read past the end', 'Index three is not a valid code-point index.'),
      preset('Replace', 'A😊B|1,é', 'Replace without mutation', 'Write into a fresh output while preserving the original.'),
      preset('Reverse', '', 'Reverse an empty string', 'There are no code points to copy.')],
  },
  'hash-map': {
    methods: mapOps.map(hashMethod),
    cases: [preset('Update', '-3:7,1:10,5:50; 1:99', 'Update inside a collision chain', 'Matching key 1 leaves the other colliding keys intact.'),
      preset('Update', '1:10; 5:50', 'Update a missing key', 'Update only changes existing keys, even when the bucket is occupied.'),
      preset('Search', '; 9', 'Look up in an empty map', 'An empty bucket ends the search immediately.')],
  },
  'hash-set': {
    methods: setOps.map(hashMethod),
    cases: [preset('Add', '-3,1,5; 1', 'Add an existing member', 'Compare colliding keys; keep only one copy of 1.'),
      preset('Delete', '1,5,9; 5', 'Remove inside a collision chain', 'The other keys that share the bucket remain.'),
      preset('Delete', '; 5', 'Delete from an empty set', 'There is no matching key to remove.')],
  },
  'linked-list': {
    methods: [method('Prepend'), method('Search', 'O(n)', 'linear'), method('Delete', 'O(n) by value', 'linear'), method('Traverse', 'O(n)', 'linear')],
    cases: [preset('Delete', '3,7,7,9; 7', 'Delete the first duplicate', 'Reconnect the predecessor to the second copy.'),
      preset('Delete', '3; 3', 'Remove the only node', 'The head becomes null.'),
      preset('Prepend', '; 3', 'Create the first node', 'The new head has a null next link.')],
  },
  stack: {
    methods: stackOps.map((op) => op === 'Push' ? method(op, 'Amortized O(1); O(n) on grow', 'linear', 'O(n) on grow') : method(op)),
    cases: [preset('Pop', '4,7,9', 'Pop the top', 'Remove the most recently pushed item.'),
      preset('Pop', '', 'Pop an empty stack', 'No item is available; the stack remains empty.'),
      preset('Peek', '4', 'Peek at the only item', 'Read without removing it.')],
  },
  'queue-deque': {
    methods: dequeOps.map((op) => op === 'Enqueue' || op === 'Push front'
      ? method(op, 'Amortized O(1); O(n) on grow', 'linear', 'O(n) on grow') : method(op)),
    cases: [preset('Peek back', '4,7,9', 'Peek at the back', 'Read the back while leaving all three items in place.'),
      preset('Dequeue', '', 'Dequeue from empty', 'No front item can be removed.'),
      preset('Pop back', '4', 'Remove the last item', 'Both ends now have no item.')],
  },
  heap: {
    methods: [method('Build and extract', 'O(n log n) worst case', 'nlogn', 'O(n) stored'), method('Heapify', 'O(n)', 'linear', 'O(1) in place'),
      method('Insert', 'O(log n) with room', 'log', 'O(1) extra', '7,3,5,1,4,2; -2'),
      method('Extract min', 'O(log n)', 'log'), method('Peek')],
    cases: [preset('Heapify', '6,4,3,-1,4,-2,2', 'Heapify duplicates and negatives', 'Work backward from the last parent; children are heaps before their parents.'),
      preset('Extract min', '-2', 'Extract the only item', 'There is no replacement root.'),
      preset('Extract min', '', 'Extract from an empty heap', 'An empty heap has no minimum.')],
  },
  'segment-tree': { methods: rangeMethods(true), cases: rangeCases },
  'fenwick-tree': { methods: rangeMethods(false), cases: rangeCases },
  matrix: {
    methods: [method('Read', 'O(1)', 'constant', 'O(1) extra', '1,2,3; 4,5,6|1,2'),
      method('Update', 'O(1)', 'constant', 'O(1) extra', '1,2,3; 4,5,6|1,2,7'),
      method('Traverse', 'O(rows × cols)', 'linear'), method('Transpose', 'O(rows × cols)', 'linear', 'O(rows × cols) output')],
    cases: [preset('Transpose', '1,2,3', 'Transpose one row', 'The result is a three-row column.'),
      preset('Update', '7|0,0,-3', 'Update a single cell', 'Only one cell is present, and it is overwritten.'),
      preset('Traverse', '1; 2; 3', 'Walk one column', 'Advance to the next row after each visit.')],
  },
};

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
