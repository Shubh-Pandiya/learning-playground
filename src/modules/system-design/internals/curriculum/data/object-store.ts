import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'object-store',
  covers: ['nfs', 'blob-column'],
  eli5: {
    analogy: 'A coat check for files',
    story: [
      'At a big event you hand your coat to the coat check. You get a ticket with a number. You never see the racks, and you do not care which rack holds your coat. You show the ticket and you get the same coat back.',
      'An object store works the same way for files. You hand it bytes and a name (the **key**). It stores them somewhere safe and gives them back when you ask with that name. You cannot sew a new button onto a coat while it hangs there. You hand in a whole new coat instead.',
      'Without it, teams keep files on one server disk, on a shared network folder (NFS) or inside the database. The disk dies with the server. The shared folder hangs every server when it hangs. The database becomes huge, slow to back up and slow to restore.',
      'The coat check is built for this one job. It keeps copies in several rooms and charges less for coats nobody collects for months. It even lets a guest with a signed ticket pick up a coat without asking the host.',
    ],
    mapping: [
      {
        everyday: 'The ticket number',
        technical: 'The **object key**, e.g. `photos/u42/2026/cat.jpg`, inside a **bucket** (a named container with its own settings).',
      },
      {
        everyday: 'Handing in a whole new coat',
        technical: 'Objects are **immutable**: a PUT replaces the whole object; there is no in-place edit or append.',
      },
      { everyday: 'Coats kept in several rooms', technical: '**Replication** or **erasure coding** across disks, hosts and zones gives durability.' },
      {
        everyday: 'A signed pickup slip for a friend',
        technical: 'A **presigned URL**: a time-limited, signed link that lets a client upload or download directly.',
      },
      { everyday: 'The cheap back room for coats left for months', technical: '**Storage classes** (hot, infrequent, archive) moved by **lifecycle rules**.' },
      { everyday: 'The coat-check logbook', technical: 'A **metadata row** in your database (owner, key, size, checksum, status) that points to the object.' },
    ],
    terms: [
      { term: 'Bucket', means: 'A top-level container for objects with its own region, access policy, versioning and lifecycle settings.' },
      { term: 'Object key', means: 'The full name of an object. The namespace is flat; slashes only look like folders.' },
      {
        term: 'Durability',
        means: 'The chance that stored bytes are not lost over a year. It is different from availability, which is the chance you can read them right now.',
      },
      { term: 'Erasure coding (k+m)', means: 'Splitting data into k pieces plus m parity pieces so any k of the k+m pieces can rebuild the object.' },
      { term: 'Presigned URL', means: 'A URL carrying a signature and an expiry so the holder can perform one specific operation without your credentials.' },
      { term: 'Storage class', means: 'A price and access-speed tier for objects, such as Standard, Infrequent Access or an archive class.' },
      { term: 'Lifecycle rule', means: 'A bucket rule that moves or deletes objects automatically by age, prefix or tag.' },
      { term: 'Version', means: 'With versioning on, each overwrite or delete keeps the older copy as a separate version you can restore.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'Direct upload with a presigned URL, then async processing',
      alt: 'The client asks the API for an upload URL. The API writes a pending metadata row and returns a signed URL. The client uploads bytes straight to the object store front end, which checks the signature, erasure-codes the data across zones and commits the index entry. An event goes to a queue, a worker processes the file and marks the row ready.',
      art: `
 client --1 POST /uploads--> API --2 row: status=pending--> DB
   ^                          |
   '----3 presigned PUT URL---'
 client --4 PUT bytes (signed)--> front end
                                  | 5 check signature, quota
                                  | 6 split k+m, checksum
                  .---------------+---------------.
                  v               v               v
              [zone A]        [zone B]        [zone C]
                  '------ 7 index: key -> parts ---'
                                  | 8 200 OK + ETag
                                  v
                  event --> queue --> worker
                  9 make thumbnails, scan, row: ready
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'The **index** maps `bucket/key[/version]` to the locations of its parts. It is a sorted, range-partitioned key-value store, which is why LIST returns keys in order and why heavy traffic on one key prefix forces partitions to split.',
      },
      {
        layer: 'Disk',
        detail:
          'Data lands in large append-friendly files on many drives. Each fragment carries a checksum. Background **scrubbers** re-read data to find silent corruption and **repair** workers rebuild lost fragments from the survivors.',
      },
      {
        layer: 'Network',
        detail:
          'Everything is HTTP. Throughput scales by opening more connections: parallel multipart parts on upload and parallel **byte-range GETs** on download. First-byte latency is tens of milliseconds on standard tiers (typical), so object stores suit large sequential reads, not tiny random ones.',
      },
      {
        layer: 'Protocol',
        detail:
          'The S3 API is the de facto standard: PUT, GET (with `Range`), HEAD, DELETE, LIST, multipart calls and signed requests (AWS Signature Version 4). Conditional headers such as `If-None-Match` and `If-Match` with the **ETag** allow safe create-if-absent and compare-and-swap style writes where supported.',
      },
      {
        layer: 'Control plane',
        detail:
          'Bucket policies, IAM, versioning, lifecycle, replication and event rules are configuration, evaluated by background services. Lifecycle and replication run **asynchronously**, so their effects arrive minutes to hours later, not at request time.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Durability: how bytes survive disk, host and zone loss',
      intro:
        'Every object store spends extra raw disk to survive failures. The choice is how much extra, how fast lost pieces can be rebuilt, and whether a whole region can disappear.',
      strategies: [
        {
          name: 'Full replication (3 copies)',
          plain: 'Write the whole object to three different machines, ideally in different zones.',
          how: [
            'The front end picks three drives in different failure domains (host, rack, zone).',
            'It writes the full object to all three and acknowledges after enough copies confirm.',
            'When a drive dies, a repair job copies the object from a survivor to a new drive.',
          ],
          diagram: {
            title: 'Three full copies',
            alt: 'One object is copied in full to zone A, zone B and zone C. Any one copy can serve a read, and repair copies from a survivor.',
            art: `
  PUT obj (100 MB)
       |
  .----+----------.-------------.
  v               v             v
 [A: 100 MB]  [B: 100 MB]  [C: 100 MB]    raw = 300 MB
 read: any one copy        repair: copy 100 MB from a survivor
`,
          },
          pros: ['Simple, fast reads from any copy.', 'Repair reads only one surviving copy.', 'Small objects cost no CPU for encoding.'],
          cons: ['3x raw storage for the same data.', 'Survives only two simultaneous losses.'],
          useCases: ['Hot, small objects where latency matters more than disk cost.', 'Ceph replicated pools and HDFS block replication.'],
          avoidWhen: 'You store petabytes of warm or cold data, where 3x raw disk dominates the bill.',
        },
        {
          name: 'Reed-Solomon erasure coding',
          plain: 'Cut the object into k data pieces, compute m parity pieces, and spread all k+m over different drives.',
          how: [
            'Split the object (or a stripe of it) into k equal data fragments.',
            'Compute m parity fragments with Reed-Solomon math; store all k+m on separate failure domains.',
            'Read the k data fragments directly; if some are missing, decode from any k survivors.',
            'Repair rebuilds a lost fragment by reading k other fragments.',
          ],
          diagram: {
            title: 'RS(6,3): any 6 of 9 rebuild the object',
            alt: 'An object is split into six data fragments and three parity fragments placed on nine drives. Any six fragments can rebuild it, so it survives three losses at 1.5 times raw storage.',
            art: `
 object -> [d1][d2][d3][d4][d5][d6] + [p1][p2][p3]
            |   |   |   |   |   |      |   |   |
           9 drives in 3 zones (3 fragments per zone)
 lose any 3 fragments -> still readable
 raw = 9/6 = 1.5x   (3x replication: 3.0x)
 lab: RS(10,4) at 1.4x beats 3 copies on modelled nines
`,
          },
          pros: ['Far less raw disk than replication for similar or better durability.', 'Tolerates m simultaneous losses, chosen per pool.'],
          cons: [
            'Repair reads k fragments, so repair traffic is k times the lost data.',
            'Small objects waste space and CPU; many systems replicate them instead.',
            'Degraded reads (a fragment missing) need decoding and are slower.',
          ],
          useCases: [
            'Large objects in cloud object stores and self-hosted MinIO or Ceph erasure-coded pools.',
            'Backblaze Vaults (17 data + 3 parity shards), Facebook f4 warm BLOB storage.',
          ],
          avoidWhen: 'Objects are tiny and hot, or the cluster has fewer failure domains than k+m.',
        },
        {
          name: 'Locally repairable codes (LRC)',
          plain: 'Add small local parity groups so a single lost piece can be rebuilt by reading only a few neighbours.',
          how: [
            'Split data fragments into local groups, each with its own local parity.',
            'Add a few global parities that protect against larger failures.',
            'A single failure (the common case) is repaired from its local group only.',
          ],
          diagram: {
            title: 'Local groups cut repair reads',
            alt: 'Twelve data fragments are split into two groups of six, each with one local parity, plus two global parities. Losing one fragment means reading six fragments from its group instead of twelve.',
            art: `
 group 1: [d1..d6] + [L1]     group 2: [d7..d12] + [L2]
 global : [G1] [G2]           (protect against many losses)
 lose d3 -> read d1,d2,d4,d5,d6,L1  (6 reads)
 plain RS(12,4) would read 12 fragments for the same repair
`,
          },
          pros: ['Cheaper, faster repair for the most common single-fragment failure.', 'Lower degraded-read latency than plain Reed-Solomon.'],
          cons: ['Slightly more storage than RS with the same fault tolerance.', 'More complex placement and decoding logic.'],
          useCases: ['Microsoft Azure Storage (Local Reconstruction Codes, USENIX ATC 2012).', 'Very large clusters where repair bandwidth is the bottleneck.'],
          avoidWhen: 'You run a small cluster where a simple RS profile already repairs quickly.',
        },
        {
          name: 'Cross-region replication',
          plain: 'Copy every new object to a bucket in another region in the background.',
          how: [
            'Turn on versioning on both buckets and add a replication rule (prefix or tag filter).',
            'After each write, a background process copies the new version to the destination.',
            'Monitor replication lag and failed counts; fail over reads to the replica during a regional outage.',
          ],
          diagram: {
            title: 'Async copy to a second region',
            alt: 'Writes land in the primary region bucket and are copied asynchronously to a replica bucket in another region. The copy lags behind by seconds to minutes.',
            art: `
 app --PUT--> [bucket us-east] ==async copy==> [bucket eu-west]
                  |  200 OK now           lag: seconds..minutes
 read in eu-west right after PUT -> may be 404 (not yet copied)
 S3 RTC target: 99.9% of objects within 15 minutes
`,
          },
          pros: [
            'Survives the loss of a whole region.',
            'Lower read latency for users near the replica.',
            'Can replicate into a different account for ransomware isolation.',
          ],
          cons: ['Asynchronous: the newest writes can be missing at failover.', 'Pays storage twice plus inter-region transfer.'],
          useCases: ['Disaster recovery for user media.', 'Compliance copies in a second jurisdiction or account.'],
          avoidWhen: 'Data residency forbids a second region, or the data is cheap to regenerate.',
        },
      ],
    },
    {
      name: 'Upload and download paths',
      intro:
        'Bytes should take the shortest safe path between client and storage. These strategies decide who carries the bytes, how big transfers survive bad networks, and how reads get fast.',
      strategies: [
        {
          name: 'Proxy through the app server',
          plain: 'The client sends the file to your server, and your server forwards it to the object store.',
          how: [
            'Client uploads to `POST /files` on the app server.',
            'The server streams the body to the object store with its own credentials.',
            'It writes the metadata row and returns the result.',
          ],
          diagram: {
            title: 'App server in the byte path',
            alt: 'A 200 MB upload passes through the app server, which holds a connection and memory for the whole transfer before forwarding to storage.',
            art: `
 client ==200 MB==> [app server] ==200 MB==> [object store]
                     | holds a thread / socket / buffer
                     | for the whole upload (seconds..minutes)
 bytes cross your fleet twice; your egress + CPU pay for it
`,
          },
          pros: ['Full control: scan, transform or reject bytes inline.', 'No credentials or signed URLs exposed to clients.'],
          cons: ['App servers are pinned by slow uploads; capacity planning gets hard.', 'Double network transfer and higher latency.'],
          useCases: ['Small files that must be transformed inline (e.g. stripping EXIF before storage).', 'Internal tools with low volume.'],
          avoidWhen: 'Files are large or numerous; let clients talk to storage directly.',
        },
        {
          name: 'Presigned URLs (direct to bucket)',
          plain: 'Your API signs a short-lived link, and the client uploads or downloads straight to the bucket.',
          how: [
            'Client asks the API for permission; the API checks auth and quotas.',
            'API signs the method, bucket, key, expiry (and optional content type or checksum) with its credentials.',
            'Client sends bytes to the storage endpoint; storage verifies the signature and expiry.',
            'API learns about the finished upload from the client callback or a bucket event.',
          ],
          diagram: {
            title: 'Signed, scoped, short-lived',
            alt: 'The API returns a URL signed for one method, one key and a five minute expiry. The client uses it directly with storage. A changed key, method or an expired time is rejected with 403.',
            art: `
 API signs: PUT + photos/u42/cat.jpg + expires=300s
 client --PUT (sig)--> storage: check sig + clock
   same URL in time       -> 200
   key or method changed  -> 403 SignatureDoesNotMatch
   after expiry           -> 403 expired
`,
          },
          pros: [
            'App servers never touch the bytes.',
            'Scales with the object store, not your fleet.',
            'Fine-grained: one key, one method, minutes of validity.',
          ],
          cons: ['Anyone holding the URL can use it until it expires.', 'Server-side validation must happen after upload (events, scanning).'],
          useCases: ['User avatars, attachments and video uploads from browsers and mobile apps.', 'Time-limited download links for private documents.'],
          avoidWhen: 'You must inspect or block the bytes before they are stored anywhere.',
        },
        {
          name: 'Multipart upload',
          plain: 'Upload a big file as many numbered parts, in parallel, and retry only the parts that fail.',
          how: [
            '`CreateMultipartUpload` returns an upload id.',
            'Upload parts (S3: 5 MiB to 5 GiB each, up to 10,000 parts) in parallel; keep each part ETag.',
            '`CompleteMultipartUpload` with the part list stitches them into one object.',
            'Abort, or let a lifecycle rule abort, uploads that never complete.',
          ],
          diagram: {
            title: 'Parts in parallel, retry one part',
            alt: 'A large file is split into parts uploaded in parallel. Part 3 fails and only part 3 is retried. The complete call joins the parts into one object.',
            art: `
 file 5 GB -> [p1][p2][p3][p4] ... [p50]  (100 MB each)
               |   |   x   |
               |   |   '-retry p3 only
               v   v       v
 storage: parts kept until Complete(upload_id, [etags])
 lab: flaky link -> single PUT avg 8,617 MB sent
                    multipart  avg 5,052 MB sent
`,
          },
          pros: [
            'Resumable: a dropped connection costs one part, not the whole file.',
            'Parallel parts multiply throughput.',
            'Required beyond the single-PUT size limit.',
          ],
          cons: [
            'Incomplete uploads keep consuming storage until aborted.',
            'More client logic: part tracking, resume, completion.',
            'Too many tiny parts add request cost.',
          ],
          useCases: [
            'Video and backup uploads, mobile uploads over flaky networks.',
            'CLI and SDK transfer managers (the AWS CLI uses multipart above its `multipart_threshold` setting).',
          ],
          avoidWhen: 'Objects are a few MB; one PUT is simpler and cheaper.',
        },
        {
          name: 'Byte-range GET',
          plain: 'Ask for only a slice of an object, so big files can be read in parallel or resumed.',
          how: [
            'Send `GET` with a `Range: bytes=start-end` header.',
            'Fetch several ranges in parallel and reassemble them in order.',
            'Resume a broken download from the last byte received.',
          ],
          diagram: {
            title: 'Parallel range reads',
            alt: 'A 1 GB file is downloaded as four ranges of 256 MB in parallel, then joined. A video player instead reads only the range it needs next.',
            art: `
 GET Range: bytes=0-255M      --> part A
 GET Range: bytes=256M-511M   --> part B   in parallel
 GET Range: bytes=512M-767M   --> part C
 GET Range: bytes=768M-1023M  --> part D
 join A+B+C+D   |  video seek: read only the next range
`,
          },
          pros: ['Higher throughput through parallel connections.', 'Read only what you need: file footers (Parquet), video seeks.'],
          cons: ['Each range is a billed request.', 'Tiny ranges multiply request count and latency.'],
          useCases: ['Data lakes reading Parquet footers and column chunks.', 'Video seek, resumable downloads, large dataset copies.'],
          avoidWhen: 'Objects are small; a single GET is cheaper and faster.',
        },
        {
          name: 'CDN in front of a private bucket',
          plain: 'Serve popular files from edge caches, and let only the CDN read the bucket.',
          how: [
            'Make the bucket private; allow reads only from the CDN identity (CloudFront origin access control, for example).',
            'Clients fetch from the CDN; edges cache by key and serve hits locally.',
            'Use versioned or content-hashed keys so a new file gets a new URL instead of a purge.',
          ],
          diagram: {
            title: 'Edge cache, private origin',
            alt: 'Users read through CDN edges. Hits are served at the edge. Misses go to a private bucket that only the CDN may read.',
            art: `
 users --> [edge] --hit--> served locally (ms)
             | miss
             v  signed origin request
         [private bucket]  (public access blocked)
 key: img/3f9a1c.jpg (content hash) -> cache forever
`,
          },
          pros: ['Lower latency and lower egress from the bucket.', 'The bucket stays private; one well-defined reader.'],
          cons: ['Cache invalidation if keys are reused.', 'Private content needs signed CDN URLs or cookies too.'],
          useCases: ['Product images, avatars, static web assets, video segments.'],
          avoidWhen: 'Each object is read once (backups, logs); caching adds cost without hits.',
        },
      ],
    },
    {
      name: 'Protection and lifecycle: keeping the right bytes at the right price',
      intro:
        'Durability protects you from hardware. These strategies protect you from people, bugs and the bill: undo deletes, block tampering and move data to cheaper tiers as it cools.',
      strategies: [
        {
          name: 'Versioning',
          plain: 'Keep the old copy every time an object is overwritten or deleted.',
          how: [
            'Enable versioning on the bucket; each PUT creates a new version id.',
            'A DELETE without a version id adds a **delete marker**; the data stays.',
            'Restore by deleting the marker or copying an older version back.',
            'Pair with a lifecycle rule that expires non-current versions after N days.',
          ],
          diagram: {
            title: 'Versions and a delete marker',
            alt: 'An object has versions v1 and v2. A delete adds a delete marker on top, so GET returns 404, but v2 and v1 still exist and can be restored.',
            art: `
 key report.pdf:
   [delete marker]  <- current: GET returns 404
   [v2  12 MB]      <- restorable
   [v1  11 MB]      <- restorable
 undo: delete the marker -> v2 is current again
`,
          },
          pros: ['Undo for accidental overwrite and delete.', 'Required for cross-region replication on S3.'],
          cons: ['Every overwrite keeps paying for old bytes.', 'LIST and cleanup get more complex.'],
          useCases: ['User documents, configuration bundles, any bucket a script can delete from.'],
          avoidWhen: 'Objects are rewritten constantly and old versions have no value (use expiry instead).',
        },
        {
          name: 'Object Lock (WORM retention)',
          plain: 'Make an object version impossible to delete or overwrite until a date passes.',
          how: [
            'Enable Object Lock (needs versioning) and set a default retention.',
            '**Governance** mode: special permission can bypass; **compliance** mode: nobody, not even root, can shorten it.',
            'Optionally set a **legal hold** with no end date.',
          ],
          diagram: {
            title: 'Write once, read many',
            alt: 'A backup version is locked in compliance mode until a retention date. Delete or overwrite requests before that date are refused, even for the account root.',
            art: `
 PUT backup-2026-12-01.tar  retain-until 2027-12-01 (COMPLIANCE)
 DELETE version (any user, even root) -> AccessDenied
 2027-12-02 -> lock expired -> delete allowed
`,
          },
          pros: ['Protects backups from ransomware and insider mistakes.', 'Helps meet record-keeping rules.'],
          cons: ['Compliance mode cannot be undone: a mistake costs money until expiry.', 'Needs careful retention design per data type.'],
          useCases: ['Database backups, audit logs, financial records.'],
          avoidWhen: 'Data must be deletable on request (for example privacy erasure) within the retention window.',
        },
        {
          name: 'Storage class tiering',
          plain: 'Put each object in a price tier that matches how often it is read.',
          how: [
            'Hot data in a standard class; rarely read data in an infrequent-access class; long-term data in an archive class.',
            'Cheaper classes add retrieval fees, minimum storage durations and sometimes minimum billable size.',
            'Archive classes need a restore request that takes minutes to hours before you can read.',
          ],
          diagram: {
            title: 'Cheaper to keep, dearer to read',
            alt: 'A ladder of tiers from hot to deep archive. Storage price falls going down while retrieval cost and time-to-first-byte rise.',
            art: `
 tier            store $   read $    first byte
 hot / standard  high      low       ms
 infrequent      medium    per GB    ms
 archive         low       higher    minutes..hours
 deep archive    lowest    highest   hours (S3: ~12 h std)
`,
          },
          pros: ['Large savings for data that cools with age.', 'Same API and keys across tiers.'],
          cons: ['Minimum duration and size charges punish small or short-lived objects.', 'Archive restore delays can break incident timelines.'],
          useCases: ['Media older than 90 days, compliance archives, old logs and backups.'],
          avoidWhen: 'Objects are tiny (below the minimum billable size) or deleted within weeks.',
        },
        {
          name: 'Lifecycle rules (transition, expire, abort)',
          plain: 'Write rules once so the bucket moves, deletes and cleans up objects by age automatically.',
          how: [
            'Filter by prefix or tag, e.g. `logs/` or `tier=temp`.',
            'Transition after N days to a cheaper class; expire after M days.',
            'Expire non-current versions and abort incomplete multipart uploads after a few days.',
            'Rules run asynchronously in the background, not at request time.',
          ],
          diagram: {
            title: 'An object ages through rules',
            alt: 'An object starts in the hot tier, moves to infrequent access at 30 days, to archive at 90 days and is deleted at 365 days. Incomplete uploads are aborted after 7 days.',
            art: `
 day 0        30           90              365
 [hot] -----> [IA] ------> [archive] ----> deleted
 non-current versions: expire after 30 days
 incomplete multipart uploads: abort after 7 days
 lab: 2-year bill $690,000 all-hot vs $194,610 tiered
`,
          },
          pros: ['Cost control with no application code.', 'Cleans up garbage (old versions, abandoned parts).'],
          cons: ['A wrong expiry rule deletes real data at scale.', 'Effects are delayed and hard to test in production.'],
          useCases: ['Log retention, temp upload prefixes, version cleanup, media tiering.'],
          avoidWhen: 'Access patterns are unknown or irregular; use automatic tiering or measure first.',
        },
        {
          name: 'Automatic tiering (Intelligent-Tiering)',
          plain: 'Let the store watch each object and move it to a cheaper tier when nobody reads it.',
          how: [
            'Put objects in the automatic class; pay a small per-object monitoring fee.',
            'S3 moves objects not accessed for 30 consecutive days to an infrequent tier, and after 90 days to an archive-instant tier.',
            'A read moves the object back to the frequent tier.',
          ],
          diagram: {
            title: 'Access-driven tiering',
            alt: 'Objects with no access drift down from frequent to infrequent to archive instant tiers over time. A read brings an object back to the frequent tier.',
            art: `
 [frequent] --30 days no access--> [infrequent]
      ^                                 | 90 days no access
      |                                 v
      '---------- any read ------ [archive instant]
 objects < 128 KB are not auto-tiered (stay frequent)
`,
          },
          pros: ['No need to predict access patterns.', 'No retrieval fees between the automatic access tiers.'],
          cons: ['Per-object monitoring fee hurts buckets of many small objects.', 'Less control than explicit rules.'],
          useCases: ['Data lakes and user content with unpredictable access.'],
          avoidWhen: 'You already know data goes cold on a fixed schedule; a lifecycle rule is cheaper.',
        },
      ],
    },
    {
      name: 'Namespace, metadata and events',
      intro:
        'An object store is a great byte store and a poor database. These strategies keep queryable facts in a database, name keys for scale and react to new objects reliably.',
      strategies: [
        {
          name: 'Object key plus metadata row',
          plain: 'Keep the bytes in the bucket and a small row describing them in your database.',
          how: [
            'Create the row first with `status=pending`, owner, intended key and size limit.',
            'Upload the bytes (presigned or multipart) to that key.',
            'On the upload event, verify size and checksum, then set `status=ready`.',
            'A reconciler fixes rows stuck in pending and objects without rows.',
          ],
          diagram: {
            title: 'Row points to bytes',
            alt: 'The database row stores id, owner, key, size, checksum and status. The bucket holds the bytes at that key. Queries go to the database, bytes come from the bucket.',
            art: `
 DB: files(id=9, owner=42, key=u42/9.jpg, size=2.1MB,
           sha256=ab12.., status=ready)
                 |
                 v key
 bucket: u42/9.jpg  -> 2.1 MB of bytes
 "list my files, newest first" -> DB, never LIST bucket
`,
          },
          pros: ['Rich queries, permissions and transactions stay in the database.', 'The database stays small, fast to back up and restore.'],
          cons: ['Two systems can drift; needs a reconciler.', 'Deletes must clean both sides.'],
          useCases: ['Attachments, avatars, documents, any user-generated files.'],
          avoidWhen: 'You only need write-once archives that are never queried by attribute.',
        },
        {
          name: 'Key naming and prefix spreading',
          plain: 'Choose key names so traffic spreads across the store and listing stays useful.',
          how: [
            'Know that the index is sorted and partitioned by key prefix.',
            'Avoid one hot prefix for all writes; S3 documents at least 3,500 writes and 11,000 reads per second per partitioned prefix and scales by splitting.',
            'Spread with a tenant id or short hash at the start when rates are very high; keep dates later in the key.',
          ],
          diagram: {
            title: 'One hot prefix vs spread prefixes',
            alt: 'Keys that all start with the current date land in one partition. Keys that start with a short hash spread across many partitions.',
            art: `
 hot:    2026-12-02/evt-0001 .. 2026-12-02/evt-9999
         -> all writes on one prefix partition
 spread: 3f/2026-12-02/evt-0001
         a1/2026-12-02/evt-0002   -> many partitions
 trade-off: listing "today" now needs 256 LIST calls
`,
          },
          pros: ['Avoids throttling (503 Slow Down) during bursts.', 'Predictable scaling for very high request rates.'],
          cons: ['Hashed prefixes make listing by date harder.', 'Unneeded for most apps below thousands of requests per second.'],
          useCases: ['Log and event ingestion at tens of thousands of writes per second.', 'Multi-tenant buckets with a few very busy tenants.'],
          avoidWhen: 'Request rates are modest; readable keys are worth more than spreading.',
        },
        {
          name: 'Event notifications to a queue',
          plain: 'Let the bucket announce each new object, and process it from a queue.',
          how: [
            'Configure `ObjectCreated` (and delete) events to a queue, topic, function or event bus.',
            'Workers consume, process (thumbnails, scans, indexing) and update the metadata row.',
            'Events are at-least-once and can be delayed, so processing must be idempotent and a reconciler must exist.',
          ],
          diagram: {
            title: 'Bucket events drive workers',
            alt: 'A new object produces an event that goes to a queue. Workers process it and update the database. Duplicate events are ignored by an idempotency check.',
            art: `
 PUT u42/9.jpg --> bucket --ObjectCreated--> [queue]
                                               |
                              worker: seen(key, etag)? skip
                                      else thumbnail + scan
                                      DB: status=ready
 dup event -> same (key, etag) -> no-op
`,
          },
          pros: ['Decouples upload from processing.', 'Scales workers independently; retries via the queue.'],
          cons: ['At-least-once delivery means duplicates; ordering is not promised.', 'Events can be delayed or (rarely) missed, so reconcile.'],
          useCases: ['Image and video pipelines, malware scanning, search indexing of documents.'],
          avoidWhen: 'You need the processed result synchronously in the same request.',
        },
      ],
    },
    {
      name: 'Anti-patterns folded in: NFS mounts and blob columns',
      intro:
        'These are the two common shortcuts before an object store. Learn exactly why they look fine on day one and when they fail, so you can explain the migration in an interview.',
      strategies: [
        {
          name: 'Shared NFS mount (anti-pattern)',
          plain: 'Mount one network folder on every app server and keep writing files to a path.',
          how: [
            'An NFS server (or managed NFS such as EFS) exports a directory.',
            'Every app server mounts it at, say, `/var/www/uploads`.',
            'Every `open`, `stat`, `read` and `write` on that path becomes a network call to the file server.',
          ],
          diagram: {
            title: 'Every server shares one fate',
            alt: 'Four app servers mount the same NFS server. When the NFS server stalls, every server blocks on file calls, so the whole tier stops answering.',
            art: `
 [app1] [app2] [app3] [app4]
    \\     |      |     /
     '----+------+----'   every stat/read = RPC
          v
     [NFS server]  stalls -> hard mounts block -> all
                   apps hang in D-state, LB marks all dead
 caches: attributes cached 3-60 s -> stale "file missing"
`,
          },
          pros: ['Zero code change for legacy apps that expect a directory.', 'POSIX semantics (rename, append, permissions) that some tools need.'],
          cons: [
            'One file server sits on every request path: its stall stalls the tier.',
            'Weak cache coherence: other servers can see stale attributes for seconds.',
            'Locks and databases on NFS are fragile; throughput is shared by everyone.',
          ],
          useCases: [
            'Lift-and-shift of a CMS while you migrate (as a temporary step).',
            'Shared read-mostly datasets for batch or ML jobs where POSIX access is required.',
          ],
          avoidWhen:
            'It serves user uploads or static assets for a web tier, or sits on a health-check path; use an object store with presigned URLs and a CDN instead.',
        },
        {
          name: 'Blob column in the database (anti-pattern)',
          plain: 'Store each file as bytes inside a database row next to its metadata.',
          how: [
            'Add a `BYTEA` (Postgres) or `BLOB` (MySQL) column and insert the file with the row.',
            'Large values go to out-of-line storage (Postgres TOAST, InnoDB off-page pages).',
            'Every byte is written to the WAL or binlog, replicated, cached and backed up like business data.',
          ],
          diagram: {
            title: 'One file, many copies',
            alt: 'A 10 MB file inserted into a database is written to the table, the write-ahead log, every replica and every backup. The lab shows restore taking hours instead of minutes.',
            art: `
 INSERT file (10 MB) -> table/TOAST  10 MB
                     -> WAL/binlog   10 MB
                     -> each replica 10 MB
                     -> each backup  10 MB
 lab: restore 40 GB rows + 3 TB blobs = 4.2 hours
      restore 40 GB rows only        = 3.3 minutes
`,
          },
          pros: ['One transaction for row and file; no drift between systems.', 'Same permissions, same backup, simple for a handful of small files.'],
          cons: [
            'Database size, backup and restore time grow with files you rarely read.',
            'Replication lag and buffer-cache pollution during upload bursts.',
            'Expensive database storage per GB compared with object storage.',
          ],
          useCases: ['Small, few, tightly transactional files (for example signed contract PDFs under ~1 MB) in a low-volume app.'],
          avoidWhen: 'Files are user-generated, larger than about 1 MB, or the database has a tight restore-time objective.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Leaked or long-lived presigned URL',
      plain: 'A signed link meant for one user and five minutes ends up in logs, chat or a public page and stays valid for days.',
      symptom: 'Unexpected downloads of private files from unknown IPs; a sudden request or egress spike on one key.',
      detect:
        'Server access logs or CloudTrail data events grouped by key and source IP; alert on many distinct IPs per signed key or on URLs with long expiry.',
      prevent:
        'Short expiries (minutes), sign for one key and method, bind content type or checksum on uploads, never log full query strings, sign with short-lived role credentials so the URL dies with the session.',
      fix: 'Rotate or revoke the signing credentials (which invalidates all URLs they signed), move the object to a new key, and review who accessed it.',
    },
    {
      name: 'Cross-region replica lag at failover',
      plain: 'You fail over to the replica region, but the last minutes of uploads were not copied yet.',
      symptom: 'After failover, recently uploaded files return 404 although their metadata rows exist.',
      detect:
        'Replication metrics (bytes and operations pending, replication latency) and failed-replication events; compare row counts with replica object counts.',
      prevent:
        'Use replication time targets (S3 RTC) with alarms; have the app tolerate missing recent objects; replicate metadata and objects with the same lag budget.',
      fix: 'Mark affected rows as temporarily unavailable, back-fill from the primary when it returns, and re-drive failed replications with batch jobs.',
      diagram: {
        title: 'Rows replicated, bytes not yet',
        alt: 'The database replica already has rows for files 1 to 100, but the bucket replica has only files 1 to 94. Files 95 to 100 return 404 after failover.',
        art: `
 primary: rows 1..100   objects 1..100
 replica: rows 1..100   objects 1..94   (lag)
 failover -> GET 95..100 -> 404 although row says ready
`,
      },
    },
    {
      name: 'Tiny objects in infrequent-access tiers',
      plain: 'A lifecycle rule moves millions of small objects to a cheaper class, and the bill goes up.',
      symptom: 'Storage bill rises after a cost-saving transition; transition request charges spike.',
      detect: 'Storage Lens or inventory reports showing object size distribution per class; compare billed bytes with actual bytes.',
      prevent:
        'Filter lifecycle rules by minimum object size; bundle small files into larger archives; remember S3 Standard-IA bills objects under 128 KB as 128 KB and has a 30-day minimum duration.',
      fix: 'Transition only large objects, or pack small ones into tar or Parquet files and tier those.',
    },
    {
      name: 'Archive restore delay during an incident',
      plain: 'The data you need right now is in an archive tier, and it takes hours to bring back.',
      symptom: 'Incident or legal request blocked waiting on restores; GETs fail with an invalid object state error.',
      detect: 'Inventory reports of what is archived; track restore requests and their age.',
      prevent:
        'Keep recovery-critical data in instant-access tiers; document restore times (S3 Glacier Deep Archive standard retrievals typically finish within 12 hours) in runbooks; test restores.',
      fix: 'Use the fastest retrieval option the class allows, restore only the needed keys, and work from partial data while the rest arrives.',
    },
    {
      name: 'Truncated or corrupted upload accepted',
      plain: 'A client or proxy cuts a file short or flips bytes, and the store happily saves the broken file.',
      symptom: 'Users report broken images or archives that fail to open; downstream jobs fail on parse.',
      detect: 'Compare stored size and checksum with what the client declared; workers validate format on the upload event.',
      prevent:
        'Send a checksum with the upload (S3 supports CRC64NVME, CRC32C, SHA-256 and others) so storage rejects mismatches; sign the expected length into presigned uploads.',
      fix: 'Mark the row as failed, ask the client to re-upload, and quarantine the bad object.',
    },
    {
      name: 'Rebuild storm after a node loss',
      plain: 'In a self-hosted cluster, one dead node triggers so much repair traffic that normal reads and writes slow down.',
      symptom: 'Latency jumps cluster-wide right after a node or drive failure; network links saturated by repair traffic.',
      detect: 'Repair or healing bandwidth, degraded object count and per-drive queue depth (Ceph recovery metrics, MinIO healing status).',
      prevent:
        'Throttle recovery (for example Ceph `osd_max_backfills`), use more, smaller failure domains, and consider LRC-style codes that read fewer fragments per repair.',
      fix: 'Lower recovery priority during peak, add temporary capacity, and replace hardware before a second failure widens the risk window.',
    },
  ],
  matrix: {
    caption: 'Strategies compared (relative, for typical object workloads; numbers are approximations).',
    rows: [
      {
        strategy: '3x replication',
        latency: 'Low, any copy',
        consistency: 'Strong in region',
        complexity: 'Low',
        cost: '3.0x raw disk',
        bestFor: 'Small hot objects',
      },
      {
        strategy: 'Reed-Solomon EC',
        latency: 'Low; slower degraded reads',
        consistency: 'Strong in region',
        complexity: 'Medium',
        cost: '~1.2-1.5x raw',
        bestFor: 'Large warm/cold data',
      },
      {
        strategy: 'LRC',
        latency: 'Low; faster repair',
        consistency: 'Strong in region',
        complexity: 'High',
        cost: 'Slightly above RS',
        bestFor: 'Huge clusters',
      },
      {
        strategy: 'Cross-region replication',
        latency: 'Async, seconds-minutes lag',
        consistency: 'Eventual across regions',
        complexity: 'Medium',
        cost: '2x storage + transfer',
        bestFor: 'Disaster recovery',
      },
      {
        strategy: 'Proxy upload',
        latency: 'High, double hop',
        consistency: 'Strong',
        complexity: 'Low',
        cost: 'App fleet + egress',
        bestFor: 'Small inline transforms',
      },
      { strategy: 'Presigned URL', latency: 'Low, direct', consistency: 'Strong', complexity: 'Low-medium', cost: 'Lowest', bestFor: 'User uploads/downloads' },
      {
        strategy: 'Multipart upload',
        latency: 'High throughput',
        consistency: 'Visible after Complete',
        complexity: 'Medium',
        cost: 'Per-part requests',
        bestFor: 'Large or flaky uploads',
      },
      {
        strategy: 'Byte-range GET',
        latency: 'High throughput',
        consistency: 'Strong',
        complexity: 'Low',
        cost: 'Per-range requests',
        bestFor: 'Big files, Parquet, video',
      },
      {
        strategy: 'CDN + private bucket',
        latency: 'Edge ms on hit',
        consistency: 'Stale until TTL',
        complexity: 'Medium',
        cost: 'Lower egress',
        bestFor: 'Popular public reads',
      },
      { strategy: 'Versioning', latency: 'No change', consistency: 'Strong', complexity: 'Low', cost: 'Old versions billed', bestFor: 'Undo deletes' },
      { strategy: 'Object Lock', latency: 'No change', consistency: 'Strong', complexity: 'Medium', cost: 'Locked until expiry', bestFor: 'Backups, audit' },
      {
        strategy: 'Storage tiers + lifecycle',
        latency: 'ms to hours by tier',
        consistency: 'Transitions async',
        complexity: 'Medium',
        cost: 'Lowest at scale',
        bestFor: 'Ageing data',
      },
      {
        strategy: 'Automatic tiering',
        latency: 'ms (instant tiers)',
        consistency: 'Strong',
        complexity: 'Low',
        cost: 'Monitoring fee per object',
        bestFor: 'Unknown access patterns',
      },
      {
        strategy: 'Metadata row + key',
        latency: 'DB + object',
        consistency: 'Two systems, reconcile',
        complexity: 'Medium',
        cost: 'Low',
        bestFor: 'User files',
      },
      {
        strategy: 'NFS mount (anti)',
        latency: 'ms per file op',
        consistency: 'Close-to-open, stale attrs',
        complexity: 'Low then high',
        cost: 'Provisioned throughput',
        bestFor: 'Temporary lift-and-shift',
      },
      {
        strategy: 'Blob column (anti)',
        latency: 'Slow under load',
        consistency: 'Transactional',
        complexity: 'Low then high',
        cost: 'DB storage x replicas',
        bestFor: 'A few tiny files',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'Within one region, major object stores now favour **consistency**: S3 documents strong read-after-write consistency for PUT and DELETE in all regions. A self-hosted erasure-coded store such as MinIO needs a read quorum of k shards, so during a partition that leaves fewer than k reachable, reads fail rather than return wrong data.',
      'Across regions, replication is **asynchronous**: this is the PACELC "else latency" choice. Writes are acknowledged in one region and copied later, so a reader in the other region can see 404 or an older version.',
      'LIST is a separate index operation; cross-system views (your DB row vs the object) are never atomic, so design for drift with idempotent events and reconcilers.',
      'Lifecycle transitions, replication and event delivery are all background, eventually-applied processes. Do not build correctness on their timing.',
    ],
  },
  tools: [
    {
      name: 'Amazon S3',
      type: 'Managed cloud',
      pickWhen: 'You are on AWS and want the reference S3 API with storage classes, Object Lock, replication and events.',
      avoidWhen: 'Heavy internet egress dominates your costs and a CDN cannot absorb it.',
    },
    {
      name: 'Google Cloud Storage',
      type: 'Managed cloud',
      pickWhen: 'You are on GCP; Nearline, Coldline and Archive classes (30, 90, 365-day minimums) fit ageing data.',
      avoidWhen: 'You need byte-for-byte S3 API parity for third-party tools without an interoperability layer.',
    },
    {
      name: 'Azure Blob Storage',
      type: 'Managed cloud',
      pickWhen: 'You are on Azure and want hot, cool, cold and archive tiers with Azure AD integration.',
      avoidWhen: 'Your tooling assumes the S3 API natively.',
    },
    {
      name: 'Cloudflare R2',
      type: 'Managed cloud',
      pickWhen: 'Read-heavy public content where egress cost matters; R2 pricing lists no egress bandwidth charges.',
      avoidWhen: 'You need archive tiers, Object Lock style retention or deep integration with another cloud.',
    },
    {
      name: 'MinIO',
      type: 'Open source',
      pickWhen: 'S3-compatible storage on your own hardware or Kubernetes, with configurable erasure-coding parity per pool.',
      avoidWhen: 'You lack the team to run storage hardware, healing and upgrades; check its current licence and distribution terms.',
    },
    {
      name: 'Ceph (RADOS Gateway)',
      type: 'Open source',
      pickWhen: 'One platform for object, block and file on-premises, with replicated or erasure-coded pools.',
      avoidWhen: 'A small team needs simple object storage; Ceph is powerful but operationally heavy.',
    },
  ],
  companies: [
    {
      company: 'Facebook (Meta)',
      what: 'Built **f4** for warm BLOBs (photos and videos read less often). The OSDI 2014 paper reports it storing over 65 PB of logical BLOBs and cutting the effective replication factor from 3.6 to 2.8 or 2.1 using erasure coding, while staying resilient to disk, host, rack and datacenter failures.',
      source: {
        title: "f4: Facebook's Warm BLOB Storage System (OSDI 2014)",
        url: 'https://www.usenix.org/conference/osdi14/technical-sessions/presentation/muralidhar',
      },
    },
    {
      company: 'Microsoft Azure',
      what: 'Introduced **Local Reconstruction Codes (LRC)** for Windows Azure Storage: fewer fragments are read to rebuild an offline fragment, reducing repair bandwidth and I/O while keeping storage overhead low.',
      source: {
        title: 'Erasure Coding in Windows Azure Storage (USENIX ATC 2012)',
        url: 'https://www.usenix.org/conference/atc12/technical-sessions/presentation/huang',
      },
    },
    {
      company: 'Backblaze',
      what: 'Each file in a **Backblaze Vault** is stored as 20 shards (17 data + 3 parity) across 20 Storage Pods, so files stay readable even if three pods are unavailable.',
      source: {
        title: 'Backblaze Vaults: Zettabyte-Scale Cloud Storage Architecture',
        url: 'https://www.backblaze.com/blog/vault-cloud-storage-architecture/',
      },
    },
  ],
  lab: {
    title: 'Durability, multipart, signing, tiering and blobs, measured',
    goal: 'Put numbers on five object-store decisions: replication vs erasure coding, single PUT vs multipart on a flaky link, how a presigned URL is checked, what lifecycle tiering saves (and where it backfires), and why files do not belong in the database. A simplified model with stated assumptions, not a benchmark.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'Under one second of CPU.'],
    file: {
      name: 'object_store_lab.py',
      code: `# Object storage behaviours, simulated (a model with stated assumptions, not a benchmark).
import hashlib, hmac, math, random

print("1) Durability: replication vs erasure coding (independent failures only)")
AFR = 0.02  # assumption: 2% of drives fail per year
for days in (1, 7):
    p = AFR * days / 365.0  # chance one fragment's drive dies inside one repair window
    windows = 365.0 / days
    print("repair window %d day(s):" % days)
    for name, k, m in (("3x replication", 1, 2), ("RS(6,3)", 6, 3), ("RS(10,4)", 10, 4), ("RS(17,3)", 17, 3)):
        n = k + m
        lose = sum(math.comb(n, f) * p ** f * (1 - p) ** (n - f) for f in range(m + 1, n + 1))
        year = -math.expm1(windows * math.log1p(-lose))
        print("  %-15s overhead %.2fx  nines/year %4.1f" % (name, n / k, -math.log10(year)))

print()
print("2) 5,000 MB upload over a flaky link (each MB drops with p=0.0002)")
rnd = random.Random(7)
P = 0.0002
def send(mb):
    sent = 0
    while True:
        drop = int(math.log(1 - rnd.random()) / math.log(1 - P))
        if drop >= mb:
            return sent + mb
        sent += drop
TRIALS = 400
single = [send(5000) for _ in range(TRIALS)]
multi = [sum(send(100) for _ in range(50)) for _ in range(TRIALS)]
print("single PUT, restart on drop : avg %6.0f MB sent, worst %6.0f MB" % (sum(single) / TRIALS, max(single)))
print("multipart, 50 x 100 MB parts: avg %6.0f MB sent, worst %6.0f MB" % (sum(multi) / TRIALS, max(multi)))

print()
print("3) Presigned URL: HMAC over method, key and expiry")
SECRET = b"demo-secret-not-real"
def sign(method, key, expires):
    msg = "|".join([method, key, str(expires)]).encode()
    return hmac.new(SECRET, msg, hashlib.sha256).hexdigest()[:16]
def check(method, key, expires, sig, now):
    if now > expires:
        return "403 Request has expired"
    if not hmac.compare_digest(sign(method, key, expires), sig):
        return "403 SignatureDoesNotMatch"
    return "200 OK"
NOW = 1700000000
sig = sign("GET", "photos/u42/cat.jpg", NOW + 300)
print("issued for GET photos/u42/cat.jpg, expires in 300 s, sig=" + sig)
print("same URL, 10 s later      : " + check("GET", "photos/u42/cat.jpg", NOW + 300, sig, NOW + 10))
print("key changed to u43        : " + check("GET", "photos/u43/cat.jpg", NOW + 300, sig, NOW + 10))
print("method changed to PUT     : " + check("PUT", "photos/u42/cat.jpg", NOW + 300, sig, NOW + 10))
print("same URL, 301 s later     : " + check("GET", "photos/u42/cat.jpg", NOW + 300, sig, NOW + 301))

print()
print("4) Lifecycle tiering: 100 TB new data per month for 24 months")
PRICE = {"hot": 0.023, "ia": 0.0125, "archive": 0.0036}  # assumption: illustrative USD per GB-month
def bill(month, tiered):
    cost = 0.0
    for age in range(month):
        gb = 100 * 1000
        if not tiered or age < 1:
            cost += gb * PRICE["hot"]
        elif age < 3:
            cost += gb * PRICE["ia"]
        else:
            cost += gb * PRICE["archive"]
    return cost
for label, t in (("all in hot tier", False), ("hot 30d -> IA -> archive at 90d", True)):
    total = sum(bill(mo, t) for mo in range(1, 25))
    print("%-32s month-24 bill $%8.0f  2-year total $%9.0f" % (label, bill(24, t), total))
objs = 10000000
real_gb = objs * 16 / 1e6
billed_gb = objs * 128 / 1e6
print("10M x 16 KB objects moved to IA: real %.0f GB, billed %.0f GB (128 KB minimum)" % (real_gb, billed_gb))
print("  hot cost $%.2f/month vs IA cost $%.2f/month" % (real_gb * PRICE["hot"], billed_gb * PRICE["ia"]))

print()
print("5) Files in a DB column vs object store + metadata row")
rows_gb, blobs_gb, restore_mb_s = 40, 3000, 200  # assumption: restore throughput 200 MB/s
print("restore DB with blobs inside : %5.1f hours" % ((rows_gb + blobs_gb) * 1000 / restore_mb_s / 3600))
print("restore DB with metadata only: %5.1f minutes" % (rows_gb * 1000 / restore_mb_s / 60))
print("done")`,
    },
    run: 'python3 object_store_lab.py',
    expect: [
      'RS(10,4)        overhead 1.40x  nines/year 15.4',
      'avg   8617 MB sent',
      'avg   5052 MB sent',
      'key changed to u43        : 403 SignatureDoesNotMatch',
      'same URL, 301 s later     : 403 Request has expired',
      '2-year total $   194610',
      'billed 1280 GB (128 KB minimum)',
      'restore DB with blobs inside :   4.2 hours',
      'done',
    ],
    sample: `1) Durability: replication vs erasure coding (independent failures only)
repair window 1 day(s):
  3x replication  overhead 3.00x  nines/year 10.2
  RS(6,3)         overhead 1.50x  nines/year 12.4
  RS(10,4)        overhead 1.40x  nines/year 15.4
  RS(17,3)        overhead 1.18x  nines/year 10.8
repair window 7 day(s):
  3x replication  overhead 3.00x  nines/year  8.5
  RS(10,4)        overhead 1.40x  nines/year 12.1
2) 5,000 MB upload over a flaky link (each MB drops with p=0.0002)
single PUT, restart on drop : avg   8617 MB sent, worst  39014 MB
multipart, 50 x 100 MB parts: avg   5052 MB sent, worst   5290 MB
3) Presigned URL: HMAC over method, key and expiry
same URL, 10 s later      : 200 OK
key changed to u43        : 403 SignatureDoesNotMatch
method changed to PUT     : 403 SignatureDoesNotMatch
same URL, 301 s later     : 403 Request has expired
4) Lifecycle tiering: 100 TB new data per month for 24 months
all in hot tier                  month-24 bill $   55200  2-year total $   690000
hot 30d -> IA -> archive at 90d  month-24 bill $   12360  2-year total $   194610
10M x 16 KB objects moved to IA: real 160 GB, billed 1280 GB (128 KB minimum)
  hot cost $3.68/month vs IA cost $16.00/month
