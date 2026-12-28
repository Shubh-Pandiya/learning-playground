import type { BasicLesson } from './types';

/**
 * Unit 14: what changed with Java 25 (LTS, Sept 2025), Spring Framework 7 and Spring Boot 4.0 (Nov 2025).
 * Facts checked against openjdk.org JEPs, docs.spring.io reference docs, the Spring Boot 4.0 and
 * Spring Framework 7.0 release notes / migration guide, and the Jackson 3.0 release notes.
 */
export const WHATS_NEW_UNIT = '14. Java 25 and Spring Boot 4: what changed';
const UNIT = WHATS_NEW_UNIT;

/** Official sources for unit 14, shown on the Basics page. */
export const WHATS_NEW_SOURCES: { title: string; url: string }[] = [
  { title: 'OpenJDK: JDK 25 (GA 16 Sep 2025)', url: 'https://openjdk.org/projects/jdk/25/' },
  { title: 'JEP 506: Scoped Values (final)', url: 'https://openjdk.org/jeps/506' },
  { title: 'JEP 505: Structured Concurrency (fifth preview)', url: 'https://openjdk.org/jeps/505' },
  { title: 'Spring Boot 4.0.0 available now', url: 'https://spring.io/blog/2025/11/20/spring-boot-4-0-0-available-now' },
  { title: 'Spring Boot 4.0 migration guide', url: 'https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide' },
  { title: 'Spring Framework 7.0 release notes', url: 'https://github.com/spring-projects/spring-framework/wiki/Spring-Framework-7.0-Release-Notes' },
  { title: 'Spring Framework: REST clients', url: 'https://docs.spring.io/spring-framework/reference/integration/rest-clients.html' },
  { title: 'Spring Framework: API versioning', url: 'https://docs.spring.io/spring-framework/reference/web/webmvc-versioning.html' },
  { title: 'Spring Framework: resilience features', url: 'https://docs.spring.io/spring-framework/reference/core/resilience.html' },
  { title: 'Spring Security: preparing for 7.0 (configuration)', url: 'https://docs.spring.io/spring-security/reference/6.5/migration-7/configuration.html' },
  { title: 'Jackson 3.0 release notes', url: 'https://github.com/FasterXML/jackson/wiki/Jackson-Release-3.0' },
  { title: 'Null-safe applications with Spring Boot 4 (JSpecify)', url: 'https://spring.io/blog/2025/11/12/null-safe-applications-with-spring-boot-4' },
];

