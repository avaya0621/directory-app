# Security checklist before production

- [ ] Implement a real authentication issuer; Worker JWT verification does not create accounts or issue tokens.
- [ ] Use Argon2id/scrypt or a reviewed identity provider; do not implement password storage casually.
- [ ] Enable MFA for the sole administrator.
- [ ] Implement operator invitation, activation, suspension, deactivation and session revocation.
- [ ] Implement device registration, pairing, revocation and operator-group key recovery.
- [ ] Implement AES-256-GCM envelope encryption and authenticated key wrapping for laptop and operator recipients.
- [ ] Store laptop private key and HMAC secret separately from source code; maintain tested recovery copies.
- [ ] Add rate limits, abuse controls, request-size limits and strict CORS allowlist.
- [ ] Verify all admin endpoints require admin role; derive operator ID only from verified token.
- [ ] Enforce 24-hour expiry server-side and on every device; never trust device clock.
- [ ] Keep R2 until both laptop acknowledgement and review expiry.
- [ ] Implement safe retries/idempotency and dead-letter/reconciliation handling.
- [ ] Restrict PostgreSQL to localhost/LAN; never expose port 5432 publicly.
- [ ] Encrypt laptop disk and backups; test restore from external SSD and Drive.
- [ ] Redact PII, passwords, JWTs and secrets from logs and telemetry.
- [ ] Add Cloudflare quota alerts and application-level storage/write circuit breakers.
- [ ] Review privacy notice, consent, retention, deletion and incident-response procedures.
- [ ] Complete threat modelling and independent security review before real data.
