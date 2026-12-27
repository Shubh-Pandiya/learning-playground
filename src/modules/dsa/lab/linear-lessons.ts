import type { ListNodeViz, ListViz, Tone } from '../engine/types.ts';
import { array, grid, integers, LabInputError, step } from './model.ts';
import type { LabCase, LabLesson, LabMethod, LabPractice } from './model.ts';

function operationOf(input: string, operations: readonly string[]) {
  const operation = input || operations[0];
  if (!operations.includes(operation)) throw new LabInputError(`Choose ${operations.join(', ')}.`);
  return operation;
}

function split(input: string, max: number) {
  const parts = input.split(';').map((part) => part.trim());
  if (parts.length > max) throw new LabInputError(`Use at most ${max} parts separated by semicolons.`);
  return parts;
}

const valuesOf = (text: string, max = 8) => text ? integers(text, 1, max) : [];
const numberOf = (text: string) => integers(text, 1, 1)[0];
const empty = '—';

const dynamicOps = ['Append', 'Read', 'Update', 'Remove'] as const;
const dynamicArray: LabLesson = {
  id: 'dynamic-array',
  title: 'Dynamic arrays',
  pattern: 'two-pointers',
  analogy: 'When all the lockers are occupied, rent a larger row and move the contents before adding another locker’s contents.',
  detail: 'Only the first length slots hold values. Appending to a full buffer allocates double the capacity, copies the live cells, then switches to the new buffer. Removing shifts the suffix; this implementation does not shrink.',
  cost: 'Read and update: O(1). Append: amortized O(1), worst-case O(n) time and O(n) extra space for a grow. Remove by index: O(n) worst case.',
  example: '3; 10,20,30; 40',
  inputLabel: 'Capacity (1–8); initial values; value (Append), index (Read/Remove), or index,value (Update)',
  operations: dynamicOps,
  run(input, operation) {
    const op = operationOf(operation, dynamicOps);
    const [size, text = '', argument = ''] = split(input, 3);
    const [initialCapacity] = integers(size, 1, 1, 1, 8);
    const values = valuesOf(text);
    if (values.length > initialCapacity) throw new LabInputError('The initial values must fit within the starting capacity.');
    const arity = op === 'Update' ? 2 : 1;
    const [arg, second] = integers(argument, arity, arity);
    let length = values.length;
    let buffer: (number | string)[] = [...values, ...Array<string>(initialCapacity - length).fill(empty)];
    const memory = (name: string, slots: readonly (number | string)[], i?: number) =>
      array(name, slots, i === undefined ? {} : { slot: i }, i === undefined ? {} : { [i]: 'active' });
    const snapshot = (note: string, i?: number) => step(note, memory('Backing buffer', buffer, i),
      grid('Header', [['Length', length], ['Capacity', buffer.length]]));
    const frames = [snapshot('The header tracks logical length separately from physical capacity.')];
    if (op === 'Append') {
      const value = arg;
      if (length === buffer.length) {
        const next = Array<number | string>(buffer.length * 2).fill(empty);
        const copyStep = (note: string, i?: number) =>
          step(note, memory('Backing buffer', buffer, i), memory('New backing buffer', next, i),
            grid('Header · still points to old buffer', [['Length', length], ['Capacity', buffer.length]]));
        frames.push(copyStep(`The buffer is full. Allocate ${next.length} new slots.`));
        for (let i = 0; i < length; i++) {
          next[i] = buffer[i];
          frames.push(copyStep(`Copy slot ${i}: ${buffer[i]}.`, i));
        }
        buffer = next;
        frames.push(snapshot('Switch to the new buffer and release the old one. Length has not changed.'));
      }
      buffer[length] = value;
      length++;
      frames.push(snapshot(`Write ${value} at slot ${length - 1}; increase length to ${length}.`, length - 1));
      return frames;
    }
    if (arg < 0 || arg >= length) {
      frames.push(snapshot(`Index ${arg} is out of bounds for length ${length}; spare slots are not elements.`));
    } else if (op === 'Read') {
      frames.push(snapshot(`Read slot ${arg}: ${buffer[arg]}.`, arg));
    } else if (op === 'Update') {
      const old = buffer[arg];
      buffer[arg] = second;
      frames.push(snapshot(`Overwrite slot ${arg}: ${old} → ${second}.`, arg));
    } else {
      const removed = buffer[arg];
      buffer[arg] = empty;
      frames.push(snapshot(`Remove ${removed} at slot ${arg}; the gap will move to the right.`, arg));
      for (let i = arg + 1; i < length; i++) {
        [buffer[i - 1], buffer[i]] = [buffer[i], empty];
        frames.push(snapshot(`Move ${buffer[i - 1]} from slot ${i} to ${i - 1}.`, i - 1));
      }
      length--;
      frames.push(snapshot(`Length is now ${length}; the backing buffer and capacity stay the same.`));
    }
    return frames;
  },
};

