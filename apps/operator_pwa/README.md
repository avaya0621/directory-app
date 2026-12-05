# Operator PWA

The iPhone operator client will be a responsive installable PWA using IndexedDB for a local pending queue and WebCrypto for local encryption and multi-device record envelopes.

Requirements: web app manifest, offline app shell, idempotent UUID queue, no PII in logs/analytics, authenticated API calls, visible pending/synced/failed status, manual Sync Now, persistent storage request while assuming iOS may evict it, and sync on app open/resume/while active. Reliable background sync on iOS must not be promised.

No production-data PWA client is included yet.
