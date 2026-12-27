import type { DesignProblem } from '../../types';

const d: DesignProblem = {
  id: 'ride-sharing',
  title: 'Ride sharing',
  level: 'SDE-3',
  prompt:
    'Design the backend of a ride-hailing app like Uber or Lyft. Drivers share their location while online; riders request a ride, get matched to a nearby driver within seconds, and watch the car approach live on a map.',
  clarify: [
    'How many drivers are online at peak, and how often do they send location?',
    'How many ride requests per day, and in how many cities or regions?',
    'Should matching pick the closest driver by straight line, by road ETA, or optimise across many requests?',
    'Are surge pricing, ride pooling and scheduled rides in scope?',
    'What is the target time from request to a driver accepting?',
  ],
  ref: {
    requirements: [
      {
        text: 'Functional: drivers go online and stream location; riders get a fare quote, request a ride, are matched, track the driver, and pay at the end.',
        why: 'Listing the full trip lifecycle surfaces the trip state machine, which many candidates forget.',
        kw: ['request ride', 'match', 'track', 'location updates'],
      },
      {
        text: 'Match within about 5–10 s at p95; live location shown to the rider within about 2 s; trip state changes never lost.',
        why: 'These targets decide what can be soft state in memory (locations) and what must be durable (trips).',
        kw: ['match time', 'latency', 'durable', 'real-time'],
      },
      {
        text: 'High availability per city: one region failing should not stop rides in other regions.',
        why: 'Rides are local, so failure isolation by geography is both possible and expected.',
        kw: ['availability', 'per city', 'isolation', 'region'],
      },
    ],
    estimates: [
      {
        text: 'Assume 1M drivers online at peak, each sending location every 4 s: about 250k location updates/s, roughly 25 MB/s at 100 B each.',
        why: 'A quarter million writes per second must go to memory, not a disk-backed database row per driver.',
        kw: ['250k', 'updates per second', 'every 4 s', 'location writes'],
      },
      {
        text: 'Assume 20M trips/day: about 230 requests/s on average and about 700/s at a 3x peak.',
        why: 'Matching QPS is modest; the hard part is the location write rate, not ride requests.',
        kw: ['20m trips', '230', 'requests per second', 'peak'],
      },
      {
        text: 'Geo-index memory: 1M drivers x about 200 B is about 200 MB in total, so each city shard is tiny and fits in RAM easily.',
        why: 'Showing it fits in memory justifies an in-memory index and fast rebuild after a crash.',
        kw: ['200 mb', 'fits in memory', 'in-memory index'],
      },
      {
        text: 'Live tracking: 700 trips/s x about 20 min is about 840k trips in progress; one push every 4 s is about 210k pushes/s.',
        why: 'Pushing to riders is as big as ingest, which calls for a horizontally scaled WebSocket tier.',
        kw: ['840k', 'concurrent trips', 'pushes per second', 'websocket'],
      },
    ],
    api: [
      {
        text: 'Driver stream: `location {driverId, lat, lng, heading, ts, seq}` every 4 s over a WebSocket or gRPC stream.',
        why: 'A persistent connection avoids HTTP setup cost 250k times per second and gives a channel for ride offers.',
        kw: ['websocket', 'location', 'grpc stream', 'seq'],
      },
      {
        text: '`POST /v1/fares/quote {pickup, dropoff, product}` returns `{quoteId, price, surge, expiresAt}`.',
        why: 'A quote with an id locks the price shown to the rider even if surge changes before they tap request.',
        kw: ['quote', 'fare', 'surge', 'quoteid'],
      },
      {
        text: '`POST /v1/rides {quoteId, pickup, dropoff}` with `Idempotency-Key` returns `{rideId, status: matching}`.',
        why: 'Riders tap twice on slow networks; without the key they get two cars.',
        kw: ['post /v1/rides', 'idempotency', 'rideid', 'request'],
      },
      {
        text: 'Driver `POST /v1/rides/{id}/accept`; rider WebSocket events `ride.matched`, `driver.location`, `ride.status`.',
        why: 'Server push removes polling and keeps the rider map live without load spikes.',
        kw: ['accept', 'push', 'events', 'ride status'],
      },
    ],
    data: [
      {
        text: 'Geo-index per city in memory: H3 cell id (about 0.1 km² at resolution 9) -> set of available driver ids, plus driver -> last location.',
        why: 'Cell lookups turn "who is near me" into a few hash lookups instead of a distance scan of every driver.',
        kw: ['h3', 'geohash', 'cell', 'geo index', 'quadtree'],
      },
      {
        text: 'Driver entries expire if no update arrives for about 15–30 s, so offline phones drop out automatically.',
        why: 'Without expiry, drivers who lost signal keep getting offers they never answer.',
        kw: ['expire', 'ttl', 'stale driver', 'heartbeat'],
      },
      {
        text: '`trips(trip_id, rider_id, driver_id, state, pickup, dropoff, fare, version, timestamps)` in a replicated SQL DB partitioned by region.',
        why: 'Trip state needs transactions and conditional updates; it is small enough for SQL per region.',
        kw: ['trips table', 'state', 'version', 'sql'],
      },
      {
        text: 'Location history goes to a stream and then to cheap storage keyed by `(trip_id, ts)` for receipts, fraud checks and disputes.',
        why: 'The fare and any dispute depend on the path driven, so trip locations must be kept even though the live index is soft state.',
        kw: ['location history', 'stream', 'trip path', 'kafka'],
      },
    ],
    hld: [
      {
        text: 'Driver apps connect to WebSocket gateways; the location service updates the city\'s geo-index and appends to the location stream.',
        why: 'Gateways hold connections; stateless location workers keep index updates fast and separate.',
        kw: ['location service', 'gateway', 'geo-index', 'ingest'],
      },
      {
        text: 'Ride request -> trip service creates the trip -> matching service queries nearby cells, ranks by road ETA, and offers to the best driver.',
        why: 'Splitting trip state from matching keeps the durable part simple and the clever part replaceable.',
        kw: ['matching service', 'trip service', 'eta', 'dispatch'],
      },
      {
        text: 'Services are sharded by city or region; a router maps a pickup location to its shard.',
        why: 'Almost all queries are local, so a city shard holds everything it needs and failures stay contained.',
        kw: ['shard by city', 'region', 'router', 'partition'],
      },
      {
        text: 'Pricing service reads supply and demand per cell from the stream every minute or so and publishes surge multipliers.',
        why: 'Surge must be computed from live data but must not slow down the request path.',
        kw: ['surge', 'pricing', 'supply demand'],
      },
    ],
    deep: [
      {
        text: 'Nearby search: get the rider\'s cell, then search rings of neighbour cells outward until about 10–20 candidates are found.',
        why: 'A fixed radius fails both in dense downtown (too many) and in suburbs (none); expanding rings adapt.',
        kw: ['k-ring', 'neighbour cells', 'expanding', 'nearby'],
      },
      {
        text: 'Rank candidates by road ETA from a routing service, not straight-line distance; a driver across a river can be close but far.',
        why: 'Straight-line distance picks the wrong driver often enough that riders notice.',
        kw: ['eta', 'routing', 'road distance', 'rank'],
      },
      {
        text: 'Offer to one driver at a time with about 10–15 s timeout; lock the driver with a conditional set `available -> offered` so no double dispatch.',
        why: 'Without a driver lock, two riders can be matched to the same driver at once.',
        kw: ['offer', 'timeout', 'lock driver', 'double dispatch'],
      },
      {
        text: 'Trip state machine: `requested -> matching -> accepted -> arrived -> in_progress -> completed` or `cancelled`; each change is a versioned update.',
        why: 'Explicit states with conditional transitions stop races like a cancel arriving just as a driver accepts.',
        kw: ['state machine', 'trip states', 'cancel', 'transition'],
      },
    ],
    tradeoffs: [
      {
        text: 'H3 hexagons have equal-distance neighbours; geohash is simpler but has edge effects; a quadtree adapts to density but is harder to update.',
        why: 'Any of these can work; the senior signal is knowing why you chose one.',
        kw: ['h3 vs geohash', 'quadtree', 'hexagon'],
      },
      {
        text: 'Greedy nearest-driver matching is fast; batching requests every 1–2 s and solving a global assignment gives better total ETAs but adds delay.',
        why: 'Greedy can give one rider a close driver while the next rider waits much longer.',
        kw: ['greedy', 'batch matching', 'global optimisation'],
      },
      {
        text: 'Locations are eventually consistent soft state; trip state is strongly consistent. Mixing these up wastes money or breaks correctness.',
        why: 'Replicating 250k location writes per second synchronously is costly and pointless.',
        kw: ['soft state', 'strong consistency', 'eventual'],
      },
      {
        text: 'City shards give locality and isolation but complicate trips that cross boundaries, such as an airport between two cities.',
        why: 'Boundary cases need a rule (shard by pickup point) or a cross-shard lookup.',
        kw: ['boundary', 'cross-city', 'shard by pickup'],
      },
    ],
    failures: [
      {
        text: 'Geo-index node crash: rebuild in seconds from the next round of location updates, since every driver resends every 4 s.',
        why: 'Treating locations as soft state means no complex replication is needed for the index.',
        kw: ['rebuild', 'soft state', 'crash', 'node failure'],
      },
      {
        text: 'Driver does not answer an offer: timeout releases the driver lock and matching offers the next candidate.',
        why: 'Without timeouts, one sleeping driver blocks a rider indefinitely.',
        kw: ['timeout', 'no answer', 'next driver'],
      },
      {
        text: 'WebSocket gateway dies: clients reconnect to another gateway and resync trip state with `GET /v1/rides/{id}`.',
        why: 'Push is best-effort; a pull on reconnect is what makes the client state correct.',
        kw: ['reconnect', 'resync', 'gateway failure'],
      },
      {
        text: 'Region outage: trips DB replicates to a standby region; city shards fail over there; active trips continue from the last saved state.',
        why: 'Riders in a car mid-trip must still be able to finish and pay.',
        kw: ['region failover', 'multi-region', 'standby', 'outage'],
      },
    ],
  },
  diagram: {
    type: 'layers',
    title: 'Ride-hailing backend',
    layers: [
      { name: 'Apps', items: ['Rider app', 'Driver app (GPS every 4 s)'], tone: 'accent' },
      { name: 'Edge', items: ['WebSocket gateways', 'API gateway (REST)', 'City router by pickup'], tone: 'info' },
      {
        name: 'City-sharded services',
        items: ['Location service', 'Matching and dispatch', 'Trip service (state machine)', 'Pricing and surge'],
        tone: 'violet',
      },
      {
        name: 'Data and shared services',
        items: ['In-memory H3 index per city', 'Trips DB (replicated per region)', 'Location stream', 'ETA and routing service'],
        tone: 'neutral',
      },
    ],
    caption: 'Locations are fast soft state in memory; trips are durable state in a database; both are sharded by city.',
  },
  narration: [
    {
      say: 'Every 4 seconds each online driver sends a location over a WebSocket. The gateway hands it to the location service for that city.',
      focus: ['Apps', 'Edge', 'City-sharded services'],
    },
    {
      say: 'The location service moves the driver to the right H3 cell in the in-memory index and appends the point to the location stream.',
      focus: ['City-sharded services', 'Data and shared services'],
    },
    {
      say: 'A rider asks for a quote. The pricing service returns a price with the current surge for that cell, valid for a couple of minutes.',
      focus: ['Apps', 'City-sharded services'],
    },
    {
      say: 'The rider requests the ride. The trip service saves it as matching. The matching service searches nearby cells, ranks drivers by road ETA, and locks the best one.',
      focus: ['City-sharded services', 'Data and shared services'],
    },
    {
      say: 'The driver gets the offer and accepts. The trip moves to accepted with a versioned update, and the rider is told over their WebSocket.',
      focus: ['Apps', 'Edge', 'City-sharded services'],
    },
    {
      say: 'During the trip, driver locations are pushed to the rider every few seconds. Completion saves the fare and the trip path for the receipt.',
      focus: ['Apps', 'Data and shared services'],
    },
  ],
  decisions: [
    {
      decision: 'Keep driver locations in an in-memory geo-index (H3 cells) as soft state, sharded by city.',
      gain: 'Hundreds of thousands of updates per second and millisecond nearby queries; quick rebuild after a crash.',
      lose: 'A crash loses a few seconds of positions; the index is not queryable for history.',
      wrongWhen: 'Update rates are low and you need rich geo queries; then a spatial database is simpler.',
    },
    {
      decision: 'One offer at a time with a driver lock and timeout.',
      gain: 'No double dispatch and a simple, fair flow for drivers.',
      lose: 'If several drivers decline, matching takes several timeouts.',
      wrongWhen: 'Dense markets where batch matching every second gives much better overall ETAs.',
    },
    {
      decision: 'Shard all services and data by city or region.',
      gain: 'Locality, small shards, and failures contained to one area.',
      lose: 'Cross-boundary trips and global features (like a rider\'s history) need extra lookups.',
      wrongWhen: 'The service runs in a single small market where one shard is enough.',
    },
  ],
  pitfalls: [
    'Writing every driver location as an update to a SQL row, which cannot sustain 250k writes per second.',
    'Scanning all drivers and computing distance per request instead of using a cell-based geo-index.',
    'Matching by straight-line distance and ignoring road ETA.',
    'Forgetting a driver lock, so two riders get the same driver.',
  ],
  followUps: {
    rapid: [
      {
        q: 'Location updates arrive out of order on a flaky mobile link. How do you stop a driver jumping backwards on the map?',
        a: 'Store the last applied `seq` per driver and apply an update only if its `seq` is higher; older ones are dropped. This makes the index update idempotent and order-safe without any locking.',
      },
      {
        q: 'Downtown at rush hour, the first ring already holds 2,000 idle drivers. What does matching do with them?',
        a: 'Stop expanding rings once enough candidates are found and pre-filter by straight-line distance to about 20 before asking for ETAs. Road ETA calls are the expensive step, so the cheap filter must cap how many reach it.',
      },
      {
        q: 'Back-of-envelope: how much load does matching put on the ETA service at peak?',
        a: 'About 700 requests/s x 15 candidates is roughly 10.5k driver-to-pickup routes per second. Sending one one-to-many matrix call per request cuts that to about 700 calls/s, each computing 15 routes.',
      },
      {
        q: 'If the `available -> offered` lock lives in the in-memory index and that node crashes mid-offer, can a driver be double-booked?',
        a: 'After the rebuild the driver can look available and get a second offer, but the real guard is the accept: a conditional update in the trips DB that assigns the driver only if they have no active trip. At worst a driver sees an extra offer; two trips can never both commit.',
      },
      {
        q: 'How does a driver\'s location update reach the one gateway holding that rider\'s WebSocket?',
        a: 'The location service publishes to a per-trip channel such as `trip:{id}`, and the rider\'s gateway subscribes to it when the rider connects. After a reconnect to a different gateway, the new gateway subscribes and the client resyncs state with a GET.',
      },
    ],
    scenarios: [
      {
        q: 'A stadium concert ends: 40k riders request within 10 minutes while only 300 drivers are nearby. How does the system behave?',
        a: 'Request QPS is fine (about 67/s), but demand is over 100x supply, so one-at-a-time offers with 10–15 s timeouts mostly create waiting and cancels. Switch those cells to batch matching every 1–2 s, let surge raise prices and pull in drivers from nearby cells, and give riders an honest wait estimate or a fixed pickup zone. Monitor match rate, p95 time-to-match, offer decline rate and rider cancellations in those cells.',
      },
      {
        q: 'One mega-city shard is CPU-bound at about 40k location updates/s (160k drivers every 4 s) while other shards idle. How do you split it?',
        a: 'Split the city into sub-shards by a coarse parent H3 cell and route each update by its parent cell; when a driver crosses a boundary, remove them from the old sub-shard and add them to the new one. Searches near a border must fan out to neighbouring sub-shards, which costs extra latency, so keep boundaries away from dense hotspots when possible. Watch per-shard update rate, p99 search latency and the share of searches that span shards.',
      },
    ],
  },
  kinds: ['ws-gateway', 'shard', 'stream', 'db', 'cache', 'pubsub', 'service', 'api-gateway', 'shard-router'],
  patterns: ['sharding', 'pub-sub', 'multi-region', 'idempotency'],
  read: [
    { title: 'H3: hexagonal hierarchical geospatial index (docs)', url: 'https://h3geo.org/docs/', note: 'Official H3 docs: cells, resolutions, neighbours and k-rings.', free: true },
    { title: 'H3 cell statistics by resolution', url: 'https://h3geo.org/docs/core-library/restable/', note: 'Average cell area at each resolution, for sizing your geo-index.', free: true },
    { title: 'S2 Geometry', url: 'https://s2geometry.io/', note: 'An alternative spherical cell index; good for comparing to H3 and geohash.', free: true },
    { title: 'Static stability using Availability Zones (AWS Builders\' Library)', url: 'https://aws.amazon.com/builders-library/static-stability-using-availability-zones/', note: 'How to stay up when a zone fails without needing to react in a hurry.', free: true },
  ],
};

export default d;
