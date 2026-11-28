import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'blob-storage',
  framing: {
    clarify: [
      'What are the object sizes and counts: millions of 200 KB photos, or thousands of 20 GB videos? That decides multipart, resumable uploads and per-request costs.',
      'What is the read pattern: hot for a day then cold (social media), or uniform (documents)? That decides CDN and storage tiers.',
      'Who may read an object: public, signed per user, or private to the service? That decides URL signing and where auth runs.',
      'Is any processing needed after upload (virus scan, thumbnails, transcoding), and must the object be invisible until it finishes?',
      'Retention and deletion: legal holds, user-initiated deletion (GDPR), versioning for accidental deletes?',
      'Single region or multi-region, and does data residency apply?',
    ],
    drivers: [
      '**Bandwidth off the app servers**: bytes go directly between client, object store and CDN.',
      '**Metadata/object consistency**: the DB row and the object must agree on what exists.',
      '**Egress and request cost**: usually larger than storage cost at scale.',
      '**Access control without proxying**: signed, short-lived URLs.',
    ],
  },
  variants: {
    caption: 'Choose the upload and serving path by object size and who may read it.',
    columns: ['Approach', 'Bytes through app servers?', 'Good for', 'Watch out for'],
    rows: [
      ['**Proxy upload/download through the API**', 'Yes', 'Tiny files, strict inline validation', 'App servers become bandwidth- and connection-bound'],
      ['**Presigned PUT/GET URL**', 'No', 'Most user uploads and private downloads', 'Expiry, size limits via policy, no server-side check before upload'],
      ['**Presigned multipart / resumable upload**', 'No', 'Files over ~100 MB, mobile networks', 'Incomplete parts cost money until cleaned up'],
      ['**Public CDN in front of a private bucket**', 'No', 'Public, cacheable media', 'Bucket must be reachable only via the CDN (origin access control)'],
      ['**CDN signed URLs/cookies**', 'No', 'Private but popular media (paid video)', 'Signing at the CDN, keys rotated, cache key excludes the signature'],
    ],
  },
  decisions: [
    {
      title: 'Direct upload with presigned URLs, metadata in a DB',
      hook: 'The API authorises, the object store carries the bytes, the DB records what exists.',
      body: [
        'The client asks the API for an upload. The API checks permissions and quota, writes a PENDING metadata row with a server-chosen key (never the user\'s filename), and returns a presigned PUT URL with a short expiry and a content-length and content-type constraint. The client uploads straight to the object store.',
        'The object store emits an ObjectCreated event. A worker validates the object (real size, magic bytes, virus scan), produces derivatives, and marks the row READY. Readers only see READY rows. The client\'s "upload done" call is a hint; the event is the source of truth.',
      ],
      diagram: {
        type: 'sequence',
        actors: ['Client', 'API', 'Object store', 'Worker'],
        messages: [
          { from: 'Client', to: 'API', label: 'request upload (size, type)' },
          { from: 'API', to: 'Client', label: 'PENDING row + presigned PUT' },
          { from: 'Client', to: 'Object store', label: 'PUT bytes (direct)', tone: 'ok' },
          { from: 'Object store', to: 'Worker', label: 'ObjectCreated event' },
          { from: 'Worker', to: 'API', label: 'validate, thumbnails → READY', tone: 'ok' },
        ],
        caption: 'App servers handle small JSON; gigabytes never pass through them.',
      },
      insight: 'Two systems hold the truth (DB and bucket), so design for them to disagree: rows without objects, objects without rows. A sweeper and lifecycle rules reconcile them.',
    },
    {
      title: 'Large files: multipart and resumable uploads',
      hook: 'A 4 GB upload over mobile will fail at least once; make failure cost one part, not the file.',
      body: [
        'S3 multipart upload splits an object into parts of 5 MB to 5 GB (up to 10,000 parts; objects up to 5 TB). Parts upload in parallel, each can be retried alone, and a final Complete call assembles them. The API presigns each part URL; the client tracks which parts succeeded so it can resume.',
        'Abandoned multipart uploads are invisible in normal listings yet billed. A lifecycle rule (AbortIncompleteMultipartUpload after a day or so) cleans them up automatically.',
      ],
      insight: 'Pick part size from the network: 8–16 MB parts suit mobile; on fast links use larger parts and more parallelism, while staying under 10,000 parts.',
    },
    {
      title: 'Serving: CDN, origin protection and cache keys',
      hook: 'Egress from the bucket is the bill; the CDN is how you avoid it.',
      body: [
        'Put a CDN in front and make the bucket reachable only from it (CloudFront Origin Access Control or the equivalent). Use immutable, content-addressed or versioned keys (`/img/ab12cd…/800w.webp`) with long Cache-Control, so the CDN never serves a stale object and you never need invalidations.',
        'For private content, sign at the CDN (signed URLs or cookies) rather than forwarding S3 presigned URLs: each S3 signature is unique, so if the query string is part of the cache key, every request is a miss. Serve user content from a separate domain so a malicious HTML or SVG upload cannot run scripts against your main site\'s cookies.',
      ],
      diagram: {
        type: 'flow',
        nodes: [
          { label: 'Client', tone: 'neutral' },
          { label: 'CDN edge', sub: 'checks signed cookie', tone: 'ok' },
          { label: 'Origin shield', sub: 'collapses edge misses', tone: 'info' },
          { label: 'Private bucket', sub: 'reachable via OAC only', tone: 'accent' },
        ],
        caption: 'Most reads end at the edge; the bucket sees only misses.',
      },
      insight: 'Make object keys immutable. Overwriting `avatar.jpg` in place creates cache-invalidation and consistency problems that new keys avoid entirely.',
    },
    {
      title: 'Storage classes, lifecycle and deletion',
      hook: 'Most objects go cold quickly; pay for that.',
      body: [
        'Social media and logs are read heavily for days and rarely afterwards. Lifecycle rules move objects to infrequent-access tiers after 30 days and to archive later; Intelligent-Tiering does it automatically per object for a small monitoring fee. Infrequent-access tiers charge per GB retrieved and have minimum storage durations, so they suit genuinely cold data only.',
        'Deletion must cover every copy: originals, derivatives, CDN caches, versions and backups. Keep a deletion job keyed by the metadata row, and remember that versioned buckets keep old versions until a lifecycle rule expires noncurrent versions.',
      ],
      insight: 'At scale the cost order is usually egress, then requests, then storage. Optimise in that order.',
    },
    {
      title: 'Key design and request throughput',
      hook: 'Object stores scale by prefix; a single hot prefix is a bottleneck.',
      body: [
        'S3 supports at least 3,500 writes and 5,500 reads per second per prefix and scales by partitioning prefixes automatically over time. Bursty workloads into one prefix can see 503 SlowDown while it repartitions. Spreading keys (`/{hash-prefix}/{id}`) and retrying with backoff keeps throughput smooth.',
        'Since December 2020 S3 is strongly consistent for reads after writes and for listings, so read-after-upload works. Listing is still slow and paginated; never use LIST as your index. The metadata DB is the index.',
      ],
      insight: 'The bucket stores bytes; the database answers questions. Any "find all files of user X" query belongs in the DB.',
    },
  ],
  evolution: [
    { scale: 'MVP', design: 'Presigned PUT and GET, metadata row, one bucket, CDN for public files.', trigger: 'Large uploads failing on mobile; bandwidth costs grow.' },
    { scale: 'Growing media app', design: 'Multipart/resumable uploads, event-driven processing (scan, thumbnails), PENDING/READY states, immutable keys with long caching.', trigger: 'Storage and egress dominate the cloud bill.' },
    { scale: 'Large scale', design: 'Lifecycle tiers, origin shield, CDN-signed private content, hashed prefixes, separate user-content domain.', trigger: 'Regional latency, residency or DR requirements.' },
    { scale: 'Global', design: 'Cross-region replication for DR or residency-specific buckets, multi-CDN, per-region upload endpoints (or transfer acceleration).', trigger: 'Cost of replication versus regional outage risk.' },
  ],
  failures: [
    { name: 'Orphaned objects', symptom: 'Storage grows faster than READY rows.', detect: 'Inventory report compared with the metadata DB; PENDING rows older than a day.', mitigate: 'PENDING/READY states, a reconciliation sweeper, lifecycle rules for an uploads/ prefix and incomplete multipart uploads.' },
    { name: 'CDN miss storm', symptom: 'Origin egress and latency spike; hit ratio collapses.', detect: 'CDN hit ratio per path; origin request rate.', mitigate: 'Exclude signatures and volatile query strings from the cache key; origin shield; immutable keys.' },
    { name: 'Malicious upload', symptom: 'Stored XSS, malware served from your domain, huge files filling quotas.', detect: 'Scanner results; content-type mismatches; size anomalies.', mitigate: 'Size/type in the presign policy, validate magic bytes server-side, serve from a separate domain with Content-Disposition, scan before READY.' },
    { name: 'Hot-prefix throttling', symptom: '503 SlowDown during bursts.', detect: '5xx rate per prefix from storage metrics.', mitigate: 'Spread keys across prefixes, exponential backoff, ramp traffic gradually.' },
    { name: 'Leaked or long-lived URLs', symptom: 'Private files accessible after access is revoked.', detect: 'Access logs showing use after revocation.', mitigate: 'Minutes-long expiries, issue per request after an auth check, CDN signed cookies with key rotation.' },
  ],
  numbers: [
    { label: 'S3 designed durability', value: '99.999999999% (11 nines)' },
    { label: 'S3 per-prefix throughput', value: '3,500 PUT / 5,500 GET per s' },
    { label: 'Multipart limits', value: '5 MB–5 GB parts, ≤ 10,000 parts, ≤ 5 TB object' },
    { label: 'Presigned URL max expiry (SigV4)', value: '7 days' },
    { label: 'S3 Standard storage', value: '~$0.023 per GB-month' },
    { label: 'Internet egress from S3', value: '~$0.09 per GB', note: 'first tiers; CDN egress is similar per GB but saves origin requests' },
    { label: 'Requests', value: 'PUT ~$0.005 / 1k, GET ~$0.0004 / 1k' },
    { label: 'S3 strong read-after-write consistency', value: 'since Dec 2020' },
  ],
  capacity: {
    question: 'A photo app: 1M DAU, 2 uploads per user per day at ~3.6 MB (original + derivatives), 100M image views per day at ~300 KB. Estimate storage and egress.',
    steps: [
      'Uploads: 2M/day × 3.6 MB ≈ 7.2 TB/day, ≈ 2.6 PB/year.',
      'Storage cost after one year at $0.023/GB-month: 2,600,000 GB × 0.023 ≈ $60k per month, growing; tiering old photos cuts this sharply.',
      'Views: 100M × 300 KB = 30 TB/day ≈ 900 TB/month of egress.',
      'Egress at ~$0.085/GB via CDN: ≈ $75k per month; a 95% hit ratio keeps the origin to ~1.5 TB/day.',
    ],
    answer: 'Storage grows by ~7 TB a day and egress is ~30 TB a day. Egress costs as much as a year\'s storage, so the CDN hit ratio, right-sized derivatives (WebP/AVIF, per-device widths) and lifecycle tiering are the main levers.',
  },
  pitfalls: [
    { trap: '"Upload to our API, which writes to S3."', better: 'Presigned direct upload; the API only authorises and records metadata.' },
    { trap: '"Store images in the database as BLOBs."', better: 'Object storage for bytes, DB for metadata. BLOBs bloat backups, replication and buffer caches.' },
    { trap: '"Use the user\'s filename as the key."', better: 'Server-generated keys avoid collisions, path tricks and leaking names; keep the original name as metadata.' },
    { trap: '"The client tells us when the upload is done."', better: 'Treat that as a hint; trust the storage event and validate the object before marking it READY.' },
    { trap: '"Put the CDN in front of S3 presigned URLs."', better: 'Each signature is a unique cache key. Sign at the CDN and lock the bucket behind origin access control.' },
  ],
  interview: [
    {
      q: 'Design file uploads for a Dropbox-like or photo-sharing product.',
      a: 'The API authenticates, checks quota, writes a PENDING metadata row with a generated key and returns presigned (multipart for large files) upload URLs with size and type constraints. Clients upload directly, resuming failed parts. A storage event triggers validation, scanning and derivatives, then marks the row READY. Reads go through a CDN with immutable keys; private files use CDN-signed URLs; the bucket is reachable only from the CDN. Lifecycle rules tier cold data and abort incomplete uploads; a sweeper reconciles DB and bucket.',
      followUps: ['How would you support resumable uploads?', 'How would you deduplicate identical files?', 'How do you delete a user\'s data completely?'],
      seniorSignal: 'Separates control plane from data plane and handles the two-sources-of-truth problem.',
    },
    {
      q: 'Why presigned URLs instead of proxying through the API?',
      a: 'Proxying makes app servers carry every byte: a 1 Gbps NIC handles ~125 MB/s, so a few hundred concurrent uploads saturate it, and long uploads tie up connections and threads. Presigned URLs keep the API on small JSON requests while the object store, built for this, handles bandwidth. The cost is that validation happens after upload, so objects stay invisible until checked.',
      followUps: ['How do you limit upload size with a presigned URL?', 'What expiry would you choose and why?'],
      seniorSignal: 'Quantifies the bandwidth argument and states the trade-off.',
    },
    {
      q: 'How do you serve private videos to paying users at scale?',
      a: 'Through a CDN with signed cookies or signed URLs issued after an entitlement check, short expiry, and a cache key that excludes the signature, so all users share cached segments. The bucket is locked to the CDN with origin access control, and video is segmented (HLS/DASH) so segments are cached independently. Revocation is bounded by expiry, so keep it short and refresh it during playback.',
      followUps: ['What happens to cache hit ratio if the signature is in the cache key?', 'How do you rotate signing keys?'],
      seniorSignal: 'Knows the signature-vs-cache-key trap and origin protection.',
    },
    {
      q: 'How do you keep the metadata DB and the bucket consistent?',
      a: 'Accept that they can drift and reconcile. Rows go PENDING → READY only when the storage event confirms the object and validation passes. A sweeper deletes objects without rows (via storage inventory) and fails PENDING rows past a deadline. Deletion marks the row deleted first, then removes objects and derivatives asynchronously with retries. Lifecycle rules catch whatever the sweeper misses in temporary prefixes.',
      followUps: ['Why not write the row after the upload completes?', 'How would you find orphans among a billion objects?'],
      seniorSignal: 'Designs for divergence rather than pretending two stores are atomic.',
    },
    {
      q: 'Your storage bill doubled. Where do you look?',
      a: 'Break it down by line item: egress, requests, storage by class. Egress: CDN hit ratio, oversized images, hotlinking. Requests: chatty LIST calls, tiny objects, per-request signing that misses the cache. Storage: orphaned objects, incomplete multipart uploads, noncurrent versions never expired, derivatives no longer used. Then fix with lifecycle rules, better cache keys and right-sized derivatives.',
      followUps: ['How would you find incomplete multipart uploads?', 'When is Intelligent-Tiering worth its fee?'],
      seniorSignal: 'Knows the cost structure and the usual hidden leaks.',
    },
  ],
  takeaways: [
    'Bytes go **direct** between client, object store and CDN; the API only authorises.',
    'The DB is the index; the bucket stores bytes. Reconcile them with PENDING/READY states and a sweeper.',
    'Multipart uploads for large files, with a lifecycle rule to abort incomplete ones.',
    'Immutable keys plus long caching; sign at the CDN, not in the cache key.',
    'Serve user content from a separate domain and validate before READY.',
    'Egress usually costs more than storage; tier cold data with lifecycle rules.',
  ],
};

export default d;
