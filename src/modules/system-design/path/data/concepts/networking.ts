import type { ConceptUnit } from '../../types';

const u: ConceptUnit = {
  id: 'networking',
  phase: 'fundamentals',
  title: 'Networking basics',
  minutes: 35,
  hook: 'Every remote call pays for round trips. Knowing what a connection costs explains most latency surprises.',
  analogy:
    'Sending data over a network is like a phone call. You first look up the number (DNS), wait for the other side to pick up (handshake), and only then can you talk. Hanging up and redialing for every sentence wastes most of the call.',
  plain: [
    'Every machine on the internet has an **IP address**, a number like a street address. People remember names, not numbers, so **DNS** turns a name such as `api.example.com` into an IP address. DNS answers are cached for a while, so the lookup is usually fast after the first time.',
    '**TCP** is the most common way two machines talk. Before sending data it does a short greeting called a **handshake**, which costs one round trip. After that it delivers bytes reliably and in order: lost packets are resent, and the receiver sees them in the right sequence. **UDP** skips all of that. It just sends packets, which may arrive late, twice, out of order or not at all.',
    '**TLS** encrypts a TCP connection. Setting it up needs extra round trips: about one with TLS 1.3 and two with TLS 1.2. A **round trip** (RTT) is the time for a message to go there and back. Inside one data center that is roughly 0.5 ms; across a continent it is about 70–150 ms. So a fresh HTTPS connection to a far server can cost 200–300 ms before the first useful byte.',
    'That is why systems **reuse connections**. HTTP keep-alive keeps a connection open for many requests, and a **connection pool** keeps a few ready connections per server. The catch: TCP delivers in order, so one lost packet stalls everything behind it. This is called **head-of-line blocking**, and it is the main reason HTTP/3 moved to UDP-based QUIC.',
  ],
  terms: [
    { term: 'IP address', means: 'A numeric address that identifies a machine on a network, like 203.0.113.7.' },
    { term: 'DNS', means: 'The internet phone book: it maps a name such as example.com to IP addresses, with answers cached for a set time (TTL).' },
    { term: 'TCP', means: 'A transport protocol that sets up a connection first, then delivers bytes reliably and in order, resending lost packets.' },
    { term: 'UDP', means: 'A transport protocol that sends independent packets with no setup, no resend and no ordering. Fast but best effort.' },
    { term: 'TLS', means: 'The encryption layer behind HTTPS. It proves the server identity with a certificate and agrees on keys before data flows.' },
    { term: 'RTT', means: 'Round-trip time: how long a small message takes to reach the other side and come back.' },
    { term: 'Connection pool', means: 'A set of already-open connections that a client reuses, so most requests skip the handshakes.' },
    { term: 'Head-of-line blocking', means: 'When one lost or slow item at the front of a queue holds up everything queued behind it.' },
  ],
  figures: [
    {
      diagram: {
        type: 'sequence',
        title: 'New HTTPS connection (TCP + TLS 1.3)',
        actors: ['Client', 'Server'],
        messages: [
          { from: 'Client', to: 'Server', label: 'SYN' },
          { from: 'Server', to: 'Client', label: 'SYN-ACK', dashed: true },
          { from: 'Client', to: 'Server', label: 'ACK + ClientHello', tone: 'info' },
          { from: 'Server', to: 'Client', label: 'ServerHello, cert, Finished', dashed: true, tone: 'info' },
          { from: 'Client', to: 'Server', label: 'Finished + GET /feed', tone: 'accent' },
          { from: 'Server', to: 'Client', label: '200 OK + body', dashed: true, tone: 'ok' },
        ],
        caption: 'About 2 round trips of setup before the first response on a fresh connection.',
      },
      words: [
        'The client sends SYN and the server answers SYN-ACK. That is one full round trip just to open TCP.',
        'The client finishes TCP and starts TLS in the same packet. The server replies with its certificate and keys.',
        'Only now can the real request go out. On a 100 ms link that is about 200 ms before the first useful byte returns.',
        'A reused, already-open connection skips all of this and pays just one round trip per request.',
      ],
    },
    {
      diagram: {
        type: 'compare',
        title: 'TCP vs UDP',
        columns: [
          {
            name: 'TCP',
            tone: 'info',
            points: ['Handshake before data', 'Reliable: resends lost packets', 'In-order byte stream', 'Congestion control built in', 'Used by HTTP/1.1, HTTP/2, databases'],
          },
          {
            name: 'UDP',
            tone: 'warn',
            points: ['No setup, send right away', 'Packets may be lost or duplicated', 'No ordering between packets', 'App must handle loss itself', 'Used by DNS, video calls, games, QUIC'],
          },
        ],
        caption: 'TCP trades latency for correctness; UDP leaves the choice to the app.',
      },
      words: [
        'TCP does the bookkeeping for you: it numbers bytes, resends losses and hands them over in order.',
        'UDP does none of that. Each packet stands alone, which is cheaper and has no head-of-line blocking.',
        'Pick UDP when late data is useless, like a live video frame, or when you build your own reliability, like QUIC.',
      ],
    },
  ],
  keyPoints: [
    {
      text: 'DNS turns a name into an IP address, and answers are cached for a TTL, so DNS changes spread slowly.',
      why: 'DNS-based failover or traffic shifts only take effect as cached answers expire.',
      kw: ['dns', 'ttl', 'ip address', 'lookup'],
    },
    {
      text: 'TCP needs a one-round-trip handshake, then gives reliable, ordered delivery with resends.',
      why: 'The handshake is pure latency, which is why short-lived connections to far servers feel slow.',
      kw: ['tcp', 'handshake', 'syn', 'reliable', 'ordered'],
    },
    {
      text: 'UDP has no setup, no resend and no order; use it when late data is useless or the app adds its own reliability.',
      why: 'Choosing TCP for real-time media adds stalls; choosing UDP for payments loses data unless you add reliability.',
      kw: ['udp', 'best effort', 'no ordering', 'packet loss'],
    },
    {
      text: 'TLS adds about 1 round trip (TLS 1.3) or 2 (TLS 1.2) on top of TCP before data flows.',
      why: 'Cross-region HTTPS setup can cost hundreds of milliseconds if connections are not reused.',
      kw: ['tls', 'https', 'certificate', 'encryption'],
    },
    {
      text: 'Reuse connections with keep-alive and connection pools so most requests pay one round trip, not three.',
      why: 'Opening a new connection per request multiplies latency and burns CPU on handshakes.',
      kw: ['keep-alive', 'connection pool', 'reuse', 'pooling'],
    },
    {
      text: 'Round-trip time sets a floor on latency: about 0.5 ms in a data center, roughly 70–150 ms across continents.',
      why: 'No amount of server tuning beats physics; chatty cross-region calls must be cut, not optimized.',
      kw: ['rtt', 'round trip', 'latency', 'cross-region'],
    },
    {
      text: 'TCP head-of-line blocking: one lost packet stalls all later data on that connection.',
      why: 'It explains why HTTP/2 over a lossy mobile link can be slow and why HTTP/3 uses QUIC over UDP.',
      kw: ['head-of-line', 'hol', 'blocking', 'quic'],
    },
  ],
  cards: [
    { q: 'What does DNS do?', a: 'It maps a hostname to IP addresses. Answers are cached for a TTL.' },
    { q: 'How many round trips does a TCP handshake cost?', a: 'One round trip (SYN, SYN-ACK), and the client can send data with the final ACK.' },
    { q: 'What extra setup does TLS 1.3 add on top of TCP?', a: 'About one more round trip for the TLS handshake (TLS 1.2 needs about two).' },
    { q: 'What does TCP promise that UDP does not?', a: 'Reliable, in-order delivery with resends and congestion control.' },
    { q: 'Rough RTT inside one data center vs across continents?', a: 'About 0.5 ms in a data center; about 70–150 ms across continents.' },
    { q: 'Why use a connection pool?', a: 'To reuse open connections so requests skip TCP and TLS handshakes.' },
    { q: 'What is head-of-line blocking in TCP?', a: 'One lost packet makes the receiver wait, so all later bytes on that connection stall until it is resent.' },
    { q: 'Name two common users of UDP.', a: 'DNS lookups and real-time media like voice and video. QUIC (HTTP/3) also runs on UDP.' },
  ],
  mcq: [
    {
      q: 'A service in Mumbai calls a service in Virginia over HTTPS, opening a new connection for every request. p50 latency is about 600 ms. What fixes most of it?',
      options: ['Add more CPU to the Virginia service', 'Reuse connections with keep-alive and a connection pool', 'Switch the payload from JSON to XML', 'Lower the DNS TTL'],
      answer: 1,
      why: 'Each new connection pays TCP plus TLS handshakes, several cross-ocean round trips. Reusing connections removes those. More CPU is tempting but the time is spent waiting on the network, not computing.',
    },
    {
      q: 'You are building live voice chat. Which transport fits best and why?',
      options: ['UDP (or a UDP-based protocol), because late audio is useless and resends cause stalls', 'TCP, because it never loses data', 'HTTP/1.1 long polling', 'SMTP'],
      answer: 0,
      why: 'For live audio, a packet that arrives late is as bad as a lost one, so UDP-based protocols skip resends. TCP sounds safer but its resends and in-order delivery cause audible freezes.',
    },
    {
      q: 'You want to move traffic away from a failing region using DNS. Users keep hitting the old region for many minutes. What explains it?',
      options: ['TCP congestion control', 'TLS session tickets', 'Clients and resolvers cache DNS answers until the TTL expires', 'UDP packet loss'],
      answer: 2,
      why: 'Resolvers and clients cache DNS answers for the TTL (and some ignore it), so changes spread slowly. TLS session reuse is tempting but it only speeds handshakes; it does not pin the target IP.',
    },
    {
      q: 'A mobile app uses HTTP/2 over a lossy cellular link. One lost packet stalls all streams. Which change targets the root cause?',
      options: ['Open more HTTP/2 streams', 'Increase the TCP keep-alive interval', 'Compress headers more', 'Move to HTTP/3, which runs on QUIC over UDP with per-stream delivery'],
      answer: 3,
      why: 'HTTP/2 multiplexes streams over one TCP connection, so TCP head-of-line blocking stalls them all. QUIC orders each stream separately. More streams on the same TCP connection make the stall worse, not better.',
    },
    {
      q: 'Which statement about TLS cost is correct?',
      options: ['TLS adds no round trips; it only encrypts', 'TLS 1.3 adds about 1 round trip to a new connection, and reused connections avoid it', 'TLS needs a new handshake for every HTTP request', 'TLS replaces the TCP handshake'],
      answer: 1,
      why: 'TLS 1.3 needs about one extra round trip when a connection is first opened. After that, every request on the same connection reuses the keys. The idea that every request re-handshakes is a common mistake.',
    },
  ],
  scenarios: [
    {
      q: 'After a new cloud load balancer is placed in front of an internal service, clients see bursts of `connection reset` errors, almost always on the first request after a quiet minute. The load balancer closes idle connections after 60 s, and the client pool keeps idle connections for 300 s. What is happening and what do you change?',
      a: 'The load balancer drops connections that sat idle for 60 s, but the pool still thinks they are open and hands one out, so the first request on it hits a dead socket and gets a reset. Set the pool idle timeout below the load balancer limit (for example 50 s), or send TCP keep-alives more often than every 60 s, and retry idempotent requests once on a reset. The trade-off is a few more fresh TCP and TLS handshakes after quiet periods. Watch the reset error rate and new connections per second to confirm the errors are gone without a handshake spike.',
    },
    {
      q: 'A checkout service in Frankfurt calls a fraud-scoring partner in Singapore, about 150 ms RTT away, opening a fresh HTTPS connection with TLS 1.2 for every call. Roughly how long does each call spend on the network, and what would you change?',
      a: 'A fresh connection pays 1 RTT for TCP, about 2 for TLS 1.2 and 1 for the request itself: 4 × 150 = 600 ms before any server time. Moving to TLS 1.3 cuts that to 3 RTTs (450 ms), and reusing pooled keep-alive connections cuts it to 1 RTT (150 ms), so pooling is the big win. The trade-off is idle sockets and memory held on both sides, plus pool limits to tune. Track the share of calls that open a new connection and p99 call latency; if 150 ms is still too much, ask for a partner endpoint closer to Frankfurt.',
    },
  ],
  explain:
    'Explain to a new teammate why opening a new HTTPS connection per request to a server in another continent is slow, and what you would change.',
  kinds: ['dns', 'lb'],
  read: [
    {
      title: 'High Performance Browser Networking: Building Blocks of TCP',
      url: 'https://hpbn.co/building-blocks-of-tcp/',
      note: 'Free book chapter by Ilya Grigorik: handshakes, congestion control and head-of-line blocking.',
      free: true,
    },
    {
      title: 'High Performance Browser Networking: TLS',
      url: 'https://hpbn.co/transport-layer-security-tls/',
      note: 'Why TLS costs round trips and how session resumption and reuse help.',
      free: true,
    },
    {
      title: 'RFC 9000: QUIC',
      url: 'https://www.rfc-editor.org/rfc/rfc9000',
      note: 'Primary spec for QUIC, the UDP-based transport under HTTP/3. Skim the overview.',
      free: true,
    },
  ],
};

export default u;
