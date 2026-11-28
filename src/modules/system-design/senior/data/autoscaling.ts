import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'autoscaling',
  framing: {
    clarify: [
      'What does the traffic look like: smooth daily curves, sharp predictable spikes (9 am, a TV advert, a sale), or unpredictable bursts? Reactive scaling only handles the first well.',
      'How long does a new instance take to be useful: node provisioning, image pull, start-up, JIT/cache warm-up?',
      'What is the real bottleneck per instance: CPU, memory, connections, or a downstream dependency?',
      'Which downstream systems cannot scale with us (a database, a partner API with a rate limit)?',
      'What is the cost of being under-provisioned (errors, lost revenue) versus over-provisioned (spend)?',
      'Is the work request-driven (latency SLO) or queue-driven (backlog and completion time)?',
    ],
    drivers: [
      '**Reaction time versus spike speed**: detection + provisioning + warm-up must beat the ramp.',
      '**The right signal**: a metric proportional to load per instance.',
      '**Downstream limits**: scaling out can overload what you call.',
      '**Stability**: avoid flapping and scale-in that drops work.',
    ],
  },
  variants: {
    caption: 'Combine them: a floor from scheduled scaling, reactive scaling for the rest.',
    columns: ['Strategy', 'Signal', 'Reaction time', 'Best for', 'Weakness'],
    rows: [
      ['**Reactive on CPU/utilisation** (HPA, target tracking)', 'CPU or memory per instance', 'Minutes', 'Smooth, CPU-bound services', 'Wrong signal for I/O-bound or queue work'],
      ['**Reactive on request rate or latency**', 'RPS per pod, p95/p99', 'Minutes', 'Services with a known per-pod capacity', 'Latency rises for many reasons, including downstream'],
      ['**Queue-based** (KEDA, backlog per worker)', 'Backlog ÷ throughput, oldest message age', 'Seconds to minutes', 'Workers and consumers', 'Must be capped by downstream capacity'],
      ['**Scheduled**', 'Clock', 'Pre-emptive', 'Known daily peaks, planned events', 'Misses unplanned load'],
      ['**Predictive** (forecast from history)', 'Forecast of load', 'Pre-emptive', 'Strong weekly seasonality', 'Wrong on novel events; needs a reactive fallback'],
    ],
  },
  decisions: [
    {
      title: 'Reaction time: why autoscaling misses spikes',
      hook: 'Reactive scaling sees load only after it arrives, then needs minutes to add useful capacity.',
      body: [
        'The chain is: metric collection and averaging (HPA syncs every 15 s and works on averaged metrics), the decision, pod scheduling, a new node if the cluster is full (1–3 minutes), image pull, start-up, and warm-up (JIT, caches, connection pools; a JVM service often needs 30–120 s to reach full speed). End to end, 3–5 minutes is common.',
        'A spike that doubles traffic in 30 s is over before scaling helps. Headroom (running at 50–70% target utilisation), pre-scaling for known events, warm pools of pre-initialised instances, and load shedding cover the gap.',
      ],
      diagram: {
        type: 'flow',
        title: 'From spike to useful capacity',
        nodes: [
          { label: 'Spike', sub: 't = 0', tone: 'bad' },
          { label: 'Metric + decision', sub: '15–60 s' },
          { label: 'New node', sub: '1–3 min if needed', tone: 'warn' },
          { label: 'Pull + start', sub: '10–60 s' },
          { label: 'Warm-up', sub: '30–120 s (JVM)', tone: 'warn' },
          { label: 'Serving', sub: '~3–5 min', tone: 'ok' },
        ],
        caption: 'Headroom must carry the load for the whole chain.',
      },
      insight: 'Headroom = spike growth × reaction time. If traffic can grow 50% in the 4 minutes scaling takes, a 60% target is the most you can run.',
    },
    {
      title: 'Choosing the scaling signal',
      hook: 'Scale on a metric that rises in proportion to the work each instance does.',
      body: [
        'CPU suits CPU-bound request handlers. It fails for I/O-bound workers: a consumer waiting on a slow payment API sits at 10% CPU while the backlog grows, so CPU-based scaling scales it in. For queue workers, scale on backlog per worker (messages ÷ messages-per-worker-per-target-time) or the age of the oldest message.',
        'Latency is a tempting signal but ambiguous: if the database is slow, adding pods raises latency further. Prefer a load metric (RPS per pod, in-flight requests, backlog) and treat latency as an SLO to alert on, not as the scaling input.',
      ],
      insight: 'Ask "if I double instances, does this metric halve?" If not, it is the wrong signal.',
    },
    {
      title: 'Downstream limits and connection storms',
      hook: 'Scaling out the stateless tier moves the bottleneck to whatever cannot scale.',
      body: [
        'Every pod opens a connection pool. 40 pods × 20 connections = 800 connections against a Postgres configured for a few hundred (the default max_connections is 100), so the scale-out that was supposed to help takes the database down. The same happens with a partner API limited to 100 requests/s.',
        'Cap maxReplicas from downstream capacity, put a pooler (PgBouncer, RDS Proxy) between pods and the DB, size per-pod pools from the total budget, and shed or queue excess load at the edge.',
      ],
      diagram: {
        type: 'layers',
        layers: [
          { name: 'Stateless pods', items: ['scale 4 → 40', '20 connections each'], tone: 'ok' },
          { name: 'Pooler', items: ['PgBouncer', '800 client → 100 server conns'], tone: 'info' },
          { name: 'Database', items: ['fixed capacity', 'max_connections'], tone: 'warn' },
        ],
      },
      insight: 'Autoscaling bounds should come from the capacity plan of the whole path, not just the tier being scaled.',
    },
    {
      title: 'Stability: flapping and safe scale-in',
      hook: 'Scale out fast, scale in slowly, and drain before you remove anything.',
      body: [
        'Scaling on a noisy metric causes flapping: add pods, load per pod drops, remove pods, load rises again. HPA has a 10% tolerance band and, by default, a 300 s stabilisation window for scale-down; asymmetric policies (fast up, slow down) are the norm.',
        'Scale-in kills instances that may hold in-flight requests or long jobs. Use readiness removal and a preStop delay so load balancers stop sending traffic, honour SIGTERM with a grace period long enough to finish work, and make jobs checkpoint or be safely retried.',
      ],
      insight: 'Most autoscaling incidents come from scale-in, not scale-out: dropped requests, killed jobs, or thrashing.',
    },
    {
      title: 'Two layers: pods and nodes',
      hook: 'Pod autoscaling assumes there is room; node autoscaling provides it, more slowly.',
      body: [
        'In Kubernetes, the HPA adds pods; if they cannot be scheduled they stay Pending until the Cluster Autoscaler or Karpenter adds nodes, which takes minutes. Over-provisioning with low-priority placeholder pods keeps spare nodes ready: real pods pre-empt them immediately while replacement nodes come up in the background.',
        'Requests and limits decide packing: pods without accurate CPU requests break both HPA percentages and node scheduling decisions.',
      ],
      insight: 'If spikes matter, keep spare node capacity warm; node provisioning is usually the slowest link.',
    },
  ],
  evolution: [
    { scale: 'Fixed fleet', design: 'Static instance count sized for peak plus margin.', trigger: 'Paying for peak all day; peaks outgrow the margin.' },
    { scale: 'Reactive scaling', design: 'HPA on CPU or RPS per pod, min replicas for the baseline, scale-down stabilisation, graceful shutdown.', trigger: 'Spikes faster than reaction time; downstream overload during scale-out.' },
    { scale: 'Layered scaling', design: 'Scheduled floors for known peaks, queue-based scaling for workers, maxReplicas from downstream capacity, connection poolers, warm node capacity.', trigger: 'Cost pressure and repeating seasonal patterns.' },
    { scale: 'Large scale', design: 'Predictive scaling with reactive fallback, load shedding and priority at the edge, cost-aware instance mixes (spot plus on-demand).', trigger: 'Ongoing tuning of SLO versus spend.' },
  ],
  failures: [
    { name: 'Too slow for the spike', symptom: 'Errors and latency for the first minutes of every peak.', detect: 'Utilisation above target while pods are Pending or warming.', mitigate: 'Scheduled pre-scaling, lower targets, warm pools, faster start-up, load shedding.' },
    { name: 'Downstream overload', symptom: 'Scaling out makes errors worse; the DB runs out of connections.', detect: 'Connection count and DB CPU rising with replicas.', mitigate: 'Cap maxReplicas, add a pooler, size pools from a global budget.' },
    { name: 'Wrong signal', symptom: 'Workers scale in while the backlog grows.', detect: 'Backlog and oldest-message age rising at low CPU.', mitigate: 'Scale on backlog per worker or message age.' },
    { name: 'Flapping', symptom: 'Replica count oscillating every few minutes.', detect: 'Scaling events per hour.', mitigate: 'Stabilisation windows, tolerance, smoother metrics, slower scale-in.' },
    { name: 'Scale-in drops work', symptom: '5xx bursts or lost jobs when replicas shrink.', detect: 'Errors correlated with pod terminations.', mitigate: 'preStop drain, grace periods, checkpointing and idempotent retries.' },
  ],
  numbers: [
    { label: 'HPA sync period', value: '15 s' },
    { label: 'HPA tolerance', value: '10%' },
    { label: 'Default scale-down stabilisation', value: '300 s' },
    { label: 'New node ready', value: '~1–3 min' },
    { label: 'JVM warm-up to full speed', value: '~30–120 s' },
    { label: 'Typical CPU target', value: '50–70%', note: 'lower for spikier traffic' },
    { label: 'Postgres max_connections default', value: '100' },
  ],
  capacity: {
    question: 'A pod handles 150 rps at 100% CPU. Traffic grows from 2,000 rps to 8,000 rps for a sale. How many pods at a 60% target, and how do you avoid missing the ramp?',
    steps: [
      'Per-pod capacity at 60%: 150 × 0.6 = 90 rps.',
      'Baseline: 2,000 ÷ 90 ≈ 23 pods.',
      'Peak: 8,000 ÷ 90 ≈ 89 pods; with 20 connections each, that is ~1,800 DB connections without a pooler.',
      'If the ramp happens in 5 minutes and scaling takes 4, reactive scaling alone lags the whole way up.',
    ],
    answer: 'About 89 pods at peak. Pre-scale to near that before the sale, keep reactive scaling for surprises, cap replicas by what the DB can take, and put a pooler in front of it.',
  },
  pitfalls: [
    { trap: '"Autoscaling will handle the spike."', better: 'Estimate reaction time (often 3–5 minutes) against the ramp; add headroom, pre-scaling and load shedding.' },
    { trap: '"Scale workers on CPU."', better: 'Scale queue workers on backlog per worker or oldest-message age.' },
    { trap: '"Set maxReplicas high to be safe."', better: 'Set it from the downstream capacity; unbounded scale-out overloads the DB or partner APIs.' },
    { trap: '"Scale on p99 latency."', better: 'Latency rises for downstream reasons too; scale on a load metric and alert on latency.' },
  ],
  interview: [
    {
      q: 'How would you autoscale a web API on Kubernetes?',
      a: 'HPA on a load metric (CPU at a 60% target if CPU-bound, or RPS per pod), minReplicas sized for the baseline and zonal redundancy, maxReplicas from downstream capacity. Fast scale-up, slow scale-down with a stabilisation window. Accurate CPU requests, readiness probes and preStop drain for safe scale-in. Cluster Autoscaler or Karpenter for nodes, with low-priority placeholder pods for warm capacity. Scheduled scaling ahead of known peaks, and load shedding at the edge for the rest.',
      followUps: ['How would you choose the target utilisation?', 'What happens if the new pods cannot be scheduled?', 'How do you protect the database?'],
      seniorSignal: 'Covers signal, bounds, both scaling layers, scale-in safety and pre-scaling.',
    },
    {
      q: 'A flash sale starts at noon. Traffic will be 4× normal within a minute. What do you do?',
      a: 'Reactive scaling will be minutes late, so pre-scale: raise minReplicas and add nodes 30 minutes before, warm caches and connection pools, and check the database and partners can take 4×. Keep reactive scaling above that floor, add a queue or waiting room at the edge if demand still exceeds capacity, and prepare to switch off non-essential features.',
      followUps: ['How would you load-test it?', 'What would you shed first?'],
      seniorSignal: 'Recognises that reactive scaling cannot handle known step changes.',
    },
    {
      q: 'Your workers scale down while the queue grows. Why?',
      a: 'They are scaled on CPU, but they are I/O-bound, waiting on a slow downstream, so CPU stays low even as work piles up. Scale on backlog per worker or the age of the oldest message instead, and cap the maximum by what the downstream can take; if it is the downstream that is slow, more workers will not help and might make it worse.',
      followUps: ['How do you compute target backlog per worker?', 'What if the downstream has a hard rate limit?'],
      seniorSignal: 'Matches signal to workload and notices the downstream bound.',
    },
    {
      q: 'Scaling out made the incident worse. What happened?',
      a: 'Most likely the bottleneck was downstream: more pods meant more DB connections and more queries against an already saturated database, or more calls to a rate-limited partner, increasing errors and retries. The fix is a pooler, caps on replicas and concurrency, circuit breakers on the dependency, and fixing or scaling the actual bottleneck.',
      followUps: ['How would you detect this automatically?', 'How do you budget connections across services?'],
      seniorSignal: 'Thinks about the whole request path, not just the scaled tier.',
    },
    {
      q: 'How do you scale in without dropping requests?',
      a: 'On termination, the pod is removed from endpoints, but propagation takes a few seconds, so a preStop sleep keeps it serving until load balancers stop routing to it. The app then handles SIGTERM by finishing in-flight requests within the grace period. Long jobs checkpoint or are made idempotent so a killed job can be retried. Scale-in is also rate-limited by policy.',
      followUps: ['Why is a preStop sleep needed at all?', 'How do you handle WebSocket connections?'],
      seniorSignal: 'Knows the endpoint propagation race and graceful shutdown.',
    },
  ],
  takeaways: [
    'Reactive scaling takes **minutes**; headroom, pre-scaling and shedding cover the gap.',
    'Scale on a signal that is **proportional to work per instance**.',
    'Cap scale-out by **downstream capacity**; pool connections.',
    'Scale out fast, scale in slowly, and drain before removing.',
    'Pods need nodes; keep warm node capacity if spikes matter.',
    'Known peaks need scheduled scaling, not hope.',
  ],
};

export default d;
