import type { PatternLab } from '../../types';

const lab: PatternLab = {
  id: 'abstract-factory',
  plain:
    "Some objects only work as a matching set. On AWS you need S3 and SQS together, on GCP you need GCS and Pub/Sub. One factory object hands out the whole set, so nobody can mix S3 with Pub/Sub.",
  analogy: {
    title: 'An IKEA furniture series',
    text: "You buy the chair, table and shelf from one series, so they match. You pick the series once. Every piece you take after that comes from the same series.",
  },
  terms: [
    { term: 'Product family', means: "A set of objects that must be used together, like the storage and queue clients of one cloud." },
    { term: 'Abstract factory', means: "An interface with one create method per product, like `blobStore()` and `queue()`." },
    { term: 'Concrete factory', means: "One implementation per family, like `AwsCloudFactory`. It builds every product the same way." },
    { term: 'Profile', means: "A Spring switch, such as `aws` or `gcp`, that decides which beans exist at startup." },
  ],
  before: {
    title: 'ArchiveService picks the cloud in every method',
    code: `@Service
public class ArchiveService {
  private final String cloud; // "aws" or "gcp", from config
  private final String region;

  public void archive(Order o) {
    byte[] pdf = InvoicePdf.render(o);
    if (cloud.equals("aws")) {
      new S3BlobStore(region).put("invoices/" + o.id(), pdf);
    } else {
      new GcsBlobStore(region).put("invoices/" + o.id(), pdf);
    }
    Message done = new Message("invoice.archived", o.id());
    if (cloud.equals("gcp")) {
      new PubSubQueue(region).publish(done);
    } else if (cloud.equals("aws")) {
      new SqsQueue(region).publish(done);
    }
  }
}`,
    smells: [
      { line: 8, text: 'The cloud check is repeated in every method that touches the cloud' },
      { line: 9, text: 'Clients built inline: a unit test needs a real bucket' },
      { line: 10, text: 'Any other value, like azure, silently falls through to GCS' },
      { line: 16, text: '...and here it publishes nothing. The two halves disagree.' },
    ],
  },
  after: {
    title: 'One factory per cloud, chosen by profile',
    code: `public interface CloudFactory {
  BlobStore blobStore();
  MessageQueue queue();
}

@Component
@Profile("aws")
class AwsCloudFactory implements CloudFactory {
  private final BlobStore blobs;
  private final MessageQueue queue;
  AwsCloudFactory(AwsProps p) {
    this.blobs = new S3BlobStore(p.region(), p.credentials());
    this.queue = new SqsQueue(p.region(), p.credentials());
  }
  public BlobStore blobStore() { return blobs; }
  public MessageQueue queue() { return queue; }
}

@Component
@Profile("gcp")
class GcpCloudFactory implements CloudFactory {
  private final BlobStore blobs;
  private final MessageQueue queue;
  GcpCloudFactory(GcpProps p) {
    this.blobs = new GcsBlobStore(p.project(), p.credentials());
    this.queue = new PubSubQueue(p.project(), p.credentials());
  }
  public BlobStore blobStore() { return blobs; }
  public MessageQueue queue() { return queue; }
}

@Service
public class ArchiveService {
  private final CloudFactory cloud;
  ArchiveService(CloudFactory cloud) { this.cloud = cloud; }

  public void archive(Order o) {
    cloud.blobStore().put("invoices/" + o.id(), InvoicePdf.render(o));
    cloud.queue().publish(new Message("invoice.archived", o.id()));
  }
}`,
    added: [1, 2, 3, 6, 7, 8, 12, 13, 19, 20, 21, 25, 26, 34, 35, 38, 39],
    notes: [
      { line: 2, text: 'One create method per product kind in the family' },
      { line: 7, text: 'Only the active profile creates its factory' },
      { line: 13, text: 'Both clients share one region and one set of credentials' },
      { line: 35, text: 'No profile active? Startup fails here, not at the first upload' },
      { line: 38, text: 'The service never names S3 or GCS' },
    ],
  },
  changes: [
    "The cloud `if` checks are gone from the service. The cloud is chosen once, by Spring profile.",
    "A factory builds both clients from the same settings, so storage and queue can never come from different clouds.",
    "Adding Azure means one new `AzureCloudFactory`. Tests can pass an in-memory factory.",
    "The cost: adding a new product kind, like secrets, edits the interface and every factory.",
  ],
  seq: {
    title: 'Boot with profile aws, then archive(order)',
    actors: [
      { id: 'client', label: 'InvoiceJob' },
      { id: 'svc', label: ':ArchiveService' },
      { id: 'factory', label: ':AwsCloudFactory' },
      { id: 'blob', label: ':S3BlobStore' },
      { id: 'queue', label: ':SqsQueue' },
    ],
    steps: [
      { from: 'factory', to: 'blob', call: 'new S3BlobStore(region, creds)', say: 'At startup, the AWS factory builds its clients with the same settings.', line: 12 },
      { from: 'client', to: 'svc', call: 'archive(order)', say: 'A nightly job asks the service to archive one invoice.', line: 37 },
      { from: 'svc', to: 'factory', call: 'blobStore()', say: 'The service asks the factory for storage. It does not know which cloud.', line: 38 },
      { from: 'factory', to: 'svc', call: 'S3BlobStore', ret: true, say: 'It gets the S3 store, typed only as BlobStore.', line: 15 },
      { from: 'svc', to: 'blob', call: 'put(key, pdf)', say: 'The PDF is stored in S3.', line: 38 },
      { from: 'svc', to: 'factory', call: 'queue()', say: 'Next it asks the same factory for a queue.', line: 39 },
      { from: 'factory', to: 'svc', call: 'SqsQueue', ret: true, say: 'The queue is SQS, so it matches the store.', line: 16 },
      { from: 'svc', to: 'queue', call: 'publish(msg)', say: 'The archived event goes out on the same cloud.', line: 39 },
    ],
  },
  complete: {
    prompt: "Two boxes are hidden. Drag in the interface the service depends on and the class that builds the AWS family.",
    hide: ['factory', 'aws'],
    decoys: ['CloudSwitch', 'S3SqsAdapter', 'CloudBuilder'],
    why: "`ArchiveService` holds a `CloudFactory`, the interface with one method per product. `AwsCloudFactory` implements it and creates `S3BlobStore` and `SqsQueue`. A switch class would put the cloud checks back in one place.",
  },
  misuse: [
    {
      id: 'dpl-abstract-factory-m1',
      q: '`archive()` calls `cloud.blobStore()` for every order. What is the problem with this factory?',
      code: `@Component
@Profile("aws")
class AwsCloudFactory implements CloudFactory {
  private final AwsProps p;
  AwsCloudFactory(AwsProps p) { this.p = p; }
  public BlobStore blobStore() {
    return new S3BlobStore(p.region(), p.credentials());
  }
  public MessageQueue queue() {
    return new SqsQueue(p.region(), p.credentials());
  }
}`,
      options: [
        'Nothing; a factory should always return a new object',
        'Each call builds a new SDK client with its own connection pool; build clients once and reuse them',
        'The factory should be a Singleton with `getInstance()`',
        'It breaks the family: S3 and SQS may get different regions',
      ],
      answer: 1,
      why: "The family is consistent here, since both use the same props. The real issue is cost. AWS SDK clients are heavy and thread-safe, so they are meant to be shared. A new one per order wastes connections and threads. Create them once in the constructor.",
    },
    {
      id: 'dpl-abstract-factory-m2',
      q: 'Cold storage was needed for old invoices. What went wrong in this design?',
      code: `public void archive(Order o) {
  BlobStore store = cloud.blobStore();
  if (store instanceof S3BlobStore s3) {
    s3.putWithStorageClass(key(o), pdf(o), "GLACIER");
  } else {
    store.put(key(o), pdf(o));
  }
  cloud.queue().publish(done(o));
}`,
      options: [
        'Nothing; pattern matching is modern Java',
        'The client checks a concrete product type, so cloud knowledge is back in the service',
        'The queue should be created before the store',
        'It should use a Builder for the put call',
      ],
      answer: 1,
      why: "The whole point was that the service never names a cloud. Add the need to the product interface instead, like `put(key, bytes, Tier.COLD)`. Each product maps the tier to its own feature, such as an S3 storage class or a GCS archive class.",
    },
  ],
  lookalike: [
    {
      id: 'dpl-abstract-factory-l1',
      q: "Prod stores files in S3 and dev stores them on local disk. Nothing else changes between environments. What is the simplest good design?",
      options: [
        'An Abstract Factory with one `blobStore()` method',
        'A `BlobStore` interface with two `@Profile` beans, injected directly',
        'A Builder for `BlobStore`',
        'A Singleton that reads the environment',
      ],
      answer: 1,
      why: "There is one product, not a family. Plain dependency injection of an interface already swaps it per profile. A factory with one method adds a class and a call for no gain.",
    },
    {
      id: 'dpl-abstract-factory-l2',
      q: "Reports render as PDF or HTML. Each format needs a matching header, table and chart renderer. A PDF table with an HTML chart breaks the file. Which pattern fits?",
      options: ['Factory Method', 'Abstract Factory', 'Builder', 'Decorator'],
      answer: 1,
      why: "Several related products must always come from the same family. That is Abstract Factory: a `PdfRenderers` and an `HtmlRenderers` factory. Factory Method would vary only one product per subclass.",
    },
  ],
  mistakes: [
    "Creating heavy clients on every factory call instead of once per factory.",
    "Checking `instanceof` on a product, which brings the family `if` back into the client.",
    "Building an abstract factory for a single product. Plain DI of an interface is enough.",
    "Letting each product read its own config, so the region or credentials can differ inside one family.",
  ],
  interview: [
    {
      q: 'What is cheap and what is expensive to change with Abstract Factory?',
      a: "Adding a new family is cheap: write one new concrete factory, like `AzureCloudFactory`. Adding a new product kind is expensive: the interface gets a new method, and every factory must implement it. So use it when families change more often than product kinds. Say this out loud in an interview.",
      followUps: ['How would you add a secrets client?', 'Can a default method on the interface soften the cost?'],
      seniorSignal: "Names the two change axes and picks the pattern based on which axis is expected to move.",
    },
    {
      q: 'How do you implement this idea in a Spring Boot app?',
      a: "Put each family in its own `@Configuration` or `@Component` class guarded by `@Profile` or `@ConditionalOnProperty`. Only one family's beans exist at runtime. Services inject the interfaces, either the factory or the products directly. Tests use a test configuration that provides in-memory fakes. Spring Boot auto-configuration works the same way for databases and caches.",
      followUps: ['Profiles or `@ConditionalOnProperty`: which would you use?', 'How do you fail fast if no profile is set?'],
      seniorSignal: "Recognizes that the container often is the factory, and keeps the family choice in one place, checked at startup.",
    },
    {
      q: 'Give a JDK example of Abstract Factory.',
      a: "A JDBC `Connection` creates a family of driver objects: `createStatement()`, `prepareStatement()`, `createBlob()`. A Postgres connection only ever gives you Postgres statements. `DocumentBuilderFactory.newInstance()` in JAXP picks an XML provider, and everything it creates comes from that provider.",
      followUps: ['Is `DataSource` a factory too?', 'Why can a Postgres statement not run on a MySQL connection?'],
      seniorSignal: "Gives accurate library examples and explains why the products must match.",
    },
  ],
};
export default lab;
