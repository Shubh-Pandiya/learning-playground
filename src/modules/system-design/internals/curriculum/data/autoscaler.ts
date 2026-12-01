import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'autoscaler',
  covers: ['big-server'],
  eli5: {
    analogy: 'The supermarket manager opening and closing checkouts',
    story: [
      'Picture a supermarket. When queues get long, the manager opens another checkout; when the shop is quiet, cashiers go on break. That is **horizontal autoscaling**: more identical workers when demand rises, fewer when it falls.',
      'The manager cannot react instantly. They glance at the queues every few minutes, and a cashier called in from the back needs time to arrive and log in. If a coach of tourists walks in, the queue grows long before the new tills open.',
      'So good managers plan. They add staff before the Saturday rush (**scheduled** scaling) and learn from last month’s pattern (**predictive** scaling). They also wait a while before sending people home, so tills do not open and close every minute (**cooldown**).',
      'The other option is one giant super-fast checkout (**vertical** scaling, the big server). It is simple until it breaks or until no faster till exists. Then every customer waits.',
    ],
    mapping: [
      { everyday: 'Opening another checkout', technical: '**Scale out**: add an instance or pod behind the load balancer.' },
      { everyday: 'A bigger, faster checkout', technical: '**Scale up**: move to a larger machine or give a pod more CPU and memory.' },
      { everyday: 'Queue length the manager watches', technical: 'The **scaling signal**: CPU, requests per instance, queue depth or a custom metric.' },
      { everyday: 'Checking every few minutes', technical: 'The **control loop** period (the Kubernetes HPA syncs every 15 s by default).' },
      { everyday: 'Cashier walking in from the back', technical: '**Provisioning and warm-up time**: node launch, image pull, boot, cache and JIT warm-up.' },
      { everyday: 'Not sending staff home too quickly', technical: '**Cooldown** or **stabilization window** that delays scale-in to avoid flapping.' },
    ],
    terms: [
      { term: 'Scale out / in', means: 'Add or remove identical instances (horizontal scaling).' },
      { term: 'Scale up / down', means: 'Make one instance bigger or smaller: more CPU, memory or disk (vertical scaling).' },
      { term: 'Target tracking', means: 'Keep a metric near a set value (for example 60% CPU) by adding capacity in proportion to how far off it is.' },
      { term: 'Cooldown', means: 'A pause after a scaling action during which further simple-scaling actions wait, so the last change can take effect.' },
      { term: 'Stabilization window', means: 'Look back over recent recommendations and pick the safest one (the highest, for scale-down) before acting.' },
      { term: 'Headroom', means: 'Spare capacity kept on purpose so a spike is absorbed while new capacity starts.' },
      { term: 'Warm-up', means: 'Time after an instance starts before it serves at full speed: boot, health checks, caches, JIT compilation.' },
      { term: 'Predictive scaling', means: 'Forecasting load from past daily or weekly patterns and adding capacity before it is needed.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One trip around the autoscaling loop',
      alt: 'Load rises. Agents export metrics, an aggregator stores them, and the controller computes desired replicas from current replicas times current over target. A stabilizer and min and max bounds adjust the number; the actuator creates pods, the scheduler places them, the node autoscaler adds nodes if needed, pods boot and warm up, pass readiness and only then take traffic. Each step adds delay.',
      art: `
 load rises
   |
 [metrics] scrape 15-60 s ---> [aggregator / metrics API]
   |                                    |
   |             desired = ceil(n * current / target)
   |                                    v
   |                 [controller] every 15 s (HPA)
   |                                    |
   |            [stabilizer + min/max + rate limits]
   |                                    v
   |              [actuator] create 6 pods / instances
   |                                    v
   |        [scheduler] no room? --> [node autoscaler]
   |                                    |  launch: 1-3 min
   |                                    v
   |            pull image, boot, warm caches and JIT
   |                                    v
   +------------- readiness OK --> LB sends traffic
 total reaction: tens of seconds to several minutes
`,
    },
    layers: [
      {
        layer: 'CPU',
        detail:
          '**The default signal.** CPU utilisation is cheap and moves with load for compute-bound services, which is why target tracking on average CPU is the usual default. It fails for I/O-bound work (threads wait, CPU stays low) and under CFS throttling, where latency rises before utilisation does. In Kubernetes, utilisation is measured against the pod’s CPU **request**, so wrong requests give wrong scaling.',
      },
      {
        layer: 'Memory',
        detail:
          '**Usually a poor horizontal signal.** Many runtimes keep heap after load drops, so memory-based scale-in rarely happens. Memory is the classic vertical problem instead: the Vertical Pod Autoscaler recommends requests from observed usage, and a big server is often chosen because a dataset must fit in RAM. Scaling up memory on a single box has a hard ceiling set by the largest instance type.',
      },
      {
        layer: 'Network',
        detail:
          '**New capacity must be wired in.** Each new instance registers with the load balancer, passes health checks, and opens connection pools to every dependency. Scaling out the app multiplies connections to databases and caches; scale-in must drain keep-alive and long-lived connections before termination.',
      },
      {
        layer: 'Control plane',
        detail:
          '**The loop and its delays.** The HPA computes `desiredReplicas = ceil(currentReplicas × currentMetric / desiredMetric)` every 15 s, skips changes within a 0.1 tolerance, and by default waits a 300 s scale-down stabilization window. EC2 Auto Scaling’s default cooldown for simple scaling is 300 s. Node autoscalers (Cluster Autoscaler, Karpenter) react to pods that cannot be scheduled, and cloud quotas cap them all.',
      },
      {
        layer: 'Data structure',
        detail:
          '**Recommendation history.** A stabilizer stores recent desired-replica values with timestamps and, for scale-down, uses the maximum within the window. Predictive scalers keep days or weeks of metric history and produce an hourly forecast; AWS predictive scaling uses up to 14 days of data to forecast the next 48 hours.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Direction: scale up or scale out',
      intro:
        'The first decision is whether to make one machine bigger or add more machines. Interviewers expect you to know when a big server is the right answer, what its ceiling looks like, and how to plan the move to horizontal scaling before you hit it.',
      strategies: [
        {
          name: 'Vertical scaling (scale up to a bigger server)',
          plain: 'Move the workload to a machine with more CPU cores, memory and faster disks, without changing the software.',
          how: [
            'Measure the bottleneck: CPU, memory, disk I/O or network.',
            'Pick a larger instance class or hardware generation.',
            'Move with a replica promotion or a planned restart.',
            'Re-tune the software (buffer pools, worker counts) for the new size.',
          ],
          diagram: {
            title: 'One box, growing',
            alt: 'A single 8 vCPU server grows to 32 and then 96 vCPU. Throughput rises but flattens because serial work and locks do not speed up, and the box is still one failure domain.',
            art: `
 [ 8 vCPU ] --> [ 32 vCPU  ] --> [ 96 vCPU          ]
   593 r/s       1,255 r/s         1,670 r/s  (lab)
 throughput flattens: serial work + locks + NUMA
 one host = one failure domain = one maintenance window
 next step after the largest size: none (ceiling)
`,
          },
          pros: [
            'No code changes, no distributed-systems problems.',
            'Strong consistency and transactions stay simple on one node.',
            'Often the cheapest fix for a database or a stateful service in the short term.',
          ],
          cons: [
            'Hard ceiling at the largest available machine.',
            'Single failure domain: a host fault takes everything down without a standby.',
            'Price per core often rises at the top sizes; resizing usually needs a restart or failover.',
          ],
          useCases: [
            'Primary relational databases before sharding.',
            'Legacy or single-threaded services.',
            'Early-stage products where simplicity matters most.',
          ],
          avoidWhen: 'Avoid it as the long-term plan for stateless tiers or for loads that will outgrow the largest instance within your planning horizon.',
        },
        {
          name: 'Horizontal scaling (scale out identical instances)',
          plain: 'Run many identical copies behind a load balancer and change how many there are as load changes.',
          how: [
            'Make instances stateless or partition the state.',
            'Put them behind a load balancer with health checks.',
            'Spread them across zones so a zone loss leaves enough capacity.',
            'Let an autoscaler change the count from a metric or schedule.',
          ],
          diagram: {
            title: 'Many small boxes behind a load balancer',
            alt: 'A load balancer spreads traffic across instances in three zones. One instance fails and the others keep serving; the autoscaler adds a replacement.',
            art: `
               +---------- LB -----------+
               |            |            |
        zone a [i1][i2] zone b [i3][i4] zone c [i5][i6]
                     x i2 fails
        survivors carry load; autoscaler adds [i7]
 losing 1 of 12 nodes keeps ~92% of capacity (lab)
`,
          },
          pros: [
            'Near-linear capacity for independent requests.',
            'Instance and zone failures remove only a slice of capacity.',
            'Capacity follows demand, so idle cost can fall.',
          ],
          cons: [
            'Needs stateless design or partitioned state.',
            'More moving parts: load balancing, discovery, deploys, distributed debugging.',
            'Scaling out the app can overload shared dependencies such as the database.',
          ],
          useCases: ['Web, API and worker tiers.', 'Stream consumers up to the partition count.', 'Batch fleets.'],
          avoidWhen: 'Avoid forcing it onto a single-writer database before vertical headroom and read replicas are exhausted; the rewrite cost is high.',
        },
        {
          name: 'Vertical Pod Autoscaler (automatic right-sizing)',
          plain: 'A controller watches each container’s real CPU and memory use and sets its requests to match, so pods are neither starved nor wasteful.',
          how: [
            'The recommender collects usage history per container.',
            'It recommends requests (target, lower and upper bounds).',
            'Update modes decide what happens: `Off` only recommends, `Initial` sets on creation, `Recreate` evicts to apply, `InPlaceOrRecreate` resizes in place when possible.',
            'Bounds in the resource policy stop extreme values.',
          ],
          diagram: {
            title: 'Usage history becomes requests',
            alt: 'The VPA recommender reads usage samples from metrics, computes a recommended request, and the updater applies it by recreating the pod or resizing it in place.',
            art: `
 [pod usage samples] --> [recommender] --> target: 350m / 600Mi
                                |
                    updateMode: Off | Initial |
                    Recreate | InPlaceOrRecreate
                                v
          [updater] evict or resize --> pod with new requests
`,
          },
          pros: [
            'Fixes the most common cause of bad scaling: wrong requests.',
            '`Off` mode gives free sizing advice with no risk.',
            'Helps workloads that cannot scale horizontally.',
          ],
          cons: [
            'Applying changes may restart pods.',
            'Conflicts with an HPA that scales on the same CPU or memory metric.',
            'It is an add-on, not part of core Kubernetes.',
          ],
          useCases: [
            'Right-sizing requests across many services.',
            'Singleton controllers and stateful pods.',
            'Recommendation-only reports for cost reviews.',
          ],
          avoidWhen: 'Avoid running it in an applying mode alongside an HPA on CPU or memory for the same workload.',
        },
        {
          name: 'Scale up first, then out (planned exit)',
          plain:
            'Use bigger machines while that is cheap and simple, but measure the trend and prepare the horizontal design before the largest size is reached.',
          how: [
            'Track utilisation and growth rate per resource.',
            'Compute months until the largest instance would be at 70–80%.',
            'Add read replicas, caching and connection pooling to buy time.',
            'Start the split (shard, extract service) with at least one hardware generation of headroom left.',
          ],
          diagram: {
            title: 'An escalation ladder with an exit',
            alt: 'A ladder: tune queries, add cache, add read replicas, scale up the primary, and then shard or split before hitting the ceiling. A dotted line marks the ceiling of the largest instance.',
            art: `
 load ^                                 ceiling (largest box)
      |- - - - - - - - - - - - - - - - - - - - - - - - - -
      |                             shard / split  <- start
      |                     scale up primary       before
      |             read replicas                  here
      |     cache + pooling
      | tune queries
      +---------------------------------------------> time
`,
          },
          pros: ['Keeps the system simple for as long as possible.', 'Gives a dated, measurable trigger for a hard migration.'],
          cons: ['Requires discipline in capacity tracking.', 'Migrations started late are rushed and risky.'],
          useCases: ['A single primary database growing 5–10% a month.', 'A monolith whose largest node is already at 50% CPU.'],
          avoidWhen: 'Avoid it when the workload is already horizontal and stateless; then just scale out.',
        },
      ],
    },
    {
      name: 'Reactive policies: when and by how much',
      intro:
        'Reactive policies watch a metric and change capacity after it moves. They differ in how big each change is and how they avoid overreacting. Know the trade-off between simple, step and target tracking, and when CPU is the wrong signal.',
      strategies: [
        {
          name: 'Simple threshold scaling with a cooldown',
          plain: 'If a metric crosses a line, add or remove a fixed number of instances, then wait before doing anything else.',
          how: [
            'An alarm fires when, for example, CPU > 80% for 3 minutes.',
            'Add a fixed amount, such as 2 instances.',
            'Wait out the cooldown (EC2 Auto Scaling defaults to 300 s) before the next simple action.',
            'A second alarm removes instances when CPU < 40%.',
          ],
          diagram: {
            title: 'One fixed step, then wait',
            alt: 'CPU crosses 80%, two instances are added, and a five-minute cooldown starts. During the cooldown CPU stays above the line but nothing happens, so the fleet falls behind a fast ramp.',
            art: `
 CPU %
 100 |        ______________
  80 |-------/--------------\\------- alarm line
     |      /   +2 ... wait 300 s ... +2
  40 |-----/------------------------\\--- scale-in line
     +--------------------------------------> time
 lab: dropped 2.9 M requests on a 10-minute ramp
`,
          },
          pros: ['Easy to explain and audit.', 'Predictable size of each change.'],
          cons: [
            'Too slow for fast ramps: one step per cooldown.',
            'Fixed steps are too big for small fleets and too small for large ones.',
            'AWS documentation recommends, as a best practice, not using simple scaling policies.',
          ],
          useCases: ['Legacy setups and very small fleets with slow, gentle load changes.'],
          avoidWhen: 'Avoid it for anything with traffic spikes; use step scaling or target tracking.',
        },
        {
          name: 'Step scaling',
          plain: 'Change capacity by more when the metric is further past the threshold, using a table of steps.',
          how: [
            'Define bands: CPU 80–100% → +2; above 100% of capacity → +50%.',
            'An alarm evaluates the metric and picks the matching step.',
            'Steps keep responding while earlier instances warm up, rather than waiting for a cooldown.',
            'A separate scale-in policy removes capacity in smaller steps.',
          ],
          diagram: {
            title: 'Bigger breach, bigger step',
            alt: 'A table maps how far the metric is over the threshold to an adjustment: a small breach adds two instances, a large breach adds fifty percent of the fleet.',
            art: `
  metric vs threshold        adjustment
  ------------------------   -----------------
  below 40%                  -2 (slowly)
  80% .. 100%                +2
  above 100% (overloaded)    +50% of current
  lab: dropped 44,550 requests (vs 2.9 M simple)
`,
          },
          pros: ['Reacts in proportion to the breach.', 'You control exact behaviour per band.'],
          cons: ['You own the tuning of every band and alarm.', 'Still reactive: does not hide boot time.'],
          useCases: ['Custom metrics with known non-linear behaviour.', 'Fleets where you want aggressive scale-out but cautious scale-in.'],
          avoidWhen: 'Avoid it when a metric scales proportionally with instances; target tracking does the same job with less tuning.',
        },
        {
          name: 'Target tracking (proportional control, Kubernetes HPA)',
          plain: 'Pick a target value for a metric, such as 60% CPU, and let the autoscaler compute how many instances keep it there.',
          how: [
            'Choose a metric that falls as instances are added (average CPU, requests per target).',
            'Set the target with headroom, for example 50–70% CPU.',
            'The controller computes `desired = ceil(current × metric / target)`; the HPA skips changes within a 0.1 tolerance.',
            'Scale-out is fast; scale-in is slowed by a stabilization window.',
          ],
          diagram: {
            title: 'Desired replicas from the ratio',
            alt: 'Ten pods run at 90% CPU against a 60% target. The controller computes ten times ninety over sixty equals fifteen pods and adds five. After they are ready, CPU falls back to about 60%.',
            art: `
  now:    10 pods at 90% CPU     target 60%
  desired = ceil(10 * 90 / 60) = 15   --> +5 pods
  later:  15 pods at ~60% CPU    |ratio - 1| <= 0.1
                                 --> no change
  lab: dropped 3,900 requests on the same ramp
`,
          },
          pros: ['One number to set; the math adapts to fleet size.', 'The default in HPA, EC2, ECS and many managed services.'],
          cons: ['Only as good as the metric: it must move proportionally with capacity.', 'Still reacts after load arrives, so boot time causes a gap.'],
          useCases: ['Stateless web and API tiers on CPU or requests per instance.', 'Most Kubernetes Deployments via the HPA.'],
          avoidWhen: 'Avoid CPU targets for I/O-bound or queue-driven work; track queue depth or latency-related custom metrics instead.',
        },
        {
          name: 'Queue depth and custom metric scaling (KEDA)',
          plain: 'Scale workers on how much work is waiting, such as messages in a queue or consumer lag, instead of on CPU.',
          how: [
            'Expose a metric such as backlog per worker or Kafka consumer lag.',
            'Set a target, for example 100 messages per worker.',
            'KEDA feeds the metric to the HPA through the external metrics API and can scale a Deployment to zero when idle.',
            'Cap replicas at what downstream systems and partition counts can use.',
          ],
          diagram: {
            title: 'Workers follow the backlog',
            alt: 'A queue holds 6,000 messages. KEDA reads the length, divides by a target of 100 per worker, and asks the HPA for 60 workers. As the queue drains, the worker count falls, down to zero when empty.',
            art: `
 [producers] --> [ queue: 6,000 msgs ] --> [workers x N]
                         |
                   [KEDA scaler]  N = ceil(6000 / 100) = 60
                         v
                     [HPA] --> Deployment replicas 60
 queue empty for a while --> scale to 0 (optional)
`,
          },
          pros: ['Matches the real goal (drain work in time).', 'Works for I/O-bound workers whose CPU stays low.', 'Large library of event-source scalers.'],
          cons: [
            'One more component and metrics path to operate.',
            'Workers beyond the partition count of a stream sit idle.',
            'Poison messages can inflate the backlog and the bill.',
          ],
          useCases: ['SQS, RabbitMQ or Kafka consumers.', 'Video or image processing pipelines.', 'Scaling on business metrics like pending orders.'],
          avoidWhen: 'Avoid it for request-serving tiers where latency per request, not backlog, defines success.',
        },
      ],
    },
    {
      name: 'Proactive capacity: beat the boot time',
      intro:
        'Reactive scaling is always late by the time it takes to notice, decide, provision and warm up. These strategies add capacity before the load arrives or make new capacity ready faster. Senior answers combine one of them with target tracking.',
      strategies: [
        {
          name: 'Scheduled scaling',
          plain: 'Change minimum or desired capacity at known times, like a staff rota for Saturday mornings.',
          how: [
            'Find recurring peaks: business hours, sales, sports events, batch windows.',
            'Create scheduled actions (cron expression and time zone) that raise the minimum before the peak.',
            'Keep target tracking on top for anything unexpected.',
            'Lower the minimum after the peak.',
          ],
          diagram: {
            title: 'Raise the floor before the rush',
            alt: 'A daily load curve rises at 9:00. A scheduled action raises the minimum to 60 at 8:45 so capacity is already in place; target tracking handles variation above the floor.',
            art: `
 cap ^             floor 60 (08:45 - 18:00)
     |        +---------------------------+
     |  load /                             \\
     | _____/                               \\_____
     |  min 12                                min 12
     +---------------------------------------------> time
 lab: 0 dropped requests, 47.8 instance-hours
`,
          },
          pros: ['Simple and reliable for known events.', 'No forecasting model to trust.'],
          cons: ['Wrong if the schedule changes (holidays, time zones).', 'Pays for the floor even if the peak is small.'],
          useCases: ['Business-hours internal apps.', 'Planned launches, sales and TV events.', 'Nightly batch windows.'],
          avoidWhen: 'Avoid relying on it alone for traffic without a regular pattern.',
        },
        {
          name: 'Predictive scaling (forecast-driven)',
          plain: 'Learn daily and weekly patterns from history and launch capacity ahead of the forecast peak.',
          how: [
            'Feed the scaler a load metric with history (AWS needs at least 24 hours and uses up to 14 days).',
            'It produces a forecast (AWS: hourly, for the next 48 hours) and schedules capacity ahead of it.',
            'Start in forecast-only mode and compare the forecast with reality.',
            'Keep a reactive policy alongside for surprises.',
          ],
          diagram: {
            title: 'Forecast first, react to the rest',
            alt: 'Past weeks of load produce a forecast curve for tomorrow. Capacity is launched a few minutes before each forecast rise, and target tracking covers the gap when actual load exceeds the forecast.',
            art: `
 history (14 days) --> [forecast model] --> next 48 h
                                  |
          launch capacity ~boot time before forecast rise
                                  v
 cap  ____/""""""\\____   actual load above forecast?
 load ___/""""""""\\___   --> target tracking adds more
 lab: 0 dropped requests, 46.2 instance-hours
`,
          },
          pros: ['Hides boot time for regular patterns.', 'Can cost less than a fixed high floor.'],
          cons: ['Useless for one-off spikes with no history.', 'A bad forecast can over- or under-provision; needs monitoring.'],
          useCases: ['Consumer apps with strong daily cycles.', 'Services with long instance start-up times.'],
          avoidWhen: 'Avoid it for new services without history or for spiky, event-driven traffic with no pattern.',
        },
        {
          name: 'Warm pools and pre-initialized instances',
          plain: 'Keep some instances already booted and set up, but stopped or idle, so scale-out only has to switch them on.',
          how: [
            'Create a warm pool next to the Auto Scaling group.',
            'Instances run their slow initialization once, then wait in `Stopped`, `Running` or `Hibernated` state.',
            'On scale-out the group takes instances from the pool first.',
            'Stopped instances cost mostly storage, not compute.',
          ],
          diagram: {
            title: 'Initialize once, start fast',
            alt: 'A cold launch takes several minutes to boot, install and warm up. A warm pool instance has already done that work while stopped and only needs to start, which takes much less time.',
            art: `
 cold:  launch -> boot -> install -> warm caches -> ready
        |---------------- several minutes ----------|
 warm:  [pool: stopped, already initialized]
        start -> ready
        |-- much shorter --|
`,
          },
          pros: ['Cuts reaction time for apps with long start-up.', 'Cheaper than running the same capacity all the time.'],
          cons: ['Extra lifecycle to manage (hooks, patching pool instances).', 'Does not help if the bottleneck is elsewhere.'],
          useCases: ['Java or .NET services with long warm-up.', 'Instances that download large models or datasets at boot.'],
          avoidWhen: 'Avoid it for containers that start in seconds; pod-level headroom is simpler.',
        },
        {
          name: 'Overprovisioning with placeholder pods',
          plain:
            'Run low-priority “balloon” pods that hold spare node capacity; real pods evict them instantly, and the node autoscaler replaces the balloons.',
          how: [
            'Create a PriorityClass with negative priority.',
            'Run a Deployment of pause containers that request the headroom you want.',
            'When real pods are pending, the scheduler preempts the balloons and places the real pods immediately.',
            'Evicted balloons become pending and trigger node scale-up in the background.',
          ],
          diagram: {
            title: 'Spare room held by balloons',
            alt: 'A node holds real pods plus two low-priority balloon pods. When new real pods arrive, the balloons are preempted, the real pods start at once, and the pending balloons cause a new node to be added.',
            art: `
 node-1 [app][app][app][balloon][balloon]
 HPA adds 2 app pods --> balloons preempted
 node-1 [app][app][app][app][app]   <- starts in seconds
 balloons pending --> node autoscaler adds node-2
 node-2 [balloon][balloon]          <- headroom restored
`,
          },
          pros: ['Removes node launch time from the critical path.', 'Headroom size is explicit and tunable.'],
          cons: ['You pay for idle capacity.', 'Needs priorities and preemption configured correctly.'],
          useCases: ['Kubernetes clusters with bursty services and slow node launch.', 'Latency-critical tiers on HPA.'],
          avoidWhen: 'Avoid it for batch clusters where waiting a few minutes for nodes is acceptable.',
        },
      ],
    },
    {
      name: 'Stability and the layers underneath',
      intro:
        'A fast autoscaler that oscillates or scales things that cannot get capacity makes outages worse. These strategies keep the loop stable, scale the nodes under the pods, and bound what the loop may do.',
      strategies: [
        {
          name: 'Cooldown and stabilization windows',
          plain: 'Wait or look back before acting again, so noise and short dips do not make capacity jump up and down.',
          how: [
            'Cooldown (EC2 simple scaling, default 300 s): after an action, further simple actions wait.',
            'HPA scale-down stabilization (default 300 s): use the highest recommendation of the last 5 minutes.',
            'Scale-up usually has no window, so spikes are met quickly.',
            'Rate policies cap change per period, such as 100% or 4 pods per 15 s.',
          ],
          diagram: {
            title: 'Highest recommendation in the window wins',
            alt: 'Raw recommendations bounce between 31 and 40 replicas every 15 seconds. With a 300-second scale-down window the controller uses the highest recent value, so the replica count stays steady.',
            art: `
 raw recommendation:  38 33 40 31 36 34 39 32 ...
 window 0 s   -> replicas: 38 33 40 31 36 ...  (flaps)
 window 300 s -> replicas: 38 38 40 40 40 ...  (steady)
 lab, 2 h of noise: 298 changes -> 9 changes
 cost: ~6 more replicas on average
`,
          },
          pros: ['Prevents flapping and the restarts, cache misses and cost it causes.', 'Cheap to configure.'],
          cons: ['Holds extra capacity longer.', 'Too long a cooldown makes scale-out dangerously slow.'],
          useCases: ['Every production autoscaler.', 'Noisy metrics such as per-minute request counts.'],
          avoidWhen: 'Avoid a cooldown on scale-out for spiky traffic; prefer a scale-in window instead.',
        },
        {
          name: 'Node autoscaling: Cluster Autoscaler and Karpenter',
          plain: 'When pods cannot fit on existing machines, add machines; when machines are underused, move pods and remove them.',
          how: [
            'The scheduler marks pods unschedulable when no node has room for their requests.',
            'Cluster Autoscaler grows a matching node group; Karpenter provisions nodes from NodePool constraints.',
            'Consolidation removes or replaces underused nodes after pods are moved.',
            'Both react to requests, not real usage, so requests must be right.',
          ],
          diagram: {
            title: 'Pods drive nodes',
            alt: 'The HPA creates pods, some cannot be scheduled, the node autoscaler asks the cloud API for nodes, and after one to a few minutes the nodes join and the pods start. Later consolidation removes empty nodes.',
            art: `
 [HPA] +6 pods --> [scheduler] 2 fit, 4 pending
                                     |
                         [Cluster Autoscaler | Karpenter]
                                     | cloud API
                                     v
                      new node joins (1-3 min) -> 4 run
 later: node mostly empty --> drain --> consolidate
`,
          },
          pros: ['Cluster size follows workload demand.', 'Karpenter can choose instance types per pending pods.'],
          cons: ['Slowest part of the loop.', 'Bounded by cloud quotas and capacity in each zone.', 'Consolidation evicts pods, so budgets matter.'],
          useCases: ['Any Kubernetes cluster with variable load.', 'Mixed workloads needing different instance types.'],
          avoidWhen: 'Avoid aggressive consolidation for stateful or long-running pods without PodDisruptionBudgets.',
        },
        {
          name: 'Scale to zero (serverless style)',
          plain: 'Run no instances while idle and start one when the first request or message arrives.',
          how: [
            'An activator or event source watches for work.',
            'On the first event it scales from 0 to 1 and buffers or retries the request.',
            'After an idle period it scales back to 0.',
            'Keep a minimum of 1 for latency-sensitive paths to avoid cold starts.',
          ],
          diagram: {
            title: 'Zero until work arrives',
            alt: 'No pods run while the queue is empty. A message arrives, the scaler starts one pod, which cold-starts and processes the message; after an idle period pods go back to zero.',
            art: `
 idle:    queue empty  --> replicas 0   (cost ~0)
 event:   1 msg        --> 0 -> 1 pod   (cold start)
 busy:    backlog 500  --> 5 pods
 idle again for N min  --> replicas 0
`,
          },
          pros: ['Lowest cost for spiky or rare workloads.', 'Good fit for dev, preview and batch environments.'],
          cons: ['First request pays the cold start.', 'Connection-heavy services may be slow to come up.'],
          useCases: ['Event-driven jobs, webhooks, internal tools.', 'Knative, Cloud Run, Lambda and KEDA workloads.'],
          avoidWhen: 'Avoid it for user-facing APIs with tight latency SLOs unless a warm minimum is kept.',
        },
        {
          name: 'Bounds and dependency-aware caps',
          plain: 'Set minimum and maximum capacity and scaling rates that reflect what the rest of the system can handle.',
          how: [
            'Minimum = enough to survive a zone loss at peak with the start-up delay.',
            'Maximum = what the database, connection pools, licences and quotas can support.',
            'Limit change rates so caches, pools and dependencies keep up.',
            'Alert when the autoscaler sits at its maximum.',
          ],
          diagram: {
            title: 'Caps from the slowest dependency',
            alt: 'An app tier could scale to 300 pods, but the database allows 500 connections and each pod uses 5, so the maximum is set to 100. Hitting the maximum raises an alert instead of breaking the database.',
            art: `
 app pods x pool 5  -->  [DB max 500 connections]
 max replicas = 500 / 5 = 100 (minus admin headroom)
 at max? --> alert + shed load, do not add pods
 min replicas = zone-loss survivors at peak
`,
          },
          pros: ['Stops the autoscaler from scaling into an outage.', 'Makes cost and capacity limits explicit.'],
          cons: ['Wrong bounds either waste money or cap you during real growth.', 'Needs revisiting as dependencies change.'],
          useCases: ['Every autoscaled tier with shared dependencies.', 'Multi-tenant clusters with quotas.'],
          avoidWhen: 'Avoid setting maximums once and forgetting them; review them with every capacity plan.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'New instances overloaded during warm-up',
      plain:
        'A new instance passes its health check and gets a full share of traffic while its caches are empty and its code is not yet JIT-compiled. It runs slowly, its CPU spikes, and the autoscaler reads that as more load.',
      symptom: 'Latency and errors rise right after each scale-out; new instances show far higher CPU and latency than old ones; scale-out overshoots.',
      detect: 'Latency and CPU split by instance age; error rate in the first minutes after `Ready`; comparison of metrics with and without new instances.',
      prevent:
        'Readiness that passes only after warm-up, load balancer slow start, a warm-up period so new instances do not count toward the metric yet (EC2 instance warmup), and pre-warming caches.',
      fix: 'Enable slow start or warm-up exclusion, then tune readiness to include a synthetic warm-up request.',
    },
    {
      name: 'Missing or stale metrics freeze the scaler',
      plain:
        'The autoscaler can only act on metrics it can read. If the metrics server, Prometheus adapter or CloudWatch pipeline breaks or lags, scaling stops or acts on old data, usually right when load changes.',
      symptom: 'Replica count flat while load climbs; HPA status shows `FailedGetResourceMetric` or `<unknown>` targets; scaling lags load by minutes.',
      detect: 'Alert on HPA conditions (`ScalingActive=False`), metric age and scrape failures; dashboards of desired vs current replicas.',
      prevent: 'Run the metrics pipeline highly available, keep a safe minimum capacity, and pair reactive scaling with scheduled floors for known peaks.',
      fix: 'Restore the metrics path; scale manually to a safe level meanwhile.',
    },
    {
      name: 'HPA and VPA fighting over the same metric',
      plain:
        'The HPA adds pods when CPU per pod is high; the VPA raises CPU requests when usage per pod is high. Both react to the same signal, so each change undoes the other’s effect and pods are evicted repeatedly.',
      symptom: 'Replica counts and requests oscillate together; pods restarted by the VPA updater during peaks.',
      detect: 'Correlate HPA scaling events with VPA evictions on the same workload.',
      prevent:
        'Use the VPA in `Off` mode for advice, or scale the HPA on a different metric (requests per second, queue depth) while the VPA manages requests.',
      fix: 'Switch the VPA to `Off` or remove CPU and memory from the HPA metrics for that workload.',
    },
    {
      name: 'Scale-in terminates in-flight work',
      plain:
        'Scale-in picks an instance and terminates it. If that instance was running a long job, holding WebSocket clients or processing a message, the work is lost or repeated.',
      symptom: 'Bursts of failed jobs, reconnect storms or duplicate processing right after scale-in events.',
      detect: 'Errors correlated with termination events; jobs that restart from the beginning; message redelivery counts.',
      prevent:
        'Graceful shutdown and draining, lifecycle hooks or `preStop` with an adequate grace period, scale-in protection for busy instances, and idempotent, checkpointed jobs.',
      fix: 'Lengthen the grace period or protect instances while busy; make jobs resumable.',
    },
    {
      name: 'Uneven capacity across zones after scale-out',
      plain:
        'One zone runs short of the requested instance type or hits a quota, so new capacity lands only in the others. The fleet looks large enough, but a zone failure would remove most of it.',
      symptom: 'Instance or pod counts skewed by zone; capacity errors such as insufficient capacity in the cloud activity log.',
      detect: 'Per-zone capacity dashboards and alerts on imbalance; topology spread constraint violations.',
      prevent: 'Allow several instance types, use topology spread constraints, keep per-zone minimums, and request quota ahead of peaks.',
      fix: 'Add alternative instance types or zones, then rebalance.',
    },
    {
      name: 'Failover target smaller than the scaled-up primary',
      plain:
        'A team scales up only the primary database or big server to handle growth. The standby or replicas stay on the old size, so after a failover the new primary is too small and falls over, or replicas lag because they cannot replay writes fast enough.',
      symptom: 'Replica lag grows during peaks; after failover, CPU is at 100% and latency is far higher than before.',
      detect: 'Compare instance classes across primary and standbys; alert on replica lag and on failover drills that miss latency targets.',
      prevent: 'Scale standbys and the primary together, and include failover in load tests after every vertical change.',
      fix: 'Resize the standby, then fail back or promote a correctly sized replica.',
    },
    {
      name: 'Requests that do not match real usage',
      plain:
        'Node autoscalers and HPA utilisation both use pod resource requests. If requests are far below real use, nodes are packed too tightly and pods throttle; if far above, the cluster scales out nodes that sit mostly idle.',
      symptom: 'Pods pending while nodes show low real CPU, or nodes at 100% real CPU while the scheduler thinks they are half empty.',
      detect: 'Requests vs actual usage per workload (VPA recommendations in `Off` mode are a quick report).',
      prevent: 'Right-size requests from measured usage, review them after big releases, and enforce sensible defaults with LimitRanges.',
      fix: 'Apply corrected requests, then let consolidation repack the nodes.',
    },
  ],
  matrix: {
    caption: 'Autoscaling strategies compared. Numbers are lab results or typical approximations, not guarantees.',
    rows: [
      {
        strategy: 'Vertical (bigger server)',
        latency: 'Restart or failover to resize',
        consistency: 'Simple: one node',
        complexity: 'Low',
        cost: 'Rises fast at top sizes',
        bestFor: 'Primary DBs, legacy apps',
      },
      {
        strategy: 'Horizontal (scale out)',
        latency: 'Boot + warm-up per instance',
        consistency: 'Needs stateless or partitioned state',
        complexity: 'Medium',
        cost: 'Linear, pay for what runs',
        bestFor: 'Web, API, worker tiers',
      },
      {
        strategy: 'VPA right-sizing',
        latency: 'Pod restart to apply (unless in place)',
        consistency: 'n/a',
        complexity: 'Low–medium',
        cost: 'Cuts waste from bad requests',
        bestFor: 'Request tuning, singletons',
      },
      {
        strategy: 'Simple + cooldown',
        latency: 'One step per cooldown (slow)',
        consistency: 'n/a',
        complexity: 'Low',
        cost: 'Under-provisions on ramps',
        bestFor: 'Tiny, gentle workloads',
      },
      {
        strategy: 'Step scaling',
        latency: 'Proportional to breach',
        consistency: 'n/a',
        complexity: 'Medium (bands)',
        cost: 'Moderate',
        bestFor: 'Non-linear custom metrics',
      },
      {
        strategy: 'Target tracking',
        latency: 'Reactive; boot-time gap',
        consistency: 'n/a',
        complexity: 'Low',
        cost: 'Headroom set by target',
        bestFor: 'Default for stateless tiers',
      },
      {
        strategy: 'Queue depth / custom metric',
        latency: 'Tracks backlog directly',
        consistency: 'n/a',
        complexity: 'Medium (metrics path)',
        cost: 'Can scale to zero',
        bestFor: 'Queue and stream workers',
      },
      {
        strategy: 'Scheduled',
        latency: 'Ready before known peaks',
        consistency: 'n/a',
        complexity: 'Low',
        cost: 'Pays for the floor',
        bestFor: 'Business hours, events',
      },
      {
        strategy: 'Predictive',
        latency: 'Ready before patterned peaks',
        consistency: 'n/a',
        complexity: 'Medium (trust the model)',
        cost: 'Often below a fixed floor',
        bestFor: 'Strong daily cycles',
      },
      {
        strategy: 'Warm pool / placeholder pods',
        latency: 'Removes launch time',
        consistency: 'n/a',
        complexity: 'Medium',
        cost: 'Idle headroom',
        bestFor: 'Slow-starting apps or nodes',
      },
      {
        strategy: 'Stabilization window',
        latency: 'Delays scale-in only',
        consistency: 'n/a',
        complexity: 'Low',
        cost: 'Slightly more replicas',
        bestFor: 'Every autoscaler',
      },
      {
        strategy: 'Scale to zero',
        latency: 'Cold start on first request',
        consistency: 'n/a',
        complexity: 'Medium',
        cost: 'Lowest when idle',
        bestFor: 'Rare or bursty jobs',
      },
    ],
  },
  cap: {
    applies: false,
    why: 'An autoscaler stores no shared application data, so CAP and PACELC do not apply to it directly. The related trade-off is in what it scales: a single big server is one consistent node with no partition to tolerate but no availability during its failure, while a horizontal tier spreads data and must pick CP or AP behaviour in its stores. Scaling decisions themselves should fail safe: when metrics are missing, hold or raise capacity rather than scaling in.',
  },
  tools: [
    {
      name: 'Kubernetes Horizontal Pod Autoscaler (autoscaling/v2)',
      type: 'Open source',
      pickWhen: 'Scale Deployments on CPU, memory, custom or external metrics with configurable scale-up and scale-down behaviour.',
      avoidWhen: 'The workload is a single stateful instance that cannot run multiple replicas.',
    },
    {
      name: 'Vertical Pod Autoscaler',
      type: 'Open source',
      pickWhen: 'Right-size CPU and memory requests from observed usage; start with `Off` mode.',
      avoidWhen: 'An HPA already scales the same workload on CPU or memory.',
    },
    {
      name: 'KEDA',
      type: 'Open source',
      pickWhen: 'Event-driven scaling on queue length, consumer lag, cron or many other sources, including scale to zero.',
      avoidWhen: 'Plain CPU-based HPA already fits and you do not need another controller.',
    },
    {
      name: 'Cluster Autoscaler',
      type: 'Open source',
      pickWhen: 'Node-group-based clusters on most clouds that need nodes added for pending pods and removed when unneeded.',
      avoidWhen: 'You need per-pod instance-type selection and fast consolidation; consider Karpenter where supported.',
    },
    {
      name: 'Karpenter',
      type: 'Open source',
      pickWhen: 'Provisioning nodes directly from NodePool constraints with consolidation, commonly on AWS EKS.',
      avoidWhen: 'Your cloud provider has no supported Karpenter integration.',
    },
    {
      name: 'Amazon EC2 Auto Scaling',
      type: 'Managed cloud',
      pickWhen: 'VM fleets on AWS with target tracking, step, scheduled and predictive policies plus warm pools.',
      avoidWhen: 'Workloads already on Kubernetes, where pod and node autoscalers own scaling.',
    },
    {
      name: 'Google Cloud managed instance group autoscaler / Azure VM Scale Sets autoscale',
      type: 'Managed cloud',
      pickWhen: 'The equivalent VM-fleet autoscaling on Google Cloud or Azure.',
      avoidWhen: 'You need cross-cloud identical behaviour; policies and defaults differ by provider.',
    },
    {
      name: 'Knative Serving / Cloud Run / AWS Lambda',
      type: 'Managed cloud',
      pickWhen: 'Request-driven scaling with scale to zero and no fleet to manage (Knative is the open-source option).',
      avoidWhen: 'Long-lived connections, heavy warm-up or strict cold-start limits.',
    },
  ],
  companies: [
    {
      company: 'Slack',
      what: 'In its January 4, 2021 outage, Slack’s web tier was scaled on CPU utilisation and Apache worker-thread utilisation. Network problems made threads wait, CPU dropped and triggered some automated downscaling, followed quickly by large upscaling. An attempt to add 1,200 servers stalled because the provisioning service hit the Linux open-files limit and an AWS quota.',
      source: { title: 'Slack’s Outage on January 4th 2021 (Slack Engineering)', url: 'https://slack.engineering/slacks-outage-on-january-4th-2021/' },
    },
    {
      company: 'Let’s Encrypt',
      what: 'Let’s Encrypt runs its certificate authority against a **single MariaDB database** to minimise complexity, with replicas taking some reads. In late 2020 it scaled up to servers with 2× AMD EPYC 7542 (64 cores) and 2 TB of RAM; median API time fell from about 90 ms to about 9 ms and primary CPU from over 90% to about 25%. It notes it may eventually need to shard.',
      source: {
        title: 'The Next Gen Database Servers Powering Let’s Encrypt (2021)',
        url: 'https://letsencrypt.org/2021/01/21/next-gen-database-servers.html',
      },
    },
    {
      company: 'Stack Overflow',
      what: 'In 2016 Stack Overflow described serving its sites from a small, mostly vertically scaled fleet, including 4 Microsoft SQL Servers and 11 IIS web servers, handling 209,420,973 HTTP requests to its load balancer on one sample day (February 9, 2016).',
      source: {
        title: 'Stack Overflow: The Architecture - 2016 Edition (Nick Craver)',
        url: 'https://nickcraver.com/blog/2016/02/17/stack-overflow-the-architecture-2016-edition/',
      },
    },
  ],
  lab: {
    title: 'Scale up vs out, scaling policies on a ramp, flapping and the wrong signal',
    goal: 'Put numbers on autoscaling decisions: how far a bigger box goes compared with more boxes, how many requests each policy drops on the same traffic ramp and at what cost, how a stabilization window stops flapping, and why CPU is the wrong signal for I/O-bound queue workers. This is a simplified seeded simulation, not a benchmark of any cloud.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'A few seconds of CPU.'],
    file: {
      name: 'autoscaler_lab.py',
      code: `# Autoscaling lab: scale up vs out, scaling policies on a traffic ramp, flapping vs a
# stabilization window, and CPU vs queue-depth signals. A simplified, seeded simulation.
import math
import random

print("1) Scale up vs scale out (5% of each node's work is serial; Amdahl's law)")
print("   scale-out assumes independent requests and 10% overhead for routing")
print("option                vCPU  speedup  req/s  after losing 1 host")
SERIAL, PER_CORE = 0.05, 100


def amdahl(n):
    return 1 / (SERIAL + (1 - SERIAL) / n)


for cores in (8, 32, 96, 192):
    s = amdahl(cores)
    print("1 box x %3d vCPU      %4d  %7.1f  %5.0f  0 req/s (down)" % (cores, cores, s, s * PER_CORE))
for nodes in (4, 12, 24):
    s = amdahl(8) * nodes * 0.9
    left = s * PER_CORE * (nodes - 1) / nodes
    print("%2d nodes x 8 vCPU     %4d  %7.1f  %5.0f  %5.0f req/s" % (nodes, nodes * 8, s, s * PER_CORE, left))

print()
print("2) Load ramps 1,000 -> 4,000 -> 1,000 req/s; 100 req/s per instance; boot 120 s")
CAP, BOOT, TARGET = 100, 120, 0.6


def load(t):
    if t < 600:
        return 1000
    if t < 1200:
        return 1000 + 3000 * (t - 600) / 600
    if t < 2400:
        return 4000
    if t < 3000:
        return 4000 - 3000 * (t - 2400) / 600
    return 1000


def sim(policy, T=3600):
    n, pending, last, dropped, inst_s, events = 12, [], -9999, 0.0, 0, 0
    for t in range(T):
        n += len([p for p in pending if p <= t])
        pending = [p for p in pending if p > t]
        lam = load(t)
        dropped += max(0.0, lam - n * CAP)
        inst_s += n + len(pending)
        if t % 60 or policy == "fixed":
            continue
        util = lam / (n * CAP)
        have = n + len(pending)
        want = have
        if policy == "simple":
            if t - last >= 300:
                if util > 0.8:
                    want += 2
                elif util < 0.4:
                    want -= 2
        elif policy == "step":
            if util > 1.0:
                want += max(2, int(have * 0.5))
            elif util > 0.8:
                want += 2
            elif util < 0.4 and t - last >= 300:
                want -= 2
        else:
            f = lam
            if policy == "predictive":
                f = max(load(t + 180), lam)
            goal = math.ceil(f / (CAP * TARGET))
            if goal > have or t - last >= 300:
                want = goal
            if policy == "scheduled" and 540 <= t < 2400:
                want = max(want, 60)
        want = max(4, want)
        if want > have:
            pending += [t + BOOT] * (want - have)
            last, events = t, events + 1
        elif want < have:
            n -= have - want
            last, events = t, events + 1
    return dropped, inst_s / 3600.0, events


print("policy                        dropped req  instance-hours  scale events")
for name, p in (
    ("fixed 12 instances", "fixed"),
    ("simple +2, cooldown 300 s", "simple"),
    ("step scaling", "step"),
    ("target tracking", "target"),
    ("target + scheduled floor 60", "scheduled"),
    ("predictive, 3 min ahead", "predictive"),
):
    d, h, e = sim(p)
    print("%-28s %12.0f  %14.1f  %12d" % (name, d, h, e))

print()
print("3) Noisy load around 2,000 req/s for 2 hours; HPA-style ceil(n x util / 0.6)")
rnd = random.Random(7)
noise = [2000 + rnd.gauss(0, 250) for _ in range(7200)]


def flap(window):
    n, hist, changes, tot = 34, [], 0, 0
    for t in range(0, 7200, 15):
        util = noise[t] / (n * CAP)
        raw = math.ceil(n * util / 0.6)
        if abs(util / 0.6 - 1) <= 0.1:
            raw = n
        hist.append((t, raw))
        hist = [h for h in hist if t - h[0] < max(window, 1)]
        goal = raw if raw > n else max(h[1] for h in hist)
        if goal != n:
            changes += 1
            n = goal
        tot += n
    return changes, tot / (7200 / 15)


print("scale-down stabilization  replica changes  avg replicas")
for w in (0, 60, 300):
    c, a = flap(w)
    print("%22d s  %15d  %12.1f" % (w, c, a))

print()
print("4) Queue workers: 600 msgs/s for 10 min then 100/s; each worker does 10 msgs/s")
print("   work is I/O-bound: a busy worker uses only 15% CPU")


def workers(signal):
    n, backlog, peak, done_at = 10, 0.0, 0.0, None
    for t in range(1800):
        rate = 600 if 60 <= t < 660 else 100
        backlog = max(0.0, backlog + rate - n * 10)
        peak = max(peak, backlog)
        if t > 660 and backlog == 0 and done_at is None:
            done_at = t
        if t % 30:
            continue
        if signal == "cpu":
            busy = min(1.0, (rate + backlog) / (n * 10))
            cpu = 0.15 * busy
            n = max(2, min(200, math.ceil(n * cpu / 0.6)))
        else:
            n = max(2, min(200, math.ceil((backlog / 60 + rate) / 10)))
    return peak, done_at


for name, s in (("CPU target 60%", "cpu"), ("queue depth (KEDA-style)", "queue")):
    pk, dn = workers(s)
    print("%-26s peak backlog %7.0f  drained at %s" % (name, pk, "t=%d s" % dn if dn else "never in 30 min"))
print("done")
`,
    },
    run: 'python3 autoscaler_lab.py',
    expect: [
      '1 box x 192 vCPU       192     18.2   1820  0 req/s (down)',
      '12 nodes x 8 vCPU       96     64.0   6400   5867 req/s',
      'fixed 12 instances                4928000            12.0             0',
      'simple +2, cooldown 300 s         2931300            21.4            10',
      'target tracking                      3900            43.7            14',
      'predictive, 3 min ahead                 0            46.2            14',
      '                     0 s              298          33.6',
      '                   300 s                9          40.1',
      'CPU target 60%             peak backlog  443620  drained at never in 30 min',
      'queue depth (KEDA-style)   peak backlog     500  drained at t=661 s',
      'done',
    ],
    sample: `option                vCPU  speedup  req/s  after losing 1 host
1 box x  32 vCPU        32     12.5   1255  0 req/s (down)
1 box x  96 vCPU        96     16.7   1670  0 req/s (down)
1 box x 192 vCPU       192     18.2   1820  0 req/s (down)
12 nodes x 8 vCPU       96     64.0   6400   5867 req/s
policy                        dropped req  instance-hours  scale events
fixed 12 instances                4928000            12.0             0
simple +2, cooldown 300 s         2931300            21.4            10
step scaling                        44550            43.1            13
target tracking                      3900            43.7            14
target + scheduled floor 60             0            47.8             7
predictive, 3 min ahead                 0            46.2            14
scale-down stabilization  replica changes  avg replicas
                     0 s              298          33.6
                    60 s               62          37.7
                   300 s                9          40.1
CPU target 60%             peak backlog  443620  drained at never in 30 min
queue depth (KEDA-style)   peak backlog     500  drained at t=661 s`,
    observe: [
      'From 32 to 192 vCPU a single box gains only about 45% throughput because the serial 5% dominates, and losing the host leaves nothing. Twelve 8 vCPU nodes beat one 96 vCPU box and keep about 92% of capacity after a node loss.',
      'On the same ramp, simple scaling with a cooldown drops about 2.9 million requests; target tracking drops about 3,900. Policy choice changes outcomes by orders of magnitude.',
      'Target tracking still drops requests because new instances need 120 s to boot. Scheduled and predictive scaling drop none by starting capacity early, for a few more instance-hours.',
      'Without a scale-down window the replica count changes about 300 times in two hours; a 300 s window cuts that to single digits for about six extra replicas on average.',
      'Scaling I/O-bound workers on CPU shrinks the pool to its minimum while the backlog grows past 400,000. Scaling on queue depth keeps the backlog near 500.',
    ],
    tryNext: [
      'Change `BOOT` to 30 (fast-starting containers) and compare target tracking with predictive scaling.',
      'Set `TARGET` to 0.8 instead of 0.6 and watch dropped requests and instance-hours trade off.',
      'In section 3, try a 30 s window and find the shortest window with fewer than 20 changes.',
      'Raise `SERIAL` to 0.15 and see how quickly vertical scaling stops paying off.',
    ],
    realTool: {
      title: 'Optional: watch a real HPA scale with a stabilization window',
      prereqs: ['A local Kubernetes cluster (kind or minikube) with metrics-server installed.', 'kubectl.'],
      files: [
        {
          name: 'hpa.yaml',
          lang: 'yaml',
          code: `apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: php-apache
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: php-apache
  minReplicas: 1
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 50
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 60
`,
        },
      ],
      run: [
        'kubectl apply -f https://k8s.io/examples/application/php-apache.yaml',
        'kubectl apply -f hpa.yaml',
        'kubectl run -i --tty load-generator --rm --image=busybox:1.28 --restart=Never -- /bin/sh -c "while sleep 0.01; do wget -q -O- http://php-apache; done"',
        'kubectl get hpa php-apache --watch',
      ],
      expected: [
        'TARGETS climbs well above 50% under load and REPLICAS rises within a minute or two.',
        'After you stop the load generator, REPLICAS stays up for at least the 60 s stabilization window before falling.',
        'Removing the `behavior` block brings back the default 300 s scale-down window, so scale-in takes about five minutes.',
      ],
    },
  },
  math: {
    question:
      'A push notification will take an API from 6,000 to 18,000 req/s within about a minute. How many requests are at risk with reactive scaling alone, and what floor would absorb the spike?',
    assumptions: [
      'Each pod serves 200 req/s at 100% and the HPA targets 60%, so a pod is sized at 120 req/s (illustrative; measure yours).',
      'Reaction budget: 30 s metric lag + 15 s HPA sync + 45 s pod start + 90 s node launch.',
      'During the gap, existing pods run flat out and excess requests fail or time out.',
    ],
    steps: [
      { say: 'Baseline pods at the 60% target: 6,000 / 120', expr: '6000 / 120', value: 50, unit: 'pods' },
      { say: 'Pods needed at the spike: 18,000 / 120', expr: '18000 / 120', value: 150, unit: 'pods' },
      { say: 'Reaction time: 30 + 15 + 45 + 90', expr: '30 + 15 + 45 + 90', value: 180, unit: 's' },
      { say: 'Baseline capacity flat out: 50 × 200', expr: 's1 * 200', value: 10000, unit: 'req/s' },
      { say: 'Shortfall during the gap: 18,000 − 10,000', expr: '18000 - s4', value: 8000, unit: 'req/s' },
      { say: 'Requests at risk: 8,000 × 180 s', expr: 's5 * s3', value: 1440000, unit: 'requests' },
      { say: 'Floor that survives the gap flat out: 18,000 / 200', expr: '18000 / 200', value: 90, unit: 'pods' },
      { say: 'Floor as a multiple of baseline: 90 / 50', expr: 's7 / s1', value: 1.8, unit: '× baseline' },
    ],
    answer:
      'Reactive scaling alone leaves about **8,000 req/s unserved for 3 minutes, roughly 1.4 million requests**. Raising the floor to **90 pods** a few minutes before the send (scheduled scaling, or placeholder pods so node launch is off the critical path) absorbs the spike while the HPA grows to 150 pods at the normal target. That costs 1.8× baseline capacity for the event window only.',
    sanity:
      'If pods and nodes were already warm (placeholder pods), the reaction time drops to about 90 s and the risk halves; it does not disappear. Also check that 150 pods × pool size stays under the database connection limit before trusting the plan.',
  },
  practice: [
    {
      q: 'Kafka consumers are I/O-bound and run at 15% CPU. Lag grows to millions during peaks, and the HPA on CPU never adds pods. Best fix?',
      options: [
        'Lower the CPU target to 10%',
        'Scale on consumer lag per replica (for example with KEDA), capped at the partition count',
        'Switch to vertical scaling',
        'Add a 600 s cooldown',
      ],
      answer: 1,
      why: 'Lag measures the real goal. Workers beyond the partition count cannot get partitions, so cap replicas there.',
    },
    {
      q: 'A retail site has a sale at 09:00 every Friday. Traffic triples in two minutes and Java pods need four minutes to warm up. What do you add?',
      options: [
        'A shorter HPA sync period',
        'A larger scale-down stabilization window',
        'Scheduled scaling that raises the minimum at about 08:45, keeping target tracking on top',
        'Simple scaling with a 300 s cooldown',
      ],
      answer: 2,
      why: 'A known peak plus slow warm-up means reactive scaling will always be late. Raise the floor ahead of time and let target tracking handle the unexpected.',
    },
    {
      q: 'An HPA scales a service between 30 and 42 replicas every few minutes on noisy traffic, causing cache misses. Which change helps most?',
      options: [
        'A scale-down stabilization window of a few minutes',
        'A higher maxReplicas',
        'Switching to memory as the metric',
        'Removing the readiness probe',
      ],
      answer: 0,
      why: 'The window uses the highest recent recommendation for scale-down, which filters noise. The lab shows ~300 changes falling to single digits.',
    },
    {
      q: 'Your primary database is at 85% CPU on the largest instance class, growing 6% a month. Read replicas already take reads. What is the plan?',
      options: [
        'Keep waiting; the cloud will release bigger instances',
        'Autoscale the primary horizontally with an HPA',
        'Add a cooldown to the database',
        'Buy time with caching and query tuning, and start partitioning or splitting writes now',
      ],
      answer: 3,
      why: 'At the vertical ceiling with steady growth, months remain at best. Tactical relief buys time while the horizontal design is built before the box saturates.',
    },
    {
      q: 'During an incident, network slowness makes app threads wait, CPU drops, and the autoscaler removes instances. What should have prevented it?',
      options: [
        'Scaling on CPU only',
        'Including saturation signals such as worker utilisation, slowing scale-in, and pausing scale-in during incidents',
        'A shorter health-check interval',
        'Turning off scale-out',
      ],
      answer: 1,
      why: 'CPU fell because the service was blocked, not idle. Scale-in should be slow and conservative, and saturation metrics should keep capacity up.',
    },
  ],
  rapidFire: [
    {
      q: 'Vertical vs horizontal scaling in one line?',
      a: 'Vertical makes one machine bigger (simple, but a ceiling and one failure domain); horizontal adds machines (more capacity and resilience, but needs stateless or partitioned design).',
    },
    {
      q: 'How does the HPA compute replicas?',
      a: '`ceil(current × currentMetric / target)` every 15 s, skipping changes within a 0.1 tolerance, with a 300 s default scale-down stabilization window.',
    },
    {
      q: 'Target tracking vs step scaling?',
      a: 'Target tracking keeps a metric at a value and sizes changes automatically; step scaling uses your table of adjustments per breach size. Prefer target tracking when the metric is proportional to capacity.',
    },
    {
      q: 'Why does reactive scaling drop requests on a spike?',
      a: 'It reacts after load arrives and then waits for metrics, decision, provisioning and warm-up. Cover the gap with headroom, scheduled or predictive scaling, warm pools or placeholder pods.',
    },
    {
      q: 'Cooldown vs stabilization window?',
      a: 'A cooldown pauses further simple-scaling actions after one happens; a stabilization window picks the safest recommendation over recent history. Both reduce flapping.',
    },
  ],
  scenarios: [
    {
      prompt:
        'Design autoscaling for an image-processing worker pool fed by a queue. Jobs take 2–30 s, uploads spike after a marketing email, and the team wants low cost overnight.',
      level: 'SDE-2',
      clarify: [
        'Latency target: how quickly must a job finish after upload?',
        'Is the work CPU-bound (resizing) or I/O-bound (downloading)? Any GPU?',
        'Peak upload rate, normal rate, and how long workers take to start?',
        'Are jobs idempotent and safe to retry?',
      ],
      estimate: [
        'Peak 600 jobs/s at 10 jobs/s per worker needs 60 workers; overnight 20 jobs/s needs 2.',
        'With a 5-minute latency target, a backlog of up to 60 × 10 × 300 = 180,000 jobs is acceptable before breaching.',
      ],
      design: [
        'KEDA scaling on queue length per worker (target about 100 messages), minimum 1–2 at night, maximum set by downstream storage limits.',
        'A scheduled floor before planned marketing sends.',
        'Graceful shutdown: stop pulling, finish the current job within the grace period; visibility timeout longer than the longest job.',
        'Idempotent jobs keyed by image id so retries after scale-in are harmless.',
      ],
      failures: [
        'Poison messages inflate the backlog: dead-letter after a few attempts so they do not trigger endless scale-out.',
        'Node launch is slow: placeholder pods keep a few workers’ worth of headroom.',
      ],
      tradeoffs: [
        'Scaling to zero saves cost but adds start-up delay to the first job.',
        'A higher per-worker target uses fewer workers but lets the backlog age more.',
      ],
      diagram: {
        title: 'Queue-driven worker autoscaling',
        alt: 'Uploads go into a queue. KEDA reads the queue length and sets the worker count through the HPA. Workers process jobs and write results to storage; failed messages go to a dead-letter queue.',
        art: `
 uploads --> [ queue ] --> [workers 1..60] --> [storage]
                |   \\
                |    +--> [DLQ] after N attempts
          [KEDA: len / 100] --> [HPA] --> replicas
          schedule: floor 30 before email sends
`,
      },
      signal: 'Chooses the backlog as the signal instead of CPU, sizes with arithmetic, and handles scale-in safety and poison messages.',
    },
    {
      prompt:
        'Your company’s main API runs on Kubernetes at 6,000 req/s, rising to 18,000 within a minute during push notifications and live events. The last event caused 3 minutes of errors. Redesign the scaling so this does not happen again, within a sensible cost.',
      level: 'SDE-3',
      clarify: [
        'Which events are scheduled in advance and which are surprises?',
        'Pod start and warm-up time, node launch time, current CPU target and scale-down behaviour?',
        'Which dependencies (databases, caches, partners) must also absorb 3× load, and their limits?',
        'Which endpoints can be shed or degraded during a spike?',
      ],
      estimate: [
        '50 pods at baseline, 150 at peak at a 60% target (math section).',
        'About 180 s of reaction time leaves ~1.4 million requests at risk without a floor.',
        'A floor of 90 pods for the event window absorbs the spike flat out: 1.8× baseline cost for that window only.',
      ],
      design: [
        'Event calendar drives scheduled scaling: raise HPA `minReplicas` to 90 and pre-warm nodes 15 minutes before sends.',
        'Placeholder pods with negative priority hold one node pool’s worth of headroom so node launch is off the critical path.',
        'HPA on requests per pod as well as CPU, fast scale-up policies, and a scale-down stabilization window of several minutes.',
        'Readiness after warm-up and load balancer slow start for new pods.',
        'Database connection budget checked at 150 pods (pooler if needed); non-critical endpoints shed first above capacity.',
      ],
      failures: [
        'Surprise events: the floor does not exist, so headroom plus load shedding protect critical paths while scaling catches up.',
        'Zone capacity shortage for the node type: allow several instance types and spread constraints.',
        'Metrics pipeline outage during the event: keep the scheduled floor independent of live metrics.',
      ],
      tradeoffs: [
        'Higher floors and placeholder pods cost money every event; shedding costs some users a degraded experience.',
        'Faster scale-up risks overshooting on noise; slower scale-down holds cost longer.',
      ],
      signal:
        'Breaks reaction time into its parts with numbers, combines proactive and reactive scaling, checks the dependencies the scale-out will hit, and plans for the surprise case and for failures of the autoscaler itself.',
    },
  ],
  sources: [
    { title: 'Kubernetes: Horizontal Pod Autoscaling', url: 'https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/' },
    { title: 'Kubernetes: HorizontalPodAutoscaler walkthrough', url: 'https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale-walkthrough/' },
    { title: 'Kubernetes: Vertical Pod Autoscaling', url: 'https://kubernetes.io/docs/concepts/workloads/autoscaling/vertical-pod-autoscale/' },
    { title: 'Kubernetes: Autoscaling workloads (KEDA, Cluster Proportional Autoscaler)', url: 'https://kubernetes.io/docs/concepts/workloads/autoscaling/' },
    {
      title: 'Kubernetes: Node autoscaling (Cluster Autoscaler, Karpenter)',
      url: 'https://kubernetes.io/docs/concepts/cluster-administration/node-autoscaling/',
    },
    { title: 'Cluster Autoscaler FAQ', url: 'https://raw.githubusercontent.com/kubernetes/autoscaler/master/cluster-autoscaler/FAQ.md' },
    { title: 'KEDA: Concepts', url: 'https://keda.sh/docs/latest/concepts/' },
    { title: 'Karpenter documentation', url: 'https://karpenter.sh/docs/' },
    {
      title: 'EC2 Auto Scaling: Target tracking scaling policies',
      url: 'https://docs.aws.amazon.com/autoscaling/ec2/userguide/as-scaling-target-tracking.html',
    },
    { title: 'EC2 Auto Scaling: Step and simple scaling policies', url: 'https://docs.aws.amazon.com/autoscaling/ec2/userguide/as-scaling-simple-step.html' },
    { title: 'EC2 Auto Scaling: Scaling cooldowns', url: 'https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-scaling-cooldowns.html' },
    { title: 'EC2 Auto Scaling: Scheduled scaling', url: 'https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-scheduled-scaling.html' },
    {
      title: 'EC2 Auto Scaling: How predictive scaling works',
      url: 'https://docs.aws.amazon.com/autoscaling/ec2/userguide/predictive-scaling-policy-overview.html',
    },
    { title: 'EC2 Auto Scaling: Warm pools', url: 'https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-warm-pools.html' },
  ],
};

export default c;