function listViz(name: string, nodes: ListNodeViz[], head: string | null, tail: string | null, current?: string | null, tone: Tone = 'active'): ListViz {
  return { kind: 'list', name, nodes: nodes.map((node) => ({ ...node })),
    pointers: { head, tail, ...(current === undefined ? {} : { current }) }, tones: current ? { [current]: tone } : {} };
}

const circularListOps = ['Append', 'Prepend', 'Delete', 'Search', 'Traverse'] as const;
const doublyListOps = [...circularListOps, 'Traverse backward'] as const;
function linkedLesson(circular: boolean): LabLesson {
  const operations = circular ? circularListOps : doublyListOps;
  return {
    id: circular ? 'circular-linked-list' : 'doubly-linked-list',
    title: circular ? 'Circular linked lists' : 'Doubly linked lists',
    pattern: 'linked-list',
    analogy: circular ? 'A carousel’s last seat leads back to the first.' : 'Every train car knows the car ahead and the car behind it.',
    detail: circular ? 'The tail points back to the head. Stop a scan after a full cycle, not at null. In a one-node list the link points to itself.' :
      'Each node stores both next and prev. Insertion and removal must repair both directions; backward traversal starts at the tail.',
    cost: 'Prepend/append with both ends stored: O(1). Search, traversal or deletion by value: O(n) worst case. Rewiring after finding the node and its predecessor: O(1).',
    example: '4,7,7,9; 7',
    inputLabel: 'Initial values; value to insert, delete, or find (omit for traversal)',
    operations,
    run(input, operation) {
      const op = operationOf(operation, operations);
      const [text, argument = ''] = split(input, 2);
      const values = valuesOf(text);
      const target = op.startsWith('Traverse') ? undefined : numberOf(argument);
      const nodes = values.map((value, i): ListNodeViz => ({
        id: String(i), label: String(value),
        next: i + 1 < values.length ? String(i + 1) : circular ? '0' : null,
        ...(circular ? {} : { random: i > 0 ? String(i - 1) : null }),
      }));
      let head: string | null = nodes[0]?.id ?? null;
      let tail: string | null = nodes.at(-1)?.id ?? null;
      const byId = new Map(nodes.map((node) => [node.id, node]));
      const show = (id: string | null | undefined) => id ?? 'null';
      const snapshot = (note: string, current?: string | null, tone?: Tone) => {
        const fields = circular ? ['Node', 'Value', 'next'] : ['Node', 'Value', 'next', 'prev'];
        const index = nodes.findIndex(({ id }) => id === current);
        return step(note, listViz(circular ? 'Circular next links' : 'Solid: next · dashed: prev', nodes, head, tail, current, tone),
          grid('Pointer fields · by node ID', [fields, ...nodes.map(({ id, label, next, random }) => [
            id, label, show(next), ...(circular ? [] : [show(random)]),
          ])], index < 0 ? undefined : [index + 1, 0]));
      };
      const frames = [snapshot(circular ? 'The tail links back to the head whenever the ring is nonempty.' :
        'The head has no previous node, and the tail has no next node.')];
      if (op === 'Append' || op === 'Prepend') {
        const prepend = op === 'Prepend';
        const fresh: ListNodeViz = { id: 'new', label: String(target), next: prepend ? head : null, ...(!circular ? { random: prepend ? null : tail } : {}) };
        if (prepend) nodes.unshift(fresh);
        else nodes.push(fresh);
        frames.push(snapshot(`Allocate node ${target}${prepend && head !== null ? `; set its next link to the old head` : ''}.`, fresh.id));
        if (head === null || tail === null) {
          head = tail = fresh.id;
          if (circular) fresh.next = fresh.id;
          frames.push(snapshot(`Both ends point to the new node${circular ? '; its next link points to itself' : ''}.`, fresh.id, 'good'));
        } else if (prepend) {
          if (circular) byId.get(tail)!.next = fresh.id;
          else byId.get(head)!.random = fresh.id;
          head = fresh.id;
          frames.push(snapshot(circular ? 'Point the tail to the new head to close the ring.' : 'Set the old head’s prev link and move the head pointer.', fresh.id, 'good'));
        } else {
          if (circular) {
            fresh.next = head;
            frames.push(snapshot('Set the new node’s next link to the head before attaching it to the ring.', fresh.id));
          }
          byId.get(tail)!.next = fresh.id;
          tail = fresh.id;
          frames.push(snapshot(circular ? 'Link the old tail to the new tail and the new tail back to the head.' : 'Link the old tail forward and move the tail pointer.', fresh.id, 'good'));
        }
        return frames;
      }
      const backward = op === 'Traverse backward';
      let current = backward ? tail : head;
      let prev = circular ? tail : null;
      while (current !== null) {
        const node = byId.get(current)!;
        if (target !== undefined && Number(node.label) === target) {
          frames.push(snapshot(`Found the first ${target}.`, current, 'good'));
          if (op !== 'Delete') return frames;
          const before = circular ? prev : node.random ?? null;
          const after = node.next;
          if (current === head && current === tail) head = tail = null;
          else {
            if (before !== null) {
              byId.get(before)!.next = after;
              frames.push(snapshot(`Change node ${before}’s next link to ${show(after)}.`, before));
            }
            if (!circular && after !== null) {
              byId.get(after)!.random = before;
              frames.push(snapshot(`Change node ${after}’s prev link to ${show(before)}.`, after));
            }
            if (current === head) head = after;
            if (current === tail) tail = before;
          }
          nodes.splice(nodes.indexOf(node), 1);
          frames.push(snapshot(!nodes.length ? 'Remove the only node; both pointers become null.' :
            circular ? 'Bypass the deleted node and preserve the tail-to-head link.' : 'Reconnect the neighbors in both directions and adjust any affected end.',
          after === current ? null : after, 'good'));
          return frames;
        }
        frames.push(snapshot(target === undefined ? `Visit ${node.label}; follow ${backward ? 'prev' : 'next'}.` :
          `${node.label} is not ${target}; follow next.`, current));
        prev = current;
        current = backward ? node.random ?? null : node.next;
        if (circular && current === head) {
          frames.push(snapshot(target === undefined ? 'Back at the head: visited each node exactly once.' :
            `Back at the head: ${target} was not found after a full cycle.`, current));
          return frames;
        }
      }
      frames.push(snapshot(!nodes.length ? 'The list is empty.' :
        target === undefined ? 'Reached null after visiting all nodes.' : `Reached null without finding ${target}.`, null));
      return frames;
    },
  };
}