5) Files in a DB column vs object store + metadata row
restore DB with blobs inside :   4.2 hours
restore DB with metadata only:   3.3 minutes
done`,
    observe: [
      'With the same independent-failure model, **RS(10,4)** stores 1.4x raw and scores more nines than **3x replication** at 3.0x. RS(17,3) is cheapest (1.18x) but only survives 3 losses, so its nines are close to replication.',
      'A 7-day repair window costs about 2 to 3 nines for every scheme: repair speed matters as much as the code. Real systems lose more nines to correlated failures and software bugs, which this model ignores.',
      'On a link that drops now and then, a single 5 GB PUT that restarts from zero sends about 8.6 GB on average and up to 39 GB in the worst trial; multipart sends about 5.05 GB because only failed parts are resent.',
      'A presigned URL is just an HMAC over the request details plus an expiry: changing the key or the method breaks the signature; waiting past the expiry is rejected even with a valid signature.',
      'Tiering cuts the 2-year bill from about $690k to $195k in this model, but moving 16 KB objects to IA bills them as 128 KB and costs more than leaving them hot.',
    ],
    tryNext: [
      'Set `AFR = 0.05` and see which scheme falls below 10 nines first.',
      'Change the multipart part size from 100 MB to 10 MB (and 50 parts to 500) and watch the average approach exactly 5,000 MB.',
      'In section 3, sign with a different `SECRET` and confirm every URL is rejected: rotating the key revokes all URLs.',
      'Change the lifecycle to keep data hot for 3 months and compare the 2-year total.',
    ],
  },
  math: {
    question:
      'A photo app receives 5 million uploads per day. Size the object store for 3 years: stored bytes, raw disk for erasure coding vs replication, peak write request rate, and the monthly storage bill if everything stayed hot.',
    assumptions: [
      'Average original photo 3 MB; thumbnails and resized renditions add 20% (assumption).',
      'Each upload writes 4 objects: the original plus 3 renditions.',
      'Peak traffic is 3x the daily average (typical for consumer apps; check your curve).',
      'No deletes for 3 years (worst case for storage).',
      'Illustrative hot-tier price $0.023 per GB-month (assumption; check current pricing).',
      'Self-hosted comparison uses RS(6,3) at 1.5x raw vs 3x replication.',
    ],
    steps: [
      { say: 'New bytes per day (MB to TB: divide by 1e6)', expr: '5e6 * 3 * 1.2 / 1e6', value: 18, unit: 'TB/day' },
      { say: 'Stored after 3 years', expr: 's1 * 365 * 3', value: 19710, unit: 'TB' },
      { say: 'Raw disk with RS(6,3) at 1.5x', expr: 's2 * 1.5', value: 29565, unit: 'TB' },
      { say: 'Raw disk with 3x replication', expr: 's2 * 3', value: 59130, unit: 'TB' },
      { say: 'Average uploads per second', expr: '5e6 / 86400', value: 57.87, unit: 'uploads/s' },
      { say: 'Peak PUT requests (3x peak, 4 objects per upload)', expr: 's5 * 3 * 4', value: 694.4, unit: 'PUT/s' },
      { say: 'Share of one prefix partition at 3,500 writes/s', expr: 's6 / 3500', value: 0.198, unit: 'partitions' },
      { say: 'Monthly hot-tier bill at year 3 (TB to GB x 1000)', expr: 's2 * 1000 * 0.023', value: 453330, unit: 'USD/month' },
    ],
    answer:
      'About **20 PB** stored after 3 years (**~30 PB raw** with RS(6,3) vs **~59 PB** with 3x replication if self-hosted). Peak writes are only **~700 PUT/s**, well within one prefix partition, so the design problem is cost, not request rate: a lifecycle rule to infrequent and archive tiers for photos older than 30–90 days matters far more than key spreading.',
    sanity:
      '18 TB/day is about 208 MB/s of sustained ingest (18e6 MB / 86,400 s), which a handful of upload front ends handle. A ~$450k monthly hot bill for 20 PB is the signal to tier: at an illustrative archive price of $0.0036 the same bytes would cost roughly $71k.',
  },
  practice: [
    {
      q: 'Mobile users upload 2 GB videos over flaky networks and uploads often restart from zero. Best fix?',
      options: [
        'Raise the API timeout',
        'Proxy through more app servers',
        'Multipart upload with presigned part URLs and resume',
        'Store videos in the database',
      ],
      answer: 2,
      why: 'Multipart lets the client resend only failed parts and resume after a drop; presigned part URLs keep the bytes off your servers.',
    },
    {
      q: 'You self-host 5 PB of warm media and want to cut raw disk while surviving 3 simultaneous drive losses. Pick:',
      options: ['RS(6,3) erasure coding across failure domains', '3x replication', '2x replication', 'RAID 0 on each server'],
      answer: 0,
      why: 'RS(6,3) survives any 3 lost fragments at 1.5x raw. 3x replication survives only 2 losses at 3.0x; 2x survives 1.',
    },
    {
      q: 'A script deleted 2 million objects under `invoices/` an hour ago. Which setting, if enabled beforehand, makes this a quick undo?',
      options: ['Lifecycle expiry', 'Versioning (delete markers can be removed)', 'Intelligent-Tiering', 'Byte-range GETs'],
      answer: 1,
      why: 'With versioning, a delete adds a delete marker; removing markers restores the previous versions. Object Lock would also have blocked deletion of locked versions.',
    },
    {
      q: 'A web tier stores user uploads on an NFS mount. During an NFS server patch, every web server hangs. The durable fix is:',
      options: [
        'Soft-mount NFS with short timeouts',
        'Add a second NFS server',
        'More web servers',
        'Move uploads to an object store with presigned URLs and serve via CDN',
      ],
      answer: 3,
      why: 'Soft mounts trade hangs for I/O errors and possible corruption; a second NFS server still couples the tier to a file server. An object store takes files off the synchronous path.',
    },
    {
      q: 'Your bill rose after a lifecycle rule moved 50 million 8 KB thumbnails to Standard-IA. Why?',
      options: ['IA bills objects under 128 KB as 128 KB', 'IA is always more expensive', 'Thumbnails were replicated', 'Lifecycle rules double storage'],
      answer: 0,
      why: 'Each 8 KB object is billed as 128 KB in IA (16x), plus transition requests. Keep small objects hot or bundle them first.',
    },
  ],
  rapidFire: [
    {
      q: 'Object store vs block storage vs file storage?',
      a: 'Object: HTTP API, whole-object PUT/GET, flat keys, near-unlimited scale. Block (EBS): a raw disk for one machine, for databases. File (NFS/EFS): shared POSIX directory with rename, append and locks, at the cost of a shared server in the path.',
    },
    {
      q: 'Durability vs availability?',
      a: 'Durability is not losing bytes over a year (designed for 11 nines on S3 Standard). Availability is being able to read them right now (S3 Standard is designed for 99.99%). A regional outage hurts availability, not durability.',
    },
    {
      q: 'Why can you not append to an object?',
      a: 'Objects are immutable units in the index; a write replaces the whole object. Append-heavy workloads should buffer in a stream or file and write batched objects.',
    },
    {
      q: 'How do you make object processing idempotent?',
      a: 'Key the work by `(bucket, key, version or ETag)`, record completion in a table with a unique constraint, and skip repeats; run a reconciler for missed events.',
    },
    {
      q: 'When is a blob in the database acceptable?',
      a: 'A few small files (roughly under 256 KB to 1 MB), low volume, and a real need for one transaction with the row. Otherwise store a key and metadata row and keep bytes in the object store.',
    },
  ],
  scenarios: [
    {
      prompt: 'Design file attachments for a chat app: users send images and documents up to 100 MB, and recipients download them.',
      level: 'SDE-2',
      clarify: [
        'Expected uploads per day and average size; share of images vs documents?',
        'Who may download: only chat members? Do links need to expire?',
        'Retention policy and deletion on request (privacy)?',
      ],
      estimate: [
        'Assume 2M attachments/day at 1.5 MB average ≈ 3 TB/day, ~1 PB/year before tiering.',
        'Peak ~70 uploads/s and ~700 downloads/s, small for an object store; CDN absorbs repeat image views.',
      ],
      design: [
        'API checks membership, creates `attachments` row (`pending`) and returns a presigned PUT (or multipart part URLs over 16 MB).',
        'Bucket event → queue → worker validates type and checksum, makes previews, scans, sets `ready`.',
        'Downloads: API checks membership and returns a short-lived presigned GET or signed CDN URL; keys are random ids, not file names.',
        'Lifecycle: abort incomplete uploads after 7 days, move objects older than 90 days to infrequent access, honour deletes by removing row and object.',
      ],
      failures: [
        'Duplicate or late events: idempotent worker keyed by key + ETag, plus a reconciler for rows stuck in `pending`.',
        'Leaked download link: expiry in minutes and no long-lived public URLs.',
      ],
      tradeoffs: [
        'Presigned uploads mean scanning happens after storage, so files stay in a quarantine prefix until scanned.',
        'Tiering saves cost but old attachments open slightly slower if moved to archive; keep instant-access tiers only.',
      ],
      signal: 'Keeps bytes off the app tier, separates metadata from bytes, treats events as at-least-once and plans lifecycle and security from the start.',
    },
    {
      prompt:
        'A 10-year-old SaaS stores 3 TB of customer files in a Postgres `bytea` column and serves thumbnails from an NFS share. Plan the migration to object storage with no downtime.',
      level: 'SDE-3',
      clarify: [
        'Restore-time objective today vs target; current backup and restore duration?',
        'Which code paths read the blob column and the NFS paths (inventory first)?',
        'Any legal holds or retention rules on these files?',
      ],
      estimate: [
        'Copying 3 TB at a throttled 100 MB/s ≈ 8.3 hours; run in batches off-peak (approximation).',
        'Database shrinks from ~3 TB to tens of GB, so restore time drops from hours to minutes (see the lab).',
      ],
      design: [
        'Add `object_key`, `sha256`, `size` columns; new writes go to the object store first, then set the key (dual-path read: key if present, else blob).',
        'Backfill job copies old blobs in id order, verifies checksum, sets `object_key`; idempotent and resumable by last id.',
        'Thumbnails: copy the NFS tree to the bucket, switch reads to CDN URLs, then unmount NFS from web servers.',
        'After verification and a soak period, null out the blob column in batches and `VACUUM` / repack to reclaim space; keep versioning on the bucket.',
      ],
      failures: [
        'Backfill floods WAL and replicas: throttle batches and watch replica lag.',
        'Row says migrated but object missing: verify with HEAD + checksum before clearing the blob.',
      ],
      tradeoffs: [
        'Dual-path reads add temporary code complexity for a safe, reversible migration.',
        'Bucket versioning and replication replace the old "it is in the DB backup" safety net and must be set up first.',
      ],
      diagram: {
        title: 'Strangle the blob column',
        alt: 'New uploads go straight to the object store. A backfill job copies old blobs to the store and records keys. Reads prefer the key and fall back to the blob until the column is emptied.',
        art: `
 new upload --> object store --> row.object_key
 backfill: SELECT id, blob ... --> PUT + verify sha256
                                   --> row.object_key
 read: object_key ? presigned GET : legacy blob
 last: null blobs in batches, repack, unmount NFS
