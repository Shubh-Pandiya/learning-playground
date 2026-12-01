import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'dns',
  eli5: {
    analogy: 'Directory enquiries with a chain of phone books',
    story: [
      'Computers find each other by number (an IP address), but people remember names like `shop.example.com`. Something has to turn the name into the number, and it has to do it billions of times a day.',
      'Think of calling directory enquiries. You ask the operator for a number. The operator does not know every number, but knows which book to open: first the book that lists country books, then the country book, then the book for that one company. The company’s own book has the answer.',
      'The operator writes the answer on a sticky note and keeps it for a set time, so the next caller who asks gets it at once. When the time runs out, the note is thrown away and the books are checked again. That time limit is why a changed number takes a while to reach everyone.',
      'DNS (the Domain Name System) works the same way. Your device asks a **recursive resolver** (the operator). The resolver walks from the **root** servers to the **top-level domain** servers (such as `.com`) to the **authoritative** servers for your domain, and caches the answer for its **TTL**. Because the company controls its own book, it can also hand different callers different numbers, which is how DNS steers traffic.',
    ],
    mapping: [
      {
        everyday: 'Asking the operator',
        technical: 'Your device’s **stub resolver** sends the query to a **recursive resolver** (ISP, company, or public like `1.1.1.1`).',
      },
      { everyday: 'The book of country books', technical: 'The **root zone**, which lists the name servers for every top-level domain.' },
      { everyday: 'The country book', technical: 'The **TLD** servers (`.com`, `.org`, `.uk`), which list the name servers for each domain.' },
      {
        everyday: 'The company’s own book',
        technical: 'The **authoritative name servers** for `example.com`, which hold its **records** (`A`, `AAAA`, `CNAME`, `MX`, `SRV`...).',
      },
      { everyday: 'The sticky note and its time limit', technical: 'The resolver’s **cache**, kept for each record’s **TTL** in seconds.' },
      {
        everyday: 'Giving different callers different numbers',
        technical: '**Traffic policies**: weighted, latency, geolocation and failover answers from the authoritative servers.',
      },
    ],
    terms: [
      { term: 'Record', means: 'One entry in a zone, such as `api.example.com A 192.0.2.10` (a name, a type and a value).' },
      { term: 'Zone', means: 'The part of the name tree one party manages, such as everything under `example.com`.' },
      { term: 'TTL (time to live)', means: 'How many seconds a resolver may keep an answer before asking again.' },
      { term: 'NXDOMAIN', means: 'The answer "this name does not exist", which resolvers also cache (negative caching).' },
      { term: 'Delegation', means: 'An `NS` record in a parent zone saying which servers are authoritative for a child zone.' },
      { term: 'Glue record', means: 'An IP address for a name server, stored in the parent zone so resolvers can reach it.' },
      {
        term: 'EDNS Client Subnet (ECS)',
        means: 'An option that lets a resolver pass part of the user’s IP to the authoritative server, so location-based answers can be more accurate.',
      },
      { term: 'Anycast', means: 'The same IP address announced from many places, so each query reaches a nearby server.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'Resolving api.example.com with a cold cache',
      alt: 'A browser asks the operating system stub resolver, which asks a recursive resolver. The recursive resolver asks a root server, which refers it to the .com servers. Those refer it to the example.com authoritative servers, which return the A record. The resolver caches every answer and returns the IP to the client.',
      art: `
 App/OS stub     Recursive        Root    .com TLD   example
     |              |              |         |       .com auth
     |--api.ex..?-->| 1 cache miss |         |           |
     |              |--query------>|         |           |
     |              |<-NS for .com-|         |           |
     |              |--query---------------->|           |
     |              |<-NS ns1.example-dns.net|           |
     |              |--query---------------------------->|
     |              |<--A 192.0.2.10, TTL 300------------|
     |              | 2 cache all three answers
     |<-192.0.2.10--| 3 next asker: answer from cache
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'Names form a **tree** read right to left: root, then `com`, then `example`, then `api`. Authoritative servers store each zone as a set of records indexed by name and type; resolvers store a cache keyed by `(name, type, class)` with an expiry time. Each zone cut (delegation) is just `NS` records in the parent pointing to the child.',
      },
      {
        layer: 'Network',
        detail:
          'Queries normally use **UDP port 53**: one small packet each way, no handshake. Large answers set the truncated (TC) flag and the resolver retries over **TCP 53**. Encrypted variants (DNS over TLS on 853, DNS over HTTPS on 443) protect the path from the device to the resolver.',
      },
      {
        layer: 'Protocol',
        detail:
          'A response has an answer, an authority and an additional section. Resolvers follow **referrals** (`NS` plus glue) until they reach an authoritative answer (AA flag). **EDNS(0)** extends the classic 512-byte UDP limit and carries options such as client subnet and DNSSEC flags. Negative answers carry the zone’s `SOA` record, whose minimum field sets how long NXDOMAIN is cached (RFC 2308).',
      },
      {
        layer: 'Memory',
        detail:
          'A busy recursive resolver keeps millions of records in RAM. Its hit ratio is high because popular names are shared by many users; that sharing is also why TTLs control how fast a change spreads. Stub resolvers, browsers, language runtimes (for example the JVM) and connection pools keep their own caches on top.',
      },
      {
        layer: 'CPU',
        detail:
          'Answering from memory is cheap, so one server can handle very large query rates. The expensive cases are DNSSEC validation (signature checks), cache misses that need several upstream round trips, and floods of random names that can never be cached.',
      },
      {
        layer: 'Control plane',
        detail:
          'Records are edited through a provider API, Terraform or zone files in Git, then pushed to every authoritative server (zone transfer with `AXFR`/`IXFR` and `NOTIFY`, or the provider’s own replication). Health checkers feed traffic policies, which change answers automatically when a target fails.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Who answers a DNS query (resolution roles)',
      intro:
        'Four kinds of DNS software sit on the path from an app to an answer. Knowing which one caches what, and which one you control, explains most DNS surprises in production.',
      strategies: [
        {
          name: 'Stub resolver (OS, runtime and app caches)',
          plain: 'The small DNS client on your device that sends questions to a resolver and may keep its own short cache.',
          how: [
            'The app calls `getaddrinfo()` or its runtime’s resolver.',
            'The OS reads `/etc/resolv.conf` (or OS settings) for resolver addresses, search domains and options such as `ndots`.',
            'It sends a recursive query and waits for one complete answer.',
            'The OS, the language runtime or the app may cache the result for its own time, separate from the record TTL.',
          ],
          diagram: {
            title: 'Layers of caching on one machine',
            alt: 'An app calls the runtime resolver, which calls the OS resolver, which sends the query to a recursive resolver. Each layer can keep its own cache with its own lifetime.',
            art: `
  [app] HTTP client pool (keeps open connections)
    |
  [runtime] e.g. JVM address cache
    |
  [OS stub] systemd-resolved / mDNSResponder cache
    |  /etc/resolv.conf: nameserver, search, ndots
    v
  [recursive resolver]  (network)
`,
          },
          pros: [
            'Very simple: the device asks one question and gets one answer.',
            'Local caches remove repeated lookups for the same name.',
            'Search domains let short names like `db` resolve inside a cluster.',
          ],
          cons: [
            'Hidden caches in runtimes and connection pools can ignore the record TTL.',
            'Search domains and `ndots` can turn one lookup into several (Kubernetes uses `ndots:5` by default in pods).',
            'Behaviour differs between operating systems and languages.',
          ],
          useCases: ['Every client and server that connects by hostname.', 'Kubernetes pods resolving service names through the cluster DNS.'],
          avoidWhen: 'Avoid assuming the stub respects your TTL; check the runtime and connection pool settings before relying on DNS failover.',
        },
        {
          name: 'Recursive (caching) resolver',
          plain: 'The server that does the full lookup for clients, walking from the root down, and caches every answer for its TTL.',
          how: [
            'Receive a query from a stub and check the cache.',
            'On a miss, ask a root server, follow the referral to the TLD, then to the domain’s authoritative servers (iterative queries).',
            'Cache each answer and referral for its TTL, and NXDOMAIN for the SOA minimum.',
            'Return the final answer to the client; later clients get it from the cache.',
          ],
          diagram: {
            title: 'Cold, warm and partly warm lookups',
            alt: 'The first lookup takes three upstream round trips totalling 85 milliseconds. A lookup 10 seconds later is answered from cache in 0 milliseconds. After the record’s TTL expires, only the authoritative server is asked because the root and TLD referrals are still cached.',
            art: `
  cold cache   root 20ms -> .com 25ms -> auth 40ms = 85ms
  10 s later   cache hit                         =  0ms
  A expired    (root, .com still cached) auth 40ms
  cache entry: (api.example.com, A) -> 192.0.2.10
               expires at now + 300 s
`,
          },
          pros: [
            'Shared cache: popular names are answered locally for many users.',
            'Clients stay simple; only the resolver talks to the hierarchy.',
            'Can add security (DNSSEC validation, filtering) in one place.',
          ],
          cons: [
            'A slow or down resolver breaks name lookups for every client using it.',
            'Caches mean changes spread only as TTLs expire.',
            'Public resolvers far from the user can confuse location-based answers.',
          ],
          useCases: [
            'ISP and enterprise resolvers, public resolvers such as `1.1.1.1` and `8.8.8.8`.',
            'A local caching resolver on each host or node to cut latency and load.',
          ],
          avoidWhen: 'Avoid running a single resolver instance for a fleet; use at least two, ideally a node-local cache plus a shared tier.',
        },
        {
          name: 'Forwarding and conditional forwarding',
          plain: 'A resolver that does not walk the tree itself, but sends some or all queries to another resolver.',
          how: [
            'Configure a default forwarder, such as a company resolver or a cloud resolver.',
            'Add conditional rules: names under `corp.example.` go to the on-premises DNS, `svc.cluster.local.` to the cluster DNS.',
            'Cache answers locally on the forwarding resolver too.',
            'Use this to join DNS views across networks (cloud VPC to data centre, cluster to corporate).',
          ],
          diagram: {
            title: 'Send each suffix to the right place',
            alt: 'A node-local resolver forwards cluster names to CoreDNS, corporate names to on-premises DNS, and everything else to a cloud resolver that performs normal recursion.',
            art: `
  [node-local resolver + cache]
     | *.svc.cluster.local ---> [CoreDNS in cluster]
     | *.corp.example     ---> [on-prem DNS 10.0.0.53]
     | everything else    ---> [cloud resolver]
                                   |
                         root -> TLD -> authoritative
`,
          },
          pros: [
            'One place for clients to ask, many sources behind it.',
            'Connects private zones across cloud and on-premises networks.',
            'Adds another cache close to clients.',
          ],
          cons: [
            'Each hop adds latency and a failure point.',
            'Forwarding loops or wrong rules cause timeouts that are hard to trace.',
            'You inherit the upstream resolver’s caching and filtering behaviour.',
          ],
          useCases: ['Hybrid cloud where VPCs must resolve on-premises names.', 'Node-local DNS caches in Kubernetes that forward to the cluster DNS.'],
          avoidWhen: 'Avoid chains of three or more forwarders, which multiply latency and failure modes.',
        },
        {
          name: 'Authoritative name server (primary and secondaries)',
          plain: 'The server that holds the real records for a domain and gives final answers about it.',
          how: [
            'The registrar puts `NS` records (and glue if needed) for your domain into the TLD zone.',
            'The **primary** holds the editable copy; **secondaries** copy it by zone transfer (`AXFR` full, `IXFR` changes) after a `NOTIFY`.',
            'Each server answers with the AA (authoritative answer) flag and never recurses for others.',
            'The SOA serial number tells secondaries whether their copy is up to date.',
          ],
          diagram: {
            title: 'One zone, several servers',
            alt: 'An operator edits the zone on the primary server, which sends NOTIFY to two secondaries. The secondaries fetch the changes with IXFR. All three answer queries from resolvers.',
            art: `
  operator --edit, serial 41->42--> [primary]
                                     | NOTIFY
                         .-----------+-----------.
                         v                       v
                  [secondary A]           [secondary B]
                   IXFR serial 42          IXFR serial 42
  resolvers query any NS: answers carry the AA flag
`,
          },
          pros: [
            'You control the answers: records, TTLs and traffic policies.',
            'Several servers on separate networks remove single points of failure.',
            'Standard zone transfer allows multi-vendor setups.',
          ],
          cons: [
            'If every authoritative server is unreachable, your names stop resolving once caches expire.',
            'Secondaries can lag the primary briefly after a change.',
            'Running your own fleet means handling DDoS and patching yourself.',
          ],
          useCases: [
            'Every domain needs at least two authoritative servers (often from a managed provider).',
            'Internal zones served by BIND, PowerDNS or CoreDNS.',
          ],
          avoidWhen: 'Avoid running your own public authoritative fleet unless you can absorb DDoS; managed anycast providers usually do this better.',
        },
      ],
    },
    {
      name: 'Records, TTLs and caching',
      intro:
        'Most DNS behaviour comes from **which record types you use and how long answers are cached**. These choices decide how fast changes spread, how much load reaches your servers and what clients do when something is missing.',
      strategies: [
        {
          name: 'TTL tuning (and lowering TTL before a change)',
          plain: 'Choose how long resolvers may cache each record, and shorten it ahead of planned changes.',
          how: [
            'Use long TTLs (hours) for stable records such as `NS` and `MX`.',
            'Use shorter TTLs (30 to 300 s) for records you may need to move quickly, such as failover targets.',
            'Before a migration, lower the TTL and wait at least the **old** TTL so every cache picks up the short one.',
            'After the change has settled, raise the TTL again to cut query load.',
          ],
          diagram: {
            title: 'Lower first, then change',
            alt: 'A timeline: the TTL is 3600 seconds. One hour before the move it is lowered to 60. After waiting the old TTL, the record is changed and caches update within about a minute. Later the TTL is raised again.',
            art: `
  T-60min  TTL 3600 -> 60   (old caches may hold 1 h)
  T-0      wait done: every cache now holds <= 60 s
  T-0      change A 192.0.2.10 -> 198.51.100.20
  T+1min   most resolvers on the new IP
  T+1day   TTL back to 3600: fewer queries
`,
          },
          pros: [
            'Short TTLs make failover and migrations faster.',
            'Long TTLs cut query load and keep names working longer if your DNS provider has problems.',
            'Lowering in advance gives you both at different times.',
          ],
          cons: [
            'Short TTLs multiply queries to your authoritative servers and add lookup latency.',
            'Some clients and runtimes ignore TTLs or keep connections open anyway (the lab: 3% pinned clients stay on the old IP for hours).',
            'Forgetting to wait the old TTL makes the change look slow.',
          ],
          useCases: ['Data centre or cloud migrations.', 'Records used for regional failover.'],
          avoidWhen: 'Avoid very short TTLs on records that never change; they add load and remove a useful cache buffer during provider outages.',
        },
        {
          name: 'CNAME and alias (apex flattening)',
          plain: 'Make one name point to another name, so the target can change its IPs without you editing your records.',
          how: [
            '`www.example.com CNAME example.cdn.net` sends resolvers on to the CDN’s name.',
            'A CNAME cannot sit at the zone apex (`example.com`) next to `SOA` and `NS`, and cannot share a name with other records.',
            'Providers offer **alias** or **CNAME flattening**: the authoritative server looks up the target and returns its `A`/`AAAA` records directly.',
            'Keep CNAME chains short; each link can add a lookup.',
          ],
          diagram: {
            title: 'CNAME vs alias at the apex',
            alt: 'www.example.com is a CNAME to a CDN hostname, which resolves to an IP. example.com at the apex cannot be a CNAME, so an alias record returns the CDN’s A records directly.',
            art: `
  www.example.com  CNAME  example.cdn.net
  example.cdn.net  A      203.0.113.7       (CDN owns it)

  example.com      CNAME  ...   -> not allowed at apex
  example.com      ALIAS  example.cdn.net
     authoritative answers: A 203.0.113.7
`,
          },
          pros: [
            'The provider (CDN, load balancer) can change IPs without your involvement.',
            'Alias records give apex domains the same flexibility.',
            'Fewer records to maintain.',
          ],
          cons: [
            'Extra lookups for each CNAME in a chain.',
            'Alias or flattening is provider-specific, not a standard record type.',
            'A CNAME to a deleted resource can be taken over by someone else (dangling CNAME).',
          ],
          useCases: ['Pointing `www` and apex domains at a CDN or cloud load balancer.', 'Vanity hostnames for SaaS customers.'],
          avoidWhen: 'Avoid CNAMEs to third-party names you might delete later without also deleting the CNAME.',
        },
        {
          name: 'SRV records for service discovery',
          plain: 'Publish which hosts and ports offer a service, with priorities for failover and weights for load sharing.',
          how: [
            'Name the record `_service._proto.name`, such as `_api._tcp.example.com` (RFC 2782).',
            'Each answer gives priority, weight, port and target host.',
            'Clients use the **lowest priority** group first, and pick within it at random in proportion to **weight**.',
            'Higher-priority-number records act as backups when the first group is unavailable.',
          ],
          diagram: {
            title: 'Priority first, then weight',
            alt: 'Three SRV records at priority 10 have weights 60, 30 and 10 and get about 61, 30 and 10 percent of picks. A priority 20 backup is used only when all priority 10 hosts are down.',
            art: `
  _api._tcp.example.com SRV
    prio 10 weight 60 a:8443      ~61% of picks
    prio 10 weight 30 b:8443      ~30%
    prio 10 weight 10 c:8443      ~10%
    prio 20 weight  0 backup:8443  only if all prio 10 down
`,
          },
          pros: [
            'Carries ports as well as hosts, unlike `A` records.',
            'Built-in priorities and weights without a separate registry.',
            'Uses existing DNS infrastructure and caching.',
          ],
          cons: [
            'Many HTTP clients and browsers do not use SRV records.',
            'Changes spread only as TTLs expire, so it is slow for fast-moving instances.',
            'Health is not built in; the publisher must remove dead hosts.',
          ],
          useCases: [
            'SIP, XMPP, LDAP and Kerberos discovery.',
            'Kubernetes named ports (`_http._tcp.my-svc.my-ns.svc.cluster.local`) and internal service discovery.',
          ],
          avoidWhen: 'Avoid it for instances that change every few seconds; use a service registry with watches instead.',
        },
        {
          name: 'Negative caching (NXDOMAIN and the SOA minimum)',
          plain: 'Resolvers also remember that a name does not exist, for a time set by the zone.',
          how: [
            'A query for a missing name returns NXDOMAIN (or NODATA for a missing type) with the zone’s `SOA` record.',
            'Resolvers cache that negative answer for the smaller of the SOA TTL and its minimum field (RFC 2308).',
            'Repeated lookups for the same missing name are answered from cache.',
            'Keep the negative TTL short (for example 60 to 300 s) if names are created on demand.',
          ],
          diagram: {
            title: 'A cached "no"',
            alt: 'A client asks for new.example.com before the record exists and gets NXDOMAIN with an SOA minimum of 3600. The record is created a minute later, but the resolver keeps answering NXDOMAIN until its negative cache entry expires.',
            art: `
  10:00 query new.example.com -> NXDOMAIN
        SOA minimum 3600 -> resolver caches "no" 1 h
  10:01 record created at the authoritative
  10:30 query new.example.com -> NXDOMAIN (cached)
  11:00 negative entry expires -> A 192.0.2.50
`,
          },
          pros: [
            'Protects authoritative servers from repeated lookups of missing names.',
            'Speeds up answers for typos and probes.',
            'Standard and automatic.',
          ],
          cons: [
            'A name looked up before it was created stays "missing" for the negative TTL.',
            'Long SOA minimum values make that worse.',
            'Some runtimes keep their own negative cache (the JVM has a separate setting).',
          ],
          useCases: ['Every zone; tune it for zones where records are created by automation.', 'Protecting servers from random-name floods (partly).'],
          avoidWhen: 'Avoid long negative TTLs in zones where new names are created and used within seconds.',
        },
        {
          name: 'Serve-stale (RFC 8767)',
          plain: 'If the authoritative servers cannot be reached, the resolver keeps answering with the expired record instead of failing.',
          how: [
            'The resolver keeps expired records for a while instead of deleting them.',
            'When a refresh fails (timeout or server failure), it returns the stale answer.',
            'RFC 8767 recommends giving the stale answer a TTL of 30 s, so clients ask again soon.',
            'It keeps trying the authoritative servers and switches back when they recover.',
          ],
          diagram: {
            title: 'Old answer beats no answer',
            alt: 'The authoritative servers are unreachable for twenty minutes. Without serve-stale the resolver returns SERVFAIL after the cache expires. With serve-stale it keeps returning the last known IP with a 30-second TTL.',
            art: `
  auth servers   OK | unreachable 20 min | OK
  cache entry    fresh | expired ...........| fresh
  serve-stale off: SERVFAIL SERVFAIL SERVFAIL
  serve-stale on : 192.0.2.10 (TTL 30) ... same
  lab: 10,591 failed lookups -> 0
`,
          },
          pros: [
            'Turns a DNS provider outage into no visible failure for cached names.',
            'No change needed on the authoritative side.',
            'Supported by major resolvers (for example Unbound and BIND have options for it).',
          ],
          cons: [
            'Only helps names already in the cache.',
            'May keep sending users to an IP you deliberately removed, if the authoritative is down at the same time.',
            'You rarely control the resolvers your users use.',
          ],
          useCases: ['Resolvers you run for your own fleet, to survive upstream DNS outages.', 'Public resolvers protecting users from authoritative outages.'],
          avoidWhen: 'Avoid relying on it as your only defence; it is a resolver feature, so you cannot depend on every user’s resolver having it.',
        },
      ],
    },
    {
      name: 'Traffic policies at the authoritative server',
      intro:
        'Because the authoritative server chooses what to answer, it can **steer traffic**. Each policy answers a different question: share load, test new versions, send users to the fastest or nearest region, or move away from failed targets. Managed DNS providers such as Route 53 offer most of these as routing policies.',
      strategies: [
        {
          name: 'Round robin (several A records)',
          plain: 'Return several IP addresses for one name, in rotating order, so clients spread across them.',
          how: [
            'Publish several `A`/`AAAA` records for the same name.',
            'The server (or resolver) rotates their order in each answer.',
            'Most clients try the first address, so load spreads roughly by rotation.',
            'Good clients try the next address if the first fails.',
          ],
          diagram: {
            title: 'Rotating answers',
            alt: 'Three queries for api.example.com return the same three IPs in rotated order. Because resolvers cache one order and serve many users, the user share per IP is uneven: 63, 24 and 13 percent in the lab.',
            art: `
  query 1 -> 10.0.0.1, 10.0.0.2, 10.0.0.3
  query 2 -> 10.0.0.2, 10.0.0.3, 10.0.0.1
  query 3 -> 10.0.0.3, 10.0.0.1, 10.0.0.2
  but: 1 big resolver caches 1 order for 20k users
  lab users per IP: 63% / 24% / 13%
`,
          },
          pros: [
            'Built into every DNS server; no health checks or extra service needed.',
            'Spreads load across servers or regions roughly.',
            'Clients that retry other addresses get basic redundancy.',
          ],
          cons: [
            'Balances resolvers, not users: a big resolver sends all its users to the same first IP.',
            'Dead IPs keep being returned unless health checks remove them.',
            'No awareness of load or latency.',
          ],
          useCases: ['Spreading clients across a few identical load balancers.', 'Simple redundancy for internal services with retrying clients.'],
          avoidWhen: 'Avoid it as your only load balancing when you need even load or fast removal of failed servers.',
        },
        {
          name: 'Weighted routing',
          plain: 'Answer with each target in proportion to a weight you set, such as 90% to the old version and 10% to the new one.',
          how: [
            'Create records for the same name, each with a weight (for example 90 and 10).',
            'For each query, the server picks one record at random in proportion to the weights.',
            'Change weights to shift traffic gradually; a weight of 0 drains a target.',
            'Combine with health checks so unhealthy targets are skipped.',
          ],
          diagram: {
            title: '90 / 10 split by answer',
            alt: 'An authoritative server with weights 90 and 10 answers ten thousand queries: about nine thousand point to v1 and one thousand to v2.',
            art: `
  api.example.com  weight 90 -> 192.0.2.10 (v1)
  api.example.com  weight 10 -> 192.0.2.20 (v2)
  10,000 queries -> v1: 9,058   v2: 942   (lab)
  shift: 90/10 -> 50/50 -> 0/100 over days
`,
          },
          pros: [
            'Simple gradual migrations between regions, clusters or providers.',
            'Works across clouds because it only changes DNS answers.',
            'Instant drain by setting a weight to zero (after TTLs expire).',
          ],
          cons: [
            'Splits by query, and resolvers cache answers, so the user split is approximate.',
            'Changes are slow to take effect (TTL) compared with a load balancer.',
            'Not sticky per user unless the resolver happens to cache one answer.',
          ],
          useCases: ['Migrating traffic from one region or cloud to another.', 'Coarse canaries for whole stacks behind different load balancers.'],
          avoidWhen: 'Avoid it for fine-grained canaries that need per-user stickiness or exact percentages; do those at the load balancer or gateway.',
        },
        {
          name: 'Latency-based routing',
          plain: 'Answer with the region that has the lowest measured network latency from the user’s resolver.',
          how: [
            'Create one record per region (for example `us-east`, `eu-west`, `ap-south`).',
            'The provider keeps latency measurements between networks and its regions.',
            'For each query it finds the resolver’s (or ECS subnet’s) network and returns the lowest-latency healthy region.',
            'Attach health checks so a failed region is skipped.',
          ],
          diagram: {
            title: 'Pick the fastest region',
            alt: 'A resolver in Frankfurt has measured latencies of 18 milliseconds to eu-west, 95 to us-east and 140 to ap-south. The answer is eu-west, or us-east when eu-west is unhealthy.',
            art: `
  resolver in Frankfurt
    eu-west   18 ms  <- answer
    us-east   95 ms
    ap-south 140 ms
  eu-west unhealthy -> answer us-east (95 ms)
`,
          },
          pros: [
            'Usually gives the best user latency for active-active regions.',
            'Adapts as network conditions change.',
            'Combines well with health checks for regional failover.',
          ],
          cons: [
            'Measures from the resolver, not the user, unless ECS is supported.',
            'Can move traffic between regions unexpectedly when latency shifts, which affects capacity planning.',
            'Does not consider region load.',
          ],
          useCases: ['Active-active APIs in several cloud regions.', 'Global SaaS where every region serves every user.'],
          avoidWhen: 'Avoid it when data residency rules say which region a user must use; use geolocation routing instead.',
        },
        {
          name: 'Geolocation and geoproximity routing',
          plain: 'Answer based on where the user appears to be, by country, continent or distance to each region.',
          how: [
            'Map locations to targets: `DE -> eu-west`, `US -> us-east`, default for the rest.',
            'The server looks up the resolver IP or ECS subnet in a geo-IP database.',
            'Geoproximity picks by distance and can add a bias to grow or shrink a region’s area.',
            'Always define a default answer for locations that do not match.',
          ],
          diagram: {
            title: 'Answers by country',
            alt: 'Queries from Germany get the eu-west IP, from the United States the us-east IP, from India the ap-south IP, and from anywhere else the default.',
            art: `
  resolver country -> answer
    DE, FR, NL ...  -> eu-west  192.0.2.10
    US, CA          -> us-east  198.51.100.10
    IN              -> ap-south 203.0.113.10
    (default)       -> us-east  198.51.100.10
`,
          },
          pros: [
            'Keeps users in a chosen region for legal, licensing or language reasons.',
            'Predictable: the same location gets the same answer.',
            'Lets you send each market to its own stack.',
          ],
          cons: [
            'Geo-IP databases are wrong for some networks, VPNs and mobile carriers.',
            'Public resolvers can make users look like they are somewhere else without ECS.',
            'Not latency-aware: the nearest region by map is not always the fastest.',
          ],
          useCases: ['Data residency: EU users served by EU infrastructure.', 'Country-specific content and licensing.'],
          avoidWhen: 'Avoid it as a strict security control; users can change location with a VPN, so enforce residency in the application too.',
        },
        {
          name: 'Failover routing with health checks',
          plain: 'Answer with the primary target while it is healthy, and switch to a secondary when health checks say it is down.',
          how: [
            'Create a primary and a secondary record for the same name.',
            'Health checkers probe the primary every few seconds from several locations.',
            'After a number of failed checks, the server answers with the secondary instead.',
            'Total failover time is roughly detection time plus the record TTL (plus clients that cache longer).',
          ],
          diagram: {
            title: 'Detection plus TTL',
            alt: 'The primary fails at time zero. Health checks every 10 seconds need three failures, so DNS answers change at 30 seconds. With a 60-second TTL, about half of resolvers have switched by 60 seconds and all by 90 seconds.',
            art: `
  t=0   primary dies
  t=30  3 failed checks (every 10 s) -> answer secondary
  t=60  ~50% of resolvers refreshed -> secondary
  t=90  all resolvers on secondary (30 + TTL 60)
  worst case ~= interval x failures + TTL (+ pinned)
`,
          },
          pros: [
            'Works across regions and providers with no shared load balancer.',
            'Automatic: no human needed at 3 a.m.',
            'Cheap compared with running a global load balancer.',
          ],
          cons: [
            'Minutes-scale failover at best; clients that pin IPs take longer.',
            'Health checks can flap or be wrong (checking a page that is up while the app is broken).',
            'The secondary must have capacity for the full load.',
          ],
          useCases: ['Active-passive regional disaster recovery.', 'Failing over to a static "sorry" page or another provider.'],
          avoidWhen: 'Avoid it when you need failover in seconds; use anycast or a global load balancer in front instead.',
        },
        {
          name: 'Multivalue answer routing',
          plain: 'Return several healthy IPs picked at random, so clients have alternatives and dead IPs are left out.',
          how: [
            'Create several records, each with its own health check.',
            'For each query, return a random set of healthy records (Route 53 returns up to eight).',
            'Clients try the first and fall back to the others on failure.',
            'Unhealthy records are removed from answers automatically.',
          ],
          diagram: {
            title: 'Random healthy subset',
            alt: 'Ten records exist, one of them unhealthy. Each answer returns up to eight healthy records in random order; the unhealthy one never appears.',
            art: `
  records: ip1 .. ip10   (ip4 failing health check)
  answer A: ip7 ip2 ip9 ip1 ip5 ip10 ip3 ip8
  answer B: ip3 ip6 ip1 ip8 ip10 ip2 ip7 ip9
  ip4 never returned while unhealthy
`,
          },
          pros: ['Better than plain round robin: failed targets drop out.', 'Gives clients several alternatives in one answer.', 'No load balancer needed.'],
          cons: [
            'Still not a load balancer: no awareness of load and still affected by caching.',
            'Answer size grows with the number of records.',
            'Depends on clients actually trying alternative addresses.',
          ],
          useCases: ['Small fleets of identical endpoints without a load balancer.', 'Extra resilience for internal endpoints with retrying clients.'],
          avoidWhen: 'Avoid it as a replacement for a real load balancer in front of large fleets.',
        },
      ],
    },
    {
      name: 'Running DNS reliably',
      intro:
        'If DNS fails, every service behind it looks down, even when it is healthy. These strategies cover **where authoritative servers run, how many providers you depend on, and how internal and external answers differ**.',
      strategies: [
        {
          name: 'Anycast authoritative DNS',
          plain: 'Announce the name servers’ IPs from many locations, so queries reach a nearby server and attacks are spread out.',
          how: [
            'Run identical authoritative servers in many sites, all announcing the same IP prefix with BGP.',
            'Routers send each resolver’s query to the nearest site.',
            'Each site withdraws its announcement when it is unhealthy, so traffic moves to the next site.',
            'Use several anycast IPs (in different prefixes) in the NS set for extra safety.',
          ],
          diagram: {
            title: 'One NS address, many sites',
            alt: 'ns1.example.net has one IP announced from Amsterdam, Virginia and Singapore. Resolvers reach the closest site. A site that loses its health check withdraws the route and its traffic moves to another site.',
            art: `
  ns1.example.net = 198.51.100.53 announced from:
    [AMS]  [IAD]  [SIN]  [GRU] ...
  resolver EU  --> AMS     resolver Asia --> SIN
  site unhealthy -> withdraws BGP route
               -> its resolvers move to next site
`,
          },
          pros: [
            'Low query latency worldwide.',
            'DDoS traffic is split across sites instead of hitting one.',
            'Failover by routing, without waiting for NS TTLs.',
          ],
          cons: [
            'Needs BGP, IP space and many sites, so most teams buy it from a provider.',
            'Health-based withdrawal can go wrong: if every site decides it is unhealthy at once, all withdraw.',
            'Debugging is harder because "which server answered" depends on where you ask from.',
          ],
          useCases: ['Public authoritative DNS for any important domain (usually via a managed provider).', 'Public recursive resolvers such as `1.1.1.1`.'],
          avoidWhen: 'Avoid building it yourself without network engineering staff; use a managed anycast DNS provider.',
        },
        {
          name: 'Multi-provider authoritative DNS (secondary DNS)',
          plain: 'Serve your zone from two independent DNS providers, so one provider’s outage does not take your names offline.',
          how: [
            'Keep one source of truth (zone files in Git, or a primary that sends zone transfers).',
            'Push the same records to both providers by API or by `AXFR`/`IXFR` with `NOTIFY`.',
            'List name servers from both providers in the registrar’s `NS` set.',
            'Avoid provider-only features (alias, traffic policies) or rebuild them on both sides.',
          ],
          diagram: {
            title: 'Two providers, one zone',
            alt: 'Zone files in Git are pushed to provider A and provider B. The registrar lists four name servers, two from each provider. If provider A fails, resolvers retry provider B.',
            art: `
  [zone in Git] --CI push--> [provider A] ns1, ns2
        |                       ^
        '------AXFR/API-----> [provider B] ns3, ns4
  registrar NS set: ns1 ns2 ns3 ns4
  A down -> resolvers time out, retry ns3/ns4
`,
          },
          pros: ['Survives a full outage of one DNS provider.', 'No single vendor lock-in for a critical dependency.', 'Standard protocols make it possible.'],
          cons: [
            'Provider-specific routing features do not transfer, so policies get simpler or duplicated.',
            'Two systems to keep in sync, including DNSSEC keys.',
            'Resolvers waste time timing out on the failed provider’s servers.',
          ],
          useCases: ['Large consumer sites and SaaS where DNS downtime is very costly.', 'Regulated industries that require supplier redundancy.'],
          avoidWhen: 'Avoid it if your setup depends heavily on one provider’s traffic policies and you cannot rebuild them on the second.',
        },
        {
          name: 'Split-horizon DNS (internal vs external views)',
          plain: 'Give different answers for the same name depending on whether the question comes from inside or outside your network.',
          how: [
            'Define two views: internal (office, VPC) and external (internet).',
            'Inside, `api.example.com` returns a private IP; outside, the public load balancer.',
            'Select the view by the source network or by which resolver is asked.',
            'Keep both views generated from one source so they do not drift.',
          ],
          diagram: {
            title: 'Same name, two answers',
            alt: 'A laptop inside the corporate network asks the internal resolver and gets the private IP 10.0.5.20. A user on the internet asks a public resolver and gets the public IP 203.0.113.20.',
            art: `
  inside VPC / office --> [internal resolver]
       api.example.com -> 10.0.5.20  (private LB)
  internet user ------> [public resolver -> auth]
       api.example.com -> 203.0.113.20 (public LB)
  same name, view chosen by where the query comes from
`,
          },
          pros: [
            'Internal traffic stays on private networks with one hostname.',
            'Internal-only names are not exposed publicly.',
            'Certificates and URLs stay the same inside and outside.',
          ],
          cons: [
            'Confusing to debug: "works for me" depends on where you are.',
            'Views can drift apart if edited by hand.',
            'VPN and remote-work setups can pick the wrong view.',
          ],
          useCases: [
            'Private cloud zones attached to VPCs, with public zones for the same domain.',
            'Corporate networks reaching internal services by public names.',
          ],
          avoidWhen:
            'Avoid it when a single public answer plus private networking (for example private endpoints) would do; fewer views means fewer surprises.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Long-lived connections and app caches pin old IPs',
      plain:
        'You change a record and wait the TTL, but some clients keep talking to the old IP for hours. Connection pools reuse open connections without new lookups, and some runtimes cache addresses on their own terms (in Java, `networkaddress.cache.ttl=-1` means cache forever).',
      symptom: 'Traffic to the old IP falls quickly and then flattens at a few percent for hours; the old servers cannot be switched off without errors.',
      detect:
        'Watch request counts per client or user agent on the old endpoint after the TTL has passed; log the resolved IP and connection age in clients you own.',
      prevent:
        'Set runtime DNS cache settings explicitly (for example `networkaddress.cache.ttl` in the JVM), cap connection lifetime in pools and HTTP clients, and drain old endpoints with connection close or HTTP/2 `GOAWAY`.',
      fix: 'Keep the old endpoint running (or proxying to the new one) until its traffic is near zero, then ask the remaining client owners to restart or upgrade.',
      diagram: {
        title: 'The long tail after a change',
        alt: 'After an IP change with TTL 300, the share of clients on the old IP drops from 80 percent at one minute to about 3 percent at five minutes, then stays at 3 percent for hours because those clients pin the IP.',
        art: `
  share on old IP (TTL 300, lab)
  80% |#
      |#
      |#
   3% |# ######################################
      +----------------------------------------> time
       1m 5m          1h               6h
  the flat tail = pinned connections and runtimes
`,
      },
    },
    {
      name: 'Lame delegation',
      plain:
        'The parent zone lists a name server for your domain that does not actually serve it (it answers with an error, a referral, or not at all). Resolvers that pick that server get slow or failed answers.',
      symptom: 'Intermittent lookup failures or high resolution latency for some users; works on one resolver and fails on another.',
      detect:
        'Query every listed name server directly (`dig @nsX example.com SOA`) and check each returns an authoritative answer with the same SOA serial; run this check in CI or monitoring.',
      prevent: 'Change the registrar `NS` set and the zone’s own `NS` records together, and keep an automated check that every listed server is authoritative.',
      fix: 'Remove the broken server from the parent `NS` set (or make it serve the zone again), then wait for the parent NS TTL.',
    },
    {
      name: 'Dangling CNAME enables subdomain takeover',
      plain:
        'A CNAME still points at a cloud resource (a storage bucket, an app hostname) that was deleted. Anyone who creates a resource with that name can now serve content on your subdomain.',
      symptom: 'A subdomain shows content you did not publish, or the provider’s "not found" page; security researchers report a takeover.',
      detect:
        'Regularly scan your zones for CNAMEs whose targets no longer exist or return provider "unclaimed" errors; tie DNS records to the owning resource in inventory.',
      prevent:
        'Delete the DNS record before (or together with) the resource, manage both in the same infrastructure-as-code change, and avoid wildcard CNAMEs to shared platforms.',
      fix: 'Remove or repoint the CNAME immediately, then review cookies scoped to the parent domain and rotate anything that may have been exposed.',
    },
    {
      name: 'Parent NS and glue left on the old provider after migration',
      plain:
        'You move a zone to a new DNS provider and update records there, but the registrar still delegates to the old provider (or the glue still has old IPs). Resolvers keep getting the old answers, or fail when the old account is closed.',
      symptom: 'Changes made at the new provider have no effect for most users; everything breaks the day the old provider account is deleted.',
      detect: 'Compare `dig NS example.com @a.gtld-servers.net` (the parent’s view) with the name servers you think you use; alert on mismatch.',
      prevent:
        'Migrate in order: copy the zone, verify the new servers answer identically, switch the registrar NS set, wait the parent NS TTL (often one or two days), only then close the old provider.',
      fix: 'Update the delegation at the registrar, keep the old provider serving the same data until the parent NS TTL has passed.',
    },
    {
      name: 'Large responses truncated or dropped (UDP size and TCP 53)',
      plain:
        'Answers with many records or DNSSEC signatures do not fit in one UDP packet. The server sets the truncated flag and the resolver must retry over TCP, but a firewall blocks TCP 53 or drops fragmented UDP.',
      symptom:
        'Only some names fail (the ones with large answers); timeouts or SERVFAIL from certain networks; failures appear after adding records or enabling DNSSEC.',
      detect: 'Test with `dig +tcp` and `dig +bufsize=1232` from several networks; monitor response sizes and TC-flag rates on authoritative servers.',
      prevent:
        'Allow TCP 53 alongside UDP everywhere, keep answers small (fewer records per name), and use an EDNS buffer size around 1232 bytes to avoid fragmentation.',
      fix: 'Open TCP 53 on the blocking firewall, or reduce the answer size (split records, shorter multivalue sets) until it fits.',
    },
    {
      name: 'GeoDNS sends users far away via public resolvers without ECS',
      plain:
        'Location-based policies see the resolver’s IP, not the user’s. If a user’s resolver is far away and does not send EDNS Client Subnet (ECS), the user gets the region nearest the resolver instead.',
      symptom: 'Users in one country see high latency and are served by a distant region; server logs show their traffic in the wrong region.',
      detect: 'Compare the client IP’s location seen by the application with the region DNS chose; group by resolver to find the ones that cause it.',
      prevent:
        'Support ECS on your authoritative servers (RFC 7871) where your provider allows it, prefer anycast or latency-based steering at the HTTP layer for latency, and redirect at the application if a user lands in the wrong region.',
      fix: 'Add policy overrides for the affected resolver networks, or move steering for latency-sensitive traffic to anycast or a global load balancer.',
    },
    {
      name: 'CNAME at the zone apex or next to other records',
      plain:
        'Someone adds a CNAME for `example.com` itself, or for a name that already has `MX` or `TXT` records. The standard forbids a CNAME sharing a name with other data, so servers reject it or behave differently.',
      symptom: 'The zone fails to load, mail stops being delivered, or verification `TXT` records disappear for some resolvers.',
      detect: 'Validate zones in CI with a checker such as `named-checkzone` or your provider’s API validation before applying changes.',
      prevent: 'Use alias or CNAME-flattening records at the apex, and never put a CNAME on a name that has other records.',
      fix: 'Replace the CNAME with an alias or `A`/`AAAA` records and restore the other records for that name.',
    },
  ],
  matrix: {
    caption:
      'DNS strategies compared. Latency means added lookup or failover delay; consistency means how quickly a change reaches clients. Figures are approximate.',
    rows: [
      {
        strategy: 'Stub resolver caches',
        latency: 'Lowest (local)',
        consistency: 'May ignore TTL',
        complexity: 'Low, but hidden',
        cost: 'Free',
        bestFor: 'Every client',
      },
      {
        strategy: 'Recursive resolver',
        latency: '0 ms hit, ~100 ms cold',
        consistency: 'Up to TTL stale',
        complexity: 'Low to run',
        cost: 'Low',
        bestFor: 'Shared caching for fleets',
      },
      {
        strategy: 'Conditional forwarding',
        latency: 'Extra hop per miss',
        consistency: 'As upstream',
        complexity: 'Medium (rules)',
        cost: 'Low',
        bestFor: 'Hybrid and cluster DNS',
      },
      {
        strategy: 'Authoritative + secondaries',
        latency: 'One round trip',
        consistency: 'Seconds of transfer lag',
        complexity: 'Medium',
        cost: 'Low to medium',
        bestFor: 'Owning your zones',
      },
      {
        strategy: 'TTL tuning',
        latency: 'Short TTL adds misses',
        consistency: 'Short TTL = faster change',
        complexity: 'Low',
        cost: 'More queries if short',
        bestFor: 'Migrations, failover',
      },
      {
        strategy: 'CNAME / alias',
        latency: 'Extra lookup per hop',
        consistency: 'Follows target',
        complexity: 'Low',
        cost: 'Free',
        bestFor: 'CDN and LB targets',
      },
      {
        strategy: 'SRV records',
        latency: 'One lookup',
        consistency: 'TTL-bound',
        complexity: 'Medium (client support)',
        cost: 'Free',
        bestFor: 'Ports, priorities, weights',
      },
      {
        strategy: 'Negative caching',
        latency: 'Fast "no"',
        consistency: 'New names hidden until expiry',
        complexity: 'Low',
        cost: 'Saves queries',
        bestFor: 'Every zone (tune SOA min)',
      },
      {
        strategy: 'Serve-stale',
        latency: 'No added delay',
        consistency: 'Old answer during outage',
        complexity: 'Low (resolver flag)',
        cost: 'Free',
        bestFor: 'Surviving upstream outages',
      },
      {
        strategy: 'Round robin',
        latency: 'None added',
        consistency: 'Uneven per user',
        complexity: 'Lowest',
        cost: 'Free',
        bestFor: 'A few identical LBs',
      },
      {
        strategy: 'Weighted',
        latency: 'None added',
        consistency: 'Approximate split',
        complexity: 'Low',
        cost: 'Per query (managed)',
        bestFor: 'Region or cloud migration',
      },
      {
        strategy: 'Latency-based',
        latency: 'Usually best region',
        consistency: 'Can shift by itself',
        complexity: 'Low (managed)',
        cost: 'Per query (managed)',
        bestFor: 'Active-active regions',
      },
      {
        strategy: 'Geolocation / geoproximity',
        latency: 'Good, not always best',
        consistency: 'Stable per location',
        complexity: 'Medium (rules)',
        cost: 'Per query (managed)',
        bestFor: 'Data residency, markets',
      },
      {
        strategy: 'Failover + health checks',
        latency: 'Detect + TTL (~90 s at TTL 60)',
        consistency: 'Clients switch over a TTL',
        complexity: 'Medium',
        cost: 'Health check fees',
        bestFor: 'Active-passive DR',
      },
      {
        strategy: 'Multivalue answer',
        latency: 'None added',
        consistency: 'Healthy subset',
        complexity: 'Low',
        cost: 'Health check fees',
        bestFor: 'Small fleets, no LB',
      },
      {
        strategy: 'Anycast authoritative',
        latency: 'Nearest site',
        consistency: 'Sites must sync',
        complexity: 'High to build',
        cost: 'Provider-level',
        bestFor: 'Public zones, DDoS',
      },
      {
        strategy: 'Multi-provider DNS',
        latency: 'Timeouts on failed side',
        consistency: 'Two copies to sync',
        complexity: 'High',
        cost: 'Two contracts',
        bestFor: 'Surviving a provider outage',
      },
      {
        strategy: 'Split-horizon',
        latency: 'None added',
        consistency: 'Views can drift',
        complexity: 'Medium',
        cost: 'Low',
        bestFor: 'Private vs public answers',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'DNS is a very large, **eventually consistent** cache. Authoritative servers are the source of truth and every resolver keeps copies for the TTL, so for a while different users get different answers. That is the trade-off the TTL makes explicit.',
      'In normal operation (the PACELC "else" branch) DNS chooses **latency over consistency**: answering from cache in microseconds instead of checking the authoritative on every query.',
      'During a partition between resolvers and authoritative servers, caching and serve-stale choose **availability**: old answers keep working. A resolver that returns SERVFAIL instead is choosing consistency, and users see an outage.',
      'Secondaries copy zones asynchronously (`NOTIFY` then `IXFR`), so even the authoritative side can disagree for seconds after a change. Do not use DNS for data that must be the same for everyone at once, such as leader election.',
    ],
  },
  tools: [
    {
      name: 'Amazon Route 53',
      type: 'Managed cloud',
      pickWhen:
        'You run on AWS and want weighted, latency, geolocation, failover and multivalue policies with health checks and alias records to AWS resources.',
      avoidWhen: 'You need standard zone transfers to a second provider; Route 53 does not support standard zone transfers (`AXFR`/`IXFR`), so the second provider must be fed by API.',
    },
    {
      name: 'Cloudflare DNS',
      type: 'Managed cloud',
      pickWhen: 'You want fast anycast authoritative DNS with CNAME flattening, often together with its CDN and DDoS protection.',
      avoidWhen: 'You need complex traffic policies without buying its load balancing add-on.',
    },
    {
      name: 'Google Cloud DNS',
      type: 'Managed cloud',
      pickWhen: 'Workloads on Google Cloud needing public and private zones, with routing policies and DNSSEC.',
      avoidWhen: 'Most of your infrastructure is on another cloud and you want its native integrations.',
    },
    {
      name: 'NS1 (IBM)',
      type: 'Commercial',
      pickWhen: 'You need advanced traffic steering based on real-time data and an API-first managed DNS, often as one of two providers.',
      avoidWhen: 'Simple zones where a cloud provider’s built-in DNS is enough.',
    },
    {
      name: 'BIND 9',
      type: 'Open source',
      pickWhen: 'You run your own authoritative or recursive servers and want the reference implementation with views, zone transfers and DNSSEC.',
      avoidWhen: 'You want a small, easily configured cache; Unbound or CoreDNS are simpler.',
    },
    {
      name: 'Unbound',
      type: 'Open source',
      pickWhen: 'A validating, caching recursive resolver for a fleet or a node, with serve-stale and prefetch options.',
      avoidWhen: 'You need a full authoritative server for many zones.',
    },
    {
      name: 'CoreDNS',
      type: 'Open source',
      pickWhen: 'Kubernetes cluster DNS or a plugin-based DNS server (file zones, forwarding, caching, service discovery).',
      avoidWhen: 'You need a public authoritative fleet with traffic policies and anycast; use a managed provider.',
    },
    {
      name: 'PowerDNS',
      type: 'Open source',
      pickWhen: 'Authoritative DNS backed by a database or API, or a scriptable recursor, for hosting providers and large internal zones.',
      avoidWhen: 'A handful of static zones that a managed provider can serve with no servers to run.',
    },
  ],
  companies: [
    {
      company: 'Spotify',
      what: 'Uses **SRV records** for service discovery: the client looks up `_spotify-client._tcp.spotify.com` to find Access Points, and Access Points do similar lookups for backend services. Zone files are kept in Git and pushed from a DNS master to DNS slaves in its data centres; Spotify wrote in 2013 that the setup had scaled from the 2007 beta to thousands of servers and dozens of services.',
      source: {
        title: 'Spotify Engineering: In praise of "boring" technology',
        url: 'https://engineering.atspotify.com/2013/02/in-praise-of-boring-technology',
      },
    },
    {
      company: 'Wikimedia (Wikipedia)',
      what: 'Uses **geographic DNS** with the gdnsd geoip plugin to vary answers by the country of the resolver’s IP, sending readers to a nearby data centre. Of its public name servers, ns0 and ns1 are unicast and `ns2.wikimedia.org` is **anycast**, announced from all of its DNS hosts.',
      source: { title: 'Wikitech: DNS', url: 'https://wikitech.wikimedia.org/wiki/DNS' },
    },
    {
      company: 'Meta (Facebook)',
      what: 'Its DNS servers **disable their BGP advertisements** if they cannot speak to its data centres, a health check meant to send traffic elsewhere. In the October 2021 outage the backbone went down, every DNS site withdrew at once, and Facebook’s names stopped resolving even though the DNS servers were running.',
      source: {
        title: 'Engineering at Meta: More details about the October 4 outage',
        url: 'https://engineering.fb.com/2021/10/05/networking-traffic/outage-details/',
      },
    },
  ],
  lab: {
    title: 'Seven DNS behaviours in numbers: resolution, TTL propagation, round robin, routing policies, failover timing, SRV, serve-stale',
    goal: 'See where lookup time goes, how TTLs and pinned clients shape a change, why round robin balances resolvers and not users, how routing policies pick regions, how long DNS failover really takes, how SRV priorities and weights split traffic, and what serve-stale saves during an outage. A deterministic simulation with modelled latencies, not a benchmark.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'A second or two of CPU.'],
    file: {
      name: 'dns_lab.py',
      code: `# DNS behaviours in one deterministic simulation (standard library only).
# 1 iterative resolution and caching  2 TTL vs propagation  3 round robin and weighted answers
# 4 latency, geo and failover policies  5 failover timing  6 SRV priority and weight  7 serve-stale
import random

rng = random.Random(11)

# ---------- 1) Iterative resolution with a resolver cache ----------
RTT = {"root": 20, "com": 25, "example.com": 40}
TTLS = {"com NS": 172800, "example.com NS": 172800, "api.example.com A": 300}


class Resolver:
    def __init__(self):
        self.cache = {}

    def get(self, key, now):
        hit = self.cache.get(key)
        return hit is not None and hit > now

    def resolve(self, now):
        cost, path = 0, []
        if self.get("api.example.com A", now):
            return 0, ["cache"]
        if not self.get("example.com NS", now):
            if not self.get("com NS", now):
                cost += RTT["root"]
                path.append("root")
                self.cache["com NS"] = now + TTLS["com NS"]
            cost += RTT["com"]
            path.append(".com")
            self.cache["example.com NS"] = now + TTLS["example.com NS"]
        cost += RTT["example.com"]
        path.append("example.com auth")
        self.cache["api.example.com A"] = now + TTLS["api.example.com A"]
        return cost, path


print("1) Resolving api.example.com (root 20 ms, .com 25 ms, auth 40 ms, A TTL 300 s)")
r = Resolver()
for label, t in [("cold cache", 0), ("10 s later", 10), ("after A TTL (t=301 s)", 301)]:
    ms, path = r.resolve(t)
    print("  %-24s %3d ms  via %s" % (label, ms, " -> ".join(path)))

# ---------- 2) Record change vs TTL ----------
print()
print("2) IP changed at t=0: share of 10,000 clients still on the old IP (3% pin IPs for 6 h)")
CLIENTS = 10000
pinned = [rng.random() < 0.03 for _ in range(CLIENTS)]
phase = [rng.random() for _ in range(CLIENTS)]
checks = [60, 300, 900, 3900]
print("  TTL s   " + "".join("%9s" % ("t=%dm" % (c // 60)) for c in checks))
for ttl in [60, 300, 3600]:
    row = []
    for t in checks:
        old = 0
        for i in range(CLIENTS):
            if pinned[i] and t < 6 * 3600:
                old += 1
            elif phase[i] * ttl > t:
                old += 1
        row.append("%8.1f%%" % (100.0 * old / CLIENTS))
    print("  %-7d " % ttl + "".join(row))

# ---------- 3) Round robin and weighted ----------
print()
IPS = ["10.0.0.1", "10.0.0.2", "10.0.0.3"]
sizes = [int(20000 / (k + 1)) for k in range(50)]
users = {ip: 0 for ip in IPS}
for size in sizes:
    first = IPS[rng.randrange(3)]
    users[first] += size
total = sum(sizes)
print("3) Round robin: 50 resolvers of very different sizes each cache one order (%d users)" % total)
for ip in IPS:
    print("  %-9s users %6d (%2.0f%%)" % (ip, users[ip], 100.0 * users[ip] / total))
w = {"v1": 0, "v2": 0}
for _ in range(10000):
    w["v1" if rng.random() < 0.9 else "v2"] += 1
print("  weighted 90/10 over 10,000 queries: v1=%d v2=%d" % (w["v1"], w["v2"]))

# ---------- 4) Latency, geo and failover policies ----------
print()
print("4) Policies for a resolver in Frankfurt (DE)")
latency = {"eu-west": 18, "us-east": 95, "ap-south": 140}
geo = {"DE": "eu-west", "US": "us-east", "IN": "ap-south"}


def latency_pick(healthy):
    best = min((ms, reg) for reg, ms in latency.items() if healthy[reg])
    return best[1], best[0]


for state in ["all healthy", "eu-west down"]:
    healthy = {reg: True for reg in latency}
    if state == "eu-west down":
        healthy["eu-west"] = False
    reg, ms = latency_pick(healthy)
    g = geo["DE"] if healthy[geo["DE"]] else "us-east"
    print("  %-13s latency -> %-8s (%3d ms)  geo/failover -> %s" % (state, reg, ms, g))

# ---------- 5) Failover timing ----------
print()
print("5) Primary dies at t=0; health check every 10 s, 3 failures, TTL 60 s, 10,000 resolvers")
switch_at = 10 * 3
offs = [rng.random() * 60 for _ in range(CLIENTS)]
for t in [15, 30, 60, 90, 120]:
    still = 0
    for o in offs:
        last_refresh = t - ((t - o) % 60) if t >= o else o - 60
        if last_refresh < switch_at:
            still += 1
    print("  t=%3d s  still sent to primary: %5.1f%%" % (t, 100.0 * still / CLIENTS))
print("  worst case ~= 10 x 3 + 60 = 90 s (longer for clients that pin IPs)")

# ---------- 6) SRV priority and weight (RFC 2782 selection) ----------
print()
SRV = [(10, 60, "a"), (10, 30, "b"), (10, 10, "c"), (20, 0, "backup")]


def srv_pick(records, up):
    live = [rec for rec in records if up[rec[2]]]
    top = min(rec[0] for rec in live)
    group = [rec for rec in live if rec[0] == top]
    total_w = sum(rec[1] for rec in group)
    if total_w == 0:
        return group[rng.randrange(len(group))][2]
    x = rng.random() * total_w
    for rec in group:
        x -= rec[1]
        if x < 0:
            return rec[2]
    return group[-1][2]


print("6) SRV _api._tcp: priority 10 weights 60/30/10, priority 20 backup; 10,000 picks")
for label, down in [("all healthy", []), ("priority 10 hosts down", ["a", "b", "c"])]:
    up = {rec[2]: rec[2] not in down for rec in SRV}
    counts = {}
    for _ in range(10000):
        h = srv_pick(SRV, up)
        counts[h] = counts.get(h, 0) + 1
    print("  %-24s %s" % (label, " ".join("%s=%d" % (k, counts[k]) for k in sorted(counts))))

# ---------- 7) Serve-stale during an authoritative outage ----------
print()
print("7) Authoritative unreachable for 20 min; 100 resolvers, TTL 300 s, a lookup every 10 s each")
OUT_START, OUT_END = 600, 1800
res_phase = [rng.random() * 300 for _ in range(100)]
for stale_on in [False, True]:
    fails = stale = retries = 0
    for p in res_phase:
        expires = p
        retry_at = -1
        for t in range(0, 2400, 10):
            if t < expires:
                continue
            if OUT_START <= t < OUT_END:
                if not stale_on:
                    fails += 1
                    continue
                stale += 1
                if t >= retry_at:
                    retries += 1
                    retry_at = t + 30
            else:
                expires = t + 300
    mode = "on " if stale_on else "off"
    print("  serve-stale %s  SERVFAIL %5d   stale answers %5d   upstream retries %4d" % (mode, fails, stale, retries))
print("done")`,
    },
    run: 'python3 dns_lab.py',
    expect: [
      'cold cache                85 ms  via root -> .com -> example.com auth',
      '300         80.5%     3.1%     3.1%     3.1%',
      '10.0.0.1  users  56883 (63%)',
      't= 60 s  still sent to primary:  49.8%',
      'all healthy   latency -> eu-west  ( 18 ms)  geo/failover -> eu-west',
      'serve-stale on   SERVFAIL     0   stale answers 10591   upstream retries 3556',
      'done',
    ],
    sample: `1) Resolving api.example.com (root 20 ms, .com 25 ms, auth 40 ms, A TTL 300 s)
  cold cache                85 ms  via root -> .com -> example.com auth
  10 s later                 0 ms  via cache
  after A TTL (t=301 s)     40 ms  via example.com auth
2) IP changed at t=0: share of 10,000 clients still on the old IP (3% pin IPs for 6 h)
  TTL s        t=1m     t=5m    t=15m    t=65m
  60           3.1%     3.1%     3.1%     3.1%
  300         80.5%     3.1%     3.1%     3.1%
  3600        98.4%    92.0%    75.5%     3.1%
3) Round robin: 50 resolvers of very different sizes each cache one order (89968 users)
  10.0.0.1  users  56883 (63%)
  10.0.0.2  users  21366 (24%)
  10.0.0.3  users  11719 (13%)
  weighted 90/10 over 10,000 queries: v1=9058 v2=942
4) Policies for a resolver in Frankfurt (DE)
  all healthy   latency -> eu-west  ( 18 ms)  geo/failover -> eu-west
  eu-west down  latency -> us-east  ( 95 ms)  geo/failover -> us-east
5) Primary dies at t=0; health check every 10 s, 3 failures, TTL 60 s, 10,000 resolvers
  t= 30 s  still sent to primary: 100.0%
  t= 60 s  still sent to primary:  49.8%
  t= 90 s  still sent to primary:   0.0%
  worst case ~= 10 x 3 + 60 = 90 s (longer for clients that pin IPs)
6) SRV _api._tcp: priority 10 weights 60/30/10, priority 20 backup; 10,000 picks
  all healthy              a=6052 b=2975 c=973
  priority 10 hosts down   backup=10000
7) Authoritative unreachable for 20 min; 100 resolvers, TTL 300 s, a lookup every 10 s each
  serve-stale off  SERVFAIL 10591   stale answers     0   upstream retries    0
  serve-stale on   SERVFAIL     0   stale answers 10591   upstream retries 3556
