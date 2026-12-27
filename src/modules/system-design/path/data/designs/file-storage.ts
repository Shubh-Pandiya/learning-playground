import type { DesignProblem } from '../../types';

const d: DesignProblem = {
  id: 'file-storage',
  title: 'File storage and sync',
  level: 'SDE-2',
  prompt:
    'Design a cloud file storage and sync service. Users upload files from any device, and changes sync automatically to their other devices and to people they share folders with. Old versions can be restored.',
  clarify: [
    'How many users and daily active users, and how much does each store?',
    'What is the maximum file size, and how often are files edited?',
    'Do we need sharing and shared folders, or only one user\'s devices?',
    'How should we handle two devices editing the same file offline?',
    'How long do we keep old versions and deleted files?',
  ],
  ref: {
    requirements: [
      {
        text: 'Functional: upload, download, delete, sync across devices, share folders, and restore earlier versions.',
        why: 'Sync and versioning are what separate this from plain object storage; leaving them out misses the problem.',
        kw: ['upload', 'sync', 'versions', 'share', 'download'],
      },
      {
        text: 'Non-functional: never lose or corrupt data, resume large uploads, sync a change to other devices within seconds to a minute.',
        why: 'Durability beats latency here; users forgive slow sync but not a lost file.',
        kw: ['durability', 'resumable', 'no data loss', 'consistency'],
      },
      {
        text: 'Metadata must be strongly consistent (one true version history per file); blob storage can be eventually consistent.',
        why: 'Splitting consistency needs by data type lets you use cheap object storage for the bulk of bytes.',
        kw: ['strong consistency', 'metadata', 'blob', 'eventual'],
      },
    ],
    estimates: [
      {
        text: '10M DAU × 2 uploads/day = 20M uploads/day, about 230/s average and about 460/s at peak.',
        why: 'Request rates are modest; bandwidth and storage are the real scale drivers.',
        kw: ['230', 'uploads per second', 'qps', '20m'],
      },
      {
        text: 'At about 500 KB per upload, that is roughly 115 MB/s (about 1 Gbps) in and about 10 TB of new data per day before dedup.',
        why: 'This shows why uploads must go straight to object storage, not through API servers.',
        kw: ['bandwidth', '115 mb/s', '10 tb', 'per day'],
      },
      {
        text: '50M users × about 1,000 files × about 500 bytes of metadata is roughly 25 TB, so the metadata DB must be sharded.',
        why: 'People forget metadata size; at this scale it does not fit one database.',
        kw: ['metadata size', '25 tb', 'shard', 'rows'],
      },
    ],
    api: [
      {
        text: '`POST /v1/uploads {path, size, chunk_hashes[]}` returns which chunks are missing, each with a presigned PUT URL.',
        why: 'Sending hashes first lets the server skip chunks it already has, which is how dedup and delta sync save bandwidth.',
        kw: ['presigned', 'chunk hashes', 'missing chunks', 'upload session'],
      },
      {
        text: '`POST /v1/files/commit {upload_id, base_version}` returns the new version, or 409 if `base_version` is stale.',
        why: 'The base version is optimistic concurrency; without it, the last writer silently overwrites another device\'s edit.',
        kw: ['commit', 'base_version', '409', 'conflict'],
      },
      {
        text: '`GET /v1/changes?cursor=…` returns ordered changes since the cursor; a long poll or socket says "something changed".',
        why: 'A cursor over a change log lets any device catch up exactly, even after weeks offline.',
        kw: ['changes', 'cursor', 'long poll', 'delta'],
      },
      {
        text: '`GET /v1/files/{id}?version=N` returns the chunk list with presigned GET URLs.',
        why: 'Downloads go straight from object storage or a CDN, keeping API servers light.',
        kw: ['download', 'version', 'presigned get'],
      },
    ],
    data: [
      {
        text: 'SQL metadata sharded by `namespace_id` (user or shared folder): `files`, `file_versions (file_id, version, chunk_list)`, `devices`.',
        why: 'Commits need transactions on a file and its versions; sharding by namespace keeps those in one shard.',
        kw: ['metadata db', 'sql', 'namespace', 'file_versions', 'sharded'],
      },
      {
        text: 'Change journal per namespace: `(namespace_id, seq) → file_id, op, version`, append-only.',
        why: 'Sync is "give me everything after seq N"; an ordered journal answers that cheaply.',
        kw: ['journal', 'change log', 'seq', 'append-only'],
      },
      {
        text: 'Chunks in object storage keyed by content hash (SHA-256), immutable, with a reference count or GC index.',
        why: 'Content-addressed keys make dedup free and make chunks safe to cache forever.',
        kw: ['object store', 'sha-256', 'content hash', 's3', 'immutable'],
      },
    ],
    hld: [
      {
        text: 'Client sync agent watches folders, splits files into about 4 MB chunks, hashes them, and keeps a local index.',
        why: 'Most of the clever work happens on the client; a design with a dumb client cannot do delta sync.',
        kw: ['sync client', 'watcher', 'chunk', '4 mb', 'local index'],
      },
      {
        text: 'Upload path: hashes → metadata service → presigned URLs → client PUTs missing chunks to object storage → commit.',
        why: 'Blocks first, metadata last means metadata never points to missing data.',
        kw: ['upload flow', 'commit', 'presigned', 'blocks first'],
      },
      {
        text: 'Notification service holds long polls per device; on commit it signals other devices, which pull changes and download chunks.',
        why: 'Pushing a small signal and letting clients pull keeps the notifier simple and stateless about content.',
        kw: ['notification', 'long poll', 'pull changes', 'signal'],
      },
    ],
    deep: [
      {
        text: 'Chunking: fixed 4 MB chunks are simple; content-defined chunking (rolling hash) keeps chunks stable when bytes are inserted.',
        why: 'With fixed chunks, inserting one byte at the start shifts every chunk and forces a full re-upload.',
        kw: ['content-defined chunking', 'rolling hash', 'fixed size', 'delta'],
      },
      {
        text: 'Conflicts: commit with `base_version`; on 409 the client keeps both, saving a "conflicted copy" for the user to resolve.',
        why: 'Auto-merging arbitrary binary files is not possible; losing one edit silently is the worst outcome.',
        kw: ['conflict', 'conflicted copy', 'optimistic', 'version'],
      },
      {
        text: 'Versioning keeps old chunk lists; garbage collection deletes chunks no version references, after a grace period.',
        why: 'Deleting chunks too eagerly races with in-flight uploads that are about to reference them.',
        kw: ['versioning', 'garbage collection', 'gc', 'reference count'],
      },
    ],
    tradeoffs: [
      {
        text: 'Cross-user dedup saves storage but leaks whether a file exists elsewhere; per-user dedup is safer but stores more.',
        why: 'Dedup has a privacy side channel that interviewers like to probe.',
        kw: ['dedup', 'cross-user', 'privacy', 'per-user'],
      },
      {
        text: 'Smaller chunks dedup better and resume faster but add metadata rows and requests; larger chunks do the opposite.',
        why: 'Chunk size is a tunable trade-off, not a magic number.',
        kw: ['chunk size', 'metadata overhead', 'trade-off'],
      },
      {
        text: 'Long poll or WebSocket notifications give fast sync but hold connections; periodic polling is simpler but slower and wasteful.',
        why: 'Millions of idle devices polling every few seconds is mostly wasted work.',
        kw: ['long poll', 'polling', 'websocket', 'push'],
      },
    ],
    failures: [
      {
        text: 'Interrupted upload: chunks are independent, so the client retries only missing ones; commit is idempotent by `upload_id`.',
        why: 'Restarting a 5 GB upload from zero on a flaky network means it may never finish.',
        kw: ['resume', 'retry', 'interrupted', 'idempotent'],
      },
      {
        text: 'Chunks uploaded but commit never happens: they become orphans, cleaned by GC after a grace period.',
        why: 'Without GC, failed uploads slowly leak storage cost.',
        kw: ['orphan', 'gc', 'cleanup', 'failed commit'],
      },
      {
        text: 'Corruption: verify each chunk\'s hash on upload and on download; object storage replicates across zones.',
        why: 'Silent corruption spreads to every synced device unless hashes are checked end to end.',
        kw: ['corruption', 'checksum', 'verify hash', 'replication'],
      },
      {
        text: 'Lost notification: clients also poll changes every few minutes, so a missed signal only delays sync.',
        why: 'Treating notifications as hints with a polling fallback avoids devices that never sync.',
        kw: ['missed notification', 'fallback poll', 'hint'],
      },
    ],
  },
  diagram: {
    type: 'layers',
    title: 'File storage and sync',
    layers: [
      { name: 'Client', items: ['Sync agent: watch, chunk, hash', 'Local index: file → chunks', 'Uploads chunks via presigned URL'], tone: 'neutral' },
      { name: 'API services', items: ['Load balancer', 'Metadata + commit service', 'Upload service: presigned URLs', 'Notification service (long poll)'], tone: 'accent' },
      { name: 'Metadata', items: ['SQL sharded by namespace', 'Change journal per namespace', 'Chunk reference index'], tone: 'info' },
      { name: 'Blob storage', items: ['Object store: chunks by hash', 'Cold tier for old versions', 'GC of unreferenced chunks'], tone: 'violet' },
    ],
    caption: 'Bytes go to object storage directly; metadata commits are small and transactional.',
  },
  narration: [
    { say: 'The sync agent sees a file change. It splits the file into chunks, hashes each one, and compares them with its local index.', focus: ['Client'] },
    { say: 'It sends the list of hashes to the metadata service. The service answers with only the chunks it does not have yet, each with a presigned upload URL.', focus: ['API services', 'Metadata'] },
    { say: 'The client uploads missing chunks straight to the object store. Chunks are keyed by hash, so identical chunks are stored once.', focus: ['Client', 'Blob storage'] },
    { say: 'The client commits with its base version. The service writes the new version and a journal entry in one transaction, or returns 409 on a conflict.', focus: ['API services', 'Metadata'] },
    { say: 'The notification service tells other devices that the namespace changed. They pull changes after their cursor and download only chunks they lack.', focus: ['API services', 'Client'] },
    { say: 'Old versions move to a cheaper cold tier, and garbage collection removes chunks no version references.', focus: ['Blob storage'] },
  ],
  decisions: [
    {
      decision: 'Split metadata (sharded SQL) from file bytes (object storage keyed by content hash).',
      gain: 'Transactional version history plus cheap, durable, deduplicated bulk storage.',
      lose: 'Two systems to keep in step, plus garbage collection for orphan chunks.',
      wrongWhen: 'Files are tiny and few, where storing them in one database is simpler.',
    },
    {
      decision: 'Use optimistic concurrency with a base version and keep both copies on conflict.',
      gain: 'No locks, offline edits work, and no edit is ever silently lost.',
      lose: 'Users sometimes see conflicted copies and must merge by hand.',
      wrongWhen: 'Real-time co-editing of documents, where operational transforms or CRDTs merge edits live.',
    },
  ],
  pitfalls: [
    'Uploading whole files through the API servers instead of chunked, presigned uploads to object storage.',
    'Writing metadata before the chunks exist, so a crash leaves files pointing at missing data.',
    'Last-writer-wins on conflicts, silently discarding one device\'s edit.',
    'Forgetting metadata scale and sync cursors, focusing only on blob storage.',
  ],
  followUps: {
    rapid: [
      {
        q: 'At commit time, how does the service know every referenced chunk really exists?',
        a: 'A chunk is marked present in the chunk index only after the object store confirms its PUT and the hash is verified. Commit checks every hash in the chunk list against that index and rejects with the missing list if any are absent, so metadata never points at missing bytes.',
      },
      {
        q: 'If the server skips chunks it already has, how could an attacker abuse that?',
        a: 'Anyone who learns a chunk hash could claim it and get the content attached to their account without ever owning the bytes. Limit the skip to chunks already in the same namespace; across users, make the client upload anyway and dedup on the server side afterwards, so a hash alone never grants access.',
      },
      {
        q: 'A user renames a folder containing 100k files. How expensive is that?',
        a: 'No bytes move because chunks are keyed by content. If rows store full paths, it means 100k row updates and journal entries; if files point to a `parent_id`, it is a single row update and one journal entry, which is why tree-shaped metadata is preferred.',
      },
      {
        q: 'A laptop comes back after six months and its cursor is older than the retained journal. What happens?',
        a: 'The server rejects the cursor with a reset error, and the client does a full listing of the namespace and diffs it against its local index by content hash. Unchanged files are not re-downloaded, so the cost is mostly metadata.',
      },
      {
        q: 'How large is the chunk list for a 40 GB file, and why does it matter?',
        a: 'At 4 MB chunks that is 10,000 chunks x 32-byte SHA-256 hashes, about 320 KB per version. Copying that per small edit bloats metadata, so store the list out of row or as a diff against the previous version.',
      },
    ],
    scenarios: [
      {
        q: 'A company shares one folder with 20,000 employees, each with 2 devices, and someone drops 1,000 files into it. What load does this create, and how do you keep it under control?',
        a: 'Notifying per file would mean 1,000 x 40,000 = 40M signals, and the namespace shard would then see a burst of change-list reads from 40,000 devices. Coalesce signals per namespace so each device gets one "changed" hint every few seconds, page and cache change-list responses by cursor range, and serve the immutable chunks from a CDN since they are keyed by hash. Watch the shard QPS, notification fan-out delay and CDN hit ratio; a namespace this large may need its own dedicated shard.',
      },
      {
        q: 'A user restores a 3-month-old version and the download fails with missing chunks. How could that happen, and how do you prevent it?',
        a: 'Most likely garbage collection deleted chunks that a retained version still referenced, for example because a retried, non-idempotent decrement drove a refcount to zero early. Make refcount changes idempotent per `(version_id, chunk)`, move "unreferenced" chunks to a soft-delete tier for about 30 days before hard delete, and run a periodic mark-and-sweep over version tables to cross-check the refcounts. Alert on any chunk-not-found error during download and on any drift between refcounts and the sweep.',
      },
    ],
  },
  kinds: ['lb', 'service', 'db', 'shard', 'object-store', 'pubsub', 'cache'],
  patterns: ['blob-storage', 'sharding', 'idempotency', 'pub-sub', 'cdn'],
  read: [
    {
      title: 'Streaming file synchronization (Dropbox)',
      url: 'https://dropbox.tech/infrastructure/streaming-file-synchronization',
      note: 'How block hashes and pipelined upload and download speed up sync.',
      free: true,
    },
    {
      title: 'Rewriting the heart of our sync engine (Dropbox)',
      url: 'https://dropbox.tech/infrastructure/rewriting-the-heart-of-our-sync-engine',
      note: 'Lessons on sync correctness, conflicts and testing.',
      free: true,
    },
    {
      title: 'Uploading objects with presigned URLs (Amazon S3)',
      url: 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/PresignedUrlUploadObject.html',
      note: 'Official docs for letting clients upload directly to object storage.',
      free: true,
    },
    {
      title: 'Multipart upload overview (Amazon S3)',
      url: 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html',
      note: 'Resumable, parallel uploads of large objects in parts.',
      free: true,
    },
  ],
};

export default d;
