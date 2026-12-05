BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TYPE account_status AS ENUM ('invited','active','suspended','disabled');
CREATE TYPE contact_source AS ENUM ('operator','admin_import','admin_manual');
CREATE TYPE gender_type AS ENUM ('female','male','other','prefer_not_to_say');
CREATE TABLE districts (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL UNIQUE, code TEXT UNIQUE,
 is_active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE prakhand (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), district_id UUID NOT NULL REFERENCES districts(id),
 name TEXT NOT NULL, code TEXT, is_active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(district_id,name), UNIQUE(district_id,code), UNIQUE(id,district_id)
);
CREATE TABLE professions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL UNIQUE,
 is_active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE admin_users (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 login_identifier TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
 mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE, status account_status NOT NULL DEFAULT 'active',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE operators (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), display_name TEXT NOT NULL, login_identifier TEXT NOT NULL UNIQUE,
 password_hash TEXT, status account_status NOT NULL DEFAULT 'invited', created_by_admin TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), disabled_at TIMESTAMPTZ
);
CREATE TABLE operator_devices (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), operator_id UUID NOT NULL REFERENCES operators(id),
 device_label TEXT NOT NULL, device_key_thumbprint TEXT NOT NULL, public_key_pem TEXT NOT NULL,
 registered_at TIMESTAMPTZ NOT NULL DEFAULT now(), last_seen_at TIMESTAMPTZ, revoked_at TIMESTAMPTZ,
 UNIQUE(operator_id,device_key_thumbprint)
);
CREATE TABLE contacts (
 id UUID PRIMARY KEY,
 full_name TEXT NOT NULL CHECK(length(trim(full_name)) BETWEEN 1 AND 160),
 phone_e164 TEXT NOT NULL UNIQUE, phone_hmac CHAR(64) NOT NULL UNIQUE,
 gender gender_type NOT NULL, age SMALLINT NOT NULL CHECK(age BETWEEN 1 AND 120),
 district_id UUID NOT NULL REFERENCES districts(id), prakhand_id UUID NOT NULL,
 profession_id UUID NOT NULL REFERENCES professions(id), designation TEXT, address TEXT,
 FOREIGN KEY(prakhand_id,district_id) REFERENCES prakhand(id,district_id),
 source contact_source NOT NULL, entered_by_operator_id UUID REFERENCES operators(id), created_by_admin TEXT,
 accepted_at TIMESTAMPTZ NOT NULL, operator_access_expires_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), deleted_at TIMESTAMPTZ,
 CHECK((source='operator' AND entered_by_operator_id IS NOT NULL AND operator_access_expires_at = accepted_at + interval '24 hours') OR (source <> 'operator' AND operator_access_expires_at IS NULL))
);
CREATE INDEX contacts_district_prakhand_idx ON contacts(district_id,prakhand_id) WHERE deleted_at IS NULL;
CREATE INDEX contacts_profession_idx ON contacts(profession_id) WHERE deleted_at IS NULL;
CREATE INDEX contacts_accepted_at_idx ON contacts(accepted_at DESC);
CREATE INDEX contacts_operator_recent_idx ON contacts(entered_by_operator_id,accepted_at DESC) WHERE deleted_at IS NULL;
CREATE TABLE import_batches (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), filename TEXT NOT NULL, uploaded_by_admin TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('staged','validating','committing','completed','completed_with_errors','failed')),
 total_rows INTEGER NOT NULL DEFAULT 0, accepted_rows INTEGER NOT NULL DEFAULT 0, rejected_rows INTEGER NOT NULL DEFAULT 0,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), completed_at TIMESTAMPTZ
);
CREATE TABLE import_errors (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, batch_id UUID NOT NULL REFERENCES import_batches(id) ON DELETE CASCADE,
 row_number INTEGER NOT NULL, reason_code TEXT NOT NULL, reason_detail TEXT, row_snapshot JSONB,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE sync_events (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, record_id UUID NOT NULL, operator_id UUID,
 event_type TEXT NOT NULL, remote_reference TEXT, occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 details JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX sync_events_record_idx ON sync_events(record_id,occurred_at);
CREATE TABLE audit_logs (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor_type TEXT NOT NULL CHECK(actor_type IN ('admin','operator','system')), actor_id TEXT NOT NULL,
 action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT, occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 request_id TEXT, details JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX audit_logs_time_idx ON audit_logs(occurred_at DESC);
COMMIT;
