import type { Frame, Question } from './data';

export interface SecurityRequest {
  credential: 'valid-jwt' | 'missing' | 'expired' | 'wrong-audience' | 'bad-signature' | 'session';
  scope: boolean;
  owner: boolean;
  chain: 'api' | 'shadowed' | 'unmatched';
  csrf?: 'valid' | 'missing';
  preflight?: 'allowed' | 'denied';
}

const nodes = [
  'Client', 'DelegatingFilterProxy', 'FilterChainProxy', 'SecurityContext',
  'CORS / CSRF', 'AuthenticationManager', 'AuthorizationFilter',
  'MVC / method proxy', 'Response / cleanup',
];

export interface SecurityTrace { frames: Frame[]; status: number; controllerReached: boolean }

// An explicit Servlet/Security 6 explanatory policy, not a real security engine.
export function traceSecurityRequest(request: SecurityRequest): SecurityTrace {
  const frames: Frame[] = [];
  let principal = 'none';
  const add = (active: number, title: string, explain: string, state: string, result?: 'allow' | 'deny' | 'neutral') => {
    frames.push({
      title, explain,
      lanes: [
        { label: 'Boundary', value: nodes[active], active: true },
        { label: 'Identity / authorities', value: principal },
        { label: 'Decision / state', value: state, active: true },
      ],
      flow: { nodes, active, result },
    });
  };
  const finish = (status: number, controllerReached: boolean, explain: string, secured = true): SecurityTrace => {
    principal = 'cleared from request thread';
    add(8, `HTTP ${status} · ${controllerReached ? 'handler reached' : 'handler not reached'}`, explain,
      secured ? 'SecurityContextHolder cleared as chain unwinds' : 'No matching Spring security chain: no policy evaluated',
      status < 400 ? (request.chain === 'api' ? 'allow' : 'neutral') : 'deny');
    return { frames, status, controllerReached };
  };
  add(0, 'A request arrives', 'This model assumes HTTPS, a synchronous servlet request and an existing order. Credentials are symbolic, never real secrets.',
    request.preflight ? 'OPTIONS /api/orders, Origin + requested method' : request.csrf ? 'POST /api/orders/query, session cookie' : 'GET /api/orders/42, bearer or session credential');
  add(1, 'Bridge servlet lifecycle to Spring', 'DelegatingFilterProxy delegates to the Spring bean normally named springSecurityFilterChain, implemented by FilterChainProxy.',
    'Servlet filter -> Spring-managed FilterChainProxy');
  add(2, 'First matching chain only', 'FilterChainProxy applies the firewall and selects the first matching SecurityFilterChain. Chains do not accumulate.',
    request.chain === 'api' ? '/api/** chain selected before fallback' : request.chain === 'shadowed' ? 'Broad /** permitAll chain wins before API chain' : 'No chain matches /api/orders');
  if (request.chain !== 'api') {
    add(7, 'Security policy was bypassed by configuration', 'Assume no separate method security or downstream access checks in this deliberately misconfigured scenario. The later API chain never runs.',
      'Controller executes without API authentication/authorization', 'neutral');
    return finish(200, true, 'HTTP 200 here is an insecure configuration outcome, not proof of authorization. Put specific chains first and add a deny-by-default catch-all. permitAll keeps selected-chain protections; ignoring/no match bypasses those protections.',
      request.chain !== 'unmatched');
  }
  principal = request.credential === 'session' ? 'session context: alice, orders:read' : 'empty context for stateless request';
  add(3, 'Load the request security context', request.credential === 'session'
    ? 'SecurityContextHolderFilter loads a previously saved context from SecurityContextRepository (here an HTTP session). The cookie identifies server-side session state; it is not the password.'
    : 'For this stateless bearer chain, do not restore an authenticated session. SecurityContextHolder uses request-thread state by default.',
    request.credential === 'session' ? 'Repository -> context on this thread' : 'No authenticated principal yet');
  if (request.preflight) {
    add(4, 'CORS preflight precedes authentication', 'A preflight normally has no session cookie/bearer token. Configured CORS processing checks origin, method and headers before treating it as an authenticated API call.',
      request.preflight === 'allowed' ? 'Allowed origin/method/headers -> preflight response' : 'Origin is not allowed -> CORS rejects',
      request.preflight === 'allowed' ? 'allow' : 'deny');
    return finish(request.preflight === 'allowed' ? 200 : 403, false,
      'This preflight terminates before MVC; approval lets the browser send the actual request, which still needs authentication and authorization. CORS is not an identity or API access control.');
  }
  add(4, 'Exploit protection boundary', request.csrf
    ? 'Cookie-authenticated unsafe POST requires the configured CSRF token. An allowed origin does not replace CSRF validation.'
    : 'This GET is safe for CSRF purposes. For a stateless bearer-only unsafe route, any CSRF exclusion must be explicitly justified by the absence of ambient browser credentials.',
    request.csrf === 'missing' ? 'Missing CSRF token -> AccessDeniedHandler' : request.csrf ? 'Valid CSRF token; continue' : 'Safe GET; continue',
    request.csrf === 'missing' ? 'deny' : undefined);
  if (request.csrf === 'missing') return finish(403, false, 'CsrfFilter invokes its AccessDeniedHandler directly. This is not a wrong password, missing role or controller-advice exception.');
  if (request.credential === 'missing') {
    principal = 'anonymous (not a logged-in user)';
    add(6, 'Protected route needs authentication', 'No bearer credential means the bearer filter does not authenticate. Anonymous handling is distinct from a user login; authorization on this protected route fails.',
      'ExceptionTranslationFilter -> AuthenticationEntryPoint', 'deny');
    return finish(401, false, 'The configured bearer API entry point responds 401 with an appropriate challenge. A browser-login entry point could redirect instead; not every application uses this status policy.');
  }
  if (request.credential !== 'session') {
    add(5, 'Bearer filter submits an authentication request', 'BearerTokenAuthenticationFilter resolves the token and passes BearerTokenAuthenticationToken to AuthenticationManager (typically ProviderManager).',
      'ProviderManager selects JwtAuthenticationProvider');
    const failure = request.credential === 'expired' ? 'exp expired'
      : request.credential === 'wrong-audience' ? 'aud does not include orders-api'
        : request.credential === 'bad-signature' ? 'signature verification failed' : undefined;
    add(5, 'Decoder verifies; converter maps claims', 'JwtAuthenticationProvider uses JwtDecoder for signature and configured claim checks, then JwtAuthenticationConverter maps trusted claims to authorities. This model explicitly requires issuer, time and audience checks.',
      failure ?? (request.scope ? 'iss/exp/nbf/aud valid; scope -> SCOPE_orders:read' : 'JWT valid; no SCOPE_orders:read'),
      failure ? 'deny' : undefined);
    if (failure) return finish(401, false, 'Authentication failed before authorization. The bearer authentication failure handler/entry point responds 401; do not confuse decoding claims with verifying their trust.');
    principal = request.scope ? 'alice; SCOPE_orders:read' : 'alice; SCOPE_profile';
    add(3, 'Publish authenticated request context', 'The successful JwtAuthenticationToken has the validated Jwt principal and granted authorities. The filter sets it on SecurityContextHolder for this request.',
      'Authenticated identity, not blanket permission');
  }
  add(6, 'Authorize the URL', 'AuthorizationFilter evaluates the selected request policy. Here the orders read routes (including an illustrative POST query) require read permission. JWT mapping uses SCOPE_orders:read; hasRole uses a ROLE_ prefix, not SCOPE_.',
    request.scope ? 'Required authority present' : 'Required authority missing -> AccessDeniedHandler',
    request.scope ? 'allow' : 'deny');
  if (!request.scope) return finish(403, false, 'Authenticated but insufficient authority: ExceptionTranslationFilter routes the denial to AccessDeniedHandler. No controller call occurs.');
  add(7, 'MVC calls the secured service proxy', 'DispatcherServlet maps and invokes the controller. With @EnableMethodSecurity, an external service-proxy call runs @PreAuthorize ownership policy before the target.',
    request.owner ? 'alice owns order 42 -> service runs' : 'order 42 belongs to another user -> service denied',
    request.owner ? 'allow' : 'deny');
  if (!request.owner) return finish(403, true, 'The controller was reached but the secured service target was not. This model lets the synchronous method AccessDeniedException propagate to the security chain; MVC advice can alter error handling if configured.');
  return finish(200, true, 'The permitted service completes and MVC serializes the result. Filters unwind and clear thread context. Stateless JWT authentication is not persisted as a login session by this model.');
}