const ringOps = ['Enqueue', 'Dequeue', 'Peek', 'Is empty', 'Is full'] as const;
const circularQueue: LabLesson = {
  id: 'circular-queue',
  title: 'Circular queues',
  pattern: 'tree-bfs',
  analogy: 'Use a ring of numbered trays: when you pass the last tray, the next tray is the first again.',
  detail: 'Read from front and write at (front + count) mod capacity. Keep a count to distinguish empty from full even when the read and write indexes coincide.',
  cost: 'Enqueue, dequeue, peek, and status checks: O(1). A fixed-capacity ring stores O(capacity) slots and rejects an enqueue when full.',
  example: '4,2; 10,20; 30',
  inputLabel: 'Capacity,front slot (zero-based); queue values in logical order; value for Enqueue',
  operations: ringOps,
  run(input, operation) {
    const op = operationOf(operation, ringOps);
    const [header, text = '', argument = ''] = split(input, 3);
    const [capacity, first] = integers(header, 2, 2, 0, 8);
    if (capacity < 1 || first >= capacity) throw new LabInputError('Use capacity 1–8 and a front index inside that buffer.');
    const values = valuesOf(text);
    if (values.length > capacity) throw new LabInputError('The queue values must fit within capacity.');
    let front = first;
    let count = values.length;
    const slots: (number | string)[] = Array<number | string>(capacity).fill(empty);
    for (let i = 0; i < count; i++) slots[(front + i) % capacity] = values[i];
    const writeIndex = () => (front + count) % capacity;
    const snapshot = (note: string, active?: number) => step(note,
      array('Physical slots', slots, { front, write: writeIndex() }, active === undefined ? {} : { [active]: 'active' }),
      array('Logical FIFO order', Array.from({ length: count }, (_, i) => slots[(front + i) % capacity])),
      grid('Ring state', [['Count', count], ['Capacity', capacity]]));
    const frames = [snapshot('Front is the next readable position when the ring is nonempty. The write position uses modulo.')];
    if (op === 'Enqueue') {
      const value = numberOf(argument);
      if (count === capacity) frames.push(snapshot('The ring is full; reject enqueue without overwriting the front.'));
      else {
        const write = writeIndex();
        frames.push(snapshot(`Compute (${front} + ${count}) mod ${capacity} = ${write}; select the physical write slot.`, write));
        slots[write] = value;
        count++;
        frames.push(snapshot(`Store ${value} at slot ${write} and increment count.`, write));
      }
    } else if (op === 'Is empty' || op === 'Is full') {
      frames.push(snapshot(op === 'Is empty' ? `Is empty: ${count === 0}.` : `Is full: ${count === capacity}.`));
    } else if (!count) {
      frames.push(snapshot('The ring is empty; there is no front value.'));
    } else if (op === 'Peek') {
      frames.push(snapshot(`Read ${slots[front]} at front slot ${front} without removing it.`, front));
    } else {
      const old = front;
      const value = slots[old];
      frames.push(snapshot(`Read ${value} at the front.`, old));
      slots[old] = empty;
      front = (old + 1) % capacity;
      count--;
      frames.push(snapshot(`Clear slot ${old}; advance front to (${old} + 1) mod ${capacity} = ${front}, and decrement count.`, old));
    }
    return frames;
  },
};

