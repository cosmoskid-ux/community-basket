# Community Basket Authentication and Recovery Design

## Status

Design investigation only. This document does not activate authentication, change the live site, or authorize merging this branch.

## Why the first approach was stopped

Convex Auth v2's username/password recipe uses a password-component mutation explicitly named `_internal_dangerous_setPassword`. Its own source says application code must not call it. Convex Auth's custom method builder and session-revocation helper are also marked internal while those APIs are not stable. Community Basket will not depend on those interfaces for account recovery.

## Candidate supported integration

Use Convex's documented Custom JWT authentication provider, rather than Convex Auth's unstable custom-method API. Convex officially accepts custom JWTs signed with RS256 or ES256 when the issuer, audience, expiry, and JWKS configuration match.

The candidate design is:

1. Keep identity and credential records in the Community Basket Convex database.
2. Store normalized usernames with a unique index.
3. Hash passwords with Argon2id; never store plaintext passwords.
4. Generate a high-entropy recovery code at registration. Store only a cryptographic hash, mark it single-use, and rotate it after a successful reset.
5. Apply account-based rate limits to login and recovery attempts, with generic failure messages to reduce account enumeration.
6. Maintain refresh sessions in Convex, store only hashed refresh tokens, rotate them on use, and revoke all sessions after password recovery.
7. Issue short-lived signed access JWTs. Include the user and session identifiers in claims. Protected marketplace functions must check that the referenced session is still active, so a reset invalidates already-issued access tokens as well as refresh tokens.
8. Use Convex's documented custom-JWT provider configuration and a JWKS endpoint/key configuration. Keep signing private keys in server-side environment secrets only.
9. Replace the frontend Convex Auth wrapper with Convex's documented custom-provider integration. Do not expose refresh tokens in URLs or logs.

## Security gates before implementation

The candidate is not approved for production until all of these are proven:

- Password hashing and verification run in the Convex environment using maintained, supported libraries.
- JWT signing, key loading, JWKS publication, issuer and audience validation work on both development and production deployments.
- Browser session persistence and refresh-token storage are safe for the GitHub Pages + Convex hosting arrangement. No secret may be embedded in the frontend bundle.
- Session revocation is enforced by every protected public query and mutation, not just by the UI.
- Recovery-code verification, one-time consumption, rotation, and session revocation are transactionally safe against concurrent requests.
- Rate limiting, generic errors, and password validation are tested.
- Automated tests cover valid and invalid login, recovery, replayed codes, expired/revoked sessions, and concurrent recovery attempts.

## Rollout boundary

All work remains on `feature/username-recovery-auth`. The `main` branch, GitHub Pages deployment, and all Passogram projects remain untouched. No production secrets are requested or changed as part of this investigation.

## Findings from the Custom JWT review

### Confirmed by current Convex documentation

- Custom JWT providers are a documented Convex feature. Convex accepts RS256 or ES256 and validates the configured issuer and (when configured) audience against the JWT.
- Convex supports a JWKS URL or an embedded data URI for the public key set.
- Custom JWTs require `kid`, `alg`, and `typ` headers and `sub`, `iss`, and `exp` claims. Convex clients also expect `iat` to support token refresh.
- The Convex client `setAuth(fetchToken)` calls the supplied token-fetching function again when the current token expires or is rejected. This is a client hook, not a refresh-token service: the application must securely implement token issuance, refresh, rotation, and revocation.
- Convex's default runtime is V8/Workers-like, supports WebAssembly, and supports many browser-compatible npm libraries. Node-only libraries can be isolated in Node.js actions, which must call database queries/mutations through Convex function calls.
- Convex server environment variables can hold secrets and are not frontend bundle variables.
- Convex Auth's documented SPA token storage defaults to browser `localStorage`; its SSR flow can keep refresh tokens in HttpOnly cookies, but that SSR cookie pattern does not directly fit our GitHub Pages static SPA.

### Argon2id library investigation

- The `argon2id` npm package by OpenPGP.js provides a browser/Node implementation using WebAssembly, with a small published bundle and automatic SIMD fallback.
- This is a promising compatibility candidate because Convex's default runtime supports WebAssembly and browser-compatible npm packages.
- Documentation and package metadata do not prove that the package bundles and executes correctly inside Convex's deployed runtime, that its memory/time parameters fit Convex limits, or that the chosen parameters are appropriate for production.
- The package's published npm version is old enough that maintenance and dependency review are required before adoption. Do not treat it as approved merely because it exists or works in a browser.
- A proof-of-concept must run hash and verify operations inside an actual Convex development deployment, measure resource use, test malformed inputs, and confirm salts are generated with a cryptographically secure random source. No password hashes or test credentials should be committed.

### Important limitations still to prove

- Custom JWT validation does not itself provide password authentication, refresh-token rotation, logout, recovery-code verification, or session revocation.
- A GitHub Pages SPA cannot issue an HttpOnly cookie for its own origin through the separate Convex deployment. Storing a refresh token in browser JavaScript storage exposes it to any successful same-origin XSS; this risk must be explicitly assessed and mitigated. Moving the token from localStorage to another JavaScript-readable browser store does not remove that fundamental risk.
- Every protected Convex query and mutation must enforce active-session state. Merely checking that a JWT is cryptographically valid is insufficient for immediate revocation.
- Password hashing must use a maintained Argon2id implementation that is actually supported by the deployed Convex runtime. Web Crypto availability alone does not prove Argon2id support.
- A JWKS key-rotation and signing-key custody plan is required before production.
- The exact custom JWT refresh flow must be exercised end-to-end in the React app; the `setAuth` callback alone does not define how a refresh token is stored or rotated.

### Current decision

The Custom JWT path is technically plausible, but it is not yet approved as the implementation. The Argon2id WASM package is only a candidate, not a vetted dependency. The next proof-of-concept should first test this package in an isolated Convex development action and test JWT signing/verification and client refresh separately. Do not combine password verification and state-changing database work across multiple action transactions without designing for races. Before any real user account flow is implemented, settle the browser refresh-token storage risk and prove that session revocation is checked by every protected function. If those requirements cannot be met cleanly, stop and choose a supported auth provider or revise the recovery experience rather than weaken security.

### Isolated Argon2id runtime proof — passed

- Added `convex/authProof.ts`, a Node.js Convex action that creates an ephemeral random test password, hashes it using `libsodium-wrappers-sumo`'s Argon2id password-hashing API, confirms the generated hash uses the Argon2id format, accepts the correct password, and rejects an incorrect password.
- The test does not create users, persist credentials, or return the password or hash.
- The action fails the CI step if any verification check fails.
- GitHub Actions run **49756617845** completed successfully: Convex development deployment, isolated Argon2id proof execution, and TypeScript/Vite build all passed.
- This proves the selected libsodium Argon2id path executes successfully in a Convex Node.js action in the development deployment. It does not yet establish production-grade password parameters, account-level rate limiting, JWT issuance/refresh, secure browser session storage, or session revocation.
- The older standalone `argon2id` package remains rejected as a dependency because its upstream repository's latest release is from 2023. The proof uses maintained libsodium wrappers instead.

