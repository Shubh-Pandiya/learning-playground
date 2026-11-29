import type { PatternLab } from '../../types';

const lab: PatternLab = {
  id: 'composite',
  plain:
    "Some data is a tree. A promotion rule can be one simple check, or a group of checks that holds other groups. You want to ask any node the same question, without caring if it is one check or a whole group.",
  analogy: {
    title: 'Folders and files',
    text: "Ask your laptop for the size of a file and you get a number. Ask for the size of a folder and you also get a number. The folder just adds up the sizes of everything inside it, including other folders. You never write different code for the two.",
  },
  terms: [
    { term: 'Component', means: "The one interface that both single items and groups implement, such as `PromoRule`." },
    { term: 'Leaf', means: "A single item with no children. It does the real work, such as checking the cart total." },
    { term: 'Composite', means: "A group that holds children of the component type and combines their answers." },
    { term: 'Uniform treatment', means: "The caller uses a leaf and a group in exactly the same way, through the component." },
  ],
  before: {
    title: 'PromotionService that walks the rule tree by hand',
    code: `public class PromotionService {
  private final PromoRepository promos;

  public List<Promo> eligible(Cart cart) {
    return promos.findActive().stream()
        .filter(p -> check(p.rule(), cart))
        .toList();
  }

  private boolean check(Object rule, Cart cart) {
    if (rule instanceof MinCartValueRule r) {
      return cart.total().compareTo(r.min()) >= 0;
    } else if (rule instanceof CategoryRule r) {
      return cart.hasCategory(r.category());
    } else if (rule instanceof AllOfRule g) {
      for (Object child : g.children()) {
        if (!check(child, cart)) return false;
      }
      return true;
    } else if (rule instanceof AnyOfRule g) {
      for (Object child : g.children()) {
        if (check(child, cart)) return true;
      }
      return false;
    }
    throw new IllegalStateException("unknown rule " + rule);
  }
}`,
    smells: [
      { line: 10, text: 'Rules are plain Object: no shared type, no compiler help' },
      { line: 11, text: 'An instanceof chain: a new rule type means editing this service' },
      { line: 16, text: 'Group recursion lives here and gets copied into every other caller' },
      { line: 26, text: 'A forgotten rule type fails only at runtime' },
    ],
  },
  after: {
    title: 'Leaves and groups share PromoRule',
    code: `public interface PromoRule {
  boolean matches(Cart cart);
}

record MinCartValueRule(Money min) implements PromoRule {
  public boolean matches(Cart cart) { return cart.total().compareTo(min) >= 0; }
}

record CategoryRule(Category category) implements PromoRule {
  public boolean matches(Cart cart) { return cart.hasCategory(category); }
}

record AllOfRule(List<PromoRule> children) implements PromoRule {
  AllOfRule { children = List.copyOf(children); }
  public boolean matches(Cart cart) {
    return children.stream().allMatch(r -> r.matches(cart));
  }
}

record AnyOfRule(List<PromoRule> children) implements PromoRule {
  AnyOfRule { children = List.copyOf(children); }
  public boolean matches(Cart cart) {
    return children.stream().anyMatch(r -> r.matches(cart));
  }
}

class FestivePromo {
  // cart >= 500 AND (electronics OR books)
  static final PromoRule RULE = new AllOfRule(List.of(
      new MinCartValueRule(Money.of(500)),
      new AnyOfRule(List.of(new CategoryRule(ELECTRONICS), new CategoryRule(BOOKS)))));
}

@Service
public class PromotionService {
  private final PromoRepository promos;
  PromotionService(PromoRepository promos) { this.promos = promos; }

  public List<Promo> eligible(Cart cart) {
    return promos.findActive().stream()
        .filter(p -> p.rule().matches(cart))
        .toList();
  }
}`,
    added: [1, 2, 3, 5, 6, 9, 10, 13, 14, 15, 16, 20, 21, 22, 23, 29, 30, 31, 41],
    notes: [
      { line: 2, text: 'The one question every node, leaf or group, can answer' },
      { line: 14, text: 'Children are copied into an immutable list: safe to share across threads' },
      { line: 16, text: 'A group asks its children the same question. A child may be a group too' },
      { line: 31, text: 'A group inside a group: any depth works with no extra code' },
      { line: 41, text: 'The service makes one call on the root. It never sees the tree shape' },
    ],
  },
  changes: [
    "Every rule now implements `PromoRule`, so the service makes one call: `rule.matches(cart)`.",
    "The recursion moved into the groups. Each group only knows how to combine its own children.",
    "A new rule type, like `FirstOrderRule`, is one new record. `PromotionService` does not change.",
    "The cost: one class per rule kind, and a cyclic tree would recurse forever, so guard it when trees come from a database.",
  ],
  seq: {
    title: 'eligible(cart) on "cart >= 500 AND (electronics OR books)"',
    actors: [
      { id: 'svc', label: ':PromotionService' },
      { id: 'all', label: ':AllOfRule' },
      { id: 'min', label: ':MinCartValueRule' },
      { id: 'any', label: ':AnyOfRule' },
      { id: 'cat', label: ':CategoryRule' },
    ],
    steps: [
      { from: 'svc', to: 'all', call: 'matches(cart)', say: 'The service asks the root rule one question. It does not know the root is a group.', line: 41 },
      { from: 'all', to: 'min', call: 'matches(cart)', say: 'The AND group asks its first child, a simple total check.', line: 16 },
      { from: 'min', to: 'all', call: 'true', ret: true, say: 'The cart total is at least 500.', line: 6 },
      { from: 'all', to: 'any', call: 'matches(cart)', say: 'The AND group asks its second child the same question. This child is a group too.', line: 16 },
      { from: 'any', to: 'cat', call: 'matches(cart)', say: 'The OR group asks its first child: is there an electronics item?', line: 23 },
      { from: 'cat', to: 'any', call: 'true', ret: true, say: 'Yes, so the OR group stops early. It skips the books check.', line: 10 },
      { from: 'any', to: 'all', call: 'true', ret: true, say: 'The OR group answers true to its parent.', line: 23 },
      { from: 'all', to: 'svc', call: 'true', ret: true, say: 'Both children passed, so the promotion applies.', line: 16 },
    ],
  },
  complete: {
    prompt: "Two boxes are hidden. Drag in the names that let the service treat one check and a group of checks the same way.",
    hide: ['component', 'all'],
    decoys: ['RuleEvaluator', 'AbstractLeafRule', 'RuleTypeSwitch'],
    why: "The service talks only to the shared interface `PromoRule`. `AllOfRule` both **implements** `PromoRule` and **holds** a list of `PromoRule`. That double link is the whole pattern. An evaluator or type switch would bring back the `instanceof` chain.",
  },
  misuse: [
    {
      id: 'dpl-composite-m1',
      q: 'This is presented as a Composite. What is wrong with it?',
      code: `record AllOfRule(List<PromoRule> children) implements PromoRule {
  public boolean matches(Cart cart) {
    for (PromoRule r : children) {
      boolean ok;
      if (r instanceof AllOfRule g) ok = g.matches(cart);
      else if (r instanceof MinCartValueRule m) ok = cart.total().compareTo(m.min()) >= 0;
      else if (r instanceof CategoryRule c) ok = cart.hasCategory(c.category());
      else throw new IllegalStateException("unknown " + r);
      if (!ok) return false;
    }
    return true;
  }
}`,
      options: [
        'Nothing; it holds a list of PromoRule',
        'The group inspects concrete child types, so every new rule edits the group; it should just call `r.matches(cart)` on each child',
        'Records cannot implement interfaces',
        'It should use a Set instead of a List',
      ],
      answer: 1,
      why: "Holding children is not enough. The point is that the group trusts the shared interface. Here the type switch just moved from the service into the group, and `AnyOfRule` children would even throw. Records can implement interfaces, and order may matter, so List is fine.",
    },
    {
      id: 'dpl-composite-m2',
      q: "Permission groups are loaded from a `group_members` table. Calling `admins.permissions()` crashes the pod with `StackOverflowError`. Why?",
      code: `interface Grantee { Set<String> permissions(); }

record Role(Set<String> perms) implements Grantee {
  public Set<String> permissions() { return perms; }
}

class Group implements Grantee {
  final List<Grantee> members = new ArrayList<>();
  public Set<String> permissions() {
    Set<String> all = new HashSet<>();
    for (Grantee m : members) all.addAll(m.permissions());
    return all;
  }
}
// DB rows: admins -> ops, ops -> admins`,
      options: [
        '`HashSet` is not thread-safe',
        'The data has a cycle: admins contains ops, which contains admins, so the recursion never ends; reject cyclic memberships on save or track visited groups',
        'Too many permissions to fit in memory',
        'A record cannot sit next to a class in the same list',
      ],
      answer: 1,
      why: "Composite assumes a tree. Data from a database can form a loop, and naive recursion follows it forever. The `HashSet` is a local variable here, so thread safety is not the issue. Validate on write and keep a visited set or depth limit on read.",
    },
  ],
  lookalike: [
    {
      id: 'dpl-composite-l1',
      q: "`CachedRule` holds exactly one `PromoRule`, implements `PromoRule` itself, and remembers the answer per cart id. Which pattern is this?",
      options: ['Composite', 'Decorator', 'Chain of Responsibility', 'Proxy to a remote service'],
      answer: 1,
      why: "It shares the interface, like a composite, but it wraps **one** child to add behavior (caching). That is Decorator. A composite holds **many** children and combines their answers.",
    },
    {
      id: 'dpl-composite-l2',
      q: "A checkout runs three fixed checks: stock, address and fraud. All must pass. They never nest, and the list is set in code. What should you build?",
      options: [
        'A Composite with an AllOfRule root',
        'A plain `List<CheckoutCheck>` and `allMatch`',
        'A Decorator around each check',
        'An Observer per check',
      ],
      answer: 1,
      why: "Composite earns its place when groups can contain groups. With a flat, fixed list, a loop over the list is simpler and just as clear. Add the composite later if nested groups appear.",
    },
  ],
  mistakes: [
    "Putting `add()` on the shared interface, so leaves must throw `UnsupportedOperationException`.",
    "Checking `instanceof` inside the group instead of calling the shared method on each child.",
    "Loading trees from a database without guarding against cycles or very deep nesting.",
    "Using a composite for a flat list that never nests.",
  ],
  interview: [
    {
      q: 'Product managers create promo rules in an admin UI. How do you store and load the rule tree?',
      a: "Store each rule as JSON with a type field, for example `{\"type\":\"allOf\",\"children\":[...]}`. Jackson can map it back with `@JsonTypeInfo` and `@JsonSubTypes` on `PromoRule`, so each node becomes the right record. Validate on save: known types only, a maximum depth, and no cycles. Build the tree once when the promo is loaded and cache it. Rules are immutable records, so many threads can share one tree.",
      followUps: ['How do you version the JSON format when a new rule type is added?', 'Why validate on save and not only on read?', 'Where would you cache the parsed trees?'],
      seniorSignal: "Treats the tree as data with a schema: type discriminator, write-time validation, depth limits and immutable shared instances.",
    },
    {
      q: 'Users belong to groups, and groups can contain groups. How do you check a permission fast?',
      a: "A Composite gives correct answers: a group's permissions are the union of its members. But walking the tree on every request is slow for deep groups. Flatten it: compute each user's effective permission set and cache it. Invalidate the cache when a membership changes. In the database, a closure table or a recursive CTE can flatten the hierarchy too.",
      followUps: ['How do you invalidate the cache when a nested group changes?', 'How do you stop a cycle at write time?', 'Would you flatten in the database or in the app?'],
      seniorSignal: "Separates the model (Composite) from the read path (a flattened, cached view) and talks about invalidation and cycles.",
    },
    {
      q: 'Composite and Decorator look alike. How do you tell them apart?',
      a: "Both implement the same interface as the things they hold. A decorator wraps exactly one object and adds behavior before or after it. A composite holds many children and combines their results. Ask: how many children, and is the goal adding behavior or summing a tree?",
      followUps: ['Can a decorator wrap a composite?', 'Is Spring `CompositeCacheManager` a composite or a decorator?'],
      seniorSignal: "Gives the one-child vs many-children test and notes the two can be combined, such as a caching decorator around a rule group.",
    },
    {
      q: 'The UI now needs to explain why a promo did not apply. How do you add that?',
      a: "Add an `explain(cart)` method to `PromoRule` that returns a small result tree: which rule failed and why. Groups build their result from their children's results, just like `matches`. If many new operations keep arriving, each one touches every rule class. Then a sealed interface with a pattern-matching `switch` (Java 21) or a Visitor keeps those operations in one place.",
      followUps: ['What does a sealed interface give you here?', 'When is Visitor worth its complexity?', 'How would you test explain() on deep trees?'],
      seniorSignal: "Sees the tradeoff: Composite makes new node types cheap but new operations expensive, and names the tool for the other direction.",
    },
  ],
};
export default lab;
