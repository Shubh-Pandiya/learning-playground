import type { PatternLab } from '../../types';

const lab: PatternLab = {
  id: 'factory-method',
  plain:
    "A shared workflow needs a helper object, but the exact helper differs by case. Email needs an SMTP sender, SMS needs a Twilio sender. Let each subclass create its own helper, so the shared steps never change.",
  analogy: {
    title: 'A franchise kitchen',
    text: "Head office writes one recipe: take the order, cook, pack, deliver. Each branch decides which oven it buys. The recipe just says 'use the oven' and works with any of them.",
  },
  terms: [
    { term: 'Factory method', means: "A method whose only job is to create and return an object, like `createChannel()`." },
    { term: 'Creator', means: "The base class that runs the workflow and calls the factory method." },
    { term: 'Product', means: "The interface of the created object. The workflow only knows this type." },
  ],
  before: {
    title: 'Notifier that builds every channel itself',
    code: `@Service
public class Notifier {
  private final TemplateEngine templates;
  private final OptOutRepo optOuts;
  private final AuditLog audit;

  public void send(Message msg, String channelType) {
    if (optOuts.isOptedOut(msg.userId())) return;
    String body = templates.render(msg);
    if (channelType.equals("EMAIL")) {
      SmtpChannel smtp = new SmtpChannel("smtp.internal", 587);
      smtp.deliver(msg.email(), body);
    } else if (channelType.equals("SMS")) {
      TwilioSmsChannel sms = new TwilioSmsChannel(System.getenv("TWILIO_KEY"));
      sms.deliver(msg.phone(), body);
    } else {
      throw new IllegalArgumentException(channelType);
    }
    audit.record(msg);
  }
}`,
    smells: [
      { line: 10, text: 'Adding push means editing this shared workflow and its tests' },
      { line: 11, text: 'The workflow names a concrete class and hard-codes its config' },
      { line: 14, text: 'Secrets and vendor setup leak into business code' },
    ],
  },
  after: {
    title: 'Each notifier subclass creates its own channel',
    code: `public interface Channel {
  void deliver(String to, String body);
}

public abstract class Notifier {
  private final TemplateEngine templates;
  private final OptOutRepo optOuts;
  private final AuditLog audit;

  protected Notifier(TemplateEngine t, OptOutRepo o, AuditLog a) {
    this.templates = t; this.optOuts = o; this.audit = a;
  }

  public final void send(Message msg) {
    if (optOuts.isOptedOut(msg.userId())) return;
    Channel channel = createChannel();
    channel.deliver(recipient(msg), templates.render(msg));
    audit.record(msg);
  }

  protected abstract Channel createChannel();
  protected abstract String recipient(Message msg);
}

@Component
class EmailNotifier extends Notifier {
  private final MailProps mail;
  EmailNotifier(TemplateEngine t, OptOutRepo o, AuditLog a, MailProps mail) {
    super(t, o, a); this.mail = mail;
  }
  protected Channel createChannel() { return new SmtpChannel(mail.host(), mail.port()); }
  protected String recipient(Message msg) { return msg.email(); }
}

@Component
class SmsNotifier extends Notifier {
  private final TwilioProps twilio;
  SmsNotifier(TemplateEngine t, OptOutRepo o, AuditLog a, TwilioProps twilio) {
    super(t, o, a); this.twilio = twilio;
  }
  protected Channel createChannel() { return new TwilioSmsChannel(twilio.apiKey()); }
  protected String recipient(Message msg) { return msg.phone(); }
}`,
    added: [1, 2, 5, 14, 16, 17, 21, 22, 26, 31, 32, 36, 41, 42],
    notes: [
      { line: 14, text: '`final`: subclasses cannot reorder the opt-out, send, audit steps' },
      { line: 16, text: 'The workflow asks for a Channel; it never says which one' },
      { line: 21, text: 'The factory method: each subclass must decide' },
      { line: 31, text: 'Only EmailNotifier knows SmtpChannel and its config' },
    ],
  },
  changes: [
    "The `if`/`else` on channel type is gone from the workflow. Each channel lives in its own subclass.",
    "`send()` is written once and is `final`, so opt-out and audit can never be skipped.",
    "Adding push means adding a `PushNotifier` and a `PushChannel`. No tested code is edited.",
    "The cost: one subclass per channel. If the channel is chosen per request, a map of beans is simpler.",
  ],
  seq: {
    title: 'emailNotifier.send(msg) at runtime',
    actors: [
      { id: 'client', label: 'OrderListener' },
      { id: 'notifier', label: ':EmailNotifier' },
      { id: 'smtp', label: ':SmtpChannel' },
      { id: 'audit', label: ':AuditLog' },
    ],
    steps: [
      { from: 'client', to: 'notifier', call: 'send(msg)', say: 'An order event asks the email notifier to send a message.', line: 14 },
      { from: 'notifier', to: 'notifier', call: 'createChannel()', say: 'The shared workflow asks for a channel without naming a class.', line: 16 },
      { from: 'notifier', to: 'smtp', call: 'new SmtpChannel(host, port)', say: 'The email subclass answers by building an SMTP channel.', line: 31 },
      { from: 'smtp', to: 'notifier', call: 'Channel', ret: true, say: 'The workflow only sees the Channel interface.', line: 16 },
      { from: 'notifier', to: 'smtp', call: 'deliver(email, body)', say: 'It sends the rendered text to the user email.', line: 17 },
      { from: 'notifier', to: 'audit', call: 'record(msg)', say: 'The audit step runs the same way for every channel.', line: 18 },
    ],
  },
  complete: {
    prompt: "Two boxes are hidden. Drag in the class that owns the workflow and the type that the workflow creates.",
    hide: ['creator', 'product'],
    decoys: ['ChannelSwitch', 'NotifierSingleton', 'ChannelBuilder'],
    why: "`Notifier` is the creator: it runs `send()` and declares `createChannel()`. `Channel` is the product interface it depends on. Subclasses fill the gap; no switch class is needed.",
  },
  misuse: [
    {
      id: 'dpl-factory-method-m1',
      q: 'The author wants to build the channel only once. What happens when Spring creates `EmailNotifier`?',
      code: `public abstract class Notifier {
  private final Channel channel;
  protected Notifier() {
    this.channel = createChannel();
  }
  protected abstract Channel createChannel();
  public void send(Message m) { channel.deliver(m.to(), m.body()); }
}

class EmailNotifier extends Notifier {
  private final MailProps mail;
  EmailNotifier(MailProps mail) { super(); this.mail = mail; }
  protected Channel createChannel() {
    return new SmtpChannel(mail.host(), mail.port());
  }
}`,
      options: [
        'It works; the channel is built once',
        'A `NullPointerException`: the base constructor calls `createChannel()` before `mail` is set',
        'A compile error, because abstract methods cannot be called in constructors',
        'Spring builds two channels',
      ],
      answer: 1,
      why: "Java runs the superclass constructor first. At that moment the subclass field `mail` is still null. The compiler allows the call, so it fails only at runtime. Create the channel lazily, or inject the `Channel` through the constructor.",
    },
    {
      id: 'dpl-factory-method-m2',
      q: 'A teammate calls this the Factory Method pattern. Which statement is accurate?',
      code: `public final class ChannelFactory {
  public static Channel create(String type) {
    return switch (type) {
      case "EMAIL" -> new SmtpChannel(HOST, PORT);
      case "SMS" -> new TwilioSmsChannel(KEY);
      default -> throw new IllegalArgumentException(type);
    };
  }
}`,
      options: [
        'It is GoF Factory Method',
        'It is a simple factory: it centralizes `new`, but nothing is overridden and a new type edits the switch',
        'It is Abstract Factory',
        'It is always wrong and should be deleted',
      ],
      answer: 1,
      why: "GoF Factory Method needs an overridable method in a creator class. This is a simple factory. It is fine for a small, closed set of types. It is not useless, just honestly named: adding push still edits it.",
    },
  ],
  lookalike: [
    {
      id: 'dpl-factory-method-l1',
      q: "The channel is chosen per request from `user.preferredChannel()`. Which design fits best in Spring?",
      options: [
        'Factory Method: one Notifier subclass per channel',
        'Inject all `Channel` beans into a `Map<ChannelType, Channel>` and look one up per request',
        'Abstract Factory with one method',
        'A Singleton that holds the current channel',
      ],
      answer: 1,
      why: "Factory Method fixes the choice when you pick the subclass, at wiring time. Here the choice changes per request, so a lookup by key fits. That is Strategy with a registry. A singleton holding 'current' state would race between requests.",
    },
    {
      id: 'dpl-factory-method-l2',
      q: "`ReportJob.run()` loads data, writes a file and uploads it. `S3ReportJob` and `SftpReportJob` override only `createUploader()`. Which pattern is this?",
      options: ['Factory Method', 'Abstract Factory', 'Builder', 'Proxy'],
      answer: 0,
      why: "A base workflow defers creating one object to subclasses through one overridable method. That is Factory Method. Abstract Factory would be a separate object creating several matching products. It is also a special case of Template Method, where the varying step is creation.",
    },
  ],
  mistakes: [
    "Calling the factory method from the base constructor, before subclass fields are set.",
    "Calling a `switch` in a static helper 'Factory Method'. That is a simple factory.",
    "Making one subclass per variant when the choice depends on request data.",
    "Leaving the workflow method non-`final`, so a subclass can skip a required step like audit.",
  ],
  interview: [
    {
      q: 'Factory Method, simple factory, static factory method: what is the difference?',
      a: "GoF Factory Method is an overridable method in a creator class; subclasses decide the product. A simple factory is one class with a `switch` that calls `new`; it centralizes creation but must be edited per type. A static factory method, like `List.of()` or `Optional.of()`, is a named alternative to a constructor. It can cache or return a subtype, but nothing is overridden.",
      followUps: ['Why does Effective Java prefer static factories over constructors?', 'When is a simple factory good enough?'],
      seniorSignal: "Uses the terms precisely and does not oversell the GoF pattern when a static factory or a map lookup is enough.",
    },
    {
      q: 'How is Factory Method different from Abstract Factory?',
      a: "Factory Method is one method that creates one product, varied by subclassing the creator. Abstract Factory is a separate object, usually injected, with several create methods for a family of products that must match. Factory Method uses inheritance; Abstract Factory uses composition. Abstract Factory methods are often written as factory methods inside the concrete factory.",
      followUps: ['Which one is easier to test?', 'What does it cost to add a new product kind to each?'],
      seniorSignal: "Explains inheritance versus composition and when products must stay consistent as a family.",
    },
    {
      q: 'Where does Spring use factory methods?',
      a: "Every `@Bean` method in a `@Configuration` class is a factory method: Spring calls it to create the bean. `FactoryBean<T>` is a bean whose `getObject()` creates another object, used by `SqlSessionFactoryBean` and `ProxyFactoryBean`. In application code, injecting the product (a `Channel`) is often cleaner than subclassing to create it.",
      followUps: ['What does `&myBean` return for a `FactoryBean`?', 'Why might you inject `ObjectProvider<T>` instead?'],
      seniorSignal: "Connects the pattern to the container, and prefers injection over inheritance when the framework already creates objects.",
    },
  ],
};
export default lab;
