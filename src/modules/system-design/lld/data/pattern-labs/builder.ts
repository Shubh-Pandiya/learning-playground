import type { PatternLab } from '../../types';

const lab: PatternLab = {
  id: 'builder',
  plain:
    "Some objects have many optional settings, like an HTTP request with headers, timeouts and a body. A constructor with eight arguments is hard to read and easy to get wrong. A builder lets you set only what you need, by name, then checks everything once.",
  analogy: {
    title: 'Ordering at Subway',
    text: "You say the bread, then the fillings, then the sauce, one step at a time. Nothing is wrapped until you say done. At that point the staff checks the order and hands over a finished sandwich.",
  },
  terms: [
    { term: 'Builder', means: "A helper object that collects settings step by step and then creates the real object." },
    { term: 'Immutable', means: "An object whose fields never change after it is created, so threads can share it safely." },
    { term: 'Telescoping constructors', means: "Many constructors, each with one more argument than the last." },
    { term: 'Fluent', means: "Each setter returns the builder, so calls can be chained with dots." },
  ],
  before: {
    title: 'Telescoping constructors plus setters',
    code: `public class GatewayRequest {
  private URI url;
  private String method;
  private Map<String, String> headers;
  private Duration timeout;
  private Json body;

  public GatewayRequest(URI url) { this(url, "GET", null); }
  public GatewayRequest(URI url, String method, Json body) {
    this(url, method, body, Duration.ofSeconds(5), new HashMap<>());
  }
  public GatewayRequest(URI url, String method, Json body,
      Duration timeout, Map<String, String> headers) { /* assigns all */ }

  public void setTimeout(Duration t) { this.timeout = t; }
  public void addHeader(String k, String v) { headers.put(k, v); }
}

// in GatewayClient.charge(cmd)
var req = new GatewayRequest(chargeUri, "POST", null,
    Duration.ofSeconds(30), new HashMap<>());
req.addHeader("Idempotency-Key", cmd.id());
req.setTimeout(Duration.ZERO);`,
    smells: [
      { line: 12, text: 'Every new option needs yet another constructor' },
      { line: 20, text: 'A POST with a null body compiles fine. Which argument is which?' },
      { line: 23, text: 'Setters keep it mutable: a zero timeout slips in after creation' },
    ],
  },
  after: {
    title: 'Immutable GatewayRequest with a nested Builder',
    code: `public final class GatewayRequest {
  private final URI url;
  private final String method;
  private final Map<String, String> headers;
  private final Duration timeout;
  private final Json body;

  private GatewayRequest(Builder b) {
    url = b.url; method = b.method; body = b.body; timeout = b.timeout;
    headers = Map.copyOf(b.headers);
  }

  public static Builder builder(URI url) { return new Builder(url); }

  public static final class Builder {
    private final URI url;
    private final Map<String, String> headers = new LinkedHashMap<>();
    private String method = "GET";
    private Duration timeout = Duration.ofSeconds(5);
    private Json body;

    private Builder(URI url) { this.url = Objects.requireNonNull(url); }
    public Builder header(String k, String v) { headers.put(k, v); return this; }
    public Builder timeout(Duration d) { timeout = d; return this; }
    public Builder method(String m) { method = m; return this; }
    public Builder body(Json b) { body = b; return this; }

    public GatewayRequest build() {
      if (method.equals("POST") && body == null)
        throw new IllegalStateException("POST needs a body");
      if (timeout.isNegative() || timeout.isZero())
        throw new IllegalStateException("timeout must be positive");
      return new GatewayRequest(this);
    }
  }
}

// in GatewayClient.charge(cmd)
GatewayRequest req = GatewayRequest.builder(chargeUri)
    .header("Idempotency-Key", cmd.id())
    .timeout(Duration.ofSeconds(30))
    .method("POST")
    .body(Json.of(cmd))
    .build();`,
    added: [1, 2, 3, 4, 5, 6, 8, 9, 10, 13, 15, 22, 23, 24, 25, 26, 28, 29, 30, 31, 32, 33, 39, 40, 41, 42, 43, 44],
    notes: [
      { line: 2, text: 'All fields final: safe to share across threads once built' },
      { line: 8, text: 'Private: the only way to get one is through build()' },
      { line: 10, text: 'Copy the map, so later builder changes cannot leak in' },
      { line: 29, text: 'A rule across two fields, checked once all fields are known' },
      { line: 40, text: 'Each value is named; no guessing the argument order' },
    ],
  },
  changes: [
    "Four constructors and two setters became one builder with named steps.",
    "`build()` is the single place that checks rules, so an invalid request is never created.",
    "The request is immutable. A retry or another thread can reuse it without surprises.",
    "The cost: a second class to maintain. For two or three fields, a constructor or a `record` is simpler.",
  ],
  seq: {
    title: 'Building a charge request',
    actors: [
      { id: 'client', label: ':GatewayClient' },
      { id: 'builder', label: ':Builder' },
      { id: 'req', label: ':GatewayRequest' },
    ],
    steps: [
      { from: 'client', to: 'builder', call: 'builder(chargeUri)', say: 'The client starts a builder with the one required value, the URL.', line: 39 },
      { from: 'client', to: 'builder', call: 'header("Idempotency-Key", id)', say: 'It adds a header. The builder stores it and returns itself.', line: 40 },
      { from: 'client', to: 'builder', call: 'timeout(30s)', say: 'It overrides the default 5 second timeout.', line: 41 },
      { from: 'client', to: 'builder', call: 'body(json)', say: 'It sets the method and the body.', line: 43 },
      { from: 'client', to: 'builder', call: 'build()', say: 'Now it asks for the finished request.', line: 44 },
      { from: 'builder', to: 'builder', call: 'validate', say: 'The builder checks rules that span fields, like POST needs a body.', line: 29 },
      { from: 'builder', to: 'req', call: 'new GatewayRequest(this)', say: 'Only after the checks pass is the real object created.', line: 33 },
      { from: 'req', to: 'client', call: 'GatewayRequest', ret: true, say: 'The client gets an immutable request it can send or retry.', line: 44 },
    ],
  },
  complete: {
    prompt: "Two boxes are hidden. Drag in the class that collects the settings and the class it produces.",
    hide: ['builder', 'product'],
    decoys: ['GatewayRequestFactory', 'MutableGatewayRequest', 'GatewayRequestAdapter'],
    why: "`GatewayRequest.Builder` holds the mutable settings and has the fluent methods. `build()` creates `GatewayRequest`, which has only `final` fields. A factory returns a finished object in one call; it does not collect steps.",
  },
  misuse: [
    {
      id: 'dpl-builder-m1',
      q: 'The caller forgot `orderId`. What happens with default Lombok settings?',
      code: `@Value
@Builder
public class RefundCommand {
  String orderId;
  Money amount;
  String reason;
  boolean notifyUser;
}

var cmd = RefundCommand.builder()
    .amount(Money.inr(500))
    .reason("damaged")
    .build();
refundService.refund(cmd);`,
      options: [
        'A compile error, because `orderId` is missing',
        '`build()` throws `IllegalStateException`',
        'It builds with `orderId = null`, and the failure shows up later, far from this line',
        'Lombok generates a random id',
      ],
      answer: 2,
      why: "Plain `@Builder` does not know which fields are required, so there is no compile error. The null travels until something uses it. Add `@NonNull` to required fields, or write a `builder(orderId, amount)` method that takes them up front.",
    },
    {
      id: 'dpl-builder-m2',
      q: 'This is a Spring singleton bean. What goes wrong under load?',
      code: `@Service
public class GatewayClient {
  private final GatewayRequest.Builder base =
      GatewayRequest.builder(chargeUri).timeout(Duration.ofSeconds(30));

  public Receipt charge(ChargeCmd cmd) {
    GatewayRequest req = base
        .header("Idempotency-Key", cmd.id())
        .method("POST").body(Json.of(cmd))
        .build();
    return http.send(req);
  }
}`,
      options: [
        'Nothing; the built request is immutable',
        'The shared builder is mutable: concurrent calls overwrite each other\'s body and idempotency key',
        'build() can only be called once',
        'The timeout is ignored',
      ],
      answer: 1,
      why: "The product is immutable, which is the tempting answer. But the builder is not, and here every request thread shares one. Two charges can swap bodies or keys. Create a new builder per call. To share defaults, keep a built template and copy it with a `toBuilder()` method.",
    },
  ],
  lookalike: [
    {
      id: 'dpl-builder-l1',
      q: "A `Money` value has exactly two required fields: `amount` and `currency`. What is the best way to create it?",
      options: [
        'A Builder',
        'A `record` with a compact constructor that validates',
        'An Abstract Factory',
        'A Singleton per currency',
      ],
      answer: 1,
      why: "Two required fields read fine in a constructor. A Java `record` is immutable and the compact constructor can reject a negative amount. A builder would add a class and let callers skip a required field.",
    },
    {
      id: 'dpl-builder-l2',
      q: "A `SearchQuery` has twelve optional filters, like price range, brand, rating and sort. Each API handler sets only a few. What fits best?",
      options: ['Builder', 'Telescoping constructors', 'Abstract Factory', 'Decorator'],
      answer: 0,
      why: "Many optional fields, set by name, in any order, validated once: that is Builder. Telescoping constructors cannot cover twelve optional filters. Abstract Factory is about families of objects, not one object with many settings.",
    },
  ],
  mistakes: [
    "Using a builder for a class with two or three required fields.",
    "Not validating in `build()`, so a builder just delays a null bug.",
    "Storing a builder in a field of a shared bean; builders are mutable and not thread-safe.",
    "Forgetting `@Builder.Default` in Lombok, so a field initializer like `= 5` is ignored.",
  ],
  interview: [
    {
      q: 'Why use a builder instead of telescoping constructors or setters?',
      a: "Telescoping constructors grow one per option, and same-typed arguments are easy to swap. Setters let you build in steps, but the object is mutable and can be seen half-built. A builder gives named steps like setters and an immutable result like a constructor. It also gives one place, `build()`, to check rules across fields.",
      followUps: ['Where would you validate single fields?', 'How do you make required fields impossible to forget?'],
      seniorSignal: "Talks about immutability and invariants, not only readability.",
    },
    {
      q: 'What are the traps with Lombok `@Builder`?',
      a: "It does not know which fields are required, so missing ones become null. Field initializers are ignored unless marked `@Builder.Default`. Jackson cannot use it out of the box; add `@Jacksonized`. Use `toBuilder = true` to copy and tweak an existing object. Put `@NonNull` on required fields so Lombok adds null checks.",
      followUps: ['How does `@Jacksonized` work?', 'Would you put `@Builder` on a JPA entity?'],
      seniorSignal: "Knows Lombok's real behavior and keeps validation explicit instead of trusting the annotation.",
    },
    {
      q: 'Java 17 has records. Do we still need builders?',
      a: "For small value types, no: a `record` is immutable, short and its compact constructor validates. Records get awkward with many optional fields, because every caller must pass every argument. Then a builder on top of the record is still useful. Some teams use a static factory per common case instead.",
      followUps: ['Can a record have a builder?', 'How would you add a `with` method to a record?'],
      seniorSignal: "Chooses by number of optional fields and caller readability, and knows records and builders combine.",
    },
  ],
};
export default lab;
