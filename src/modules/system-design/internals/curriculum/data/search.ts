import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'search',
  covers: ['sql-like'],
  eli5: {
    analogy: 'The index at the back of a textbook',
    story: [
      'You want every page of a 900-page textbook that mentions "photosynthesis". You could read all 900 pages. Or you could flip to the index at the back, find the word, and read the list of page numbers next to it.',
      'A search engine builds that back-of-book index for your data. For every word it keeps the list of documents that contain it. A query looks up a few words and reads a few short lists instead of every row.',
      'Without it, teams write `WHERE title LIKE \'%photo%\'` in the main database. That reads every row on every keystroke, matches "photon" and "telephoto" by accident, and has no idea which result is best.',
      'A good index also cleans words before filing them. "Running", "runs" and "RUN" all go under "run". It also ranks the pages so the one that is really about photosynthesis comes first, not the one that says it twice in a footnote.',
    ],
    mapping: [
      { everyday: 'The index at the back of the book', technical: 'An **inverted index**: term → sorted list of document ids (a **postings list**).' },
      { everyday: 'Filing "Running" under "run"', technical: 'An **analyzer**: tokenizer plus filters such as lowercase, stemming and synonyms.' },
      { everyday: 'Deciding which page to read first', technical: '**Relevance scoring**, usually **BM25**, plus boosts such as popularity or recency.' },
      { everyday: 'A new chapter added to the book', technical: 'A new immutable **segment**; it becomes searchable at the next **refresh**.' },
      { everyday: 'Splitting the index into volumes', technical: '**Shards**: each holds part of the documents; a query fans out to all of them.' },
      {
        everyday: 'Pages that "mean the same thing" without sharing words',
        technical: '**Vector search**: embeddings compared by distance, using an approximate nearest neighbour (**ANN**) index such as HNSW.',
      },
    ],
    terms: [
      { term: 'Document', means: 'One searchable record, such as a product, a page or a log line, usually stored as JSON with several fields.' },
      { term: 'Term', means: 'A normalised token after analysis, for example "run" from "Running".' },
      { term: 'Postings list', means: 'The sorted list of document ids (and often positions and frequencies) that contain one term.' },
      { term: 'Analyzer', means: 'The pipeline that turns raw text into terms: character filters, a tokenizer, then token filters.' },
      { term: 'BM25', means: 'The default relevance formula in Lucene-based engines. It rewards rare terms and saturates repeated terms.' },
      { term: 'Segment', means: 'An immutable mini-index on disk. New writes create new segments and background merges combine them.' },
      {
        term: 'Refresh',
        means: 'Opening newly written segments for search. In Elasticsearch it runs every second by default on indices that are being searched.',
      },
      { term: 'Embedding', means: 'A list of numbers produced by a model so that texts with similar meaning sit close together.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'Index a change, then answer a query (Lucene-style engine)',
      alt: 'A write goes to the source database. Change data capture feeds an indexer, which sends bulk requests to the primary shard. The shard analyzes the text, buffers it with a translog, and a refresh about every second turns the buffer into a searchable segment that replicas also receive. A query goes to a coordinating node, which scatters it to every shard, gathers each top-10 list, merges them and then fetches the full documents for the final 10.',
      art: `
 WRITE PATH (near real time)
 app --> DB --CDC--> indexer --bulk--> primary shard
                                        | analyze text
                                        | buffer + translog
                        refresh (~1s) -->| new segment
                                        v (searchable)
                                  replica shards

 READ PATH (query then fetch)
 client --> coordinator --scatter--> shard 1 .. shard N
               ^   each shard: top 10 ids + scores
               '---gather, merge to global top 10
            fetch: load stored fields for those 10
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'Per field, a **term dictionary** (a sorted, prefix-compressed structure, an FST in Lucene) points to **postings lists** of document ids, term frequencies and positions. Separate column-oriented **doc values** serve sorting and aggregations, and an optional **HNSW graph** serves vector search.',
      },
      {
        layer: 'Disk',
        detail:
          'Data lives in immutable **segments**. Deletes and updates only mark old documents as deleted; background **merges** rewrite small segments into bigger ones and drop deleted docs. A **translog** (write-ahead log) protects writes that are not yet in a committed segment.',
      },
      {
        layer: 'Memory',
        detail:
          'Hot postings, doc values and segment files are served from the **OS page cache**, so leave RAM outside the JVM heap. Vector graphs are much faster when they fit in memory; quantization (for example int8) shrinks them.',
      },
      {
        layer: 'Network',
        detail:
          'Every query **fans out** to one copy of every shard and the coordinator merges results, so the slowest shard sets the latency. More shards mean more parallelism per query but more per-shard overhead and more tail latency.',
      },
      {
        layer: 'Control plane',
        detail:
          '**Freshness.** The engine is **near real time**: a write is durable on acknowledgement (translog) but only visible after the next refresh. The index is a **derived copy** of the source database, so the pipeline that feeds it decides how stale search can be.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Index structures: from LIKE scans to inverted and vector indexes',
      intro:
        'The first decision is where search runs and what structure answers it. Each step up handles more data and better matching, and adds a system to operate.',
      strategies: [
        {
          name: "SQL LIKE '%term%' scan (anti-pattern at scale)",
          plain: 'Ask the main database to check every row for the substring.',
          how: [
            "Run `SELECT ... WHERE title ILIKE '%horse%'` on the primary or a replica.",
            'A leading wildcard cannot use a normal B-tree index, so the database reads every row.',
            'Each row is compared character by character; any substring counts as a match.',
            'Results come back in table order with no notion of relevance.',
          ],
          diagram: {
            title: 'Every row read, substrings match too',
            alt: 'The query reads all one million rows. It matches horse, but also horseshoe and seahorse, and returns them unranked.',
            art: `
 WHERE title LIKE '%horse%'
 row 1 ... row 1,000,000   <-- all read (seq scan)
   "horse saddle"   match
   "horseshoe"      match (false positive)
   "seahorse toy"   match (false positive)
 results: unranked, cost grows with the table
`,
          },
          pros: ['Zero new infrastructure; works on day one.', 'Always consistent with the data (same database).'],
          cons: [
            'Cost grows linearly with table size and runs on every keystroke.',
            'No stemming, typo tolerance or ranking; substring false positives.',
            'Heavy scans compete with transactional traffic.',
          ],
          useCases: ['Admin screens over a few thousand rows.', 'Prototypes before search requirements are known.'],
          avoidWhen: 'The table has more than roughly 100k rows, the query is user-facing, or users expect relevance and typo tolerance.',
        },
        {
          name: 'Trigram index (pg_trgm)',
          plain: 'Index every 3-character slice of the text so the database can find substrings without reading every row.',
          how: [
            '`CREATE EXTENSION pg_trgm;` then `CREATE INDEX ... USING gin (title gin_trgm_ops);`',
            "The string 'horse' is broken into trigrams such as 'hor', 'ors', 'rse'.",
            'For `LIKE` / `ILIKE` the planner looks up rows containing all trigrams, then rechecks the real condition.',
            'The `%` operator and `similarity()` give typo-tolerant matching on short strings.',
          ],
          diagram: {
            title: 'Substring via trigram lookup',
            alt: 'The word horse becomes trigrams hor, ors and rse. Each trigram has a list of rows. Intersecting the lists gives candidate rows, which are rechecked.',
            art: `
 'horse' -> {hor, ors, rse}
 GIN: hor -> [3, 9, 41, 77]
      ors -> [3, 9, 41, 50]
      rse -> [3, 9, 41, 88]
 intersect -> [3, 9, 41] -> recheck LIKE -> results
`,
          },
          pros: ['Fixes the leading-wildcard scan inside Postgres.', 'Same transaction and permissions as the data.', 'Handles short typos via similarity.'],
          cons: [
            'Still substring semantics: no stemming or relevance ranking.',
            'GIN index can be large and slows writes.',
            'Very short patterns (under 3 characters) gain little.',
          ],
          useCases: ['Name, SKU or email lookup inside an existing Postgres app.', 'Fuzzy "did you mean" on short fields.'],
          avoidWhen: 'You need ranked full-text relevance over long documents or millions of queries per minute.',
        },
        {
          name: 'In-database full-text search (tsvector + GIN)',
          plain: 'Let Postgres (or MySQL FULLTEXT) store analyzed words and an inverted index right next to the rows.',
          how: [
            "Add a generated column `tsv = to_tsvector('english', title || ' ' || body)`.",
            'Create a GIN index on it; GIN is the preferred text search index type in Postgres.',
            "Query with `tsv @@ plainto_tsquery('english', 'horses')`; stemming makes 'horses' match 'horse'.",
            'Rank with `ts_rank` and weight fields with `setweight`.',
          ],
          diagram: {
            title: 'Words, not substrings',
            alt: 'The text Horses and saddles becomes the lexemes hors and saddl, which are stored in a GIN inverted index. A query for horse matches them; horseshoe does not.',
            art: `
 'Horses and saddles' -> to_tsvector -> {hors, saddl}
 GIN: hors  -> [3, 41]
      saddl -> [3]
 query 'horse' -> 'hors' -> [3, 41]   (horseshoe: no)
`,
          },
          pros: [
            'Stemming, stop words and basic ranking with no new system.',
            'Transactionally consistent with the rows.',
            'Good up to millions of rows for many apps.',
          ],
          cons: [
            'Ranking is simpler than BM25 with tunable boosts.',
            'Search load still runs on the database primary or replicas.',
            'Limited facets, autocomplete and multilingual tooling compared with search engines.',
          ],
          useCases: ['Help centres, internal tools and small catalogues.', 'The step between LIKE and a dedicated engine.'],
          avoidWhen: 'Search traffic is large enough to threaten the database, or relevance tuning is a product feature.',
        },
        {
          name: 'Inverted index in a dedicated engine (Lucene-based)',
          plain: 'Copy the searchable fields into a separate system built only for search, such as Elasticsearch, OpenSearch or Solr.',
          how: [
            'Define a mapping: which fields are full text (`text`), exact (`keyword`), numbers, dates or vectors.',
            'Stream changes from the database into the engine (bulk API, CDC or a queue).',
            'Each field is analyzed into terms; each term points to a postings list of document ids.',
            'Queries combine postings (AND, OR, phrase), score with BM25 and return the top k.',
          ],
          diagram: {
            title: 'Term to postings lists',
            alt: 'Three documents are analyzed into terms. The inverted index maps each term to the list of documents containing it. The query red AND shoe intersects two lists.',
            art: `
 d1 "Red running shoe"   d2 "Blue shoe"   d3 "Red jacket"
 term     postings
 red   -> [d1, d3]
 run   -> [d1]
 shoe  -> [d1, d2]
 query red AND shoe -> [d1, d3] & [d1, d2] = [d1]
`,
          },
          pros: [
            'Reads only the postings for query terms, not every document.',
            'Rich analysis, relevance, facets and highlighting.',
            'Scales out with shards and replicas.',
          ],
          cons: [
            'A second system to run, size and secure.',
            'Eventually consistent with the source of truth (pipeline lag plus refresh).',
            'Mapping changes often need a full reindex.',
          ],
          useCases: ['Product, document and site search.', 'Log and event search (ELK / OpenSearch stacks).'],
          avoidWhen: 'A few thousand rows and simple filters; a database index is cheaper to run.',
        },
        {
          name: 'Vector index (HNSW approximate nearest neighbour, ANN)',
          plain: 'Turn text or images into embeddings and find the closest vectors, so meaning matches even when words differ.',
          how: [
            'An embedding model turns each document (and later each query) into a vector of, say, 384–1,536 floats.',
            'An HNSW index builds a layered graph where each vector links to near neighbours.',
            'A query enters at the top layer and greedily walks closer, then searches a candidate list at the bottom layer.',
            'Tune recall vs speed with graph degree and candidate size (`num_candidates`, `ef_search`); filter by metadata.',
          ],
          diagram: {
            title: 'HNSW: coarse layers first, fine layer last',
            alt: 'The query enters a sparse top layer, hops to the closest node, drops down a layer and repeats, until the dense bottom layer returns the top k neighbours.',
            art: `
 layer 2:  A ---------------- F          (few nodes)
            |
 layer 1:  A ------ C ------- F ---- H
                    |
 layer 0:  A - B - C - D - E - F - G - H  (all nodes)
                    query walks C -> D -> top k
`,
          },
          pros: [
            'Finds semantic matches ("cheap flights" vs "budget airfare").',
            'Works across languages and modalities with the right model.',
            'Sub-linear query time on large collections.',
          ],
          cons: [
            'Approximate: some true neighbours can be missed (recall below 100%).',
            'Memory-hungry; graph build and updates are expensive.',
            'Weak on exact identifiers, SKUs and rare names.',
          ],
          useCases: ['Semantic and question-answering search.', 'Retrieval for RAG pipelines.', 'Recommendations and "more like this".'],
          avoidWhen: 'Queries are mostly exact codes or names, or you cannot afford the RAM and embedding pipeline.',
        },
      ],
    },
    {
      name: 'Text analysis: turning text into terms',
      intro:
        'Search can only match what analysis produced. Most "search is broken" bugs are analysis bugs: the indexed terms and the query terms simply do not line up.',
      strategies: [
        {
          name: 'Analyzer chain (character filters, tokenizer, token filters)',
          plain: 'Clean and split text the same way at index time and at query time so "Running Shoes" matches "run shoe".',
          how: [
            'Character filters fix raw text (strip HTML, map "&" to "and").',
            'A tokenizer splits text into tokens (standard, whitespace, language-specific, CJK).',
            'Token filters normalise: lowercase, ASCII folding, stop words, stemming, synonyms.',
            'The same analyzer (or a compatible `search_analyzer`) runs on the query text.',
          ],
          diagram: {
            title: 'One field, three stages',
            alt: 'The text Running Shoes with a bold tag passes an HTML strip filter, a standard tokenizer, then lowercase and stemming filters, producing the terms run and shoe.',
            art: `
 "<b>Running</b> Shoes!"
   | char filter: strip html  -> "Running Shoes!"
   | tokenizer: standard      -> [Running] [Shoes]
   | lowercase                -> [running] [shoes]
   | stemmer                  -> [run] [shoe]
 index terms: run, shoe   (query runs the same chain)
`,
          },
          pros: ['Biggest single lever on recall.', 'Per-language and per-field control.', 'Synonyms fix domain vocabulary ("tee" = "t-shirt").'],
          cons: [
            'Changing an index-time analyzer needs a reindex.',
            'Aggressive stemming hurts precision ("universe" vs "university").',
            'Synonym lists need ownership and testing.',
          ],
          useCases: ['Every full-text field.', 'Multilingual catalogues with a field per language.'],
          avoidWhen: 'Identifier fields (SKUs, emails, ids): use `keyword` with at most lowercase normalisation.',
        },
        {
          name: 'Fuzzy matching (edit distance)',
          plain: 'Allow a query word to match terms that are one or two typos away.',
          how: [
            'Fuzzy queries match terms within a Levenshtein edit distance (insert, delete, substitute, transpose).',
            '`fuzziness: AUTO` allows 0 edits for very short words, 1 for medium and 2 for longer words.',
            '`prefix_length` keeps the first characters exact to limit how many terms are expanded.',
            'Rank exact matches above fuzzy ones by combining a normal match and a fuzzy match clause.',
          ],
          diagram: {
            title: 'Query term expands to near neighbours',
            alt: 'The typo sadle expands to the dictionary terms saddle and sable within edit distance one, which are then searched as normal terms.',
            art: `
 query "sadle"  (edit distance <= 1)
   term dictionary walk
   -> saddle (insert d)   -> postings [3, 41]
   -> sable  (sub d->b)   -> postings [77]
 exact hits ranked above fuzzy hits
`,
          },
          pros: ['Rescues typos without a spelling service.', 'Built into Lucene engines and pg_trgm similarity.'],
          cons: [
            'Expands into many terms: slower queries.',
            'Can surface odd matches on short words.',
            'Does not fix phonetic or word-split errors on its own.',
          ],
          useCases: ['User-typed names and product queries.', 'Mobile search where typos are common.'],
          avoidWhen: 'Fields are codes or ids where a one-character difference is a different item.',
        },
        {
          name: 'Multi-field mapping (text + keyword)',
          plain: 'Index the same value twice: once analyzed for search, once exact for filters, sorting and facets.',
          how: [
            'Map `brand` as `text` with a sub-field `brand.keyword` of type `keyword`.',
            'Use `brand` in `match` queries for full-text relevance.',
            'Use `brand.keyword` in `term` filters, aggregations and sorting.',
            'Add language sub-fields (`title.en`, `title.de`) when one field holds several languages.',
          ],
          diagram: {
            title: 'One source value, two indexed forms',
            alt: 'The value Nike Air becomes analyzed terms nike and air for search, and the exact value Nike Air for filters and facets.',
            art: `
 brand: "Nike Air"
   brand          (text)    -> [nike] [air]  match queries
   brand.keyword  (keyword) -> "Nike Air"    filter, facet, sort
`,
          },
          pros: ['Full-text and exact behaviour without choosing one.', 'Facets show clean original values.'],
          cons: ['More disk and indexing work per field.', 'Dynamic mapping can create many unwanted sub-fields.'],
          useCases: ['Brand, category, tag and author fields.', 'Any field used for both search and facets.'],
          avoidWhen: 'Large free-text bodies: keyword sub-fields on long text waste space and are rarely useful.',
        },
      ],
    },
    {
      name: 'Relevance: deciding what ranks first',
      intro:
        'Matching finds candidates; scoring orders them. Users judge search by the top three results, so relevance is a product feature that needs measurement, not guesswork.',
      strategies: [
        {
          name: 'TF-IDF scoring (classic)',
          plain: 'Score a document higher when it uses the query word often (TF) and the word is rare across all documents (IDF).',
          how: [
            'Term frequency (TF): count of the term in this document.',
            'Inverse document frequency (IDF): log(N / df), where df is how many documents contain the term.',
            'Score = sum over query terms of TF × IDF, often with length normalisation.',
            'Lucene-based engines used a TF-IDF variant as the default before switching to BM25.',
          ],
          diagram: {
            title: 'Rare words weigh more',
            alt: 'For the query red horse, the word red appears in many documents and gets a low IDF, while horse is rare and gets a high IDF, so horse dominates the score.',
            art: `
 query: "red horse"     N = 100,000 docs
 red   df = 30,000  idf = log(100000/30000) = 1.2
 horse df =    100  idf = log(100000/100)   = 6.9
 score(d) = tf(red)*1.2 + tf(horse)*6.9
`,
          },
          pros: ['Simple and explainable.', 'Good baseline for short, uniform documents.'],
          cons: ['Linear TF rewards keyword stuffing.', 'Length normalisation is crude.'],
          useCases: ['Teaching and explaining relevance.', 'Feature input to learned ranking models.'],
          avoidWhen: 'Production ranking in a modern engine: BM25 is the default for good reasons.',
        },
        {
          name: 'BM25 scoring (Lucene default)',
          plain: 'Like TF-IDF, but repeating a word gives diminishing returns and long documents are not unfairly favoured.',
          how: [
            'IDF as before, with smoothing: log(1 + (N − df + 0.5) / (df + 0.5)).',
            'TF saturates: tf × (k1 + 1) / (tf + k1 × (1 − b + b × len / avg_len)).',
            '`k1` (default 1.2) controls how fast TF saturates; `b` (default 0.75) controls length normalisation.',
            'Scores per field are combined across the query; tune k1/b per field only with a judged test set.',
          ],
          diagram: {
            title: 'TF saturation (k1 = 1.2, average length)',
            alt: 'The BM25 term-frequency contribution rises quickly from one to five occurrences and then flattens, so the hundredth occurrence adds almost nothing.',
            art: `
 score
 10 |                          ...........  tf=100
  8 |             ......'''''
  6 |      ..'''
  4 |  .''        TF-IDF would keep climbing linearly
  2 | /
    +----+----+----+----+----+----> tf
    1    2    5    10   20   100
`,
          },
          pros: ['Robust default; resists keyword stuffing.', 'Handles different document lengths fairly.', 'Fast: computed from postings and norms.'],
          cons: [
            'Purely lexical: no synonyms or meaning.',
            'Scores are not comparable across indices or queries.',
            'Shard-local statistics can skew small indices.',
          ],
          useCases: ['First-stage ranking for almost all text search.', 'The lexical half of hybrid search.'],
          avoidWhen: 'Queries are natural-language questions where meaning matters more than shared words; add vectors.',
        },
        {
          name: 'Field boosting and function scoring',
          plain: 'Tell the engine that a title match matters more than a body match, and blend in business signals like popularity or freshness.',
          how: [
            'Use `multi_match` with boosts such as `title^3, body`.',
            'Wrap the query in `function_score` (or `script_score`) to add popularity, recency decay or distance.',
            'Use filters (not scoring clauses) for hard constraints like stock or region.',
            'Measure with judged queries (NDCG, MRR) and online click-through before shipping changes.',
          ],
          diagram: {
            title: 'Text score plus business signals',
            alt: 'The final score combines a boosted text score from title and body with a log of popularity and a recency decay. Filters remove out-of-stock items before scoring.',
            art: `
 filter: in_stock = true, region = EU   (no scoring)
 text  = 3 x bm25(title) + 1 x bm25(body)
 final = text x log(1 + sales) x decay(age, 30d)
`,
          },
          pros: ['Big relevance gains for little effort.', 'Encodes product priorities explicitly.'],
          cons: ['Boost soup: hard to reason about many hand-tuned weights.', 'Popularity boosts can bury new items (rich get richer).'],
          useCases: ['E-commerce and marketplace ranking.', 'News and content feeds needing freshness.'],
          avoidWhen: 'You have no evaluation set; untested boosts often make relevance worse.',
        },
        {
          name: 'Hybrid search (BM25 + vector, fused with RRF)',
          plain: 'Run a keyword search and a vector search, then merge the two ranked lists so you get exact matches and meaning matches.',
          how: [
            'Run a BM25 query and a kNN query in parallel, each returning its top N.',
            'Fuse by rank, not raw score: Reciprocal Rank Fusion adds 1 / (k + rank) per list (Elasticsearch default k = 60).',
            'Alternatively combine normalised scores with weights (convex combination) and tune on judged data.',
            'Apply the same filters to both sides so results stay consistent.',
          ],
          diagram: {
            title: 'Two retrievers, one list',
            alt: 'The query goes to a BM25 retriever and a vector retriever. Each returns a ranked list. RRF sums one over sixty plus rank for every document and sorts by the total.',
            art: `
             .--> BM25   : d1 d2 d3 d4 d5
 query ------|
             '--> vector : d7 d3 d1 d8 d9
 RRF(d) = sum 1/(60 + rank)
 fused  : d1 d3 d7 d2 d4   (in both lists -> top)
`,
          },
          pros: [
            'Covers both exact identifiers and paraphrases.',
            'RRF needs no score calibration.',
            'Usually beats either retriever alone on mixed query sets (measure yours).',
          ],
          cons: ['Two retrievals per query: more latency and cost.', 'Embedding pipeline and vector memory to run.', 'Harder to explain why a result ranked.'],
          useCases: ['Site and product search with both SKUs and natural-language queries.', 'RAG retrieval.'],
          avoidWhen: 'Queries are almost all exact lookups, or latency budgets cannot absorb a second retrieval.',
        },
        {
          name: 'Two-stage retrieval with reranking',
          plain: 'Use a cheap search to find a few hundred candidates, then a slower, smarter model to reorder only those.',
          how: [
            'Stage 1: BM25, vectors or hybrid returns the top 100–1,000 candidates quickly.',
            'Stage 2: a learning-to-rank model or a cross-encoder scores each (query, document) pair with many features.',
            'Return the reranked top 10–50; cache results for popular queries.',
            'Log impressions and clicks to train and evaluate the reranker.',
          ],
          diagram: {
            title: 'Wide and cheap, then narrow and smart',
            alt: 'Millions of documents go through a fast retriever to 500 candidates, then a reranking model reduces them to the final 10.',
            art: `
 50M docs --stage 1: BM25/ANN (~10 ms)--> 500 candidates
 500      --stage 2: LTR / cross-encoder--> top 10
                    (features: text, clicks, price, age)
`,
          },
          pros: ['Best relevance per unit of compute.', 'Can use features the index cannot (personalisation, price).'],
          cons: ['Extra service, model training and feature pipelines.', 'Stage-1 recall caps final quality: a missed candidate cannot be reranked in.'],
          useCases: ['Large e-commerce, marketplace and web search.', 'Merging candidates from several retrieval sources.'],
          avoidWhen: 'Small corpora or teams without click data and ML support.',
        },
      ],
    },
    {
      name: 'Query features users expect',
      intro:
        'Beyond the result list, users expect suggestions while typing, filters with counts and stable paging. Each has an efficient and an expensive way to build it.',
      strategies: [
        {
          name: 'Autocomplete (edge n-grams, prefix and completion suggesters)',
          plain: 'Suggest results while the user types, by indexing the beginnings of words.',
          how: [
            'Edge n-gram analyzer at index time: "waterproof" → w, wa, wat, … (bounded by `max_gram`).',
            'Use a plain analyzer at query time so "wat" matches the indexed gram directly.',
            'Alternatives: `search_as_you_type` field, `match_phrase_prefix`, or an in-memory completion suggester for known strings like titles.',
            'Debounce keystrokes (100–200 ms) and cache popular prefixes.',
          ],
          diagram: {
            title: 'Index prefixes once, match by lookup',
            alt: 'The word warm becomes the edge grams w, wa, war and warm, and waterproof becomes w, wa, wat and so on. Typing wa finds both through one term lookup.',
            art: `
 warm       -> w, wa, war, warm
 waterproof -> w, wa, wat, wate, ... (max_gram 10)
 user types "wa"  -> term lookup "wa" -> [warm, waterproof]
 cost: 4.5x the postings of whole words in the lab
`,
          },
          pros: ['Fast lookups: each keystroke is one term query.', 'Works with normal relevance and filters.'],
          cons: [
            'Index grows several times for those fields.',
            'Very short prefixes match huge postings lists.',
            'Suggestion quality needs popularity signals.',
          ],
          useCases: ['Search boxes on product and content sites.', 'Name and address pickers.'],
          avoidWhen: 'The field is long free text; autocomplete on titles or a dedicated suggestions index instead.',
        },
        {
          name: 'Faceted search (aggregations on keyword fields)',
          plain: 'Show filter counts next to results, like "Brand: Nike (120), Adidas (95)".',
          how: [
            'Run the query plus `terms`, `range` or `histogram` aggregations on `keyword` or numeric fields.',
            'Aggregations read column-oriented doc values, not the inverted index.',
            'Use post-filters so selecting a facet does not hide the other options in that facet.',
            'Each shard returns its top buckets; the coordinator merges them (counts can be approximate for high-cardinality fields).',
          ],
          diagram: {
            title: 'Results and counts from one query',
            alt: 'One query returns the top 20 hits and, from the same matching set, counts per brand and per price range computed from doc values.',
            art: `
 query "running shoe" -> 12,400 matches
   hits: top 20 by score
   aggs (doc values):
     brand: Nike 3,100 | Adidas 2,700 | Asics 1,900
     price: <50 4,000 | 50-100 6,200 | >100 2,200
`,
          },
          pros: ['Guides users to narrow large result sets.', 'Computed in the same request as the results.'],
          cons: ['Heavy on memory and CPU for high-cardinality fields.', 'Distributed term counts can be slightly off without extra shard_size.'],
          useCases: ['E-commerce, job boards, travel and real-estate search.', 'Log analytics dashboards.'],
          avoidWhen: 'Facets on unbounded values such as user ids; precompute or cap them.',
        },
        {
          name: 'Deep pagination with search_after (not from + size)',
          plain: 'Page through results by remembering the last result you showed, instead of asking for "results 9,980 to 10,000".',
          how: [
            '`from + size` makes every shard collect and sort from + size hits, so cost grows with page depth.',
            'Elasticsearch blocks `from + size` beyond 10,000 hits by default (`index.max_result_window`).',
            'Sort by score or a field plus a unique tiebreaker; pass the last sort values as `search_after`.',
            'Use a point in time (PIT) for a consistent view across pages; use scroll or PIT for bulk exports.',
          ],
          diagram: {
            title: 'Offset cost vs cursor cost',
            alt: 'With from 10,000 and size 10, each of five shards sorts 10,010 hits and the coordinator merges 50,050. With search_after each shard returns only the next 10 after the cursor.',
            art: `
 from=10000,size=10, 5 shards
   each shard sorts 10,010 -> coordinator merges 50,050
 search_after=[score, id] of last hit
   each shard returns next 10 -> coordinator merges 50
`,
          },
          pros: ['Constant cost per page regardless of depth.', 'Stable ordering with a tiebreaker and PIT.'],
          cons: ['No "jump to page 500" button.', 'Needs a deterministic sort including a unique field.'],
          useCases: ['Infinite scroll and API cursors.', 'Exports and reindex jobs.'],
          avoidWhen: 'Only the first few pages are ever shown; plain from + size is simpler there.',
        },
      ],
    },
    {
      name: 'Indexing and scaling: segments, shards and pipelines',
      intro:
        'A search cluster is a derived, distributed copy of your data. How it is fed, split and rebuilt decides freshness, latency and whether you can change the schema without downtime.',
      strategies: [
        {
          name: 'Segments, refresh and merge (near-real-time indexing)',
          plain: 'New documents are written into small immutable files that become searchable at each refresh and are later merged into bigger ones.',
          how: [
            'Indexed docs go to an in-memory buffer and the translog (durability).',
            'A refresh (Elasticsearch default every 1 s on actively searched indices) writes the buffer as a new segment and opens it for search.',
            'A flush commits segments to disk and trims the translog.',
            'Background merges combine segments and purge deleted docs; raise `refresh_interval` (for example 30 s or -1) during bulk loads.',
          ],
          diagram: {
            title: 'Buffer, refresh, merge',
            alt: 'Writes go into a buffer and translog. Each refresh produces a small segment. Merges combine small segments into larger ones and drop deleted documents.',
            art: `
 writes --> [buffer] + translog
              | refresh (1s)
              v
 [s1][s2][s3][s4][s5]      small, searchable segments
              | merge (background)
              v
 [      S1      ][  S2  ]  fewer segments, deletes purged
`,
          },
          pros: ['Searchable within about a second without fsync per write.', 'Immutable segments cache well and need no locks for reads.'],
          cons: ['Not read-your-writes unless you wait for refresh.', 'Updates are delete + re-add: write amplification.', 'Merges consume I/O and CPU.'],
          useCases: ['Any Lucene-based engine.', 'Tuning bulk ingestion vs freshness.'],
          avoidWhen: 'Never avoidable in Lucene engines; avoid relying on it for strict read-after-write UX (use `refresh=wait_for` sparingly).',
        },
        {
          name: 'Document-partitioned shards with replicas',
          plain: 'Split the documents across several shards, keep copies of each, and query all shards in parallel.',
          how: [
            'Each document is routed to a primary shard by hashing its id (or a routing key).',
            'Replicas copy each primary on other nodes for failover and extra read throughput.',
            'A query scatters to one copy of each shard; the coordinator gathers and merges top hits (query then fetch).',
            'Size shards using guidance such as 10–50 GB and under 200M docs per shard; the primary count is fixed at index creation (split or reindex to change).',
          ],
          diagram: {
            title: '3 primaries, 1 replica each, 3 nodes',
            alt: 'Three nodes each hold one primary and one replica of a different shard, so losing any one node keeps every shard available.',
            art: `
 node 1: [P0] [R2]
 node 2: [P1] [R0]
 node 3: [P2] [R1]
 query -> P0|R0 + P1|R1 + P2|R2 -> merge top k
 lose node 1 -> R0 promoted, R2 rebuilt elsewhere
`,
          },
          pros: ['Horizontal scale for data size and indexing.', 'Replicas add read capacity and fault tolerance.'],
          cons: ['Every query touches every shard: tail latency grows with shard count.', 'Too many small shards waste heap and cluster-state overhead.'],
          useCases: ['Any index bigger than one node or needing high availability.', 'Time-based indices for logs.'],
          avoidWhen: 'Small indices: one primary with replicas is often faster than many tiny shards.',
        },
        {
          name: 'Custom routing (tenant or key-based shards)',
          plain: 'Store all documents of one tenant on the same shard so their queries hit one shard instead of all.',
          how: [
            'Index with `routing=tenant_id` so the shard is chosen by tenant, not document id.',
            'Query with the same routing value; only that shard is searched.',
            'Use `routing_partition_size` or a dedicated index for very large tenants.',
            'Make routing required in the mapping to avoid documents landing on the wrong shard.',
          ],
          diagram: {
            title: 'One tenant, one shard',
            alt: 'Without routing, a tenant query fans out to all eight shards. With routing by tenant id, it goes to one shard.',
            art: `
 no routing:   query(t=42) -> s0 s1 s2 s3 s4 s5 s6 s7
 routing=t42:  query(t=42) -> s5
 hash(42) % 8 = 5
`,
          },
          pros: ['Cuts fan-out and tail latency for tenant-scoped queries.', 'Better cache locality per tenant.'],
          cons: ['Big tenants create hot shards.', 'Cross-tenant queries still fan out.', 'IDF statistics vary by shard.'],
          useCases: ['Multi-tenant SaaS search (mail, tickets, documents).', 'Per-user data such as messages.'],
          avoidWhen: 'Tenant sizes are very skewed and you cannot split large tenants out.',
        },
        {
          name: 'Zero-downtime reindex with index aliases',
          plain: 'Build a new index in the background and switch a name pointer to it in one step.',
          how: [
            'The app always reads and writes through an alias such as `products` (pointing at `products_v1`).',
            'Create `products_v2` with the new mapping or analyzer; backfill with `_reindex` or from the source of truth.',
            'Dual-write or replay changes made since the backfill started (CDC offset or timestamps).',
            'Swap the alias atomically with one `_aliases` request; keep v1 for rollback, then delete it.',
          ],
          diagram: {
            title: 'Backfill, catch up, swap',
            alt: 'The alias products points to version 1 while version 2 is backfilled and catches up on changes. One atomic alias update moves reads to version 2. Version 1 stays for rollback.',
            art: `
 app --> alias "products" --> products_v1  (serving)
 backfill + CDC catch-up --> products_v2   (building)
 POST _aliases {remove v1, add v2}  (one atomic call)
 app --> alias "products" --> products_v2
 keep v1 for rollback, then delete
`,
          },
          pros: ['Schema and analyzer changes with no downtime.', 'Instant rollback by swapping back.'],
          cons: ['Temporarily doubles storage and indexing load.', 'Writes during the backfill must be replayed or dual-written.'],
          useCases: ['Analyzer, mapping or shard-count changes.', 'Blue-green relevance experiments.'],
          avoidWhen: 'Additive changes such as a new field that existing documents can leave empty; update the mapping in place.',
        },
        {
          name: 'Change data capture into the index (sync pipeline)',
          plain: 'Feed every database change into search through a log, instead of having the app write to both places.',
          how: [
            'The database stays the source of truth; Debezium or logical replication emits row changes to Kafka.',
            'An indexer consumes changes, builds the search document (joins, denormalisation) and sends bulk requests.',
            'Use the row version or LSN as the document version (`version_type=external`) so out-of-order events cannot overwrite newer data.',
            'Monitor end-to-end lag and keep a full rebuild path from the source.',
          ],
          diagram: {
            title: 'Log-based sync, versioned writes',
            alt: 'The app writes only to the database. The change log flows through Kafka to an indexer, which upserts versioned documents into search. A rebuild job can replay from the database.',
            art: `
 app --> DB (truth) --WAL/binlog--> CDC --> Kafka
                                             |
                  indexer: build doc, version=LSN
                                             v
                                   search index (bulk)
 rebuild: full scan of DB --> new index + alias swap
`,
          },
          pros: ['No dual-write inconsistency in the app.', 'Replayable: rebuild or backfill from the log.', 'Decouples indexing load from requests.'],
          cons: ['Seconds of lag (pipeline + refresh).', 'More moving parts: connectors, topics, schema changes.'],
          useCases: ['Product catalogues and user content backed by an OLTP database.', 'Several downstream indices from one source.'],
          avoidWhen: 'Tiny datasets that a periodic full rebuild can cover cheaply.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Analyzer mismatch between index and query',
      plain: 'Documents were indexed with one analyzer and queries use another, so obvious matches silently return nothing.',
      symptom: 'Zero-result rate jumps for plural, accented or mixed-case queries; "Shoes" finds nothing but "shoe" works.',
      detect:
        'Track zero-result rate per query class; run the `_analyze` API on the same text with the index analyzer and the query analyzer and diff the tokens; check `_mapping` after deploys.',
      prevent:
        'Define analyzers explicitly in an index template, set `search_analyzer` deliberately, and keep a regression test of known queries that must match.',
      fix: 'Correct the query analyzer if possible; if the index-time analyzer is wrong, reindex into a new index and swap the alias.',
      diagram: {
        title: 'Different chains, no overlap',
        alt: 'At index time Running Shoes became run and shoe. At query time a whitespace analyzer kept Shoes unchanged, so the query term matches nothing.',
        art: `
 index : "Running Shoes" -> english -> [run] [shoe]
 query : "Shoes"         -> whitespace -> [Shoes]
 lookup "Shoes" -> no postings -> 0 results
`,
      },
    },
    {
      name: 'Shard-local IDF skews ranking',
      plain: 'Each shard computes word rarity from only its own documents, so the same document scores differently depending on where it lives.',
      symptom: 'Ranking changes between identical queries, results differ from a single-shard test index, or one tenant’s documents always rank oddly.',
      detect:
        'Use the `explain` API to compare IDF values for the same term on different shards; compare rankings with `search_type=dfs_query_then_fetch` on a sample of queries.',
      prevent:
        'Avoid many tiny shards; spread documents evenly (hash routing); for small indices use one primary shard; use `dfs_query_then_fetch` where accuracy matters more than one extra round trip.',
      fix: 'Reduce shard count (shrink or reindex), or switch the affected query paths to dfs_query_then_fetch.',
      diagram: {
        title: 'Same term, two IDFs',
        alt: 'On shard A the term appears in 5 of 50,000 documents and scores an IDF of 9.1. On shard B it appears in 995 and scores 3.9. Globally it should be 4.6.',
        art: `
 shard A: df 5   / 50,000 -> idf 9.12
 shard B: df 995 / 50,000 -> idf 3.92
 global : df 1000/100,000 -> idf 4.60 (dfs)
`,
      },
    },
    {
      name: 'Oversharding (too many small shards)',
      plain: 'Hundreds or thousands of tiny shards each cost memory and coordination, and every query pays for all of them.',
      symptom: 'Search latency rises although data is small; master node is slow to publish cluster state; heap is high with little data.',
      detect:
        '`_cat/shards` and `_cat/indices` show many shards under 1 GB; shards-per-node grows with daily indices; slow cluster state updates in master logs.',
      prevent:
        'Plan shard counts with sizing guidance (10–50 GB per shard), use rollover by size instead of fixed daily indices, and set ILM to shrink or delete old indices.',
      fix: 'Shrink or reindex small indices into fewer shards, merge daily indices into monthly ones, and delete unused indices.',
    },
    {
      name: 'Merge backlog from update-heavy documents',
      plain: 'Documents updated many times per minute (counters, stock levels) create piles of deleted docs and segments that merges cannot keep up with.',
      symptom: 'Disk grows faster than document count; indexing throttles; search slows as segment count climbs.',
      detect: 'Ratio of deleted docs to live docs in `_cat/segments` or index stats; merge throttling time; refresh and merge thread pool queues.',
      prevent:
        'Keep fast-changing fields (stock, view counts) out of the search document or update them in batches; raise `refresh_interval` for write-heavy indices; avoid scripted per-event updates.',
      fix: 'Batch updates, move volatile data to a separate index or a lookup at query time, and force-merge only read-only indices.',
    },
    {
      name: 'Vector index outgrows memory',
      plain: 'The HNSW graph and vectors no longer fit in RAM, so each query reads from disk and latency jumps.',
      symptom: 'kNN latency rises from milliseconds to hundreds of milliseconds as the collection grows; high disk reads; page cache misses.',
      detect:
        'Compare vector bytes (docs × dims × bytes per dim, plus graph overhead) with available off-heap memory; track kNN p99 and recall on a fixed test set.',
      prevent:
        'Capacity-plan vector memory up front, use quantization (int8 or binary) and fewer dimensions where recall allows, and filter or partition the collection.',
      fix: 'Add memory or nodes, quantize and reindex, or shard by a filter key so each query searches a smaller graph.',
      diagram: {
        title: 'Vector memory grows with docs x dims',
        alt: 'Fifty million 768-dimension float vectors need about 154 GB; int8 quantization cuts this to about 38 GB, which fits in node memory.',
        art: `
 50M docs x 768 dims x 4 B (float32) = 153.6 GB
 50M docs x 768 dims x 1 B (int8)    =  38.4 GB
 + HNSW graph links (grows with M)
 fits in page cache? fast : disk reads per hop
`,
      },
    },
    {
      name: 'Silent relevance regression after a change',
      plain: 'A synonym list, boost, model or engine upgrade changes rankings, nothing errors, and users quietly stop clicking.',
      symptom: 'Click-through and conversion from search drop; more query reformulations; "search is worse" tickets with no errors in logs.',
      detect:
        'Offline: a judged query set scored with NDCG or MRR on every change. Online: A/B tests and dashboards for zero-result rate, click-through at position 1–3 and reformulation rate.',
      prevent: 'Treat relevance changes like code: review, offline evaluation gate, staged rollout behind a flag, and version synonym files and models.',
      fix: 'Roll back the alias, synonym set or model version, then add the failing queries to the judged set.',
    },
    {
      name: 'Reindex cutover loses recent writes',
      plain: 'During a reindex, changes made after the backfill started never reach the new index, and the alias swap hides them.',
      symptom: 'After a cutover, recently created or edited items are missing or stale in search but correct in the database.',
      detect: 'Compare document counts and a sample of `updated_at` values between source and new index before swapping; monitor CDC lag on the new index.',
      prevent:
        'Record the CDC offset or timestamp before backfill, replay from it until lag is near zero, use external versioning so replays are idempotent, and verify counts before the swap.',
      fix: 'Replay changes since the recorded offset into the new index, or swap the alias back to the old index while catching up.',
    },
  ],
  matrix: {
    caption: 'Search approaches compared (relative, for typical text search; numbers are approximations).',
    rows: [
      {
        strategy: "LIKE '%term%' (anti)",
        latency: 'Grows with rows',
        consistency: 'Same DB, strong',
        complexity: 'None',
        cost: 'DB CPU per query',
        bestFor: 'Tiny admin tables',
      },
      {
        strategy: 'pg_trgm index',
        latency: 'ms to 100s of ms',
        consistency: 'Same DB, strong',
        complexity: 'Low',
        cost: 'Large GIN, slower writes',
        bestFor: 'Substring and fuzzy names',
      },
      {
        strategy: 'tsvector + GIN',
        latency: 'ms (moderate data)',
        consistency: 'Same DB, strong',
        complexity: 'Low',
        cost: 'DB CPU and storage',
        bestFor: 'Small full-text in Postgres',
      },
      {
        strategy: 'Lucene engine (BM25)',
        latency: 'ms at large scale',
        consistency: 'NRT, seconds behind',
        complexity: 'Medium',
        cost: 'Separate cluster',
        bestFor: 'Product and doc search',
      },
      {
        strategy: 'Vector ANN (HNSW)',
        latency: 'ms if in RAM',
        consistency: 'NRT, approximate',
        complexity: 'Medium-high',
        cost: 'RAM + embeddings',
        bestFor: 'Semantic queries',
      },
      {
        strategy: 'Hybrid (BM25 + ANN, RRF)',
        latency: 'Two retrievals',
        consistency: 'NRT',
        complexity: 'High',
        cost: 'Both of the above',
        bestFor: 'Mixed query types',
      },
      {
        strategy: 'Two-stage + reranker',
        latency: '+10s of ms',
        consistency: 'NRT',
        complexity: 'High (ML)',
        cost: 'Model serving',
        bestFor: 'Large, high-value search',
      },
      {
        strategy: 'Edge n-gram autocomplete',
        latency: 'Low per keystroke',
        consistency: 'NRT',
        complexity: 'Low',
        cost: '~4-5x field postings',
        bestFor: 'Search-as-you-type',
      },
      {
        strategy: 'Custom routing',
        latency: 'One shard per query',
        consistency: 'NRT',
        complexity: 'Medium',
        cost: 'Hot-shard risk',
        bestFor: 'Multi-tenant SaaS',
      },
      {
        strategy: 'Alias reindex',
        latency: 'No user impact',
        consistency: 'Needs catch-up',
        complexity: 'Medium',
        cost: '2x storage during build',
        bestFor: 'Mapping changes',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'The search index is a **derived copy**: the database is the source of truth and search is eventually consistent with it. Lag is pipeline delay plus refresh interval, typically seconds.',
      'Inside an Elasticsearch-style cluster, writes go to the primary shard and are replicated synchronously to in-sync replicas before acknowledgement, but visibility waits for refresh. In PACELC terms the normal case favours **latency** (EL): queries never wait for freshness unless you ask with `refresh=wait_for`.',
      'Under a partition, a master needs a majority of master-eligible nodes; the minority side cannot elect one or accept cluster changes. Shards whose primaries are unreachable stop accepting writes, while reads can still be served from available copies, so the system favours consistency of writes and availability of possibly stale reads.',
      'Design the UX for staleness: show "just created" items from the database or a client-side cache instead of relying on search to find them instantly.',
    ],
  },
  tools: [
    {
      name: 'Elasticsearch',
      type: 'Open source',
      pickWhen: 'You want a mature Lucene engine with BM25, aggregations, kNN, RRF retrievers and a large ecosystem.',
      avoidWhen: 'You need a tiny footprint for a few thousand documents, or your licensing policy requires an Apache-2.0-only stack.',
    },
    {
      name: 'OpenSearch',
      type: 'Open source',
      pickWhen: 'You want an Elasticsearch-compatible engine under Apache 2.0, or a managed option on AWS, with k-NN and hybrid search plugins.',
      avoidWhen: 'You depend on the newest Elasticsearch-only APIs and features.',
    },
    {
      name: 'Apache Solr',
      type: 'Open source',
      pickWhen: 'Your team already runs Solr or wants a Lucene engine with strong faceting and classic enterprise search features.',
      avoidWhen: 'You want the larger managed-service and tooling ecosystem around Elasticsearch or OpenSearch.',
    },
    {
      name: 'PostgreSQL full-text search + pg_trgm (+ pgvector)',
      type: 'Open source',
      pickWhen: 'Up to millions of rows, modest query rates, and you value one system with transactional consistency.',
      avoidWhen: 'Search traffic would compete with OLTP load, or you need advanced relevance tuning and facets at scale.',
    },
    {
      name: 'Meilisearch / Typesense',
      type: 'Open source',
      pickWhen: 'Small to medium datasets needing instant, typo-tolerant search with simple operations.',
      avoidWhen: 'Very large indices, heavy analytics aggregations or deep custom ranking pipelines.',
    },
    {
      name: 'Vespa',
      type: 'Open source',
      pickWhen: 'You need ANN, lexical search and multi-phase ranking with ML models evaluated on content nodes.',
      avoidWhen: 'Simple keyword search where a smaller engine is easier to run.',
    },
  ],
  companies: [
    {
      company: 'GitHub',
      what: 'Built **Blackbird**, a code search engine written in Rust, using an ngram inverted index. The post reports the beta indexing about 45 million repositories (115 TB of code, 15.5 billion documents) and explains why brute-force grep over that much code is not feasible per query.',
      source: {
        title: "The technology behind GitHub's new code search",
        url: 'https://github.blog/engineering/architecture-optimization/the-technology-behind-githubs-new-code-search/',
      },
    },
    {
      company: 'Spotify',
      what: 'Added **dense retrieval** for podcast episode search: episode vectors are indexed in **Vespa** with ANN, served alongside existing sources including an Elasticsearch cluster, and a final-stage reranking model ranks the candidates from every source.',
      source: {
        title: 'Introducing Natural Language Search for Podcast Episodes',
        url: 'https://engineering.atspotify.com/2022/03/introducing-natural-language-search-for-podcast-episodes',
      },
    },
    {
      company: 'Yelp',
      what: 'Replaced Elasticsearch in its ranking platform with **Nrtsearch**, a Lucene-based engine using near-real-time **segment replication** (replicas pull segments from the primary instead of re-indexing) and a primary index copy kept in external storage such as Amazon S3.',
      source: {
        title: "Nrtsearch: Yelp's Fast, Scalable and Cost Effective Search Engine",
        url: 'https://engineeringblog.yelp.com/2021/09/nrtsearch-yelps-fast-scalable-and-cost-effective-search-engine.html',
      },
    },
  ],
  lab: {
    title: 'LIKE vs inverted index, analyzers, BM25, shard IDF, RRF and autocomplete, measured',
    goal: 'Put numbers on six search decisions: why a LIKE scan reads everything and matches the wrong things, what an analyzer does for recall, why BM25 resists keyword stuffing, how shard-local statistics change scores, how RRF merges keyword and vector results, and what autocomplete costs in index size. Counts and formulas, not timings or a benchmark.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'About one second of CPU.'],
    file: {
      name: 'search_lab.py',
      code: `# Search behaviours, simulated (a model with stated assumptions, not a benchmark).
import math, random

rnd = random.Random(42)
WORDS = ["red", "blue", "trail", "road", "shoe", "boot", "sock", "jacket", "light", "warm",
         "waterproof", "kids", "men", "women", "sale", "new", "classic", "sport", "leather", "wool"]
TRAPS = ["horseshoe", "seahorse", "horsepower"]

docs = []
for i in range(100000):
    words = [rnd.choice(WORDS) for _ in range(rnd.randint(4, 12))]
    if i % 1000 == 0:
        words.append("horse")
    if i % 700 == 0:
        words.append(rnd.choice(TRAPS))
    docs.append(words)

print("1) LIKE '%horse%' scan vs inverted index lookup on 100,000 product titles")
like_hits = [i for i, d in enumerate(docs) if "horse" in " ".join(d)]
index = {}
for i, d in enumerate(docs):
    for w in set(d):
        index.setdefault(w, []).append(i)
postings = index.get("horse", [])
print("LIKE scan     : rows examined %6d, rows matched %4d" % (len(docs), len(like_hits)))
print("inverted index: postings read %6d, rows matched %4d" % (len(postings), len(postings)))
print("substring false positives (horseshoe, seahorse...): %d" % (len(like_hits) - len(postings)))

print()
print("2) Analyzer: exact tokens vs lowercase + plural/ing stemming")
def stem(w):
    w = w.lower()
    for suf in ("ning", "ing", "s"):
        if w.endswith(suf) and len(w) - len(suf) >= 3:
            return w[: len(w) - len(suf)]
    return w
titles = ["Running Shoes for Men", "Trail running shoe", "Kids shoe sale", "Run club socks", "Leather boots"]
query = "running shoes"
for label, fn in (("no analyzer (exact)", lambda w: w), ("lowercase + stem", stem)):
    q = set(fn(w) for w in query.split())
    hits = [t for t in titles if q <= set(fn(w) for w in t.split())]
    print("%-20s query terms %-20s matches %d: %s" % (label, sorted(q), len(hits), hits))

print()
print("3) TF-IDF vs BM25 against a keyword-stuffed page (k1=1.2, b=0.75)")
N, df = 100000, 1000
idf_tfidf = math.log(N / df)
idf_bm25 = math.log(1 + (N - df + 0.5) / (df + 0.5))
avgdl = 10.0
pages = [("short, on-topic title", 1, 6), ("stuffed: term x20, 400 words", 20, 400)]
def bm25(tf, dl, k1=1.2, b=0.75):
    return idf_bm25 * tf * (k1 + 1) / (tf + k1 * (1 - b + b * dl / avgdl))
for name, tf, dl in pages:
    print("%-30s TF-IDF %6.2f   BM25 %5.2f" % (name, tf * idf_tfidf, bm25(tf, dl)))
print("BM25 term-frequency saturation (doc length = avg):")
print("  " + "  ".join("tf=%d:%.2f" % (tf, bm25(tf, avgdl)) for tf in (1, 2, 5, 10, 100)))

print()
print("4) Shard-local IDF: same document text, different score per shard")
shards = [("shard A", 50000, 5), ("shard B", 50000, 995)]
for name, n, d in shards:
    idf = math.log(1 + (n - d + 0.5) / (d + 0.5))
    print("%s: term in %4d of %d docs -> local idf %.2f" % (name, d, n, idf))
g = math.log(1 + (100000 - 1000 + 0.5) / (1000 + 0.5))
print("global (dfs_query_then_fetch): term in 1000 of 100000 docs -> idf %.2f" % g)

print()
print("5) Hybrid: Reciprocal Rank Fusion of BM25 and vector results (k=60)")
bm25_list = ["d1", "d2", "d3", "d4", "d5"]
vec_list = ["d7", "d3", "d1", "d8", "d9"]
score = {}
for lst in (bm25_list, vec_list):
    for rank, d in enumerate(lst, start=1):
        score[d] = score.get(d, 0.0) + 1.0 / (60 + rank)
fused = sorted(score.items(), key=lambda kv: (-kv[1], kv[0]))
print("BM25  :", " ".join(bm25_list))
print("vector:", " ".join(vec_list))
print("RRF   :", " ".join("%s(%.4f)" % (d, s) for d, s in fused[:5]))

print()
print("6) Autocomplete with edge n-grams (min 1, max 10): index size cost")
vocab = sorted(set(w for d in docs for w in d))
grams = set()
for w in vocab:
    for n in range(1, min(len(w), 10) + 1):
        grams.add(w[:n])
term_postings = sum(len(set(d)) for d in docs)
gram_postings = sum(len(set(w[:n] for w in set(d) for n in range(1, min(len(w), 10) + 1))) for d in docs)
print("distinct terms %d -> distinct edge grams %d" % (len(vocab), len(grams)))
print("postings: terms %d, edge grams %d (%.1fx)" % (term_postings, gram_postings, gram_postings / term_postings))
print("prefix 'wa' ->", sorted(w for w in vocab if w.startswith("wa")))
print("done")`,
    },
    run: 'python3 search_lab.py',
    expect: [
      'LIKE scan     : rows examined 100000, rows matched  228',
      'inverted index: postings read    100, rows matched  100',
      'substring false positives (horseshoe, seahorse...): 128',
      "matches 2: ['Running Shoes for Men', 'Trail running shoe']",
      'stuffed: term x20, 400 words   TF-IDF  92.10   BM25  3.60',
      'shard A: term in    5 of 50000 docs -> local idf 9.12',
      'RRF   : d1(0.0323) d3(0.0320) d7(0.0164) d2(0.0161) d4(0.0156)',
      'edge grams 2982621 (4.5x)',
      'done',
    ],
    sample: `1) LIKE '%horse%' scan vs inverted index lookup on 100,000 product titles
LIKE scan     : rows examined 100000, rows matched  228
inverted index: postings read    100, rows matched  100
substring false positives (horseshoe, seahorse...): 128

2) Analyzer: exact tokens vs lowercase + plural/ing stemming
no analyzer (exact)  query terms ['running', 'shoes'] matches 0: []
lowercase + stem     query terms ['run', 'shoe']      matches 2: ['Running Shoes for Men', 'Trail running shoe']

3) TF-IDF vs BM25 against a keyword-stuffed page (k1=1.2, b=0.75)
short, on-topic title          TF-IDF   4.61   BM25  5.51
stuffed: term x20, 400 words   TF-IDF  92.10   BM25  3.60
BM25 term-frequency saturation (doc length = avg):
  tf=1:4.60  tf=2:6.33  tf=5:8.17  tf=10:9.04  tf=100:10.01

