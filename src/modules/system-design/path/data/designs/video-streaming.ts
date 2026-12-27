import type { DesignProblem } from '../../types';

const d: DesignProblem = {
  id: 'video-streaming',
  title: 'Video streaming',
  level: 'SDE-2',
  prompt:
    'Design a video platform like YouTube. Creators upload videos, the system processes them, and viewers on phones, TVs and laptops watch them smoothly, even on slow networks. Focus on the upload pipeline and playback.',
  clarify: [
    'How many daily viewers and uploads per day, and how long is an average video?',
    'Which devices must play the video (iOS needs HLS), and do we need 4K or live streaming?',
    'How fast must a new upload become watchable: seconds, minutes or hours?',
    'Do view counts need to be exact and real-time, or is "roughly right within a minute" fine?',
    'Is DRM or private/unlisted sharing in scope?',
  ],
  ref: {
    requirements: [
      {
        text: 'Functional: upload a video, process it into streamable formats, watch with adaptive quality, see title, thumbnail and view count.',
        why: 'Without a clear scope you spend the interview on search, comments or recommendations, which are separate systems.',
        kw: ['upload', 'watch', 'playback', 'view count'],
      },
      {
        text: 'Playback start under about 2 s at p95, rebuffering under about 1% of watch time, playback availability 99.99%.',
        why: 'Startup time and rebuffering are what viewers feel; these targets justify the CDN, short segments and adaptive bitrate.',
        kw: ['startup', 'rebuffer', 'latency', 'availability'],
      },
      {
        text: 'Uploads are durable once acknowledged; a typical 10-minute video is watchable within a few minutes of upload finishing.',
        why: 'A processing-time target drives parallel chunked transcoding; durability means the raw file is safe before you say "done".',
        kw: ['durable', 'processing time', 'minutes'],
      },
      {
        text: 'Read-heavy and bandwidth-bound: views outnumber uploads by thousands to one, so the design optimises egress, not writes.',
        why: 'Calling out the read/write skew tells the interviewer you know where the cost and the risk really are.',
        kw: ['read-heavy', 'bandwidth', 'egress'],
      },
    ],
    estimates: [
      {
        text: 'Assume 200M daily viewers x 5 views = 1B views/day, about 11.6k view starts/s on average and about 35k/s at a 3x peak.',
        why: 'QPS on the metadata path sizes the API tier and cache; it is small compared to the video bytes.',
        kw: ['1b views', '11k', 'qps', 'views per second'],
      },
      {
        text: 'Concurrency: 1B views x 10 min = 6e11 viewer-seconds/day, about 6.9M concurrent viewers; at about 3 Mbps that is roughly 21 Tbps.',
        why: 'Tens of Tbps is far beyond any origin; this number alone proves a CDN must serve almost all bytes.',
        kw: ['tbps', 'concurrent', 'mbps', 'bandwidth'],
      },
      {
        text: 'Uploads: 500k/day is about 6/s; at about 1 GB raw each that is 500 TB/day raw, plus about 250 TB/day for all renditions.',
        why: 'Hundreds of TB per day means object storage with lifecycle rules (move raw files to cold storage), not a database or file server.',
        kw: ['500 tb', 'storage', 'per day', 'uploads per second'],
      },
      {
        text: 'Yearly growth is roughly 90 PB of renditions, so the long tail of rarely watched videos dominates storage cost.',
        why: 'Seeing the long tail motivates cold tiers or on-demand transcoding for videos that almost nobody watches.',
        kw: ['pb', 'per year', 'long tail', 'cold storage'],
      },
    ],
    api: [
      {
        text: '`POST /v1/uploads {title, sizeBytes, contentType}` with an `Idempotency-Key` returns `videoId` and presigned multipart upload URLs.',
        why: 'Presigned URLs let the client send gigabytes straight to object storage; the idempotency key stops a retry from creating two videos.',
        kw: ['presigned', 'post /v1/uploads', 'idempotency', 'multipart'],
      },
      {
        text: '`POST /v1/uploads/{videoId}/complete {parts: [etag]}` finalises the multipart upload and sets status to `processing`.',
        why: 'An explicit complete step (or the object-created event) is how the pipeline knows the full file has arrived.',
        kw: ['complete', 'etag', 'processing', 'finalize'],
      },
      {
        text: '`GET /v1/videos/{id}` returns metadata, status and a signed CDN URL to the master manifest `master.m3u8` (or `.mpd`).',
        why: 'Playback goes to the CDN, not the API; the API only hands out metadata and a short-lived signed URL.',
        kw: ['get /v1/videos', 'manifest', 'm3u8', 'signed url'],
      },
      {
        text: '`POST /v1/videos/{id}/views {sessionId, watchedSec}` returns `202 Accepted`; views are batched and counted asynchronously.',
        why: 'A synchronous counter update per view creates a hot row on popular videos; 202 signals the count is eventually updated.',
        kw: ['views', '202', 'async', 'heartbeat'],
      },
    ],
    data: [
      {
        text: '`videos(video_id PK, owner_id, title, status, duration_s, created_at)` in a sharded SQL or wide-column store, keyed by `video_id`.',
        why: 'Metadata is small and read through a cache; sharding by `video_id` spreads load evenly across nodes.',
        kw: ['videos table', 'video_id', 'metadata', 'status'],
      },
      {
        text: 'Object keys like `raw/{videoId}` and `hls/{videoId}/{rendition}/seg_{n}.m4s` plus per-rendition and master manifests.',
        why: 'Deterministic keys make transcoding retries idempotent and let the CDN cache each segment as its own small object.',
        kw: ['object store', 's3', 'segments', 'bucket'],
      },
      {
        text: '`transcode_tasks(video_id, task_id, rendition, chunk, state, attempts)` tracks the processing DAG for retries and progress.',
        why: 'Without task state you cannot resume a half-finished job after a worker crash or show "processing 60%".',
        kw: ['job', 'task', 'dag', 'attempts'],
      },
      {
        text: 'View events go to a stream; a job sums them per video per minute into a counter store; the page shows the rolled-up count.',
        why: 'Pre-aggregating turns millions of tiny writes into a few counter updates per video per minute.',
        kw: ['counter', 'stream', 'kafka', 'aggregate'],
      },
    ],
    hld: [
      {
        text: 'Upload path: client gets presigned URL from the upload service, PUTs parts to object storage, and the object-created event lands on a queue.',
        why: 'Keeping gigabytes off the API servers lets them stay small and stateless.',
        kw: ['upload service', 'queue', 'object created', 'presigned'],
      },
      {
        text: 'Processing path: an orchestrator builds a DAG (probe, split, encode per rendition, package, thumbnails) run by a worker pool.',
        why: 'Modelling the work as a DAG lets independent steps run in parallel and failed steps retry alone.',
        kw: ['orchestrator', 'dag', 'workers', 'transcode'],
      },
      {
        text: 'Playback path: player fetches metadata from the API, then manifests and segments from CDN edges, which miss to an origin shield, then storage.',
        why: 'The origin shield collapses many edge misses into one origin fetch, which protects the bucket on a viral spike.',
        kw: ['cdn', 'origin shield', 'edge', 'playback'],
      },
      {
        text: 'Metadata service with a read-through cache serves video pages; view events flow through a stream to a counting job.',
        why: 'Separating hot metadata reads from slow analytics writes keeps page loads fast.',
        kw: ['metadata service', 'cache', 'view events'],
      },
    ],
    deep: [
      {
        text: 'Split the source at keyframes into about 10 s chunks, encode chunks in parallel for each rung of the ladder (240p to 1080p), then stitch.',
        why: 'Encoding a 1-hour video serially can take hours; chunked parallel encoding brings it down to minutes.',
        kw: ['chunk', 'parallel', 'ladder', 'keyframe', 'split'],
      },
      {
        text: 'Package into HLS/DASH: 2–6 s segments, a playlist per rendition and a master playlist listing each variant with its `BANDWIDTH`.',
        why: 'Segments are what make HTTP caching and quality switching possible; one big MP4 cannot adapt mid-stream.',
        kw: ['hls', 'dash', 'segments', 'manifest', 'playlist'],
      },
      {
        text: 'Adaptive bitrate: the player measures throughput and buffer level and picks the next segment\'s rendition; keyframes align across renditions.',
        why: 'ABR is how playback survives a weak network; unaligned keyframes cause glitches at every switch.',
        kw: ['adaptive bitrate', 'abr', 'buffer', 'switch'],
      },
      {
        text: 'CDN: popular videos sit at the edge with long TTLs (segments never change); pre-warm big launches; sign URLs with short expiry.',
        why: 'Immutable segments are perfect cache objects; the cache hit ratio decides both cost and startup time.',
        kw: ['cache hit', 'ttl', 'pre-warm', 'signed'],
      },
    ],
    tradeoffs: [
      {
        text: 'Segment length: 2 s gives fast startup and switching but many more requests and slightly worse compression than 6 s.',
        why: 'There is no free choice here; naming both sides shows you understand what the player and CDN pay for.',
        kw: ['segment length', 'segment duration', '2 s', '6 s'],
      },
      {
        text: 'Full ladder at upload costs storage for videos nobody watches; on-demand transcoding for the long tail saves storage but slows first views.',
        why: 'Most views go to a small share of videos, so per-tier policy beats one rule for all.',
        kw: ['on-demand', 'just in time', 'long tail', 'storage cost'],
      },
      {
        text: 'HLS is required for Apple devices; using CMAF fMP4 segments lets HLS and DASH share one set of files instead of two.',
        why: 'Storing two copies of every segment doubles storage and halves cache efficiency.',
        kw: ['cmaf', 'hls vs dash', 'fmp4'],
      },
      {
        text: 'View counts are approximate and delayed by about a minute in exchange for no hot rows and cheap writes.',
        why: 'Exact real-time counts would need a strongly consistent counter per video, which hot videos would overload.',
        kw: ['approximate', 'eventual', 'delayed count'],
      },
    ],
    failures: [
      {
        text: 'Worker crash mid-task: queue visibility timeout redelivers it; deterministic output keys make the retry safe; after N attempts send it to a DLQ.',
        why: 'Without idempotent outputs and a DLQ, one bad file either loops forever or leaves half-written renditions.',
        kw: ['retry', 'dlq', 'visibility timeout', 'crash'],
      },
      {
        text: 'Corrupt or unsupported upload: the probe step rejects it early, marks the video `failed` and notifies the creator.',
        why: 'Failing fast saves compute and gives the creator a clear message instead of a stuck "processing" state.',
        kw: ['corrupt', 'probe', 'failed', 'validate'],
      },
      {
        text: 'Interrupted upload: multipart parts are resumable; a bucket lifecycle rule aborts incomplete uploads after a few days.',
        why: 'Re-sending a 1 GB file on a flaky phone link is painful; orphaned parts quietly cost money.',
        kw: ['resumable', 'multipart', 'lifecycle', 'interrupted'],
      },
      {
        text: 'CDN region outage or cache purge: DNS or multi-CDN failover; origin shield and request collapsing stop a miss storm on storage.',
        why: 'A cold cache at tens of Tbps would flatten the origin; you must plan for it, not hope.',
        kw: ['multi-cdn', 'failover', 'miss storm', 'outage'],
      },
    ],
  },
  diagram: {
    type: 'layers',
    title: 'Video upload and playback',
    layers: [
      { name: 'Clients', items: ['Uploader app (presigned PUT)', 'Player with ABR (HLS/DASH)'], tone: 'accent' },
      { name: 'Edge and API', items: ['CDN edges + origin shield', 'API gateway', 'Upload and metadata service'], tone: 'info' },
      {
        name: 'Processing pipeline',
        items: ['Object-created event queue', 'Transcode DAG orchestrator', 'Encoder workers (per chunk)', 'Packager: HLS/DASH + manifests'],
        tone: 'violet',
      },
      {
        name: 'Storage',
        items: ['Raw video bucket', 'Segments + manifests bucket', 'Metadata DB + cache', 'View events stream to counters'],
        tone: 'neutral',
      },
    ],
    caption: 'Bytes go client to storage on upload and storage to CDN to client on playback; the API only moves metadata.',
  },
  narration: [
    {
      say: 'A creator asks the upload service for a presigned URL, then sends the file in parts straight to the raw video bucket. The API never touches the gigabytes.',
      focus: ['Clients', 'Edge and API', 'Storage'],
    },
    {
      say: 'When the upload completes, the bucket emits an object-created event onto a queue. The orchestrator picks it up and builds a DAG: probe, split at keyframes, encode, package.',
      focus: ['Storage', 'Processing pipeline'],
    },
    {
      say: 'Encoder workers encode each 10-second chunk for every rung of the ladder in parallel. The packager writes segments and manifests, and the metadata row flips to ready.',
      focus: ['Processing pipeline', 'Storage'],
    },
    {
      say: 'A viewer opens the video. The API returns metadata and a signed manifest URL. Manifests and segments come from a CDN edge; misses go through the origin shield to the bucket.',
      focus: ['Clients', 'Edge and API'],
    },
    {
      say: 'The player measures throughput and buffer, then picks the next segment from the right rendition. A slow network drops to 360p instead of stalling.',
      focus: ['Clients'],
    },
    {
      say: 'Playback heartbeats go to the view events stream. A job sums them per minute into counters, so the page shows a count that is about a minute behind.',
      focus: ['Storage', 'Edge and API'],
    },
  ],
  decisions: [
    {
      decision: 'Upload directly to object storage with presigned multipart URLs.',
      gain: 'API servers stay small and stateless; uploads are resumable per part and scale with the storage service.',
      lose: 'Less control during transfer; you need the complete call or an event to know the file has arrived, and must validate it afterwards.',
      wrongWhen: 'Files are tiny (a few KB) or policy demands inline scanning before anything is stored.',
    },
    {
      decision: 'Transcode the full bitrate ladder into 4–6 s HLS/DASH segments at upload time.',
      gain: 'Every video plays instantly at every quality from cache-friendly immutable files.',
      lose: 'Compute and storage are spent on long-tail videos that may never be watched.',
      wrongWhen: 'Most uploads get almost no views; then transcode a low rung first and the rest on demand.',
    },
    {
      decision: 'Count views asynchronously through a stream with per-minute aggregation.',
      gain: 'No hot rows; writes scale with the stream; abuse filtering can run before counting.',
      lose: 'Counts lag by about a minute and are approximate during failures.',
      wrongWhen: 'Counts drive billing or payouts; then you need an exactly-once, auditable pipeline.',
    },
  ],
  pitfalls: [
    'Serving whole MP4 files from app servers instead of short segments through a CDN, which kills both adaptive quality and cost.',
    'Transcoding a whole video on one machine in sequence, so a 1-hour upload takes hours to become watchable.',
    'Incrementing a view counter column synchronously on every view, creating a hot row on viral videos.',
    'Forgetting to align keyframes across renditions, so quality switches cause visible glitches.',
  ],
  followUps: {
    rapid: [
      {
        q: 'A viewer jumps to minute 40. How does the player find the right bytes without downloading everything before it?',
        a: 'The media playlist lists every segment with its duration, so the player adds durations to find the segment index and fetches that one URL. Because each segment starts on a keyframe, decoding can begin right there.',
      },
      {
        q: 'If every playback URL is signed per viewer, how do you stop each viewer from getting their own cache entry?',
        a: 'Authorise with a signed cookie or a token scoped to the `hls/{videoId}/` prefix, and configure the CDN to validate the token but leave it out of the cache key. All viewers then share one cached copy of each segment.',
      },
      {
        q: 'Back-of-envelope: what byte hit ratio must the CDN reach to keep origin egress under 1 Tbps?',
        a: 'Total egress is about 21 Tbps, so misses may be at most 1/21, about 4.8% of bytes. The CDN needs a byte hit ratio of roughly 95% or better, counting the origin shield as part of the cache.',
      },
      {
        q: 'Which rendition does the player request first, before it has measured any throughput?',
        a: 'It starts on a conservative low or middle rung, or on the bandwidth it saw last session, then steps up after timing the first few segment downloads. A slightly soft first few seconds is the price of meeting the 2 s startup target.',
      },
      {
        q: 'How do you stop bots or replay loops from inflating view counts?',
        a: 'Count a view only after a minimum watch time, dedupe by `sessionId` within a window, and apply per-IP and per-account rate checks in the stream job before aggregation. Because counting is async, suspicious events can be dropped before they ever reach the public number.',
      },
    ],
    scenarios: [
      {
        q: 'A channel with 50M subscribers publishes a video and 2M people press play within the first minute. What breaks first, and how do you protect it?',
        a: 'Two things get hot: cold segments at every edge, and one metadata key taking about 33k reads/s (2M / 60 s). Pre-warm the manifests and first segments of every rendition on the shield and the big edges at publish time, rely on request collapsing so each PoP fetches an object once, and serve the hot metadata from a local in-process cache with a 1–5 s TTL or a key copied across several cache shards. Watch origin requests/s, shield hit ratio, per-shard cache CPU and p95 startup time.',
      },
      {
        q: 'An encoder fleet outage leaves a 6-hour upload backlog and creators see "processing" for hours. How do you recover?',
        a: 'At about 5.8 uploads/s, 6 hours is roughly 125k queued videos, so draining them in arrival order with the full ladder keeps everyone waiting. Encode one low rung (for example 360p) first for every queued video so each becomes watchable quickly, prioritise by age and channel size, and burst extra workers; deterministic output keys keep any retried chunk safe. Track age of the oldest queued task, time-to-first-playable and per-rendition completion until the backlog clears.',
      },
    ],
  },
  kinds: ['object-store', 'cdn', 'queue', 'worker', 'db', 'cache', 'stream', 'api-gateway'],
  patterns: ['blob-storage', 'cdn', 'message-queues', 'caching'],
  read: [
    { title: 'HTTP Live Streaming (Apple)', url: 'https://developer.apple.com/streaming/', note: 'Official HLS overview, tools and authoring rules for adaptive streaming.', free: true },
    { title: 'RFC 8216: HTTP Live Streaming', url: 'https://datatracker.ietf.org/doc/html/rfc8216', note: 'The HLS spec: playlists, segments, variant streams and BANDWIDTH.', free: true },
    { title: 'Uploading objects with presigned URLs (Amazon S3)', url: 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/PresignedUrlUploadObject.html', note: 'How direct-to-storage uploads work and how long URLs stay valid.', free: true },
    { title: 'Using CloudFront Origin Shield', url: 'https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/origin-shield.html', note: 'Why an extra caching layer in front of the origin cuts origin load.', free: true },
  ],
};

export default d;