export interface RequestScenario {
  id: string;
  title: string;
  topicId: string;
  request: SecurityRequest;
  prediction: Question;
}

const valid: SecurityRequest = { credential: 'valid-jwt', scope: true, owner: true, chain: 'api' };
export const REQUEST_SCENARIOS: RequestScenario[] = [
  { id: 'valid', title: 'Valid JWT + scope + ownership', topicId: 'resource-server', request: valid,
    prediction: { prompt: 'A verified JWT has orders:read and the subject owns order 42. With the API chain selected, what happens?', options: ['200 after URL and method authorization', '401 because JWT is stateless', '403 because every method-security check denies'], answer: 0, why: 'Authentication, authority and ownership all pass. Stateless describes persistence policy, not a lack of identity.' } },
  { id: 'expired', title: 'Expired bearer token', topicId: 'resource-server', request: { ...valid, credential: 'expired' },
    prediction: { prompt: 'The signature is valid but exp has expired beyond allowed clock skew. Does the controller run?', options: ['Yes, signature alone is enough', 'No; authentication fails with 401 in this bearer policy', 'No; it is always a CSRF 403'], answer: 1, why: 'Time validity is part of token authentication. Expired credentials are rejected before URL authorization or MVC.' } },
  { id: 'audience', title: 'Valid signature, wrong audience', topicId: 'resource-server', request: { ...valid, credential: 'wrong-audience' },
    prediction: { prompt: 'The issuer signed a token for billing-api; this API explicitly requires aud=orders-api. Outcome?', options: ['200 because the signing key is trusted', '401 before MVC because audience validation fails', '403 only after saving the order'], answer: 1, why: 'A trusted issuer signature does not make every issued token appropriate for every API. Audience validation must be configured, not assumed.' } },
  { id: 'signature', title: 'Claims decoded, signature invalid', topicId: 'resource-server', request: { ...valid, credential: 'bad-signature' },
    prediction: { prompt: 'A token decodes to sub=alice and orders:read, but signature verification fails. Can those claims authorize a request?', options: ['No; reject authentication before trusting claims', 'Yes; Base64 decoding verifies the issuer', 'Yes; CORS checks the signature'], answer: 0, why: 'Decoded claims are untrusted until verification and claim validation succeed. CORS does not validate tokens.' } },
  { id: 'anonymous', title: 'Missing bearer credential', topicId: 'security-authentication', request: { ...valid, credential: 'missing' },
    prediction: { prompt: 'No bearer credential on a protected GET. Does AnonymousAuthenticationToken make the caller a logged-in user?', options: ['Yes, isAuthenticated is sufficient for every token type', 'No; the protected route triggers the configured 401 entry point', 'Yes, if a controller annotation exists'], answer: 1, why: 'Anonymous is a framework representation, not a login. Spring authorization uses trust semantics; the bearer API entry point requests authentication.' } },
  { id: 'scope', title: 'Authenticated, insufficient scope', topicId: 'security-authorization', request: { ...valid, scope: false },
    prediction: { prompt: 'Valid JWT, but only profile scope; URL policy requires SCOPE_orders:read. Outcome?', options: ['401: token never authenticated', '403 before the controller', '200 because sub exists'], answer: 1, why: 'Authentication succeeds but the request authority check fails. Diagnose scope mapping and policy rather than disabling authorization.' } },
  { id: 'ownership', title: 'Scope passes, ownership fails', topicId: 'security-authorization', request: { ...valid, owner: false },
    prediction: { prompt: 'orders:read passes at URL level, but the service proxy checks that alice owns order 42 and she does not. Which code runs?', options: ['Controller runs, secured service target does not', 'Both always run because the URL allowed it', 'Neither, because JWT decoding failed'], answer: 0, why: 'Request authorization is not object-level authorization. In this synchronous trace the method proxy denies before target execution.' } },
  { id: 'shadowed', title: 'Broad permitAll chain shadows API', topicId: 'security-chains', request: { ...valid, credential: 'missing', chain: 'shadowed' },
    prediction: { prompt: 'A /** permitAll chain precedes the /api/** bearer chain. With no method security in this scenario, which policy executes?', options: ['Both chains combine; API denies', 'Only the broad first match; insecure controller access is possible', 'The longest pattern always wins regardless of order'], answer: 1, why: 'Only the first matching chain runs. More-specific patterns do not override chain order automatically.' } },
  { id: 'unmatched', title: 'No matching SecurityFilterChain', topicId: 'security-chains', request: { ...valid, credential: 'missing', chain: 'unmatched' },
    prediction: { prompt: 'Only /admin/** has a chain; /api/orders matches none. No other access checks exist in this model. Is it denied automatically?', options: ['Yes, Spring always supplies a catch-all deny', 'No; the request proceeds without those Spring security filters', 'Only if a JWT was expired'], answer: 1, why: 'Custom chain coverage needs a deliberate fallback. A missing chain is not an implicit deny policy.' } },
  { id: 'csrf', title: 'Cookie POST without CSRF token', topicId: 'browser-security', request: { ...valid, credential: 'session', csrf: 'missing' },
    prediction: { prompt: 'An authenticated session cookie accompanies an unsafe POST but the configured CSRF token is missing. Which boundary rejects it?', options: ['CsrfFilter: 403 before MVC', 'JwtDecoder: 401', 'Comparator: compile error'], answer: 0, why: 'Ambient cookies can accompany forged requests. CsrfFilter directly invokes its denial handler before normal downstream handling.' } },
  { id: 'preflight', title: 'Allowed CORS preflight, no credentials', topicId: 'browser-security', request: { ...valid, credential: 'missing', preflight: 'allowed' },
    prediction: { prompt: 'Allowed-origin OPTIONS preflight has no token. Does approving it authenticate the later GET?', options: ['Yes, CORS approval grants all API access', 'No; preflight succeeds separately and the actual request still needs security checks', 'Preflight must always return 401'], answer: 1, why: 'CORS processing precedes authentication and handles browser transport permission, not API user permissions.' } },
  { id: 'cors-denied', title: 'Disallowed CORS origin', topicId: 'browser-security', request: { ...valid, credential: 'missing', preflight: 'denied' },
    prediction: { prompt: 'OPTIONS asks for a cross-origin call from an unapproved origin. In the configured CORS processor model, where does it stop?', options: ['CORS: 403 before authentication/MVC', 'At the service after a DB update', 'It authenticates because OPTIONS is a login'], answer: 0, why: 'The configured CORS policy rejects the preflight. This is not evidence of an invalid password or token.' } },
  { id: 'session', title: 'Saved session + valid CSRF POST', topicId: 'security-authentication', request: { ...valid, credential: 'session', csrf: 'valid' },
    prediction: { prompt: 'A previously authenticated session supplies a saved context, valid CSRF token and sufficient permission. Must the password be rechecked on every POST?', options: ['Yes, session cookies contain the password', 'No; restore the saved context, authorize, and clear thread-local state after the request', 'No authorization is needed after login'], answer: 1, why: 'The session repository restores authentication state; the current request still needs CSRF and authorization. Clearing the thread context does not erase the persisted session.' } },
];