4) Shard-local IDF: same document text, different score per shard
shard A: term in    5 of 50000 docs -> local idf 9.12
shard B: term in  995 of 50000 docs -> local idf 3.92
global (dfs_query_then_fetch): term in 1000 of 100000 docs -> idf 4.60

5) Hybrid: Reciprocal Rank Fusion of BM25 and vector results (k=60)
BM25  : d1 d2 d3 d4 d5
vector: d7 d3 d1 d8 d9
RRF   : d1(0.0323) d3(0.0320) d7(0.0164) d2(0.0161) d4(0.0156)

6) Autocomplete with edge n-grams (min 1, max 10): index size cost
distinct terms 24 -> distinct edge grams 105
postings: terms 661362, edge grams 2982621 (4.5x)
prefix 'wa' -> ['warm', 'waterproof']
done`,
    observe: [
      'The LIKE scan examines all **100,000** rows and returns **228**, of which **128** are substring false positives ("horseshoe", "seahorse"). The inverted index reads only the **100** postings for the term "horse".',
      'Without an analyzer, "running shoes" matches **0** titles; with lowercase and simple stemming it matches **2**. The same chain must run on documents and queries.',
      'TF-IDF gives the keyword-stuffed page **92.10**, about 20x the honest short title. BM25 gives it **3.60**, below the short title at **5.51**, because term frequency saturates and long documents are normalised.',
      'The same term gets IDF **9.12** on one shard and **3.92** on another; the global value is **4.60**. That is why tiny or skewed shards rank inconsistently and `dfs_query_then_fetch` exists.',
      'RRF puts **d1** and **d3** on top because they appear in both lists, without comparing BM25 and cosine scores directly.',
      'Edge n-grams turn 24 distinct words into 105 grams and **4.5x** the postings: autocomplete is fast because it pays at index time.',
    ],
    tryNext: [
      'Change the BM25 `b` to 0.0 (no length normalisation) and see the stuffed page climb.',
      'In section 4, set both shards to 500 documents containing the term and confirm the local IDF equals the global one.',
      'Change RRF k from 60 to 1 and watch rank 1 in a single list dominate the fused order.',
      'Limit edge grams to a minimum of 2 characters (start the range at 2) and compare the postings multiplier.',
    ],
    realTool: {
      title: 'Optional: LIKE vs pg_trgm vs full-text search in Postgres (Docker)',
      prereqs: ['Docker.', 'About 1 GB free memory.'],
      files: [
        {
          name: 'search.sql',
          lang: 'sql',
          code: `CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE TABLE products (id serial PRIMARY KEY, title text NOT NULL);
