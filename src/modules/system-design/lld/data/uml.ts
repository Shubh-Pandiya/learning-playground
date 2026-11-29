import type { SortExercise, UmlTopic } from '../types';

export const UML: UmlTopic[] = [
  {
    kind: 'inheritance',
    meaning: 'Generalization: the child **is a** kind of the parent and inherits its fields, methods and contract. Use it when the subtype is substitutable for the parent everywhere (LSP), not merely to reuse code.',
    lifecycle: 'No runtime lifecycle of its own: parent and child are one object. The link is fixed at compile time and cannot change while the object lives, so a role that changes (a customer who becomes a seller) is not a subclass.',
    javaShape: '`class CardPaymentProcessor extends AbstractPaymentProcessor`. An interface extending another interface (`interface RefundableGateway extends PaymentGateway`) is also generalization. Drawn as a solid line with a hollow triangle at the parent.',
    example: {
      classes: [
        { id: 'base', name: 'AbstractPaymentProcessor', stereo: 'abstract', x: 110, y: 0, tone: 'accent', methods: ['+ process(p: Payment): Receipt', '# authorize(p: Payment): AuthResult', '# capture(a: AuthResult): Receipt'] },
        { id: 'card', name: 'CardPaymentProcessor', stereo: 'class', x: 0, y: 150, methods: ['# authorize(p: Payment): AuthResult'] },
        { id: 'upi', name: 'UpiPaymentProcessor', stereo: 'class', x: 220, y: 150, methods: ['# authorize(p: Payment): AuthResult'] },
      ],
      rels: [
        { from: 'card', to: 'base', kind: 'inheritance' },
        { from: 'upi', to: 'base', kind: 'inheritance' },
      ],
      caption: 'Template Method: the abstract parent fixes the `process()` sequence (idempotency check, authorize, capture, audit); subclasses fill in the steps that differ.',
    },
    mistakes: 'Using `extends` to borrow code (`OrderService extends BaseJdbcService` to get a helper) instead of composing a collaborator, and modelling changing roles or combinations as subclasses (`ExpressInternationalShipment`), which explodes the hierarchy. Prefer composition unless the is-a holds for the object\'s whole life.',
  },
  {
    kind: 'realization',
    meaning: 'A class **implements** an interface: it promises the interface\'s contract without inheriting any state. This is how a design names a capability and lets several implementations plug in.',
    lifecycle: 'Compile-time like inheritance; no ownership is implied. Many unrelated classes can realize one interface, and one class can realize many interfaces.',
    javaShape: '`class StripeGateway implements PaymentGateway`. Drawn as a dashed line with a hollow triangle at the interface. A Java `record` or `enum` can also implement interfaces.',
    example: {
      classes: [
        { id: 'gw', name: 'PaymentGateway', stereo: 'interface', x: 110, y: 0, tone: 'accent', methods: ['+ charge(amt: Money, src: PaySource): Receipt', '+ refund(r: Receipt, amt: Money): Refund'] },
        { id: 'stripe', name: 'StripeGateway', stereo: 'class', x: 0, y: 150, fields: ['- client: StripeClient'] },
        { id: 'razorpay', name: 'RazorpayGateway', stereo: 'class', x: 220, y: 150, fields: ['- client: RazorpayClient'] },
      ],
      rels: [
        { from: 'stripe', to: 'gw', kind: 'realization' },
        { from: 'razorpay', to: 'gw', kind: 'realization' },
      ],
      caption: 'Two adapters realize one domain-owned port; checkout code only ever sees `PaymentGateway`.',
    },
    mistakes: 'Drawing it as solid-line inheritance (or the reverse: drawing interface-extends-interface as realization), and pointing the arrow from the interface to the class. The triangle always sits at the abstraction, because the implementation depends on the interface, not the other way round.',
  },
  {
    kind: 'composition',
    meaning: 'Strong whole–part: the whole **creates and owns** the part, the part belongs to exactly one whole at a time, and outsiders reach it only through the whole. It is how an aggregate root protects its invariants.',
    lifecycle: 'The part is born inside the whole and dies with it: delete an `Order` and its `OrderLine`s go too. A part is never shared between two wholes.',
    javaShape: '`private final List<OrderLine> lines = new ArrayList<>();` filled only by `order.addLine(sku, qty, price)`, exposed read-only (`List.copyOf(lines)`). In JPA, `@OneToMany(mappedBy = "order", cascade = ALL, orphanRemoval = true)`. Filled diamond at the whole.',
    example: {
      classes: [
        { id: 'order', name: 'Order', stereo: 'class', x: 110, y: 0, tone: 'accent', fields: ['- lines: List<OrderLine>', '- shipTo: Address'], methods: ['+ addLine(sku: Sku, qty: int): void', '+ total(): Money'] },
        { id: 'line', name: 'OrderLine', stereo: 'class', x: 0, y: 150, fields: ['- sku: Sku', '- qty: int', '- unitPrice: Money'] },
        { id: 'addr', name: 'Address', stereo: 'class', x: 220, y: 150, fields: ['- line1: String', '- pincode: String'] },
      ],
      rels: [
        { from: 'order', to: 'line', kind: 'composition', label: '1..*' },
        { from: 'order', to: 'addr', kind: 'composition', label: '1' },
      ],
      caption: '`Order` enforces "total = sum of lines" and "no edits after shipping" because nobody else can hold or mutate its lines.',
    },
    mistakes: 'Calling every field composition. If the part is injected, looked up from a repository, or referenced by another object too (a `Product` in many order lines), it is not composition. The other classic slip is leaking the internal list through a getter, which silently downgrades composition to shared state.',
  },
  {
    kind: 'aggregation',
    meaning: 'Weak whole–part ("has-a"): the whole groups parts it **did not create** and does not own. The parts are shared or supplied from outside and keep living after the whole is gone.',
    lifecycle: 'Independent lifecycles: the part exists before the whole, may belong to several wholes, and survives when the whole is discarded. Destroying a `NotificationDispatcher` does not destroy the channels Spring gave it.',
    javaShape: 'A collection or field set from outside: `NotificationDispatcher(List<NotificationChannel> channels)` via constructor injection, or `ShipmentBatch.add(order)`. Hollow diamond at the whole.',
    example: {
      classes: [
        { id: 'dispatcher', name: 'NotificationDispatcher', stereo: 'class', x: 110, y: 0, tone: 'accent', fields: ['- channels: List<NotificationChannel>'], methods: ['+ dispatch(n: Notification): void'] },
        { id: 'channel', name: 'NotificationChannel', stereo: 'interface', x: 110, y: 150, methods: ['+ supports(n: Notification): boolean', '+ send(n: Notification): void'] },
        { id: 'email', name: 'EmailChannel', stereo: 'class', x: 0, y: 300 },
        { id: 'sms', name: 'SmsChannel', stereo: 'class', x: 220, y: 300 },
      ],
      rels: [
        { from: 'dispatcher', to: 'channel', kind: 'aggregation', accept: ['association'], label: '1..*' },
        { from: 'email', to: 'channel', kind: 'realization' },
        { from: 'sms', to: 'channel', kind: 'realization' },
      ],
      caption: 'The channels are Spring singletons that other beans (an OTP service, a digest job) use too; the dispatcher only groups them.',
    },
    mistakes: 'Treating aggregation as a strong rule. The UML 2 specification itself says the precise semantics of shared aggregation vary by application area, so many teams just draw an association. In an interview, say which lifecycle you mean ("injected, outlives the dispatcher") rather than arguing about the diamond.',
  },
  {
    kind: 'association',
    meaning: 'A long-lived structural link: one object **knows** another through a field and uses it across calls, without any whole–part meaning. Navigability (the arrowhead) shows who holds the reference.',
    lifecycle: 'Both objects have their own lifecycles; neither creates or destroys the other. The reference lasts as long as the holder keeps the field, often the holder\'s whole life.',
    javaShape: 'A field: `private final CustomerId customerId;` or `private Customer customer;`. Across aggregates, prefer holding the id rather than the object, which keeps transactional boundaries clear. Solid line with an open arrow at the referenced class.',
    example: {
      classes: [
        { id: 'order', name: 'Order', stereo: 'class', x: 110, y: 0, fields: ['- customerId: CustomerId', '- lines: List<OrderLine>'] },
        { id: 'customer', name: 'Customer', stereo: 'class', x: 330, y: 0, tone: 'accent', fields: ['- id: CustomerId', '- email: Email'] },
        { id: 'line', name: 'OrderLine', stereo: 'class', x: 110, y: 150, fields: ['- productId: ProductId', '- qty: int'] },
        { id: 'product', name: 'Product', stereo: 'class', x: 330, y: 150, tone: 'accent', fields: ['- id: ProductId', '- price: Money'] },
      ],
      rels: [
        { from: 'order', to: 'customer', kind: 'association', label: '1' },
        { from: 'order', to: 'line', kind: 'composition', label: '1..*' },
        { from: 'line', to: 'product', kind: 'association', label: '1' },
      ],
      caption: 'Orders know their customer and lines know their product, but deleting an order deletes neither: association, next to the order\'s composed lines.',
    },
    mistakes: 'Using a dependency arrow for something the class stores in a field (that is association), or drawing a two-way association by default. Bidirectional links (`Customer.orders` and `Order.customer`) double the consistency work; keep navigation one-way unless a use case needs both.',
  },
  {
    kind: 'dependency',
    meaning: 'A transient **uses-a**: one class needs another only for the duration of a call, as a parameter, a local variable, a return type or a static call. A change to the used class may require changing the user.',
    lifecycle: 'No stored reference: the dependency exists only while the method runs. Nothing is owned or retained afterwards.',
    javaShape: '`Refund refund(RefundRequest req)` (parameter and return types), `var fmt = DateTimeFormatter.ISO_DATE;` (local), `Money.of(...)` (static factory). Dashed line with an open arrow at the used class.',
    example: {
      classes: [
        { id: 'svc', name: 'RefundService', stereo: 'class', x: 110, y: 0, tone: 'accent', fields: ['- gateway: PaymentGateway'], methods: ['+ refund(req: RefundRequest): RefundReceipt'] },
        { id: 'gw', name: 'PaymentGateway', stereo: 'interface', x: 330, y: 0 },
        { id: 'req', name: 'RefundRequest', stereo: 'class', x: 0, y: 150, fields: ['- orderId: OrderId', '- amount: Money', '- reason: String'] },
        { id: 'receipt', name: 'RefundReceipt', stereo: 'class', x: 220, y: 150, fields: ['- refundId: String', '- status: RefundStatus'] },
      ],
      rels: [
        { from: 'svc', to: 'gw', kind: 'association' },
        { from: 'svc', to: 'req', kind: 'dependency' },
        { from: 'svc', to: 'receipt', kind: 'dependency' },
      ],
      caption: 'The gateway is a field (association); the request comes in and the receipt goes out per call (dependencies).',
    },
    mistakes: 'Drawing a dependency for every type a class mentions (`String`, `Money`, `List`) until the diagram is noise; show only the ones that explain the design. The opposite slip is drawing a dependency for an injected collaborator held in a field, which hides a long-lived coupling.',
  },
];

