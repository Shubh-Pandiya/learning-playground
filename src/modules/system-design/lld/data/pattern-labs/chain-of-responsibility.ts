import type { PatternLab } from '../../types';

const lab: PatternLab = {
  id: 'chain-of-responsibility',
  plain:
    "Before a request reaches your controller, several checks must run: is the user logged in, are they sending too much, is the input valid? Each check is its own small class. They stand in a line, and any one of them can stop the request.",
  analogy: {
    title: 'Airport checkpoints',
    text: "To board a plane you pass the ID check, then the security scan, then the gate. Each officer does one check and waves you on to the next. Any one of them can stop you. The gate agent never repeats the ID check, and the airport can add a checkpoint without retraining the others.",
  },
  terms: [
    { term: 'Handler', means: "One step in the line, such as `AuthFilter`. It can handle the request, pass it on, or stop it." },
    { term: 'Chain', means: "The ordered list of handlers plus the final target. Here `FilterChain`, which calls the next handler." },
    { term: 'Short-circuit', means: "A handler returns a response without calling the next one, so the rest of the line never runs." },
    { term: 'Terminal handler', means: "The end of the line, here `OrderController`, which runs only if every handler passed." },
  ],
  before: {
    title: 'Every endpoint repeats the checks',
    code: `@RestController
@RequiredArgsConstructor
public class OrderController {
  private final TokenVerifier tokens;
  private final RateLimiter limiter;
  private final OrderService orders;

  @PostMapping("/orders")
  public ResponseEntity<?> create(@RequestHeader("Authorization") String auth,
      @RequestBody CreateOrder body) {
    User user = tokens.verify(auth);
    if (user == null) return ResponseEntity.status(401).build();
    if (!limiter.tryAcquire(user.id())) return ResponseEntity.status(429).build();
    if (body.items().isEmpty()) return ResponseEntity.badRequest().body("no items");
    return ResponseEntity.ok(orders.create(user, body));
  }

  @GetMapping("/orders/{id}")
  public ResponseEntity<?> get(@RequestHeader("Authorization") String auth,
      @PathVariable String id) {
    User user = tokens.verify(auth);
    if (user == null) return ResponseEntity.status(401).build();
    return ResponseEntity.ok(orders.get(user, id)); // rate limit forgotten
  }
}`,
    smells: [
      { line: 4, text: 'The controller depends on security and throttling infrastructure' },
      { line: 11, text: 'The auth check is copied into every endpoint of every controller' },
      { line: 13, text: 'Check order is hard-coded inline and cannot be reused or reordered' },
      { line: 23, text: 'One endpoint forgot the rate limit: copies drift' },
    ],
  },
  after: {
    title: 'Each check is a filter; a chain runs them in order',
    code: `public interface ApiFilter {
  Response filter(Request r, FilterChain chain);
}

public final class FilterChain {
  private final List<ApiFilter> filters;
  private final OrderController target;
  private int pos = 0; // per request, so never share a chain

  public static Response run(List<ApiFilter> fs, OrderController t, Request r) {
    return new FilterChain(fs, t).proceed(r);
  }
  private FilterChain(List<ApiFilter> fs, OrderController t) { filters = fs; target = t; }

  public Response proceed(Request r) {
    if (pos < filters.size()) return filters.get(pos++).filter(r, this);
    return target.handle(r);
  }
}

@Component @Order(1)
class AuthFilter implements ApiFilter {
  private final TokenVerifier tokens;
  AuthFilter(TokenVerifier tokens) { this.tokens = tokens; }
  public Response filter(Request r, FilterChain chain) {
    User u = tokens.verify(r.header("Authorization"));
    if (u == null) return Response.status(401);
    return chain.proceed(r.withUser(u));
  }
}

@Component @Order(2)
class RateLimitFilter implements ApiFilter {
  private final RateLimiter limiter;
  RateLimitFilter(RateLimiter limiter) { this.limiter = limiter; }
  public Response filter(Request r, FilterChain chain) {
    if (!limiter.tryAcquire(r.user().id())) return Response.status(429);
    return chain.proceed(r);
  }
}
// ValidationFilter is @Order(3) and has the same shape.`,
    added: [1, 2, 3, 5, 8, 10, 11, 15, 16, 17, 21, 22, 25, 27, 28, 32, 33, 37, 38],
    notes: [
      { line: 8, text: 'The position is per-request state, so each request gets a new chain' },
      { line: 16, text: 'Hand the request to the next filter, and give it the chain so it can continue' },
      { line: 17, text: 'Only when every filter passed does the controller run' },
      { line: 27, text: 'Short-circuit: return 401 and never call proceed()' },
      { line: 37, text: 'Needs r.user(), so this filter must run after AuthFilter' },
    ],
  },
  changes: [
    "Each check is a small class with one job. The controller now holds only business logic.",
    "Every request goes through the same chain, so no endpoint can forget a check.",
    "Order is explicit with `@Order`. Spring sorts an injected `List<ApiFilter>` by it.",
    "The cost: behavior depends on order, which is easy to get wrong. Test the order, and log the chain at startup.",
  ],
  seq: {
    title: 'A logged-in user who is over the rate limit',
    actors: [
      { id: 'client', label: 'dispatcher' },
      { id: 'chain', label: ':FilterChain' },
      { id: 'auth', label: ':AuthFilter' },
      { id: 'rate', label: ':RateLimitFilter' },
      { id: 'ctrl', label: ':OrderController' },
    ],
    steps: [
      { from: 'client', to: 'chain', call: 'run(filters, ctrl, req)', say: 'For each request, a fresh chain is built and started.', line: 11 },
      { from: 'chain', to: 'auth', call: 'filter(r, chain)', say: 'The chain gives the request to the first filter.', line: 16 },
      { from: 'auth', to: 'chain', call: 'proceed(r.withUser(u))', say: 'The token is valid, so AuthFilter attaches the user and passes the request on.', line: 28 },
      { from: 'chain', to: 'rate', call: 'filter(r, chain)', say: 'The chain moves to the next filter in line.', line: 16 },
      { from: 'rate', to: 'chain', call: '429', ret: true, say: 'This user sent too many requests. RateLimitFilter answers 429 and stops.', line: 37 },
      { from: 'chain', to: 'auth', call: '429', ret: true, say: 'The 429 travels back through AuthFilter, which could log or time it.', line: 28 },
      { from: 'auth', to: 'client', call: '429', ret: true, say: 'The controller never ran, so no order was touched.', line: 28 },
    ],
  },
  complete: {
    prompt: "Two boxes are hidden. Drag in the names that let checks run in order, with any one able to stop the request.",
    hide: ['handler', 'chain'],
    decoys: ['SecurityManager', 'RequestCheckUtil', 'AuthDecorator'],
    why: "Every check implements the **handler** interface `ApiFilter`. The `FilterChain` holds them in order and calls the next one, then the controller. A static util would bring back copy-pasted calls, and a decorator always forwards to one wrapped object.",
  },
  misuse: [
    {
      id: 'dpl-chain-of-responsibility-m1',
      q: "After a deploy, all users share one rate-limit bucket and get 429s together. Why?",
      code: `@Component @Order(1)
class RateLimitFilter extends OncePerRequestFilter {
  protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res,
      FilterChain chain) throws ServletException, IOException {
    Object user = req.getAttribute("userId"); // set by AuthFilter
    if (!limiter.tryAcquire("user:" + user)) { res.setStatus(429); return; }
    chain.doFilter(req, res);
  }
}

@Component @Order(2)
class AuthFilter extends OncePerRequestFilter {
  // verifies the token and sets the "userId" attribute
}`,
      options: [
        'The limiter is not thread-safe',
        'RateLimitFilter runs before AuthFilter, so `userId` is still null and every request uses the key "user:null"',
        '`OncePerRequestFilter` runs each filter twice',
        'Filters must not return early',
      ],
      answer: 1,
      why: "Lower `@Order` runs first, so throttling runs before the user is known. Order is part of the design. Put AuthFilter first, or in Spring Security use `addFilterAfter(rateLimit, BearerTokenAuthenticationFilter.class)`, and test the order.",
    },
    {
      id: 'dpl-chain-of-responsibility-m2',
      q: "A pen test finds that requests without a token can still create orders, although they get a 401. Why?",
      code: `public class AuthFilter extends OncePerRequestFilter {
  @Override
  protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res,
      FilterChain chain) throws ServletException, IOException {
    User u = tokens.verify(req.getHeader("Authorization"));
    if (u == null) {
      res.sendError(HttpServletResponse.SC_UNAUTHORIZED);
    }
    req.setAttribute("user", u);
    chain.doFilter(req, res);
  }
}`,
      options: [
        '`sendError` does not set the status',
        'There is no `return` after `sendError`, so the filter still calls `chain.doFilter` and the controller runs',
        '`OncePerRequestFilter` ignores errors',
        'The filter should throw instead of calling sendError',
      ],
      answer: 1,
      why: "Writing a 401 does not stop the chain. Only not calling `chain.doFilter` does. The controller still runs, and its side effects happen even if the client sees 401. Always `return` right after short-circuiting.",
    },
  ],
  lookalike: [
    {
      id: 'dpl-chain-of-responsibility-l1',
      q: "Expense approval: a team lead approves up to 1k, a manager up to 10k, anything more goes to a director. Exactly one person approves. Which pattern fits?",
      options: ['Observer', 'Chain of Responsibility', 'Strategy', 'Composite'],
      answer: 1,
      why: "The request moves along a line until one handler takes it. That is Chain of Responsibility. Observer would notify all three approvers at once. Add a final handler so no request falls off the end.",
    },
    {
      id: 'dpl-chain-of-responsibility-l2',
      q: "You want to add caching and timing to an existing `PriceClient`. The wrapper has the same interface, and on a cache miss the real client is always called. Which pattern fits?",
      options: ['Chain of Responsibility', 'Decorator', 'Observer', 'Template Method'],
      answer: 1,
      why: "A wrapper around one real object that adds behavior and normally forwards is a Decorator. Chain handlers are peers whose main job is deciding whether the request goes further at all.",
    },
  ],
  mistakes: [
    "Forgetting `return` after writing an error, so the chain keeps going.",
    "Relying on bean creation order instead of an explicit `@Order` or `addFilterAfter`.",
    "Sharing one chain object between requests when it has a position field.",
    "No terminal or default handler, so some requests fall off the end unhandled.",
  ],
  interview: [
    {
      q: 'Servlet Filter, Spring Security filter, or HandlerInterceptor: where does each check belong?',
      a: "Servlet filters run before Spring MVC and see every request, including static files. Spring Security is one servlet filter, `FilterChainProxy`, that holds its own ordered `SecurityFilterChain`; authentication and authorization belong there. A `HandlerInterceptor` runs inside `DispatcherServlet` and knows which controller method was chosen. Its `preHandle` returning false stops the request. Put cross-cutting HTTP concerns in filters, security in the security chain, and handler-aware logic in interceptors.",
      followUps: ['Which one would you use for per-endpoint rate limits?', 'How do you register a filter only for the /api paths?', 'What runs first, a servlet filter or an interceptor?'],
      seniorSignal: "Knows the layering: container filters, then the security chain, then DispatcherServlet with interceptors, and picks by what each layer can see.",
    },
    {
      q: 'How do you make sure the order of filters is right?',
      a: "Declare it. Use `@Order` or `FilterRegistrationBean.setOrder` for servlet filters, and `addFilterBefore` or `addFilterAfter` in Spring Security. Never rely on bean creation order. Write a test that loads the context and asserts the filter list. Spring Security can log its filter chain at startup, which helps in reviews.",
      followUps: ['What breaks if logging runs after auth?', 'How would you test the order?'],
      seniorSignal: "Treats order as a contract with tests, and names the concrete Spring APIs for each layer.",
    },
    {
      q: 'Why can code after chain.doFilter() still see a 429 created by a later filter?',
      a: "The chain is a call stack. Each filter calls the next one and waits. When a later filter returns early, control comes back up through every filter that already ran. Code after `chain.doFilter(..)` runs on the way back. That is why a timing or logging filter placed first still records rejected requests.",
      followUps: ['Where would you put a request timer?', 'What happens with async requests?'],
      seniorSignal: "Explains the before and after halves of each filter and uses them deliberately for metrics and logging.",
    },
  ],
};
export default lab;