done`,
    observe: [
      'A cold lookup pays for root, TLD and authoritative round trips; once the long-lived `NS` referrals are cached, an expired record costs only the authoritative round trip.',
      'With a TTL of 300 s most clients move within 5 minutes, but about 3% stay on the old IP for hours because they pin addresses; a TTL of 3600 s keeps three quarters on the old IP after 15 minutes.',
      'Round robin balanced the 50 **resolvers** fairly, but one big resolver sends all its users to the same first IP, so user shares came out 63/24/13 instead of 33/33/33.',
      'DNS failover took **detection plus TTL**: nothing moved for 30 s, half of resolvers had moved at 60 s and all at 90 s.',
      'SRV weights 60/30/10 produced roughly that split, and the priority 20 backup received nothing until every priority 10 host was down.',
      'With serve-stale, a 20-minute authoritative outage produced zero failed lookups; the resolvers retried upstream every 30 s in the background.',
    ],
    tryNext: [
      'In section 2, change the pinned share from 3% to 10% and see how long the old servers must stay up.',
      'In section 3, give all 50 resolvers the same size and watch round robin become close to even.',
      'In section 5, check every 30 s instead of 10 s, or use TTL 300, and recompute the worst case.',
      'In section 7, make the outage longer than the cache lifetime of your own resolver config and think about a cap on stale answers.',
    ],
    realTool: {
      title: 'Optional: CoreDNS with a zone file, round robin, SRV, NXDOMAIN and a forwarding cache (Docker)',
      prereqs: ['Docker with the Compose plugin.', '`dig` (from bind-utils or dnsutils).', 'Port 1053 free (UDP and TCP).'],
      files: [
        {
          name: 'docker-compose.yml',
          lang: 'yaml',
          code: `services:
  dns:
    image: coredns/coredns:1.11.3
    command: ["-conf", "/etc/coredns/Corefile"]
    ports: ["1053:1053/udp", "1053:1053/tcp"]
    volumes:
      - ./Corefile:/etc/coredns/Corefile:ro
      - ./db.example.test:/etc/coredns/db.example.test:ro