export const WHATS_NEW: BasicLesson[] = [
  {
    id: 'java25-scoped-structured', track: 'Java', unit: UNIT, title: 'Java 25: ScopedValue and StructuredTaskScope',
    summary: 'ScopedValue is final in Java 25 and replaces many ThreadLocal uses; StructuredTaskScope is still a preview API.',
    why: 'Virtual threads made it cheap to run thousands of tasks. Two old tools did not fit well. ThreadLocal is mutable and leaks when you forget remove(). A bare executor lets forked subtasks outlive the request that started them.',
    explain: [
      'Java 25 shipped on 16 September 2025. Most vendors treat it as a long-term support (LTS) release. It is the first LTS after Java 21, so many teams will jump straight from 21 to 25.',
      'ScopedValue became a final API in Java 25 (JEP 506). You bind a value for one block of code with ScopedValue.where(KEY, value).run(...). Code called inside that block reads it with KEY.get().',
      'The binding is read-only and ends when the block ends. Nothing needs to be cleaned up, so a pooled thread cannot leak the last user to the next request. Reading an unbound value throws NoSuchElementException.',
      'StructuredTaskScope is still a preview in Java 25 (JEP 505, fifth preview). You need --enable-preview to compile and run it. Java 26 has a sixth preview, so the API may still change.',
      'The idea is simple. You open a scope, fork subtasks, then join. If one subtask fails, the others are cancelled. When the scope closes, no subtask is still running, so nothing leaks.',
      'The two tools work together. Scoped value bindings are captured when you open a StructuredTaskScope. Every forked subtask sees the same values, with no copying code.',
      'Migration gotcha: the Java 21 preview used classes like ShutdownOnFailure. In Java 25 you call StructuredTaskScope.open() instead. Old preview code will not compile, so treat preview APIs as experiments.',
    ],
    terms: [
      ['ScopedValue', 'A read-only value bound for one block of code and visible to everything that block calls.'],
      ['ThreadLocal', 'The older per-thread variable; mutable and must be removed by hand.'],
      ['Structured concurrency', 'Subtasks live inside a scope and cannot outlive it.'],
      ['Preview feature', 'A finished design that is not final yet; needs --enable-preview and may change.'],
      ['LTS', 'Long-term support: a release vendors patch for years.'],
    ],
    analogy: 'A ScopedValue is a visitor badge given at the front desk for one meeting. Everyone in the meeting can read it, nobody can rewrite it, and it is taken back at the door. StructuredTaskScope is a team lead who sends three helpers out and will not leave until each one is back or called off.',
    scenes: [
      { line: 6, title: 'Bind the value', caption: 'where(...).run(...) binds USER to "ana" only for the lambda. Outside it, USER is unbound.', zones: [
        { label: 'Request thread', boxes: [{ id: 'bind', text: 'USER = "ana" (read-only)', tone: 'new', to: 'blk' }] },
        { label: 'Bound block', boxes: [{ id: 'blk', text: 'run(() -> loadPage())', tone: 'active' }] },
      ] },
      { line: 10, title: 'Open a scope and fork', caption: 'Each fork starts a subtask, by default on a new virtual thread. The scope captured the USER binding when it opened.', zones: [
        { label: 'Scope', boxes: [{ id: 's', text: 'StructuredTaskScope.open()', tone: 'active', to: 'a' }] },
        { label: 'Subtasks', boxes: [{ id: 'a', text: 'fork: profile() sees USER', tone: 'new' }, { id: 'b', text: 'fork: orders() sees USER', tone: 'new' }] },
      ] },
      { line: 13, title: 'Join waits for all', caption: 'join() waits. If one subtask fails, the default policy cancels the other and join throws.', zones: [
        { label: 'Subtasks', boxes: [{ id: 'a', text: 'profile: done', tone: 'new' }, { id: 'b', text: 'orders: failed', tone: 'gone' }] },
        { label: 'Scope', boxes: [{ id: 'j', text: 'join() throws, others cancelled', tone: 'active' }] },
      ] },
      { line: 15, title: 'Scope closes', caption: 'try-with-resources closes the scope. No subtask outlives it, and the USER binding ends with the block.', zones: [
        { label: 'After', boxes: [{ id: 'c', text: 'scope closed, no stray threads', tone: 'new' }, { id: 'u', text: 'USER unbound again', tone: 'muted' }] },
      ] },
    ],
    code: `// Java 25. StructuredTaskScope is a preview API: javac/java --enable-preview
static final ScopedValue<String> USER = ScopedValue.newInstance();

void handle(Request req) {
    // final API in Java 25: bound only inside this lambda
    ScopedValue.where(USER, req.user()).run(this::loadPage);
}

Page loadPage() throws InterruptedException {
    try (var scope = StructuredTaskScope.open()) {    // default: fail if any subtask fails
        Subtask<Profile> profile = scope.fork(() -> profiles.find(USER.get()));
        Subtask<List<Order>> orders = scope.fork(() -> orderRepo.recent(USER.get()));
        scope.join();                                  // waits; throws if one failed
        return new Page(profile.get(), orders.get());
    }                                                  // close: no subtask outlives this
}`,
    codeKind: 'excerpt',
    mistakes: [
      ['Calling ScopedValue a preview API in Java 25.', 'ScopedValue is final in Java 25 (JEP 506). Only StructuredTaskScope is still a preview.'],
      ['Copying Java 21 StructuredTaskScope.ShutdownOnFailure code into Java 25.', 'Use StructuredTaskScope.open() and a Joiner. Preview APIs change between releases.'],
      ['Shipping preview APIs in a library without a plan.', 'Preview code needs --enable-preview everywhere it runs. Keep it behind a small internal wrapper.'],
      ['Replacing a ThreadLocal that callees must update with a ScopedValue.', 'ScopedValue is read-only. Rebind a new value for a nested block, or keep explicit state.'],
    ],
    quiz: [
      { prompt: 'Predict: in Java 25, which of these needs --enable-preview?', options: ['StructuredTaskScope', 'ScopedValue.newInstance()', 'Thread.ofVirtual()'], answer: 0, why: 'StructuredTaskScope is the fifth preview in Java 25. ScopedValue became final in 25, and virtual threads have been final since 21.' },
      { prompt: 'Predict: a forked subtask calls USER.get(). The scope was opened inside a where(USER, "ana") block. What does it read?', options: ['"ana", because the scope captured it', 'It throws, since threads do not share it', 'null, because it is a new thread'], answer: 0, why: 'Scoped value bindings are captured when the scope opens and are inherited by every forked subtask.' },
      { prompt: 'Why is ScopedValue safer than ThreadLocal on pooled threads?', options: ['Its binding ends with the block, so nothing leaks', 'It stores the value in the heap, not the stack', 'It makes every value immutable by deep copy'], answer: 0, why: 'A ThreadLocal stays set until remove() is called. A scoped binding ends when the run block returns, so the next task never sees it.' },
      { prompt: 'With the default StructuredTaskScope.open(), one of two subtasks throws. What happens?', options: ['The other is cancelled and join() throws', 'The other keeps running in the background', 'join() returns and the error is ignored'], answer: 0, why: 'The default joiner fails the whole scope when any subtask fails, cancels the rest, and join throws.' },
    ],
    deep: ['executors', 'jmm'],
  },
  {
    id: 'boot4-http-clients', track: 'Spring', unit: UNIT, title: 'Calling and versioning HTTP APIs: RestClient, HTTP Service Clients, API versions',
    summary: 'Use RestClient or a declared @HttpExchange interface to call APIs, and let Spring Framework 7 route requests by API version.',
    why: 'RestTemplate was the default HTTP client for years, but its many overloads are hard to read. Teams also hand-built the same client beans again and again. API versions were routed with custom code too. Spring Framework 7 and Boot 4 give a standard answer for each.',
    explain: [
      'RestClient arrived in Spring Framework 6.1. It is a fluent, synchronous client: get(), uri(...), retrieve(), then body(Type.class). Once built, it is thread-safe, so share one per remote service.',
      'RestTemplate still works, but the Framework 7 docs now mark it as deprecated and point to RestClient. Spring plans to add the @Deprecated annotation in 7.1. New code should start with RestClient.',
      'An HTTP Service Client is a Java interface whose methods carry @GetExchange or @PostExchange. Spring generates the implementation. You declare what to call, not how to send it.',
      'Framework 7 adds @ImportHttpServices to register many such interfaces as a group. Boot 4 auto-configures them. Set spring.http.serviceclient.<group>.base-url and inject the interface like any bean.',
      'API versioning is new in Spring Framework 7. You choose where the version comes from: a header, a query parameter, a media type parameter, or the path. In Boot 4, a property like spring.mvc.apiversion.use.header turns it on.',
      'Then you add version to a mapping, like @GetMapping(version = "1.1"). A version such as "1.2+" means 1.2 and later. Spring picks the highest matching version. An unsupported version gets a 400 response.',
      'Migration gotcha: once versioning is on, a request without a version is rejected with 400 by default. Set a default version, or make the version optional, before old clients hit the new build.',
    ],
    terms: [
      ['RestClient', 'Fluent synchronous HTTP client added in Spring Framework 6.1.'],
      ['RestTemplate', 'Older HTTP client; deprecated in the Framework 7 docs.'],
      ['HTTP Service Client', 'An interface with @HttpExchange methods; Spring builds the implementation.'],
      ['@ImportHttpServices', 'Registers a group of HTTP service interfaces as beans.'],
      ['API versioning', 'Routing one URL to different handlers based on a requested version.'],
    ],
    analogy: 'RestClient is writing each letter yourself. An HTTP Service Client is a pre-printed form: you fill in the blanks and the post office handles the rest. API versioning is a shop that keeps last year\'s menu at the counter for regulars who ask for it by name.',
    scenes: [
      { line: 3, title: 'Declare the client', caption: 'An interface with @GetExchange says what to call. There is no implementation class to write.', zones: [
        { label: 'Your code', boxes: [{ id: 'i', text: 'interface StockClient', tone: 'new' }, { id: 'm', text: '@GetExchange("/stock/{sku}")', tone: 'active' }] },
      ] },
      { line: 9, title: 'Boot builds the bean', caption: 'Boot 4 sees @ImportHttpServices, creates a proxy per interface, and reads the base URL for the group.', zones: [
        { label: 'Config', boxes: [{ id: 'p', text: 'serviceclient.stock.base-url', tone: 'muted', to: 'b' }] },
        { label: 'Container', boxes: [{ id: 'b', text: 'StockClient proxy (RestClient)', tone: 'new' }] },
      ] },
      { line: 17, title: 'Request carries a version', caption: 'The client sends X-API-Version: 1.2. Spring parses it and compares it with each mapping.', zones: [
        { label: 'Client', boxes: [{ id: 'r', text: 'GET /orders, X-API-Version: 1.2', tone: 'active', to: 'h2' }] },
        { label: 'Controller', boxes: [{ id: 'h1', text: 'version = "1.0"', tone: 'muted' }, { id: 'h2', text: 'version = "1.2+" (chosen)', tone: 'new' }] },
      ] },
      { line: 23, title: 'Missing version', caption: 'With versioning on and no default set, a request without the header is rejected.', zones: [
        { label: 'Old client', boxes: [{ id: 'o', text: 'GET /orders (no header)', tone: 'active', to: 'e' }] },
        { label: 'Spring MVC', boxes: [{ id: 'e', text: '400 missing API version', tone: 'gone' }] },
      ] },
    ],
    code: `// 1. Declarative client: Spring writes the implementation
@HttpExchange("/api")
interface StockClient {
    @GetExchange("/stock/{sku}")
    Stock find(@PathVariable String sku);
}

@Configuration
@ImportHttpServices(group = "stock", types = StockClient.class)
class ClientsConfig {}
// application.properties
// spring.http.serviceclient.stock.base-url=https://stock.internal

// 2. Versioned server endpoints (Spring Framework 7)
@RestController
class OrderController {
    @GetMapping(path = "/orders", version = "1.2+")
    List<OrderV2> list() { return service.v2(); }

    @GetMapping(path = "/orders", version = "1.0")
    List<OrderV1> listOld() { return service.v1(); }
}
// spring.mvc.apiversion.use.header=X-API-Version
// spring.mvc.apiversion.default=1.0   (avoids 400 for old clients)`,
    codeKind: 'excerpt',
    mistakes: [
      ['Starting new code on RestTemplate.', 'Use RestClient or an HTTP Service Client. RestTemplate is deprecated in the Framework 7 docs.'],
      ['Calling retrieve() and expecting the request to run.', 'retrieve() only prepares it. Call body(...) or toEntity(...) to send it.'],
      ['Turning on API versioning without a default.', 'Requests with no version get 400. Set a default version or make it optional first.'],
      ['Building a new RestClient for every call.', 'It is thread-safe once built. Build one per remote service and reuse it.'],
    ],
    quiz: [
      { prompt: 'Predict: versioning reads X-API-Version. Mappings are "1.0" and "1.2+". A request sends 1.5. Which handler runs?', options: ['The "1.2+" handler', 'The "1.0" handler', 'Neither; it gets a 400'], answer: 0, why: '"1.2+" matches 1.2 and later, so 1.5 matches it. Spring picks the highest matching version.' },
      { prompt: 'Predict: what does restClient.get().uri("/x").retrieve() do with no further call?', options: ['Nothing is sent yet', 'It sends and discards the body', 'It throws until body() is set'], answer: 0, why: 'retrieve() only sets up how the response will be read. A terminal call like body(...) sends the request.' },
      { prompt: 'What do you write for an HTTP Service Client?', options: ['An interface with @GetExchange methods', 'A class that extends RestTemplate', 'A filter that rewrites the URL'], answer: 0, why: 'You declare an interface. Spring creates a proxy backed by RestClient, and Boot 4 wires it from properties.' },
      { prompt: 'Scenario: you enable header versioning in Boot 4. Old mobile apps send no header and suddenly get 400. What is the smallest fix?', options: ['Set spring.mvc.apiversion.default', 'Remove version from all mappings', 'Switch the client to RestTemplate'], answer: 0, why: 'By default a missing version is an error. A default version lets old clients keep working while new clients opt in.' },
    ],
    deep: ['mvc'],
  },
  {
    id: 'boot4-platform-upgrade', track: 'Spring', unit: UNIT, title: 'Boot 4 upgrade: modular starters, Jackson 3, JSpecify',
    summary: 'Spring Boot 4 splits auto-configuration into small modules, moves to Jackson 3, and marks nullness with JSpecify annotations.',
    why: 'Upgrading from Boot 3 to Boot 4 is mostly about three platform shifts. Dependencies and starters were split up. JSON moved to a new Jackson major version. Null-safety moved to a new annotation set. Each one can break a build that looked fine.',
    explain: [
      'Spring Boot 4.0 shipped on 20 November 2025, built on Spring Framework 7. It still runs on Java 17, but it has first-class support for Java 25. It also moves to Jakarta EE 11 and Servlet 6.1.',
      'Boot 4 is modular. Auto-configuration that lived in one big jar is now split into modules named spring-boot-<tech>. Each has its own starter and its own package, org.springframework.boot.<tech>.',
      'Some starters were renamed. spring-boot-starter-web is deprecated in favour of spring-boot-starter-webmvc. Flyway and Liquibase now need their own starters. There are focused test starters too, like spring-boot-starter-webmvc-test.',
      'If the split blocks your upgrade, add spring-boot-starter-classic and spring-boot-starter-test-classic. They bring back the old wide set of modules. Treat them as a bridge, not a destination.',
      'Jackson 3 is now the default. Most packages move from com.fasterxml.jackson to tools.jackson, but jackson-annotations keeps its old package. Exceptions are unchecked, and mappers are immutable, built with JsonMapper.builder().',
      'Boot 4 still ships deprecated Jackson 2 support for a gradual move. Spring Security 7 also renames its Jackson modules to SecurityJacksonModules. Check any code that customises an ObjectMapper.',
      'Spring now uses JSpecify for null-safety instead of the old JSR 305 style annotations. Mark a package @NullMarked, so types are non-null by default. Then mark the exceptions with @Nullable.',
      'Annotations alone do not fail a build. Add a checker such as NullAway to make nullness a compile-time error. Kotlin 2 also reads these annotations, so Kotlin callers see proper nullable types.',
    ],
    terms: [
      ['Modular starter', 'A small starter for one technology, e.g. spring-boot-starter-webmvc.'],
      ['Classic starter', 'A bridge starter that restores the old wide set of modules.'],
      ['Jackson 3', 'JSON library major version; packages move to tools.jackson.'],
      ['JSpecify', 'Standard nullness annotations: @NullMarked and @Nullable.'],
      ['NullAway', 'A build-time checker that turns nullness mistakes into errors.'],
    ],
    analogy: 'Boot 3 was a full toolbox you carried to every job. Boot 4 hands you a set of labelled tool rolls, and you take only the rolls you need. The classic starter is the old full box, kept in the van while you get used to the new rolls.',
    scenes: [
      { line: 2, title: 'Pick focused starters', caption: 'Boot 4 splits auto-configuration by technology. The web starter is now named for Spring MVC.', zones: [
        { label: 'Boot 3', boxes: [{ id: 'w', text: 'spring-boot-starter-web', tone: 'gone' }] },
        { label: 'Boot 4', boxes: [{ id: 'm', text: 'spring-boot-starter-webmvc', tone: 'new' }, { id: 'f', text: 'spring-boot-starter-flyway', tone: 'new' }] },
      ] },
      { line: 8, title: 'Jackson 3 packages', caption: 'Imports move to tools.jackson. Annotations like @JsonProperty keep the old package.', zones: [
        { label: 'Before', boxes: [{ id: 'o', text: 'com.fasterxml.jackson.databind', tone: 'gone' }] },
        { label: 'After', boxes: [{ id: 'n', text: 'tools.jackson.databind', tone: 'new' }, { id: 'a', text: 'annotations: unchanged', tone: 'muted' }] },
      ] },
      { line: 15, title: 'Immutable mapper', caption: 'You configure a JsonMapper once with a builder. It cannot be changed later at runtime.', zones: [
        { label: 'Builder', boxes: [{ id: 'b', text: 'JsonMapper.builder()...build()', tone: 'active', to: 'm' }] },
        { label: 'Result', boxes: [{ id: 'm', text: 'immutable JsonMapper', tone: 'new' }] },
      ] },
      { line: 24, title: 'Nullness is explicit', caption: '@NullMarked makes types non-null by default. Only find() is marked @Nullable.', zones: [
        { label: 'package-info', boxes: [{ id: 'nm', text: '@NullMarked', tone: 'active', to: 'f' }] },
        { label: 'OrderService', boxes: [{ id: 'f', text: '@Nullable Order find(id)', tone: 'new' }, { id: 's', text: 'Order save(order): never null', tone: 'muted' }] },
      ] },
    ],
    code: `// build.gradle (Boot 4)
implementation "org.springframework.boot:spring-boot-starter-webmvc"
implementation "org.springframework.boot:spring-boot-starter-flyway"
testImplementation "org.springframework.boot:spring-boot-starter-webmvc-test"
// stuck mid-upgrade? spring-boot-starter-classic (a bridge, not a goal)

// Jackson 3: new packages, unchecked exceptions
import tools.jackson.databind.SerializationFeature;
import tools.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.annotation.JsonProperty; // annotations keep old package

@Bean
JsonMapper jsonMapper() {
    return JsonMapper.builder()
        .enable(SerializationFeature.INDENT_OUTPUT)
        .build();                       // immutable once built
}

// package-info.java
@NullMarked
package com.shop.orders;

// OrderService.java
@Nullable Order find(long id);          // may be null
Order save(Order order);                // never null`,
    codeKind: 'excerpt',
    mistakes: [
      ['Expecting Flyway to run after the upgrade with only the Flyway jar.', 'Boot 4 needs spring-boot-starter-flyway (or the module) for auto-configuration.'],
      ['Find-and-replacing every com.fasterxml.jackson import.', 'Move core and databind to tools.jackson, but keep jackson-annotations imports as they are.'],
      ['Catching JsonProcessingException as a checked exception.', 'Jackson 3 exceptions are unchecked. JacksonException is the new base type.'],
      ['Adding @NullMarked and assuming the build now checks nulls.', 'Annotations only describe intent. Add NullAway or similar to enforce them.'],
    ],
    quiz: [
      { prompt: 'Predict: you upgrade to Boot 4 and keep only flyway-core on the classpath. What happens to migrations?', options: ['They no longer run on startup', 'They run as they did in Boot 3', 'The app fails to start with an error'], answer: 0, why: 'Flyway auto-configuration moved to its own module. Without spring-boot-starter-flyway, nothing triggers the migrations.' },
      { prompt: 'In Jackson 3, which import keeps its old com.fasterxml.jackson package?', options: ['The annotations, like @JsonProperty', 'The databind ObjectMapper and JsonMapper', 'The core JsonParser and streaming API'], answer: 0, why: 'jackson-annotations stays on the old package so annotated models work with both Jackson 2 and 3.' },
      { prompt: 'What does @NullMarked on a package mean?', options: ['Types are non-null unless marked @Nullable', 'Every field is checked for null at runtime', 'Null values are replaced with empty objects'], answer: 0, why: '@NullMarked sets the default to non-null. You only annotate the places that may be null.' },
      { prompt: 'Scenario: a large Boot 3 app breaks in many places after the Boot 4 bump. You need it green today. What is a sensible first step?', options: ['Use the classic starters, then migrate', 'Pin Spring Framework 6 under Boot 4', 'Fork and patch the Boot 4 starters'], answer: 0, why: 'The classic starters restore the old module set so you can upgrade in steps. Mixing Framework 6 with Boot 4 is not supported.' },
    ],
    deep: ['boot'],
  },
  {
    id: 'framework7-resilience-security7', track: 'Spring', unit: UNIT, title: 'Framework 7 resilience and Security 7 lambda DSL',
    summary: '@Retryable and @ConcurrencyLimit are now built into Spring Framework 7, and Spring Security 7 accepts only the lambda configuration style.',
    why: 'Retries used to need the separate Spring Retry project. That project is now archived, and Boot 4 no longer manages its version. At the same time, Security 7 removed the old chained configuration style. Both changes surprise teams during an upgrade.',
    explain: [
      'Spring Framework 7 adds core resilience features in org.springframework.resilience. Put @EnableResilientMethods on a configuration class. Then @Retryable and @ConcurrencyLimit work on bean methods.',
      '@Retryable retries a method that throws. By default it makes up to 3 retries after the first failure, with a 1 second delay. If every attempt fails, the last exception reaches the caller.',
      'You can tune it with includes, delay, multiplier, jitter and maxDelay. Always list which exceptions are worth a retry. Retrying a validation error only wastes time.',
      'Both annotations work through a Spring proxy, like @Transactional. A call from inside the same class skips the proxy, so it is not retried. For code without annotations, use the new RetryTemplate.',
      'If a method is both @Retryable and @Transactional, the retry wraps the transaction. Each attempt gets a fresh transaction. Be careful: a commit whose reply was lost could run twice.',
      '@ConcurrencyLimit(10) lets at most ten calls run the method at once. Extra callers wait. This matters with virtual threads, where thousands of tasks could hit a fragile service together.',
      'Spring Security 7 requires the lambda DSL. The old style chained calls with .and() and used no-argument methods like http.cors(). Those forms were deprecated in 6.1 and are gone in 7.',
      'Use http.cors(Customizer.withDefaults()) when you want the defaults. Customizer.withDefaults() is just a lambda that changes nothing. Use .with(...) instead of the removed .apply(...) for custom configurers.',
    ],
    terms: [
      ['@Retryable', 'Framework 7 annotation that retries a method when it throws.'],
      ['@ConcurrencyLimit', 'Caps how many calls may run a method at the same time.'],
      ['@EnableResilientMethods', 'Turns on processing of @Retryable and @ConcurrencyLimit.'],
      ['Lambda DSL', 'Security config style: each feature takes a lambda, e.g. csrf(c -> ...).'],
      ['Customizer.withDefaults()', 'A lambda that keeps the default settings unchanged.'],
    ],
    analogy: '@Retryable is redialling a busy phone line a few times, with a pause between tries, before you give up. @ConcurrencyLimit is a lift that holds ten people; the rest wait for the next trip. The lambda DSL is a form with one labelled box per feature instead of one long sentence.',
    scenes: [
      { line: 2, title: 'Turn it on', caption: '@EnableResilientMethods registers the proxy logic. Without it, the annotations are ignored.', zones: [
        { label: 'Config', boxes: [{ id: 'e', text: '@EnableResilientMethods', tone: 'new', to: 'p' }] },
        { label: 'Container', boxes: [{ id: 'p', text: 'PriceClient proxy', tone: 'active' }] },
      ] },
      { line: 7, title: 'Retry on failure', caption: 'The first call throws. The proxy waits, then tries again. After the last retry it rethrows.', zones: [
        { label: 'Proxy', boxes: [{ id: 'a1', text: 'attempt 1: timeout', tone: 'gone', to: 'a2' }, { id: 'a2', text: 'attempt 2 after delay', tone: 'active' }] },
        { label: 'Caller', boxes: [{ id: 'c', text: 'sees result or last error', tone: 'muted' }] },
      ] },
      { line: 8, title: 'Limit concurrency', caption: 'Ten calls run. Call eleven waits until one finishes, so the remote service is not flooded.', zones: [
        { label: 'Running', boxes: [{ id: 'r', text: '10 calls in price()', tone: 'active' }] },
        { label: 'Waiting', boxes: [{ id: 'w', text: 'call 11 blocked', tone: 'muted', to: 'r' }] },
      ] },
      { line: 17, title: 'Security 7 lambda DSL', caption: 'Every feature takes a lambda. The no-argument cors() and .and() chains no longer compile.', zones: [
        { label: 'Security 6 style', boxes: [{ id: 'o', text: 'http.cors().and().csrf()', tone: 'gone' }] },
        { label: 'Security 7', boxes: [{ id: 'n', text: 'http.cors(withDefaults())', tone: 'new' }] },
      ] },
    ],
    code: `@Configuration
@EnableResilientMethods
class ResilienceConfig {}

@Service
class PriceClient {
    @Retryable(includes = IOException.class, maxRetries = 4, delay = 200, multiplier = 2)
    @ConcurrencyLimit(10)
    Price price(String sku) throws IOException {
        return http.fetchPrice(sku);    // may time out
    }
}

@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    http
        .cors(Customizer.withDefaults())    // not http.cors() (removed in Security 7)
        .csrf(csrf -> csrf.disable())       // stateless Bearer-token API
        .authorizeHttpRequests(a -> a.anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()));
    return http.build();
}`,
    codeKind: 'excerpt',
    mistakes: [
      ['Adding Spring Retry to a new Boot 4 app.', 'Use Framework 7 @Retryable. Spring Retry is archived and Boot 4 no longer manages its version.'],
      ['Retrying every exception.', 'Use includes for transient errors like IOException. Never retry bad input.'],
      ['Calling a @Retryable method from the same class and expecting retries.', 'Self-calls skip the proxy. Call it through another bean, or use RetryTemplate.'],
      ['Keeping http.cors() or .and() chains when moving to Security 7.', 'Rewrite to the lambda DSL, e.g. cors(Customizer.withDefaults()).'],
    ],
    quiz: [
      { prompt: 'Predict: @Retryable with default settings, and the method always throws. How many times does it run?', options: ['4 times: 1 call plus 3 retries', '3 times: the default maxRetries', 'Once: retry needs a backoff set'], answer: 0, why: 'maxRetries defaults to 3, and retries come after the first attempt. Then the last exception is thrown to the caller.' },
      { prompt: 'Predict: in Security 7, what happens to code that calls http.cors() with no arguments?', options: ['It does not compile', 'It logs a deprecation warning', 'It silently disables CORS'], answer: 0, why: 'The no-arg form was deprecated for removal in 6.1 and removed in 7. Use cors(Customizer.withDefaults()).' },
      { prompt: 'A method is both @Retryable and @Transactional. What does each retry get?', options: ['A fresh transaction', 'The same open transaction', 'No transaction at all'], answer: 0, why: 'Retry is the outer advice. Each attempt starts a new transaction, so a failed attempt rolls back cleanly.' },
      { prompt: 'Scenario: 5,000 virtual threads call a fragile pricing API at once and it falls over. Which Framework 7 tool fits best?', options: ['@ConcurrencyLimit on the client method', '@Retryable with a much longer delay', 'A bigger platform thread pool instead'], answer: 0, why: '@ConcurrencyLimit caps parallel calls. More retries would only add load to a service that is already overloaded.' },
    ],
    deep: ['proxy', 'security-chains'],
  },
];
