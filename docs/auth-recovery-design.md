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