INSERT INTO products (title)
SELECT 'item ' || g || CASE WHEN g % 1000 = 0 THEN ' horse saddle' WHEN g % 700 = 0 THEN ' horseshoe magnet' ELSE ' red trail shoe' END
FROM generate_series(1, 200000) g;
ANALYZE products;
-- 1. No index: every row is read
EXPLAIN (COSTS OFF) SELECT count(*) FROM products WHERE title LIKE '%horse%';
SELECT count(*) AS like_matches FROM products WHERE title LIKE '%horse%';
-- 2. Trigram index: same LIKE, now an index scan
CREATE INDEX products_title_trgm ON products USING gin (title gin_trgm_ops);
EXPLAIN (COSTS OFF) SELECT count(*) FROM products WHERE title LIKE '%horse%';
-- 3. Full-text search: whole words after stemming, ranked
ALTER TABLE products ADD COLUMN tsv tsvector GENERATED ALWAYS AS (to_tsvector('english', title)) STORED;
CREATE INDEX products_tsv ON products USING gin (tsv);
SELECT count(*) AS fts_matches FROM products WHERE tsv @@ plainto_tsquery('english', 'horses');
SELECT title, round(ts_rank(tsv, q)::numeric, 3) AS rank FROM products, plainto_tsquery('english', 'horse saddle') q WHERE tsv @@ q ORDER BY rank DESC, id LIMIT 3;
-- 4. Typo tolerance with trigram similarity
SELECT similarity('saddle', 'sadle') AS sim, 'saddle' % 'sadle' AS is_similar;`,
        },
      ],
      run: [
        'docker run -d --name pgsearch -e POSTGRES_PASSWORD=pw postgres:16',
        'sleep 5 && docker exec -i pgsearch psql -U postgres -X -q < search.sql',
        'docker rm -f pgsearch',
      ],
      expected: [
        "The first plan is a `Seq Scan on products` with `Filter: (title ~~ '%horse%'::text)`, and `like_matches` is **457** (200 horse + 257 horseshoe rows).",
        'After the trigram index, the same LIKE uses `Bitmap Index Scan on products_title_trgm` (the planner may still choose a scan on tiny tables).',
        "`fts_matches` is **200**: the stemmed query 'horses' matches 'horse' but not 'horseshoe'.",
        "`similarity('saddle', 'sadle')` is about **0.625** and the `%` operator returns true, which is typo tolerance from trigrams.",
      ],
    },
  },
  math: {
    question:
      'Size a product search cluster: 50 million products, 20 million searches per day, and a planned hybrid search with 768-dimension embeddings. How many primary shards, how many shard copies, and how much memory for vectors?',
    assumptions: [
      'Average indexed document 2 KB of JSON source (assumption).',
      'On-disk index about 1.2x the source size including inverted index and doc values (varies a lot with mapping; measure).',
      'Target 30 GB per primary shard, inside the commonly cited 10–50 GB range.',
      'One replica per primary.',
      'Peak traffic 3x the daily average.',
      'Vectors stored as float32 (4 bytes per dimension) or int8 after quantization (1 byte); HNSW graph overhead not included.',
    ],
    steps: [
      { say: 'Source data (KB to GB: divide by 1e6)', expr: '50e6 * 2 / 1e6', value: 100, unit: 'GB' },
      { say: 'Index size on disk at 1.2x', expr: 's1 * 1.2', value: 120, unit: 'GB' },
      { say: 'Primary shards at 30 GB each', expr: 's2 / 30', value: 4, unit: 'primaries' },
      { say: 'Shard copies with one replica', expr: 's3 * 2', value: 8, unit: 'shards' },
      { say: 'Peak searches per second', expr: '20e6 / 86400 * 3', value: 694.4, unit: 'QPS' },
      { say: 'Shard-level queries per second (each search fans out to every primary)', expr: 's5 * s3', value: 2777.8, unit: 'shard queries/s' },
      { say: 'Vector memory as float32 (bytes to GB)', expr: '50e6 * 768 * 4 / 1e9', value: 153.6, unit: 'GB' },
      { say: 'Vector memory with int8 quantization', expr: 's7 / 4', value: 38.4, unit: 'GB' },
    ],
    answer:
      'About **120 GB** of index fits in **4 primaries** (30 GB each), **8 shard copies** with one replica, spread over at least 3 nodes. Peak **~700 QPS** becomes **~2,800 shard queries/s**; replicas share that load. Vectors are the real memory driver: **~154 GB** as float32 vs **~38 GB** with int8 quantization, so quantize or plan nodes around vector RAM.',
    sanity:
      'Each shard copy sees roughly 2,800 / 8 ≈ 350 queries/s if replicas share load evenly, a plausible load for a well-sized node with the hot data in page cache. 2 KB × 50M = 100 GB matches a typical catalogue; if documents carry long descriptions, recompute s1.',
  },
  practice: [
    {
      q: "An app runs `WHERE name ILIKE '%smi%'` on a 30M-row users table and the primary CPU spikes on every keystroke. Smallest effective fix?",
      options: [
        'Add a B-tree index on name',
        'Add a pg_trgm GIN index on name (and debounce input)',
        'Move all user data to Elasticsearch',
        'Increase connection pool size',
      ],
      answer: 1,
      why: 'A B-tree cannot serve a leading wildcard. A trigram GIN index lets Postgres answer substring LIKE/ILIKE from the index without adding a new system.',
    },
    {
      q: 'Users searching "laptops" get no results although "laptop" works. Most likely cause?',
      options: ['Too few shards', 'Refresh interval too long', 'BM25 k1 too low', 'The field lacks stemming or the query uses a different analyzer'],
      answer: 3,
      why: 'Plural and singular forms match only if the analyzer stems both sides the same way. Check with the `_analyze` API.',
    },
    {
      q: 'Queries mix exact part numbers ("XJ-4410") and descriptions ("quiet fan for small office"). Best retrieval approach?',
      options: ['Hybrid: BM25 plus vector search fused with RRF', 'Vector search only', 'BM25 only with more synonyms', 'SQL LIKE on both fields'],
      answer: 0,
      why: 'BM25 handles exact identifiers; vectors handle paraphrases. RRF merges the two ranked lists without calibrating scores.',
    },
    {
      q: 'An API lets clients page to result 50,000 with `from` and `size`; requests fail and nodes run hot. Fix?',
      options: ['Raise index.max_result_window to 100,000', 'Switch to search_after with a sort tiebreaker (and PIT)', 'Add more replicas', 'Cache every page'],
      answer: 1,
      why: 'Deep from + size makes every shard sort from + size hits. search_after costs the same per page at any depth.',
    },
    {
      q: 'You must change the analyzer on a live 200 GB index with no downtime. Plan?',
      options: [
        'Update the mapping in place',
        'Close the index, change settings, reopen',
        'New index with new analyzer, backfill + catch up from CDC, atomic alias swap',
        'Delete and recreate overnight',
      ],
      answer: 2,
      why: 'Index-time analysis is baked into segments, so existing docs need reindexing. Alias swap keeps serving and allows rollback.',
    },
  ],
  rapidFire: [
    {
      q: 'Why is an inverted index fast?',
      a: 'It maps each term to a sorted list of document ids, so a query reads only the postings for its terms and intersects them, instead of scanning every document.',
    },
    {
      q: 'BM25 vs TF-IDF in one line?',
      a: 'BM25 saturates term frequency (k1, default 1.2) and normalises by document length (b, default 0.75), so repeating a word or writing a long page does not keep raising the score.',
    },
    {
      q: 'Why is search "near real time"?',
      a: 'Writes are durable in the translog on acknowledgement but become visible only when a refresh opens a new segment, by default about every second in Elasticsearch.',
    },
    {
      q: 'How do you keep search in sync with the database?',
      a: 'Treat the database as truth, stream changes with CDC (or an outbox) through a log to an indexer, use external versions to ignore stale events, monitor lag and keep a full rebuild path.',
    },
    {
      q: 'When is Postgres full-text search enough?',
      a: 'Up to millions of rows, modest QPS and simple ranking, when one system and transactional consistency matter more than relevance tuning, facets and scale-out.',
    },
  ],
  scenarios: [
    {
      prompt:
        'Design product search for an online store with 5 million products: keyword search, filters (brand, price, size), autocomplete and sorting by relevance or price.',
      level: 'SDE-2',
      clarify: [
        'Query volume and peak? Languages? How fresh must price and stock be in results?',
        'Which filters and sort orders are required? Personalisation now or later?',
        'Is the product database the source of truth, and how do changes happen (admin edits, feeds)?',
      ],
      estimate: [
        '5M × ~2 KB ≈ 10 GB source, ~12 GB index: one primary shard (or two) with replicas is enough.',
        'Assume 5M searches/day → ~58 QPS average, ~175 QPS peak; autocomplete adds several requests per search.',
      ],
      design: [
        'Postgres stays the source of truth; CDC (Debezium → Kafka) feeds an indexer that writes versioned docs to an Elasticsearch or OpenSearch index behind an alias.',
        'Mapping: `title` and `description` with an English analyzer and synonyms; `brand.keyword`, `category`, `price`, `size` for filters and facets; `title.autocomplete` with edge n-grams.',
        'Query: `multi_match` with `title^3`, filters in a `bool.filter`, aggregations for facets, `function_score` for sales popularity; search_after for paging.',
        'Stock and price change often: keep them as small partial updates in batches, or check them at render time from a cache.',
      ],
      failures: [
        'Analyzer mismatch after a mapping change: regression test of known queries before alias swap.',
        'CDC lag: alert on end-to-end lag; newly created items shown from the database on the seller page.',
      ],
      tradeoffs: [
        'A dedicated engine adds a cluster to run but removes search load from the database and gives facets and relevance.',
        'Popularity boosts improve conversion but can bury new products; add a freshness boost or exploration slots.',
      ],
      signal:
        'Separates source of truth from the derived index, designs mapping per field use, and plans freshness, paging and evaluation, not only the happy-path query.',
    },
    {
      prompt:
        'A support knowledge base with 200 million documents uses BM25 only. Leadership wants semantic search to cut "no answer found" tickets. Plan hybrid search and roll it out safely.',
      level: 'SDE-3',
      clarify: [
        'Current zero-result rate, click-through and ticket deflection metrics? Is there a judged query set?',
        'Latency budget (p99) and query volume? Languages?',
        'Document update rate and access control (per-tenant or per-user permissions)?',
      ],
      estimate: [
        'Chunking to ~2 chunks per document → 400M vectors; at 768 dims int8 ≈ 307 GB of vector memory before graph overhead, so the vector index needs dedicated nodes.',
        'Embedding 400M chunks at 2,000 chunks/s per GPU worker ≈ 56 hours on one worker; 8 workers ≈ 7 hours (approximation; measure your model).',
      ],
      design: [
        'Offline embedding pipeline writes vectors into a new index version; queries embed on the fly with a cached encoder.',
        'Retrieval: BM25 top 100 and kNN top 100 with the same permission and language filters, fused with RRF; optional cross-encoder rerank of the top 50 for the answer panel.',
        'Evaluation gate: NDCG@10 on a judged set must beat BM25; then A/B test on 5% traffic with zero-result rate, click-through and ticket deflection as guardrails.',
        'Roll out by alias swap per tenant or language, keeping the BM25-only path as the fallback when the vector tier is slow.',
      ],
      failures: [
        'Vector tier exceeds memory and p99 spikes: quantize, partition by tenant, fall back to BM25 on timeout.',
        'Relevance regression on exact error codes: hybrid keeps BM25, and the judged set includes identifier queries.',
      ],
      tradeoffs: [
        'Hybrid costs two retrievals and an embedding pipeline in exchange for recall on paraphrased questions.',
        'A reranker improves the top results but adds tens of milliseconds and model-serving operations.',
      ],
      diagram: {
        title: 'Hybrid with a safe fallback',
        alt: 'The query is embedded and sent to a vector index while BM25 runs in parallel. RRF fuses both lists and an optional reranker orders the top 50. If the vector side times out, BM25 results are returned alone.',
        art: `
 query --> BM25 top 100 ------------.
   |                                 v
   '--> encoder --> kNN top 100 --> RRF --> rerank 50 --> top 10
                    (timeout? skip) ^
                    BM25 only ------'