`,
      },
      signal: 'Treats the move as a reversible, verified migration with throttling and a fallback read path, and links it to a measurable goal (restore time).',
    },
  ],
  sources: [
    { title: 'Amazon S3 multipart upload limits', url: 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/qfacts.html' },
    { title: 'Amazon S3: sharing objects with presigned URLs', url: 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html' },
    { title: 'Amazon S3 storage classes (minimum size and duration)', url: 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/storage-class-intro.html' },
    { title: 'Amazon S3 Intelligent-Tiering', url: 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/intelligent-tiering-overview.html' },
    {
      title: 'Amazon S3: restoring archived objects (retrieval times)',
      url: 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/restoring-objects-retrieval-options.html',
    },
    { title: 'Amazon S3 Replication Time Control', url: 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/replication-time-control.html' },
    { title: 'Amazon S3 Object Lock', url: 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html' },
    { title: 'Amazon S3 performance (requests per prefix)', url: 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/optimizing-performance.html' },
    { title: 'Amazon S3 event notifications (at-least-once)', url: 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/EventNotifications.html' },
    { title: 'Amazon S3: checking object integrity (checksums)', url: 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/checking-object-integrity.html' },
    { title: 'MinIO erasure coding', url: 'https://min.io/docs/minio/linux/operations/concepts/erasure-coding.html' },
    { title: 'Ceph erasure code', url: 'https://docs.ceph.com/en/latest/rados/operations/erasure-code/' },
    { title: 'Cloudflare R2 pricing', url: 'https://developers.cloudflare.com/r2/pricing/' },
    { title: 'Google Cloud Storage classes', url: 'https://cloud.google.com/storage/docs/storage-classes' },
    { title: 'AWS CLI S3 configuration (multipart_threshold)', url: 'https://docs.aws.amazon.com/cli/latest/topic/s3-config.html' },
  ],
};

export default c;
