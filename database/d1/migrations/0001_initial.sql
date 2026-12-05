-- Only keyed phone fingerprints and minimum operational metadata. No raw contact profiles.
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS phone_registry (
 phone_hmac TEXT PRIMARY KEY, record_id TEXT NOT NULL UNIQUE, operator_id TEXT,
 source TEXT NOT NULL DEFAULT 'operator' CHECK(source IN ('operator','admin_import','admin_manual')),
 status TEXT NOT NULL CHECK(status IN ('reserved','uploaded','committed','rejected')),
 r2_object_key TEXT, accepted_at TEXT NOT NULL, operator_access_expires_at TEXT,
 laptop_acknowledged_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS phone_registry_operator_recent_idx ON phone_registry(operator_id,accepted_at DESC);
CREATE INDEX IF NOT EXISTS phone_registry_sync_pending_idx ON phone_registry(status,laptop_acknowledged_at,created_at);
CREATE INDEX IF NOT EXISTS phone_registry_cleanup_idx ON phone_registry(laptop_acknowledged_at,operator_access_expires_at);
CREATE TABLE IF NOT EXISTS operator_accounts (
 operator_id TEXT PRIMARY KEY, login_identifier TEXT NOT NULL UNIQUE, password_hash TEXT,
 status TEXT NOT NULL CHECK(status IN ('invited','active','suspended','disabled')),
 display_name TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS operator_devices (
 device_id TEXT PRIMARY KEY, operator_id TEXT NOT NULL REFERENCES operator_accounts(operator_id),
 device_label TEXT NOT NULL, public_key TEXT NOT NULL, key_thumbprint TEXT NOT NULL,
 registered_at TEXT NOT NULL, revoked_at TEXT, UNIQUE(operator_id,key_thumbprint)
);
