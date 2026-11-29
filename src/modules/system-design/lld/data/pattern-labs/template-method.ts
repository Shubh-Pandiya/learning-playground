import type { PatternLab } from '../../types';

const lab: PatternLab = {
  id: 'template-method',
  plain:
    "Several jobs follow the same steps in the same order, and only one or two steps differ. Write the fixed steps once in a base class. Each subclass fills in only the steps that differ, and cannot change the order.",
  analogy: {
    title: 'A burger franchise',
    text: "Head office fixes how every burger is made: toast the bun, add the patty, add toppings, wrap it, check it. Each outlet may only choose its local toppings. No outlet can skip the check or wrap before cooking, because the steps are not theirs to change.",
  },
  terms: [
    { term: 'Template method', means: "The base-class method that runs the fixed steps in order. It is `final`, so subclasses cannot change it." },
    { term: 'Abstract step', means: "A step with no body in the base class. Every subclass must write it, such as `parse`." },
    { term: 'Hook', means: "A step with a sensible default that a subclass may override if it wants, such as `validate`." },
    { term: 'Hollywood principle', means: "Don't call us, we'll call you. The base class calls the subclass steps, not the other way round." },
  ],
  before: {
    title: 'Two bank importers, copied and drifting',
    code: `@Component
@RequiredArgsConstructor
public class CsvBankImporter {
  private final TxnRepository repo;

  public Summary run(Source src) throws IOException {
    List<Row> rows;
    try (InputStream in = src.open()) { rows = CsvRows.read(in); }
    List<Txn> batch = new ArrayList<>();
    int skipped = 0;
    for (Row r : rows) {
      if (r.amount() == null) { skipped++; continue; }
      batch.add(new Txn(r.get("ref"), r.amount(), r.date()));
      if (batch.size() == 500) { repo.saveAll(batch); batch.clear(); }
    }
    repo.saveAll(batch);
    return new Summary(src.name(), rows.size(), skipped);
  }
}

// XmlBankImporter is the same 19 lines, copied and edited by another dev:
//  - parses with XmlRows and uses a batch size of 1000
//  - skips reversals but forgets the null-amount check
//  - has no final saveAll, so the last partial batch is never saved`,
    smells: [
      { line: 6, text: 'The whole sequence is written inside each importer' },
      { line: 14, text: 'Batching rules are copied; a fix must be made in every copy' },
      { line: 23, text: 'Validation drifted between copies' },
      { line: 24, text: 'One copy lost the final save: silent data loss' },
    ],
  },
  after: {
    title: 'SettlementImporter fixes the steps; banks fill in parse and map',
    code: `public abstract class SettlementImporter {
  private final TxnRepository repo;
  protected SettlementImporter(TxnRepository repo) { this.repo = repo; }
  public final Summary run(Source src) throws IOException {
    List<Row> rows;
    try (InputStream in = src.open()) { rows = parse(in); }
    List<Txn> batch = new ArrayList<>();
    int skipped = 0;
    for (Row r : rows) {
      if (!validate(r)) { skipped++; continue; }
      batch.add(map(r));
      if (batch.size() == 500) { repo.saveAll(batch); batch.clear(); }
    }
    if (!batch.isEmpty()) repo.saveAll(batch);
    return new Summary(src.name(), rows.size(), skipped);
  }
  protected abstract List<Row> parse(InputStream in) throws IOException;
  protected abstract Txn map(Row r);
  protected boolean validate(Row r) { return r.amount() != null; }
}

@Component
class CsvBankImporter extends SettlementImporter {
  CsvBankImporter(TxnRepository repo) { super(repo); }
  protected List<Row> parse(InputStream in) throws IOException { return CsvRows.read(in); }
  protected Txn map(Row r) { return new Txn(r.get("ref"), r.amount(), r.date()); }
}

@Component
class XmlBankImporter extends SettlementImporter {
  XmlBankImporter(TxnRepository repo) { super(repo); }
  protected List<Row> parse(InputStream in) throws IOException { return XmlRows.read(in); }
  protected Txn map(Row r) { return new Txn(r.get("utr"), r.amount(), r.valueDate()); }
  @Override protected boolean validate(Row r) { return super.validate(r) && !r.isReversal(); }
}
@Component @RequiredArgsConstructor
class ImportJob {
  private final CsvBankImporter hdfc;
  private final XmlBankImporter icici;
  @Scheduled(cron = "0 0 2 * * *")
  void runNightly() throws IOException {
    hdfc.run(Source.sftp("hdfc/settlement.csv"));
    icici.run(Source.sftp("icici/settlement.xml"));
  }
}`,
    added: [1, 3, 4, 6, 10, 11, 14, 17, 18, 19, 23, 24, 25, 26, 30, 31, 32, 33, 34, 42, 43],
    notes: [
      { line: 4, text: 'final: no subclass can reorder, skip or replace the steps' },
      { line: 6, text: 'The base class calls the subclass step; the stream is always closed' },
      { line: 14, text: 'The last partial batch is saved once, here, for every bank' },
      { line: 19, text: 'A hook: a safe default that subclasses may extend' },
      { line: 34, text: 'XML adds a rule but keeps the base check by calling super' },
    ],
  },
  changes: [
    "The sequence, batching and summary now live in one `final` method in `SettlementImporter`.",
    "Each bank writes only `parse` and `map`, about two lines each.",
    "A batching fix is made once and every importer gets it. The lost-last-batch bug cannot come back.",
    "The cost: subclasses are tied to the base class. If steps start to vary on two axes, pass them in as objects instead.",
  ],
  seq: {
    title: 'The nightly XML import',
    actors: [
      { id: 'job', label: ':ImportJob' },
      { id: 'imp', label: ':XmlBankImporter' },
      { id: 'repo', label: ':TxnRepository' },
    ],
    steps: [
      { from: 'job', to: 'imp', call: 'run(src)', say: 'At 2 am the job calls run(). That method is written in the base class.', line: 43 },
      { from: 'imp', to: 'imp', call: 'parse(in)', say: 'The fixed run() asks the subclass to read the XML file.', line: 6 },
      { from: 'imp', to: 'imp', call: 'validate(r)', say: 'For each row it calls the validate hook. The XML version also skips reversals.', line: 10 },
      { from: 'imp', to: 'imp', call: 'map(r)', say: 'The subclass turns the row into a Txn.', line: 11 },
      { from: 'imp', to: 'repo', call: 'saveAll(batch)', say: 'Every 500 rows the base class saves a batch. No subclass can change that.', line: 12 },
      { from: 'imp', to: 'repo', call: 'saveAll(rest)', say: 'The last partial batch is always saved too.', line: 14 },
      { from: 'imp', to: 'job', call: 'Summary', ret: true, say: 'A summary goes back, built the same way for every bank.', line: 15 },
    ],
  },
  complete: {
    prompt: "Two boxes are hidden. Drag in the names that keep the import steps in one place while each bank fills in its own parsing.",
    hide: ['abstract', 'csv'],
    decoys: ['ImporterUtils', 'CsvXmlImporter', 'ImportStepSwitch'],
    why: "The **abstract** class `SettlementImporter` owns the `final` run() and the shared steps. `CsvBankImporter` **extends** it and writes only `parse` and `map`. A utils class would let each importer call steps in its own order again.",
  },
  misuse: [
    {
      id: 'dpl-template-method-m1',
      q: "`new CsvExporter()` throws `NullPointerException` on the first line of `headerLine()`. Why?",
      code: `public abstract class ReportExporter {
  private final String header;
  protected ReportExporter() {
    this.header = headerLine(); // calls a subclass step
  }
  protected abstract String headerLine();
}

class CsvExporter extends ReportExporter {
  private final List<String> columns = List.of("id", "amount", "date");
  protected String headerLine() { return String.join(",", columns); }
}`,
      options: [
        '`List.of` returns null for three items',
        'The base constructor runs before the subclass fields are set, so `columns` is still null; never call overridable steps from a constructor',
        'Abstract classes cannot have constructors',
        '`final` fields cannot be set in a constructor',
      ],
      answer: 1,
      why: "Java runs the superclass constructor first. At that moment the subclass field initializers have not run yet. Call the template method later, from a normal method, or compute the header lazily.",
    },
    {
      id: 'dpl-template-method-m2',
      q: "A new importer overrides the hook. The nightly job now fails with `NullPointerException` in `map()` for rows without an amount. Why?",
      code: `@Component
class UpiSettlementImporter extends SettlementImporter {
  UpiSettlementImporter(TxnRepository repo) { super(repo); }
  @Override protected boolean validate(Row r) {
    return !r.isReversal();
  }
  // parse and map omitted
}`,
      options: [
        'Hooks cannot be overridden',
        'The override replaced the base null-amount check instead of adding to it; call `super.validate(r)`, or keep the base check outside the hook',
        'The template method must not be final',
        'Spring cannot create subclasses of abstract classes',
      ],
      answer: 1,
      why: "Overriding a hook removes the default unless you call `super`. If a check must always run, put it in the final template method and offer a separate hook such as `extraChecks(r)` for additions.",
    },
  ],
  lookalike: [
    {
      id: 'dpl-template-method-l1',
      q: "Your service runs 30 different SQL queries. Opening the connection, translating exceptions and cleanup are always the same. Only turning a row into an object differs. What is the best fit?",
      options: [
        'One subclass per query, overriding a mapRow step',
        'One template class that takes the varying step as a callback, like `jdbcTemplate.query(sql, rowMapper)`',
        'Observer',
        'Chain of Responsibility',
      ],
      answer: 1,
      why: "When only one small step varies, passing it in as a lambda beats 30 subclasses. Spring `JdbcTemplate` does exactly this: a fixed skeleton with a `RowMapper` callback. It is still a template, but built with composition.",
    },
    {
      id: 'dpl-template-method-l2',
      q: "You extend `HttpServlet` and override only `doGet`. The container calls `service()`, which picks `doGet` or `doPost` by HTTP method. Which pattern is `service()` using?",
      options: ['Template Method', 'Strategy', 'Chain of Responsibility', 'Command'],
      answer: 0,
      why: "The base class owns the flow in `service()` and calls steps that subclasses override. That is Template Method. No strategy object is passed in; the variation comes from subclassing.",
    },
  ],
  mistakes: [
    "Leaving the template method non-final, so one subclass eventually skips a step.",
    "Overriding a hook without calling `super`, which silently drops the base check.",
    "Calling overridable steps from the base constructor.",
    "Building a deep subclass tree when steps vary on two axes. Pass the steps in as objects instead.",
  ],
  interview: [
    {
      q: 'Template Method with subclasses, or a template with callbacks like JdbcTemplate: how do you choose?',
      a: "Both fix the skeleton and vary some steps. Subclassing fits when several steps vary together and belong to one variant, like a bank importer. Callbacks fit when one small step varies per call, like mapping a row. Callbacks also avoid tying classes to a base class. If variation grows on two axes, inject the steps as strategies and keep the skeleton in one class.",
      followUps: ['Why did Spring choose callbacks for JdbcTemplate?', 'How would you refactor from subclasses to callbacks?', 'What is the fragile base class problem?'],
      seniorSignal: "Chooses by how many steps vary and on how many axes, and names composition as the escape hatch.",
    },
    {
      q: 'You add @Transactional to the final run() method. What happens in Spring?',
      a: "Spring uses a CGLIB subclass proxy for classes without an interface. A proxy cannot override a `final` method, so no transaction starts. Worse, the call runs on the proxy object itself, whose fields were never injected, so `repo` is null. Put the transaction elsewhere, for example on `saveAll`, or use `TransactionTemplate` inside run().",
      followUps: ['Why does self-invocation also skip @Transactional?', 'Would a transaction per batch or per file be better here?'],
      seniorSignal: "Knows how Spring proxies interact with `final` and self-calls, and picks the transaction boundary on purpose.",
    },
    {
      q: 'How do you test a template method design?',
      a: "Test the skeleton once with a tiny test subclass that returns fixed rows. Assert the batching, the skipped count and the final save. Then test each real subclass's `parse` and `map` alone with sample files. You do not need to retest batching per bank, because they cannot change it.",
      followUps: ['How do you test that the last partial batch is saved?', 'Would you mock the repository or use Testcontainers?'],
      seniorSignal: "Tests the invariant flow once and the variant steps in isolation, which is the payoff of the pattern.",
    },
  ],
};
export default lab;