`,
      },
      signal:
        'Leads with measurement (judged set, guardrail metrics), sizes vector memory, keeps lexical search for identifiers, and ships behind aliases with a fallback.',
    },
  ],
  sources: [
    {
      title: 'Elasticsearch similarity module (BM25 k1 and b defaults)',
      url: 'https://www.elastic.co/guide/en/elasticsearch/reference/current/index-modules-similarity.html',
    },
    { title: 'Elasticsearch near real-time search (refresh)', url: 'https://www.elastic.co/guide/en/elasticsearch/reference/current/near-real-time.html' },
    { title: 'Elasticsearch reciprocal rank fusion', url: 'https://www.elastic.co/guide/en/elasticsearch/reference/current/rrf.html' },
    {
      title: 'Elasticsearch paginate search results (search_after, 10,000 limit)',
      url: 'https://www.elastic.co/guide/en/elasticsearch/reference/current/paginate-search-results.html',
    },
    { title: 'Elasticsearch size your shards', url: 'https://www.elastic.co/guide/en/elasticsearch/reference/current/size-your-shards.html' },
    {
      title: 'Elasticsearch aliases (atomic swaps, reindex without downtime)',
      url: 'https://www.elastic.co/guide/en/elasticsearch/reference/current/aliases.html',
    },
    {
      title: 'Elasticsearch search API (search_type dfs_query_then_fetch)',
      url: 'https://www.elastic.co/guide/en/elasticsearch/reference/current/search-search.html',
    },
    { title: 'Elasticsearch edge n-gram tokenizer', url: 'https://www.elastic.co/guide/en/elasticsearch/reference/current/analysis-edgengram-tokenizer.html' },
    {
      title: 'Elasticsearch fuzzy query (Levenshtein, AUTO)',
      url: 'https://www.elastic.co/guide/en/elasticsearch/reference/current/query-dsl-fuzzy-query.html',
    },
    { title: 'Elasticsearch kNN search', url: 'https://www.elastic.co/guide/en/elasticsearch/reference/current/knn-search.html' },
    { title: 'PostgreSQL pg_trgm', url: 'https://www.postgresql.org/docs/current/pgtrgm.html' },
    { title: 'PostgreSQL text search index types (GIN preferred)', url: 'https://www.postgresql.org/docs/current/textsearch-indexes.html' },
    { title: 'pgvector (HNSW and IVFFlat in Postgres)', url: 'https://github.com/pgvector/pgvector' },
    { title: 'Malkov and Yashunin: HNSW graphs (arXiv 1603.09320)', url: 'https://arxiv.org/abs/1603.09320' },
  ],
};

export default c;