`,
        },
        {
          name: 'Corefile',
          lang: 'text',
          code: `example.test:1053 {
    file /etc/coredns/db.example.test
    loadbalance round_robin
    log
}

.:1053 {
    forward . 8.8.8.8 1.1.1.1
    cache 60
    log
}
`,
        },
        {
          name: 'db.example.test',
          lang: 'text',
          code: `$ORIGIN example.test.
$TTL 30
@         IN SOA ns1 admin 2024010101 3600 600 86400 60
@         IN NS  ns1
ns1       IN A   127.0.0.1
api       IN A   10.0.0.1
api       IN A   10.0.0.2
api       IN A   10.0.0.3
_api._tcp IN SRV 10 60 8443 a
_api._tcp IN SRV 10 30 8443 b
_api._tcp IN SRV 20 0  8443 backup
a         IN A   10.0.1.1
b         IN A   10.0.1.2
backup    IN A   10.0.2.1
`,
        },
      ],
      run: [
        'docker compose up -d',
        'dig @127.0.0.1 -p 1053 api.example.test +short',
        'dig @127.0.0.1 -p 1053 api.example.test +short',
        'dig @127.0.0.1 -p 1053 SRV _api._tcp.example.test +short',
        'dig @127.0.0.1 -p 1053 missing.example.test',
        'dig @127.0.0.1 -p 1053 example.com +noall +answer; sleep 5; dig @127.0.0.1 -p 1053 example.com +noall +answer',
        'docker compose down',
      ],
      expected: [
        'The two `api.example.test` lookups return the same three IPs, usually in a different order (the `loadbalance` plugin shuffles them).',
        'The SRV query lists priority, weight, port and target for `a`, `b` and `backup`.',
        'The missing name returns `status: NXDOMAIN` with the zone’s `SOA` in the authority section; its last field (60) is the negative-cache time.',
        'The second `example.com` answer comes from the `cache` plugin, so its TTL is about 5 seconds lower than the first.',
        '`docker compose logs dns` shows each query with its type and response code.',
      ],
    },
  },
  math: {
    question:
      'Your app uses 5 hostnames and about 50,000 distinct recursive resolvers query them. Compare authoritative load at TTL 60 and TTL 300, estimate DNS failover time with health checks every 10 s and 3 failures, the bandwidth of normal traffic, and how big a 1 million query/s random-subdomain flood is in comparison.',
    assumptions: [
      'Every resolver keeps all 5 names warm, so each one asks once per TTL per name (busy resolvers; idle ones ask less).',
      'About 200 bytes per query plus response on the wire (approximation; DNSSEC answers are larger).',
      'Failover time is detection time plus one TTL; clients that pin IPs take longer.',
      'A random-subdomain flood never hits the cache, so every query reaches the authoritative servers.',
    ],
    steps: [
      { say: 'Authoritative queries per second at TTL 60', expr: '50000 * 5 / 60', value: 4166.67, unit: 'qps' },
      { say: 'Authoritative queries per second at TTL 300', expr: '50000 * 5 / 300', value: 833.33, unit: 'qps' },
      { say: 'Load reduction from the longer TTL', expr: 's1 / s2', value: 5, unit: 'x' },
      { say: 'Worst-case failover time at TTL 60: 10 s × 3 checks + 60 s', expr: '10 * 3 + 60', value: 90, unit: 's' },
      { say: 'Worst-case failover time at TTL 300', expr: '10 * 3 + 300', value: 330, unit: 's' },
      { say: 'Bandwidth of normal traffic at TTL 60', expr: 's1 * 200 * 8 / 1000000', value: 6.67, unit: 'Mbps' },
      { say: 'A 1 million qps random-subdomain flood compared with normal load', expr: '1000000 / s1', value: 240, unit: 'x' },
    ],
    answer:
      'About **4,200 qps** at TTL 60 versus **830 qps** at TTL 300 (5x less), and about **6.7 Mbps** of normal traffic, which any provider handles easily. Failover takes about **90 s** at TTL 60 but **5.5 minutes** at TTL 300. A random-subdomain flood is **240x** normal load, which is why authoritative capacity is sized for attacks, not for normal traffic.',
    sanity:
      'Normal DNS load is small; the TTL choice is really about failover speed and resilience, not cost. Use short TTLs only on records you might fail over, and long ones elsewhere so caches can ride out a provider outage.',
  },
  practice: [
    {
      q: 'You moved `api.example.com` to a new IP, waited the 300 s TTL, and 3% of traffic still hits the old server hours later. What is the most likely cause?',
      options: [
        'The authoritative servers are out of sync',
        'Negative caching',
        'Clients with long-lived connections or runtime DNS caches that ignore the TTL',
        'Anycast routing',
      ],
      answer: 2,
      why: 'Connection pools and runtime caches (for example the JVM address cache) keep old IPs beyond the TTL. Keep the old endpoint up and drain connections, and set client cache and connection-lifetime limits.',
    },
    {
      q: 'You must keep EU users on EU servers for legal reasons. Which DNS policy fits best?',
      options: ['Geolocation routing with a default record', 'Latency-based routing', 'Round robin', 'Weighted 50/50'],
      answer: 0,
      why: 'Geolocation picks by location, which matches a residency rule; latency routing might send an EU user to another region if it is faster. Enforce residency in the application as well, since VPNs change apparent location.',
    },
    {
      q: 'Health checks run every 10 s and need 3 failures; the failover record TTL is 300 s. Roughly how long until all resolvers stop sending users to the failed primary?',
      options: ['About 30 s', 'About 60 s', 'About 90 s', 'About 5.5 minutes'],
      answer: 3,
      why: 'Detection takes about 30 s and the last resolvers to refresh can hold the old answer for a full TTL: 30 + 300 = 330 s, plus any clients that pin IPs.',
    },
    {
      q: 'A new feature creates `user123.example.com` on demand, but users who visited before creation see "not found" for an hour. What explains it?',
      options: ['Lame delegation', 'Negative caching with a long SOA minimum', 'A dangling CNAME', 'Round robin'],
      answer: 1,
      why: 'The earlier NXDOMAIN was cached for the SOA minimum (RFC 2308). Lower the SOA minimum or create the name before anyone can look it up.',
    },
    {
      q: 'Your DNS provider has a multi-hour outage. Which change helps the most in advance?',
      options: ['Lowering every TTL to 10 s', 'Moving to round robin', 'A second authoritative provider listed in the registrar NS set', 'Turning off DNSSEC'],
      answer: 2,
      why: 'With two providers, resolvers retry the other provider’s servers. Short TTLs make outages worse, because caches empty faster.',
    },
  ],
  rapidFire: [
    {
      q: 'Recursive vs authoritative server?',
      a: 'A recursive resolver looks names up for clients and caches answers; an authoritative server holds a zone’s records and gives the final answer for it.',
    },
    {
      q: 'What does TTL control?',
      a: 'How long resolvers may cache an answer: shorter means faster changes and failover, longer means less load and better survival of DNS outages.',
    },
    {
      q: 'Why is DNS failover slow?',
      a: 'Health checks must detect the failure, then every resolver must wait for its cached answer to expire, and some clients cache or pin IPs even longer.',
    },
    {
      q: 'What does an SRV record add over an A record?',
      a: 'A port plus a priority and weight per target, so clients can pick backups and share load.',
    },
    {
      q: 'Why does round robin DNS give uneven load?',
      a: 'It rotates answers per query, but resolvers cache one answer for many users and clients mostly use the first IP.',
    },
  ],
  scenarios: [
    {
      prompt:
        'Your public API runs in two cloud regions, us-east (primary) and eu-west. Design the DNS setup so users reach a nearby healthy region and a full region failure is survived.',
      level: 'SDE-2',
      clarify: [
        'Active-active or active-passive? Can both regions serve writes?',
        'What recovery time is acceptable for a region failure?',
        'Are there data residency rules for EU users?',
        'Do clients include mobile apps and SDKs we do not control?',
      ],
      estimate: [
        'Failover target 2 minutes: checks every 10 s with 3 failures (30 s) plus TTL 60 s gives about 90 s, leaving some margin for slow resolvers.',
        'Authoritative load at TTL 60 is small (thousands of qps), so the TTL can be short on the API record only.',
        'Each region must handle 100% of traffic after failover, so size both for full load or plan to shed.',
      ],
      design: [
        '`api.example.com` uses latency-based records, one per region, each with a health check on a deep endpoint that checks the region’s dependencies.',
        'TTL 60 on the API records; long TTLs (hours) on `NS`, `MX` and static records.',
        'Each region sits behind its own load balancer (alias records), so DNS only chooses the region.',
        'Client SDKs use short connection lifetimes and retry with a new lookup on connection errors.',
      ],
      failures: [
        'Region down: health check fails, DNS stops returning it, resolvers move within about a TTL.',
        'Health checks flapping: require several failures and use checkers in several locations.',
        'Clients pinning IPs: connection lifetime limits and the old region’s load balancer returning errors that make clients reconnect.',
      ],
      tradeoffs: [
        'TTL 60 gives faster failover but more queries and less protection during a DNS provider outage.',
        'DNS failover is cheap and cross-cloud but takes minutes; anycast or a global load balancer is faster but costs more and ties you to a provider.',
      ],
      diagram: {
        title: 'Latency records with health checks',
        alt: 'api.example.com has two latency records, one per region, each tied to a health check. Users near the US get us-east and users near Europe get eu-west. If one region fails its check, every user gets the other.',
        art: `
            api.example.com  (TTL 60)
          /                         \\
  latency: us-east             latency: eu-west
  health check /deep-health    health check /deep-health
        |                              |
   [LB us-east]                   [LB eu-west]
  us-east fails 3 checks -> all answers = eu-west
