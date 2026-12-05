# Laptop sync agent (implementation skeleton)

The production agent will poll `/internal/sync/pending`, decrypt the laptop-recipient envelope, validate it, commit the contact using an idempotent PostgreSQL transaction, then call `/internal/sync/ack`.

Never acknowledge a record until the PostgreSQL transaction commits. The same `record_id` must be safe to process repeatedly. Never log plaintext phone numbers, names, addresses or decrypted payloads.

Required implementation:
- AES-256-GCM per-record encryption;
- DEK wrapped to laptop and operator-group public keys;
- private keys protected by OS permissions/encryption and recovery procedures;
- key rotation and revocation;
- schema validation before writes;
- PostgreSQL commit then remote acknowledgement.

No fake decryptor or automatic acknowledgement is included; either would risk acknowledging data that was not safely stored.

## Interim fetch-only utility

`fetch_pending.py` can be used to retrieve encrypted envelopes into a permission-restricted local spool. It intentionally **does not acknowledge** records and does not decrypt or write PostgreSQL; therefore records remain available in R2. Configure `FIELD_API_URL`, `LAPTOP_SYNC_TOKEN`, and `FIELD_SYNC_SPOOL` in your shell before running:

```bash
export FIELD_API_URL="https://YOUR_WORKER.workers.dev"
export LAPTOP_SYNC_TOKEN="YOUR_LONG_SYNC_SECRET"
python3 services/laptop_sync/fetch_pending.py
```

This utility is only a safe transport diagnostic. It is not the final sync agent.
