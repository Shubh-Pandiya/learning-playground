import type { Figure, Lesson, Point } from '../types.ts';

export const flow = (...steps: [string, string][]): Figure => ({ steps: steps.map(([label, words]) => ({ label, words })) });
export const points = (...items: [string, string, string][]): Point[] => items.map(([q, a, why]) => ({ q, a, why }));
export function lesson(value: Lesson): Lesson { return value; }
export const refs = {
  http: { title: 'MDN: HTTP overview', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview' },
  tls: { title: 'MDN: Transport Layer Security', url: 'https://developer.mozilla.org/en-US/docs/Web/Security/Transport_Layer_Security' },
  linux: { title: 'Linux manual pages', url: 'https://www.kernel.org/doc/man-pages/' },
  java: { title: 'Java concurrency documentation', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/package-summary.html' },
  aws: { title: "AWS Builders' Library", url: 'https://aws.amazon.com/builders-library/' },
  postgres: { title: 'PostgreSQL: concurrency control', url: 'https://www.postgresql.org/docs/current/mvcc.html' },
  redis: { title: 'Redis: client-side caching', url: 'https://redis.io/docs/latest/develop/clients/client-side-caching/' },
  kafka: { title: 'Apache Kafka documentation', url: 'https://kafka.apache.org/documentation/' },
  raft: { title: 'Raft consensus: paper and visual explanation', url: 'https://raft.github.io/' },
  sre: { title: 'Google SRE books (free online)', url: 'https://sre.google/books/' },
  otel: { title: 'OpenTelemetry: observability concepts', url: 'https://opentelemetry.io/docs/concepts/observability-primer/' },
  owasp: { title: 'OWASP Cheat Sheet Series', url: 'https://cheatsheetseries.owasp.org/' },
  docker: { title: 'Docker: container concepts', url: 'https://docs.docker.com/get-started/docker-concepts/' },
  k8s: { title: 'Kubernetes concepts', url: 'https://kubernetes.io/docs/concepts/' },
  testing: { title: 'Google Testing Blog', url: 'https://testing.googleblog.com/' },
  staff: { title: 'Staff engineering guides', url: 'https://staffeng.com/guides/' },
};
