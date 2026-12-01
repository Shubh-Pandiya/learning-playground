import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'ws-gateway',
  covers: ['client-polling'],
  eli5: {
    analogy: 'The hotel switchboard that calls your room',
    story: [
      'Imagine waiting for a parcel at a hotel. You could walk to the front desk every two minutes and ask "anything for me?". Most trips are wasted, the desk gets crowded, and on average you still hear about the parcel a minute late. That is **polling**.',
      'A better hotel keeps a phone line open to every room. When a parcel arrives, the switchboard rings your room at once. Nobody queues at the desk, and you hear within seconds. The cost moves elsewhere: the switchboard must keep thousands of lines open and know which line reaches which guest.',
      'A WebSocket gateway is that switchboard. It holds one long-lived connection per user, remembers which server holds which user, and turns "send this to user 42" into a write on the right socket. The hard parts are the edges: lines that go quiet, lines that drop all at once, and guests who cannot keep up.',
    ],
    mapping: [
      { everyday: 'Walking to the desk to ask', technical: '**Short polling**: `GET /updates` on a timer, usually answered "nothing new".' },
      {
        everyday: 'An open phone line to each room',
        technical: 'A persistent **WebSocket** or **SSE** connection held by a gateway node, one per client tab or app.',
      },
      {
        everyday: 'The switchboard’s room directory',
        technical: 'The **connection registry** and **pub/sub backplane** that map a user or channel to the gateway nodes holding its sockets.',
      },
      {
        everyday: 'Saying "still there?" on a silent line',
        technical: '**Heartbeats** (WebSocket ping/pong or app-level pings) that keep NAT and load balancer idle timers alive and detect dead peers.',
      },
      {
        everyday: 'Calling back and asking "what did I miss?"',
        technical: '**Resume**: the client reconnects with its last sequence number or `Last-Event-ID`, and the server replays the gap.',
      },
      {
        everyday: 'A guest who never picks up the phone',
        technical: 'A **slow consumer**: its send queue grows until the gateway drops messages or closes the connection.',
      },
    ],
    terms: [
      { term: 'Full-duplex', means: 'Both sides can send at any time on the same connection, without waiting for the other.' },
      {
        term: 'Upgrade handshake',
        means: 'An HTTP request with `Upgrade: websocket` that the server answers with `101 Switching Protocols`, turning the TCP connection into a WebSocket.',
      },
      {
        term: 'Frame',
        means: 'One WebSocket unit on the wire: a small header (opcode, length, mask) plus payload. Text, binary, ping, pong and close are frame types.',
      },
      { term: 'Idle timeout', means: 'How long a load balancer, proxy or NAT keeps a silent connection before quietly dropping it.' },
      { term: 'Backplane', means: 'A shared message bus (Redis Pub/Sub, NATS, Kafka) that lets any gateway node publish to sockets held by other nodes.' },
      { term: 'Fan-out', means: 'Turning one published message into many deliveries, one per subscribed connection.' },
      { term: 'Sequence number', means: 'A per-stream counter on every event so a client can say exactly which event it saw last.' },
      { term: 'Thundering herd', means: 'Many clients doing the same thing at the same instant, such as reconnecting after a server dies.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'Connect, subscribe, deliver, heartbeat, resume',
      alt: 'The client sends an HTTP Upgrade request through an L4 load balancer to a gateway. The gateway authenticates, answers 101, registers the connection and subscribes to the backplane. A backend publishes an event; the backplane delivers it to every subscribed gateway, which writes a frame to each socket. Pings keep the line alive; after a drop the client reconnects with its last sequence number and the gateway replays the gap.',
      art: `
 Client        L4 LB      Gateway gw3      Backplane    Backend
   |--GET /ws Upgrade-->|---->|               |            |
   |                    |     | 1 auth token  |            |
   |<-----101 Switching Protocols----|        |            |
   |                    |     | 2 registry:   |            |
   |                    |     |   u42 -> gw3  |            |
   |                    |     |--3 SUB room:7->|           |
   |                    |     |               |<-PUB room:7-|
   |                    |     |<-4 event seq=91|           |
   |<====5 frame seq=91=========|              |            |
   |<-----6 ping----------------|  every ~25 s |            |
   |------pong----------------->|              |            |
   x  network drop              | 7 unregister |            |
   |--GET /ws?resume=91-------->| 8 replay 92..|            |
`,
    },
    layers: [
      {
        layer: 'Protocol',
        detail:
          'RFC 6455 starts with an HTTP/1.1 `GET` carrying `Upgrade: websocket` and `Sec-WebSocket-Key`; the server proves it understood by returning `Sec-WebSocket-Accept` (a SHA-1 of the key plus a fixed GUID) with status 101. After that, data flows as frames. Client-to-server frames are masked; ping/pong/close are control frames. RFC 8441 runs WebSockets over HTTP/2 with extended `CONNECT`, so many sockets can share one TCP connection.',
      },
      {
        layer: 'Memory',
        detail:
          'Cost is per **open connection**, not per message: a file descriptor, kernel socket buffers, TLS state, a user-space read buffer, a send queue and subscription entries. Typical figures are tens of KB per idle connection; per-connection compression state (`permessage-deflate` with context takeover) can add far more. Tuning `SO_SNDBUF`/`SO_RCVBUF` and pooling buffers decides whether a node holds 100k or 1M sockets.',
      },
      {
        layer: 'CPU',
        detail:
          'Gateways use an event loop per core (`epoll`/`kqueue`) or lightweight processes (BEAM, goroutines). Idle sockets cost almost no CPU; the hot spots are TLS handshakes during reconnect storms, JSON encoding during fan-out, and compression. Encoding one broadcast once and writing the same bytes to many sockets saves most of the fan-out CPU.',
      },
      {
        layer: 'Network',
        detail:
          'Every hop has an idle timer: AWS ALB defaults to 60 s, NGINX `proxy_read_timeout` defaults to 60 s, and home or mobile NATs can be shorter. A heartbeat below the smallest timer keeps the path open. The L4 tier should balance new connections by least-connections, because round robin ignores how long each connection lives.',
      },
      {
        layer: 'Data structure',
        detail:
          'Each node keeps `connId -> socket` and `topic -> set(connId)` maps in memory. A shared **registry** (`userId -> [node, connId]`, often Redis with a TTL refreshed by heartbeat) answers "where is user 42?". A per-stream ring buffer of recent events, indexed by sequence number, makes resume cheap.',
      },
      {
        layer: 'Control plane',
        detail:
          'Deploys and scale-in must **drain**: stop accepting, tell clients to reconnect elsewhere with jitter, wait, then close. Autoscaling uses connection count and memory, not request rate. Rebalancing after scale-out happens by recycling old connections (max connection age), not by moving live sockets, which is not possible.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Transports: how an update reaches the client',
      intro:
        'Interviewers expect you to compare polling, long polling, SSE, WebSocket and platform push. **Short polling is the anti-pattern this curriculum folds in**: it is fine for rare changes, and it becomes expensive when many clients poll often. The lab puts numbers on each option.',
      strategies: [
        {
          name: 'Short polling (client polling)',
          plain: 'The client asks the server "anything new?" on a fixed timer, and the server answers right away, usually with nothing.',
          how: [
            'Client runs `setInterval(fetch("/updates?since=t"), N)`.',
            'Server runs the full request path: TLS, load balancer, auth, a database or cache query.',
            'Server returns new items or an empty list; the client waits N seconds and repeats.',
            'Load is `clients / interval` whether or not anything changed; average staleness is about `interval / 2`.',
          ],
          diagram: {
            title: 'Short polling: most answers are empty',
            alt: 'A client sends a request every two seconds. The first three answers are empty; the event arrives between polls and is only seen on the fourth poll, almost two seconds late.',
            art: `
 client   t=0    t=2    t=4    t=6
   |--GET-->|--GET-->|--GET-->|--GET-->
   |<--[]---|<--[]---|<--[]---|<-[e1]--
                          ^
                  e1 happens at t=4.1,
                  seen at t=6 (late 1.9 s)

 load = clients / interval  (1M / 2 s = 500k req/s)
`,
          },
          pros: [
            'Works through every proxy, CDN, firewall and HTTP library.',
            'Stateless servers: any node can answer any poll; easy to scale and cache.',
            'Simple failure model: a missed poll is retried by the next tick.',
          ],
          cons: [
            'Cost grows with `clients / interval`, not with real changes; the lab shows 99.3% empty responses at a 2 s interval.',
            'Latency is tied to the interval: halve the staleness and you double the load.',
            'Clients that start together (after an outage or a deploy) poll in lockstep and hit the database as a herd.',
            'Drains mobile battery and data because the radio wakes on every poll.',
          ],
          useCases: [
            'Job status pages that change every few minutes.',
            'Small internal dashboards with tens of users.',
            'Fallback when a network blocks long-lived connections.',
          ],
          avoidWhen: 'Avoid it for per-user data polled every few seconds by many clients, or for anything that needs sub-second freshness.',
        },
        {
          name: 'Conditional polling (ETag and server-set interval)',
          plain: 'Still polling, but an unchanged answer is a tiny "304 Not Modified" and the server tells clients how often they may ask.',
          how: [
            'Server returns a version tag: `ETag: "v91"`, plus a hint such as `X-Poll-Interval: 60`.',
            'Client sends `If-None-Match: "v91"` on the next poll.',
            'Server compares the tag with a cached version number (O(1), no DB query) and returns `304` with no body if unchanged.',
            'Server raises the interval under load; clients add random jitter to each wait.',
          ],
          diagram: {
            title: 'Conditional polling with ETag',
            alt: 'The client sends If-None-Match with version v91. The server checks a cached version counter, finds it unchanged and replies 304 with an empty body and a poll interval of 60 seconds. Later the version is v92, so it replies 200 with the new data.',
            art: `
 client                      server (version cache)
   |--GET  If-None-Match:v91-->| v91 == v91 ?
   |<--304, X-Poll-Interval:60-|  yes: no body, no DB
   |   wait 60 s + jitter      |
   |--GET  If-None-Match:v91-->| now v92
   |<--200 ETag:v92 + data-----|  read changes once
`,
          },
          pros: [
            'Keeps the infrastructure friendliness of polling while making empty answers almost free.',
            'The server controls the rate (`X-Poll-Interval`), so it can shed load during incidents.',
            'Shared resources can be cached by a CDN, so the origin sees roughly `POPs / TTL` requests.',
          ],
          cons: [
            'Still one request per client per interval; it lowers cost per request, not request count.',
            'Latency is still about half the interval.',
            'Needs a cheap version source (a counter in cache) or the 304 path still hits the database.',
          ],
          useCases: [
            'Public APIs consumed by third parties (GitHub’s events API uses ETag plus `X-Poll-Interval`).',
            'Config or feature-flag refresh every 30–60 s.',
          ],
          avoidWhen: 'Avoid it when updates must arrive within a second or two; push is cheaper at that freshness.',
        },
        {
          name: 'Long polling',
          plain: 'The client asks "anything new?" and the server holds the question open until something happens or a timeout passes.',
          how: [
            'Client sends `GET /updates?cursor=91`.',
            'Server parks the request (a waiter keyed by user or topic) instead of answering.',
            'When an event arrives, the server answers at once; if nothing happens within about 25 s, it answers empty.',
            'Client immediately sends the next request with the new cursor.',
          ],
          diagram: {
            title: 'Long polling: the server waits to answer',
            alt: 'The client sends a request that the server holds open. An event arrives eight seconds later and the server answers immediately. The client sends a new request right away. When nothing happens for 25 seconds the server returns an empty answer.',
            art: `
 client                     server
   |--GET ?cursor=91-------->|  park request
   |        ... 8 s ...      |<-- event e92
   |<--200 [e92] cursor=92---|  answer now
   |--GET ?cursor=92-------->|  park again
   |        ... 25 s ...     |  nothing happened
   |<--200 [] cursor=92------|  timeout < LB idle
`,
          },
          pros: ['Near-push latency over plain HTTP; works where WebSockets are blocked.', 'No new protocol: normal auth, logging and load balancers.'],
          cons: [
            'Each held request ties up a connection and, on thread-per-request servers, a thread.',
            'A burst of events causes a burst of re-requests (one round trip per batch).',
            'The hold must stay below every idle timeout on the path, or proxies cut it.',
            'Ordering and duplicates need a cursor, as with any reconnecting transport.',
          ],
          useCases: [
            'Fallback transport in realtime libraries when WebSocket fails.',
            'Message queues: Amazon SQS `WaitTimeSeconds` up to 20 s.',
            'Moderate-rate notifications on stacks without WebSocket support.',
          ],
          avoidWhen: 'Avoid it for high-frequency bidirectional traffic such as games or collaborative cursors; the per-batch round trip and headers add up.',
        },
        {
          name: 'Server-Sent Events (SSE)',
          plain: 'The client opens one normal HTTP request and the server keeps streaming small text events down it.',
          how: [
            'Browser calls `new EventSource("/stream")`; the response is `Content-Type: text/event-stream`.',
            'Server writes events as lines: `id: 92`, `event: msg`, `data: {...}`, then a blank line.',
            'On a drop, the browser reconnects automatically after the `retry:` time and sends `Last-Event-ID: 92`.',
            'Server resumes from event 93.',
          ],
          diagram: {
            title: 'SSE: one-way stream over HTTP',
            alt: 'The client opens an HTTP request with an Accept header for event streams. The server keeps the response open and writes events with ids 91 and 92. After a drop, the browser reconnects with Last-Event-ID 92 and the server continues from 93.',
            art: `
 client                          server
   |--GET /stream (event-stream)--->|
   |<--- id:91 data:{...} ----------|
   |<--- id:92 data:{...} ----------|
   x  drop                          |
   |  wait retry: ms (browser does it)
   |--GET /stream Last-Event-ID:92->|
   |<--- id:93 data:{...} ----------|
`,
          },
          pros: [
            'Plain HTTP: works with existing auth, CDNs that support streaming, and HTTP/2 multiplexing.',
            'Reconnect and resume (`Last-Event-ID`) are built into the browser API.',
            'Simpler than WebSocket for server-to-client feeds such as notifications or LLM token streams.',
          ],
          cons: [
            'One-way: client-to-server messages need separate HTTP requests.',
            'Text only (binary must be encoded).',
            'Over HTTP/1.1 browsers allow only about six connections per origin, so many tabs can exhaust them; HTTP/2 removes this limit.',
          ],
          useCases: ['Live notifications and activity feeds.', 'Streaming AI responses token by token.', 'Live scores and dashboards.'],
          avoidWhen: 'Avoid it when clients send frequent messages too (chat typing, games, collaborative editing); use WebSocket.',
        },
        {
          name: 'WebSocket',
          plain: 'After one HTTP handshake, the client and server keep a two-way pipe open and either side can send a message at any time.',
          how: [
            'Client sends `GET /ws` with `Upgrade: websocket`; server replies `101 Switching Protocols`.',
            'Both sides exchange framed messages (text or binary) on the same TCP connection.',
            'Control frames (ping, pong, close) manage liveness and clean shutdown.',
            'The gateway authenticates once at connect time and keeps per-connection state (user, subscriptions, last sequence).',
          ],
          diagram: {
            title: 'WebSocket: upgrade once, then frames both ways',
            alt: 'An HTTP GET with an Upgrade header is answered with 101 Switching Protocols. After that the client and server send frames in both directions on the same connection, plus ping and pong control frames.',
            art: `
 client                         gateway
   |--GET /ws Upgrade:websocket--->|
   |<--101 Switching Protocols-----|
   |==== one TCP connection =======|
   |--[text] {"type":"typing"}---->|
   |<-[text] {"msg":"hi"} seq=92---|
   |<-[ping]-----------------------|
   |--[pong]---------------------->|
   |--[close 1000]---------------->|
`,
          },
          pros: [
            'Lowest latency in both directions with a few bytes of framing per message.',
            'Binary support (Protobuf, MessagePack) and optional compression.',
            'One connection carries chat, presence, typing and acks.',
          ],
          cons: [
            'Stateful servers: deploys, scaling and balancing become connection-management problems.',
            'Every proxy and load balancer on the path must allow Upgrade and long idle times.',
            'No built-in resume, acks or ordering across reconnects; you build them.',
            'Authentication tokens can expire while the connection lives on.',
          ],
          useCases: [
            'Chat and presence (Slack keeps a persistent WebSocket per client).',
            'Collaborative editing (Figma syncs document updates over WebSockets).',
            'Multiplayer games and trading screens.',
          ],
          avoidWhen: 'Avoid it for server-to-client-only feeds where SSE is simpler, or for mobile apps in the background where the OS kills sockets.',
        },
        {
          name: 'Mobile push notifications (APNs / FCM)',
          plain:
            'When the app is closed or in the background, the phone’s operating system keeps one shared connection to Apple or Google, and your server asks them to deliver the message.',
          how: [
            'The app registers and gets a device token; your backend stores `userId -> tokens`.',
            'For an offline user, the backend sends the payload to APNs or FCM over HTTPS.',
            'The OS wakes the device or shows a notification; the app then fetches full data over the API or reopens its socket.',
          ],
          diagram: {
            title: 'Gateway online, platform push offline',
            alt: 'An event for user 42 first checks the registry. If the user has a live socket, the gateway delivers it. Otherwise the backend sends it to APNs or FCM, which deliver it to the device through the operating system connection.',
            art: `
 event for u42 --> registry: u42 online?
                     |yes              |no
                     v                 v
                [gateway]        [APNs / FCM]
                     |                 |
              socket frame      OS-held connection
                     v                 v
                  app open       notification, app
                                 wakes and syncs
`,
          },
          pros: [
            'Works when your app is not running; the OS shares one connection for all apps, which saves battery.',
            'No sockets to hold for background users.',
          ],
          cons: [
            'Delivery can be delayed, throttled or collapsed by the platform; not suitable for exact ordering.',
            'Payload size limits; tokens expire and must be cleaned up.',
          ],
          useCases: ['Message alerts for offline chat users.', 'Order and ride status updates on phones.'],
          avoidWhen: 'Avoid it as the main channel for an open, active app; the in-app socket is faster and ordered.',
        },
      ],
    },
    {
      name: 'Routing and fan-out across gateway nodes',
      intro:
        'With more than one gateway node, the sender and the receiver are usually on **different** nodes. These strategies answer "which nodes hold sockets that care about this message?" and how to copy it to all of them without one node melting.',
      strategies: [
        {
          name: 'Pub/sub backplane (topic fan-out)',
          plain:
            'Every gateway subscribes to the topics its connected users care about, and a publisher sends each message once to a shared bus that copies it to those gateways.',
          how: [
            'On connect, the gateway subscribes to topics such as `user:42` and `room:7` on Redis Pub/Sub, NATS or Kafka.',
            'A backend publishes an event to `room:7` once.',
            'The bus delivers it to every gateway subscribed to `room:7`.',
            'Each gateway writes the frame to its local sockets in that room.',
          ],
          diagram: {
            title: 'Backplane fan-out',
            alt: 'A backend publishes one message to topic room 7 on the backplane. The backplane delivers it to gateways 1 and 3, which have members of room 7, but not to gateway 2. Each gateway writes to its local sockets.',
            art: `
            [backend] --PUB room:7--> [ backplane ]
                                       |    .    |
                          SUB room:7   |    .    |  SUB room:7
                                       v    .    v
                                    [gw1] [gw2] [gw3]
                                     |  |    no   |
                                    s1  s2  sub   s9
`,
          },
          pros: [
            'Senders need not know where receivers are.',
            'Any gateway can serve any user, so no sticky routing.',
            'Scales to many nodes with a sharded bus.',
          ],
          cons: [
            'Redis Pub/Sub is at-most-once: a gateway that is disconnected from Redis misses messages, so you still need resume from durable history.',
            'Every gateway with one member of a big room receives every message of that room.',
            'The bus becomes a shared dependency; size it for peak fan-out, not average.',
          ],
          useCases: [
            'Chat rooms and channels.',
            'Centrifugo’s Redis or NATS broker works this way: publish to any node, the broker delivers to every node.',
            'Live dashboards keyed by entity id.',
          ],
          avoidWhen: 'Avoid a single unsharded bus for very large fleets with huge rooms; shard topics or use a tiered fan-out.',
        },
        {
          name: 'Connection registry with direct routing',
          plain: 'Keep a shared lookup of which gateway holds each user, and send a user’s message straight to that one gateway.',
          how: [
            'On connect the gateway writes `user:42 -> {node: gw3, conn: c17}` with a TTL (for example 90 s).',
            'The heartbeat refreshes the TTL; disconnect deletes the entry.',
            'To deliver to user 42, look up the registry and RPC (or publish to the node’s own topic `node:gw3`).',
            'If no entry exists, the user is offline: store the message and fall back to platform push.',
          ],
          diagram: {
            title: 'Registry lookup then point-to-point',
            alt: 'A sender asks the registry where user 42 is; the registry answers gateway 3, connection 17. The message is sent only to gateway 3, which writes it to the user socket.',
            art: `
  [sender svc] --1 where is u42?--> [registry]
        |      <--2 gw3 / c17 -----    (TTL 90 s)
        |
        '--3 deliver(u42, msg)--> [gw3] --4 frame--> u42
                                  [gw1] [gw2] see nothing
`,
          },
          pros: [
            '1:1 messages touch one node only.',
            'Gives a cheap presence signal (online if the entry exists).',
            'Works with multiple devices: store a set of connections per user.',
          ],
          cons: [
            'A stale entry (node died before deleting) sends messages into a void until the TTL expires.',
            'Registry writes on every connect and reconnect: reconnect storms become registry storms.',
            'Two lookups per message if you are not careful; cache entries briefly on senders.',
          ],
          useCases: ['Direct messages and per-user notifications.', 'Presence ("online" dots).'],
          avoidWhen: 'Avoid it for broadcast to large rooms; per-recipient lookups do not scale there, use topic fan-out.',
        },
        {
          name: 'Channel sharding by consistent hashing',
          plain:
            'Give each channel an owner server picked by hashing the channel id, so all messages for that channel go through one place that then fans out.',
          how: [
            'Hash `channelId` onto a consistent hash ring of channel servers.',
            'Gateways subscribe to the owning channel server for each channel their users are in.',
            'A message goes gateway -> owning channel server -> every subscribed gateway -> sockets.',
            'If a channel server dies, the ring moves only its channels to other servers.',
          ],
          diagram: {
            title: 'Channel servers on a hash ring',
            alt: 'Gateway A receives a message for channel C123, hashes it to channel server CS2 and forwards it. CS2 sends it to all gateways subscribed to C123, which deliver it to their sockets.',
            art: `
  client --ws--> [GS-a] --hash(C123)--> [CS2]
                                        /  |  \\
                                       v   v   v
                                   [GS-a][GS-b][GS-c]
                                     |     |     |
                                  sockets in channel C123

  ring: CS1 .. CS2 .. CS3 ..  one owner per channel
`,
          },
          pros: [
            'One owner per channel gives a natural ordering point for that channel.',
            'Hot state (recent history) stays in the owner’s memory.',
            'Losing one server moves only its share of channels.',
          ],
          cons: ['The owner of a very hot channel is a hot spot.', 'Needs a ring manager and service discovery; misconfigured rings misroute.'],
          useCases: ['Slack maps each channel to a Channel Server by consistent hashing; Gateway Servers subscribe to them and broadcast to sockets.'],
          avoidWhen: 'Avoid it for a small fleet where a pub/sub backplane already meets latency and ordering needs.',
        },
        {
          name: 'Hierarchical relay fan-out for huge rooms',
          plain:
            'For a room with hundreds of thousands of members, split delivery into a tree: one owner sends to a few relays, each relay sends to a slice of the members.',
          how: [
            'The room owner keeps only a list of relay nodes, not every member.',
            'Each relay owns a slice of members (for example 10–20k) and their gateways.',
            'One message: owner -> R relays -> gateways -> sockets.',
            'Shrink what you send: passive members get batched or summarised events; presence is sampled.',
          ],
          diagram: {
            title: 'Two-level fan-out tree',
            alt: 'A room owner sends a message to three relays. Each relay forwards it to the gateways holding its slice of members, so no single process sends to all members directly.',
            art: `
                    [room owner]
                   /     |      \\
               [relay1] [relay2] [relay3]
               /   \\     /  \\     /   \\
            [gw] [gw] [gw] [gw] [gw]  [gw]
             ~20k members per relay slice

  work per node ~ members / relays, not members
`,
          },
          pros: ['Bounds per-process work and memory for giant rooms.', 'Relays can be added as the room grows.'],
          cons: [
            'Extra hop adds a little latency.',
            'More moving parts: relay failure must reassign its slice.',
            'Total fan-out bytes stay the same; only their placement changes.',
          ],
          useCases: ['Very large community servers and live-event chats.', 'Broadcast channels with 100k+ online members.'],
          avoidWhen: 'Avoid it for rooms of a few hundred people; the simple backplane is cheaper and easier to reason about.',
        },
      ],
    },
    {
      name: 'Connection health and recovery',
      intro:
        'Long-lived connections break: Wi-Fi switches, NATs forget, gateways deploy. These strategies keep the line alive, notice when it is dead, bring clients back **without** a stampede, and fill the gap of missed events.',
      strategies: [
        {
          name: 'Heartbeat (ping/pong keepalive)',
          plain: 'Send a tiny "are you there?" message on a timer so quiet lines stay open and dead lines are noticed quickly.',
          how: [
            'Server sends a WebSocket ping every `H` seconds (or an app-level `{"type":"ping"}`); the client must answer pong.',
            'Pick `H` below the smallest idle timeout on the path (ALB and NGINX default to 60 s, so about 25–30 s).',
            'If no pong (or no data) arrives within about `2 * H`, close the socket and clean up registry and subscriptions.',
            'Clients also watch: no server message for `2 * H` means reconnect.',
          ],
          diagram: {
            title: 'Heartbeat below the idle timeout',
            alt: 'A timeline shows a 60 second load balancer idle timer. Pings every 25 seconds reset it before it expires. Without pings, a quiet period longer than 60 seconds lets the load balancer silently drop the connection.',
            art: `
 LB idle timer: 60 s
 with pings:  |ping|----25s----|ping|----25s----|ping|
              timer reset each time: stays open

 no pings:    |msg|--------------70 s quiet------->x
                                          LB drops it,
                                          neither side knows
`,
          },
          pros: [
            'Prevents silent drops by middleboxes.',
            'Detects dead clients so memory and registry entries are freed.',
            'Gives an RTT measurement for free.',
          ],
          cons: [
            'At 10M connections and 30 s, that is about 330k pings per second fleet-wide.',
            'Pings wake mobile radios; mobile clients often use longer intervals plus OS push.',
          ],
          useCases: ['Every WebSocket or SSE deployment behind load balancers or NAT (SSE servers send `:` comment lines as keepalives).'],
          avoidWhen:
            'Do not skip it; tune it instead. Avoid intervals above the path’s idle timeout: the lab shows a 90 s heartbeat behind a 60 s timeout still loses every quiet connection.',
        },
        {
          name: 'Reconnect with exponential backoff and full jitter',
          plain:
            'When the connection drops, wait a random time that grows after each failure before trying again, so thousands of clients do not all retry at the same instant.',
          how: [
            'Attempt k waits `random(0, min(cap, base * 2^k))` (full jitter); for example base 1 s, cap 30 s.',
            'Add an initial random spread (0–20 s) when the server asks clients to reconnect after a drain.',
            'Reset k after a connection has stayed healthy for a while.',
            'Server side: limit accepted new connections per second per node and return a retry hint when full.',
          ],
          diagram: {
            title: 'Fixed retry vs jittered backoff',
            alt: 'With fixed one second retries, all 50,000 clients hit the gateways every second in a wall of attempts. With exponential backoff and full jitter, attempts spread out over time and stay near the accept capacity.',
            art: `
 attempts/s  fixed 1 s           full jitter + spread
 50k |#  #  #  #  #           |
     |#  #  #  #  #           |
  5k |#  #  #  #  #           |####
  2k |#  #  #  #  # cap ...   |##########......
     +--------------> t       +--------------> t
      same herd every second   spread under cap
`,
          },
          pros: ['Turns a synchronised herd into a smooth ramp near capacity (the lab: 101k vs 650k attempts).', 'Cheap: a few lines of client code.'],
          cons: [
            'Clients reconnect a little later on average.',
            'Old app versions with fixed retries stay dangerous; you cannot fix clients you already shipped, so the server must also rate-limit.',
          ],
          useCases: ['Every realtime client SDK.', 'Recovery after a gateway crash, deploy or regional failover.'],
          avoidWhen: 'Avoid plain exponential backoff without jitter: all clients still retry in synchronised waves (the lab never finishes within 600 s).',
        },
        {
          name: 'Session resume with sequence numbers (replay buffer)',
          plain: 'Number every event; after a reconnect the client says "last I saw was 91" and the server sends 92 onward instead of everything.',
          how: [
            'Each stream (user or room) assigns a monotonically increasing `seq` to events.',
            'The server keeps recent events in a bounded buffer (ring buffer, Redis Stream, Kafka topic) per stream.',
            'The client reconnects with `resume=91` (or SSE `Last-Event-ID: 91`).',
            'If 92 is still in the buffer, replay the gap; if not, reply "too old" and the client does a full state sync over the API.',
          ],
          diagram: {
            title: 'Resume from a sequence number',
            alt: 'The server keeps the last 500 events in a buffer, from 400 to 899. A client that saw event 850 reconnects and receives 851 to 899. A client that saw 300 is too old and must do a full sync.',
            art: `
 replay buffer (last 500):  [400 .......... 899]

 client A: last seen 850 --> replay 851..899   ok
 client B: last seen 300 --> 301 not in buffer
                             -> "resync" -> GET /state

 delivery = at-least-once; client drops seq <= last
`,
          },
          pros: [
            'Short disconnects cost a tiny replay, not a full reload.',
            'Gives at-least-once delivery across reconnects when combined with client de-duplication by seq.',
            'Lets gateways restart without data loss.',
          ],
          cons: [
            'Needs per-stream ordering and storage; buffer size trades memory against resync rate.',
            'Gaps from an at-most-once backplane must be filled from durable history, not memory.',
          ],
          useCases: ['Chat apps resuming after a network switch.', 'SSE with `Last-Event-ID`.', 'Trading or score feeds where missing an update is visible.'],
          avoidWhen: 'Avoid it for disposable data (cursor positions, typing indicators) where the latest snapshot is enough.',
        },
        {
          name: 'Graceful drain and connection recycling',
          plain:
            'Before a gateway goes away, it stops taking new users and asks its current users to move over slowly; it also retires old connections now and then so load spreads to new nodes.',
          how: [
            'Fail readiness so the LB stops sending new connections; keep existing ones.',
            'Send each client a "reconnect" message with a random delay spread over the drain window (for example 5–10 minutes for big nodes).',
            'Close what remains at the end of a long grace period (`terminationGracePeriodSeconds`).',
            'Set a max connection age (for example 1–6 hours with jitter) so long-lived sockets slowly rebalance onto new nodes.',
          ],
          diagram: {
            title: 'Draining one gateway',
            alt: 'Gateway 2 is removed from the load balancer for new connections. Its 100,000 clients are told to reconnect over ten minutes, so the other gateways receive a steady trickle instead of a burst.',
            art: `
 t=0   gw2 readiness=false  (LB: no new conns)
 t=0+  gw2 -> clients: "reconnect in random(0,600) s"

 conns on gw2: 100k ####################
         t=5m:  50k ##########
         t=10m:   0
 others receive ~170 new conns/s, not 100k at once
`,
          },
          pros: ['Deploys and scale-in without reconnect storms.', 'Recycling fixes imbalance after scale-out (new nodes start empty).'],
          cons: ['Deploys of a big fleet take longer.', 'Clients that ignore the hint still reconnect at the hard close.'],
          useCases: ['Rolling deploys of gateway fleets.', 'Autoscaling in on connection count.', 'Moving users out of a bad region.'],
          avoidWhen: 'Avoid very short grace periods (the Kubernetes default of 30 s) for nodes holding many connections.',
        },
      ],
    },
    {
      name: 'Flow control and delivery semantics',
      intro:
        'A gateway writes faster than some clients can read. These strategies bound memory per connection, decide what to drop, and define what "delivered" means.',
      strategies: [
        {
          name: 'Bounded send queue with slow-consumer eviction',
          plain:
            'Give each connection a small outbox; if a client falls too far behind, drop stale messages or disconnect it so it does not eat the server’s memory.',
          how: [
            'Each connection has a send queue capped by count or bytes (for example 256 messages or 1 MB).',
            'When the socket is not writable (TCP buffer full), messages wait in the queue.',
            'On overflow: drop or conflate low-value messages, or close with a "too slow" code and let the client resume.',
            'Export queue depth and evictions as metrics.',
          ],
          diagram: {
            title: 'Per-connection backpressure',
            alt: 'The room publishes 80 messages per second but one client reads only 50. Its queue grows by 30 per second until it reaches the cap of 256, then the gateway evicts the client, which resumes later with a full sync.',
            art: `
 room: 80 msg/s --> [ send queue  cap 256 ] --> client 50/s
                      ||||||||||||||||| grows 30/s
                                       ^
                    full: drop stale or close(4008)
                    client reconnects + resumes

 unbounded: 1 KB x 30/s x 60 s = 1.8 MB per slow conn
`,
          },
          pros: ['Caps memory per connection, so a few bad clients cannot take down a node.', 'Makes slowness visible and actionable.'],
          cons: ['Evicted clients must resync, which costs API calls.', 'Choosing what is safe to drop needs product input.'],
          useCases: ['Rooms with bursty traffic.', 'Mobile clients on weak networks.', 'Market-data feeds.'],
          avoidWhen: 'Avoid unbounded queues anywhere in the delivery path; there is no workload where they are safe at scale.',
        },
        {
          name: 'Coalescing and conflation',
          plain: 'When only the latest value matters, replace queued older updates with the newest one instead of sending all of them.',
          how: [
            'Key low-value updates by entity: `presence:u42`, `cursor:doc9:u7`, `price:AAPL`.',
            'If an update for the same key is already queued, overwrite it.',
            'Flush on a short timer (for example every 100 ms) or when the socket is writable.',
          ],
          diagram: {
            title: 'Conflating cursor updates',
            alt: 'Five cursor positions for the same user arrive within 100 milliseconds. Only the last position is sent to the client.',
            art: `
 in:  cur(u7)=1,1  cur(u7)=2,3  cur(u7)=4,4  cur(u7)=6,5
        \\            \\            \\            |
         '------------'------------'-> keep last
 out (every 100 ms):                cur(u7)=6,5

 4 messages in, 1 out; meaning unchanged
`,
          },
          pros: ['Cuts bandwidth and CPU for chatty, state-like data.', 'Slow clients see fresh state instead of a backlog.'],
          cons: ['Wrong for events where every item matters (chat messages, payments).', 'Adds up to one flush interval of delay.'],
          useCases: ['Presence and typing indicators.', 'Collaborative cursors.', 'Price tickers.'],
          avoidWhen: 'Avoid it for append-only event streams where every message must be seen.',
        },
        {
          name: 'Client acknowledgements (at-least-once delivery)',
          plain: 'The client confirms each message (or the last sequence it has), and the server resends anything not confirmed in time.',
          how: [
            'Server sends `{seq: 92, ...}` and records it as unacked.',
            'Client replies `ack 92` (or acks cumulatively every N messages).',
            'Unacked messages are resent after a timeout or on resume; the client de-duplicates by `seq`.',
            'For message send (client -> server), the client attaches an idempotency id so retries do not post twice.',
          ],
          diagram: {
            title: 'Ack, resend, de-duplicate',
            alt: 'The server sends messages 92 and 93. The client acknowledges 92, but 93 is lost. After a timeout the server resends 93 and the client acknowledges it. A duplicate copy of 92 is ignored by the client.',
            art: `
 server                         client
   |--seq 92-------------------->| ack 92
   |<-------------ack 92---------|
   |--seq 93-------x  lost       |
   |  timeout, resend            |
   |--seq 93-------------------->| ack 93
   |--seq 92 (dup)-------------->| seq <= 93: drop
`,
          },
          pros: ['Turns an at-most-once socket into at-least-once delivery.', 'Gives "delivered" receipts for product features.'],
          cons: ['More traffic and server state per connection.', 'Exactly-once is not achievable on the wire; the client must de-duplicate.'],
          useCases: ['Chat delivery receipts.', 'Command channels to devices (IoT, kiosks).'],
          avoidWhen: 'Avoid per-message acks for high-rate ephemeral data; use cumulative acks or none.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Upgrade blocked by a proxy or load balancer',
      plain:
        'A corporate proxy, an old load balancer or a misconfigured NGINX drops the `Upgrade` and `Connection` headers, so the WebSocket handshake never completes and some users get no realtime updates.',
      symptom:
        'Handshake failures (`400`, `426`, or a plain `200`) for a slice of networks; those clients sit on the fallback transport or show "connecting…" forever.',
      detect:
        'Handshake success rate by ASN, country and client version; count of sessions on the long-poll fallback; synthetic WebSocket checks from several networks.',
      prevent:
        'Use `wss://` on port 443 (TLS hides the headers from most middleboxes), set `proxy_http_version 1.1` plus `Upgrade`/`Connection` headers in NGINX, and keep a long-poll or SSE fallback.',
      fix: 'Patch the proxy config, then force affected clients to retry the WebSocket transport with backoff.',
    },
    {
      name: 'Ephemeral port exhaustion between proxy and gateways',
      plain:
        'An L7 proxy opens its own connection to the gateway for every client socket. Each one uses a source port, and Linux gives roughly 28k ports per destination IP and port by default, so one proxy-to-gateway pair runs out.',
      symptom: '`EADDRNOTAVAIL` or "cannot assign requested address" errors on the proxy; new connections fail while CPU and memory look fine.',
      detect: 'Socket count per proxy-to-upstream pair (`ss -s`, `ss -tan state established dst <ip>`); alert as it nears `ip_local_port_range` size.',
      prevent:
        'Widen `net.ipv4.ip_local_port_range`, give gateways several listen ports or IPs, add proxy source IPs, or use L4 pass-through so the proxy does not hold a second socket.',
      fix: 'Add upstream IPs or ports immediately; spread new connections to other proxy nodes.',
    },
    {
      name: 'File-descriptor limit caps connections',
      plain: 'Every socket is a file descriptor. A default `ulimit -n` of 1024 (or a low systemd or container limit) stops a node long before memory runs out.',
      symptom: 'A node plateaus at a round number of connections and logs `EMFILE: too many open files`; the LB keeps sending it new connections that fail.',
      detect: 'Open FDs vs limit per process (`/proc/<pid>/limits`, `process_open_fds` and `process_max_fds` metrics).',
      prevent:
        'Set `LimitNOFILE` (systemd) or the container ulimit well above target connections, check `fs.file-max` and `fs.nr_open`, and load-test one node to its real limit.',
      fix: 'Raise the limit and restart nodes one at a time with draining.',
    },
    {
      name: 'Expired token on a long-lived socket',
      plain:
        'The gateway checks the auth token only at connect time. The socket can live for hours, so a user who logged out, was banned, or whose token expired keeps receiving events.',
      symptom: 'Revoked users still see messages; security review finds sessions older than the token lifetime.',
      detect: 'Track connection age vs token expiry; audit log of events delivered after logout or permission change.',
      prevent:
        'Store token expiry per connection and close (or ask for a refresh message) when it passes; push revocation events to gateways; cap max connection age.',
      fix: 'Broadcast a revoke for the affected users, close their sockets, and add expiry enforcement.',
    },
    {
      name: 'Cross-site WebSocket hijacking (missing Origin check)',
      plain:
        'Browsers send cookies with the WebSocket handshake but do not enforce the same-origin rules that protect normal fetch requests. If the server trusts cookies and ignores the `Origin` header, a malicious page can open a socket as the victim.',
      symptom: 'Unexpected sessions from unknown origins; data read or actions taken from pages outside your domain.',
      detect: 'Log the `Origin` header on every handshake and alert on values outside an allow-list.',
      prevent:
        'Validate `Origin` against an allow-list, prefer short-lived tokens sent explicitly over ambient cookies, and use CSRF-style protections (OWASP WebSocket cheat sheet).',
      fix: 'Reject unknown origins at the gateway, rotate affected sessions.',
    },
    {
      name: 'Duplicates and gaps after resume',
      plain:
        'Clients reconnect and resume, but sequence numbers are per node instead of per stream, or the replay and the live subscription overlap. Users see the same message twice or miss one.',
      symptom: 'Duplicate chat bubbles after network switches; "message missing until I refresh" reports.',
      detect: 'Client-side counters for duplicate and skipped `seq`; compare delivered sequence ranges against the stream’s history in sampled sessions.',
      prevent:
        'Assign `seq` per stream at the owner (not per gateway); subscribe to live first, then replay, and de-duplicate by `seq` on the client; resync when a gap is detected.',
      fix: 'Ship client de-duplication and gap detection; move sequence assignment to the stream owner.',
      diagram: {
        title: 'Subscribe first, replay second, de-duplicate',
        alt: 'After reconnect the gateway subscribes to live events first, then replays from the buffer. Event 95 arrives both live and in the replay, and the client drops the second copy because it has already seen sequence 95.',
        art: `
 1 SUB live        -> live: 95, 96 ...
 2 replay from 92  -> 92, 93, 94, 95
 client merge by seq:
   92 93 94 95 (live) 95 (replay: dup, drop) 96
 reverse order (replay then SUB) can lose 95
`,
      },
    },
    {
      name: 'Compression memory blow-up',
      plain:
        '`permessage-deflate` with context takeover keeps a zlib window per connection on each side. Turned on with defaults for a million sockets, memory multiplies.',
      symptom: 'Nodes OOM at a fraction of their tested connection count after enabling compression; CPU also rises during fan-out.',
      detect: 'Resident memory per connection before vs after the change; compression ratio vs CPU cost per message.',
      prevent:
        'Use `server_no_context_takeover`/`client_no_context_takeover` and smaller `max_window_bits` (RFC 7692), compress only large messages, or pre-compress a broadcast once.',
      fix: 'Disable or restrict compression and roll nodes with draining.',
    },
  ],
  matrix: {
    caption: 'Realtime strategies compared. Latency and cost figures are typical approximations; your traffic shape changes them.',
    rows: [
      {
        strategy: 'Short polling',
        latency: 'interval / 2 on average',
        consistency: 'Eventually fresh; misses nothing if cursor-based',
        complexity: 'Very low',
        cost: 'clients / interval requests, mostly empty',
        bestFor: 'Rare changes, few clients',
      },
      {
        strategy: 'Conditional polling',
        latency: 'interval / 2',
        consistency: 'Same, plus server-set rate',
        complexity: 'Low',
        cost: 'Same request count, near-free 304s',
        bestFor: 'Public APIs, config refresh',
      },
      {
        strategy: 'Long polling',
        latency: 'About one RTT after the event',
        consistency: 'Cursor gives ordered, at-least-once',
        complexity: 'Low–medium',
        cost: 'Held requests + one request per batch',
        bestFor: 'Fallback, moderate rates',
      },
      {
        strategy: 'SSE',
        latency: 'About one RTT',
        consistency: 'Ordered; `Last-Event-ID` resume',
        complexity: 'Low',
        cost: 'One open HTTP stream per client',
        bestFor: 'Server-to-client feeds',
      },
      {
        strategy: 'WebSocket',
        latency: 'About one RTT, both ways',
        consistency: 'Ordered per connection; resume is DIY',
        complexity: 'Medium–high (stateful fleet)',
        cost: 'Memory per connection + heartbeats',
        bestFor: 'Chat, collaboration, games',
      },
      {
        strategy: 'Mobile push (APNs/FCM)',
        latency: 'Seconds, best effort',
        consistency: 'May collapse or reorder',
        complexity: 'Low',
        cost: 'Per message, platform-side',
        bestFor: 'Offline or background users',
      },
      {
        strategy: 'Pub/sub backplane',
        latency: '+ about 1 ms per hop (typical)',
        consistency: 'At-most-once with Redis Pub/Sub',
        complexity: 'Medium',
        cost: 'Bus sized for fan-out',
        bestFor: 'Rooms, topics',
      },
      {
        strategy: 'Registry + direct routing',
        latency: '+ one lookup',
        consistency: 'Stale entries until TTL',
        complexity: 'Medium',
        cost: 'Registry writes per connect',
        bestFor: '1:1 messages, presence',
      },
      {
        strategy: 'Channel sharding (hash ring)',
        latency: '+ one hop to owner',
        consistency: 'Per-channel order at owner',
        complexity: 'High',
        cost: 'Ring manager + discovery',
        bestFor: 'Large multi-tenant chat',
      },
      {
        strategy: 'Relay fan-out tree',
        latency: '+ one hop',
        consistency: 'Same as owner',
        complexity: 'High',
        cost: 'Relay nodes',
        bestFor: 'Rooms with 100k+ members',
      },
      {
        strategy: 'Resume with seq',
        latency: 'Fast recovery',
        consistency: 'At-least-once + client de-dup',
        complexity: 'Medium',
        cost: 'Replay buffer memory/storage',
        bestFor: 'Any stream where gaps matter',
      },
      {
        strategy: 'Bounded queue + eviction',
        latency: 'Protects everyone else',
        consistency: 'Slow client must resync',
        complexity: 'Low',
        cost: 'Resync API calls',
        bestFor: 'Bursty rooms, weak networks',
      },
      {
        strategy: 'Conflation',
        latency: '+ one flush interval',
        consistency: 'Latest value only',
        complexity: 'Low',
        cost: 'Lowest bandwidth',
        bestFor: 'Presence, cursors, prices',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'The gateway itself holds soft state, but its **registry** and **presence** data are a distributed store. During a partition you choose: keep delivering with possibly stale "who is where" (AP, usual choice) or refuse until the registry is consistent (CP).',
      'Most chat systems pick availability for delivery and repair with resume: messages are persisted in a CP or quorum store first, and realtime delivery is a best-effort fast path on top.',
      'PACELC, else branch: with no partition, there is still a latency vs consistency choice. Ordering every channel through one owner gives per-channel order at the cost of an extra hop; delivering straight from any node is faster but needs client-side ordering by `seq`.',
      'Presence is usually eventually consistent on purpose: an "online" dot a few seconds stale is acceptable, a slow app is not.',
    ],
  },
  tools: [
    {
      name: 'Centrifugo',
      type: 'Open source',
      pickWhen:
        'You want a ready realtime server with channels, WebSocket/SSE/HTTP-streaming/WebTransport transports and a Redis or NATS broker, in front of any backend language.',
      avoidWhen: 'You need custom per-message server logic inside the socket process itself.',
    },
    {
      name: 'Phoenix Channels (Elixir)',
      type: 'Open source',
      pickWhen: 'Your team can use Elixir and wants lightweight processes per connection with built-in PubSub and presence.',
      avoidWhen: 'Nobody on the team runs BEAM in production.',
    },
    {
      name: 'NGINX / Envoy as WebSocket proxy',
      type: 'Open source',
      pickWhen: 'You need TLS termination, routing and Upgrade support in front of your own gateways.',
      avoidWhen:
        'You forget idle timeouts: NGINX closes a proxied WebSocket after 60 s of silence by default unless `proxy_read_timeout` is raised or pings flow.',
    },
    {
      name: 'AWS API Gateway WebSocket APIs',
      type: 'Managed cloud',
      pickWhen: 'Spiky, modest-volume realtime on AWS where you want the provider to hold sockets and call your backend per message.',
      avoidWhen:
        'Long sessions or high message volume: connections last at most 2 hours, idle ones close after 10 minutes, and pricing is per message and connection minute.',
    },
    {
      name: 'Redis Pub/Sub or Streams',
      type: 'Open source',
      pickWhen: 'A simple backplane between gateway nodes (Pub/Sub), or a replay buffer with consumer offsets (Streams).',
      avoidWhen: 'You need durable fan-out from Pub/Sub alone; it is at-most-once.',
    },
    {
      name: 'NATS',
      type: 'Open source',
      pickWhen: 'Low-latency subject-based messaging between many gateway nodes, with JetStream when you need persistence.',
      avoidWhen: 'Your team already runs Kafka well and latency targets are loose.',
    },
    {
      name: 'Ably / Pusher',
      type: 'Commercial',
      pickWhen: 'Realtime is a feature, not your product, and you want hosted channels, presence and history.',
      avoidWhen: 'Message volume is huge and cost or data residency matters more than build time.',
    },
    {
      name: 'Firebase Cloud Messaging / APNs',
      type: 'Managed cloud',
      pickWhen: 'Reaching mobile users whose app is closed or in the background.',
      avoidWhen: 'You need ordered, low-latency delivery to an open app.',
    },
  ],
  companies: [
    {
      company: 'Slack',
      what: 'Every Slack client keeps a persistent **WebSocket** to stateful Gateway Servers deployed in many regions. Each channel is mapped to a Channel Server by **consistent hashing**; a message goes client → gateway → owning Channel Server → every subscribed gateway worldwide → each subscribed socket. Slack says a replaced Channel Server is ready in under 20 seconds.',
      source: { title: 'Real-time Messaging (Slack Engineering, 2023)', url: 'https://slack.engineering/real-time-messaging/' },
    },
    {
      company: 'Figma',
      what: 'Figma clients talk to a cluster of servers over **WebSockets**, with a separate server process per multiplayer document. After going offline, a client downloads a fresh copy, reapplies offline edits and continues syncing over a new WebSocket, which keeps reconnect logic simple.',
      source: { title: 'How Figma’s multiplayer technology works (Figma blog)', url: 'https://www.figma.com/blog/how-figmas-multiplayer-technology-works/' },
    },
    {
      company: 'GitHub',
      what: 'GitHub’s REST events API is designed for **conditional polling**: responses carry an `ETag`, an unchanged poll returns `304 Not Modified` without using rate limit, and an `X-Poll-Interval` header tells clients how often they may poll, which may grow under high load.',
      source: { title: 'GitHub REST API: events', url: 'https://docs.github.com/en/rest/activity/events' },
    },
  ],
  lab: {
    title: 'Polling vs push, reconnect storms, heartbeats, resume and slow consumers',
    goal: 'Put numbers on the five behaviours that decide a realtime design: how much polling costs, why reconnects need jitter, why heartbeats must beat the idle timeout, when resume beats a full sync, and how much memory a slow client can eat. This is a simplified seeded simulation, not a benchmark of real products.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'About two seconds of CPU.'],
    file: {
      name: 'ws_gateway_lab.py',
      code: `# Realtime delivery lab: polling vs push, reconnect storms, heartbeats, resume, slow consumers.
# A simplified, seeded simulation (not a benchmark of real products).
import random

print("1) 100,000 clients, each gets 1 event per 300 s on average (10 min)")
N, EV, T, SIM = 100000, 1.0 / 300, 600.0, 2000
rnd = random.Random(1)
events = []
for c in range(SIM):
    t, ev = 0.0, []
    while True:
        t += rnd.expovariate(EV)
        if t > T:
            break
        ev.append(t)
    events.append(ev)

def poll(interval):
    req = full = 0
    lag = []
    for c, ev in enumerate(events):
        off = (c * 7919 % 1000) / 1000.0 * interval
        i = 0
        for k in range(int(T / interval) + 1):
            p = off + k * interval
            req += 1
            got = 0
            while i < len(ev) and ev[i] <= p:
                lag.append(p - ev[i])
                i += 1
                got = 1
            full += got
    return req * (N / SIM) / T, 100.0 * (1 - full / req), sum(lag) / max(1, len(lag))

print("%-22s %9s %8s %10s" % ("transport", "req/s", "empty", "avg lag s"))
for iv in (2, 10, 30):
    r, e, l = poll(iv)
    print("%-22s %9.0f %7.1f%% %10.2f" % ("short poll every %d s" % iv, r, e, l))
push = sum(len(e) for e in events) * (N / SIM) / T
lp = push + N / 25.0
print("%-22s %9.0f %7.1f%% %10s" % ("long poll, 25 s hold", lp, 100.0 * (1 - push / lp), "~RTT"))
print("%-22s %9.0f %7.1f%% %10s" % ("WebSocket / SSE push", push, 0.0, "~RTT"))
print("%-22s %9.0f %8s %10s" % ("  + pings every 30 s", N / 30.0, "-", "-"))

print()
print("2) Reconnect storm: 50,000 clients lose their gateway at t=0")
print("   the fleet accepts at most 2,000 new connections per second")

def storm(policy, n=50000, cap=2000, seed=3):
    r = random.Random(seed)
    nxt = [(r.uniform(0, 20) if policy == "jitter + spread" else 0.0, 0) for i in range(n)]
    t, peak, done, attempts, t99 = 0, 0, 0, 0, None
    while nxt and t < 600:
        now = [x for x in nxt if x[0] < t + 1]
        rest = [x for x in nxt if x[0] >= t + 1]
        r.shuffle(now)
        attempts += len(now)
        peak = max(peak, len(now))
        done += min(cap, len(now))
        if t99 is None and done >= 0.99 * n:
            t99 = t + 1
        retry = []
        for at, k in now[cap:]:
            if policy == "fixed 1 s":
                d = 1.0
            elif policy == "exp backoff":
                d = min(30, 2 ** k)
            else:
                d = r.uniform(0, min(30, 2 ** (k + 1)))
            retry.append((t + 1 + d, k + 1))
        nxt = rest + retry
        t += 1
    return peak, attempts, (str(t99) if t99 else ">600")

print("%-16s %9s %10s %10s" % ("client policy", "peak/s", "attempts", "99% in s"))
for p in ("fixed 1 s", "exp backoff", "full jitter", "jitter + spread"):
    pk, at, t99 = storm(p)
    print("%-16s %9d %10d %10s" % (p, pk, at, t99))

print()
print("3) Heartbeats vs a 60 s LB idle timeout (10,000 quiet conns, 1 h)")

def cut_share(hb, timeout=60, n=10000, seed=5):
    r = random.Random(seed)
    cut = 0
    for i in range(n):
        t = last = 0.0
        while t < 3600:
            msg = t + r.expovariate(1 / 120.0)
            if hb:
                k = last + hb
                while k < msg:
                    last = k
                    k += hb
            if msg - last > timeout:
                cut += 1
                break
            t = last = msg
    return 100.0 * cut / n

for hb in (0, 90, 45, 25):
    name = "no heartbeat" if hb == 0 else "heartbeat %d s" % hb
    print("%-16s silently cut: %5.1f%%" % (name, cut_share(hb)))

print()
print("4) Resume: 5 events/s per room, replay buffer keeps the last 500")
for off in (10, 60, 100, 300):
    missed = int(5 * off)
    how = "replay %d events" % missed if missed <= 500 else "too old -> full resync"
    print("offline %3d s -> missed %4d -> %s" % (off, missed, how))

print()
print("5) Slow consumer: room sends 80 msg/s of 1 KB, client reads 50 msg/s")
slow = 1000
for name, cap in (("unbounded queue", 0), ("cap 256 then evict", 256)):
    backlog = 30 * 60 if cap == 0 else cap
    print("%-20s after 60 s: %5d msgs queued, %6.1f MB for %d slow conns" % (name, backlog, backlog * slow / 1000.0, slow))
print("done")`,
    },
    run: 'python3 ws_gateway_lab.py',
    expect: [
      'short poll every 2 s       50167    99.3%',
      'WebSocket / SSE push         330',
      'exp backoff          50000     648000       >600',
      'jitter + spread       5845     100887         33',
      'heartbeat 90 s   silently cut: 100.0%',
      'heartbeat 25 s   silently cut:   0.0%',
      'too old -> full resync',
      'done',
    ],
    sample: `transport                  req/s    empty  avg lag s
short poll every 2 s       50167    99.3%       1.01
short poll every 10 s      10167    96.8%       4.95
short poll every 30 s       3500    91.0%      14.92
long poll, 25 s hold        4330    92.4%       ~RTT
WebSocket / SSE push         330     0.0%       ~RTT
  + pings every 30 s        3333        -          -
client policy       peak/s   attempts   99% in s
fixed 1 s            50000     650000         49
exp backoff          50000     648000       >600
full jitter          50000     210016         39
jitter + spread       5845     100887         33
no heartbeat     silently cut: 100.0%
heartbeat 90 s   silently cut: 100.0%
heartbeat 45 s   silently cut:   0.0%
heartbeat 25 s   silently cut:   0.0%
offline 100 s -> missed  500 -> replay 500 events
offline 300 s -> missed 1500 -> too old -> full resync
unbounded queue      after 60 s:  1800 msgs queued, 1800.0 MB for 1000 slow conns
cap 256 then evict   after 60 s:   256 msgs queued,  256.0 MB for 1000 slow conns`,
    observe: [
      'Polling every 2 s costs about **150×** the requests of push (50,167 vs 330 per second) and 99.3% of answers are empty, yet users still wait about 1 s on average. Pings every 30 s cost about 10× the push traffic, still far below polling.',
      'Long polling removes most of the latency but still pays one request per client per 25 s hold, so 92% of its answers are empty timeouts.',
      'Fixed 1 s retries hammer the fleet with all 50,000 clients every second. Exponential backoff **without** jitter is worse: clients stay synchronised and come back in waves larger than capacity, so 99% are not back within 600 s.',
      'Full jitter cuts total attempts by about two thirds; adding a 0–20 s initial spread also cuts the peak from 50,000 to 5,845 per second.',
      'A 90 s heartbeat does nothing behind a 60 s idle timeout. The interval must be below the smallest timer on the path.',
    ],
    tryNext: [
      'In `storm()`, raise `cap` to 5,000 and see which policies still need jitter.',
      'Change the idle timeout in `cut_share()` to 30 s (a strict mobile NAT) and find the largest safe heartbeat.',
      'Make events burstier (call `poll()` with events clustered in a few seconds) and compare long polling’s request count with push.',
      'Grow the replay buffer to 3,000 events and compute its memory for 1M rooms at 1 KB per event.',
    ],
    realTool: {
      title: 'Optional: watch NGINX cut a silent WebSocket (Docker)',
      prereqs: ['Docker with the Compose plugin.', 'Node.js 18+ for `npx wscat`.', 'Port 8080 free.'],
      files: [
        {
          name: 'docker-compose.yml',
          lang: 'yaml',
          code: `services:
  proxy:
    image: nginx:1.27
    ports: ["8080:80"]
    volumes: ["./nginx.conf:/etc/nginx/conf.d/default.conf:ro"]
    depends_on: [echo]
  echo:
    image: jmalloc/echo-server
`,
        },
        {
          name: 'nginx.conf',
          lang: 'nginx',
          code: `map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}
server {
    listen 80;
    location / {
        proxy_pass http://echo:8080;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_read_timeout 20s;   # short on purpose; default is 60s
    }
}
`,
        },
      ],
      run: [
        'docker compose up -d',
        'npx wscat -c ws://localhost:8080/   # type a message, then stay silent for 30 s',
        'npx wscat -c ws://localhost:8080/   # now type a message every 10-15 s for a minute',
        'docker compose down',
      ],
      expected: [
        'Typed messages are echoed back through the proxy after a 101 upgrade.',
        'With no traffic, the connection closes after about 20 s (`proxy_read_timeout`).',
        'Sending a message every 10–15 s keeps it open, because each echo resets the proxy read timer, just like a heartbeat would.',
      ],
    },
  },
  math: {
    question:
      'Size a WebSocket gateway fleet for 5 million concurrent connections across 3 zones that must survive losing one zone, and check heartbeat, fan-out and reconnect load.',
    assumptions: [
      'About 40 KB of memory per connection including TLS and buffers (approximation; measure your stack).',
      'Cap each node at 250,000 connections so one node failure is a bounded reconnect wave (a blast-radius choice, not a hard limit).',
      'Heartbeat every 25 s. Each user receives one 500-byte message every 10 s on average.',
      'Each surviving node can accept about 1,000 new TLS connections per second (typical order of magnitude for a few cores).',
    ],
    steps: [
      { say: 'Total connection memory: 5M × 40 KB', expr: '5e6 * 40e3 / 1e9', value: 200, unit: 'GB' },
      { say: 'Nodes needed alive at the 250k cap: 5M / 250k', expr: '5e6 / 250e3', value: 20, unit: 'nodes' },
      { say: 'Survive losing 1 of 3 zones: 20 × 3 / 2', expr: 's2 * 3 / 2', value: 30, unit: 'nodes (10 per zone)' },
      { say: 'Normal connections per node: 5M / 30', expr: '5e6 / s3', value: 166667, unit: 'connections' },
      { say: 'Fleet-wide pings: 5M / 25 s', expr: '5e6 / 25', value: 200000, unit: 'pings/s' },
      { say: 'Fleet-wide delivered frames: 5M / 10 s', expr: '5e6 / 10', value: 500000, unit: 'frames/s' },
      { say: 'Delivery bandwidth: 500k × 500 B × 8 bits', expr: 's6 * 500 * 8 / 1e9', value: 2, unit: 'Gbit/s' },
      { say: 'One node dies: its ~167k clients spread over 29 nodes × 1,000/s', expr: 's4 / (29 * 1000)', value: 5.747, unit: 's minimum to re-accept' },
    ],
    answer:
      'About **30 gateway nodes (10 per zone)**, each holding ~167k connections normally and 250k after a zone loss, about 10 GB of connection memory per node at the 250k cap (250k × 40 KB). Pings (200k/s) and deliveries (500k/s, ~2 Gbit/s) are modest; the real risk is the reconnect wave, which needs jitter spread over at least ~6 s, and in practice tens of seconds.',
    sanity:
      'Memory, not CPU, sets node count here. If you sized by message rate alone you would pick a handful of nodes and turn every node failure into a million-client storm. Compare: short polling the same 5M users every 2 s would be 2.5M requests per second.',
  },
  practice: [
    {
      q: 'A job-status page is opened by about 200 internal users; jobs change state every few minutes. What do you build?',
      options: ['A WebSocket gateway with a Redis backplane', 'Conditional polling every 15–30 s with ETag', 'Mobile push', 'A relay fan-out tree'],
      answer: 1,
      why: 'Changes are rare and users are few, so polling is cheap and needs no stateful fleet. ETag makes unchanged answers almost free.',
    },
    {
      q: 'Users on one corporate network get disconnected exactly every 60 s when chat is quiet. Most likely cause?',
      options: [
        'A WebSocket frame size limit',
        'Reconnect storm',
        'An idle timeout on a proxy or LB with no heartbeat below it',
        'Redis Pub/Sub dropping messages',
      ],
      answer: 2,
      why: 'A fixed period that matches common idle defaults (60 s) points to a middlebox timer. Send pings every ~25 s, below every timer on the path.',
    },
    {
      q: 'You ship an LLM chat UI that streams tokens from server to browser. The client sends one prompt per turn over a normal POST. Best transport for the stream?',
      options: ['Server-Sent Events', 'WebSocket', 'Short polling every 200 ms', 'APNs'],
      answer: 0,
      why: 'The stream is one-way and plain HTTP; SSE fits with built-in reconnect and works with existing auth and proxies.',
    },
    {
      q: 'After a gateway crash, 50,000 clients retry every second and the auth service falls over. Which client change helps most?',
      options: [
        'Retry faster to recover sooner',
        'Exponential backoff without jitter',
        'Exponential backoff with full jitter plus an initial random spread',
        'Switch to long polling',
      ],
      answer: 2,
      why: 'The lab shows plain backoff stays synchronised; jitter and an initial spread cut peak attempts from 50,000 to about 5,800 per second.',
    },
    {
      q: 'A chat client reconnects and resumes, but users sometimes see a message twice. What should you add first?',
      options: [
        'Exactly-once delivery in the gateway',
        'Client-side de-duplication by per-stream sequence number',
        'A bigger replay buffer',
        'Sticky sessions',
      ],
      answer: 1,
      why: 'Resume is at-least-once by design. Per-stream sequence numbers let the client drop anything it has already seen.',
    },
  ],
  rapidFire: [
    {
      q: 'Short polling vs long polling in one line?',
      a: 'Short polling answers at once, usually empty, on a timer; long polling holds the request until there is data or a timeout, so latency drops to about one round trip.',
    },
    {
      q: 'SSE or WebSocket?',
      a: 'SSE for server-to-client streams over plain HTTP with built-in resume; WebSocket when the client also sends frequent messages or you need binary.',
    },
    {
      q: 'How do you send a message to a user connected to another gateway node?',
      a: 'Look them up in a connection registry and send to that node, or publish to a topic every relevant node subscribes to on a pub/sub backplane.',
    },
    {
      q: 'Why do heartbeats matter?',
      a: 'They keep load balancer and NAT idle timers from silently dropping quiet connections, and they detect dead peers so resources are freed.',
    },
    {
      q: 'What makes a deploy of a WebSocket fleet safe?',
      a: 'Drain each node: fail readiness, ask clients to reconnect with random delays over minutes, use a long grace period, and have clients use jittered backoff plus resume.',
    },
  ],
  scenarios: [
    {
      prompt: 'Your app polls `/notifications` every 2 s from 2 million clients and the database is struggling. Redesign it.',
      level: 'SDE-2',
      clarify: [
        'How often does a user really get a notification, and how fresh must the badge be?',
        'Web, mobile foreground, mobile background: which share each?',
        'Is there a cheap "latest version" per user today, or does each poll run a query?',
      ],
      estimate: [
        '2M / 2 s = 1M requests per second, almost all empty (the lab shows ~99% empty at this interval).',
        'If users get one notification per 5 minutes, push delivers about 6,700 messages per second instead.',
        'SSE or WebSocket for 2M connections at ~40 KB each is ~80 GB of memory across a gateway fleet (approximation).',
      ],
      design: [
        'Step 1 (days): add a per-user version counter in Redis, return `304` via ETag without touching the DB, add `X-Poll-Interval` and jitter, raise the interval to 30 s.',
        'Step 2: move open web and foreground mobile clients to SSE (one-way is enough) behind gateways with a Redis backplane keyed by `user:<id>`.',
        'Background mobile users get APNs/FCM; the app syncs when opened.',
        'Keep conditional polling as the fallback transport.',
      ],
      failures: [
        'Reconnect storms after gateway deploys: drain with jittered reconnect hints.',
        'Missed notifications on reconnect: SSE `Last-Event-ID` with a per-user replay buffer, else resync the badge from the API.',
      ],
      tradeoffs: [
        'Step 1 alone may be enough if 30 s freshness is acceptable, and it keeps a stateless fleet.',
        'SSE adds a stateful tier but cuts request volume by roughly two orders of magnitude.',
      ],
      diagram: {
        title: 'From polling to push, in two steps',
        alt: 'Clients first use conditional polling that hits a Redis version counter instead of the database. Later, open clients use SSE through gateways fed by a Redis backplane, and background mobile users get APNs or FCM.',
        art: `
 step 1: client --GET If-None-Match--> API --> Redis ver
                 <--304 (no DB)--------'

 step 2: notif svc --PUB user:42--> [Redis backplane]
                                       |        |
                                    [gw-1]   [gw-2]  SSE
                                       |
                    offline? ---> APNs / FCM
`,
      },
      signal:
        'Does the arithmetic first, fixes the cheap thing (empty polls hitting the DB) before building infrastructure, and picks SSE over WebSocket because the data flow is one-way.',
    },
    {
      prompt: 'Design the realtime layer for a chat product with 20 million concurrent users, channels of up to 500k members, and weekly gateway deploys.',
      level: 'SDE-3',
      clarify: [
        'Ordering requirement: per channel, or only per sender?',
        'Message rate in the largest channels, and which events must every member see (messages) versus which can be sampled (presence, typing)?',
        'Multi-region users in one channel? Data residency?',
        'Is message history already stored durably before realtime delivery?',
      ],
      estimate: [
        '20M connections at ~40 KB ≈ 800 GB of connection memory; at 250k per node that is 80 nodes alive, about 120 across 3 zones.',
        'One message in a 500k channel at 10 messages per second is 5M frames per second for that channel alone: fan-out, not connections, is the hot spot.',
        'Pings every 25 s: 800k per second fleet-wide.',
      ],
      design: [
        'Edge: L4 balancing with least-connections on new connections, `wss://` on 443, gateways deployed in several regions.',
        'Persist first, then deliver: the message service writes to the durable store and assigns a per-channel `seq`, then hands the message to the channel owner chosen by consistent hashing.',
        'Channel owners fan out to subscribed gateways; channels above ~10k online members switch to a relay tree, and presence/typing for them is conflated or sampled.',
        'Gateways: bounded send queues with eviction, resume from `seq` with a replay buffer per channel, full resync when too old.',
        'Deploys: drain over 10+ minutes with jittered reconnect hints, accept-rate limits per node, max connection age for rebalancing.',
      ],
      failures: [
        'Channel-owner hot spot on a viral channel: relay tree plus per-channel rate limits on low-value events.',
        'Backplane or owner failover: clients detect gaps by `seq` and resume; the durable store is the source of truth.',
        'Reconnect storm after a regional failure: region-level draining, jittered backoff in clients, auth and registry capacity planned for the reconnect peak.',
      ],
      tradeoffs: [
        'Per-channel ordering through one owner costs a hop and a hot spot risk; per-sender ordering would scale more simply.',
        'Sampling presence in huge channels trades accuracy for staying up.',
        'Long drains slow deploys but keep reconnect load flat.',
      ],
      signal:
        'Separates the durable path from the best-effort realtime path, identifies fan-out (not connection count) as the scaling limit for big channels, and bounds every load spike: reconnects, slow consumers and hot channels.',
    },
  ],
  sources: [
    { title: 'RFC 6455: The WebSocket Protocol', url: 'https://www.rfc-editor.org/rfc/rfc6455' },
    { title: 'RFC 8441: Bootstrapping WebSockets with HTTP/2', url: 'https://www.rfc-editor.org/rfc/rfc8441' },
    { title: 'RFC 7692: Compression Extensions for WebSocket (context takeover)', url: 'https://www.rfc-editor.org/rfc/rfc7692' },
    { title: 'RFC 6202: Known Issues and Best Practices for Long Polling and Streaming', url: 'https://www.rfc-editor.org/rfc/rfc6202' },
    { title: 'WHATWG HTML: Server-sent events (Last-Event-ID, reconnection time)', url: 'https://html.spec.whatwg.org/multipage/server-sent-events.html' },
    { title: 'NGINX: WebSocket proxying (60 s default read timeout)', url: 'https://nginx.org/en/docs/http/websocket.html' },
    {
      title: 'AWS: Application Load Balancer attributes (idle timeout default 60 s)',
      url: 'https://docs.aws.amazon.com/elasticloadbalancing/latest/application/application-load-balancers.html',
    },
    {
      title: 'AWS: API Gateway WebSocket API quotas',
      url: 'https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-execution-service-websocket-limits-table.html',
    },
    { title: 'Redis: Pub/Sub delivery semantics (at-most-once)', url: 'https://redis.io/docs/latest/develop/pubsub/' },
    { title: 'Centrifugo introduction', url: 'https://centrifugal.dev/docs/getting-started/introduction' },
    { title: 'AWS Architecture Blog: Exponential Backoff and Jitter', url: 'https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/' },
    { title: 'OWASP WebSocket Security Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html' },
    {
      title: 'The Road to 2 Million Websocket Connections in Phoenix (2015)',
      url: 'https://www.phoenixframework.org/blog/the-road-to-2-million-websocket-connections',
    },
    {
      title: 'Amazon SQS short and long polling (WaitTimeSeconds)',
      url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-short-and-long-polling.html',
    },
  ],
};

export default c;