const queueOps = ['Enqueue', 'Dequeue', 'Peek', 'Is empty'] as const;
const basicQueue: LabLesson = {
  id: 'queue',
  title: 'Queues',
  pattern: 'tree-bfs',
  analogy: 'Join the back of a checkout line; the cashier always serves the front.',
  detail: 'A linked queue keeps both front (head) and back (tail) pointers. Remove from the front without shifting any nodes, and append at the back.',
  cost: 'Enqueue, dequeue, peek and empty check: O(1) time. Each item stores one next link.',
  example: '4,7,9; 2',
  inputLabel: 'Initial values, front to back; value for Enqueue',
  operations: queueOps,
  run(input, operation) {
    const op = operationOf(operation, queueOps);
    const [text, argument = ''] = split(input, 2);
    const values = valuesOf(text);
    const nodes = values.map((value, i): ListNodeViz => (
      { id: String(i), label: String(value), next: i + 1 < values.length ? String(i + 1) : null }
    ));
    const snapshot = (note: string, current?: string) => step(note, listViz('Linked FIFO queue', nodes, nodes[0]?.id ?? null, nodes.at(-1)?.id ?? null, current));
    const frames = [snapshot('The head is the next item to serve; the tail is the most recent arrival.')];
    if (op === 'Enqueue') {
      const value = numberOf(argument);
      const old = nodes.at(-1);
      if (old) old.next = 'new';
      nodes.push({ id: 'new', label: String(value), next: null });
      frames.push(snapshot(old ? `Link the old tail to ${value} and advance the tail.` : `Both head and tail now point to ${value}.`, 'new'));
    } else if (op === 'Is empty') {
      frames.push(snapshot(`Is empty: ${nodes.length === 0}.`));
    } else if (!nodes.length) {
      frames.push(snapshot('The queue is empty; there is no front item.'));
    } else {
      const head = nodes[0];
      frames.push(snapshot(`Read ${head.label} at the front.`, head.id));
      if (op === 'Dequeue') {
        nodes.shift();
        frames.push(snapshot(nodes.length ? `Remove ${head.label}; the head pointer follows its next link.` :
          `Remove ${head.label}; both pointers become null.`));
      }
    }
    return frames;
  },
};

