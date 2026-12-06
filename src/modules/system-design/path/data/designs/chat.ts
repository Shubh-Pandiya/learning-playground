import type { DesignProblem } from '../../types';

const d: DesignProblem = {
  id: 'chat',
  title: 'Chat (1:1 and groups)',
  level: 'SDE-2',
  prompt:
    'Design a chat app that supports 1:1 and group conversations. Messages should arrive in real time when users are online, sync when they come back online, and show sent, delivered and read status.',
  clarify: [
    'How many daily active users and messages per user per day?',
    'What is the maximum group size?',
    'Do we need delivered and read receipts, and online presence?',
    'Must message history sync across several devices per user?',
    'Is end-to-end encryption required, and do we keep history forever?',
  ],
  ref: {
    requirements: [
      {
        text: 'Functional: 1:1 and group messages (up to about 500 members), real-time delivery, offline sync, delivered and read receipts, presence.',
        why: 'Group size cap changes the fan-out design; without it you cannot size the work per message.',
        kw: ['1:1', 'group', 'receipts', 'offline', 'presence'],
      },
      {
        text: 'Non-functional: online delivery p99 under about 500 ms, no lost messages, per-conversation order preserved, high availability.',
        why: 'Ordering and durability are what make chat hard; stating them early frames the deep dives.',
        kw: ['latency', 'ordering', 'no message loss', 'durable'],
      },
      {
        text: 'Ordering is needed only within a conversation, not globally across all chats.',
        why: 'Global ordering would need a single sequencer for the whole system, which cannot scale.',
        kw: ['per conversation', 'order', 'not global'],
      },
    ],
    estimates: [
      {
        text: '50M DAU × 40 messages/day = 2B messages/day, about 23k/s average and roughly 70k/s at a 3x peak.',
        why: 'Message write rate sizes the message store and the chat service fleet.',
        kw: ['2b', '23k', 'messages per second', 'qps', 'peak'],
      },
      {
        text: 'At about 200 bytes per message, that is roughly 400 GB/day, about 146 TB/year before replication.',
        why: 'Fast-growing append-only data points to a horizontally scalable wide-column store.',
        kw: ['400 gb', 'storage', '146 tb', 'per year'],
      },
      {
        text: 'If 20% of DAU are online at peak, that is 10M open sockets; at about 50k per gateway node, roughly 200 gateway nodes.',
        why: 'Connection count, not QPS, sizes the WebSocket tier, which is a different scaling axis.',
        kw: ['connections', '10m', 'gateway nodes', 'concurrent', 'sockets'],
      },
    ],
    api: [
      {
        text: 'Client opens `wss://…/ws` with an auth token; heartbeats every about 30 s keep the connection and presence alive.',
        why: 'Without heartbeats, half-open TCP connections look alive and messages are sent into the void.',
        kw: ['websocket', 'wss', 'heartbeat', 'connect'],
      },
      {
        text: 'Send frame `{client_msg_id, conversation_id, body}`; server acks `{client_msg_id, msg_id, seq}` only after the message is stored.',
        why: '`client_msg_id` makes resends idempotent, and acking after the write means an ack implies durability.',
        kw: ['client_msg_id', 'ack', 'send', 'seq'],
      },
      {
        text: 'Receipts frame `{conversation_id, delivered_up_to_seq | read_up_to_seq}` instead of one receipt per message.',
        why: 'Per-message receipts in a 500-member group would multiply traffic hundreds of times.',
        kw: ['read receipt', 'delivered', 'up_to_seq', 'receipts'],
      },
      {
        text: 'Sync: `GET /v1/conversations/{id}/messages?after_seq=N&limit=100` to fetch missed messages after reconnect.',
        why: 'A cursor by sequence number makes catch-up exact, with no gaps or duplicates.',
        kw: ['sync', 'after_seq', 'history', 'pagination'],
      },
    ],
    data: [
      {
        text: 'Messages in a wide-column store: partition key `conversation_id` (plus a time bucket for big groups), clustering key `seq` descending.',
        why: 'Chat reads are "latest N in one conversation", which this layout serves as one sequential read.',
        kw: ['wide-column', 'cassandra', 'conversation_id', 'partition', 'seq'],
      },
      {
        text: 'Per-user inbox state: `(user_id, conversation_id) → last_read_seq, last_delivered_seq, unread_count`.',
        why: 'Receipts and unread badges come from these cursors, not from scanning messages.',
        kw: ['inbox', 'last_read_seq', 'unread', 'cursor'],
      },
      {
        text: 'Session registry in Redis: `user_id → {gateway_id, device_id}` with a TTL refreshed by heartbeats.',
        why: 'The chat service must find which gateway holds a recipient\'s socket; TTL cleans up dead sessions.',
        kw: ['session registry', 'redis', 'user to gateway', 'ttl'],
      },
      {
        text: 'Conversation membership table `(conversation_id, user_id, role)`, cached because every message reads it.',
        why: 'Reading members from the DB on every group message would put the hot path on the DB.',
        kw: ['members', 'membership', 'group table'],
      },
    ],
    hld: [
      {
        text: 'Clients hold WebSockets to stateful gateways behind an L4 load balancer; gateways forward frames to stateless chat services.',
        why: 'Separating connection handling from logic lets you deploy logic without dropping millions of sockets.',
        kw: ['websocket gateway', 'stateful', 'l4', 'load balancer'],
      },
      {
        text: 'Chat service assigns `seq`, persists the message, acks the sender, looks up members and their gateways, and forwards.',
        why: 'Persist-then-forward means a crash never loses a message the sender saw acked.',
        kw: ['chat service', 'persist', 'forward', 'lookup'],
      },
      {
        text: 'Offline recipients get a mobile push notification; they fetch the messages via sync when the app opens.',
        why: 'Push carries a hint, not the source of truth; the message store is.',
        kw: ['offline', 'push notification', 'apns', 'fcm'],
      },
    ],
    deep: [
      {
        text: 'Ordering: route each conversation to one owner (hash of `conversation_id`), which assigns increasing `seq`; clients sort by `seq`.',
        why: 'Ordering by client timestamps fails under clock skew; one sequencer per conversation is simple and scales.',
        kw: ['sequence number', 'ordering', 'single writer', 'monotonic'],
      },
      {
        text: 'Offline sync: each device stores its last `seq` per conversation and calls sync with `after_seq` on reconnect.',
        why: 'Without a per-device cursor, a second device or reinstall cannot know which messages it missed.',
        kw: ['offline sync', 'reconnect', 'last seq', 'multi-device'],
      },
      {
        text: 'Group fan-out: store the message once, then deliver to each online member\'s gateway; huge channels use pull instead of push.',
        why: 'Copying the message per member multiplies storage by group size.',
        kw: ['group fan-out', 'store once', 'members', 'pub/sub'],
      },
      {
        text: 'Presence: heartbeats with a TTL of about 60 s; publish changes only to contacts with the chat open, debounced.',
        why: 'Broadcasting every online/offline flip to all contacts can create more traffic than messages.',
        kw: ['presence', 'online', 'heartbeat', 'debounce'],
      },
    ],
    tradeoffs: [
      {
        text: 'WebSockets give low latency and server push but need stateful gateways; long polling is simpler but costs more per message.',
        why: 'The choice of transport shapes the whole connection tier and its failure modes.',
        kw: ['websocket', 'long polling', 'stateful', 'sse'],
      },
      {
        text: 'Per-conversation sequence gives exact order and easy sync but makes each conversation a single-writer hot spot for big groups.',
        why: 'Naming where the design strains shows you understand its limits.',
        kw: ['sequencer', 'hot spot', 'order', 'big groups'],
      },
      {
        text: 'End-to-end encryption protects content but blocks server-side search and makes multi-device sync harder.',
        why: 'Product requirements like search and encryption conflict; you must state which one wins.',
        kw: ['end-to-end', 'encryption', 'e2e', 'search'],
      },
    ],
    failures: [
      {
        text: 'Gateway crash: clients reconnect with jittered backoff to another node, registry entries expire, and clients sync from last `seq`.',
        why: 'Without jitter, a crashed node\'s 50k clients reconnect at once and can knock over the next node.',
        kw: ['reconnect', 'jitter', 'gateway crash', 'backoff'],
      },
      {
        text: 'Sender retries after a lost ack; the server dedups on `client_msg_id` so the message is stored once.',
        why: 'Mobile networks drop acks often; without dedup, users see doubled messages.',
        kw: ['duplicate', 'dedup', 'retry', 'client_msg_id'],
      },
      {
        text: 'Huge groups make one partition hot; split by time bucket and use pull-based delivery for very large channels.',
        why: 'An unbounded partition slows reads and compaction for that conversation.',
        kw: ['hot partition', 'time bucket', 'large group'],
      },
      {
        text: 'Deploys drain gateways gradually, telling clients to reconnect over minutes instead of all at once.',
        why: 'Restarting all gateways together causes a reconnect storm that looks like an outage.',
        kw: ['drain', 'deploy', 'reconnect storm'],
      },
    ],
  },
  diagram: {
    type: 'layers',
    title: 'Chat system',
    layers: [
      { name: 'Clients', items: ['Mobile / web app', 'Local DB: last seq per chat'], tone: 'neutral' },
      { name: 'Connection tier', items: ['L4 load balancer', 'WebSocket gateways (stateful)', 'Heartbeats + presence'], tone: 'info' },
      { name: 'Chat services', items: ['Chat service: assign seq, persist', 'Session registry: user → gateway', 'Group fan-out', 'Push for offline users'], tone: 'accent' },
      { name: 'Storage', items: ['Messages by conversation_id', 'Inbox cursors: last read seq', 'Members table + cache', 'Media in object store'], tone: 'violet' },
    ],
    caption: 'Persist, ack, then forward; sequence numbers per conversation drive order and sync.',
  },
  narration: [
    { say: 'Each app keeps one WebSocket open and remembers the last sequence number it saw in every conversation.', focus: ['Clients'] },
    { say: 'The L4 load balancer pins the socket to a gateway. Heartbeats every 30 s keep it alive and update presence.', focus: ['Connection tier'] },
    { say: 'A sent message goes to the chat service that owns the conversation. It assigns the next seq, writes the message, and acks the sender with the seq.', focus: ['Chat services', 'Storage'] },
    { say: 'The service reads the members, asks the session registry which gateways hold their sockets, and forwards the message. Offline members get a push notification.', focus: ['Chat services', 'Connection tier'] },
    { say: 'Receivers send delivered and read receipts as "up to seq N", which update inbox cursors. On reconnect, a client syncs everything after its last seq.', focus: ['Clients', 'Storage'] },
  ],
  decisions: [
    {
      decision: 'Order messages by a per-conversation sequence number assigned by one owner.',
      gain: 'Exact order, simple gap detection and easy sync by `after_seq`.',
      lose: 'Each conversation has a single writer, which can be a hot spot for very large groups.',
      wrongWhen: 'Very large broadcast channels, where approximate time ordering and pull delivery work better.',
    },
    {
      decision: 'Store messages in a wide-column store partitioned by conversation.',
      gain: 'High write throughput and fast "latest N messages" reads.',
      lose: 'No cross-conversation queries or transactions; search needs a separate index.',
      wrongWhen: 'Volume is small, where a relational DB with an index is simpler to run.',
    },
    {
      decision: 'Split stateful WebSocket gateways from stateless chat services.',
      gain: 'Logic deploys do not drop connections, and each tier scales on its own axis.',
      lose: 'An extra hop and a session registry to keep accurate.',
      wrongWhen: 'A small app where one service holding sockets is simpler.',
    },
  ],
  pitfalls: [
    'Ordering by client timestamps, which breaks under clock skew.',
    'Acking the sender before the message is durably stored.',
    'Sending one receipt per message per member in large groups.',
    'Ignoring reconnect storms and multi-device sync.',
  ],
  kinds: ['ws-gateway', 'lb', 'service', 'registry', 'cache', 'nosql', 'pubsub', 'object-store'],
  patterns: ['pub-sub', 'notification-fanout', 'sharding', 'idempotency', 'distributed-ids'],
  read: [
    {
      title: 'How Discord stores billions of messages',
      url: 'https://discord.com/blog/how-discord-stores-billions-of-messages',
      note: 'Partitioning messages by channel and time bucket in a wide-column store.',
      free: true,
    },
    {
      title: 'Real-time messaging (Slack engineering)',
      url: 'https://slack.engineering/real-time-messaging/',
      note: 'How Slack routes messages through gateway and channel servers.',
      free: true,
    },
    {
      title: 'RFC 6455: The WebSocket Protocol',
      url: 'https://www.rfc-editor.org/rfc/rfc6455',
      note: 'The handshake, framing, and ping/pong used for heartbeats.',
      free: true,
    },
  ],
};

export default d;