export const UML_EXERCISE: SortExercise = {
  id: 'uml-classify',
  prompt: 'Classify each relationship by what the code and lifecycle actually say, not by how important it feels.',
  buckets: [
    { id: 'inheritance', label: 'Inheritance', sub: 'extends' },
    { id: 'realization', label: 'Realization', sub: 'implements' },
    { id: 'composition', label: 'Composition', sub: 'owns, dies with it' },
    { id: 'aggregation', label: 'Aggregation', sub: 'has, shared or injected' },
    { id: 'association', label: 'Association', sub: 'field reference' },
    { id: 'dependency', label: 'Dependency', sub: 'parameter or local' },
  ],
  items: [
    { id: 'u1', text: '`Order` creates its `OrderLine`s in `addLine()` and they are deleted with it', bucket: 'composition', why: 'The whole creates the parts, no one else holds them, and they share the order\'s lifecycle (`orphanRemoval = true`).' },
    { id: 'u2', text: '`HttpRequest` builds its own `Headers` object; callers only see a read-only view', bucket: 'composition', why: 'Created inside, never shared, gone with the request: strong ownership.' },
    { id: 'u3', text: '`CardPaymentProcessor extends AbstractPaymentProcessor` to fill in the `authorize` step', bucket: 'inheritance', why: 'A class extending a class is generalization; here it is a Template Method hook.' },
    { id: 'u4', text: '`interface RefundableGateway extends PaymentGateway`', bucket: 'inheritance', why: 'An interface extending an interface is generalization (solid line), not realization; realization is a class implementing an interface.' },
    { id: 'u5', text: '`StripeGateway implements PaymentGateway`', bucket: 'realization', why: 'A class fulfilling an interface\'s contract without inheriting state: dashed line, hollow triangle.' },
    { id: 'u6', text: '`enum Carrier implements ShippingRateProvider`, each constant with its own rate logic', bucket: 'realization', why: 'Enums can implement interfaces; it is still realization of the interface.' },
    { id: 'u7', text: '`NotificationDispatcher` receives a `List<NotificationChannel>` from Spring; other beans use the same channels', bucket: 'aggregation', why: 'A has-a whose parts are supplied from outside, shared and outlive the whole. Association is also defensible.' },
    { id: 'u8', text: '`ShipmentBatch` groups existing `Order`s for one courier run; disbanding the batch leaves the orders intact', bucket: 'aggregation', why: 'A grouping of parts that existed before it and survive it.' },
    { id: 'u9', text: '`Order` stores the `CustomerId` of the customer who placed it', bucket: 'association', why: 'A long-lived reference with no whole–part meaning; the customer existed before and outlives the order.' },
    { id: 'u10', text: '`Ticket` keeps a reference to the `ParkingSpot` it was issued for until checkout', bucket: 'association', why: 'Held in a field across calls, but the ticket neither owns nor groups the spot.' },
    { id: 'u11', text: '`InvoiceRenderer.render(Order order)` reads the order and keeps nothing', bucket: 'dependency', why: 'A parameter used only during the call: transient use.' },
    { id: 'u12', text: '`RefundService.refund()` returns a new `RefundReceipt` to the caller', bucket: 'dependency', why: 'A return type created per call and handed away; the service stores no reference to it.' },
  ],
};
