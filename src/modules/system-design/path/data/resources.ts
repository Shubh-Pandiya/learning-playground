import type { Resource } from '../types';

/**
 * Curated, link-checked outside resources. Primary sources first. `free: false` means the full material is paid
 * (a book or subscription), even if parts are free to read. Nothing here is copied into the app.
 */
export const RESOURCES: Resource[] = [
  // courses / guides
  { kind: 'course', title: 'The System Design Primer', by: 'Donne Martin (GitHub)', url: 'https://github.com/donnemartin/system-design-primer', free: true, note: 'Broad free overview with Anki decks; good for the fundamentals and components phases.' },
  { kind: 'course', title: 'MIT 6.5840 Distributed Systems — schedule, papers and labs', by: 'MIT PDOS', url: 'https://pdos.csail.mit.edu/6.824/schedule.html', free: true, note: 'Lectures and the classic papers (MapReduce, GFS, Raft, Spanner). Use in weeks 7–10.' },
  { kind: 'course', title: 'Hello Interview — system design in a hurry', by: 'Hello Interview', url: 'https://www.hellointerview.com/learn/system-design/in-a-hurry/introduction', free: true, note: 'How interviewers score: requirements, trade-offs, communication. Some content is paid.' },
  { kind: 'course', title: 'ByteByteGo system design course', by: 'Alex Xu', url: 'https://bytebytego.com/', free: false, note: 'Visual walk-throughs of classic designs (paid; the newsletter is free).' },
  { kind: 'tool', title: 'Anki (spaced-repetition flashcards)', by: 'Damien Elmes', url: 'https://apps.ankiweb.net/', free: true, note: 'Optional: export your gap log into your own cards for off-app review.' },
  // books
  { kind: 'book', title: 'Designing Data-Intensive Applications (DDIA)', by: 'Martin Kleppmann', url: 'https://www.oreilly.com/library/view/designing-data-intensive-applications/9781491903063/', free: false, note: 'Chapters 5–9 (replication, partitioning, transactions, consistency, consensus) back the distributed phase.' },
  { kind: 'book', title: 'System Design Interview — An Insider’s Guide, Vol. 1', by: 'Alex Xu', url: 'https://www.amazon.com/dp/B08CMF2CQF', free: false, note: 'Worked solutions to classic problems; compare after your own attempt, not before.' },
  { kind: 'book', title: 'System Design Interview, Vol. 2', by: 'Alex Xu & Sahn Lam', url: 'https://www.amazon.com/dp/1736049119', free: false, note: 'Harder problems: payments, ad clicks, stock exchange, metrics.' },
  { kind: 'book', title: 'Site Reliability Engineering (free online)', by: 'Google', url: 'https://sre.google/sre-book/table-of-contents/', free: true, note: 'Load balancing, overload, cascading failures, monitoring: the failures dimension.' },
  // papers
  { kind: 'paper', title: 'Dynamo: Amazon’s Highly Available Key-value Store (2007)', by: 'DeCandia et al.', url: 'https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf', free: true, note: 'Consistent hashing, quorums, vector clocks, hinted handoff.' },
  { kind: 'paper', title: 'Bigtable: A Distributed Storage System for Structured Data (2006)', by: 'Chang et al. (Google)', url: 'https://research.google/pubs/bigtable-a-distributed-storage-system-for-structured-data/', free: true, note: 'Wide-column model, tablets, SSTables and LSM trees.' },
  { kind: 'paper', title: 'Spanner: Google’s Globally-Distributed Database (2012)', by: 'Corbett et al. (Google)', url: 'https://research.google/pubs/spanner-googles-globally-distributed-database-2/', free: true, note: 'External consistency with TrueTime; Paxos groups per shard.' },
  { kind: 'paper', title: 'In Search of an Understandable Consensus Algorithm (Raft)', by: 'Ongaro & Ousterhout', url: 'https://raft.github.io/raft.pdf', free: true, note: 'Leader election and log replication; pair with the visualisation on raft.github.io.' },
  { kind: 'paper', title: 'Kafka: a Distributed Messaging System for Log Processing (2011)', by: 'Kreps, Narkhede, Rao', url: 'https://notes.stephenholiday.com/Kafka.pdf', free: true, note: 'The partitioned append-only log behind most event pipelines.' },
  { kind: 'paper', title: 'The Google File System (2003)', by: 'Ghemawat, Gobioff, Leung', url: 'https://research.google/pubs/the-google-file-system/', free: true, note: 'Single master + chunkservers; the design trade-offs are still interview staples.' },
  { kind: 'paper', title: 'MapReduce: Simplified Data Processing on Large Clusters (2004)', by: 'Dean & Ghemawat', url: 'https://research.google/pubs/mapreduce-simplified-data-processing-on-large-clusters/', free: true, note: 'Batch processing model; useful for top-K and crawler deep dives.' },
  // engineering blogs
  { kind: 'blog', title: 'The Amazon Builders’ Library', by: 'AWS', url: 'https://aws.amazon.com/builders-library/', free: true, note: 'Timeouts, retries and backoff with jitter, load shedding, static stability.' },
  { kind: 'blog', title: 'Netflix Tech Blog', by: 'Netflix', url: 'https://netflixtechblog.com/', free: true, note: 'Resilience, chaos engineering, streaming and data platform posts.' },
  { kind: 'blog', title: 'Uber Engineering Blog', by: 'Uber', url: 'https://www.uber.com/us/en/blog/engineering/', free: true, note: 'Geo-indexing (H3), dispatch, payments and large-scale data posts.' },
  { kind: 'blog', title: 'Discord Engineering Blog', by: 'Discord', url: 'https://discord.com/category/engineering', free: true, note: 'Storing trillions of messages, Elixir fan-out, database migrations.' },
  { kind: 'blog', title: 'Engineering at Meta', by: 'Meta', url: 'https://engineering.fb.com/', free: true, note: 'TAO, caching at scale, configuration management, infrastructure posts.' },
  { kind: 'blog', title: 'Stripe Blog — Designing APIs with idempotency', by: 'Stripe', url: 'https://stripe.com/blog/idempotency', free: true, note: 'Idempotency keys and safe retries for payment APIs.' },
  { kind: 'tool', title: 'Latency numbers every programmer should know (interactive)', by: 'Colin Scott', url: 'https://colin-scott.github.io/personal_website/research/interactive_latency.html', free: true, note: 'Orders of magnitude by year; approximate and hardware dependent.' },
  // learning science
  { kind: 'science', title: 'Improving Students’ Learning With Effective Learning Techniques (2013)', by: 'Dunlosky, Rawson, Marsh, Nathan & Willingham', url: 'https://journals.sagepub.com/doi/10.1177/1529100612453266', free: false, note: 'Practice testing and spaced practice rated highest utility; rereading and highlighting low.' },
  { kind: 'science', title: 'Interleaved practice improves mathematics learning (2015)', by: 'Rohrer, Dedrick & Stershic', url: 'https://doi.org/10.1037/edu0000001', free: false, note: 'Mixing problem types teaches you to pick the right method, not just run it.' },
  { kind: 'science', title: 'Element Interactivity and Intrinsic, Extraneous, and Germane Cognitive Load (2010)', by: 'John Sweller', url: 'https://doi.org/10.1007/s10648-010-9128-5', free: false, note: 'Cognitive load theory: why novices learn faster from solved examples before solving alone.' },
  { kind: 'science', title: 'Structuring the Transition From Example Study to Problem Solving (2003)', by: 'Renkl & Atkinson', url: 'https://doi.org/10.1207/S15326985EP3801_3', free: false, note: 'Remove the steps of a worked example one by one as skill grows.' },
  { kind: 'science', title: 'Multimedia Learning (3rd ed., 2020)', by: 'Richard E. Mayer', url: 'https://doi.org/10.1017/9781316941355', free: false, note: 'People learn better from words and pictures together than from words alone.' },
  { kind: 'science', title: 'Making Things Hard on Yourself, But in a Good Way (desirable difficulties)', by: 'E. L. Bjork & R. A. Bjork', url: 'https://bjorklab.psych.ucla.edu/wp-content/uploads/sites/13/2016/04/EBjork_RBjork_2011.pdf', free: true, note: 'Trying first, spacing and testing feel harder but stick longer.' },
  { kind: 'science', title: 'The Role of Deliberate Practice in the Acquisition of Expert Performance (1993)', by: 'Ericsson, Krampe & Tesch-Römer', url: 'https://doi.org/10.1037/0033-295X.100.3.363', free: false, note: 'Focused, timed practice on weak spots with immediate, specific feedback.' },
  { kind: 'science', title: 'The Feynman technique (explain it simply)', by: 'Farnam Street', url: 'https://fs.blog/feynman-technique/', free: true, note: 'Explain in plain words to find the gaps in your understanding.' },
];