`,
      },
      signal: 'Combines a routing policy with health checks, states failover time as detection plus TTL, and mentions clients that ignore TTLs.',
    },
    {
      prompt:
        'You are responsible for DNS at a company with 500 microservices and a large public site. Last year a DNS provider outage took the site down for 2 hours. Design public DNS and internal service discovery so a single DNS failure does not cause a full outage.',
      level: 'SDE-3',
      clarify: [
        'Which provider features are used today (alias, traffic policies, DNSSEC)?',
        'How do services find each other now: DNS names, a service mesh, a registry?',
        'How quickly do internal instances change (deploys per day, autoscaling)?',
        'Who owns records today, and how are changes reviewed?',
      ],
      estimate: [
        'With 2 providers, a resolver that first picks the failed provider times out (often about a second or more) before retrying the other, so lookups get slower but keep working.',
        'Internal: 500 services with lookups through node-local caches; a cluster DNS tier sized for cache misses plus a margin for search-domain expansion (`ndots:5` can turn one name into several queries).',
      ],
      design: [
        'Public: zones in Git as the single source of truth; CI pushes to two managed anycast providers; registrar NS set lists name servers from both. Keep only features both support, and serve the apex with `A`/`AAAA` records if alias is not portable.',
        'TTLs: hours for stable records so caches ride out outages; 60 s only for records used in failover.',
        'Internal: node-local caching resolvers with serve-stale, forwarding cluster names to CoreDNS and other names to cloud resolvers; fully qualified names (trailing dot) or lower `ndots` for busy clients.',
        'Service discovery for fast-changing instances via the mesh or a registry with watches; DNS (including SRV) for stable service names only.',
        'Checks in CI: zone validation, delegation checks against the parent, and a scan for dangling CNAMEs.',
      ],
      failures: [
        'One public provider down: resolvers fall back to the other provider’s name servers; alert on per-provider query health.',
        'Both providers out of sync: CI compares answers from both after every deploy.',
        'Cluster DNS overloaded: node-local caches and serve-stale keep cached names working; autoscale the cluster DNS.',
        'Health checks withdrawing every DNS site at once (as in Meta’s 2021 outage): require a minimum number of sites to stay announced and keep an out-of-band path.',
      ],
      tradeoffs: [
        'Multi-provider DNS removes a single vendor dependency but limits you to common features and doubles configuration work.',
        'Long TTLs improve resilience but slow planned changes, so lower them ahead of migrations.',
        'A mesh or registry gives faster discovery than DNS but adds a new critical system to run.',
      ],
      signal:
        'Treats DNS as a critical dependency with its own failure domains, separates public resolution from internal discovery, uses TTLs and serve-stale deliberately, and adds automated checks for the human mistakes that cause many DNS incidents.',
    },
  ],
  sources: [
    { title: 'RFC 1034: Domain names, concepts and facilities', url: 'https://datatracker.ietf.org/doc/html/rfc1034' },
    { title: 'RFC 2782: DNS SRV records', url: 'https://datatracker.ietf.org/doc/html/rfc2782' },
    { title: 'RFC 2308: Negative caching of DNS queries', url: 'https://datatracker.ietf.org/doc/html/rfc2308' },
    { title: 'RFC 8767: Serving stale data to improve DNS resiliency', url: 'https://datatracker.ietf.org/doc/html/rfc8767' },
    { title: 'RFC 7871: Client subnet in DNS queries (ECS)', url: 'https://datatracker.ietf.org/doc/html/rfc7871' },
    { title: 'Amazon Route 53: choosing a routing policy', url: 'https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy.html' },
    { title: 'Amazon Route 53: DNS failover with health checks', url: 'https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover.html' },
    { title: 'Oracle Java 21: networking properties (address cache TTL)', url: 'https://docs.oracle.com/en/java/javase/21/core/java-networking.html' },
    { title: 'Kubernetes: DNS for Services and Pods', url: 'https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/' },
    { title: 'CoreDNS: file plugin', url: 'https://coredns.io/plugins/file/' },
    { title: 'CoreDNS: loadbalance plugin', url: 'https://coredns.io/plugins/loadbalance/' },
    { title: 'MDN: Subdomain takeover', url: 'https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/Subdomain_takeover' },
    { title: 'Spotify Engineering: In praise of "boring" technology', url: 'https://engineering.atspotify.com/2013/02/in-praise-of-boring-technology' },
    { title: 'Wikitech: DNS', url: 'https://wikitech.wikimedia.org/wiki/DNS' },
    { title: 'Engineering at Meta: More details about the October 4 outage', url: 'https://engineering.fb.com/2021/10/05/networking-traffic/outage-details/' },
  ],
};

export default c;
