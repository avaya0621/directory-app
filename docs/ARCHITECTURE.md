# Architecture and key decisions

## Source-of-truth boundaries
- PostgreSQL on the owner's laptop is the permanent repository for complete contact profiles and admin reports.
- D1 is the global uniqueness registry: keyed HMAC phone fingerprint is its primary key.
- R2 holds encrypted envelopes until laptop acknowledgement **and** 24-hour review expiry.
- Client devices keep encrypted local records until server acceptance and the review-window policy permits removal.

## Cross-device 24-hour review
Each record gets a random data-encryption key (DEK) and AES-256-GCM ciphertext. The DEK is wrapped separately to (1) the laptop's public key and (2) the operator-group public key. Each operator device is registered and paired. The group private key must be provisioned to another device through an authenticated QR/pairing flow or equivalent secure key-transfer design. The backend must not possess either private key. Device revocation, operator deactivation and loss recovery need explicit policies.

## Expiry and deletion
`accepted_at` and `operator_access_expires_at` are set by the Worker on first successful reservation; expiry is server acceptance + 24 hours. Editing never extends expiry. R2 deletion requires both laptop acknowledgement and expiry. Operator retrieval endpoints must filter by authenticated operator ID and expiry on every request.

## Registry transaction notes
D1 uniqueness is authoritative for cross-operator duplicates. PostgreSQL also has unique constraints on canonical E.164 phone and HMAC as defense in depth. Excel imports and mobile submission must use one shared reservation API. Partial failures require idempotent retry/reconciliation; never release a fingerprint if a corresponding envelope may exist.

## Number normalization
Use `libphonenumber-js/max` with default region IN. Accept valid Indian MOBILE, FIXED_LINE or FIXED_LINE_OR_MOBILE types and convert to E.164 before HMAC. Complete STD code is required for landlines. A format-valid number is not proof of reachability; a verification call or OTP is a separate optional process.

## Sensitive data
- No raw phone/contact content in D1.
- No plaintext contact body in R2.
- No secrets in Git or client bundles.
- CORS restricted to deployed app origins.
- Logs redact PII and tokens.
- HMAC is pseudonymization, not anonymization.
- Encrypt backups before Google Drive upload.
