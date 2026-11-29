import type { PatternLab } from '../../types';

const lab: PatternLab = {
  id: 'adapter',
  plain:
    "Your code expects one method shape, but a vendor library offers a different one. You cannot change the library. So you write one small class that speaks your shape on the outside and calls the vendor on the inside.",
  analogy: {
    title: 'A travel plug adapter',
    text: "Your laptop charger has an Indian plug. The hotel wall in London has a UK socket. The adapter does not change the charger or the wall; it only makes them fit.",
  },
  terms: [
    { term: 'Target', means: "The interface your code already expects, like `PaymentGateway`." },
    { term: 'Adaptee', means: "The existing class with the wrong shape, like the vendor's `StripeClient`." },
    { term: 'Adapter', means: "A class that implements the target and translates each call to the adaptee." },
    { term: 'Port', means: "An interface owned by your domain. Outside systems plug into it through adapters." },
  ],
  before: {
    title: 'CheckoutService talks to the vendor SDK directly',
    code: `@Service
public class CheckoutService {
  private final StripeClient stripe;
  private final OrderRepo orders;

  public Order checkout(Cart cart, CardToken token) {
    Map<String, Object> params = new HashMap<>();
    params.put("amount", cart.total().amount().movePointRight(2).longValueExact());
    params.put("currency", cart.total().currency().getCurrencyCode().toLowerCase());
    params.put("payment_method", token.value());
    params.put("confirm", true);
    try {
      Intent intent = stripe.createPaymentIntent(params);
      if (!"succeeded".equals(intent.status())) {
        return orders.save(Order.failed(cart, intent.status()));
      }
      return orders.save(Order.paid(cart, intent.id()));
    } catch (CardException e) {
      return orders.save(Order.failed(cart, e.getDeclineCode()));
    }
  }
}`,
    smells: [
      { line: 3, text: 'A vendor type sits inside the domain service' },
      { line: 8, text: 'Assumes 2 decimals; a JPY amount would be 100 times too big' },
      { line: 14, text: 'Vendor status strings leak into checkout logic' },
      { line: 18, text: 'Switching vendors means rewriting this catch and the whole method' },
    ],
  },
  after: {
    title: 'A Stripe adapter behind our own PaymentGateway port',
    code: `public interface PaymentGateway {
  ChargeResult charge(Money amount, CardToken token);
}

@Component
class StripeGatewayAdapter implements PaymentGateway {
  private final StripeClient stripe;
  StripeGatewayAdapter(StripeClient stripe) { this.stripe = stripe; }

  public ChargeResult charge(Money amount, CardToken token) {
    Map<String, Object> params = Map.of(
        "amount", toMinorUnits(amount),
        "currency", amount.currency().getCurrencyCode().toLowerCase(),
        "payment_method", token.value(),
        "confirm", true);
    try {
      Intent intent = stripe.createPaymentIntent(params);
      return switch (intent.status()) {
        case "succeeded" -> ChargeResult.approved(intent.id());
        default -> ChargeResult.declined(intent.status());
      };
    } catch (CardException e) {
      return ChargeResult.declined(e.getDeclineCode());
    }
  }

  private static long toMinorUnits(Money m) {
    int digits = m.currency().getDefaultFractionDigits();
    return m.amount().movePointRight(digits).longValueExact();
  }
}

@Service
public class CheckoutService {
  private final PaymentGateway gateway;
  private final OrderRepo orders;
  CheckoutService(PaymentGateway g, OrderRepo o) { gateway = g; orders = o; }

  public Order checkout(Cart cart, CardToken token) {
    ChargeResult r = gateway.charge(cart.total(), token);
    Order o = r.isApproved() ? Order.paid(cart, r.ref()) : Order.failed(cart, r.reason());
    return orders.save(o);
  }
}`,
    added: [1, 2, 6, 7, 8, 10, 11, 12, 17, 18, 19, 20, 22, 23, 27, 28, 29, 35, 37, 40, 41],
    notes: [
      { line: 1, text: 'Our port: the domain decides this shape, not the vendor' },
      { line: 12, text: 'Unit conversion lives only in the adapter' },
      { line: 18, text: 'Vendor status strings become our own result type' },
      { line: 22, text: 'The vendor exception never crosses the boundary' },
      { line: 40, text: 'Checkout sees only Money, CardToken and ChargeResult' },
    ],
  },
  changes: [
    "All Stripe types, units, statuses and exceptions now live in one class.",
    "`CheckoutService` depends on our `PaymentGateway` interface. A unit test mocks that interface, not the SDK.",
    "Switching to another vendor means writing a second adapter. Checkout does not change.",
    "The cost: one more class, and it must be kept a translator only, not a place for business rules.",
  ],
  seq: {
    title: 'checkout(cart, token) through the adapter',
    actors: [
      { id: 'client', label: 'OrderController' },
      { id: 'svc', label: ':CheckoutService' },
      { id: 'adapter', label: ':StripeGatewayAdapter' },
      { id: 'stripe', label: ':StripeClient' },
    ],
    steps: [
      { from: 'client', to: 'svc', call: 'checkout(cart, token)', say: 'The controller starts checkout for a cart.', line: 39 },
      { from: 'svc', to: 'adapter', call: 'charge(total, token)', say: 'Checkout calls our own interface with our own types.', line: 40 },
      { from: 'adapter', to: 'adapter', call: 'toMinorUnits(total)', say: 'The adapter turns 499.00 rupees into 49900 paise, as Stripe expects.', line: 12 },
      { from: 'adapter', to: 'stripe', call: 'createPaymentIntent(params)', say: 'It calls the vendor SDK in the vendor shape.', line: 17 },
      { from: 'stripe', to: 'adapter', call: 'Intent(status=succeeded)', ret: true, say: 'Stripe answers with its own object and status text.', line: 17 },
      { from: 'adapter', to: 'svc', call: 'ChargeResult.approved(id)', ret: true, say: 'The adapter translates that into our result type.', line: 19 },
      { from: 'svc', to: 'client', call: 'Order', ret: true, say: 'Checkout saves a paid order. It never saw a Stripe type.', line: 42 },
    ],
  },
  complete: {
    prompt: "Two boxes are hidden. Drag in the interface checkout depends on and the class that translates to the vendor.",
    hide: ['target', 'adapter'],
    decoys: ['StripeFacade', 'PaymentGatewayProxy', 'StripeClientDecorator'],
    why: "`CheckoutService` holds a `PaymentGateway`, the target interface. `StripeGatewayAdapter` implements it and wraps `StripeClient`. A facade would invent a new simpler API; here the API already exists and the vendor must fit it.",
  },
  misuse: [
    {
      id: 'dpl-adapter-m1',
      q: 'This was added as "the Stripe adapter". Why does switching vendors still hurt?',
      code: `public interface PaymentGateway {
  Intent charge(Map<String, Object> params) throws StripeException;
}

@Component
class StripeGatewayAdapter implements PaymentGateway {
  private final StripeClient stripe;
  StripeGatewayAdapter(StripeClient stripe) { this.stripe = stripe; }
  public Intent charge(Map<String, Object> params) throws StripeException {
    return stripe.createPaymentIntent(params);
  }
}`,
      options: [
        'It should extend `StripeClient` instead of wrapping it',
        'The target interface copies the vendor shape (`Intent`, a params map, `StripeException`), so callers still depend on Stripe',
        'Adapters must be singletons',
        'It is fine; the adapter wraps the client',
      ],
      answer: 1,
      why: "Wrapping alone does not make an adapter useful. The target must be shaped by your domain: `Money`, `CardToken`, `ChargeResult`. Here every caller still builds Stripe params and catches Stripe errors. A second vendor would need checkout changes.",
    },
    {
      id: 'dpl-adapter-m2',
      q: 'The adapter grew over a few sprints. What is the main problem?',
      code: `public ChargeResult charge(Money amount, CardToken token) {
  if (fraudScore(token) > 0.8) return ChargeResult.declined("fraud");
  if (amount.isGreaterThan(Money.inr(200_000))) {
    return razorpay.charge(amount, token);
  }
  for (int i = 0; i < 3; i++) {
    try { return map(stripe.createPaymentIntent(params(amount, token))); }
    catch (ApiConnectionException e) { sleep(200L * i); }
  }
  return ChargeResult.declined("unavailable");
}`,
      options: [
        'Nothing; the adapter is the natural home for payment logic',
        'It mixes fraud rules, vendor routing and retries into a translator; a blind retry without an idempotency key can also charge twice',
        'The loop should retry five times',
        'It should be split into two adapters with inheritance',
      ],
      answer: 1,
      why: "An adapter should only translate. Fraud scoring belongs in a service, routing in a strategy, and retries in a decorator or Resilience4j. The retry is also dangerous. A timeout does not mean the charge failed, so send an idempotency key.",
    },
  ],
  lookalike: [
    {
      id: 'dpl-adapter-l1',
      q: "Your method needs a `List<Sku>`, but a legacy API returns a `Sku[]`. You want a `List` view without copying. Which pattern does `Arrays.asList(array)` apply?",
      options: ['Adapter', 'Facade', 'Decorator', 'Proxy'],
      answer: 0,
      why: "It makes an existing thing (an array) fit an interface the caller already expects (`List`). That is Adapter. Nothing is simplified, so it is not Facade, and the interface changes, so it is not Decorator or Proxy.",
    },
    {
      id: 'dpl-adapter-l2',
      q: "You need request logging and latency metrics on every `PaymentGateway.charge()` call. The interface stays exactly the same. Which pattern fits?",
      options: ['Adapter', 'Facade', 'Decorator', 'Builder'],
      answer: 2,
      why: "The interface does not change; you add behavior around calls. That is Decorator: a `MetricsPaymentGateway` that wraps another `PaymentGateway`. Adapter is only for changing one interface into another.",
    },
  ],
  mistakes: [
    "Designing the target interface around the vendor types, so the vendor leaks through anyway.",
    "Letting vendor exceptions or status strings cross the adapter.",
    "Putting business rules, routing or retries inside the adapter.",
    "Using a class adapter (`extends StripeClient`) in Java, which ties you to one vendor class and exposes all its methods.",
  ],
  interview: [
    {
      q: 'Adapter, Facade, Decorator, Proxy all wrap something. How do you tell them apart?',
      a: "Ask what happens to the interface. Adapter changes one existing interface into another one the client expects. Facade creates a new, simpler interface over many classes. Decorator keeps the same interface and adds behavior, often stacked. Proxy keeps the same interface and controls access, like transactions or lazy loading.",
      followUps: ['Can one class be both an adapter and a facade?', 'Which of these does Spring create for you?'],
      seniorSignal: "Uses one sharp question per pattern instead of reciting definitions, and admits that real classes often mix them.",
    },
    {
      q: 'How does Adapter fit into hexagonal architecture?',
      a: "The domain defines ports, which are interfaces like `PaymentGateway`. Each outside system gets an adapter that implements the port. The domain compiles without any vendor jar. This is also called an anti-corruption layer, because vendor concepts stop at the adapter.",
      followUps: ['How do you test the adapter itself?', 'Where do inbound adapters like REST controllers fit?'],
      seniorSignal: "Tests the domain against a mock port, and the adapter with contract tests or WireMock against recorded vendor responses.",
    },
    {
      q: 'You must support Stripe and Razorpay, chosen per merchant. How do you design it?',
      a: "Write one adapter per vendor, both implementing `PaymentGateway`. Put them in a map keyed by provider and pick one per merchant config. That selection is Strategy; the adapters only translate. Add retries and metrics as decorators around each adapter.",
      followUps: ['What if one vendor supports refunds and the other does not?', 'How do you keep idempotency keys consistent?'],
      seniorSignal: "Separates translation, selection and resilience into different classes and talks about idempotency.",
    },
  ],
};
export default lab;
