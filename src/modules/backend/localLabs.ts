export interface LocalLab { id: string; title: string; lessons: string[]; setup: string; commands: string; experiment: string; expected: string; cleanup: string; limitation: string }
export const LOCAL_LABS: LocalLab[] = [
  {
    id: 'http-server', title: 'Inspect a real loopback HTTP boundary', lessons: ['connections', 'http', 'contracts'],
    setup: 'Python 3 and curl. Use synthetic data only. Start the server in terminal A and make requests from terminal B. No files or cloud accounts are needed.',
    commands: `# Terminal A: stop with Ctrl-C when finished.
python3 - <<'PY'
from http.server import BaseHTTPRequestHandler, HTTPServer
class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def do_GET(self):
        body = b'{"status":"synthetic"}'
        if self.headers.get("If-None-Match") == '"v1"':
            self.send_response(304)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "private, max-age=0")
        self.send_header("ETag", '"v1"')
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
HTTPServer(("127.0.0.1", 8765), Handler).serve_forever()
PY

# Terminal B
curl -i --max-time 3 http://127.0.0.1:8765/
curl -i --max-time 3 -H 'If-None-Match: "v1"' http://127.0.0.1:8765/
curl -sS -o /dev/null --max-time 3 -w 'connect=%{time_connect} first_byte=%{time_starttransfer}\\n' http://127.0.0.1:8765/`,
    experiment: 'Compare the first 200 response with the conditional 304. Stop terminal A and repeat one bounded request to observe connect failure.',
    expected: 'The 304 has no representation body. Headers describe cache behavior; curl does not become a shared CDN. A stopped service produces a visible connection error.',
    cleanup: 'Press Ctrl-C in terminal A. No generated files need removal.',
    limitation: 'A single-process loopback HTTP server is not production TLS, a load balancer or a performance benchmark.',
  },
  {
    id: 'event-loop', title: 'Observe CPU work blocking a runtime', lessons: ['scheduling', 'concurrency', 'profiling'],
    setup: 'Node.js 22+ in a local terminal. The example runs once and exits; do not run it in a shared production process.',
    commands: `node --input-type=module - <<'JS'
import { performance } from 'node:perf_hooks';
const start = performance.now();
setTimeout(() => console.log('timer delay ms', Math.round(performance.now() - start)), 10);
const stop = performance.now() + 200;
while (performance.now() < stop) { /* deliberately block for this experiment */ }
console.log('CPU section finished');
JS`,
    experiment: 'Change only the finite blocking duration from 200 to 400 ms and compare the timer delay. Then remove the loop and compare again.',
    expected: 'The timer callback cannot run during synchronous CPU work. Its ten-millisecond setting is not a guaranteed execution deadline.',
    cleanup: 'The process exits by itself and writes no files.',
    limitation: 'One event-loop experiment does not benchmark JVM threads or establish production CPU capacity. Use the existing Java/Spring module for contrasting runtime mechanisms.',
  },
  {
    id: 'idempotency', title: 'Replay an operation against a unique ledger', lessons: ['transactions', 'retry-control', 'workflows'],
    setup: 'Use the existing browser PostgreSQL SQL lab; no local database installation. Run these statements in one lab connection using synthetic values only.',
    commands: `CREATE TEMP TABLE backend_operation (
  tenant text NOT NULL,
  operation_key text NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  PRIMARY KEY (tenant, operation_key)
);
INSERT INTO backend_operation VALUES ('demo', 'order-1', 500)
ON CONFLICT DO NOTHING;
INSERT INTO backend_operation VALUES ('demo', 'order-1', 500)
ON CONFLICT DO NOTHING;
SELECT count(*) AS stored_operations, sum(amount_minor) AS stored_minor
FROM backend_operation;
SELECT amount_minor = 700 AS same_payload
FROM backend_operation WHERE tenant = 'demo' AND operation_key = 'order-1';`,
    experiment: 'The second insert repeats the operation. The final query compares a different amount with the stored request. Explain why blindly ignoring a conflicting insert is not a complete API contract.',
    expected: 'There is one operation and 500 minor units; same_payload is false. An API must reject mismatched key reuse rather than silently accepting a new amount.',
    cleanup: 'Run DROP TABLE backend_operation; or end the SQL session. The table is temporary and belongs only to that lab connection.',
    limitation: 'This demonstrates a uniqueness boundary, not a payment provider or complete concurrent response ledger. The full protocol also stores request fingerprint, pending state and durable outcome atomically.',
  },
  {
    id: 'container-lifecycle', title: 'Inspect and stop an isolated demo container', lessons: ['containers', 'kubernetes', 'memory'],
    setup: 'Optional: Docker installed and running. Pulling the public nginx image uses network access/disk and may require registry access. No privileged mode or host filesystem mount is used. Skip this lab if Docker is unavailable.',
    commands: `docker run --rm --name lp-backend-lab --memory=128m --cpus=0.5 -p 127.0.0.1:8766:80 -d nginx:stable-alpine
curl -I --max-time 3 http://127.0.0.1:8766/
docker stats --no-stream lp-backend-lab
docker inspect --format '{{.HostConfig.Memory}} {{.HostConfig.NanoCpus}}' lp-backend-lab
docker stop --time 10 lp-backend-lab`,
    experiment: 'Inspect actual limits before stopping this named container. Repeat the bounded curl after stop and explain the difference between process existence, readiness and accepted traffic.',
    expected: 'The service is reachable only through loopback port 8766. The limit is 134217728 bytes and 500000000 NanoCpus. After stop the endpoint fails visibly.',
    cleanup: 'The --rm container is removed when stopped. If interrupted earlier, run docker stop --time 10 lp-backend-lab. Keep the downloaded image unless you explicitly choose to remove that exact image.',
    limitation: 'The demonstration tag is mutable; production should use reviewed immutable artifacts. This is not a Kubernetes readiness or graceful application-drain test.',
  },
  {
    id: 'test-properties', title: 'Execute a money-conservation property', lessons: ['testing', 'design-docs', 'cost'],
    setup: 'Node.js 22+; no packages, files, real accounts or external services.',
    commands: `node --input-type=module - <<'JS'
import assert from 'node:assert/strict';
function transfer(a, b, amount) {
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > a) throw new Error('invalid transfer');
  return [a - amount, b + amount];
}
for (let amount = 1; amount <= 100; amount++) {
  const [a, b] = transfer(100, 50, amount);
  assert.equal(a + b, 150);
  assert.ok(a >= 0);
}
assert.throws(() => transfer(100, 50, 101));
console.log('100 bounded conservation cases and overdraft rejection passed');
JS`,
    experiment: 'Intentionally change b + amount to b + amount + 1, rerun and observe the assertion failure. Restore the original expression afterward.',
    expected: 'The original example preserves the total for all tested values. The mutation fails visibly rather than printing a success-shaped fallback.',
    cleanup: 'The inline process writes no files and exits.',
    limitation: 'A pure deterministic property does not prove concurrent database isolation, overflow safety for all inputs or remote settlement correctness.',
  },
];
