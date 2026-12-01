import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'monitor',
  eli5: {
    analogy: 'The dashboard, black box and smoke alarms of an aircraft',
    story: [
      'A pilot cannot step outside to look at the engines. Instead the cockpit has gauges (speed, fuel, engine temperature), a flight recorder that writes down what happened, and alarms that sound only when something needs the crew right now.',
      'Monitoring gives a software system the same three things. **Metrics** are the gauges: cheap numbers over time. **Logs** are the flight recorder: a detailed note for each event. **Traces** follow one passenger’s journey through every gate and desk, so you can see where the time went.',
      'Without it, the first sign of trouble is an angry customer. Engineers guess, SSH into servers and read files by hand while the outage grows.',
      'The hard part is the alarms. A cockpit that beeps for every small bump teaches pilots to ignore beeps. Good alarms fire when **passengers** are affected (slow or failing requests) and stay quiet for harmless noise.',
    ],
    mapping: [
      {
        everyday: 'Gauges on the dashboard',
        technical: '**Metrics**: numeric time series with labels, such as request rate, error ratio and latency histograms.',
      },
      { everyday: 'The flight recorder', technical: '**Logs**: structured, timestamped event records with a request or trace id.' },
      {
        everyday: 'Following one passenger through the airport',
        technical: '**Distributed tracing**: spans for each hop of one request, linked by a trace id.',
      },
      { everyday: 'The on-time promise to passengers', technical: 'An **SLO**: a target such as 99.9% of requests succeed within 300 ms over 30 days.' },
      { everyday: 'Alarm only when passengers are at risk', technical: '**Symptom-based alerting** on SLO **burn rate**, not on every CPU spike.' },
      {
        everyday: 'A test passenger who flies the route every hour',
        technical: '**Synthetic monitoring**: scripted probes that act like a user from outside.',
      },
    ],
    terms: [
      { term: 'Time series', means: 'A metric name plus one set of label values, with a value sampled over time.' },
      { term: 'Cardinality', means: 'The number of distinct time series, which is the product of the distinct values of each label.' },
      { term: 'Histogram', means: 'Counts of observations per value range (bucket). Buckets can be summed across hosts to estimate percentiles.' },
      { term: 'SLI', means: 'Service level indicator: the measured ratio, for example good requests divided by all requests.' },
      { term: 'Error budget', means: 'What the SLO allows to fail: 0.1% of requests for a 99.9% SLO, or about 43 minutes of full outage per 30 days.' },
      {
        term: 'Burn rate',
        means: 'How fast the error budget is being spent compared with spending it evenly over the window. A rate of 1 uses it up exactly at the end.',
      },
      { term: 'Span', means: 'One timed operation inside a trace, with a parent span, attributes and status.' },
      { term: 'Sampling', means: 'Keeping only some traces (or logs) to control cost, decided at the start (head) or after the trace finishes (tail).' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'From an instrumented request to a page',
      alt: 'A service instrumented with OpenTelemetry exposes metrics, writes structured logs and emits spans. Prometheus scrapes metrics and evaluates SLO burn-rate rules, sending alerts to Alertmanager, which groups and routes them to on-call. A log agent ships logs to a log store. The OpenTelemetry Collector tail-samples spans into a trace store. Grafana shows all three and links from a metric exemplar to a trace.',
      art: `
 service (OTel SDK, /metrics, JSON logs + trace_id)
   | metrics          | logs             | spans
   v                  v                  v
 Prometheus <-scrape  log agent        OTel Collector
   | SLO burn rules   |                  | tail sampling
   v                  v                  v
 Alertmanager       log store          trace store
   | group, route     '------ Grafana -----'
   v                   dashboards, exemplar -> trace
 on-call page
`,
    },
    layers: [
      {
        layer: 'Protocol',
        detail:
          '**Instrumentation.** Libraries and the **OpenTelemetry SDK** record counters, histograms, logs and spans inside the process. Context (trace id, span id) travels between services in the W3C `traceparent` header so every signal for one request can be joined.',
      },
      {
        layer: 'Network',
        detail:
          '**Collection.** Metrics are **pulled** (Prometheus scrapes `/metrics` every 15–60 s) or **pushed** (OTLP to a collector or agent). Logs are tailed by agents. Spans are batched and exported to a collector, which can filter, enrich and sample.',
      },
      {
        layer: 'Disk',
        detail:
          '**Storage.** A **time-series database** compresses samples heavily; Prometheus documents an average of only 1–2 bytes per sample. Logs go to an indexed or label-indexed store, traces to a trace store keyed by trace id. Each has its own retention and cost model.',
      },
      {
        layer: 'Control plane',
        detail:
          '**Evaluation.** **Recording rules** precompute expensive queries; **alerting rules** evaluate conditions on a fixed interval and send firing alerts to **Alertmanager**, which deduplicates, groups, inhibits and routes them.',
      },
      {
        layer: 'Data structure',
        detail:
          '**Presentation.** Dashboards answer "is it broken and where?" Exemplars link a latency bucket to a sample trace id, and trace ids in logs let you jump from a span to the matching log lines.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Signals: metrics, logs and traces',
      intro:
        'Each signal answers a different question at a different cost. Metrics say **that** something is wrong, traces say **where**, and logs say **why**. Production systems need all three, joined by ids.',
      strategies: [
        {
          name: 'Metrics (labelled time series)',
          plain: 'Count and measure things in the process and store just the numbers over time, with a few labels to slice them.',
          how: [
            'Use counters (requests, errors), gauges (queue depth, memory) and histograms (latency, size).',
            'Add labels with bounded values only: service, endpoint, method, status class.',
            'Expose them for scraping or push via OTLP; query rates with functions like `rate()` over a window.',
            'Keep raw high-resolution data for days or weeks; downsample for long-term trends.',
          ],
          diagram: {
            title: 'One metric, many series',
            alt: 'The metric http_requests_total is split by labels into several series, one per combination of service, method and status, each with its own counter values over time.',
            art: `
 http_requests_total{svc="cart",method="GET",code="200"} 9120
 http_requests_total{svc="cart",method="GET",code="500"}   14
 http_requests_total{svc="pay", method="POST",code="200"} 4410
 rate(...[5m]) by (svc, code)  -> requests per second
`,
          },
          pros: [
            'Cheap to store and query; fixed cost per series, not per request.',
            'Ideal for dashboards, alerting and trends.',
            'Aggregate well across hosts.',
          ],
          cons: ['No per-request detail.', 'High-cardinality labels multiply series and cost.', 'Coarse resolution can hide short spikes.'],
          useCases: ['Service health dashboards and SLO alerts.', 'Capacity planning and autoscaling signals.'],
          avoidWhen: 'You need per-user or per-request detail; use logs or traces and keep metric labels bounded.',
        },
        {
          name: 'Latency histograms and percentiles (not averages)',
          plain: 'Record how many requests fell into each latency range, then read percentiles such as p99, instead of trusting the average.',
          how: [
            'Use a histogram with buckets around your SLO threshold (for example 50, 100, 250, 500 ms, 1 s).',
            'Sum bucket counters across hosts first, then estimate the percentile (`histogram_quantile`).',
            'Do not average per-host p99s or use client-side summaries when you need fleet-wide percentiles: quantiles cannot be aggregated.',
            'Track the share of requests under the SLO threshold directly (`le="0.3"` bucket / total) as the latency SLI.',
          ],
          diagram: {
            title: 'Merge buckets, then compute p99',
            alt: 'Cumulative bucket counts for host A and host B are added bucket by bucket. The sum reaches 99,000 of 100,000 requests in the 100 ms bucket, so the fleet p99 is at most 100 ms. Averaging the two host p99 values gives 1,299 ms, a misleading number.',
            art: `
 le (ms)   <=50   <=100  <=1000  <=2500   +Inf
 host A   44,655  89,815  89,833  89,958  90,000
 host B    4,821   9,527   9,570   9,897  10,000
 sum      49,476  99,342  99,403  99,855 100,000
 99% of 100,000 = 99,000 -> first reached in <=100 bucket
 avg(p99 A, p99 B) = 1,299 ms   <- wrong (see lab)
`,
          },
          pros: ['Shows the tail that users actually feel.', 'Aggregatable across instances and time.', 'Directly measures "fraction under X ms".'],
          cons: ['Percentile accuracy limited by bucket boundaries.', 'Each bucket is another series (cardinality).'],
          useCases: ['Latency SLIs and dashboards.', 'Request and payload size distributions.'],
          avoidWhen: 'Never use averages alone for latency; even a simple service should export a histogram.',
        },
        {
          name: 'Structured logs with correlation ids',
          plain: 'Write each event as a JSON record with fixed fields and the request’s trace id, so logs can be searched and joined.',
          how: [
            'Log key-value fields (`level`, `service`, `route`, `status`, `duration_ms`, `trace_id`) instead of free text.',
            'Inject `trace_id` and `span_id` from the current trace context automatically.',
            'Ship via an agent (Fluent Bit, Vector, OTel Collector) with buffering and backpressure.',
            'Set levels and sampling: keep all errors and audit events, sample verbose info logs, keep debug off in production.',
          ],
          diagram: {
            title: 'A log line you can query and join',
            alt: 'A JSON log record includes level, service, route, status, duration and trace id. The trace id links it to the matching trace in the trace store.',
            art: `
 {"ts":"2026-05-01T10:02:03Z","level":"error",
  "svc":"pay","route":"/charge","status":502,
  "duration_ms":3012,"trace_id":"4bf92f35..."}
        |
        '--> open trace 4bf92f35... in the trace UI
`,
          },
          pros: ['Full detail for debugging and audits.', 'Queryable by any field.', 'Joins to traces through the trace id.'],
          cons: ['Most expensive signal per request at volume.', 'Easy to leak secrets or personal data.', 'Pipelines can drop data under load.'],
          useCases: ['Error investigation and audit trails.', 'Security events and business events.'],
          avoidWhen: 'You want counts or rates; derive a metric instead of counting log lines at query time.',
        },
        {
          name: 'Distributed tracing (OpenTelemetry, W3C trace context)',
          plain: 'Give each request an id, pass it to every service it touches, and record a timed span at each hop.',
          how: [
            'The edge creates a trace id; each service starts a span and propagates `traceparent` on outgoing calls and messages.',
            'Spans carry timing, status and attributes (route, db statement shape, peer service).',
            'An exporter batches spans to a collector, which samples and forwards them to a trace store (Jaeger, Tempo, a vendor).',
            'Use the waterfall view to find the slow or failing hop; derive RED metrics from spans if needed.',
          ],
          diagram: {
            title: 'One trace, many spans',
            alt: 'A checkout request takes 820 ms. The waterfall shows the API span, a cart call of 40 ms, a payment call of 700 ms with a slow database query inside it, and an email publish of 15 ms.',
            art: `
 trace 4bf92f35  checkout  820 ms
 |-- api /checkout          [==========================]
 |   |-- cart.get           [=]  40 ms
 |   |-- pay.charge             [=====================] 700
 |   |   '-- db UPDATE          [=================] 610 ms
 |   '-- queue publish email                        [] 15
`,
          },
          pros: ['Shows exactly where time is spent across services.', 'Reveals fan-out, retries and N+1 calls.', 'Vendor-neutral with OpenTelemetry.'],
          cons: ['Instrumentation must propagate context everywhere (queues, threads).', 'Volume forces sampling.', 'Storage and collector cost.'],
          useCases: ['Microservices latency debugging.', 'Dependency maps and critical-path analysis.'],
          avoidWhen: 'A single monolith with no remote calls; profiling and logs may tell you more for less.',
        },
        {
          name: 'Exemplars linking metrics to traces',
          plain: 'Attach a sample trace id to a metric data point, so a spike on a graph has a click-through to a real slow request.',
          how: [
            'When a histogram observation is recorded inside a traced request, store the trace id as an exemplar.',
            'The TSDB keeps a few exemplars per series alongside the samples.',
            'Dashboards show exemplars as points on the latency graph; clicking opens the trace.',
            'Requires the trace to have been kept by sampling (tail sampling should keep slow traces).',
          ],
          diagram: {
            title: 'From a spike to a trace in one click',
            alt: 'A latency graph shows a p99 spike. A star on the spike is an exemplar holding a trace id; clicking it opens the trace waterfall.',
            art: `
 p99 latency
 2s |          *  <- exemplar trace_id=9a1c...
 1s |         / \\
    |  ______/   \\______
    +---------------------> time
          click * -> trace 9a1c... waterfall
`,
          },
          pros: ['Removes the "find a matching trace" search step.', 'Cheap: a few ids per series.'],
          cons: ['Only as useful as trace retention and sampling.', 'Needs support across SDK, TSDB and dashboards.'],
          useCases: ['Latency incident triage.', 'Linking error-rate spikes to example failures.'],
          avoidWhen: 'Traces are not collected or retained; fix tracing first.',
        },
      ],
    },
    {
      name: 'What to measure: RED, USE, golden signals and synthetic probes',
      intro:
        'Methods give you a checklist so dashboards and alerts are consistent across teams. Request-driven services, resources and the outside-in user view each need a different lens.',
      strategies: [
        {
          name: 'RED method (rate, errors, duration) for services',
          plain: 'For every service or endpoint, track how many requests arrive, how many fail and how long they take.',
          how: [
            'Rate: requests per second per service and route.',
            'Errors: failed requests per second or as a ratio (define "failed": 5xx, timeouts, business failures).',
            'Duration: latency histogram per route.',
            'Build the same three panels for every service so on-call reads any dashboard the same way.',
          ],
          diagram: {
            title: 'Three panels per service',
            alt: 'A service dashboard row shows request rate, error ratio and latency percentiles side by side, repeated for each service.',
            art: `
 service  | Rate (req/s) | Errors (%) | Duration p50/p99
 cart     |     1,200    |    0.05    |   18 / 95 ms
 pay      |       300    |    1.80 !  |   90 / 2,400 ms !
 search   |     2,400    |    0.01    |   35 / 180 ms
`,
          },
          pros: ['Simple, uniform, user-centric for request-driven services.', 'Maps directly to availability and latency SLIs.'],
          cons: ['Says nothing about resources that are about to run out.', 'Batch and streaming jobs need other signals (lag, throughput).'],
          useCases: ['HTTP and RPC microservices.', 'API gateways and edge proxies.'],
          avoidWhen: 'Monitoring hardware or queues on their own; use USE or lag-based signals there.',
        },
        {
          name: 'USE method (utilization, saturation, errors) for resources',
          plain: 'For every resource (CPU, memory, disk, network, pools), check how busy it is, how much work is waiting and whether it reports errors.',
          how: [
            'Utilization: share of time or capacity in use (CPU busy, pool connections in use).',
            'Saturation: queued or waiting work (run-queue length, pool wait time, disk queue depth).',
            'Errors: device or resource errors (disk errors, dropped packets, pool timeouts).',
            'Walk every resource in the request path, including software resources like thread and connection pools.',
          ],
          diagram: {
            title: 'One checklist per resource',
            alt: 'A table lists CPU, memory, disk, network and the database connection pool with utilization, saturation and error values. The connection pool shows high saturation.',
            art: `
 resource      | Utilization | Saturation      | Errors
 CPU           |    55%      | runq 0.8/core   | -
 memory        |    70%      | swap 0          | OOM 0
 disk          |    40%      | queue 1         | 0
 DB conn pool  |   100%      | 35 waiting  !   | timeouts 12
`,
          },
          pros: ['Finds bottlenecks quickly and systematically.', 'Catches saturation before user-facing errors.'],
          cons: ['Resource metrics are causes, not symptoms: poor paging signals.', 'Needs per-resource knowledge to interpret.'],
          useCases: ['Performance investigations and capacity planning.', 'Infrastructure and database hosts.'],
          avoidWhen: 'Choosing what to page on; page on user symptoms and use USE for diagnosis.',
        },
        {
          name: 'Four golden signals (latency, traffic, errors, saturation)',
          plain: 'Google’s SRE book suggests four signals for any user-facing system: latency, traffic, errors and saturation.',
          how: [
            'Latency: separate successful and failed request latency (fast errors can make latency look good).',
            'Traffic: demand, such as requests per second or sessions.',
            'Errors: explicit, implicit (wrong content) and policy failures (slower than promised).',
            'Saturation: how full the most constrained resource is, often predicted ahead (disk full in 4 hours).',
          ],
          diagram: {
            title: 'RED plus saturation',
            alt: 'The golden signals combine the RED signals of rate, errors and duration with one saturation signal from the USE method.',
            art: `
 traffic  ~ Rate        errors ~ Errors
 latency  ~ Duration    saturation ~ the S in USE
 = RED for the service  + the tightest resource
`,
          },
          pros: ['Small, well-known set for interviews and dashboards.', 'Covers both symptoms and the leading resource limit.'],
          cons: ['Still needs precise definitions of "error" and "saturation" per service.', 'Not a replacement for SLOs.'],
          useCases: ['Default top-row dashboard for any service.', 'Design-review checklist.'],
          avoidWhen: 'Treating it as a full monitoring plan; it says what to watch, not when to page.',
        },
        {
          name: 'Synthetic monitoring (black-box probes and canaries)',
          plain: 'Run a script that behaves like a user from outside your network on a schedule, and alert when it fails.',
          how: [
            'Probe key journeys (login, search, checkout) or endpoints every 1–5 minutes from several regions.',
            'Assert on status, content and latency, not just a TCP connect.',
            'Alert when several locations fail in consecutive runs to avoid paging on one network blip.',
            'Use dedicated test accounts and mark synthetic traffic so it can be excluded from business metrics.',
          ],
          diagram: {
            title: 'Outside-in probes from three regions',
            alt: 'Probes in three regions call the public endpoint every minute. An alert fires only if two of three fail for two runs in a row.',
            art: `
 probe us-east --.
 probe eu-west --+--> https://shop.example/checkout
 probe ap-south -'       assert 200, "Order placed", < 2s
 alert: 2 of 3 regions fail, 2 runs in a row
`,
          },
          pros: ['Detects outages with zero real traffic (nights, new regions).', 'Covers DNS, TLS, CDN and load balancers that server metrics miss.'],
          cons: ['Only tests scripted paths.', 'Brittle scripts produce false alarms.', 'Test data needs cleanup.'],
          useCases: ['Public endpoints and critical journeys.', 'Third-party dependency checks.'],
          avoidWhen: 'As the only signal; probes sample a few paths, real-user SLIs cover the rest.',
        },
      ],
    },
    {
      name: 'Alerting: SLOs, burn rates and routing',
      intro:
        'Alerting decides who wakes up. Pages should be rare, urgent and actionable; everything else becomes a ticket or a dashboard. SLOs give a shared, measurable definition of "bad enough".',
      strategies: [
        {
          name: 'Static threshold alerts on causes (anti-pattern for paging)',
          plain: 'Page when CPU is above 80% or when the 5-minute error rate crosses 1%.',
          how: [
            'Write a rule per metric with a fixed threshold and a short `for:` duration.',
            'Each team adds rules for every resource it can think of.',
            'Thresholds are guessed and rarely revisited.',
          ],
          diagram: {
            title: 'Pages that do not match user pain',
            alt: 'CPU at 85% pages although users are fine. A one-minute deploy blip pages. A slow 0.3% error rate for three days never pages although it burns 30% of the budget.',
            art: `
 CPU 85%, users fine          -> PAGE  (noise)
 1-minute deploy blip 50%     -> PAGE  (noise)
 0.3% errors for 3 days       -> nothing (30% budget gone)
`,
          },
          pros: ['Easy to write and understand.', 'Still useful for hard limits (disk 95% full, certificate expiring).'],
          cons: ['Pages on harmless spikes and misses slow burns.', 'Thresholds do not relate to what users were promised.'],
          useCases: ['Ticket-level warnings on resources.', 'Hard capacity cliffs.'],
          avoidWhen: 'Choosing what wakes people up; page on SLO burn instead.',
        },
        {
          name: 'SLOs and error budgets',
          plain: 'Agree on a target for good requests over a window, and treat the allowed failures as a budget to spend on releases and risk.',
          how: [
            'Pick SLIs users feel: availability (good / valid requests) and latency (share under a threshold).',
            'Set an SLO, for example 99.9% over 30 days; the error budget is the remaining 0.1%.',
            'Measure from where users are (load balancer or client), not only inside the service.',
            'Agree a policy: when the budget is spent, freeze risky releases and spend time on reliability.',
          ],
          diagram: {
            title: '99.9% over 30 days',
            alt: 'A 30-day window allows 0.1% bad requests, which equals 43.2 minutes of full outage. A budget bar shows 30% spent.',
            art: `
 SLO 99.9% / 30 days -> budget 0.1% of requests
                     = 43.2 min of full outage
 budget: [#########.....................]  30% spent
 policy: < 0% left -> freeze risky deploys
`,
          },
          pros: ['Aligns engineering and product on "reliable enough".', 'Turns reliability into a measurable trade-off with velocity.'],
          cons: ['Choosing good SLIs takes iteration.', 'Needs leadership support for the budget policy.'],
          useCases: ['User-facing services and APIs.', 'Platform teams offering internal services.'],
          avoidWhen: 'Very low traffic, where a handful of failures swings the ratio; use synthetic probes and longer windows.',
        },
        {
          name: 'Multiwindow, multi-burn-rate alerts',
          plain: 'Page when the error budget is burning fast over both a long and a short window, and open a ticket for slow burns.',
          how: [
            'Burn rate = observed error ratio / allowed error ratio (for 99.9%, 1% errors is burn rate 10).',
            'Page if burn rate > 14.4 over 1 h (2% of a 30-day budget) **and** over 5 min; page if > 6 over 6 h **and** 30 min.',
            'Ticket if burn rate > 1 over 3 days (and a short window).',
            'The short window (about 1/12 of the long one) makes the alert stop soon after the problem stops.',
          ],
          diagram: {
            title: 'Long window for significance, short for reset',
            alt: 'During a 10-minute incident at 15% errors, the 5-minute average rises at once and the 1-hour average crosses 14.4 after about 6 minutes. The alert fires when both are above. It clears when the 5-minute window drops, at minute 74, while the 1-hour window alone would stay high until minute 124.',
            art: `
 error %  15 |   ##########            incident: min 60-69
 threshold   |- - - - - - - - - - -   14.4 x 0.1% = 1.44%
 1h avg      |     /''''''''''''''''\\___  clears min 124
 5m avg      |  /''''''''''\\            clears min 74
 page = 1h > 1.44% AND 5m > 1.44%  -> fires 65, clears 74
`,
          },
          pros: ['Pages only for significant budget loss.', 'Catches both fast outages and slow burns (as tickets).', 'Resets quickly once fixed.'],
          cons: ['More rules and recording rules per SLO.', 'Needs enough traffic for stable ratios.'],
          useCases: ['Primary paging policy for SLO-backed services.', 'Standard SLO tooling (Sloth, Pyrra, vendor SLO features).'],
          avoidWhen: 'There is no agreed SLO yet; define the SLI first.',
        },
        {
          name: 'Alert grouping, inhibition and routing (Alertmanager)',
          plain: 'Bundle related alerts into one notification, mute alerts caused by a bigger known problem, and send each to the right team.',
          how: [
            'Group by labels such as `alertname`, `cluster`, `service` so 200 failing pods become one page.',
            'Inhibit: if "cluster unreachable" fires, suppress the per-service alerts in that cluster.',
            'Route by `team` and `severity` labels to the owning on-call rotation; tickets for low severity.',
            'Silence during planned maintenance; every page links to a runbook and a dashboard.',
          ],
          diagram: {
            title: 'Many alerts, one actionable page',
            alt: 'Two hundred pod alerts and one cluster-down alert enter Alertmanager. Inhibition suppresses the pod alerts and grouping produces one page to the platform team.',
            art: `
 200 x PodDown{cluster=eu1} --.
 1   x ClusterDown{eu1}     --+--> Alertmanager
                               | inhibit PodDown by ClusterDown
                               | group by cluster
                               v
                1 page -> team=platform (+ runbook link)
`,
          },
          pros: ['Cuts pager noise during large incidents.', 'Ownership is explicit through labels.'],
          cons: ['Mis-routed or over-inhibited alerts can hide real problems.', 'Routing trees need review as teams change.'],
          useCases: ['Any team with more than a few alert rules.', 'Large clusters with correlated failures.'],
          avoidWhen: 'Never skip it entirely; at minimum group and route by owner.',
        },
      ],
    },
    {
      name: 'Collection and pipeline: pull, push, rollups and sampling',
      intro:
        'Telemetry volume grows with traffic, services and labels. The pipeline decides what is collected, what is kept at full detail and what is summarised or dropped.',
      strategies: [
        {
          name: 'Pull scraping (Prometheus model)',
          plain: 'The monitoring server visits every target on a schedule and reads its current metrics.',
          how: [
            'Targets expose `/metrics`; service discovery (Kubernetes, Consul, cloud APIs) finds them.',
            'The server scrapes every 15–60 s and records an `up` series per target, so a dead target is visible.',
            'Run two identical servers for HA; alerts deduplicate in Alertmanager.',
            'Federate or remote-write to a long-term store (Thanos, Mimir, Cortex, M3) for global queries and retention.',
          ],
          diagram: {
            title: 'Scrape with discovery',
            alt: 'Prometheus discovers pods through the Kubernetes API and scrapes each pod. Each scrape also records whether the target is up.',
            art: `
 k8s API --discover--> Prometheus
                          | scrape every 15s
                          |--> pod-1 /metrics   up=1
                          |--> pod-2 /metrics   up=1
                          |--x pod-3 (timeout)  up=0
                          '--remote_write--> long-term store
`,
          },
          pros: ['Target health comes for free (`up`).', 'Server controls load and timing.', 'Simple to debug: open /metrics.'],
          cons: ['Needs network reachability to every target.', 'Short-lived jobs may finish before a scrape.'],
          useCases: ['Kubernetes services and long-running processes.', 'Infrastructure exporters (node, database).'],
          avoidWhen: 'Targets sit behind NAT or firewalls you cannot open, or jobs live for seconds.',
        },
        {
          name: 'Push via agents and OTLP collectors (Pushgateway only for batch jobs)',
          plain: 'Applications send their telemetry to a nearby agent or collector, which forwards it to the backends.',
          how: [
            'Apps export OTLP (metrics, logs, traces) to an OpenTelemetry Collector sidecar, daemonset or gateway.',
            'The collector batches, retries, filters attributes and fans out to several backends.',
            'For service-level batch jobs, push the final result to a Pushgateway; Prometheus docs advise this as usually the only valid use case.',
            'Watch the agent itself: queue size, dropped data, export failures.',
          ],
          diagram: {
            title: 'One collector, many backends',
            alt: 'Services push OTLP to a local collector agent, which forwards to a gateway collector. The gateway sends metrics, logs and traces to their respective stores.',
            art: `
 app --OTLP--> agent (per node) --> gateway collector
                                     | metrics -> TSDB
                                     | logs    -> log store
                                     | traces  -> trace store
 batch job --push result--> Pushgateway <--scrape-- Prometheus
`,
          },
          pros: [
            'Works across NAT and for short-lived workloads.',
            'One vendor-neutral pipeline for all signals.',
            'Central place for redaction and sampling.',
          ],
          cons: [
            'No automatic `up` signal; need heartbeats.',
            'Collectors become critical infrastructure to size and monitor.',
            'A Pushgateway is a single point of failure and never forgets series on its own.',
          ],
          useCases: ['Serverless and short-lived jobs.', 'Multi-backend or vendor migrations.'],
          avoidWhen: 'Using the Pushgateway to turn long-running services into push; scrape them instead.',
        },
        {
          name: 'Recording rules and downsampling (rollups)',
          plain: 'Precompute the expensive queries you run all the time, and keep old data at lower resolution.',
          how: [
            'Recording rules evaluate an expression on a schedule and store the result as a new series (for example `job:slo_errors_per_request:ratio_rate1h`).',
            'Dashboards and alerts read the precomputed series instead of crunching raw data.',
            'Downsample old data (for example 5-minute and 1-hour resolution) in the long-term store.',
            'Drop labels you never query before storage (relabelling) to cut cardinality.',
          ],
          diagram: {
            title: 'Raw to rule to rollup',
            alt: 'Raw per-pod series are aggregated by a recording rule into one series per service. Older data is downsampled to 5-minute and then 1-hour resolution.',
            art: `
 raw: 2,000 pods x 15s samples
   | recording rule: sum by (svc) rate(errors[5m])
   v
 40 svc series (fast alert + dashboard queries)
 retention: 15s for 15d -> 5m for 90d -> 1h for 2y
`,
          },
          pros: ['Fast dashboards and cheap alert evaluation.', 'Long retention at a fraction of the cost.'],
          cons: ['Downsampled data loses short spikes.', 'Rule sprawl needs naming conventions and ownership.'],
          useCases: ['SLO burn-rate alerts.', 'Long-term capacity trends.'],
          avoidWhen: 'One-off investigations; query raw data while it is still retained.',
        },
        {
          name: 'Head sampling (probability at the start of a trace)',
          plain: 'Decide when a request starts whether to keep its whole trace, for example 5% of requests.',
          how: [
            'The root service makes the decision, often from the trace id so every service agrees.',
            'The decision travels in the trace context flags; downstream services follow it.',
            'Use a parent-based sampler so child spans respect the root decision.',
            'Raise the rate for rare, important routes; lower it for health checks.',
          ],
          diagram: {
            title: 'Decide early, keep whole traces',
            alt: 'At the edge, a hash of the trace id decides whether the request is sampled. Five out of one hundred requests are kept, with all their spans. Errors that happen later are kept only if their request was in the five.',
            art: `
 request -> edge: hash(trace_id) < 5% ?
              yes -> sampled flag=1 -> all spans kept
              no  -> flag=0         -> spans dropped
 error later in a dropped trace -> lost (decided too early)
`,
          },
          pros: ['Cheap and stateless.', 'Complete traces, consistent across services.', 'Predictable volume.'],
          cons: ['Blind to outcome: most errors and slow requests are dropped at low rates.', 'Rare paths may never be sampled.'],
          useCases: ['High-volume services as a first cost control.', 'Combined with tail sampling downstream.'],
          avoidWhen: 'You need every error trace; add tail sampling or always-sample rules for errors.',
        },
        {
          name: 'Tail sampling (decide after the trace completes)',
          plain: 'Buffer all spans of a trace for a short time, then keep it if it was slow, failed or matched a rule.',
          how: [
            'Route all spans of one trace to the same collector instance (load balance by trace id).',
            'Wait a decision period (the OTel tail sampling processor defaults `decision_wait` to 30 s).',
            'Apply policies: keep errors, keep latency > threshold, keep a small percentage of the rest.',
            'Size the collectors for buffered spans and watch for dropped traces.',
          ],
          diagram: {
            title: 'Keep the interesting traces',
            alt: 'Spans flow through a trace-id load balancer to tail-sampling collectors, which hold each trace for 30 seconds and keep errors, slow traces and one percent of the rest.',
            art: `
 spans --> LB by trace_id --> collector A | B | C
                               buffer each trace ~30s
                               keep: status=error
                                     duration > 1s
                                     1% of the rest
                               --> trace store
`,
          },
          pros: ['Keeps the traces you actually debug with.', 'Flexible, rule-based policies.'],
          cons: ['Stateful, memory-hungry collectors.', 'Late or very long traces can be cut.', 'More pipeline to operate.'],
          useCases: ['Microservices where errors are rare but critical.', 'Cost control with high debug value.'],
          avoidWhen: 'Low-volume systems where keeping 100% of traces is affordable.',
        },
      ],
    },
    {
      name: 'Running the monitoring itself',
      intro: 'Monitoring is a production system with its own failures, costs and owners. It must keep working when everything else does not.',
      strategies: [
        {
          name: 'Meta-monitoring and a dead man’s switch',
          plain: 'Watch the watchers: alert if the monitoring stack stops working, using something outside it.',
          how: [
            'Monitor the monitoring: scrape duration, rule evaluation failures, notification failures, dropped spans and logs.',
            'Send an always-firing heartbeat alert to an external service; it pages if the heartbeat stops arriving.',
            'Run a second, small monitoring instance in another region or account that watches the first.',
            'Alert on missing data (`absent()`), not only on bad values.',
          ],
          diagram: {
            title: 'Heartbeat to an outside service',
            alt: 'Prometheus and Alertmanager send a heartbeat every minute to an external service. If the heartbeat stops for five minutes, the external service pages on-call.',
            art: `
 Prometheus -> Alertmanager --heartbeat every 1m--> external
                                                    check
 heartbeat missing for 5m -----> external pages on-call
 (works even when the whole cluster is down)
`,
          },
          pros: ['Detects a silent monitoring outage.', 'Cheap to set up.'],
          cons: ['Another external dependency and account.', 'Needs its own routing and testing.'],
          useCases: ['Every production monitoring stack.', 'Clusters where monitoring runs in-cluster.'],
          avoidWhen: 'Never; the cost is tiny compared with an unnoticed blind spot.',
        },
        {
          name: 'Label and cardinality budgets',
          plain: 'Give each team a limit on how many series and log fields it may create, and enforce it in the pipeline.',
          how: [
            'Review new labels: only bounded values (status class, route template), never user ids, emails or raw URLs.',
            'Set per-tenant series limits in the TSDB (Mimir, Cortex, vendor quotas) and per-scrape `sample_limit`.',
            'Dashboards of top series by metric and by label, owned by the platform team.',
            'Put high-cardinality detail into traces and logs, where cost is per request, not per series.',
          ],
          diagram: {
            title: 'Series = product of label values',
            alt: 'Forty services times twenty-five endpoints times four methods times six status codes gives 24,000 series. Adding a user id label with 50,000 values multiplies the histogram to 12 billion.',
            art: `
 40 svc x 25 endpoint x 4 method x 6 status = 24,000
 x 10 histogram series                       = 240,000
 x 50,000 user_id values          = 12,000,000,000  !!
`,
          },
          pros: ['Keeps cost and query speed predictable.', 'Forces deliberate choices about dimensions.'],
          cons: ['Friction for teams that want more detail.', 'Limits need tooling to explain what was dropped.'],
          useCases: ['Shared monitoring platforms.', 'Usage-billed vendors.'],
          avoidWhen: 'A tiny system with one Prometheus and a handful of services; review labels by hand instead.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Missing data treated as healthy',
      plain: 'A target disappears or a metric stops being exported, and alert rules that compare values see nothing, so nothing fires.',
      symptom: 'Dashboards show gaps or flat lines during an outage; error-rate alerts stay green because there are no requests or no series.',
      detect: 'Alert on `up == 0`, on `absent()` of key series, on scrape sample counts dropping and on traffic falling far below normal for the time of day.',
      prevent: 'Pair every ratio alert with a traffic or absence alert; add synthetic probes; test alert rules with recorded data.',
      fix: 'Restore the exporter or scrape config, then backfill an incident note: the SLO data for the gap is unknown, not good.',
      diagram: {
        title: 'No series, no alert',
        alt: 'The error ratio is errors divided by requests. When the service is down, both series vanish and the ratio has no value, so the rule never fires.',
        art: `
 alert: errors / requests > 1%
 service down -> no requests, no errors -> ratio = (empty)
 (empty) > 1%  -> false -> no page
 fix: also alert on absent(requests) and up == 0
`,
      },
    },
    {
      name: 'Broken trace context propagation',
      plain: 'One proxy, queue or thread pool drops the trace header, so traces split into unrelated fragments.',
      symptom: 'Traces stop at a gateway or queue; many root spans with no parent; latency in the waterfall does not add up.',
      detect: 'Track the share of orphan or root spans per service; check that `traceparent` survives through proxies and message headers in tests.',
      prevent:
        'Use OpenTelemetry auto-instrumentation for HTTP, gRPC and messaging clients; propagate context explicitly across thread pools and async callbacks; allow trace headers through gateways.',
      fix: 'Instrument or configure the component that drops headers, and add span links for batch consumers that process many messages at once.',
    },
    {
      name: 'Log pipeline drops data during the incident',
      plain: 'An error storm multiplies log volume, agents and the log store fall behind, and the logs you need most are dropped or delayed.',
      symptom: 'Missing log lines exactly during the outage; log search minutes behind; agent buffers full; sudden bill spike.',
      detect: 'Agent metrics for dropped records, buffer usage and retries; ingestion lag from event time to searchable time; log bytes per service.',
      prevent:
        'Rate-limit and deduplicate repeated errors at the source, sample verbose logs, size buffers to disk, keep metrics and traces as independent signals, and cap per-service ingestion.',
      fix: 'Temporarily raise log level thresholds for noisy services, drop debug logs at the agent, and scale ingestion.',
    },
    {
      name: 'SLI measured in the wrong place',
      plain:
        'The service measures its own success, but failures happen before requests reach it (DNS, TLS, load balancer, CDN), so the SLO looks perfect during an outage.',
      symptom: 'Users report errors while service dashboards and SLOs stay green; load balancer 5xx counts do not match service error counts.',
      detect: 'Compare load-balancer or CDN status codes and synthetic probe results with service-side SLIs; review incidents where SLOs did not move.',
      prevent: 'Measure SLIs as close to the user as possible (load balancer, client real-user monitoring) and keep synthetic probes from outside.',
      fix: 'Move the SLI source to the edge and recompute the budget, then add the missed incident to the SLO review.',
    },
    {
      name: 'Downsampling or retention erases the evidence',
      plain: 'By the time someone investigates, high-resolution data is gone and the rollup averages away the spike that mattered.',
      symptom: 'Postmortem graphs from two weeks ago show a smooth line; traces and logs for the incident window already expired.',
      detect: 'Track retention per signal against incident review timelines; note when investigations hit missing data.',
      prevent:
        'Keep raw metrics at least as long as your incident review cycle, roll up with max and percentiles not only averages, and snapshot data (export dashboards, pin traces) at incident start.',
      fix: 'Extend retention for key series, and add an incident runbook step to preserve data.',
    },
    {
      name: 'Tail-sampling collectors overloaded',
      plain: 'Traffic spikes fill the collectors that buffer whole traces, so they run out of memory and drop traces, often the error traces you wanted.',
      symptom: 'Trace counts fall during spikes; collectors restart with out-of-memory errors; traces arrive incomplete.',
      detect: 'Collector memory, queue length, dropped spans and traces, and decision latency metrics; compare trace count with request rate.',
      prevent:
        'Head-sample very high-volume, low-value traffic first, load balance by trace id across enough collectors, set memory limiters, and autoscale on queue depth.',
      fix: 'Scale collectors, lower the head-sampling rate for noisy routes, or temporarily keep only error and slow policies.',
    },
    {
      name: 'Synthetic checks that pass while users fail',
      plain: 'The probe hits a static or cached page, so it stays green while logins or payments fail.',
      symptom: 'Probes green during user-visible outages; probes never fail in drills.',
      detect: 'Game days where you break a dependency and check that probes go red; compare probe results with real-user SLIs.',
      prevent: 'Probe real journeys with assertions on content, bypass caches where appropriate, and include dependencies such as auth and payments.',
      fix: 'Rewrite the probe to exercise the failing path, and add a check for the dependency it missed.',
    },
  ],
  matrix: {
    caption: 'Monitoring approaches compared (relative; costs depend heavily on volume and vendor).',
    rows: [
      {
        strategy: 'Metrics (TSDB)',
        latency: 'Seconds (scrape interval)',
        consistency: 'Aggregated, approximate',
        complexity: 'Low',
        cost: 'Per series',
        bestFor: 'Alerts and trends',
      },
      {
        strategy: 'Structured logs',
        latency: 'Seconds to minutes',
        consistency: 'Per event, may drop',
        complexity: 'Medium',
        cost: 'Per byte (high)',
        bestFor: 'Debugging, audit',
      },
      { strategy: 'Tracing', latency: 'Seconds', consistency: 'Sampled', complexity: 'Medium-high', cost: 'Per span', bestFor: 'Cross-service latency' },
      {
        strategy: 'Synthetic probes',
        latency: 'Probe interval',
        consistency: 'Scripted paths only',
        complexity: 'Low',
        cost: 'Per run',
        bestFor: 'Outside-in availability',
      },
      { strategy: 'Static thresholds', latency: 'Fast', consistency: 'Noisy', complexity: 'Low', cost: 'Pager fatigue', bestFor: 'Hard limits' },
      {
        strategy: 'SLO burn-rate alerts',
        latency: 'Minutes',
        consistency: 'Budget-based',
        complexity: 'Medium',
        cost: 'Rules per SLO',
        bestFor: 'Paging policy',
      },
      {
        strategy: 'Pull scraping',
        latency: '15-60 s',
        consistency: 'Up signal included',
        complexity: 'Low',
        cost: 'Network reachability',
        bestFor: 'Long-lived services',
      },
      {
        strategy: 'Push / OTLP collector',
        latency: 'Batch interval',
        consistency: 'Needs heartbeats',
        complexity: 'Medium',
        cost: 'Collector fleet',
        bestFor: 'Short jobs, NAT',
      },
      { strategy: 'Head sampling', latency: 'None added', consistency: 'Outcome-blind', complexity: 'Low', cost: 'Lowest', bestFor: 'Volume control' },
      {
        strategy: 'Tail sampling',
        latency: '+decision wait',
        consistency: 'Keeps errors/slow',
        complexity: 'High',
        cost: 'Stateful collectors',
        bestFor: 'Debug value per dollar',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'Telemetry ingestion should favour **availability**: it is better to accept slightly late or duplicated samples than to block applications. SDKs and agents buffer and drop rather than slow the request path.',
      'Prometheus HA is two independent servers scraping the same targets: their data can differ slightly (different scrape times), and Alertmanager deduplicates the alerts. That is an AP design with eventual agreement.',
      'Alertmanager clusters replicate silences and notification state between peers, so during a partition each side can still notify; the cost is possible duplicate pages, which is preferable to none.',
      'In PACELC terms, monitoring chooses **latency** over consistency in normal operation (EL): dashboards show data a scrape interval or ingestion lag behind. The monitoring path must not share fate with the system it watches.',
    ],
  },
  tools: [
    {
      name: 'Prometheus + Alertmanager',
      type: 'Open source',
      pickWhen: 'Pull-based metrics for Kubernetes and services, PromQL, recording and alerting rules, grouping and routing.',
      avoidWhen: 'You need years of global retention or multi-tenant scale on one server; add Thanos, Mimir, Cortex or M3.',
    },
    {
      name: 'OpenTelemetry (SDKs + Collector)',
      type: 'Open source',
      pickWhen: 'Vendor-neutral instrumentation and one pipeline for metrics, logs and traces, including tail sampling.',
      avoidWhen: 'A single small service where a vendor agent or plain Prometheus client is simpler.',
    },
    {
      name: 'Grafana (with Loki, Tempo, Mimir)',
      type: 'Open source',
      pickWhen: 'Dashboards across many data sources, with label-indexed logs (Loki), trace storage (Tempo) and scalable metrics (Mimir).',
      avoidWhen: 'You want full-text log search on every field; Loki indexes labels, not log content.',
    },
    {
      name: 'Jaeger',
      type: 'Open source',
      pickWhen: 'Self-hosted trace storage and UI that accepts OpenTelemetry data.',
      avoidWhen: 'You want metrics, logs and traces in one managed product.',
    },
    {
      name: 'Elasticsearch / OpenSearch for logs',
      type: 'Open source',
      pickWhen: 'Full-text search and aggregations over structured logs and security events.',
      avoidWhen: 'Log volume is huge and queries are mostly by label; index cost can dominate.',
    },
    {
      name: 'Datadog, New Relic, Honeycomb, Grafana Cloud',
      type: 'Commercial',
      pickWhen: 'You want all signals, SLOs and synthetics without running the stack.',
      avoidWhen: 'High-cardinality or high-volume data would make usage-based pricing hard to predict.',
    },
  ],
  companies: [
    {
      company: 'Google',
      what: 'The **Dapper** paper describes Google’s production distributed tracing infrastructure, designed for low overhead, application-level transparency and ubiquitous deployment. Key choices it credits for success include **sampling** and limiting instrumentation to a small set of common libraries.',
      source: {
        title: 'Dapper, a Large-Scale Distributed Systems Tracing Infrastructure',
        url: 'https://research.google/pubs/dapper-a-large-scale-distributed-systems-tracing-infrastructure/',
      },
    },
    {
      company: 'Netflix',
      what: 'Built **Atlas** for dimensional time series and near real-time operational insight, using **in-memory storage**. Netflix reports going from about 2 million metrics for its streaming systems in 2011 to 1.2 billion by 2014.',
      source: { title: 'Atlas documentation (Netflix)', url: 'https://netflix.github.io/atlas-docs/' },
    },
    {
      company: 'Slack',
      what: 'Models traces as **causal graphs** made of a simple **SpanEvent** structure, so trace data from backends, clients and shell scripts can be queried with SQL as well as viewed in a trace UI.',
      source: { title: 'Tracing at Slack: Thinking in Causal Graphs', url: 'https://slack.engineering/tracing-at-slack-thinking-in-causal-graphs/' },
    },
  ],
  lab: {
    title: 'Percentiles, cardinality, burn-rate alerts, sampling and probes, measured',
    goal: 'Put numbers on six monitoring decisions: why averages and averaged p99s mislead, how labels multiply series, how big an error budget is, how three alert rules behave on an incident, a blip and a slow burn, what head vs tail sampling keeps, and how synthetic probes avoid false pages. A simplified model with stated assumptions, not a benchmark.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'About one second of CPU.'],
    file: {
      name: 'monitor_lab.py',
      code: `# Monitoring behaviours, simulated (a model with stated assumptions, not a benchmark).
import random

rnd = random.Random(11)

print("1) Averages vs percentiles, and why you merge histograms, not p99s")
def latencies(n, slow_share):
    out = []
    for _ in range(n):
        if rnd.random() < slow_share:
            out.append(rnd.uniform(800, 3000))
        else:
            out.append(rnd.uniform(20, 80))
    return out
def pct(xs, p):
    s = sorted(xs)
    return s[min(len(s) - 1, int(p / 100.0 * len(s)))]
host_a = latencies(90000, 0.002)
host_b = latencies(10000, 0.05)
both = host_a + host_b
print("mean %.0f ms  p50 %.0f ms  p99 %.0f ms  p99.9 %.0f ms  (100,000 requests)" % (sum(both) / len(both), pct(both, 50), pct(both, 99), pct(both, 99.9)))
print("host A p99 %.0f ms, host B p99 %.0f ms" % (pct(host_a, 99), pct(host_b, 99)))
print("average of host p99s : %.0f ms  (wrong: quantiles do not average)" % ((pct(host_a, 99) + pct(host_b, 99)) / 2))
BOUNDS = [50, 100, 250, 500, 1000, 2500, 5000]
def buckets(xs):
    return [sum(1 for x in xs if x <= b) for b in BOUNDS]
merged = [a + b for a, b in zip(buckets(host_a), buckets(host_b))]
target = 0.99 * len(both)
for b, cum in zip(BOUNDS, merged):
    if cum >= target:
        print("merged histogram p99 : <= %d ms bucket  (true p99 %.0f ms)" % (b, pct(both, 99)))
        break

print()
print("2) Label cardinality: series = product of label values")
base = {"service": 40, "endpoint": 25, "method": 4, "status": 6}
series = 1
for v in base.values():
    series *= v
print("service x endpoint x method x status = %d series per metric" % series)
print("histogram with %d buckets (+sum, count): %d series" % (len(BOUNDS) + 1, series * (len(BOUNDS) + 3)))
print("add user_id label (50,000 active users): %d series" % (series * (len(BOUNDS) + 3) * 50000))

print()
print("3) SLO error budget and burn rate (99.9% over 30 days)")
slo, days = 0.999, 30
budget_min = (1 - slo) * days * 24 * 60
print("error budget: %.1f minutes of full outage per 30 days" % budget_min)
for burn in (1, 2, 6, 14.4, 100):
    hours = days * 24 / burn
    print("  burn rate %5.1f -> budget gone in %7.1f hours; 1 h uses %5.2f%%" % (burn, hours, 100.0 * burn / (days * 24)))

print()
print("4) Three alert rules on minute-by-minute error rates (SLO 99.9%)")
def run(name, rates):
    th = 14.4 * (1 - slo)
    first = {"static >1% (5m avg)": None, "burn 1h > 14.4": None, "1h AND 5m > 14.4": None}
    pages = {k: 0 for k in first}
    firing = {k: False for k in first}
    cleared = {k: None for k in first}
    for t in range(len(rates)):
        w5 = rates[max(0, t - 4): t + 1]
        w60 = rates[max(0, t - 59): t + 1]
        a5 = sum(w5) / 5.0
        a60 = sum(w60) / 60.0
        state = {"static >1% (5m avg)": a5 > 0.01, "burn 1h > 14.4": a60 > th, "1h AND 5m > 14.4": a60 > th and a5 > th}
        for k, on in state.items():
            if on and not firing[k]:
                pages[k] += 1
                if first[k] is None:
                    first[k] = t
            if firing[k] and not on:
                cleared[k] = t
            firing[k] = on
    print(name)
    for k in first:
        if first[k] is None:
            print("  %-20s pages %d" % (k, pages[k]))
        else:
            print("  %-20s pages %d, fires minute %d, clears minute %s" % (k, pages[k], first[k], cleared[k]))
quiet = [0.0002] * 120
incident = quiet[:60] + [0.15] * 10 + quiet[:100]
blip = quiet[:60] + [0.5] + quiet[:59]
print("(errors start at minute 60)")
run("a) incident: 15% errors for 10 minutes", incident)
run("b) deploy blip: 50% errors for 1 minute", blip)
run("c) slow burn: 0.3% errors for 3 days", [0.003] * (3 * 24 * 60))
print("  6h burn rate %.1f (< 6: no page); 3d burn rate %.1f (> 1: ticket)" % (0.003 / 0.001, 0.003 / 0.001))
print("  slow burn used %.0f%% of the 30-day budget in 3 days -> ticket, not page" % (100.0 * 0.003 * 3 / (0.001 * 30)))

print()
print("5) Head vs tail sampling on 1,000,000 requests (0.1% errors)")
reqs = [(rnd.random() < 0.001, rnd.random() < 0.01) for _ in range(1000000)]
errors = sum(1 for e, _ in reqs if e)
head_kept = sum(1 for _, s in reqs if s)
head_err = sum(1 for e, s in reqs if s and e)
tail_kept = sum(1 for e, s in reqs if e or s)
print("errors in traffic          : %d" % errors)
print("head 1%%  : kept %6d traces, errors kept %4d" % (head_kept, head_err))
print("tail rule: kept %6d traces, errors kept %4d (all errors + 1%% of the rest)" % (tail_kept, errors))

print()
print("6) Synthetic probes: false pages per day with a 1% chance a probe run fails by itself")
p, runs = 0.01, 24 * 60
print("1 location, page on 1 failure          : %6.2f false pages/day" % (runs * p))
two_of_three = 3 * p * p * (1 - p) + p ** 3
print("3 locations, page if 2 of 3 fail       : %6.3f false pages/day" % (runs * two_of_three))
print("3 locations, 2 of 3 fail, 2 runs in row: %8.5f false pages/day" % (runs * two_of_three ** 2))
print("detection delay for a real outage at 1-minute runs: about 2 minutes")
print("done")`,
    },
    run: 'python3 monitor_lab.py',
    expect: [
      'average of host p99s : 1299 ms  (wrong: quantiles do not average)',
      'add user_id label (50,000 active users): 12000000000 series',
      'error budget: 43.2 minutes of full outage per 30 days',
      'burn 1h > 14.4       pages 1, fires minute 65, clears minute 124',
      '1h AND 5m > 14.4     pages 1, fires minute 65, clears minute 74',
      'static >1% (5m avg)  pages 1, fires minute 60, clears minute 65',
      'head 1%  : kept   9848 traces, errors kept   17',
      '1 location, page on 1 failure          :  14.40 false pages/day',
      'done',
    ],
    sample: `1) Averages vs percentiles, and why you merge histograms, not p99s
mean 62 ms  p50 50 ms  p99 80 ms  p99.9 2633 ms  (100,000 requests)
host A p99 79 ms, host B p99 2519 ms
average of host p99s : 1299 ms  (wrong: quantiles do not average)
merged histogram p99 : <= 100 ms bucket  (true p99 80 ms)

2) Label cardinality: series = product of label values
service x endpoint x method x status = 24000 series per metric
histogram with 8 buckets (+sum, count): 240000 series
add user_id label (50,000 active users): 12000000000 series

3) SLO error budget and burn rate (99.9% over 30 days)
error budget: 43.2 minutes of full outage per 30 days
  burn rate   1.0 -> budget gone in   720.0 hours; 1 h uses  0.14%
  burn rate   2.0 -> budget gone in   360.0 hours; 1 h uses  0.28%
  burn rate   6.0 -> budget gone in   120.0 hours; 1 h uses  0.83%
  burn rate  14.4 -> budget gone in    50.0 hours; 1 h uses  2.00%
  burn rate 100.0 -> budget gone in     7.2 hours; 1 h uses 13.89%

4) Three alert rules on minute-by-minute error rates (SLO 99.9%)
(errors start at minute 60)
a) incident: 15% errors for 10 minutes
  static >1% (5m avg)  pages 1, fires minute 60, clears minute 74
  burn 1h > 14.4       pages 1, fires minute 65, clears minute 124
  1h AND 5m > 14.4     pages 1, fires minute 65, clears minute 74
b) deploy blip: 50% errors for 1 minute
  static >1% (5m avg)  pages 1, fires minute 60, clears minute 65
  burn 1h > 14.4       pages 0
  1h AND 5m > 14.4     pages 0
c) slow burn: 0.3% errors for 3 days
  static >1% (5m avg)  pages 0
  burn 1h > 14.4       pages 0
  1h AND 5m > 14.4     pages 0
  6h burn rate 3.0 (< 6: no page); 3d burn rate 3.0 (> 1: ticket)
  slow burn used 30% of the 30-day budget in 3 days -> ticket, not page

5) Head vs tail sampling on 1,000,000 requests (0.1% errors)
errors in traffic          : 999
head 1%  : kept   9848 traces, errors kept   17
tail rule: kept  10830 traces, errors kept  999 (all errors + 1% of the rest)

6) Synthetic probes: false pages per day with a 1% chance a probe run fails by itself
1 location, page on 1 failure          :  14.40 false pages/day
3 locations, page if 2 of 3 fail       :  0.429 false pages/day
3 locations, 2 of 3 fail, 2 runs in row:  0.00013 false pages/day
detection delay for a real outage at 1-minute runs: about 2 minutes
done`,
    observe: [
      'The mean (**62 ms**) and even the fleet p99 (**80 ms**) look fine while p99.9 is **2.6 s** and host B’s p99 is **2.5 s**. Averaging the two host p99s gives **1,299 ms**, a number that describes nobody; merging histogram buckets gives the right p99 bucket.',
      'Four bounded labels already make **24,000** series per metric and **240,000** for a histogram. One `user_id` label turns that into **12 billion**.',
      'A 99.9% SLO over 30 days allows **43.2 minutes** of full outage. A burn rate of **14.4** for one hour uses **2%** of the budget, which is why it is the classic fast-burn page threshold.',
      'On the incident, the 1-hour-only rule stays firing until minute **124**; adding the 5-minute window clears it at minute **74**. The static rule also pages for the 1-minute deploy blip, and **none** of the page rules fire on the 3-day slow burn that used **30%** of the budget, which the 3-day ticket rule catches.',
      'Head sampling at 1% keeps only **17** of **999** error traces; the tail rule keeps all **999** for about the same storage.',
      'One probe location that pages on any failure gives about **14 false pages a day**; requiring 2 of 3 locations for 2 runs in a row cuts that to almost zero for about 2 minutes of extra detection delay.',
    ],
    tryNext: [
      'In section 4, change the incident to 3% errors for 60 minutes and see which rules fire.',
      'Change the SLO to 0.9999 and watch the error budget shrink to about 4.3 minutes and the thresholds tighten.',
      'Raise the head-sampling rate to 10% and compare error traces kept with the tail rule.',
      'In section 6, set the probe flake rate `p` to 0.05 and compare the three paging rules.',
    ],
  },
  math: {
    question:
      'Size the telemetry for a platform with 2,000 pods serving 20,000 requests per second at peak: metrics storage for default Prometheus retention, daily log volume, daily trace volume with 5% sampling, and the monthly error budget for a 99.9% SLO.',
    assumptions: [
      '1,500 active series per pod (application plus runtime and sidecar metrics; assumption).',
      'Scrape interval 15 s; Prometheus averages 1–2 bytes per sample, use 2 (upper end).',
      'Default Prometheus local retention of 15 days.',
      'Two structured log lines of 500 bytes per request (assumption; before compression).',
      'Traces: 5% sampled, 15 spans per trace, 400 bytes per span (assumption).',
      'Peak rate used for logs and traces as a worst case.',
    ],
    steps: [
      { say: 'Active series', expr: '2000 * 1500', value: 3000000, unit: 'series' },
      { say: 'Samples ingested per second (15 s scrape)', expr: 's1 / 15', value: 200000, unit: 'samples/s' },
      { say: 'Metrics disk for 15 days at 2 B/sample (bytes to GB)', expr: 's2 * 86400 * 15 * 2 / 1e9', value: 518.4, unit: 'GB' },
      { say: 'Log ingest rate (bytes to MB)', expr: '20000 * 2 * 500 / 1e6', value: 20, unit: 'MB/s' },
      { say: 'Logs per day (MB to TB)', expr: 's4 * 86400 / 1e6', value: 1.728, unit: 'TB/day' },
      { say: 'Trace ingest rate with 5% sampling (bytes to MB)', expr: '20000 * 0.05 * 15 * 400 / 1e6', value: 6, unit: 'MB/s' },
      { say: 'Traces per day (MB to GB)', expr: 's6 * 86400 / 1e3', value: 518.4, unit: 'GB/day' },
      { say: 'Error budget for 99.9% over 30 days', expr: '(1 - 0.999) * 30 * 24 * 60', value: 43.2, unit: 'minutes' },
    ],
    answer:
      '**3M active series** and **200k samples/s** need about **520 GB** of local disk for 15 days, which suits an HA pair of Prometheus servers or a remote-write store. Logs at **~1.7 TB/day** before compression dominate cost by far, so sampling verbose logs and deriving metrics matters most. Traces at 5% are **~0.5 TB/day**; tail sampling keeps errors at similar volume. The SLO allows **43.2 minutes** of full outage per month.',
    sanity:
      'The log stream is 20 MB/s, more than 3x the 6 MB/s of sampled traces and far above metrics (200k samples/s × 2 B ≈ 0.4 MB/s). That ordering (logs > traces > metrics) matches what most teams see on their bills.',
  },
  practice: [
    {
      q: 'Checkout has a 99.9% availability SLO. Which alert should page on-call?',
      options: [
        'CPU above 80% for 5 minutes',
        'Any single 5xx response',
        'Burn rate above 14.4 over 1 hour and over 5 minutes',
        'Average latency above 200 ms',
      ],
      answer: 2,
      why: 'Multiwindow burn-rate alerts page only for significant budget loss and reset quickly. CPU and averages are causes or misleading summaries; single errors are noise.',
    },
    {
      q: 'You run 40 replicas and want the fleet-wide p99 latency. What do you export and query?',
      options: [
        'A latency histogram; sum buckets across replicas, then compute the quantile',
        'Each replica’s p99 from a summary, then average them',
        'The mean latency per replica',
        'The maximum latency per replica',
      ],
      answer: 0,
      why: 'Quantiles cannot be averaged. Histogram buckets are counters that sum across replicas, so the quantile is computed on the merged distribution.',
    },
    {
      q: 'Errors are 0.05% of traffic and head sampling at 1% keeps almost no error traces. Best change?',
      options: [
        'Sample 100% of all traces',
        'Log every request at debug level',
        'Add a user_id label to error metrics',
        'Tail sampling that keeps all error and slow traces plus 1% of the rest',
      ],
      answer: 3,
      why: 'Tail sampling decides after the outcome is known, so it keeps the traces you debug with at roughly the same storage as 1% head sampling.',
    },
    {
      q: 'A nightly batch job runs for 20 seconds. How should it report success to Prometheus?',
      options: ['Expose /metrics and wait to be scraped', 'Push its final result to a Pushgateway', 'Write a log line and count it', 'Send an email'],
      answer: 1,
      why: 'A short service-level batch job may finish between scrapes. Pushing its outcome to a Pushgateway is the use case Prometheus documents; alert if the last success timestamp gets too old.',
    },
    {
      q: 'Users report login failures, yet the auth service’s SLO dashboard is green. Most likely gap?',
      options: [
        'The SLI is measured inside the service, missing failures at the load balancer or DNS',
        'The scrape interval is 15 s',
        'Too few dashboard panels',
        'Logs are JSON',
      ],
      answer: 0,
      why: 'If requests fail before reaching the service, its own metrics never see them. Measure SLIs at the edge and add synthetic probes.',
    },
  ],
  rapidFire: [
    {
      q: 'Metrics vs logs vs traces?',
      a: 'Metrics: cheap aggregated numbers for alerting and trends. Logs: detailed events for the why. Traces: the path and timing of one request across services. Join them with trace ids.',
    },
    {
      q: 'RED vs USE?',
      a: 'RED (rate, errors, duration) describes request-driven services from the user side. USE (utilization, saturation, errors) checks every resource to find bottlenecks.',
    },
    {
      q: 'What is a burn rate of 14.4?',
      a: 'Spending the error budget 14.4x faster than even pace. Sustained for 1 hour, it uses 2% of a 30-day budget; that is the common fast-burn paging threshold from the Google SRE workbook.',
    },
    {
      q: 'Head vs tail sampling?',
      a: 'Head decides at the start (cheap, stateless, outcome-blind). Tail decides after the trace completes (keeps errors and slow traces, needs stateful collectors).',
    },
    {
      q: 'Why not alert on CPU?',
      a: 'High CPU may not hurt users, and users can suffer with low CPU. Page on symptoms tied to SLOs; use CPU and other USE metrics for diagnosis and capacity tickets.',
    },
  ],
  scenarios: [
    {
      prompt: 'Design monitoring and alerting for a new payments API (about 500 requests/s) that a team of six will run on call.',
      level: 'SDE-2',
      clarify: [
        'What do users and the business consider failure: errors, slowness, duplicate charges?',
        'Upstream and downstream dependencies (card network, database, queue)?',
        'Existing stack (Prometheus, a vendor) and on-call tooling?',
      ],
      estimate: [
        '500 req/s × 86,400 ≈ 43M requests/day; a 99.9% SLO allows ~43k failed requests per day.',
        '~30 pods × 1,500 series ≈ 45k series: one Prometheus HA pair is plenty.',
      ],
      design: [
        'Instrument with OpenTelemetry: RED metrics per route (histogram buckets around 300 ms), structured logs with trace ids, traces through the card-network client.',
        'SLOs: 99.9% availability and 99% of charges under 1 s, measured at the load balancer; recording rules for 5m, 30m, 1h, 6h, 3d ratios.',
        'Alerts: multiwindow burn-rate pages (14.4 over 1h and 5m; 6 over 6h and 30m) and a 3-day ticket; USE dashboards for the DB pool and queue lag.',
        'Synthetic probe of a test charge every minute from 3 regions; dead man’s switch for the monitoring stack; every alert links a runbook.',
      ],
      failures: [
        'Card network slows: traces show the hop; a dependency latency panel plus a circuit breaker metric.',
        'Pod crash loop removes metrics: `up == 0` and traffic-drop alerts complement ratio alerts.',
      ],
      tradeoffs: [
        'Edge-measured SLIs catch more failures but need load balancer logs or metrics.',
        'Tail sampling for errors costs a collector tier; at 500 req/s head sampling at 10% plus always-sample-errors may be enough.',
      ],
      signal: 'Starts from user-facing SLOs, pages on burn rate, uses RED/USE for diagnosis, and monitors the monitoring.',
    },
    {
      prompt: 'An organisation of 300 engineers gets 40 pages a week, most ignored, and the observability bill doubled in a year. Lead the fix.',
      level: 'SDE-3',
      clarify: [
        'Which pages led to action last quarter, and which incidents were found by customers first?',
        'Bill breakdown by signal (logs, metrics, traces) and by team?',
        'Do services have SLOs and owners? Who owns the observability platform?',
      ],
      estimate: [
        'If 80% of 40 weekly pages are non-actionable, removing them saves ~32 interruptions a week.',
        'Logs are often the largest line item; cutting verbose info logs by 50% can save more than all metric work combined (measure per service).',
      ],
      design: [
        'Inventory alerts: delete or downgrade any page without a runbook or recent action; replace cause alerts with SLO burn-rate alerts per user journey.',
        'Platform: one OpenTelemetry Collector tier with per-team quotas, label allow-lists, log sampling and tail sampling for traces.',
        'Cost dashboards per team (series, log GB, spans) and cardinality limits enforced at ingestion.',
        'Governance: monthly SLO and alert review, error-budget policy agreed with product, and meta-monitoring with an external heartbeat.',
      ],
      failures: [
        'Over-aggressive cuts hide a real outage: keep synthetic probes and absence alerts as a safety net during the transition.',
        'Teams bypass quotas with direct vendor agents: route all telemetry through the collector tier.',
      ],
      tradeoffs: [
        'Quotas and sampling reduce debug detail; keep error and slow traces at 100% to protect investigations.',
        'Moving to SLO alerts needs time to define SLIs; run old and new alerts in parallel for a few weeks.',
      ],
      diagram: {
        title: 'From noise to SLO pages',
        alt: 'Today forty pages per week come from cause alerts. After the change, SLO burn-rate alerts produce a few pages, resource alerts become tickets, and a collector tier enforces quotas and sampling.',
        art: `
 before: 40 pages/wk  <- CPU, disk, pod, 5xx>0 rules
 after : SLO burn pages (few) + tickets (USE, slow burn)
 apps --> OTel collector tier --> backends
          quotas | label allow-list | log + tail sampling
`,
      },
      signal: 'Treats alert quality and cost as measurable outcomes, ties paging to SLOs, and changes platform guardrails and team process together.',
    },
  ],
  sources: [
    { title: 'Google SRE workbook: alerting on SLOs (burn rates, multiwindow)', url: 'https://sre.google/workbook/alerting-on-slos/' },
    { title: 'Google SRE book: monitoring distributed systems (four golden signals)', url: 'https://sre.google/sre-book/monitoring-distributed-systems/' },
    { title: 'Brendan Gregg: the USE method', url: 'https://www.brendangregg.com/usemethod.html' },
    { title: 'Grafana: the RED method', url: 'https://grafana.com/blog/2018/08/02/the-red-method-how-to-instrument-your-services/' },
    { title: 'Prometheus: histograms and summaries', url: 'https://prometheus.io/docs/practices/histograms/' },
    { title: 'Prometheus: metric and label naming (cardinality)', url: 'https://prometheus.io/docs/practices/naming/' },
    { title: 'Prometheus: when to use the Pushgateway', url: 'https://prometheus.io/docs/practices/pushing/' },
    { title: 'Prometheus storage (bytes per sample, retention)', url: 'https://prometheus.io/docs/prometheus/latest/storage/' },
    { title: 'Prometheus recording rules', url: 'https://prometheus.io/docs/prometheus/latest/configuration/recording_rules/' },
    { title: 'Prometheus Alertmanager (grouping, inhibition, silences)', url: 'https://prometheus.io/docs/alerting/latest/alertmanager/' },
    { title: 'OpenTelemetry: sampling concepts (head and tail)', url: 'https://opentelemetry.io/docs/concepts/sampling/' },
    {
      title: 'OpenTelemetry Collector tail sampling processor',
      url: 'https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/tailsamplingprocessor/README.md',
    },
    { title: 'W3C Trace Context', url: 'https://www.w3.org/TR/trace-context/' },
    { title: 'Grafana: introduction to exemplars', url: 'https://grafana.com/docs/grafana/latest/fundamentals/exemplars/' },
    {
      title: 'Amazon CloudWatch Synthetics canaries',
      url: 'https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Synthetics_Canaries.html',
    },
  ],
};

export default c;
