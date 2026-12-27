import { lazy, type ComponentType, type LazyExoticComponent, type ReactNode } from 'react';
import { BookOpen, Boxes, Database, ListTree, Network, Play, Waypoints, Workflow } from 'lucide-react';
import type { ModuleId, ProgressNamespace } from '@/shared/progress';

export interface ModuleDef {
  id: ModuleId;
  /** Route prefix; the module owns everything under `${path}/*`. */
  path: string;
  /** localStorage namespace (`lp:<ns>:*`). */
  namespace: ProgressNamespace;
  title: string;
  short: string;
  blurb: string;
  icon: ReactNode;
  /** Default unit when the module hasn't reported yet. */
  unit: string;
  highlights: string[];
  menuPages?: { path: string; title: string; icon: ReactNode }[];
  Component: LazyExoticComponent<ComponentType>;
}

export interface TrackDef {
  id: 'algorithms' | 'systems' | 'data' | 'books';
  index: string;
  title: string;
  /** Compact label for the header category menu. */
  navLabel: string;
  tagline: string;
  modules: ModuleDef[];
}

export const tracks: TrackDef[] = [
  {
    id: 'algorithms',
    index: '01',
    title: 'Algorithms',
    navLabel: 'DSA',
    tagline: 'Recognise the pattern, picture the loop, write it from scratch.',
    modules: [
      {
        id: 'dsa',
        path: '/dsa',
        namespace: 'dsa',
        title: 'DSA Patterns',
        short: 'DSA',
        blurb:
          'The NeetCode sheet as drag-and-drop pattern puzzles. Step through loops and pointers, predict before you reveal, and see where each pattern runs in real backend systems.',
        icon: <ListTree size={20} />,
        unit: 'problems',
        highlights: ['loop traces', 'pattern drills', 'backend use-cases'],
        menuPages: [{ path: '/dsa/visual-lab', title: 'Visual Lab', icon: <Play size={16} /> }],
        Component: lazy(() => import('@/modules/dsa')),
      },
    ],
  },
  {
    id: 'systems',
    index: '02',
    title: 'Systems',
    navLabel: 'Systems',
    tagline: 'Compose systems, then open each box to see how it is built inside.',
    modules: [
      {
        id: 'backend',
        path: '/backend',
        namespace: 'backend',
        title: 'Backend Engineering Mastery',
        short: 'Backend',
        blurb: 'A self-paced senior/staff competency map: networking, runtime, APIs, distributed correctness, reliability, security, cloud, delivery and technical leadership. Learn through narrated diagrams, retrieval, labs and six production capstones.',
        icon: <Network size={20} />,
        unit: 'steps',
        highlights: ['36 visual lessons', '6 production capstones', 'adaptive revision'],
        Component: lazy(() => import('@/modules/backend')),
      },
      { id: 'ai', path: '/ai', namespace: 'ai', title: 'AI Engineering', short: 'AI', blurb: 'Open neural networks and transformers, train tiny models, build RAG and agent systems, and practice AI interviews from SDE-1 to SDE-3. Browser-only labs, visual code traces and spaced review.', icon: <Boxes size={20} />, unit: 'lessons', highlights: ['AI internals', '11 browser experiments', 'SDE-1 to SDE-3'], Component: lazy(() => import('@/modules/ai')) },
      {
        id: 'system-design',
        path: '/system-design',
        namespace: 'sd',
        title: 'System Design',
        short: 'System Design',
        blurb:
          'Drag components onto a canvas to build the top system designs. Every piece explains what it solves and its tradeoffs, wrong pieces get flagged, and traffic animates through the live diagram.',
        icon: <Boxes size={20} />,
        unit: 'designs',
        highlights: ['animated request flow', 'component internals', 'tradeoff feedback'],
        Component: lazy(() => import('@/modules/system-design')),
      },
      {
        id: 'databases',
        path: '/databases',
        namespace: 'db',
        title: 'Database Design & Scaling',
        short: 'Databases',
        blurb: 'A shared SDE + DE roadmap: storage internals, schema design, query tuning, sharding, distributed transactions, lakehouse and recovery. Learn from visual explanations, memory sketches, spaced reviews and nine production capstones.',
        icon: <Database size={20} />,
        unit: 'steps',
        highlights: ['SDE + DE', '27 visual lessons', '9 capstones'],
        Component: lazy(() => import('@/modules/databases')),
      },
      {
        id: 'java-spring',
        path: '/java-spring',
        namespace: 'java',
        title: 'Java & Spring Boot',
        short: 'Java / Spring',
        blurb:
          'Trace JVM memory, thread interleavings, bean lifecycles and transaction boundaries. Predict outcomes, reconstruct mechanisms and diagnose production incidents, then retain the theory with spaced recall.',
        icon: <Boxes size={20} />,
        unit: 'concepts',
        highlights: ['mechanism traces', 'incident diagnosis', 'spaced theory recall'],
        Component: lazy(() => import('@/modules/java-spring')),
      },
      {
        id: 'kafka',
        path: '/kafka',
        namespace: 'kafka',
        title: 'Kafka',
        short: 'Kafka',
        blurb:
          'Producers, partitions, consumer groups, offsets and replication — visualised. Break a broker, add a consumer, change acks and watch what happens to ordering, lag and durability.',
        icon: <Workflow size={20} />,
        unit: 'concepts',
        highlights: ['partitions & offsets', 'consumer groups', 'failure drills'],
        Component: lazy(() => import('@/modules/kafka')),
      },
    ],
  },
  {
    id: 'data',
    index: '03',
    title: 'Data Engineering',
    navLabel: 'Data Eng',
    tagline: 'Query real Postgres in your browser, model data the way production needs it, and design pipelines that stay correct at scale.',
    modules: [
      {
        id: 'sql',
        path: '/sql',
        namespace: 'sql',
        title: 'Advanced SQL',
        short: 'SQL',
        blurb:
          'Run real SQL (Postgres in WASM) and watch each clause transform the rows: joins, window functions, CTEs, recursive queries, indexes and query plans.',
        icon: <Database size={20} />,
        unit: 'exercises',
        highlights: ['live Postgres', 'row-by-row visuals', 'query plans'],
        Component: lazy(() => import('@/modules/sql')),
      },
      {
        id: 'data-modeling',
        path: '/data-modeling',
        namespace: 'dm',
        title: 'Data Modelling',
        short: 'Data Modelling',
        blurb:
          'Drag entities and relationships to design schemas: normalisation, star and snowflake schemas, SCDs, and partitioning — with instant feedback on what each change costs or buys.',
        icon: <Network size={20} />,
        unit: 'models',
        highlights: ['ERD builder', 'OLTP vs OLAP', 'impact feedback'],
        Component: lazy(() => import('@/modules/data-modeling')),
      },
      {
        id: 'de-system-design',
        path: '/de-system-design',
        namespace: 'desd',
        title: 'Data Engineering System Design',
        short: 'DE System Design',
        blurb:
          'Drag Kafka, Flink, Spark, Airflow, Iceberg, warehouses and OLAP stores into pipelines and watch freshness, delivery guarantees, backfill and cost change. Break them with late data, schema changes and replays.',
        icon: <Waypoints size={20} />,
        unit: 'patterns',
        highlights: ['pipeline builder', 'data chaos drills', 'inside Spark/Flink/Iceberg'],
        Component: lazy(() => import('@/modules/de-system-design')),
      },
    ],
  },
  {
    id: 'books',
    index: '04',
    title: 'Famous Books',
    navLabel: 'Famous Books',
    tagline: 'Landmark engineering books turned into visual, self-paced lessons with experiments and spaced recall.',
    modules: [
      {
        id: 'ddia', path: '/ddia', namespace: 'ddia',
        title: 'Designing Data-Intensive Applications', short: 'DDIA',
        blurb: 'Explore all 12 chapters through original visual lessons: storage, replication, transactions, consensus, batch and streams. Predict failures, run experiments and retain the mechanisms with spaced recall.',
        icon: <BookOpen size={20} />, unit: 'lessons',
        highlights: ['12 chapters', 'failure experiments', 'spaced recall'],
        Component: lazy(() => import('@/modules/ddia')),
      },
    ],
  },
];

export const allModules: ModuleDef[] = tracks.flatMap((t) => t.modules);
