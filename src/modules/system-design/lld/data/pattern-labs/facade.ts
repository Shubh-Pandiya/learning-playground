import type { PatternLab } from '../../types';

const lab: PatternLab = {
  id: 'facade',
  plain:
    "Placing an order touches four services in a fixed order, with an undo step if payment fails. If every entry point repeats those steps, the copies drift apart. A facade gives them one simple method that does the whole flow.",
  analogy: {
    title: 'A hotel concierge',
    text: "You ask the concierge for dinner and a taxi at eight. The concierge calls the restaurant, the taxi firm and the front desk for you. You make one request instead of three calls.",
  },
  terms: [
    { term: 'Facade', means: "One class with a few simple methods that call many other classes in the right order." },
    { term: 'Subsystem', means: "The classes doing the real work, like `InventoryService` and `PaymentService`. They do not know about the facade." },
    { term: 'Compensation', means: "An undo step for work already done, like releasing reserved stock after a failed payment." },
  ],
  before: {
    title: 'The controller orchestrates checkout itself',
    code: `@RestController
class OrderController {
  private final InventoryService inventory;
  private final PaymentService payments;
  private final ShippingService shipping;
  private final NotificationService notify;
  private final OrderRepo orders;

  @PostMapping("/checkout")
  Confirmation checkout(@RequestBody Cart cart) {
    HoldId hold = inventory.reserve(cart.items());
    AuthId auth;
    try {
      auth = payments.authorize(cart.total());
    } catch (PaymentDeclined e) {
      inventory.release(hold);
      throw e;
    }
    Order order = orders.save(Order.placed(cart, hold, auth));
    Awb awb = shipping.createShipment(order);
    notify.confirm(order);
    return new Confirmation(order.id(), awb);
  }
}

// BulkOrderImporter and MobileBffController repeat these steps,
// and one of them forgot inventory.release(hold).`,
    smells: [
      { line: 3, text: 'A web class depends on five services' },
      { line: 11, text: 'The order of steps is a business rule, living in HTTP code' },
      { line: 16, text: 'The undo step must be copied into every entry point' },
      { line: 27, text: 'The copies already drifted: stock stays held forever' },
    ],
  },
  after: {
    title: 'One CheckoutFacade used by every entry point',
    code: `@Service
@RequiredArgsConstructor
public class CheckoutFacade {
  private final InventoryService inventory;
  private final PaymentService payments;
  private final ShippingService shipping;
  private final NotificationService notify;
  private final OrderRepo orders;

  public Confirmation placeOrder(Cart cart) {
    HoldId hold = inventory.reserve(cart.items());
    AuthId auth;
    try {
      auth = payments.authorize(cart.total());
    } catch (PaymentDeclined e) {
      inventory.release(hold);
      throw e;
    }
    Order order = orders.save(Order.placed(cart, hold, auth));
    Awb awb = shipping.createShipment(order);
    notify.confirm(order);
    return new Confirmation(order.id(), awb);
  }
}

@RestController
@RequiredArgsConstructor
class OrderController {
  private final CheckoutFacade checkout;

  @PostMapping("/checkout")
  Confirmation place(@RequestBody Cart cart) { return checkout.placeOrder(cart); }
}

@Component
@RequiredArgsConstructor
class BulkOrderImporter {
  private final CheckoutFacade checkout;

  void importRow(CsvRow row) { checkout.placeOrder(row.toCart()); }
}`,
    added: [3, 10, 29, 32, 38, 40],
    notes: [
      { line: 10, text: 'One coarse use-case method for every entry point' },
      { line: 16, text: 'The undo step is written once, so no caller can forget it' },
      { line: 21, text: 'The facade only sequences; each rule stays in its own service' },
      { line: 32, text: 'The controller is back to HTTP work only' },
      { line: 40, text: 'The importer reuses the exact same flow' },
    ],
  },
  changes: [
    "The checkout steps moved out of the controller into `CheckoutFacade.placeOrder()`.",
    "The web controller, the importer and the mobile BFF all call one method, so the steps and the undo can no longer drift.",
    "The four services did not change and can still be used directly.",
    "The cost: the facade can grow into a god class if pricing or fraud rules creep in. Keep it to sequencing.",
  ],
  seq: {
    title: 'POST /checkout through the facade',
    actors: [
      { id: 'client', label: ':OrderController' },
      { id: 'facade', label: ':CheckoutFacade' },
      { id: 'inv', label: ':InventoryService' },
      { id: 'pay', label: ':PaymentService' },
      { id: 'ship', label: ':ShippingService' },
      { id: 'notify', label: ':NotificationService' },
    ],
    steps: [
      { from: 'client', to: 'facade', call: 'placeOrder(cart)', say: 'The controller makes one call for the whole checkout.', line: 32 },
      { from: 'facade', to: 'inv', call: 'reserve(items)', say: 'First the facade holds the stock.', line: 11 },
      { from: 'inv', to: 'facade', call: 'HoldId', ret: true, say: 'It gets back a hold id, needed if it must undo.', line: 11 },
      { from: 'facade', to: 'pay', call: 'authorize(total)', say: 'Next it authorizes the payment.', line: 14 },
      { from: 'pay', to: 'facade', call: 'AuthId', ret: true, say: 'Payment succeeds, so no undo is needed.', line: 14 },
      { from: 'facade', to: 'ship', call: 'createShipment(order)', say: 'After saving the order, it books a shipment.', line: 20 },
      { from: 'ship', to: 'facade', call: 'Awb', ret: true, say: 'Shipping returns a tracking number.', line: 20 },
      { from: 'facade', to: 'notify', call: 'confirm(order)', say: 'It asks for the confirmation email.', line: 21 },
      { from: 'facade', to: 'client', call: 'Confirmation', ret: true, say: 'The controller gets one simple result back.', line: 22 },
    ],
  },
  complete: {
    prompt: "Two boxes are hidden. Drag in the class that offers the one simple checkout method, and one service it coordinates.",
    hide: ['facade', 'payment'],
    decoys: ['CheckoutAdapter', 'CheckoutProxy', 'CheckoutMediator'],
    why: "`CheckoutFacade` sits between the controller and the services and exposes `placeOrder()`. `PaymentService` is a subsystem: it does real work and never calls back. An adapter would fit one class to an existing interface; a mediator would let peers talk through it both ways.",
  },
  misuse: [
    {
      id: 'dpl-facade-m1',
      q: 'The facade grew over a few months. What is the problem?',
      code: `public Confirmation placeOrder(Cart cart) {
  Money total = cart.subtotal();
  if (cart.user().isPrime()) total = total.minus(total.percent(10));
  if (cart.state().equals("KA")) total = total.plus(total.percent(18));
  if (fraudScore(cart) > 0.7) throw new FraudSuspected(cart.id());
  HoldId hold = inventory.reserve(cart.items());
  AuthId auth = payments.authorize(total);
  // ...shipping and notification as before
}`,
      options: [
        'Nothing; the facade is the natural home for checkout rules',
        'Discount, tax and fraud rules now live in the facade; move them to their own services and keep the facade as sequencing only',
        'The facade should be a Singleton',
        'It should be split into one facade per HTTP endpoint',
      ],
      answer: 1,
      why: "A facade sequences calls and handles undo steps. Business rules inside it turn it into the god class it was meant to hide. A `PricingService` and a `FraudService` can be tested alone and reused by other flows.",
    },
    {
      id: 'dpl-facade-m2',
      q: 'A teammate adds this "to follow the Facade pattern". What is wrong?',
      code: `@Service
@RequiredArgsConstructor
public class InventoryFacade {
  private final InventoryService inventory;

  public HoldId reserve(List<Item> items) { return inventory.reserve(items); }
  public void release(HoldId id) { inventory.release(id); }
  public int available(Sku sku) { return inventory.available(sku); }
}`,
      options: [
        'Nothing; it hides InventoryService',
        'It passes each call through one to one over a single class, so it adds a layer but simplifies nothing',
        'It should be an interface',
        'It must also call PaymentService',
      ],
      answer: 1,
      why: "A facade earns its place by turning many calls over several classes into one. This wrapper copies the same methods over one service. Inject `InventoryService` directly. The tempting answer, 'it hides the service', is not a benefit on its own.",
    },
  ],
  lookalike: [
    {
      id: 'dpl-facade-l1',
      q: "Our domain uses an `SmsSender.send(phone, text)` interface. The vendor SDK has `MessageCreator.create(PhoneNumber, PhoneNumber, String)`. You write one class so the SDK fits our interface. Which pattern?",
      options: ['Facade', 'Adapter', 'Proxy', 'Decorator'],
      answer: 1,
      why: "The interface already exists and one vendor class must fit it, call for call. That is Adapter. A facade would invent a new, simpler API over several classes.",
    },
    {
      id: 'dpl-facade-l2',
      q: "Booking a movie ticket holds seats, takes payment, issues a ticket and sends an email. Web and mobile both need it as one call. Which pattern fits?",
      options: ['Facade', 'Mediator', 'Adapter', 'Chain of Responsibility'],
      answer: 0,
      why: "One simple entry point over several services, called one way: that is Facade, like a `BookingFacade.book()`. A mediator is for peers that talk to each other through it in both directions.",
    },
  ],
  mistakes: [
    "Putting business rules (pricing, tax, fraud) inside the facade.",
    "Writing a one-to-one pass-through over a single class and calling it a facade.",
    "Forcing every client through the facade even when it needs a feature only a subsystem offers.",
    "Letting subsystem classes call back into the facade, which creates a cycle.",
  ],
  interview: [
    {
      q: 'How is a Facade different from an Adapter and a Mediator?',
      a: "An adapter makes one existing class fit an interface the client already expects. A facade invents a new, simpler interface over many classes. A mediator coordinates peers that talk to each other through it, in both directions. A facade is one-way: clients call it, and subsystems never call back.",
      followUps: ['Is a Spring `@Service` a facade?', 'Can a facade use adapters inside it?'],
      seniorSignal: "Uses one clear question per pattern, and points out that a facade often sits on top of adapters.",
    },
    {
      q: 'What happens if shipping fails after the payment was authorized?',
      a: "The facade must undo earlier steps: void the payment authorization and release the stock hold. These calls cross services, so a database transaction cannot cover them. For more steps or async work, use a saga, with each step having a compensating action. Make each call idempotent so retries are safe.",
      followUps: ['How would you send the email only after the order commits?', 'Orchestrated or choreographed saga?'],
      seniorSignal: "Names compensation and idempotency, and suggests an outbox or an after-commit event for the email.",
    },
    {
      q: 'Is the application service layer just a facade?',
      a: "Mostly, yes. A use-case service like `CheckoutService` is a facade over repositories and clients. It should orchestrate and hold transaction boundaries. Domain rules belong in domain objects or focused services. A BFF is a facade per client type, such as one for mobile.",
      followUps: ['Where would you put the transaction boundary?', 'When would you split one facade into several?'],
      seniorSignal: "Splits facades by use case, not by endpoint or by layer, and keeps them thin.",
    },
  ],
};
export default lab;
