import type { BasicLesson } from './types';

export const SPRING_WEB_DATA: BasicLesson[] = [
  {
    id: 'request-journey', track: 'Spring', unit: '10. Web layer', title: 'The journey of one HTTP request: GET /orders/42',
    summary: 'A request passes Tomcat, filters, DispatcherServlet, your controller, the database, and comes back as JSON.',
    why: 'You write one small controller method and JSON comes back. Everything between the network and your method is hidden. When a filter blocks a call, or JSON looks wrong, you cannot fix it unless you can see each stop on the way.',
    explain: [
      'Your Spring Boot app contains a web server called embedded Tomcat. Tomcat listens on port 8080. When a request arrives, Tomcat gives it to one worker thread. That thread carries the request all the way and back. By default Tomcat has up to 200 worker threads.',
      'First the request passes through servlet filters. A filter is code that sees every request before Spring MVC does. Security, logging and CORS usually live here. Each filter calls chain.doFilter() to pass the request on, or stops it.',
      'Next comes the DispatcherServlet. It is the front door of Spring MVC. It asks a HandlerMapping, "which method handles GET /orders/{id}?" It gets back OrderController.get plus any interceptors.',
      'An interceptor is like a filter, but inside Spring MVC. Its preHandle runs before your method and can return false to stop. Unlike a filter, it knows which controller method will run. postHandle runs after the method, and afterCompletion always runs at the very end.',
      'A HandlerAdapter then calls your method. It reads 42 from the path, converts it to a long, and passes it in. Your method calls the service, the service calls the repository, and the repository runs SQL. The answer comes back as a Java object.',
      'Your method returns an OrderDto object, not JSON. An HttpMessageConverter turns it into JSON. For JSON, Spring Boot uses Jackson. The response goes back through the interceptors and filters, and Tomcat sends it to the client.',
      'Interview summary: filter = servlet level, sees all requests, knows nothing about controllers. Interceptor = Spring MVC level, knows the handler method. Both run on the same request thread.',
    ],
    terms: [
      ['Embedded Tomcat', 'A web server that runs inside your Spring Boot app. It accepts connections and owns the request threads.'],
      ['Servlet filter', 'Code that runs before and after every request, in front of Spring MVC.'],
      ['DispatcherServlet', 'The single front door of Spring MVC. It routes each request to the right controller method.'],
      ['HandlerMapping', 'A lookup table from URL + HTTP method to a controller method.'],
      ['HandlerInterceptor', 'A Spring MVC hook with preHandle, postHandle and afterCompletion around a controller method.'],
      ['HttpMessageConverter', 'Turns Java objects into the response body (JSON via Jackson) and JSON bodies into objects.'],
    ],
    analogy: 'A courier delivering a parcel to an office tower. The building gate is Tomcat. The courier is the worker thread. Security guards at the gate are filters. The reception desk is the DispatcherServlet, and its directory is the HandlerMapping. The floor manager who checks your badge is the interceptor. The person who answers is your controller. The packing desk that wraps the reply is the message converter.',
    scenes: [
      { line: 1, title: 'Request arrives', caption: 'The client sends GET /orders/42. Tomcat accepts the connection and picks a free worker thread.', zones: [
        { label: 'Client', boxes: [{ id: 'req', text: 'GET /orders/42', tone: 'active', to: 'thread' }] },
        { label: 'Embedded Tomcat', boxes: [{ id: 'thread', text: 'Thread http-nio-8080-exec-1', tone: 'new' }] },
        { label: 'Spring MVC', boxes: [{ id: 'ds', text: 'DispatcherServlet (waiting)', tone: 'muted' }] },
      ] },
      { line: 6, title: 'Filters run first', caption: 'The thread walks through the filter chain. Each filter calls chain.doFilter() to pass the request on.', zones: [
        { label: 'Embedded Tomcat', boxes: [{ id: 'thread', text: 'Thread http-nio-8080-exec-1', to: 'f1' }] },
        { label: 'Servlet filters', boxes: [{ id: 'f1', text: 'Security filters', tone: 'active', to: 'f2' }, { id: 'f2', text: 'TimingFilter', tone: 'active', to: 'ds' }] },
        { label: 'Spring MVC', boxes: [{ id: 'ds', text: 'DispatcherServlet', tone: 'new' }] },
      ] },
      { line: 21, title: 'Find the handler', caption: 'DispatcherServlet asks HandlerMapping which method matches. It gets OrderController.get plus interceptors.', zones: [
        { label: 'Spring MVC', boxes: [{ id: 'ds', text: 'DispatcherServlet', tone: 'active', to: 'hm' }, { id: 'hm', text: 'HandlerMapping', to: 'h' }] },
        { label: 'Result', boxes: [{ id: 'h', text: 'GET /orders/{id} -> OrderController.get', tone: 'new' }, { id: 'ic', text: 'interceptors: [AuditInterceptor]', tone: 'new' }] },
      ] },
      { line: 12, title: 'Interceptor preHandle', caption: 'preHandle runs before the method. Returning false would stop the request here.', zones: [
        { label: 'Spring MVC', boxes: [{ id: 'ds', text: 'DispatcherServlet', to: 'ic' }] },
        { label: 'Interceptor', boxes: [{ id: 'ic', text: 'AuditInterceptor.preHandle -> true', tone: 'active' }] },
        { label: 'Controller', boxes: [{ id: 'ctl', text: 'OrderController.get (next)', tone: 'muted' }] },
      ] },
      { line: 23, title: 'Your method runs', caption: 'HandlerAdapter turns "42" into long 42 and calls your method. The call goes down to the database and an object comes back.', zones: [
        { label: 'Controller', boxes: [{ id: 'ctl', text: 'get(id = 42)', tone: 'active', to: 'svc' }] },
        { label: 'Service + repository', boxes: [{ id: 'svc', text: 'OrderService.find(42)', to: 'repo' }, { id: 'repo', text: 'OrderRepository.findById', to: 'db' }] },
        { label: 'Database', boxes: [{ id: 'db', text: 'SELECT ... WHERE id = 42', tone: 'active' }, { id: 'dto', text: 'OrderDto(42, "Pen", 2)', tone: 'new' }] },
      ] },
      { line: 24, title: 'Object becomes JSON', caption: 'Jackson writes the object as JSON. Then postHandle and afterCompletion run, and Tomcat sends the response.', zones: [
        { label: 'Controller', boxes: [{ id: 'dto', text: 'OrderDto(42, "Pen", 2)', to: 'conv' }] },
        { label: 'Message converter', boxes: [{ id: 'conv', text: 'Jackson HttpMessageConverter', tone: 'active', to: 'json' }, { id: 'post', text: 'postHandle, afterCompletion', tone: 'muted' }] },
        { label: 'Client', boxes: [{ id: 'json', text: '200 {"id":42,"product":"Pen","qty":2}', tone: 'new' }] },
      ] },
    ],
    code: `// GET /orders/42  (sent by the client)
@Component
class TimingFilter extends OncePerRequestFilter {         // servlet filter: before Spring MVC
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res,
                                    FilterChain chain) throws ServletException, IOException {
        chain.doFilter(req, res);                          // pass the request onward
    }
}

class AuditInterceptor implements HandlerInterceptor {    // registered in a WebMvcConfigurer
    public boolean preHandle(HttpServletRequest req, HttpServletResponse res, Object handler) {
        return true;                                       // false = stop here
    }
}

@RestController
class OrderController {
    private final OrderService service;
    OrderController(OrderService service) { this.service = service; }

    @GetMapping("/orders/{id}")
    OrderDto get(@PathVariable long id) {
        return service.find(id);                           // service -> repository -> DB
    }                                                      // Jackson turns OrderDto into JSON
}`,
    codeKind: 'excerpt',
    mistakes: [
      ['Thinking your controller receives raw JSON text.', 'Say: a message converter (Jackson) turns JSON into objects and objects into JSON.'],
      ['Putting authentication in a HandlerInterceptor.', 'Use servlet filters (Spring Security). They run earlier and also protect non-MVC endpoints.'],
      ['Expecting postHandle to change a @RestController body.', 'The JSON is already written by then. Use a ResponseBodyAdvice or change the returned object.'],
      ['Doing slow blocking work while assuming threads are unlimited.', 'Each request holds one Tomcat thread (200 by default). Keep calls fast or consider virtual threads.'],
    ],
    quiz: [
      { prompt: 'Which component decides which controller method handles GET /orders/42?', options: ['Embedded Tomcat', 'HandlerMapping, asked by the DispatcherServlet', 'Jackson'], answer: 1, why: 'DispatcherServlet asks its HandlerMappings for a match. Tomcat only delivers requests; Jackson only converts bodies.' },
      { prompt: 'What is a key difference between a servlet filter and a HandlerInterceptor?', options: ['Filters run after the controller only', 'Interceptors know the handler method; filters work at servlet level before Spring MVC', 'Interceptors run on a different thread'], answer: 1, why: 'Filters sit in front of DispatcherServlet and see every request. Interceptors run inside Spring MVC and receive the handler.' },
      { prompt: 'Your method returns an OrderDto. Who turns it into JSON?', options: ['The DispatcherServlet itself', 'An HttpMessageConverter (Jackson)', 'The repository'], answer: 1, why: 'Return values of @RestController methods are written by an HttpMessageConverter. For JSON, Boot uses Jackson.' },
      { prompt: 'preHandle returns false. What happens?', options: ['The controller still runs', 'Processing stops; the controller method is not called', 'Spring retries the request'], answer: 1, why: 'Returning false tells DispatcherServlet the interceptor already handled the response, so the handler is skipped.' },
    ],
    deep: ['mvc'],
  },
  {
    id: 'rest-controllers', track: 'Spring', unit: '10. Web layer', title: 'REST controllers: mapping URLs, reading input, choosing status codes',
    summary: 'Annotations map HTTP calls to methods; @PathVariable, @RequestParam and @RequestBody read input; ResponseEntity sets the status.',
    why: 'A client sends a URL, maybe query parameters, maybe a JSON body. You need a clean way to pick a method and read each piece without parsing text by hand. You also need to tell the client clearly what happened: created, not found, or bad input.',
    explain: [
      '@RestController marks a class whose methods answer HTTP calls. It is @Controller plus @ResponseBody. So every return value is written to the response body, usually as JSON.',
      '@RequestMapping("/api/orders") on the class sets a common URL prefix. @GetMapping, @PostMapping, @PutMapping, @PatchMapping and @DeleteMapping pick the HTTP method. They are shortcuts for @RequestMapping(method = ...).',
      'There are three common places input comes from. @PathVariable reads part of the path, like 42 in /orders/42. @RequestParam reads the query string, like ?status=PAID. @RequestBody reads the JSON body and turns it into an object.',
      'A @RequestParam is required by default. If it is missing, Spring answers 400 Bad Request. Use defaultValue or required = false to make it optional.',
      'ResponseEntity lets you choose the status code and headers. Common codes: 200 OK, 201 Created (with a Location header), 204 No Content, 400 Bad Request, 404 Not Found, 409 Conflict, 500 Internal Server Error.',
      'Safe methods (GET, HEAD) only read. Idempotent means calling it twice has the same effect as once. GET, PUT and DELETE are idempotent. POST is not: two POSTs can create two orders.',
      'Use DTOs at the edge of your API. A DTO is a small class or record shaped for the client. Do not return JPA entities directly. Entities can leak private fields, trigger lazy loading, and tie your API to your table design.',
    ],
    terms: [
      ['@RestController', 'A class whose method results are written straight to the HTTP response body.'],
      ['@PathVariable', 'Reads a value from the URL path, e.g. {id} in /orders/{id}.'],
      ['@RequestParam', 'Reads a query parameter, e.g. status in /orders?status=PAID.'],
      ['@RequestBody', 'Turns the JSON request body into a Java object using Jackson.'],
      ['ResponseEntity', 'A return type that carries the status code, headers and body together.'],
      ['Idempotent', 'Doing the same call twice leaves the server in the same state as doing it once.'],
      ['DTO', 'Data Transfer Object: a simple class or record made only to carry data in or out of the API.'],
    ],
    analogy: 'A restaurant order counter. The counter number on the door is the URL prefix. The menu line you point at is the mapping. Your table number is the path variable, "extra spicy" is a request parameter, and the written order slip is the request body. The receipt with "served" or "sold out" is the ResponseEntity with its status.',
    scenes: [
      { line: 2, title: 'Mappings are registered', caption: 'At startup Spring reads the annotations and fills the HandlerMapping table.', zones: [
        { label: 'HandlerMapping table', boxes: [{ id: 'm1', text: 'GET /api/orders/{id} -> byId', tone: 'new' }, { id: 'm2', text: 'GET /api/orders -> list', tone: 'new' }, { id: 'm3', text: 'POST /api/orders -> create', tone: 'new' }] },
        { label: 'OrderController bean', boxes: [{ id: 'ctl', text: 'OrderController', tone: 'muted' }] },
      ] },
      { line: 8, title: 'Path variable', caption: 'GET /api/orders/42 matches {id}. The text "42" is converted to long 42.', zones: [
        { label: 'Request', boxes: [{ id: 'req', text: 'GET /api/orders/42', tone: 'active', to: 'm1' }] },
        { label: 'HandlerMapping table', boxes: [{ id: 'm1', text: 'GET /api/orders/{id} -> byId', tone: 'active', to: 'arg' }] },
        { label: 'Method call', boxes: [{ id: 'arg', text: 'byId(id = 42L)', tone: 'new' }] },
      ] },
      { line: 11, title: 'Status code from ResponseEntity', caption: 'If the order exists you return 200 with a body. If not, you return 404 with no body.', zones: [
        { label: 'Service', boxes: [{ id: 'opt', text: 'Optional<OrderDto>', tone: 'active', to: 'ok' }] },
        { label: 'Response', boxes: [{ id: 'ok', text: 'found -> 200 + JSON', tone: 'new' }, { id: 'nf', text: 'empty -> 404 Not Found', tone: 'muted' }] },
      ] },
      { line: 15, title: 'Query parameters', caption: 'GET /api/orders?status=PAID gives status = "PAID". page is missing, so its default "0" is used.', zones: [
        { label: 'Request', boxes: [{ id: 'req', text: 'GET /api/orders?status=PAID', tone: 'active', to: 'm2' }] },
        { label: 'HandlerMapping table', boxes: [{ id: 'm2', text: 'GET /api/orders -> list', tone: 'active', to: 'arg' }] },
        { label: 'Method call', boxes: [{ id: 'arg', text: 'list(status = "PAID", page = 0)', tone: 'new' }] },
      ] },
      { line: 21, title: 'JSON body becomes an object', caption: 'Jackson reads the JSON body and builds a CreateOrderRequest record.', zones: [
        { label: 'Request', boxes: [{ id: 'body', text: '{"product":"Pen","quantity":2}', tone: 'active', to: 'jackson' }] },
        { label: 'Message converter', boxes: [{ id: 'jackson', text: 'Jackson', to: 'dto' }] },
        { label: 'Method call', boxes: [{ id: 'dto', text: 'CreateOrderRequest("Pen", 2)', tone: 'new' }] },
      ] },
      { line: 23, title: '201 Created', caption: 'A successful POST returns 201 with a Location header that points to the new resource.', zones: [
        { label: 'Controller', boxes: [{ id: 'saved', text: 'OrderDto(7, "Pen", 2)', to: 'resp' }] },
        { label: 'Response', boxes: [{ id: 'resp', text: '201 Created', tone: 'new' }, { id: 'loc', text: 'Location: /api/orders/7', tone: 'new' }] },
        { label: 'Database', boxes: [{ id: 'ent', text: 'OrderEntity stays inside', tone: 'muted' }] },
      ] },
    ],
    code: `@RestController
@RequestMapping("/api/orders")
class OrderController {
    private final OrderService service;
    OrderController(OrderService service) { this.service = service; }

    @GetMapping("/{id}")                                   // GET /api/orders/42
    ResponseEntity<OrderDto> byId(@PathVariable long id) {
        return service.find(id)
                .map(ResponseEntity::ok)                   // 200 + body
                .orElse(ResponseEntity.notFound().build()); // 404
    }

    @GetMapping                                            // GET /api/orders?status=PAID
    List<OrderDto> list(@RequestParam String status,
                        @RequestParam(defaultValue = "0") int page) {
        return service.list(status, page);
    }

    @PostMapping                                           // POST /api/orders + JSON body
    ResponseEntity<OrderDto> create(@RequestBody CreateOrderRequest req) {
        OrderDto saved = service.create(req);
        return ResponseEntity.created(URI.create("/api/orders/" + saved.id()))
                .body(saved);                              // 201 + Location header
    }
}

record CreateOrderRequest(String product, int quantity) {} // what the API accepts
record OrderDto(long id, String product, int quantity) {}  // what the API returns`,
    codeKind: 'excerpt',
    mistakes: [
      ['Returning JPA entities straight from controllers.', 'Map to DTOs (records). You control the JSON and avoid lazy-loading surprises.'],
      ['Using @RequestParam for a JSON body, or @RequestBody for a query string.', 'Path segment = @PathVariable, ?key=value = @RequestParam, JSON body = @RequestBody.'],
      ['Returning 200 for everything, even errors and creations.', 'Use 201 for created, 204 for no content, 404 for missing, 400 for bad input.'],
      ['Using GET to change data.', 'GET must be safe. Use POST, PUT, PATCH or DELETE for changes.'],
    ],
    quiz: [
      { prompt: 'For GET /api/orders/42?expand=items, how do you read 42 and expand?', options: ['@RequestParam for both', '@PathVariable for 42, @RequestParam for expand', '@RequestBody for both'], answer: 1, why: '42 is a path segment, so @PathVariable. expand is in the query string, so @RequestParam.' },
      { prompt: 'Which HTTP method is NOT idempotent?', options: ['PUT', 'DELETE', 'POST'], answer: 2, why: 'Two identical POSTs can create two resources. PUT and DELETE give the same end state when repeated.' },
      { prompt: 'A required @RequestParam is missing. What does the client get?', options: ['200 with null', '400 Bad Request', '500 Internal Server Error'], answer: 1, why: 'Required parameters are checked before your method runs. A missing one gives 400.' },
      { prompt: 'Why return a DTO instead of the JPA entity?', options: ['Entities cannot be turned into JSON at all', 'DTOs control what is exposed and avoid lazy-loading and coupling problems', 'DTOs make SQL faster'], answer: 1, why: 'A DTO decides the API shape. Entities may leak fields, load lazy relations, or break when tables change.' },
    ],
    deep: ['mvc'],
  },
  {
    id: 'validation', track: 'Spring', unit: '10. Web layer', title: 'Validation: reject bad input before it reaches your logic',
    summary: 'Put rules like @NotBlank and @Email on fields; @Valid checks them and bad input becomes a 400 answer.',
    why: 'Clients send empty names, broken emails and negative numbers. If you check each field with if statements, every method fills up with checks and some get forgotten. Bean Validation lets you declare the rules once on the class and check them automatically.',
    explain: [
      'Bean Validation is a Java standard (jakarta.validation). You write rules as annotations on fields. Hibernate Validator is the library that checks them. Add spring-boot-starter-validation to get it.',
      'Common rules: @NotNull (not null), @NotEmpty (not null and not empty), @NotBlank (not null and not only spaces, for strings), @Size(min, max), @Min/@Max, @Email, @Pattern, @Positive, @Past.',
      'Most rules treat null as valid. @Size(min = 8) on a null password passes! Add @NotNull or @NotBlank when a value is required.',
      'Put @Valid before @RequestBody. Spring then validates the object after Jackson builds it and before your method runs. If any rule fails, Spring throws MethodArgumentNotValidException. The client gets 400 Bad Request and your method never runs.',
      'For nested objects, put @Valid on the field too, so validation goes inside. Otherwise only the outer object is checked.',
      'Put @Validated on a class like a service to validate method parameters there. Spring wraps the bean in a proxy that checks arguments before the call. A failure throws ConstraintViolationException. Without a handler, that becomes a 500, so map it to 400 yourself.',
      'You can write your own rule. Create an annotation marked @Constraint(validatedBy = ...) and a class that implements ConstraintValidator. Example: @ValidPinCode.',
    ],
    terms: [
      ['Bean Validation', 'The Jakarta standard for declaring rules on fields with annotations.'],
      ['Hibernate Validator', 'The library that actually checks those rules. Spring Boot uses it.'],
      ['@Valid', 'Tells Spring to check the rules on this argument (or nested field).'],
      ['@Validated', 'Spring annotation on a class that turns on rule checks for its method parameters, through a proxy.'],
      ['MethodArgumentNotValidException', 'The error Spring throws when a @Valid @RequestBody breaks a rule. It becomes 400.'],
      ['Proxy', 'A wrapper object Spring puts in front of your bean to run extra code before and after each call.'],
    ],
    analogy: 'Airport check-in. The rules printed on the counter (bag under 23 kg, valid passport) are the annotations. The check-in agent is the validator. @Valid is the instruction "check this bag". If the bag is too heavy, you are stopped at the counter (400) and never reach the plane (your method).',
    scenes: [
      { line: 10, title: 'JSON becomes an object', caption: 'Jackson builds a CreateUserRequest from the body. Nothing is checked yet.', zones: [
        { label: 'Request', boxes: [{ id: 'json', text: '{"name":" ","email":"asha@","password":"123"}', tone: 'active', to: 'obj' }] },
        { label: 'Heap', boxes: [{ id: 'obj', text: 'CreateUserRequest(" ", "asha@", "123")', tone: 'new' }] },
      ] },
      { line: 2, title: 'Validator checks every rule', caption: 'Because of @Valid, Hibernate Validator checks each annotation and collects all failures.', zones: [
        { label: 'Heap', boxes: [{ id: 'obj', text: 'CreateUserRequest', to: 'v' }] },
        { label: 'Validator', boxes: [{ id: 'v', text: 'Hibernate Validator', tone: 'active' }] },
        { label: 'Results', boxes: [{ id: 'r1', text: 'name: must not be blank', tone: 'gone' }, { id: 'r2', text: 'email: must be a well-formed email', tone: 'gone' }, { id: 'r3', text: 'password: size must be 8..64', tone: 'gone' }, { id: 'r4', text: 'age: must not be null', tone: 'gone' }] },
      ] },
      { line: 10, title: 'Fail fast with 400', caption: 'Spring throws MethodArgumentNotValidException. The client gets 400 and the controller never runs.', zones: [
        { label: 'Spring MVC', boxes: [{ id: 'ex', text: 'MethodArgumentNotValidException', tone: 'active', to: 'resp' }] },
        { label: 'Controller', boxes: [{ id: 'ctl', text: 'create(...) not called', tone: 'gone' }] },
        { label: 'Client', boxes: [{ id: 'resp', text: '400 Bad Request + field errors', tone: 'new' }] },
      ] },
      { line: 12, title: 'Valid input passes', caption: 'With good data every rule passes and your method runs with a clean object.', zones: [
        { label: 'Validator', boxes: [{ id: 'v', text: 'all rules passed', tone: 'active', to: 'ctl' }] },
        { label: 'Controller', boxes: [{ id: 'ctl', text: 'create(req) runs', tone: 'new', to: 'resp' }] },
        { label: 'Client', boxes: [{ id: 'resp', text: '201 Created', tone: 'new' }] },
      ] },
      { line: 17, title: 'Method validation via proxy', caption: '@Validated makes Spring wrap UserService in a proxy. The proxy checks arguments before the real method.', zones: [
        { label: 'Caller', boxes: [{ id: 'call', text: 'userService.rename("")', tone: 'active', to: 'proxy' }] },
        { label: 'Proxy', boxes: [{ id: 'proxy', text: 'validation proxy: @NotBlank fails', tone: 'active' }, { id: 'cve', text: 'ConstraintViolationException', tone: 'new' }] },
        { label: 'Real UserService', boxes: [{ id: 'real', text: 'rename() not called', tone: 'gone' }] },
      ] },
    ],
    code: `record CreateUserRequest(
        @NotBlank String name,                   // not null, not "", not "   "
        @NotBlank @Email String email,
        @NotNull @Size(min = 8, max = 64) String password,
        @NotNull @Min(18) Integer age) {}

@RestController
class UserController {
    @PostMapping("/users")
    ResponseEntity<Void> create(@Valid @RequestBody CreateUserRequest req) {
        // runs only if every rule passed
        return ResponseEntity.status(HttpStatus.CREATED).build();
    }
}

@Service
@Validated                                       // method-level validation (proxy)
class UserService {
    public void rename(@NotBlank String newName) { /* ... */ }
    // rename("") -> ConstraintViolationException
}

// build: spring-boot-starter-validation (brings Hibernate Validator)`,
    codeKind: 'excerpt',
    mistakes: [
      ['Adding rules but forgetting @Valid on the @RequestBody.', 'Without @Valid the annotations are ignored. Write @Valid @RequestBody.'],
      ['Using only @Size or @Email and expecting null to fail.', 'Most rules accept null. Add @NotNull or @NotBlank for required values.'],
      ['Forgetting @Valid on a nested object field.', 'Put @Valid on the nested field so validation cascades into it.'],
      ['Letting ConstraintViolationException reach the client as a 500.', 'Map it to 400 in a @RestControllerAdvice.'],
    ],
    quiz: [
      { prompt: 'A field has only @Size(min = 3). The JSON leaves it out (null). Is it valid?', options: ['No, size 0 is below 3', 'Yes, most constraints treat null as valid', 'Jackson throws an error'], answer: 1, why: '@Size checks length only when a value exists. Add @NotNull or @NotBlank to require it.' },
      { prompt: 'A @Valid @RequestBody fails validation. What happens?', options: ['The method runs with the bad object', 'MethodArgumentNotValidException, client gets 400, method not called', 'The field is silently set to null'], answer: 1, why: 'Validation runs before the handler. Failure throws MethodArgumentNotValidException, which maps to 400.' },
      { prompt: 'Which annotation rejects "   " (only spaces)?', options: ['@NotNull', '@NotEmpty', '@NotBlank'], answer: 2, why: '@NotBlank trims spaces before checking. @NotEmpty only checks length > 0, and @NotNull only checks null.' },
      { prompt: 'How does @Validated on a @Service check method parameters?', options: ['The compiler checks them', 'Spring wraps the bean in a proxy that validates arguments before the call', 'Jackson checks them'], answer: 1, why: 'Method validation runs in a proxy around the bean. A failure throws ConstraintViolationException.' },
    ],
    deep: ['mvc'],
  },
  {
    id: 'exception-handling', track: 'Spring', unit: '10. Web layer', title: 'Exception handling: one place to turn errors into clean responses',
    summary: '@RestControllerAdvice catches exceptions from all controllers and turns them into proper status codes and ProblemDetail JSON.',
    why: 'Exceptions happen: a missing order, bad input, a database outage. Without a plan, clients get a confusing 500 page, or worse, a stack trace that leaks internals. Writing try/catch in every controller is repetitive and easy to get wrong.',
    explain: [
      'When your code throws, the exception travels up the call stack: repository, service, controller. Then the DispatcherServlet catches it. It asks its exception resolvers for someone who can handle it.',
      '@ExceptionHandler(SomeException.class) marks a method that handles that exception type. Inside a controller, it only covers that controller. Inside a @RestControllerAdvice class, it covers every controller. That is global handling in one place.',
      'Spring picks the closest match. A handler for OrderNotFoundException wins over one for RuntimeException. A handler inside the controller wins over the global advice.',
      'Map each kind of error to a status code. Not found: 404. Bad input: 400. Conflict, like a duplicate email: 409. Not logged in: 401. Not allowed: 403. Unexpected bug: 500. A quick alternative is @ResponseStatus(HttpStatus.NOT_FOUND) on the exception class.',
      'Spring 6 has ProblemDetail, a standard JSON error format. It was defined in RFC 7807 and updated by RFC 9457. It has fields type, title, status, detail and instance, plus your own properties. The content type is application/problem+json.',
      'Set spring.mvc.problemdetails.enabled=true to make Spring\'s own errors use ProblemDetail too. You can also extend ResponseEntityExceptionHandler to customise the built-in ones.',
      'Never send stack traces or SQL errors to clients. They help attackers. Log the full exception on the server. Send the client a short, safe message. Boot already defaults server.error.include-stacktrace to never.',
    ],
    terms: [
      ['@ExceptionHandler', 'Marks a method that turns one exception type into a response.'],
      ['@RestControllerAdvice', 'A class whose @ExceptionHandler methods apply to all controllers.'],
      ['ProblemDetail', 'Spring 6 class for the standard JSON error body (RFC 7807 / RFC 9457).'],
      ['Stack trace', 'The list of method calls printed when an exception happens. Useful in logs, unsafe for clients.'],
      ['Exception resolver', 'Spring MVC part that finds the right handler for a thrown exception.'],
    ],
    analogy: 'A hotel complaint desk. Any staff member who hits a problem (an exception) sends the guest to one central desk (the advice) instead of improvising. The desk has a script for each problem type (handlers) and gives the guest a polite, standard note (ProblemDetail). Internal incident details go into the private logbook (server logs), not to the guest.',
    scenes: [
      { line: 2, title: 'Exception is thrown deep down', caption: 'The service cannot find order 42 and throws. The exception climbs up through the controller.', zones: [
        { label: 'Service', boxes: [{ id: 'ex', text: 'throw OrderNotFoundException(42)', tone: 'active', to: 'ctl' }] },
        { label: 'Controller', boxes: [{ id: 'ctl', text: 'get(42) does not catch it', tone: 'muted', to: 'ds' }] },
        { label: 'Spring MVC', boxes: [{ id: 'ds', text: 'DispatcherServlet catches it', tone: 'new' }] },
      ] },
      { line: 9, title: 'Find the best handler', caption: 'An exception resolver looks for the closest matching @ExceptionHandler. It finds notFound() in GlobalErrors.', zones: [
        { label: 'Spring MVC', boxes: [{ id: 'ds', text: 'DispatcherServlet', to: 'res' }, { id: 'res', text: 'ExceptionHandlerExceptionResolver', tone: 'active', to: 'h1' }] },
        { label: '@RestControllerAdvice', boxes: [{ id: 'h1', text: 'notFound(OrderNotFoundException)', tone: 'active' }, { id: 'h2', text: 'invalid(MethodArgumentNotValid...)', tone: 'muted' }, { id: 'h3', text: 'unexpected(Exception)', tone: 'muted' }] },
      ] },
      { line: 13, title: 'ProblemDetail response', caption: 'The handler returns a ProblemDetail. The client gets a clean 404 in a standard format.', zones: [
        { label: '@RestControllerAdvice', boxes: [{ id: 'h1', text: 'notFound() builds ProblemDetail', to: 'body' }] },
        { label: 'Client', boxes: [{ id: 'body', text: '404 application/problem+json', tone: 'new' }, { id: 'f', text: '{"title":"Order not found","status":404}', tone: 'new' }] },
      ] },
      { line: 26, title: 'Unknown bug: log inside, hide outside', caption: 'A NullPointerException reaches the catch-all. The full stack trace goes to the logs. The client sees only a safe message.', zones: [
        { label: '@RestControllerAdvice', boxes: [{ id: 'h3', text: 'unexpected(NullPointerException)', tone: 'active', to: 'log' }] },
        { label: 'Server logs', boxes: [{ id: 'log', text: 'ERROR + full stack trace', tone: 'new' }] },
        { label: 'Client', boxes: [{ id: 'body', text: '500 "Something went wrong"', tone: 'new' }, { id: 'st', text: 'no stack trace, no SQL', tone: 'gone' }] },
      ] },
    ],
    code: `class OrderNotFoundException extends RuntimeException {
    OrderNotFoundException(long id) { super("Order " + id + " not found"); }
}

@RestControllerAdvice                              // applies to every controller
class GlobalErrors {
    private static final Logger log = LoggerFactory.getLogger(GlobalErrors.class);

    @ExceptionHandler(OrderNotFoundException.class)
    ProblemDetail notFound(OrderNotFoundException ex) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
        pd.setTitle("Order not found");
        return pd;                                 // 404, application/problem+json
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ProblemDetail invalid(MethodArgumentNotValidException ex) {
        ProblemDetail pd = ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
        pd.setProperty("errors", ex.getBindingResult().getFieldErrors().stream()
                .map(e -> e.getField() + ": " + e.getDefaultMessage()).toList());
        return pd;                                 // 400 with field messages
    }

    @ExceptionHandler(Exception.class)             // last safety net
    ProblemDetail unexpected(Exception ex) {
        log.error("Unexpected error", ex);         // stack trace stays in the logs
        return ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR, "Something went wrong");
    }
}`,
    codeKind: 'excerpt',
    mistakes: [
      ['Writing try/catch in every controller method.', 'Throw meaningful exceptions and handle them once in a @RestControllerAdvice.'],
      ['Returning e.getMessage() or stack traces for unexpected errors.', 'Log the full exception; send a generic message with 500.'],
      ['Mapping every error to 500.', 'Use 400 for bad input, 404 for missing, 409 for conflicts, 500 only for real bugs.'],
      ['Inventing a new error JSON shape in every handler.', 'Use ProblemDetail so all errors share one standard format.'],
    ],
    quiz: [
      { prompt: 'Handlers exist for RuntimeException and OrderNotFoundException. Which runs for OrderNotFoundException?', options: ['The RuntimeException handler', 'The OrderNotFoundException handler (closest match)', 'Both, in order'], answer: 1, why: 'Spring picks the most specific matching exception type.' },
      { prompt: 'What does @RestControllerAdvice add compared to @ExceptionHandler inside one controller?', options: ['It makes handlers apply to all controllers', 'It makes exceptions checked', 'It disables logging'], answer: 0, why: 'Handlers in an advice class are global. A handler inside a controller only covers that controller.' },
      { prompt: 'What is ProblemDetail?', options: ['A logging framework', 'Spring 6 class for the standard error JSON (RFC 7807/9457)', 'A JPA exception'], answer: 1, why: 'ProblemDetail models the standard body with type, title, status, detail and instance.' },
      { prompt: 'An unexpected NullPointerException happens. What should the client receive?', options: ['500 with the full stack trace to help debugging', '500 with a short safe message; the stack trace goes to server logs', '200 with an empty body'], answer: 1, why: 'Stack traces leak internals. Log them on the server and return a generic 500.' },
    ],
    deep: ['mvc'],
  },
  {
    id: 'jpa-basics', track: 'Spring', unit: '11. Data and transactions', title: 'JPA basics: Java classes as database tables',
    summary: 'An @Entity class maps to a table; Spring Data writes the repository code and SQL for you.',
    why: 'Databases store rows in tables. Your Java code works with objects. With plain JDBC you write SQL by hand and copy each column into a field, again and again. JPA maps classes to tables once, so you save and load objects instead.',
    explain: [
      'ORM means object-relational mapping. One class maps to one table. One object maps to one row. One field maps to one column.',
      'JPA is the Java standard for ORM (package jakarta.persistence). It is only a set of interfaces and annotations. Hibernate is the library that implements it. Spring Boot uses Hibernate 6 by default.',
      '@Entity marks a class as a table. @Id marks the primary key. @GeneratedValue lets the database or Hibernate create the id. IDENTITY uses an auto-increment column. SEQUENCE uses a database sequence and allows batch inserts.',
      'JPA needs a no-argument constructor (it can be protected). Hibernate uses it to create objects when it reads rows.',
      'Spring Data JPA goes one step further. You write only an interface that extends JpaRepository<Customer, Long>. At startup Spring creates the class for you as a proxy. You get save, findById, findAll, deleteById, count and paging for free.',
      'Derived query methods: Spring reads the method name and builds the query. findByEmail becomes "where email = ?". findByNameContainingIgnoreCase becomes a case-insensitive LIKE. A typo in the name fails at startup, which is good. For anything complex, write @Query with JPQL.',
      'Layers in one line each. JDBC: you write SQL and map rows by hand. JPA/Hibernate: you map classes and Hibernate writes SQL. Spring Data: Spring also writes the repository code.',
    ],
    terms: [
      ['ORM', 'Object-relational mapping: matching classes to tables and objects to rows.'],
      ['JDBC', 'The low-level Java API to send SQL to a database and read rows back.'],
      ['JPA', 'Jakarta Persistence: the standard annotations and interfaces for ORM in Java.'],
      ['Hibernate', 'The most used JPA implementation; the default in Spring Boot.'],
      ['Entity', 'A class marked @Entity whose objects are stored as rows.'],
      ['JpaRepository', 'A Spring Data interface that gives CRUD and paging methods without writing code.'],
      ['JPQL', 'A query language like SQL, but it uses entity and field names instead of table and column names.'],
    ],
    analogy: 'A translator between two countries. Your code speaks "objects", the database speaks "tables". JPA is the dictionary rules, Hibernate is the translator who uses them, and Spring Data is the assistant who writes common letters for you when you only give the subject line (the method name).',
    scenes: [
      { line: 1, title: 'Class maps to table', caption: 'Each field of the entity maps to a column of the customers table.', zones: [
        { label: 'Java class', boxes: [{ id: 'cid', text: 'Long id (@Id)', to: 'tid' }, { id: 'cem', text: 'String email', to: 'tem' }, { id: 'cnm', text: 'String name', to: 'tnm' }] },
        { label: 'Table customers', boxes: [{ id: 'tid', text: 'id BIGINT PRIMARY KEY' }, { id: 'tem', text: 'email VARCHAR UNIQUE NOT NULL' }, { id: 'tnm', text: 'name VARCHAR' }] },
      ] },
      { line: 17, title: 'Spring writes the repository', caption: 'You wrote only an interface. At startup Spring Data creates a proxy that implements it.', zones: [
        { label: 'Your code', boxes: [{ id: 'iface', text: 'interface CustomerRepository', tone: 'muted' }] },
        { label: 'Spring container', boxes: [{ id: 'proxy', text: 'Proxy implementing the interface', tone: 'new', to: 'impl' }, { id: 'impl', text: 'SimpleJpaRepository (save, find...)', tone: 'new' }] },
      ] },
      { line: 18, title: 'Method name becomes a query', caption: 'findByEmail is parsed at startup. Calling it runs one SELECT with a parameter.', zones: [
        { label: 'Call', boxes: [{ id: 'call', text: 'repo.findByEmail("a@x.com")', tone: 'active', to: 'sql' }] },
        { label: 'Hibernate', boxes: [{ id: 'sql', text: 'select ... from customers where email=?', tone: 'new', to: 'row' }] },
        { label: 'Database', boxes: [{ id: 'row', text: 'row (1, a@x.com, Asha)', tone: 'active' }] },
      ] },
      { line: 28, title: 'save() inserts', caption: 'save() on a new object makes Hibernate send an INSERT. The database creates the id and Hibernate puts it in the object.', zones: [
        { label: 'Heap', boxes: [{ id: 'obj', text: 'Customer(id=null, a@x.com)', tone: 'active', to: 'ins' }] },
        { label: 'Hibernate', boxes: [{ id: 'ins', text: 'insert into customers ...', tone: 'new', to: 'db' }] },
        { label: 'Database', boxes: [{ id: 'db', text: 'new row, id = 1', tone: 'new' }, { id: 'back', text: 'object now has id = 1', tone: 'active' }] },
      ] },
    ],
    code: `@Entity                                             // this class maps to a table
@Table(name = "customers")
class Customer {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY) // DB creates the id
    private Long id;

    @Column(nullable = false, unique = true)
    private String email;

    private String name;                            // column "name" by default

    protected Customer() {}                         // JPA needs a no-arg constructor
    Customer(String email, String name) { this.email = email; this.name = name; }
}

interface CustomerRepository extends JpaRepository<Customer, Long> {
    Optional<Customer> findByEmail(String email);   // SQL generated from the name
    List<Customer> findByNameContainingIgnoreCase(String part);
}

@Service
class CustomerService {
    private final CustomerRepository repo;
    CustomerService(CustomerRepository repo) { this.repo = repo; }

    Customer register(String email, String name) {
        return repo.save(new Customer(email, name)); // INSERT INTO customers ...
    }
}`,
    codeKind: 'excerpt',
    mistakes: [
      ['Saying "JPA and Hibernate are the same thing".', 'JPA is the standard (interfaces). Hibernate is one implementation of it.'],
      ['Forgetting the no-arg constructor or making the entity final.', 'Keep a protected no-arg constructor and a non-final class so Hibernate can create objects and proxies.'],
      ['Using spring.jpa.hibernate.ddl-auto=update in production.', 'Manage schema changes with Flyway or Liquibase migrations.'],
      ['Writing very long derived method names.', 'Switch to @Query with JPQL when the name stops being readable.'],
    ],
    quiz: [
      { prompt: 'What is Hibernate in relation to JPA?', options: ['A competing standard', 'An implementation of the JPA standard', 'A Spring Data module'], answer: 1, why: 'JPA defines the API. Hibernate implements it and generates the SQL.' },
      { prompt: 'You declare findByEmail(String email) in a JpaRepository. Who writes the query?', options: ['You must write it in XML', 'Spring Data derives it from the method name', 'The database guesses it'], answer: 1, why: 'Spring Data parses derived method names at startup and builds the query.' },
      { prompt: 'You only wrote interface CustomerRepository. How does it work at run time?', options: ['Spring creates a proxy that implements it', 'Java interfaces can run without classes', 'The compiler generates a class'], answer: 0, why: 'Spring Data creates a proxy backed by SimpleJpaRepository at startup.' },
    ],
    deep: ['jpa'],
  },
  {
    id: 'entity-lifecycle', track: 'Spring', unit: '11. Data and transactions', title: 'Entity lifecycle and the persistence context',
    summary: 'Entities move between transient, managed, detached and removed; managed ones are tracked and saved automatically.',
    why: 'You change a field on a loaded entity and it is saved without calling save(). Another time you change a field and nothing is saved. This feels like magic until you see the persistence context: the box that tracks objects.',
    explain: [
      'The persistence context is a map inside Hibernate. Its key is entity type + id, and its value is the Java object. It lives for one transaction in a normal Spring app. The EntityManager is the API you use to work with it.',
      'Transient (new): you wrote new Customer(...). Hibernate does not know it. Nothing is in the database.',
      'Managed: after persist() or after loading with find() or a query, the object is in the context. Hibernate also keeps a snapshot copy of its loaded values.',
      'First-level cache: asking for the same id again returns the same object from the map. No second SELECT runs, and == is true. One id, one object per context.',
      'Dirty checking: at flush time Hibernate compares each managed object with its snapshot. If a field changed, it sends an UPDATE. So you do not need save() for a managed entity.',
      'Detached: after detach(), clear(), or when the transaction ends, the object is no longer tracked. Changes are ignored. merge() copies a detached object\'s values onto a managed instance and returns that instance. Removed: remove() schedules a DELETE.',
      'Flush sends the pending SQL to the database. Commit makes it permanent. A flush can still be rolled back. Hibernate flushes automatically before commit and before queries that need fresh data. With IDENTITY ids, persist() inserts right away, because it needs the id.',
    ],
    terms: [
      ['Persistence context', 'Hibernate\'s per-transaction map of id -> managed object. Also called the first-level cache.'],
      ['EntityManager', 'The JPA API to persist, find, merge, remove and flush entities.'],
      ['Managed', 'An entity tracked by the persistence context; its changes are saved automatically.'],
      ['Detached', 'An entity that was managed but no longer is; its changes are ignored.'],
      ['Dirty checking', 'Comparing managed objects with their snapshot to find changed fields.'],
      ['Flush', 'Sending pending INSERT/UPDATE/DELETE statements to the database, before commit.'],
    ],
    analogy: 'A library desk with a register (persistence context). A book you bought yourself is unknown to the library (transient). Once registered it is tracked (managed), and the librarian notices any notes you scribble in it and copies them into the catalogue at closing time (dirty checking at flush). If you take it home, it leaves the register (detached): your notes are not recorded unless you bring it back to be copied in (merge).',
    scenes: [
      { line: 8, title: 'Transient object', caption: 'new Customer(...) is only a Java object on the heap. The context and the database know nothing.', zones: [
        { label: 'Heap', boxes: [{ id: 'c', text: 'Customer c (name=Asha, id=null)', tone: 'new' }] },
        { label: 'Persistence context', boxes: [{ id: 'pc', text: '(empty)', tone: 'muted' }] },
        { label: 'Database', boxes: [{ id: 'db', text: 'customers: no row', tone: 'muted' }] },
      ] },
      { line: 9, title: 'persist(): now managed', caption: 'The context stores Customer#1 -> c plus a snapshot. With IDENTITY, the INSERT runs now to get the id.', zones: [
        { label: 'Heap', boxes: [{ id: 'c', text: 'Customer c (name=Asha, id=1)', tone: 'active' }] },
        { label: 'Persistence context', boxes: [{ id: 'entry', text: 'Customer#1 -> c', tone: 'new', to: 'c' }, { id: 'snap', text: 'snapshot: name=Asha', tone: 'new' }] },
        { label: 'Database', boxes: [{ id: 'db', text: 'row 1: Asha', tone: 'new' }] },
      ] },
      { line: 11, title: 'find() hits the cache', caption: 'Customer#1 is already in the map. find() returns the same object. No SELECT is sent.', zones: [
        { label: 'Stack', boxes: [{ id: 'same', text: 'same', tone: 'new', to: 'c' }] },
        { label: 'Heap', boxes: [{ id: 'c', text: 'Customer c (id=1)', tone: 'active' }] },
        { label: 'Persistence context', boxes: [{ id: 'entry', text: 'Customer#1 -> c (cache hit)', tone: 'active', to: 'c' }] },
        { label: 'Database', boxes: [{ id: 'db', text: 'no query sent', tone: 'muted' }] },
      ] },
      { line: 15, title: 'Dirty checking at flush', caption: 'At flush Hibernate compares c with its snapshot. name changed, so it sends an UPDATE. No save() needed.', zones: [
        { label: 'Heap', boxes: [{ id: 'c', text: 'Customer c (name=Asha K)', tone: 'active' }] },
        { label: 'Persistence context', boxes: [{ id: 'snap', text: 'snapshot name=Asha (differs!)', tone: 'active', to: 'db' }] },
        { label: 'Database', boxes: [{ id: 'db', text: 'update customers set name=? (Asha K)', tone: 'new' }] },
      ] },
      { line: 18, title: 'Detached: changes ignored', caption: 'detach() removes c from the map. Changing it now sends nothing to the database.', zones: [
        { label: 'Heap', boxes: [{ id: 'c', text: 'Customer c (name=Offline edit)', tone: 'active' }] },
        { label: 'Persistence context', boxes: [{ id: 'entry', text: 'Customer#1 removed from map', tone: 'gone' }] },
        { label: 'Database', boxes: [{ id: 'db', text: 'row 1: Asha K (unchanged)', tone: 'muted' }] },
      ] },
      { line: 20, title: 'merge() and remove()', caption: 'merge() copies c\'s values onto a managed instance, back. remove(back) schedules a DELETE that runs at flush/commit.', zones: [
        { label: 'Heap', boxes: [{ id: 'c', text: 'c (still detached)', tone: 'muted', to: 'back' }, { id: 'back', text: 'back (managed copy)', tone: 'new' }] },
        { label: 'Persistence context', boxes: [{ id: 'entry', text: 'Customer#1 -> back (REMOVED)', tone: 'gone', to: 'back' }] },
        { label: 'Database', boxes: [{ id: 'db', text: 'delete from customers where id=1', tone: 'gone' }] },
      ] },
    ],
    code: `@Service
class CustomerService {
    @PersistenceContext
    private EntityManager em;

    @Transactional
    public void demo() {
        Customer c = new Customer("a@x.com", "Asha");   // TRANSIENT: just a Java object
        em.persist(c);                                  // MANAGED: tracked by the context

        Customer same = em.find(Customer.class, c.getId()); // from the cache, no SELECT
        System.out.println(same == c);                  // true: one object per id

        c.setName("Asha K");                            // no save() call needed
        em.flush();                                     // dirty checking -> UPDATE sent now

        em.detach(c);                                   // DETACHED: no longer tracked
        c.setName("Offline edit");                      // nothing is sent to the DB

        Customer back = em.merge(c);                    // values copied onto a managed copy
        em.remove(back);                                // REMOVED: DELETE at flush
    }                                                   // commit: flush + COMMIT
}`,
    codeKind: 'excerpt',
    mistakes: [
      ['Calling save() after every change "to be safe".', 'Inside a transaction, managed entities are saved by dirty checking. save() is needed for new objects.'],
      ['Changing a detached entity and expecting an UPDATE.', 'Load it inside the transaction, or merge() it and use the returned managed object.'],
      ['Using the argument after merge() instead of the return value.', 'merge() returns the managed instance; the argument stays detached.'],
      ['Thinking flush() commits.', 'Flush only sends SQL. Commit makes it permanent; rollback can still undo a flush.'],
    ],
    quiz: [
      { prompt: 'Inside one transaction you call em.find(Customer.class, 1) twice. How many SELECTs run?', options: ['Two', 'One; the second call hits the persistence context', 'Zero'], answer: 1, why: 'The first-level cache returns the same managed object for the same id inside one context.' },
      { prompt: 'In a @Transactional method you load a customer and call setName("X"), with no save(). What happens at commit?', options: ['Nothing; you must call save()', 'Hibernate detects the change and sends an UPDATE', 'An exception is thrown'], answer: 1, why: 'The entity is managed, so dirty checking finds the change at flush.' },
      { prompt: 'Which state ignores your changes?', options: ['Managed', 'Detached', 'Removed before flush'], answer: 1, why: 'A detached entity is not tracked. Changes are lost unless you merge it.' },
      { prompt: 'What is the difference between flush and commit?', options: ['They are the same', 'Flush sends SQL; commit makes it permanent', 'Commit sends SQL; flush makes it permanent'], answer: 1, why: 'Flush writes pending SQL inside the transaction. Commit ends the transaction and makes changes durable.' },
    ],
    deep: ['jpa'],
  },
  {
    id: 'lazy-eager-nplus1', track: 'Spring', unit: '11. Data and transactions', title: 'Lazy vs eager loading and the N+1 query problem',
    summary: 'Related data can load now or later; loading it later in a loop causes N+1 queries, fixed with fetch joins.',
    why: 'An order has a customer and a list of items. Loading everything always is slow. Loading on demand is faster, but a simple loop can then fire hundreds of hidden queries. This is the most common JPA performance bug, and interviewers love it.',
    explain: [
      'Relationships: @ManyToOne means many orders belong to one customer. @OneToMany means one order has many items. mappedBy says which side owns the foreign key column.',
      'Eager loading fetches the related data together with the entity. Lazy loading fetches it only when your code first touches it. JPA defaults: ToOne (@ManyToOne, @OneToOne) is EAGER. ToMany (@OneToMany, @ManyToMany) is LAZY.',
      'Lazy loading uses proxies. A lazy customer field holds a generated subclass object with only the id. A lazy list holds a Hibernate PersistentBag that is empty until used. The first real access runs a SELECT.',
      'That SELECT needs an open persistence context. If you touch a lazy field after the transaction is closed, you get LazyInitializationException. This often happens in a controller or in Jackson serialization.',
      'N+1: you run 1 query to load N orders. Then a loop touches order.items, which runs 1 more query per order. 100 orders means 101 queries. Each is fast alone, but together they are slow.',
      'Fixes: JOIN FETCH in a @Query loads orders and items in one SQL. @EntityGraph(attributePaths = "items") does the same declaratively. hibernate.default_batch_fetch_size loads lazy items for many orders in one IN query. A DTO projection selects only the columns you need.',
      'Good default: make every relationship LAZY, including @ManyToOne. Then fetch exactly what each use case needs. Turn on SQL logging in development to count queries.',
    ],
    terms: [
      ['Eager loading', 'Related data is loaded at the same time as the entity.'],
      ['Lazy loading', 'Related data is loaded only when your code first uses it.'],
      ['Hibernate proxy', 'A placeholder object that loads real data on first access.'],
      ['LazyInitializationException', 'Error when a lazy field is used after the persistence context is closed.'],
      ['N+1 problem', '1 query for a list, then 1 extra query per item: N+1 in total.'],
      ['JOIN FETCH', 'JPQL that loads an entity and its relation in a single SQL join.'],
    ],
    analogy: 'Ordering books from a warehouse. Eager is getting every book a customer ever bought delivered with the customer file, even if you never read them. Lazy is getting a slip "ask the warehouse when needed" (proxy). N+1 is a clerk who walks to the warehouse once per slip instead of carrying one list for all of them (JOIN FETCH or batch fetching).',
    scenes: [
      { line: 24, title: 'Query 1: load the orders', caption: 'findAll() runs one SELECT. Each Order\'s items field is an unloaded collection.', zones: [
        { label: 'Heap', boxes: [{ id: 'o1', text: 'Order#1 items = [not loaded]', tone: 'new' }, { id: 'o2', text: 'Order#2 items = [not loaded]', tone: 'new' }, { id: 'o3', text: 'Order#3 items = [not loaded]', tone: 'new' }] },
        { label: 'SQL log', boxes: [{ id: 'q1', text: '1: select * from orders', tone: 'active' }] },
      ] },
      { line: 26, title: 'First access fires a query', caption: 'o.items.size() touches the lazy list of Order#1. Hibernate runs a SELECT for its items.', zones: [
        { label: 'Heap', boxes: [{ id: 'o1', text: 'Order#1 items = [3 items]', tone: 'active', to: 'q2' }, { id: 'o2', text: 'Order#2 items = [not loaded]', tone: 'muted' }, { id: 'o3', text: 'Order#3 items = [not loaded]', tone: 'muted' }] },
        { label: 'SQL log', boxes: [{ id: 'q1', text: '1: select * from orders', tone: 'muted' }, { id: 'q2', text: '2: select items where order_id=1', tone: 'new' }] },
      ] },
      { line: 26, title: 'N+1 queries', caption: 'The loop repeats this for every order. 3 orders gave 1 + 3 = 4 queries; 1000 orders would give 1001.', zones: [
        { label: 'Heap', boxes: [{ id: 'o1', text: 'Order#1 items loaded', tone: 'muted' }, { id: 'o2', text: 'Order#2 items loaded', tone: 'active' }, { id: 'o3', text: 'Order#3 items loaded', tone: 'active' }] },
        { label: 'SQL log', boxes: [{ id: 'q1', text: '1: select * from orders', tone: 'muted' }, { id: 'q2', text: '2: items where order_id=1', tone: 'muted' }, { id: 'q3', text: '3: items where order_id=2', tone: 'new' }, { id: 'q4', text: '4: items where order_id=3', tone: 'new' }] },
      ] },
      { line: 6, title: 'Outside a transaction', caption: 'If the transaction already closed, touching a lazy proxy throws LazyInitializationException.', zones: [
        { label: 'Controller (no transaction)', boxes: [{ id: 'call', text: 'order.customer.getName()', tone: 'active', to: 'px' }] },
        { label: 'Heap', boxes: [{ id: 'px', text: 'Customer proxy (only id = 7)', tone: 'active' }] },
        { label: 'Persistence context', boxes: [{ id: 'pc', text: 'closed', tone: 'gone' }, { id: 'err', text: 'LazyInitializationException', tone: 'gone' }] },
      ] },
      { line: 15, title: 'Fix: JOIN FETCH', caption: 'One SQL with a join loads orders and their items together. The loop now sends no more queries.', zones: [
        { label: 'SQL log', boxes: [{ id: 'q1', text: 'select o, i from orders join items', tone: 'new', to: 'o1' }] },
        { label: 'Heap', boxes: [{ id: 'o1', text: 'Order#1 items loaded', tone: 'active' }, { id: 'o2', text: 'Order#2 items loaded', tone: 'active' }, { id: 'o3', text: 'Order#3 items loaded', tone: 'active' }] },
      ] },
    ],
    code: `@Entity @Table(name = "orders")
class Order {
    @Id @GeneratedValue Long id;
    String status;

    @ManyToOne(fetch = FetchType.LAZY)           // default for ToOne is EAGER
    Customer customer;

    @OneToMany(mappedBy = "order")              // default for ToMany is LAZY
    List<OrderItem> items = new ArrayList<>();
}

interface OrderRepository extends JpaRepository<Order, Long> {
    @Query("select o from Order o join fetch o.items")
    List<Order> findAllWithItems();              // fix 1: one query with a JOIN

    @EntityGraph(attributePaths = "items")
    List<Order> findByStatus(String status);     // fix 2: same idea, declarative
}

// inside a @Transactional(readOnly = true) service method:
int countItems() {
    int total = 0;
    List<Order> orders = orderRepo.findAll();    // 1 query: select * from orders
    for (Order o : orders) {
        total += o.items.size();                 // +1 query per order: N+1!
    }
    return total;
}
// fix 3: spring.jpa.properties.hibernate.default_batch_fetch_size: 50`,
    codeKind: 'excerpt',
    mistakes: [
      ['Switching everything to EAGER to avoid LazyInitializationException.', 'Keep LAZY and fetch what each use case needs with JOIN FETCH or @EntityGraph.'],
      ['Leaving @ManyToOne at its EAGER default.', 'Set fetch = FetchType.LAZY on ToOne relations too.'],
      ['Returning entities to Jackson, which then walks lazy fields.', 'Map to DTOs inside the transaction.'],
      ['Never looking at the SQL log.', 'Enable SQL logging in development and count queries per request.'],
    ],
    quiz: [
      { prompt: 'What are the JPA default fetch types?', options: ['Everything LAZY', 'ToOne EAGER, ToMany LAZY', 'ToOne LAZY, ToMany EAGER'], answer: 1, why: '@ManyToOne/@OneToOne default to EAGER; @OneToMany/@ManyToMany default to LAZY.' },
      { prompt: 'You load 50 orders and read order.items in a loop (lazy). How many queries?', options: ['1', '2', '51'], answer: 2, why: '1 query for the orders plus 1 per order for its items: N+1 = 51.' },
      { prompt: 'Why does LazyInitializationException happen?', options: ['The database is down', 'A lazy proxy is used after its persistence context closed', 'The entity has no id'], answer: 1, why: 'A lazy proxy needs an open session to run its SELECT. Outside the transaction it cannot.' },
      { prompt: 'Which is NOT a fix for N+1?', options: ['JOIN FETCH', '@EntityGraph', 'Calling save() inside the loop'], answer: 2, why: 'JOIN FETCH, @EntityGraph, batch size and DTO projections reduce queries. save() does not.' },
    ],
    deep: ['jpa'],
  },
  {
    id: 'transactional', track: 'Spring', unit: '11. Data and transactions', title: '@Transactional: all or nothing, through a proxy',
    summary: 'A proxy begins a transaction, calls your method, then commits, or rolls back on a runtime exception.',
    why: 'A money transfer has two steps: take from A, add to B. If the app crashes in between, money disappears. You need both steps to succeed together or fail together. Writing begin/commit/rollback by hand everywhere is noisy and easy to forget.',
    explain: [
      'A transaction groups SQL statements into one unit. ACID in simple words. Atomic: all or nothing. Consistent: rules like constraints still hold. Isolated: others do not see half-done work. Durable: once committed, it survives a crash.',
      '@Transactional asks Spring to manage this for you. At startup Spring wraps your bean in a proxy. Other beans receive the proxy, not your real object.',
      'When someone calls transfer(), the proxy runs first. It asks the transaction manager to begin. Then it calls your real method. If the method returns normally, the proxy commits. If it throws, the proxy may roll back.',
      'Default rollback rule: roll back on RuntimeException and Error. Checked exceptions (like IOException) still COMMIT by default. Use rollbackFor = Exception.class to change that. If you catch the exception inside the method, the proxy never sees it and commits.',
      'Self-invocation trap: a call like this.transfer() inside the same class skips the proxy. No transaction starts. Private methods are never proxied either. Fix it by moving the method to another bean, or by using TransactionTemplate to run code in a transaction by hand.',
      'readOnly = true is a hint for queries. Hibernate skips dirty checking and the driver may use a read-only connection. It is faster for reads. It does not block writes by itself on every database.',
      'In Spring Boot with JPA, the transaction manager is JpaTransactionManager. One transaction holds one database connection and one persistence context on the current thread.',
    ],
    terms: [
      ['Transaction', 'A group of database changes that succeed together or fail together.'],
      ['ACID', 'Atomic, Consistent, Isolated, Durable: the four promises of a transaction.'],
      ['Commit', 'Make the transaction\'s changes permanent.'],
      ['Rollback', 'Undo every change made in the transaction.'],
      ['Transaction manager', 'The Spring object that begins, commits and rolls back (JpaTransactionManager for JPA).'],
      ['Proxy', 'A wrapper object Spring puts in front of your bean to run extra code before and after each call.'],
      ['Self-invocation', 'A method calling another method of the same object through this, which skips the proxy.'],
    ],
    analogy: 'A bank teller window (the proxy). You hand your request to the teller, who opens a ledger page (begin), does the steps (your method), and signs it (commit). If anything goes wrong, the teller tears the page out (rollback). If you walk into the back office and do it yourself (self-invocation), there is no teller and no ledger page.',
    scenes: [
      { line: 6, title: 'A proxy is created', caption: 'Because of @Transactional, the container wraps TransferService in a proxy. The controller holds the proxy.', zones: [
        { label: 'Controller', boxes: [{ id: 'ctl', text: 'TransferController', to: 'proxy' }] },
        { label: 'Proxy', boxes: [{ id: 'proxy', text: 'TransferService$$SpringCGLIB', tone: 'new', to: 'real' }] },
        { label: 'Real bean', boxes: [{ id: 'real', text: 'TransferService', tone: 'muted' }] },
      ] },
      { line: 7, title: 'Proxy begins', caption: 'The proxy asks the transaction manager to begin. A connection is taken with auto-commit off.', zones: [
        { label: 'Proxy', boxes: [{ id: 'proxy', text: 'TransactionInterceptor', tone: 'active', to: 'tm' }] },
        { label: 'Transaction manager', boxes: [{ id: 'tm', text: 'JpaTransactionManager: begin', tone: 'new', to: 'db' }] },
        { label: 'Database', boxes: [{ id: 'db', text: 'connection, autocommit = false', tone: 'new' }] },
      ] },
      { line: 11, title: 'Work inside the transaction', caption: 'Both accounts change. The UPDATEs are pending and invisible to others until commit.', zones: [
        { label: 'Real bean', boxes: [{ id: 'real', text: 'transfer(1, 2, 500)', tone: 'active', to: 'u1' }] },
        { label: 'Database (uncommitted)', boxes: [{ id: 'u1', text: 'A: 1000 -> 500', tone: 'new' }, { id: 'u2', text: 'B: 200 -> 700', tone: 'new' }] },
      ] },
      { line: 12, title: 'Runtime exception: rollback', caption: 'The method throws IllegalStateException. The proxy rolls back, so both updates disappear.', zones: [
        { label: 'Real bean', boxes: [{ id: 'real', text: 'throws IllegalStateException', tone: 'gone', to: 'proxy' }] },
        { label: 'Proxy', boxes: [{ id: 'proxy', text: 'RuntimeException -> rollback', tone: 'active', to: 'db' }] },
        { label: 'Database', boxes: [{ id: 'db', text: 'A: 1000, B: 200 (as before)', tone: 'active' }] },
      ] },
      { line: 15, title: 'Checked exception: commit!', caption: 'By default a checked exception does not roll back. rollbackFor = Exception.class changes that.', zones: [
        { label: 'Real bean', boxes: [{ id: 'real', text: 'throws IOException', tone: 'gone', to: 'proxy' }] },
        { label: 'Proxy', boxes: [{ id: 'proxy', text: 'default: commit; rollbackFor: rollback', tone: 'active' }] },
      ] },
      { line: 22, title: 'Self-invocation skips the proxy', caption: 'batch() calls this.transfer(). The call never passes the proxy, so no transaction begins.', zones: [
        { label: 'Proxy', boxes: [{ id: 'proxy', text: 'proxy (not involved)', tone: 'muted' }] },
        { label: 'Real bean', boxes: [{ id: 'batch', text: 'batch()', tone: 'active', to: 'tr' }, { id: 'tr', text: 'this.transfer(): no transaction!', tone: 'gone' }] },
      ] },
    ],
    code: `@Service
class TransferService {
    private final AccountRepository accounts;
    TransferService(AccountRepository accounts) { this.accounts = accounts; }

    @Transactional                                   // proxy: begin -> call -> commit/rollback
    public void transfer(long from, long to, long amount) {
        Account a = accounts.findById(from).orElseThrow();
        Account b = accounts.findById(to).orElseThrow();
        a.withdraw(amount);                          // dirty checking -> UPDATE
        b.deposit(amount);                           // dirty checking -> UPDATE
        if (amount > 10_000) throw new IllegalStateException("Limit"); // rolls back both
    }

    @Transactional(rollbackFor = Exception.class)    // also roll back checked exceptions
    public void importFile(Path file) throws IOException { /* ... */ }

    @Transactional(readOnly = true)                  // hint: skip dirty checking
    public long total() { return accounts.count(); }

    public void batch() {
        transfer(1, 2, 50);                          // this.transfer(): NO proxy, NO transaction
    }
}`,
    codeKind: 'excerpt',
    mistakes: [
      ['Calling a @Transactional method from the same class and expecting a transaction.', 'Call it through another bean (the proxy), or use TransactionTemplate.'],
      ['Putting @Transactional on a private method.', 'Proxies cannot intercept private methods. Use a public method on a Spring bean.'],
      ['Catching the exception inside the method and expecting rollback.', 'Let it propagate, or call TransactionAspectSupport.currentTransactionStatus().setRollbackOnly().'],
      ['Assuming checked exceptions roll back.', 'They commit by default. Add rollbackFor = Exception.class when needed.'],
    ],
    quiz: [
      { prompt: 'A @Transactional method throws IOException (checked). What happens by default?', options: ['Rollback', 'Commit', 'The transaction stays open'], answer: 1, why: 'Default rollback is only for RuntimeException and Error. Use rollbackFor for checked exceptions.' },
      { prompt: 'Method a() calls this.b() in the same bean. b() has @Transactional, a() does not. Does b() run in a transaction?', options: ['Yes, always', 'No, the call skips the proxy', 'Only if b() is private'], answer: 1, why: 'Transactions are applied by the proxy. An internal this-call goes straight to the real object.' },
      { prompt: 'Which part actually begins and commits the transaction?', options: ['Your method body', 'The proxy, using the transaction manager', 'The JVM'], answer: 1, why: 'The proxy\'s TransactionInterceptor calls the PlatformTransactionManager around your method.' },
      { prompt: 'What does readOnly = true mainly do?', options: ['Makes the method faster for reads (e.g. no dirty checking)', 'Forbids SELECT queries', 'Turns off the proxy'], answer: 0, why: 'It is an optimization hint. Hibernate skips dirty checking; drivers may optimize too.' },
    ],
    deep: ['transactions', 'proxy'],
  },
  {
    id: 'propagation-isolation', track: 'Spring', unit: '11. Data and transactions', title: 'Propagation, isolation and locking',
    summary: 'Propagation decides how transactions nest; isolation decides what concurrent transactions can see; locks stop lost updates.',
    why: 'Real methods call other transactional methods. Should the inner one join the outer, or have its own? Two users may also change the same row at once. Without rules, one update can silently overwrite the other or read half-finished data.',
    explain: [
      'Propagation answers: "a transaction may already be running; what should this method do?" REQUIRED (default): join it, or start one if none exists. REQUIRES_NEW: pause (suspend) the outer one and start a fresh, independent one.',
      'NESTED: run inside the outer one using a savepoint, so the inner part can roll back alone. It needs a JDBC savepoint-capable manager. SUPPORTS: join if one exists, else run without. MANDATORY: one must exist, else throw. NEVER: throw if one exists. NOT_SUPPORTED: suspend any outer one.',
      'Classic trap with REQUIRED: the inner method throws a RuntimeException, and the outer method catches it. The shared transaction is already marked rollback-only. When the outer tries to commit, Spring throws UnexpectedRollbackException.',
      'REQUIRES_NEW is great for audit logs that must be saved even if the main work fails. It uses a second database connection while the first waits.',
      'Isolation controls what one transaction sees of others. Dirty read: you see data another transaction has not committed. Non-repeatable read: you read a row twice and get different values. Phantom read: you run a query twice and get new rows.',
      'Levels: READ_UNCOMMITTED prevents nothing. READ_COMMITTED prevents dirty reads. REPEATABLE_READ also prevents non-repeatable reads. SERIALIZABLE prevents all three. The default is the database\'s own: READ_COMMITTED for PostgreSQL and Oracle, REPEATABLE_READ for MySQL InnoDB.',
      'Locking stops lost updates. Optimistic: add @Version. The UPDATE includes "where version = ?". If someone changed it first, 0 rows match and you get an OptimisticLockException. Pessimistic: @Lock(PESSIMISTIC_WRITE) runs SELECT ... FOR UPDATE and makes others wait. Use optimistic when conflicts are rare.',
    ],
    terms: [
      ['Propagation', 'Rule for what a @Transactional method does when a transaction already exists.'],
      ['Suspend', 'Pause the outer transaction while an inner, independent one runs.'],
      ['Savepoint', 'A marker inside a transaction you can roll back to without undoing everything.'],
      ['Isolation level', 'How much one transaction can see of other, unfinished transactions.'],
      ['Optimistic locking', 'No lock while reading; a version check at update time detects conflicts.'],
      ['Pessimistic locking', 'Lock the row when reading (SELECT ... FOR UPDATE) so others must wait.'],
    ],
    analogy: 'A shared notebook. REQUIRED is writing on the same page as your colleague: if the page is torn out, both lose their notes. REQUIRES_NEW is starting your own page that survives even if theirs is torn out. Isolation is how much you can peek at others\' pencil drafts. Optimistic locking is writing a page number on your copy and refusing to save if the page number changed; pessimistic locking is taking the notebook away until you are done.',
    scenes: [
      { line: 7, title: 'Outer transaction T1 begins', caption: 'placeOrder() starts T1 with REQUIRED. The order INSERT is pending in T1.', zones: [
        { label: 'Thread', boxes: [{ id: 'po', text: 'placeOrder()', tone: 'active', to: 't1' }] },
        { label: 'Transactions', boxes: [{ id: 't1', text: 'T1 (REQUIRED): insert order', tone: 'new' }] },
        { label: 'Database', boxes: [{ id: 'db', text: 'nothing committed yet', tone: 'muted' }] },
      ] },
      { line: 17, title: 'REQUIRES_NEW suspends T1', caption: 'audit.log() goes through its proxy. T1 is paused and a new T2 starts on another connection.', zones: [
        { label: 'Thread', boxes: [{ id: 'lg', text: 'audit.log()', tone: 'active', to: 't2' }] },
        { label: 'Transactions', boxes: [{ id: 't1', text: 'T1 suspended', tone: 'muted' }, { id: 't2', text: 'T2 (REQUIRES_NEW): insert audit', tone: 'new' }] },
        { label: 'Database', boxes: [{ id: 'db', text: 'nothing committed yet', tone: 'muted' }] },
      ] },
      { line: 18, title: 'T2 commits on its own', caption: 'log() returns, T2 commits, and T1 resumes. The audit row is now permanent.', zones: [
        { label: 'Transactions', boxes: [{ id: 't1', text: 'T1 resumed', tone: 'active' }, { id: 't2', text: 'T2 committed', tone: 'muted', to: 'audit' }] },
        { label: 'Database', boxes: [{ id: 'audit', text: 'audit row (committed)', tone: 'new' }] },
      ] },
      { line: 11, title: 'T1 rolls back, audit survives', caption: 'placeOrder throws. T1 rolls back the order. T2 already committed, so the audit row stays.', zones: [
        { label: 'Transactions', boxes: [{ id: 't1', text: 'T1 rolled back', tone: 'gone' }] },
        { label: 'Database', boxes: [{ id: 'order', text: 'order row: gone', tone: 'gone' }, { id: 'audit', text: 'audit row: kept', tone: 'active' }] },
        { label: 'If audit used REQUIRED', boxes: [{ id: 'alt', text: 'it joins T1 and is rolled back too', tone: 'muted' }] },
      ] },
      { line: 25, title: 'Optimistic lock conflict', caption: 'Two users read version 3. The first UPDATE wins and sets version 4. The second matches 0 rows and fails.', zones: [
        { label: 'User A', boxes: [{ id: 'a', text: 'update ... where version=3', tone: 'active', to: 'row' }] },
        { label: 'User B', boxes: [{ id: 'b', text: 'update ... where version=3: 0 rows', tone: 'gone' }, { id: 'ex', text: 'OptimisticLockException', tone: 'gone' }] },
        { label: 'Database', boxes: [{ id: 'row', text: 'Product stock=9, version=4', tone: 'new' }] },
      ] },
      { line: 28, title: 'Isolation: dirty read', caption: 'T2 changed stock but has not committed. Under READ_UNCOMMITTED, T1 can see that value. READ_COMMITTED and above prevent it.', zones: [
        { label: 'T2 (uncommitted)', boxes: [{ id: 'w', text: 'set stock = 0', tone: 'active', to: 'row' }] },
        { label: 'Database row', boxes: [{ id: 'row', text: 'stock: committed 9, pending 0', tone: 'active' }] },
        { label: 'T1 reads', boxes: [{ id: 'r1', text: 'READ_UNCOMMITTED sees 0 (dirty)', tone: 'gone' }, { id: 'r2', text: 'READ_COMMITTED sees 9', tone: 'new' }] },
      ] },
    ],
    code: `@Service
class OrderService {
    private final AuditService audit;
    private final OrderRepository orders;
    OrderService(AuditService audit, OrderRepository orders) { this.audit = audit; this.orders = orders; }

    @Transactional                                       // REQUIRED (default): join or start
    public void placeOrder(Order o) {
        orders.save(o);
        audit.log("order placed");                       // runs in its OWN transaction
        throw new IllegalStateException("payment failed"); // order rolls back, audit stays
    }
}

@Service
class AuditService {
    @Transactional(propagation = Propagation.REQUIRES_NEW) // suspend outer, start new
    public void log(String msg) { /* insert audit row */ }  // commits when it returns
}

@Entity
class Product {
    @Id Long id;
    int stock;
    @Version long version;     // optimistic lock: update ... where id=? and version=?
}

// @Transactional(isolation = Isolation.REPEATABLE_READ)
// Default isolation = the database's: PostgreSQL/Oracle READ_COMMITTED, MySQL REPEATABLE_READ`,
    codeKind: 'excerpt',
    mistakes: [
      ['Expecting REQUIRES_NEW to work when called from the same class.', 'Propagation is applied by the proxy. Put the method in another bean.'],
      ['Catching an inner REQUIRED failure and expecting the outer to commit.', 'The shared transaction is rollback-only; you get UnexpectedRollbackException. Use REQUIRES_NEW or do not catch.'],
      ['Using SERIALIZABLE everywhere "for safety".', 'It is slow and causes more conflicts. Use the default and add @Version where lost updates matter.'],
      ['Read-modify-write of a counter with no locking.', 'Use @Version (optimistic) or PESSIMISTIC_WRITE, or an atomic SQL update.'],
    ],
    quiz: [
      { prompt: 'Outer method (REQUIRED) calls an inner REQUIRES_NEW method that commits; then the outer throws. What is saved?', options: ['Nothing', 'Only the inner method\'s changes', 'Everything'], answer: 1, why: 'REQUIRES_NEW committed independently. Only the outer transaction rolls back.' },
      { prompt: 'Which anomaly does READ_COMMITTED prevent?', options: ['Dirty read', 'Phantom read', 'Non-repeatable read'], answer: 0, why: 'READ_COMMITTED never shows uncommitted data. Non-repeatable and phantom reads are still possible.' },
      { prompt: 'Which propagation throws if no transaction exists?', options: ['SUPPORTS', 'MANDATORY', 'NEVER'], answer: 1, why: 'MANDATORY requires an existing transaction. NEVER throws if one does exist.' },
      { prompt: 'Two users update the same @Version entity at once. What happens to the second?', options: ['It overwrites the first silently', 'Its UPDATE matches 0 rows and an optimistic lock exception is thrown', 'It waits forever'], answer: 1, why: 'The version changed after the first update, so the second where version = ? finds no row.' },
    ],
    deep: ['transactions'],
  },
  {
    id: 'security-basics', track: 'Spring', unit: '12. Security', title: 'Spring Security basics: a chain of filters in front of your app',
    summary: 'Security filters check who you are (authentication) and what you may do (authorization) before any controller runs.',
    why: 'Every endpoint must know who is calling and whether they are allowed. Checking this inside each controller is repetitive and one forgotten check is a breach. Spring Security puts the checks in one place, in front of all your code.',
    explain: [
      'Authentication answers "who are you?" by checking a password or token. Authorization answers "what can you do?" by checking roles or permissions. Authentication always comes first.',
      'Spring Security is a set of servlet filters that run before the DispatcherServlet. Tomcat knows one filter, DelegatingFilterProxy. It hands the request to a Spring bean called FilterChainProxy. FilterChainProxy picks the first SecurityFilterChain whose pattern matches the request.',
      'A SecurityFilterChain is an ordered list of filters. Examples: one that loads the security context, CsrfFilter, BasicAuthenticationFilter (reads the Authorization header), ExceptionTranslationFilter (turns errors into 401/403), and AuthorizationFilter (checks your URL rules, last).',
      'You build a chain with a SecurityFilterChain bean and HttpSecurity. authorizeHttpRequests sets URL rules, checked top to bottom, first match wins. httpBasic() or formLogin() choose how users log in.',
      'To check a password, an AuthenticationManager uses a UserDetailsService to load the user by username. A PasswordEncoder then compares the typed password with the stored hash. Store passwords only as BCrypt hashes, never as plain text. BCrypt is slow on purpose and adds a random salt.',
      'After success, the logged-in user (an Authentication object) is stored in the SecurityContextHolder. By default it is a ThreadLocal, so any code on the same request thread can read it.',
      '401 Unauthorized means "we do not know who you are": log in. 403 Forbidden means "we know you, but you are not allowed". In Spring Boot, adding the starter alone secures every endpoint and prints a generated password at startup.',
    ],
    terms: [
      ['Authentication', 'Proving who you are, e.g. with a password or a token.'],
      ['Authorization', 'Deciding what an authenticated user is allowed to do.'],
      ['SecurityFilterChain', 'An ordered list of security filters for matching requests, defined as a bean.'],
      ['UserDetailsService', 'Loads a user (username, password hash, roles) by username.'],
      ['PasswordEncoder', 'Hashes passwords and checks a typed password against the hash. Use BCrypt.'],
      ['SecurityContextHolder', 'Holds the current user\'s Authentication for this request thread.'],
      ['ThreadLocal', 'A variable where each thread sees its own value.'],
    ],
    analogy: 'An office building. The ID check at the entrance is authentication. Your badge colour deciding which floors you can enter is authorization. The row of guards at the door is the filter chain. The employee register is the UserDetailsService, and the fingerprint scanner is the PasswordEncoder. The badge clipped to your shirt while you walk inside is the SecurityContextHolder. "No badge" is 401; "wrong floor" is 403.',
    scenes: [
      { line: 6, title: 'Filters in front of Spring MVC', caption: 'Tomcat calls DelegatingFilterProxy. It forwards to FilterChainProxy, which picks the matching SecurityFilterChain.', zones: [
        { label: 'Tomcat', boxes: [{ id: 'req', text: 'GET /admin/users', tone: 'active', to: 'dfp' }] },
        { label: 'Servlet filters', boxes: [{ id: 'dfp', text: 'DelegatingFilterProxy', to: 'fcp' }, { id: 'fcp', text: 'FilterChainProxy', tone: 'active', to: 'chain' }] },
        { label: 'SecurityFilterChain', boxes: [{ id: 'chain', text: 'context, CSRF, Basic auth, ...', tone: 'new' }, { id: 'authz', text: 'AuthorizationFilter (last)', tone: 'muted' }] },
        { label: 'Spring MVC', boxes: [{ id: 'ds', text: 'DispatcherServlet (not yet)', tone: 'muted' }] },
      ] },
      { line: 12, title: 'Authenticate the caller', caption: 'BasicAuthenticationFilter reads "asha:secret". The user is loaded and the password is checked against the BCrypt hash.', zones: [
        { label: 'SecurityFilterChain', boxes: [{ id: 'basic', text: 'BasicAuthenticationFilter', tone: 'active', to: 'am' }] },
        { label: 'Authentication', boxes: [{ id: 'am', text: 'AuthenticationManager', to: 'uds' }, { id: 'uds', text: 'UserDetailsService: load asha', tone: 'new', to: 'pe' }, { id: 'pe', text: 'BCrypt matches("secret", hash)', tone: 'new' }] },
      ] },
      { line: 30, title: 'Remember the user', caption: 'On success, an Authentication for asha with ROLE_USER is stored in the SecurityContextHolder for this thread.', zones: [
        { label: 'Request thread', boxes: [{ id: 'th', text: 'http-nio-8080-exec-3', to: 'ctx' }] },
        { label: 'SecurityContextHolder', boxes: [{ id: 'ctx', text: 'Authentication: asha [ROLE_USER]', tone: 'new' }] },
      ] },
      { line: 10, title: 'Authorize: 403', caption: '/admin/** needs ROLE_ADMIN. asha is known but only has ROLE_USER, so the answer is 403 Forbidden.', zones: [
        { label: 'SecurityContextHolder', boxes: [{ id: 'ctx', text: 'asha [ROLE_USER]', to: 'authz' }] },
        { label: 'SecurityFilterChain', boxes: [{ id: 'authz', text: 'AuthorizationFilter: /admin/** ADMIN?', tone: 'active', to: 'r' }] },
        { label: 'Client', boxes: [{ id: 'r', text: '403 Forbidden', tone: 'gone' }] },
        { label: 'Spring MVC', boxes: [{ id: 'ds', text: 'controller never runs', tone: 'gone' }] },
      ] },
      { line: 11, title: 'No credentials: 401', caption: 'A request with no Authorization header is anonymous. anyRequest().authenticated() fails, so the answer is 401.', zones: [
        { label: 'Client', boxes: [{ id: 'req', text: 'GET /orders (no header)', tone: 'active', to: 'authz' }] },
        { label: 'SecurityFilterChain', boxes: [{ id: 'authz', text: 'anonymous -> not authenticated', tone: 'active', to: 'r' }] },
        { label: 'Response', boxes: [{ id: 'r', text: '401 + WWW-Authenticate: Basic', tone: 'gone' }] },
      ] },
      { line: 9, title: 'Allowed: on to the controller', caption: 'ravi has ROLE_ADMIN, or the URL is permitAll. The request finally reaches DispatcherServlet.', zones: [
        { label: 'SecurityFilterChain', boxes: [{ id: 'authz', text: 'AuthorizationFilter: granted', tone: 'active', to: 'ds' }] },
        { label: 'Spring MVC', boxes: [{ id: 'ds', text: 'DispatcherServlet', tone: 'new', to: 'ctl' }, { id: 'ctl', text: 'AdminController', tone: 'new' }] },
      ] },
    ],
    code: `@Configuration
@EnableWebSecurity
class SecurityConfig {

    @Bean
    SecurityFilterChain api(HttpSecurity http) throws Exception {
        http
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/public/**", "/actuator/health").permitAll()
                .requestMatchers("/admin/**").hasRole("ADMIN")
                .anyRequest().authenticated())        // first match wins, top to bottom
            .httpBasic(Customizer.withDefaults());
        return http.build();
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();          // slow, salted hash
    }

    @Bean
    UserDetailsService users(PasswordEncoder enc) {  // real apps: load users from the DB
        return new InMemoryUserDetailsManager(
            User.withUsername("asha").password(enc.encode("secret")).roles("USER").build(),
            User.withUsername("ravi").password(enc.encode("secret")).roles("ADMIN").build());
    }
}

// Anywhere later on the same request thread:
// Authentication auth = SecurityContextHolder.getContext().getAuthentication();`,
    codeKind: 'excerpt',
    mistakes: [
      ['Storing passwords in plain text or with MD5/SHA-1.', 'Use BCryptPasswordEncoder (or Argon2). Never decrypt; only compare hashes.'],
      ['Putting anyRequest() before more specific matchers.', 'Rules are checked top to bottom. Put specific paths first and anyRequest() last.'],
      ['Mixing up 401 and 403.', '401 = not authenticated (who are you?). 403 = authenticated but not allowed.'],
      ['Checking roles by hand inside every controller.', 'Use URL rules in the SecurityFilterChain and method security for fine-grained checks.'],
    ],
    quiz: [
      { prompt: 'Where does Spring Security run relative to your controllers?', options: ['Inside each controller method', 'As servlet filters before the DispatcherServlet', 'After the response is sent'], answer: 1, why: 'DelegatingFilterProxy -> FilterChainProxy -> SecurityFilterChain all run before Spring MVC.' },
      { prompt: 'A logged-in user without ROLE_ADMIN calls /admin/users. Which status?', options: ['401', '403', '404'], answer: 1, why: 'The user is known (authenticated) but not allowed (authorization failed): 403.' },
      { prompt: 'Which component loads a user by username?', options: ['PasswordEncoder', 'UserDetailsService', 'DispatcherServlet'], answer: 1, why: 'UserDetailsService loads the user; PasswordEncoder only compares passwords.' },
      { prompt: 'Where does code later in the request find the current user?', options: ['SecurityContextHolder', 'A static field you set yourself', 'The HTTP session only'], answer: 0, why: 'After authentication, the Authentication is stored in the SecurityContextHolder (thread-local by default).' },
    ],
    deep: ['security', 'security-chains', 'security-authentication', 'api-security'],
  },
  {
    id: 'sessions-jwt-oauth', track: 'Spring', unit: '12. Security', title: 'Sessions, JWT and OAuth2/OIDC in simple steps',
    summary: 'A session means the server remembers you; a JWT is a signed token you carry; OAuth2 lets a trusted server issue those tokens.',
    why: 'HTTP forgets everything between requests. After login, the app must still know who you are on the next call. There are two main ways: the server remembers you, or you carry signed proof. Many apps also want one central login server instead of handling passwords themselves.',
    explain: [
      'Session: after login the server creates a session object in its memory and sends a cookie, usually JSESSIONID. The browser sends that cookie on every request, and the server looks you up. Logout is easy: delete the session. With many servers, sessions must be shared, for example with Spring Session and Redis.',
      'JWT: after login you receive a token. You send it in a header: Authorization: Bearer <token>. A JWT has three parts, header.payload.signature, each Base64URL-encoded. The payload holds claims like sub (user), exp (expiry), iss (issuer) and scope.',
      'The payload is only encoded, not encrypted. Anyone can read it, so never put secrets in it. The signature is what makes it safe. If anyone changes one character, the signature check fails.',
      'The server checks the signature and expiry on every request and keeps no session. This is called stateless, and it scales easily. The downside: a JWT cannot be cancelled easily before it expires. So keep access tokens short-lived (minutes) and use refresh tokens to get new ones.',
      'OAuth2 has four roles. Resource owner: the user. Client: the app that wants access. Authorization server: the login server that issues tokens, like Keycloak, Okta or Google. Resource server: your API that accepts tokens.',
      'Authorization code flow: the client sends the user to the authorization server. The user logs in there and agrees. The server redirects back with a short one-time code. The client exchanges the code for tokens in a back-channel call. Browser and mobile apps also use PKCE: a one-time secret proving the same app started and finished the flow.',
      'OIDC (OpenID Connect) adds login on top of OAuth2. It returns an ID token, a JWT about who the user is, for the client. The access token is for calling APIs. In Spring, .oauth2ResourceServer(o -> o.jwt(...)) makes your API validate Bearer JWTs using the issuer\'s public keys.',
    ],
    terms: [
      ['Session', 'Server-side memory of a logged-in user, found through a cookie like JSESSIONID.'],
      ['JWT', 'JSON Web Token: a signed token with claims, format header.payload.signature.'],
      ['Claim', 'One piece of information inside a JWT, like sub (user id) or exp (expiry time).'],
      ['Stateless', 'The server keeps no login memory; each request carries everything needed.'],
      ['OAuth2', 'A standard for letting an authorization server issue access tokens to apps.'],
      ['OIDC', 'OpenID Connect: OAuth2 plus an ID token that says who the user is.'],
      ['Resource server', 'An API that accepts and validates access tokens.'],
    ],
    analogy: 'A session is a cloakroom: you get a numbered ticket (cookie) and the cloakroom keeps your coat (session data). A JWT is a signed festival wristband: guards just check the stamp (signature) and the date (exp) without calling anyone. OAuth2 is the festival ticket office (authorization server) that issues wristbands, so each stage (resource server) does not sell tickets itself.',
    scenes: [
      { title: 'Session: server remembers', caption: 'The browser sends only a cookie. The server looks up the session in its own memory.', zones: [
        { label: 'Browser', boxes: [{ id: 'ck', text: 'Cookie: JSESSIONID=8F2A', tone: 'active', to: 'store' }] },
        { label: 'Server memory', boxes: [{ id: 'store', text: '8F2A -> asha [ROLE_USER]', tone: 'new' }] },
        { label: 'Problem', boxes: [{ id: 'p', text: 'server 2 does not know 8F2A', tone: 'muted' }] },
      ] },
      { title: 'Auth code flow: login and code', caption: 'The client redirects you to the authorization server. You log in there, then you are sent back with a one-time code.', zones: [
        { label: 'User + browser', boxes: [{ id: 'u', text: 'Asha clicks "Log in"', tone: 'active', to: 'as' }] },
        { label: 'Authorization server', boxes: [{ id: 'as', text: 'login page + consent', tone: 'active', to: 'code' }] },
        { label: 'Client app', boxes: [{ id: 'code', text: 'redirect ?code=xyz', tone: 'new' }] },
      ] },
      { title: 'Code becomes tokens', caption: 'The client exchanges the code for tokens over a direct back-channel call.', zones: [
        { label: 'Client app', boxes: [{ id: 'code', text: 'POST /token (code + PKCE)', tone: 'active', to: 'as' }] },
        { label: 'Authorization server', boxes: [{ id: 'as', text: 'checks code, signs tokens', tone: 'active' }] },
        { label: 'Tokens', boxes: [{ id: 'at', text: 'access token (JWT, ~5 min)', tone: 'new' }, { id: 'it', text: 'ID token (OIDC: who you are)', tone: 'new' }, { id: 'rt', text: 'refresh token', tone: 'new' }] },
      ] },
      { line: 11, title: 'API validates the JWT', caption: 'The resource server checks the signature with the issuer\'s public key, then exp and iss. No session is created.', zones: [
        { label: 'Request', boxes: [{ id: 'req', text: 'Authorization: Bearer eyJ...', tone: 'active', to: 'f' }] },
        { label: 'Resource server', boxes: [{ id: 'f', text: 'BearerTokenAuthenticationFilter', to: 'dec' }, { id: 'dec', text: 'JwtDecoder: signature, exp, iss', tone: 'active', to: 'ctx' }] },
        { label: 'Auth server keys', boxes: [{ id: 'jwks', text: 'public keys (JWKS) fetched once', tone: 'muted' }] },
        { label: 'SecurityContext', boxes: [{ id: 'ctx', text: 'JwtAuthenticationToken(sub=asha)', tone: 'new' }] },
      ] },
      { line: 19, title: 'Controller reads the claims', caption: '@AuthenticationPrincipal gives you the decoded Jwt. sub and scope come from the token.', zones: [
        { label: 'SecurityContext', boxes: [{ id: 'ctx', text: 'Jwt sub=asha scope="orders.read"', to: 'ctl' }] },
        { label: 'Controller', boxes: [{ id: 'ctl', text: 'me(jwt) -> {"user":"asha",...}', tone: 'new' }] },
      ] },
      { line: 25, title: 'Tampered or expired: 401', caption: 'Changing the payload breaks the signature. An old token fails the exp check. Both get 401.', zones: [
        { label: 'Request', boxes: [{ id: 'req', text: 'payload edited: role=ADMIN', tone: 'gone', to: 'dec' }] },
        { label: 'Resource server', boxes: [{ id: 'dec', text: 'signature mismatch', tone: 'gone', to: 'r' }] },
        { label: 'Response', boxes: [{ id: 'r', text: '401 Unauthorized', tone: 'gone' }] },
      ] },
    ],
    code: `// application.yml
// spring.security.oauth2.resourceserver.jwt.issuer-uri: https://auth.example.com/realms/shop

@Configuration
class ApiSecurity {
    @Bean
    SecurityFilterChain api(HttpSecurity http) throws Exception {
        http
            .authorizeHttpRequests(a -> a.anyRequest().authenticated())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults())); // validate Bearer JWTs
        return http.build();
    }
}

@RestController
class MeController {
    @GetMapping("/me")
    Map<String, Object> me(@AuthenticationPrincipal Jwt jwt) {
        return Map.of("user", jwt.getSubject(), "scope", jwt.getClaimAsString("scope"));
    }
}

// GET /me
// Authorization: Bearer eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJhc2hhIn0.c2lnbmF0dXJl`,
    codeKind: 'excerpt',
    mistakes: [
      ['Putting passwords or secrets inside a JWT payload.', 'The payload is only Base64URL-encoded. Anyone can read it. Put only non-secret claims.'],
      ['Issuing JWTs that live for days with no way to revoke them.', 'Use short-lived access tokens plus refresh tokens.'],
      ['Using the ID token to call APIs.', 'The ID token is for the client to know the user. Send the access token to APIs.'],
      ['Writing your own JWT parsing and signature code.', 'Use Spring\'s oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults())) with the issuer-uri.'],
    ],
    quiz: [
      { prompt: 'What makes a JWT trustworthy?', options: ['It is encrypted so nobody can read it', 'Its signature, which breaks if any part is changed', 'It is stored in the server session'], answer: 1, why: 'The payload is readable. The signature proves the issuer created it and nobody changed it.' },
      { prompt: 'In OAuth2, which role is your REST API that accepts access tokens?', options: ['Client', 'Authorization server', 'Resource server'], answer: 2, why: 'The resource server hosts the protected API and validates tokens.' },
      { prompt: 'What does OIDC add to OAuth2?', options: ['An ID token that tells the client who the user is', 'Password storage', 'CSRF tokens'], answer: 0, why: 'OIDC is the login layer. Its ID token carries identity claims.' },
      { prompt: 'Why is JWT auth called stateless?', options: ['The server keeps no session; each request carries the signed token', 'Tokens never expire', 'It uses no HTTP headers'], answer: 0, why: 'The server verifies each token on its own and stores no login memory.' },
    ],
    deep: ['oauth-oidc', 'resource-server'],
  },
  {
    id: 'cors-csrf', track: 'Spring', unit: '12. Security', title: 'CORS and CSRF: two browser problems that sound alike',
    summary: 'CORS lets the browser ask your server whether another site may call it; CSRF protection stops evil sites from using your cookies.',
    why: 'Your React app on one domain calls your API on another, and the browser blocks it with a CORS error. Separately, a malicious site could make your browser send a request with your login cookie. Both come from browser rules, and mixing them up leads to insecure "fixes".',
    explain: [
      'An origin is scheme + host + port, like https://shop.example.com:443. The same-origin policy is a browser rule. JavaScript from one origin cannot read responses from another origin unless that server allows it.',
      'CORS is how the server gives that permission. For "non-simple" requests, like a JSON POST or a request with an Authorization header, the browser first sends a preflight. That is an OPTIONS request carrying Origin and Access-Control-Request-Method headers.',
      'If the server replies with a matching Access-Control-Allow-Origin, the browser sends the real request. If not, the browser blocks the response. CORS is enforced only by browsers. curl and Postman ignore it, so CORS is not a server-side security wall.',
      'In Spring, call http.cors(Customizer.withDefaults()) and define a CorsConfigurationSource bean. The no-argument http.cors() was deprecated in Security 6.1 and removed in 7. List exact origins. Never combine allowed origin "*" with allowCredentials(true); browsers and Spring reject that.',
      'CSRF (cross-site request forgery) is different. You are logged in to bank.com with a cookie. You visit evil.com, which has a hidden form that POSTs to bank.com/transfer. Your browser attaches your bank cookie automatically, so the bank thinks you sent it.',
      'The defense is a CSRF token. The server gives your real page a random token. Every POST, PUT, PATCH or DELETE must send it back, as a form field or a header like X-XSRF-TOKEN. evil.com cannot read it because of the same-origin policy. Spring Security enables this by default (CsrfFilter). Cookies marked SameSite help too, because browsers skip them on most cross-site requests.',
      'Stateless APIs that use a Bearer JWT in the Authorization header often disable CSRF. The browser never adds that header automatically. But if your login lives in a cookie, including a JWT stored in a cookie, keep CSRF protection on.',
    ],
    terms: [
      ['Origin', 'Scheme + host + port of a page, e.g. https://shop.example.com.'],
      ['Same-origin policy', 'Browser rule: scripts cannot read responses from a different origin.'],
      ['CORS', 'Cross-Origin Resource Sharing: headers by which a server allows other origins.'],
      ['Preflight', 'An OPTIONS request the browser sends first to ask for CORS permission.'],
      ['CSRF', 'Cross-Site Request Forgery: an attacker site makes your browser send a request with your cookies.'],
      ['CSRF token', 'A random secret the real page must send back; attacker sites cannot read it.'],
    ],
    analogy: 'CORS is a guest asking the doorman (browser) to phone the house owner (server): "may visitors from shop.example.com come in?" The owner says yes or no. CSRF is a con artist who slips a signed request into your bag; the shop sees your membership card (cookie) and obeys. The CSRF token is a secret word printed only on your genuine order form, which the con artist cannot see.',
    scenes: [
      { title: 'Same-origin policy blocks reads', caption: 'A script from shop.example.com calls api.example.com. Without CORS headers, the browser hides the response.', zones: [
        { label: 'Browser: shop.example.com', boxes: [{ id: 'js', text: 'fetch("https://api.example.com")', tone: 'active', to: 'api' }] },
        { label: 'api.example.com', boxes: [{ id: 'api', text: 'responds (no CORS headers)', tone: 'muted' }] },
        { label: 'Result', boxes: [{ id: 'err', text: 'browser: CORS error, response hidden', tone: 'gone' }] },
      ] },
      { line: 16, title: 'Preflight asks permission', caption: 'The browser sends OPTIONS with Origin. Spring\'s CORS filter answers with the allowed origin and methods.', zones: [
        { label: 'Browser', boxes: [{ id: 'pre', text: 'OPTIONS Origin: shop.example.com', tone: 'active', to: 'cors' }] },
        { label: 'Spring Security', boxes: [{ id: 'cors', text: 'CorsFilter checks config', tone: 'active', to: 'ok' }] },
        { label: 'Response', boxes: [{ id: 'ok', text: 'Allow-Origin: shop.example.com', tone: 'new' }] },
      ] },
      { line: 21, title: 'Real request goes through', caption: 'Permission granted, so the browser sends the real POST and lets the script read the answer.', zones: [
        { label: 'Browser', boxes: [{ id: 'post', text: 'POST /api/orders (JSON)', tone: 'active', to: 'api' }] },
        { label: 'API', boxes: [{ id: 'api', text: '201 Created + CORS headers', tone: 'new' }] },
      ] },
      { title: 'CSRF attack attempt', caption: 'You are logged in to bank.com. evil.com auto-submits a form to bank.com, and the browser attaches your cookie.', zones: [
        { label: 'evil.com page', boxes: [{ id: 'form', text: 'hidden form POST /transfer', tone: 'active', to: 'req' }] },
        { label: 'Browser', boxes: [{ id: 'req', text: 'POST + Cookie: SESSION=abc', tone: 'active', to: 'csrf' }] },
        { label: 'bank.com', boxes: [{ id: 'csrf', text: 'CsrfFilter: token missing', tone: 'gone' }, { id: 'r', text: '403 Forbidden', tone: 'gone' }] },
      ] },
      { line: 7, title: 'Real page sends the token', caption: 'Your genuine page received a CSRF token and sends it back. The token matches, so the request is allowed.', zones: [
        { label: 'bank.com page', boxes: [{ id: 'page', text: 'POST + X-XSRF-TOKEN: 7f3c...', tone: 'active', to: 'csrf' }] },
        { label: 'bank.com', boxes: [{ id: 'csrf', text: 'CsrfFilter: token matches', tone: 'new', to: 'ctl' }, { id: 'ctl', text: 'transfer runs', tone: 'new' }] },
      ] },
      { line: 26, title: 'Bearer-token API', caption: 'The browser never adds an Authorization header by itself, so evil.com cannot forge it. Such APIs often disable CSRF.', zones: [
        { label: 'evil.com', boxes: [{ id: 'f', text: 'forged POST (no Bearer token)', tone: 'gone', to: 'api' }] },
        { label: 'Stateless API', boxes: [{ id: 'api', text: '401: no token', tone: 'gone' }, { id: 'ok', text: 'real app: Authorization: Bearer ...', tone: 'new' }] },
      ] },
    ],
    code: `@Configuration
class WebSecurity {
    @Bean
    SecurityFilterChain chain(HttpSecurity http) throws Exception {
        http
            .cors(Customizer.withDefaults())          // uses the CorsConfigurationSource bean
            .csrf(Customizer.withDefaults())          // ON by default: keep it for cookie logins
            .authorizeHttpRequests(a -> a.anyRequest().authenticated())
            .formLogin(Customizer.withDefaults());    // session cookie app
        return http.build();
    }

    @Bean
    CorsConfigurationSource corsSource() {
        CorsConfiguration c = new CorsConfiguration();
        c.setAllowedOrigins(List.of("https://shop.example.com")); // exact origin, not "*"
        c.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE"));
        c.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-XSRF-TOKEN"));
        c.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource src = new UrlBasedCorsConfigurationSource();
        src.registerCorsConfiguration("/api/**", c);
        return src;
    }
}

// Stateless Bearer-JWT API (no cookies):
//   http.csrf(csrf -> csrf.disable())`,
    codeKind: 'excerpt',
    mistakes: [
      ['Thinking CORS protects your API from curl or other servers.', 'CORS is enforced only by browsers. Protect the API with authentication and authorization.'],
      ['Allowing origin "*" together with credentials.', 'List the exact trusted origins.'],
      ['Disabling CSRF in a cookie or session based app because a tutorial did.', 'Keep CSRF on whenever the browser sends login cookies automatically.'],
      ['Calling CORS and CSRF the same thing.', 'CORS = reading cross-origin responses. CSRF = forged requests that ride on your cookies.'],
    ],
    quiz: [
      { prompt: 'Who enforces CORS?', options: ['The server firewall', 'The browser', 'The database'], answer: 1, why: 'The browser checks the CORS headers and decides whether the script may read the response.' },
      { prompt: 'What is a preflight request?', options: ['An OPTIONS request the browser sends to ask for CORS permission', 'A login request', 'A request that carries the CSRF token'], answer: 0, why: 'For non-simple requests the browser sends OPTIONS first and checks the Allow headers.' },
      { prompt: 'Why can a stateless API using Authorization: Bearer tokens usually disable CSRF?', options: ['JWTs are encrypted', 'The browser never attaches that header automatically, so another site cannot forge it', 'CORS already blocks all requests'], answer: 1, why: 'CSRF relies on credentials the browser adds automatically, like cookies. A Bearer header is not added automatically.' },
      { prompt: 'Why can evil.com not just copy the CSRF token?', options: ['The same-origin policy stops it from reading your bank page', 'The token is in the URL', 'It is encrypted with BCrypt'], answer: 0, why: 'evil.com cannot read pages or responses from bank.com, so it never learns the token.' },
    ],
    deep: ['browser-security'],
  },
  {
    id: 'method-security', track: 'Spring', unit: '12. Security', title: 'Method security: @PreAuthorize on service methods',
    summary: '@PreAuthorize checks roles, authorities or ownership right before a method runs, through a proxy.',
    why: 'URL rules are coarse: "/orders/** needs login". But often the rule is "only admins can delete" or "you can read only your own orders". Such rules belong next to the business method, so they hold no matter which controller or job calls it.',
    explain: [
      '@EnableMethodSecurity turns on method-level checks (Spring Security 6; it replaces the old @EnableGlobalMethodSecurity). @PreAuthorize and @PostAuthorize are enabled by default.',
      '@PreAuthorize("...") holds a SpEL expression checked before the method runs. If it is false, Spring throws AccessDeniedException and the method body never runs. The client gets 403, or 401 if not logged in.',
      'An authority is any permission string, like "orders:read". A role is just an authority whose name starts with "ROLE_". hasRole(\'ADMIN\') checks for "ROLE_ADMIN". hasAuthority(\'orders:read\') checks the exact string. .roles("ADMIN") in the user builder stores "ROLE_ADMIN".',
      'Ownership checks use method arguments with #name. "#username == authentication.name" lets users see only their own data. @PostAuthorize runs after the method and can check returnObject, for example its owner field.',
      'Like @Transactional, it works through a proxy around the bean. Calling a secured method from inside the same class (this.method()) skips the check.',
      'Use both layers. URL rules in the SecurityFilterChain block broad areas early. Method rules guard each business action, even when it is called from a scheduler or another service.',
    ],
    terms: [
      ['@EnableMethodSecurity', 'Turns on @PreAuthorize and related annotations by wrapping beans in security proxies.'],
      ['@PreAuthorize', 'Checks an expression before a method runs; denies the call if false.'],
      ['Authority', 'A permission string the user has, like "orders:read" or "ROLE_ADMIN".'],
      ['Role', 'An authority with the "ROLE_" prefix; hasRole(\'X\') checks "ROLE_X".'],
      ['SpEL', 'Spring Expression Language: small expressions in strings, like "hasRole(\'ADMIN\')".'],
      ['AccessDeniedException', 'Thrown when an authorization check fails; turned into 403.'],
      ['Proxy', 'A wrapper object Spring puts in front of your bean to run extra code before and after each call.'],
    ],
    analogy: 'A bank vault room. The building entrance checks you have a staff badge (URL rules). Inside, each vault door has its own guard (the proxy) who reads a rule card (@PreAuthorize): "managers only" or "only the account owner". Even someone who got into the building cannot open a vault without passing that door\'s check.',
    scenes: [
      { line: 2, title: 'Security proxy is created', caption: '@EnableMethodSecurity makes Spring wrap OrderService in a proxy that checks the annotations.', zones: [
        { label: 'Controller', boxes: [{ id: 'ctl', text: 'OrderController', to: 'proxy' }] },
        { label: 'Proxy', boxes: [{ id: 'proxy', text: 'AuthorizationManager interceptor', tone: 'new', to: 'real' }] },
        { label: 'Real bean', boxes: [{ id: 'real', text: 'OrderService', tone: 'muted' }] },
      ] },
      { line: 8, title: 'USER calls deleteOrder: denied', caption: 'asha has only ROLE_USER. hasRole(\'ADMIN\') is false, so AccessDeniedException is thrown and the method never runs.', zones: [
        { label: 'SecurityContext', boxes: [{ id: 'ctx', text: 'asha [ROLE_USER]', to: 'proxy' }] },
        { label: 'Proxy', boxes: [{ id: 'proxy', text: 'hasRole(\'ADMIN\')? false', tone: 'active', to: 'r' }] },
        { label: 'Real bean', boxes: [{ id: 'real', text: 'deleteOrder() not called', tone: 'gone' }] },
        { label: 'Client', boxes: [{ id: 'r', text: '403 Forbidden', tone: 'gone' }] },
      ] },
      { line: 9, title: 'ADMIN calls deleteOrder: allowed', caption: 'ravi has ROLE_ADMIN. The check passes and the proxy calls the real method.', zones: [
        { label: 'SecurityContext', boxes: [{ id: 'ctx', text: 'ravi [ROLE_ADMIN]', to: 'proxy' }] },
        { label: 'Proxy', boxes: [{ id: 'proxy', text: 'hasRole(\'ADMIN\')? true', tone: 'active', to: 'real' }] },
        { label: 'Real bean', boxes: [{ id: 'real', text: 'deleteOrder(42) runs', tone: 'new' }] },
      ] },
      { line: 14, title: 'Ownership check', caption: 'asha asks for ravi\'s orders. #username is "ravi", authentication.name is "asha", and she is not admin, so it is denied.', zones: [
        { label: 'Call', boxes: [{ id: 'call', text: 'ordersOf("ravi") by asha', tone: 'active', to: 'proxy' }] },
        { label: 'Proxy', boxes: [{ id: 'proxy', text: '"ravi" == "asha"? false', tone: 'active' }, { id: 'adm', text: 'hasRole(\'ADMIN\')? false', tone: 'active' }] },
        { label: 'Result', boxes: [{ id: 'r', text: 'AccessDeniedException', tone: 'gone' }, { id: 'ok', text: 'ordersOf("asha") would pass', tone: 'muted' }] },
      ] },
      { line: 17, title: '@PostAuthorize checks the result', caption: 'The method runs first and loads the order. Then the proxy checks returnObject.owner against the user.', zones: [
        { label: 'Real bean', boxes: [{ id: 'real', text: 'byId(5) -> Order(5, owner=ravi)', tone: 'active', to: 'proxy' }] },
        { label: 'Proxy', boxes: [{ id: 'proxy', text: 'owner == "asha"? false', tone: 'active', to: 'r' }] },
        { label: 'Client', boxes: [{ id: 'r', text: '403, order not returned', tone: 'gone' }] },
      ] },
    ],
    code: `@Configuration
@EnableMethodSecurity                              // turns on @PreAuthorize / @PostAuthorize
class MethodSecurityConfig {}

@Service
class OrderService {

    @PreAuthorize("hasRole('ADMIN')")              // needs authority "ROLE_ADMIN"
    public void deleteOrder(long id) { /* ... */ }

    @PreAuthorize("hasAuthority('orders:read')")   // exact authority string
    public List<Order> all() { return List.of(); }

    @PreAuthorize("#username == authentication.name or hasRole('ADMIN')")
    public List<Order> ordersOf(String username) { return List.of(); } // ownership

    @PostAuthorize("returnObject.owner == authentication.name")
    public Order byId(long id) { return load(id); } // check AFTER loading

    private Order load(long id) { return new Order(id, "ravi"); }
}

record Order(long id, String owner) {}`,
    codeKind: 'excerpt',
    mistakes: [
      ['Writing hasRole(\'ROLE_ADMIN\') or storing "ADMIN" and checking hasRole.', 'hasRole adds the ROLE_ prefix for you. Store "ROLE_ADMIN" (roles("ADMIN") does this) and check hasRole(\'ADMIN\').'],
      ['Calling a secured method from the same class and expecting a check.', 'Self-invocation skips the proxy. Call it through another bean.'],
      ['Using @PostAuthorize on methods that change data.', 'It checks after the method ran, so the change already happened. Use @PreAuthorize.'],
      ['Relying only on URL rules for per-user data.', 'Add ownership checks at the method level.'],
    ],
    quiz: [
      { prompt: 'hasRole(\'ADMIN\') checks for which authority string?', options: ['ADMIN', 'ROLE_ADMIN', 'admin'], answer: 1, why: 'hasRole adds the ROLE_ prefix. hasAuthority checks the exact string.' },
      { prompt: 'A @PreAuthorize check fails. What happens to the method body?', options: ['It runs, then the result is hidden', 'It never runs; AccessDeniedException is thrown', 'It runs with a null user'], answer: 1, why: '@PreAuthorize is checked by the proxy before the call. Failure throws before the method runs.' },
      { prompt: 'How do you let users read only their own orders?', options: ['@PreAuthorize("#username == authentication.name")', 'A URL rule /orders/** authenticated()', '@EnableWebSecurity'], answer: 0, why: 'The expression compares the method argument with the logged-in user name.' },
      { prompt: 'Why might a @PreAuthorize check be skipped?', options: ['The method is called with this. from the same class', 'The method is public', 'The bean is a @Service'], answer: 0, why: 'Method security runs in the proxy. Internal calls go straight to the real object.' },
    ],
    deep: ['security-authorization'],
  },
  {
    id: 'testing', track: 'Spring', unit: '13. Testing, operations and extras', title: 'Testing Spring apps: unit tests, slices and full context',
    summary: 'Many fast unit tests with Mockito, some slice tests like @WebMvcTest and @DataJpaTest, and a few full @SpringBootTest runs.',
    why: 'Starting the whole app and a database for every small check is slow, so people stop running tests. Testing only tiny pieces misses wiring bugs. You need the right size of test for each question, and a real database when SQL matters.',
    explain: [
      'The test pyramid: many unit tests at the bottom (milliseconds each), fewer integration or slice tests in the middle, and a few end-to-end tests at the top. Lower tests are faster and pinpoint the bug.',
      'A unit test checks one class with no Spring at all. JUnit 5 runs the @Test methods. Mockito creates fake dependencies (mocks). when(...).thenReturn(...) decides what a mock returns. verify(...) checks that a call happened.',
      '@WebMvcTest(OrderController.class) starts only the web layer: controllers, advice, filters, converters, and validation. Services and repositories are not created. MockMvc sends fake HTTP requests without a real server.',
      'Dependencies that a slice does not create must be supplied as mocks. Since Spring Boot 3.4, use @MockitoBean (from Spring Framework 6.2). The older @MockBean is deprecated.',
      '@DataJpaTest starts only JPA: entities, repositories, and the EntityManager. Each test runs in a transaction that is rolled back at the end. By default it swaps in an in-memory database like H2.',
      'In-memory databases differ from production (SQL dialect, functions). Testcontainers starts a real PostgreSQL in Docker for the test. With @ServiceConnection, Boot connects to it automatically.',
      '@SpringBootTest starts the full application context. Use it for a few wiring and end-to-end checks. Spring caches contexts between test classes with the same configuration, so avoid needless differences.',
    ],
    terms: [
      ['Unit test', 'Tests one class alone, with fake dependencies and no Spring.'],
      ['Mock', 'A fake object whose answers you program and whose calls you can verify.'],
      ['Test slice', 'A test that starts only one layer of Spring, like web or JPA.'],
      ['MockMvc', 'Sends fake HTTP requests through Spring MVC without starting a server.'],
      ['@MockitoBean', 'Puts a Mockito mock into the Spring test context (Boot 3.4+; replaces @MockBean).'],
      ['Testcontainers', 'A library that starts real services like PostgreSQL in Docker for tests.'],
    ],
    analogy: 'Testing a car. Unit tests check each part on a bench, with fake connections (mocks). Slice tests check one system, like the brakes, fitted on a test rig. @SpringBootTest is a full test drive. Testcontainers is testing on a real road surface instead of a painted floor.',
    scenes: [
      { title: 'The test pyramid', caption: 'Write many fast unit tests, fewer slice tests, and only a few full-context tests.', zones: [
        { label: 'Few (seconds each)', boxes: [{ id: 'e2e', text: '@SpringBootTest / end-to-end', tone: 'muted' }] },
        { label: 'Some', boxes: [{ id: 'slice', text: '@WebMvcTest, @DataJpaTest', tone: 'active' }] },
        { label: 'Many (milliseconds)', boxes: [{ id: 'unit', text: 'JUnit 5 + Mockito unit tests', tone: 'new' }] },
      ] },
      { line: 5, title: 'Unit test with a mock', caption: 'The test builds PriceService with a fake TaxClient. The mock is told to return 18.', zones: [
        { label: 'Test', boxes: [{ id: 't', text: 'addsTax()', tone: 'active', to: 'svc' }] },
        { label: 'Real class', boxes: [{ id: 'svc', text: 'PriceService.finalPrice(100, "IN")', tone: 'active', to: 'mock' }] },
        { label: 'Mock', boxes: [{ id: 'mock', text: 'TaxClient mock: "IN" -> 18', tone: 'new' }] },
      ] },
      { line: 7, title: 'Assert and verify', caption: 'The result must be 118. verify checks the service really asked the TaxClient.', zones: [
        { label: 'Test', boxes: [{ id: 'as', text: 'assertEquals(118, ...) passed', tone: 'new' }, { id: 'vf', text: 'verify(tax).ratePercent("IN")', tone: 'active', to: 'mock' }] },
        { label: 'Mock', boxes: [{ id: 'mock', text: 'recorded call: ratePercent("IN")', tone: 'active' }] },
      ] },
      { line: 11, title: '@WebMvcTest context', caption: 'Only the web layer is started. OrderService is a Mockito mock and no database exists.', zones: [
        { label: 'Test context', boxes: [{ id: 'mvc', text: 'MockMvc', tone: 'new', to: 'ds' }, { id: 'ds', text: 'DispatcherServlet + advice', tone: 'new', to: 'ctl' }, { id: 'ctl', text: 'OrderController', tone: 'new', to: 'svc' }] },
        { label: 'Mocks', boxes: [{ id: 'svc', text: '@MockitoBean OrderService', tone: 'active' }] },
        { label: 'Not started', boxes: [{ id: 'db', text: 'repositories, database', tone: 'gone' }] },
      ] },
      { line: 18, title: 'MockMvc request', caption: 'MockMvc sends GET /api/orders/42 through the real MVC stack. The mock returns empty, so the controller answers 404.', zones: [
        { label: 'Test', boxes: [{ id: 'mvc', text: 'perform(get("/api/orders/42"))', tone: 'active', to: 'ctl' }] },
        { label: 'Web layer', boxes: [{ id: 'ctl', text: 'OrderController.byId(42)', to: 'svc' }, { id: 'svc', text: 'mock find(42) -> empty', tone: 'active' }] },
        { label: 'Assertion', boxes: [{ id: 'st', text: 'status().isNotFound() passed', tone: 'new' }] },
      ] },
      { line: 27, title: '@DataJpaTest with Testcontainers', caption: 'A real PostgreSQL runs in Docker. The repository test runs SQL against it, then the transaction rolls back.', zones: [
        { label: 'Test', boxes: [{ id: 't', text: 'findsByEmail()', tone: 'active', to: 'repo' }] },
        { label: 'JPA slice', boxes: [{ id: 'repo', text: 'CustomerRepository', to: 'pg' }] },
        { label: 'Docker', boxes: [{ id: 'pg', text: 'postgres:16 container', tone: 'new' }, { id: 'rb', text: 'rollback after each test', tone: 'muted' }] },
      ] },
    ],
    code: `class PriceServiceTest {                              // 1) unit test: JUnit 5 + Mockito
    TaxClient tax = mock(TaxClient.class);              // fake dependency
    PriceService service = new PriceService(tax);
    @Test void addsTax() {
        when(tax.ratePercent("IN")).thenReturn(18);     // program the mock
        assertEquals(118, service.finalPrice(100, "IN"));
        verify(tax).ratePercent("IN");                  // was it called?
    }
}

@WebMvcTest(OrderController.class)                  // 2) web slice: MockMvc, no server, no DB
class OrderControllerTest {
    @Autowired MockMvc mvc;
    @MockitoBean OrderService service;                  // Boot 3.4+: replaces @MockBean

    @Test void returns404() throws Exception {
        when(service.find(42)).thenReturn(Optional.empty());
        mvc.perform(get("/api/orders/42")).andExpect(status().isNotFound());
    }
}

// 3) JPA slice against a real PostgreSQL in Docker
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Testcontainers
class CustomerRepositoryTest {
    @Container @ServiceConnection
    static PostgreSQLContainer<?> db = new PostgreSQLContainer<>("postgres:16");
    @Autowired CustomerRepository repo;

    @Test void findsByEmail() {
        repo.save(new Customer("a@x.com", "Asha"));
        assertTrue(repo.findByEmail("a@x.com").isPresent());
    }
}`,
    codeKind: 'excerpt',
    mistakes: [
      ['Using @SpringBootTest for every test.', 'Use plain unit tests and slices. Keep full-context tests few.'],
      ['Starting Spring to test a class with simple constructor dependencies.', 'Create it with new and pass Mockito mocks.'],
      ['Trusting H2 to behave like PostgreSQL.', 'Use Testcontainers with the same database as production.'],
      ['Still writing @MockBean in new Boot 3.4+ code.', 'Use @MockitoBean; @MockBean is deprecated.'],
    ],
    quiz: [
      { prompt: 'Which annotation starts only controllers and MockMvc, without services or the database?', options: ['@SpringBootTest', '@WebMvcTest', '@DataJpaTest'], answer: 1, why: '@WebMvcTest is the web slice. Missing dependencies must be supplied as mocks.' },
      { prompt: 'In a @WebMvcTest, the controller needs OrderService. What do you add (Boot 3.4+)?', options: ['@MockitoBean OrderService', '@Autowired OrderService', 'Nothing, it is created automatically'], answer: 0, why: 'Services are not part of the web slice, so you register a Mockito mock with @MockitoBean.' },
      { prompt: 'What does verify(tax).ratePercent("IN") check?', options: ['That the method returned 18', 'That the mock\'s method was called with "IN"', 'That the class compiles'], answer: 1, why: 'verify checks interactions: that a call happened with those arguments.' },
      { prompt: 'Why use Testcontainers instead of H2 for repository tests?', options: ['It is faster than in-memory', 'It tests against the same real database engine as production', 'It needs no Docker'], answer: 1, why: 'Real PostgreSQL catches dialect and feature differences that H2 hides.' },
    ],
    deep: ['boot'],
  },
  {
    id: 'actuator-logging', track: 'Spring', unit: '13. Testing, operations and extras', title: 'Actuator and logging: seeing inside a running app',
    summary: 'Actuator exposes health and metrics endpoints; SLF4J logging with levels and trace ids tells you what happened.',
    why: 'In production you cannot attach a debugger. You still need to know: is the app alive, is it ready for traffic, how slow are requests, and what happened before an error? Actuator and good logs answer these without guessing.',
    explain: [
      'Spring Boot Actuator adds management endpoints under /actuator. /actuator/health says UP or DOWN, and can include database and disk checks. /info shows build info. /metrics lists measurements. /prometheus gives metrics in Prometheus format if micrometer-registry-prometheus is added.',
      'By default, only /actuator/health is exposed over HTTP. Expose others on purpose with management.endpoints.web.exposure.include. Endpoints like /env, /heapdump and /loggers can leak secrets, so secure them or use a separate management port.',
      'Health groups for Kubernetes: /actuator/health/liveness answers "is the app stuck?" and a failure makes Kubernetes restart it. /actuator/health/readiness answers "can it take traffic now?" and a failure stops traffic without a restart.',
      'For logging, you code against SLF4J, a logging API. Spring Boot uses Logback underneath by default. Levels from most to least detailed: TRACE, DEBUG, INFO, WARN, ERROR. Boot\'s default level is INFO, so DEBUG lines are skipped.',
      'You set levels per package in application.yml, under logging.level. Use {} placeholders, like log.info("Order {} placed", id). The message is built only if that level is on. Pass the exception as the last argument to log its stack trace.',
      'Structured logs are JSON lines that tools can search by field. Boot 3.4+ supports them with logging.structured.format.console (ecs, logstash or gelf).',
      'A trace id ties together all logs of one request across services. Micrometer Tracing creates it and passes it in the traceparent HTTP header. Boot adds it to each log line, so you can search one id and see the whole journey.',
    ],
    terms: [
      ['Actuator', 'Spring Boot module that adds health, metrics and info endpoints.'],
      ['Liveness / readiness', 'Liveness: should the app be restarted? Readiness: should it get traffic now?'],
      ['SLF4J', 'Simple Logging Facade for Java: the logging API you call in code.'],
      ['Logback', 'The logging engine Spring Boot uses under SLF4J by default.'],
      ['Log level', 'How important a message is: TRACE, DEBUG, INFO, WARN, ERROR.'],
      ['Trace id', 'An id shared by all logs and calls that belong to one request.'],
    ],
    analogy: 'A car dashboard and a black-box recorder. Actuator is the dashboard: the engine light (health), the speedometer (metrics), and a "ready to drive" light (readiness). Logs are the black box recording events, with a volume knob per part (levels per package). The trace id is a trip number stamped on every record of one journey.',
    scenes: [
      { line: 3, title: 'Endpoints are exposed', caption: 'Only health, info, metrics and prometheus are reachable over HTTP. Sensitive ones stay hidden.', zones: [
        { label: '/actuator', boxes: [{ id: 'h', text: '/health -> {"status":"UP"}', tone: 'new' }, { id: 'm', text: '/metrics, /prometheus', tone: 'new' }, { id: 'i', text: '/info', tone: 'new' }] },
        { label: 'Not exposed', boxes: [{ id: 'env', text: '/env, /heapdump, /loggers', tone: 'gone' }] },
        { label: 'Monitoring', boxes: [{ id: 'prom', text: 'Prometheus scrapes every 15 s', tone: 'muted', to: 'm' }] },
      ] },
      { line: 4, title: 'Liveness vs readiness', caption: 'Kubernetes polls both. Readiness DOWN stops traffic. Liveness DOWN restarts the pod.', zones: [
        { label: 'Kubernetes', boxes: [{ id: 'k', text: 'kubelet probes', tone: 'active', to: 'live' }] },
        { label: 'App', boxes: [{ id: 'live', text: '/health/liveness: UP', tone: 'new' }, { id: 'ready', text: '/health/readiness: DOWN (DB down)', tone: 'gone' }] },
        { label: 'Effect', boxes: [{ id: 'eff', text: 'no traffic sent, no restart', tone: 'active' }] },
      ] },
      { line: 18, title: 'DEBUG line is skipped', caption: 'com.shop.orders is at INFO in production. log.debug is ignored and the message is never built.', zones: [
        { label: 'Code', boxes: [{ id: 'dbg', text: 'log.debug("Placing order {}", 42)', tone: 'active', to: 'lvl' }] },
        { label: 'Logback', boxes: [{ id: 'lvl', text: 'level INFO: DEBUG < INFO, skip', tone: 'gone' }] },
        { label: 'Console', boxes: [{ id: 'out', text: '(nothing)', tone: 'muted' }] },
      ] },
      { line: 21, title: 'INFO line is written', caption: 'The INFO message passes the level check. Logback writes it with the time and the current trace id.', zones: [
        { label: 'Code', boxes: [{ id: 'inf', text: 'log.info("Order {} placed", 42)', tone: 'active', to: 'lvl' }] },
        { label: 'Logback', boxes: [{ id: 'lvl', text: 'INFO >= INFO, format line', tone: 'active', to: 'out' }] },
        { label: 'Console', boxes: [{ id: 'out', text: 'INFO [orders,6f1c...] Order 42 placed', tone: 'new' }] },
      ] },
      { line: 27, title: 'One trace id across services', caption: 'The trace id travels in the traceparent header. Searching 6f1c shows the whole request across all services.', zones: [
        { label: 'gateway', boxes: [{ id: 'g', text: 'trace 6f1c: GET /orders', to: 'o' }] },
        { label: 'orders', boxes: [{ id: 'o', text: 'trace 6f1c: Order 42 placed', tone: 'active', to: 'p' }] },
        { label: 'payments', boxes: [{ id: 'p', text: 'trace 6f1c: ERROR card declined', tone: 'gone' }] },
      ] },
    ],
    code: `// application.yml
// management:
//   endpoints.web.exposure.include: health,info,metrics,prometheus
//   endpoint.health.probes.enabled: true        # /actuator/health/liveness and /readiness
//   endpoint.health.show-details: when-authorized
// logging:
//   level:
//     root: INFO
//     com.shop.orders: DEBUG                     # more detail for one package (dev)
//     org.hibernate.SQL: DEBUG                   # print SQL statements
//   structured.format.console: ecs               # JSON log lines (Boot 3.4+)

@Service
class OrderService {
    private static final Logger log = LoggerFactory.getLogger(OrderService.class);

    void place(Order o) {
        log.debug("Placing order {}", o.id());     // skipped when the level is INFO
        try {
            charge(o);
            log.info("Order {} placed", o.id());
        } catch (PaymentException e) {
            log.error("Payment failed for order {}", o.id(), e); // last arg: stack trace
        }
    }
}
// INFO [orders,6f1c2a...,9b3d...] Order 42 placed   <- app name, trace id, span id`,
    codeKind: 'excerpt',
    mistakes: [
      ['Exposing all actuator endpoints with include: "*" on a public port.', 'Expose only what you need, secure the rest, or use a separate management port.'],
      ['Building log messages with + string concatenation.', 'Use {} placeholders so work is skipped when the level is off.'],
      ['Logging only e.getMessage().', 'Pass the exception as the last argument to keep the stack trace.'],
      ['Making liveness depend on the database.', 'A DB outage should fail readiness, not liveness; restarting will not fix the DB.'],
    ],
    quiz: [
      { prompt: 'Which actuator endpoint is exposed over HTTP by default in Boot 3?', options: ['/actuator/env', '/actuator/health', '/actuator/heapdump'], answer: 1, why: 'Only health is exposed by default. Others must be included on purpose.' },
      { prompt: 'Readiness reports DOWN but liveness is UP. What does Kubernetes do?', options: ['Restarts the pod', 'Stops sending traffic to it, without restarting', 'Nothing'], answer: 1, why: 'Readiness controls traffic. Liveness failure triggers a restart.' },
      { prompt: 'The level for a package is INFO. Which call is written?', options: ['log.debug(...)', 'log.trace(...)', 'log.warn(...)'], answer: 2, why: 'At INFO, only INFO, WARN and ERROR are written. DEBUG and TRACE are skipped.' },
      { prompt: 'What is a trace id for?', options: ['Encrypting logs', 'Linking all logs of one request across services', 'Counting threads'], answer: 1, why: 'Micrometer Tracing passes one trace id along, so logs from every service can be joined.' },
    ],
    deep: ['security', 'boot'],
  },
  {
    id: 'caching', track: 'Spring', unit: '13. Testing, operations and extras', title: 'Caching with @Cacheable: skip repeated slow work',
    summary: 'A cache proxy returns a stored result for the same key, so the method and the database are skipped.',
    why: 'Some data is read thousands of times but changes rarely, like product details. Asking the database every time wastes time and money. A cache keeps recent answers in fast memory. The hard part is keeping it fresh.',
    explain: [
      '@EnableCaching turns caching on. Like @Transactional, it works through a proxy around your bean.',
      '@Cacheable("products") on find(id): the proxy builds a key from the arguments and looks in the "products" cache. On a hit it returns the stored value, and your method does not run. On a miss it calls your method and stores the result.',
      'The default key comes from the parameters: one parameter is used as the key itself; several are combined. You can set key = "#id" with SpEL. Use unless = "#result == null" to avoid caching nulls.',
      '@CachePut always runs the method and then updates the cache with the result. @CacheEvict removes an entry, or all entries with allEntries = true. Use them on update and delete so readers do not get stale data.',
      'Self-invocation: calling find() from inside the same class skips the proxy. No cache is used.',
      'Providers: with no library, Boot uses a simple ConcurrentHashMap cache with no expiry and no size limit. Caffeine is a fast local cache inside each app instance, with size limits and expiry. Redis is a shared cache server used by all instances.',
      'Stale data is the main risk. Set a TTL (time to live) so entries expire. With several app instances and local caches, one instance may evict while the others keep old data. Use a shared cache like Redis, or short TTLs, when that matters.',
    ],
    terms: [
      ['Cache', 'Fast memory that keeps recent answers to avoid repeating slow work.'],
      ['Cache hit / miss', 'Hit: the answer was in the cache. Miss: it was not, so the method runs.'],
      ['Cache key', 'The value used to look up an entry, usually built from method arguments.'],
      ['Eviction', 'Removing an entry from the cache.'],
      ['TTL', 'Time to live: how long an entry stays before it expires.'],
      ['Caffeine', 'A fast in-process Java cache library with size limits and expiry.'],
      ['Proxy', 'A wrapper object Spring puts in front of your bean to run extra code before and after each call.'],
    ],
    analogy: 'A receptionist with a notepad. When someone asks for a phone number, they first check the notepad (cache). If it is there (hit), they answer at once. If not (miss), they call the head office (database) and write the answer down. When a number changes, they must cross it out (evict), or the notes go stale. Every receptionist has a separate notepad (Caffeine) unless they share one whiteboard (Redis).',
    scenes: [
      { line: 2, title: 'Cache proxy in front', caption: '@EnableCaching makes Spring wrap ProductService in a proxy. Callers talk to the proxy.', zones: [
        { label: 'Caller', boxes: [{ id: 'ctl', text: 'ProductController', to: 'proxy' }] },
        { label: 'Proxy', boxes: [{ id: 'proxy', text: 'CacheInterceptor', tone: 'new', to: 'real' }] },
        { label: 'Real bean', boxes: [{ id: 'real', text: 'ProductService', tone: 'muted' }] },
        { label: 'Cache "products"', boxes: [{ id: 'cache', text: '(empty)', tone: 'muted' }] },
      ] },
      { line: 12, title: 'First call: miss', caption: 'Key 1 is not in the cache. The proxy calls the real method, which queries the database, and stores the result.', zones: [
        { label: 'Proxy', boxes: [{ id: 'proxy', text: 'find(1): miss', tone: 'active', to: 'real' }] },
        { label: 'Real bean', boxes: [{ id: 'real', text: 'repo.findDto(1)', tone: 'active', to: 'db' }] },
        { label: 'Database', boxes: [{ id: 'db', text: 'SELECT ... id=1 (20 ms)', tone: 'active' }] },
        { label: 'Cache "products"', boxes: [{ id: 'cache', text: '1 -> Pen, 10.00', tone: 'new' }] },
      ] },
      { line: 10, title: 'Second call: hit', caption: 'Key 1 is found. The proxy returns it at once. The method and the database are skipped.', zones: [
        { label: 'Proxy', boxes: [{ id: 'proxy', text: 'find(1): hit', tone: 'active', to: 'cache' }] },
        { label: 'Real bean', boxes: [{ id: 'real', text: 'not called', tone: 'gone' }] },
        { label: 'Database', boxes: [{ id: 'db', text: 'no query', tone: 'muted' }] },
        { label: 'Cache "products"', boxes: [{ id: 'cache', text: '1 -> Pen, 10.00', tone: 'active' }] },
      ] },
      { line: 18, title: 'Evict on delete', caption: 'delete(1) runs and @CacheEvict removes key 1, so nobody reads a deleted product.', zones: [
        { label: 'Proxy', boxes: [{ id: 'proxy', text: 'delete(1) + evict key 1', tone: 'active', to: 'cache' }] },
        { label: 'Cache "products"', boxes: [{ id: 'cache', text: '1 -> removed', tone: 'gone' }] },
      ] },
      { line: 22, title: 'Self-invocation skips the cache', caption: 'findTwice() calls this.find(). The proxy is not involved, so the database is queried every time.', zones: [
        { label: 'Real bean', boxes: [{ id: 'ft', text: 'findTwice(1)', tone: 'active', to: 'f' }, { id: 'f', text: 'this.find(1): no proxy', tone: 'gone', to: 'db' }] },
        { label: 'Database', boxes: [{ id: 'db', text: 'SELECT every time', tone: 'active' }] },
      ] },
      { line: 28, title: 'Local vs shared cache', caption: 'With Caffeine each instance has its own copy, which can disagree. Redis is one shared copy for all instances.', zones: [
        { label: 'Instance A', boxes: [{ id: 'ca', text: 'Caffeine: 1 -> price 10', tone: 'active' }] },
        { label: 'Instance B', boxes: [{ id: 'cb', text: 'Caffeine: 1 -> price 12 (newer)', tone: 'active' }] },
        { label: 'Shared option', boxes: [{ id: 'redis', text: 'Redis: one copy, TTL 10 min', tone: 'new' }] },
      ] },
    ],
    code: `@SpringBootApplication
@EnableCaching                                         // turns on the cache proxies
class ShopApp {}

@Service
class ProductService {
    private final ProductRepository repo;
    ProductService(ProductRepository repo) { this.repo = repo; }

    @Cacheable(cacheNames = "products", key = "#id")   // look in the cache first
    public ProductDto find(long id) {
        return repo.findDto(id);                       // runs only on a cache miss
    }

    @CachePut(cacheNames = "products", key = "#result.id()") // always run, then store
    public ProductDto update(ProductDto p) { return repo.saveDto(p); }

    @CacheEvict(cacheNames = "products", key = "#id")  // remove the stale entry
    public void delete(long id) { repo.deleteById(id); }

    public ProductDto findTwice(long id) {
        return find(id);                               // self-invocation: cache SKIPPED
    }
}

// application.yml: local Caffeine cache in each instance
// spring.cache.cache-names: products
// spring.cache.caffeine.spec: maximumSize=10000,expireAfterWrite=10m
// shared instead: spring.cache.type: redis, spring.cache.redis.time-to-live: 10m`,
    codeKind: 'excerpt',
    mistakes: [
      ['Caching data but never evicting on update or delete.', 'Add @CacheEvict or @CachePut on write methods, and set a TTL.'],
      ['Relying on the default map cache in production.', 'It has no size limit or expiry. Use Caffeine or Redis with limits.'],
      ['Calling a @Cacheable method from the same class.', 'Self-invocation skips the proxy. Call it through another bean.'],
      ['Caching mutable entities and then changing them.', 'Cache immutable DTOs (records) so cached values cannot change by accident.'],
    ],
    quiz: [
      { prompt: 'find(1) is @Cacheable and was called once already. What happens on the second call?', options: ['The method runs again', 'The proxy returns the cached value; the method is skipped', 'The cache is cleared'], answer: 1, why: 'A cache hit returns the stored value without calling the method.' },
      { prompt: 'Which annotation always runs the method and then updates the cache?', options: ['@Cacheable', '@CachePut', '@CacheEvict'], answer: 1, why: '@CachePut runs the method every time and stores the result.' },
      { prompt: 'Why might a local Caffeine cache show stale data across 3 app instances?', options: ['Caffeine never stores data', 'Each instance has its own cache; an eviction on one does not reach the others', 'Caffeine stores data in the database'], answer: 1, why: 'Local caches are separate per JVM. Use a shared cache or short TTLs.' },
    ],
    deep: ['proxy'],
  },
  {
    id: 'scheduling-async', track: 'Spring', unit: '13. Testing, operations and extras', title: '@Scheduled and @Async: background work in Spring',
    summary: '@Scheduled runs methods on a timer; @Async runs a method on another thread and returns a CompletableFuture.',
    why: 'Some work must run on a timer, like a nightly report or a cleanup every minute. Other work is slow, like sending an email, and the user should not wait for it. Spring can do both without you creating threads by hand.',
    explain: [
      '@EnableScheduling turns on @Scheduled. fixedRate = 5000 starts the method every 5 seconds, counted from the previous start. fixedDelay = 5000 waits 5 seconds after the previous run ends. cron = "0 0 2 * * MON-FRI" uses six fields: second, minute, hour, day of month, month, day of week.',
      'By default all scheduled jobs share ONE thread. A slow job delays every other job. Raise spring.task.scheduling.pool.size when jobs must run in parallel. If you run several app instances, each one runs the job, so use a lock like ShedLock when it must run once.',
      '@EnableAsync turns on @Async. The call goes through a proxy. The proxy hands the work to an executor and returns at once. Your calling thread continues without waiting.',
      'An executor is a pool of reusable threads with a queue. Spring Boot auto-configures one (8 core threads by default). Define your own ThreadPoolTaskExecutor to control the pool size, queue capacity and thread names. Then name it, as in @Async("mailExecutor").',
      'Return CompletableFuture<T> to give back a result. The caller can combine futures or call join() when it needs the value. Return void for fire-and-forget.',
      'Exceptions: if a CompletableFuture method throws, the future completes with that exception. In a void @Async method, nobody receives the exception. It goes to an AsyncUncaughtExceptionHandler, which only logs by default.',
      '@Async has the proxy limits you already know. Calling it from the same class runs it synchronously on the same thread. Use it on public methods of another bean.',
    ],
    terms: [
      ['@Scheduled', 'Runs a method automatically on a fixed rate, fixed delay or cron schedule.'],
      ['fixedRate / fixedDelay', 'fixedRate: time between starts. fixedDelay: time between the end of one run and the next start.'],
      ['Cron expression', 'A text pattern for calendar times; in Spring it has 6 fields, starting with seconds.'],
      ['@Async', 'Runs a method on another thread from an executor, so the caller does not wait.'],
      ['Executor', 'A pool of reusable worker threads plus a queue of waiting tasks.'],
      ['CompletableFuture', 'A placeholder for a result that will be ready later.'],
      ['Proxy', 'A wrapper object Spring puts in front of your bean to run extra code before and after each call.'],
    ],
    analogy: 'An office. @Scheduled is an alarm clock that tells the one office assistant (the single scheduler thread) to do chores at set times; if one chore takes long, the next one waits. @Async is handing a letter to the mailroom (the executor) and walking back to your desk at once, holding a receipt (CompletableFuture) you can check later.',
    scenes: [
      { line: 18, title: 'fixedRate: counted from starts', caption: 'heartbeat starts at 0 s, 5 s and 10 s, no matter how long each run takes (if the thread is free).', zones: [
        { label: 'Scheduler thread', boxes: [{ id: 'th', text: 'scheduling-1', tone: 'active', to: 'r1' }] },
        { label: 'Timeline', boxes: [{ id: 'r1', text: 'start 0 s', tone: 'new' }, { id: 'r2', text: 'start 5 s', tone: 'new' }, { id: 'r3', text: 'start 10 s', tone: 'new' }] },
      ] },
      { line: 21, title: 'fixedDelay: counted from the end', caption: 'cleanup runs for 2 s and ends. The next run starts 5 s after that, at 7 s.', zones: [
        { label: 'Scheduler thread', boxes: [{ id: 'th', text: 'scheduling-1', tone: 'active', to: 'r1' }] },
        { label: 'Timeline', boxes: [{ id: 'r1', text: 'run 0-2 s', tone: 'new' }, { id: 'w', text: 'wait 5 s', tone: 'muted' }, { id: 'r2', text: 'run 7-9 s', tone: 'new' }] },
      ] },
      { line: 24, title: 'One thread for all jobs', caption: 'nightlyReport runs long on the only scheduler thread. heartbeat must wait until it finishes.', zones: [
        { label: 'Scheduler thread', boxes: [{ id: 'th', text: 'scheduling-1: nightlyReport (30 min)', tone: 'active' }] },
        { label: 'Waiting', boxes: [{ id: 'hb', text: 'heartbeat (late!)', tone: 'gone' }, { id: 'cl', text: 'cleanup (late!)', tone: 'gone' }] },
        { label: 'Fix', boxes: [{ id: 'fix', text: 'spring.task.scheduling.pool.size: 4', tone: 'new' }] },
      ] },
      { line: 30, title: '@Async hands off the work', caption: 'The request thread calls send(). The proxy puts the task on mailExecutor\'s queue and returns a future at once.', zones: [
        { label: 'Request thread', boxes: [{ id: 'rt', text: 'http-exec-1: mail.send("asha")', tone: 'active', to: 'proxy' }, { id: 'fut', text: 'got CompletableFuture (not done)', tone: 'new' }] },
        { label: 'Proxy', boxes: [{ id: 'proxy', text: 'AsyncExecutionInterceptor', tone: 'active', to: 'q' }] },
        { label: 'mailExecutor', boxes: [{ id: 'q', text: 'queue: [send asha]', tone: 'new' }] },
      ] },
      { line: 33, title: 'Pool thread finishes', caption: 'A mail- thread runs the slow work and completes the future. The request thread was free the whole time.', zones: [
        { label: 'mailExecutor', boxes: [{ id: 'm1', text: 'mail-1: SMTP send...', tone: 'active', to: 'fut' }] },
        { label: 'Request thread', boxes: [{ id: 'rt', text: 'http-exec-1: already responded', tone: 'muted' }, { id: 'fut', text: 'future done: "sent to asha"', tone: 'new' }] },
      ] },
      { title: 'void @Async exception', caption: 'If a void @Async method throws, no caller can see it. It reaches the AsyncUncaughtExceptionHandler, which just logs it.', zones: [
        { label: 'mailExecutor', boxes: [{ id: 'm1', text: 'mail-2: throws SmtpException', tone: 'gone', to: 'h' }] },
        { label: 'Spring', boxes: [{ id: 'h', text: 'AsyncUncaughtExceptionHandler', tone: 'active', to: 'log' }] },
        { label: 'Logs', boxes: [{ id: 'log', text: 'ERROR ... (caller never knows)', tone: 'new' }] },
      ] },
    ],
    code: `@Configuration
@EnableScheduling
@EnableAsync
class JobsConfig {
    @Bean(name = "mailExecutor")
    ThreadPoolTaskExecutor mailExecutor() {
        ThreadPoolTaskExecutor ex = new ThreadPoolTaskExecutor();
        ex.setCorePoolSize(4);
        ex.setMaxPoolSize(8);
        ex.setQueueCapacity(100);
        ex.setThreadNamePrefix("mail-");
        return ex;                              // Spring initializes it as a bean
    }
}

@Component
class Jobs {
    @Scheduled(fixedRate = 5000)                // every 5 s, counted from each START
    void heartbeat() { }

    @Scheduled(fixedDelay = 5000)               // 5 s after the previous run ENDS
    void cleanup() { }

    @Scheduled(cron = "0 0 2 * * MON-FRI")      // 02:00:00 on weekdays (sec min hour day month dow)
    void nightlyReport() { }
}

@Service
class MailService {
    @Async("mailExecutor")                      // runs on a pool thread; caller returns at once
    public CompletableFuture<String> send(String to) {
        // slow SMTP call...
        return CompletableFuture.completedFuture("sent to " + to);
    }
}`,
    codeKind: 'excerpt',
    mistakes: [
      ['Assuming scheduled jobs run in parallel by default.', 'They share one thread. Increase spring.task.scheduling.pool.size or keep jobs short.'],
      ['Calling an @Async method from the same class.', 'Self-invocation skips the proxy and runs synchronously. Call it from another bean.'],
      ['Using void @Async and expecting to see failures.', 'Return CompletableFuture, or set an AsyncUncaughtExceptionHandler that alerts.'],
      ['Running a @Scheduled job on 5 instances when it must run once.', 'Use a distributed lock such as ShedLock, or a single scheduler service.'],
    ],
    quiz: [
      { prompt: 'A job takes 3 s. With fixedDelay = 5000, how far apart are the starts?', options: ['5 s', '8 s', '3 s'], answer: 1, why: 'fixedDelay waits 5 s after the run ends: 3 s run + 5 s wait = 8 s between starts.' },
      { prompt: 'How many threads run @Scheduled jobs by default?', options: ['One', 'One per job', 'As many as CPU cores'], answer: 0, why: 'The default scheduler pool size is 1, so a slow job delays the others.' },
      { prompt: 'What does the caller get immediately from an @Async method returning CompletableFuture<String>?', options: ['The finished String', 'A future that completes later on a pool thread', 'null'], answer: 1, why: 'The proxy submits the work to an executor and returns a future at once.' },
      { prompt: 'A void @Async method throws. Who sees the exception?', options: ['The caller, as a normal exception', 'The AsyncUncaughtExceptionHandler, which logs it by default', 'Nobody, it is impossible to handle'], answer: 1, why: 'There is no future to carry it, so Spring passes it to the AsyncUncaughtExceptionHandler.' },
    ],
    deep: ['executors', 'proxy'],
  },
];