export const linearStructures = [dynamicArray, linkedLesson(false), linkedLesson(true), circularQueue, basicQueue];

const method = (operation: string, time = 'O(1)', growth: LabMethod['growth'] = 'constant', space = 'O(1) extra', input?: string): LabMethod =>
  ({ operation, name: operation, time, growth, space, input });
const preset = (operation: string, input: string, label: string, note: string): LabCase => ({ operation, input, label, note });
const linkMethods = [method('Append'), method('Prepend'), method('Delete', 'O(n) by value', 'linear'),
  method('Search', 'O(n)', 'linear'), method('Traverse', 'O(n)', 'linear')];

export const linearPractice: LabPractice = {
  'dynamic-array': {
    methods: [method('Append', 'Amortized O(1); O(n) on grow', 'linear', 'O(n) on grow'),
      method('Read', 'O(1)', 'constant', 'O(1) extra', '3; 10,20,30; 1'),
      method('Update', 'O(1)', 'constant', 'O(1) extra', '3; 10,20,30; 1,99'),
      method('Remove', 'O(n) worst case', 'linear', 'O(1) extra', '3; 10,20,30; 1')],
    cases: [preset('Append', '3; 10,20,30; 40', 'Grow a full buffer', 'Allocate six slots and copy the three live values.'),
      preset('Append', '4; 10,20; 30', 'Room to append', 'No allocation or copy is needed.'),
      preset('Read', '4; 10,20; 3', 'Read a spare slot', 'Capacity does not make slot 3 a valid element index.'),
      preset('Remove', '2; 10; 0', 'Remove the last element', 'Length falls to zero, but capacity stays two.')],
  },
  'doubly-linked-list': {
    methods: [...linkMethods, method('Traverse backward', 'O(n)', 'linear')],
    cases: [preset('Delete', '4,7,9; 7', 'Remove a middle node', 'Repair next and prev on opposite neighbors.'),
      preset('Traverse backward', '4,7,9', 'Walk backward', 'Start at the tail and stop when prev is null.'),
      preset('Delete', '4; 4', 'Remove the only node', 'Both head and tail become null.'),
      preset('Prepend', '; 7', 'Insert into an empty list', 'The new node becomes both ends.')],
  },
  'circular-linked-list': {
    methods: linkMethods,
    cases: [preset('Search', '4,7,9; 0', 'A full cycle misses', 'Follow the tail back to the head and stop.'),
      preset('Delete', '4,7,9; 4', 'Remove the head', 'The tail must now point to the successor.'),
      preset('Delete', '4; 4', 'Remove a self-link', 'The last removal leaves no head or tail.'),
      preset('Append', '; 7', 'Start a one-node ring', 'The new node points to itself.')],
  },
  'circular-queue': {
    methods: ringOps.map((op) => method(op)),
    cases: [preset('Enqueue', '4,2; 10,20; 30', 'Wrap the write index', 'The new item lands in slot zero without moving any other item.'),
      preset('Dequeue', '4,3; 10,20', 'Wrap the front index', 'After removing slot three, the front advances to slot zero.'),
      preset('Enqueue', '3,1; 10,20,30; 40', 'Reject a full ring', 'Coincident indexes plus a full count must not overwrite 10.'),
      preset('Dequeue', '3,1;', 'Reject an empty ring', 'Coincident indexes plus a zero count mean nothing can be read.')],
  },
  queue: {
    methods: queueOps.map((op) => method(op)),
    cases: [preset('Enqueue', '; 7', 'Start an empty queue', 'Set both head and tail to the new node.'),
      preset('Dequeue', '7', 'Remove the last item', 'Reset both pointers, not just the head.'),
      preset('Peek', '', 'Peek an empty queue', 'No head means there is nothing to return.')],
  },
};
