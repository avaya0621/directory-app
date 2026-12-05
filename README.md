# Field Survey & Contact Management System

An offline-first contact collection system for field operators, with owner-controlled administration, duplicate phone prevention, a laptop-hosted PostgreSQL archive, and encrypted backups.

## Agreed product scope

- **Android operators:** Flutter application.
- **1–2 iPhone operators:** installable web app/PWA; native iOS is postponed.
- **Administrator:** responsive web dashboard, primarily used from the owner's Linux laptop.
- **Permanent full-contact database:** PostgreSQL on the owner's laptop.
- **Cloud services:** Cloudflare Workers (API), D1 (keyed phone-number fingerprints), R2 (encrypted temporary record envelopes).
- **Backups:** encrypted external SSD and encrypted Google Drive backup.
- **Source control:** private GitHub repository; local Git repository can be initialized from this starter.
- **Operator rules:** individual accounts; own records only; 24-hour access from server acceptance; same operator may use any registered device.
- **Administrator rules:** owner controls operators, full contact data, Excel/CSV imports and exports, reports, backups and audit history.

### Contact fields

Mandatory: full name, Indian mobile/complete landline number, gender, age, district, prakhand/block, profession.

Optional: designation and address.

## Status — foundation starter, not production-ready

This repository includes the initial PostgreSQL and D1 schemas, a Cloudflare Worker foundation, an OpenAPI contract, laptop encrypted-envelope retrieval/spool utility, operational/security documentation and tests.

**It is not yet a complete application and must not be used with real personal data.** The following are still to be implemented and tested: authentication/token issuance, device enrollment and secure pairing, production encryption/key recovery, complete laptop decrypt-and-commit agent, Android app, iPhone PWA, admin dashboard, Excel import/export, backups, monitoring and deployment hardening. The Worker protected routes require a JWT from an authentication issuer that is not included yet.

## Architecture

1. Client keeps pending entries in encrypted local storage.
2. Worker normalizes an Indian phone number using numbering metadata, computes a keyed HMAC-SHA-256 fingerprint and reserves it uniquely in D1.
3. The full record is encrypted on the client with a random data key. The data key is separately wrapped for the laptop and the operator-group key so the same operator can review recent records on another registered device.
4. R2 holds the encrypted envelope. D1 holds only the HMAC fingerprint and minimal operational metadata; no raw number or readable contact profile is stored there.
5. Laptop sync downloads the laptop-recipient envelope, decrypts it locally, commits it idempotently to PostgreSQL, then acknowledges it.
6. R2 objects are removed only after **both** laptop acknowledgement and expiry of the operator's 24-hour review window.
7. The laptop creates encrypted backups to external storage and Google Drive.

HMAC fingerprints are pseudonymous, not anonymous. Workers process the submitted phone number transiently to calculate the HMAC. Cloudflare region hints do not guarantee India-only storage.

## Repository layout

```text
apps/mobile_flutter/          Flutter Android client (planned)
apps/operator_pwa/            iPhone PWA (planned)
apps/admin_web/               Administrator dashboard (planned)
services/cloudflare_worker/   TypeScript Worker + D1/R2 starter
services/laptop_sync/         Safe encrypted-envelope spool utility; DB commit/decryption pending
database/postgres/migrations/ Complete local database schema
database/d1/migrations/       Cloud phone-registry schema
api/                          OpenAPI contract
docs/                         Architecture, security and operations
tests/                        D1 schema smoke tests and acceptance plan
scripts/                      Local checks and secret generator
```

## Prerequisites on Linux

- Git 2.40+
- Docker Engine + Docker Compose plugin
- Node.js 22 LTS + npm
- Python 3.11+
- Flutter stable + Android Studio (when beginning the Android client)

Install from your Linux distribution's official repositories/instructions. This starter does not install system packages automatically.

## 1. Get the project ready

```bash
unzip field-survey-system-starter.zip
cd field-survey-system
cp .env.example .env
```

Edit `.env` and set a strong local-only PostgreSQL password. Do not expose PostgreSQL to the public internet.

## 2. Start local PostgreSQL

```bash
docker compose up -d postgres
docker compose exec -T postgres psql -U fieldapp -d field_survey \
  -f - < database/postgres/migrations/0001_initial.sql
docker compose exec postgres pg_isready -U fieldapp -d field_survey
```

The Compose file binds PostgreSQL only to `127.0.0.1`. The initial migration is intended to be applied once to a fresh database.

## 3. Run Cloudflare Worker locally

```bash
cd services/cloudflare_worker
npm install
cp .dev.vars.example .dev.vars
```

Generate independent random values for the three secrets (from the project root):

```bash
python3 scripts/generate_secrets.py
```

Put the generated values in `services/cloudflare_worker/.dev.vars`. Do not commit that file.

Authenticate Wrangler and create cloud resources when you are ready to use your own Cloudflare account:

```bash
npx wrangler login
npx wrangler d1 create field-survey-registry
npx wrangler r2 bucket create field-survey-encrypted-records
```

Copy the D1 `database_id` returned by Wrangler into `wrangler.toml`. Then apply the local migration and start the Worker:

```bash
npx wrangler d1 migrations apply field-survey-registry --local
npx wrangler dev
```

Open `http://127.0.0.1:8787/health` to test the public health endpoint. Protected routes cannot be exercised until the authentication issuer is implemented and a valid operator token is issued. Do not deploy the current starter to production.

## 4. Run schema tests

From the project root:

```bash
python3 -m unittest discover -s tests -v
python3 -m py_compile services/laptop_sync/fetch_pending.py scripts/generate_secrets.py
```

## 5. Git / private GitHub

The ZIP includes a local Git repository with `main` and `develop` branches already initialized. Check it with:

```bash
git status
git branch --list
```

Create a **private** repository under your own GitHub account, then connect and push:

```bash
git remote add origin YOUR_PRIVATE_GITHUB_REPOSITORY_URL
git push -u origin main
git push -u origin develop
```

If you use the separate `.gitbundle` instead, restore it with `git clone field-survey-system.gitbundle field-survey-system`.

Never commit `.env`, `.dev.vars`, access tokens, JWT/HMAC/encryption keys, contact records, exported spreadsheets, database dumps or backups.

## Next implementation milestones

1. Authentication issuer, password hashing, admin MFA, operator lifecycle, device registration and secure multi-device pairing.
2. Worker admin-import reservation endpoint, robust reservation reconciliation, payload-size/rate/quota guards, and R2 retention cleanup.
3. Laptop envelope decryption, PostgreSQL idempotent commit, acknowledgement and tested encrypted backup/restore.
4. Flutter Android client and iPhone PWA with encrypted offline storage.
5. Administrator dashboard, staged Excel/CSV imports, filtered/full Excel export and reports.
6. Security review, quota/failure tests, small field pilot and production deployment.

Read `docs/SECURITY.md`, `docs/ARCHITECTURE.md` and `tests/ACCEPTANCE.md` before using live contact data.
