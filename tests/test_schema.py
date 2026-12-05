import pathlib
import sqlite3
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]

class D1SchemaTests(unittest.TestCase):
    def test_schema_applies_and_enforces_unique_fingerprint(self):
        conn = sqlite3.connect(':memory:')
        conn.executescript((ROOT / 'database/d1/migrations/0001_initial.sql').read_text())
        conn.execute("INSERT INTO operator_accounts(operator_id,login_identifier,status,display_name,created_at,updated_at) VALUES ('op1','op1','active','Operator 1','2026-01-01','2026-01-01')")
        conn.execute("INSERT INTO phone_registry(phone_hmac,record_id,operator_id,status,accepted_at,operator_access_expires_at,created_at,updated_at) VALUES ('abc','rec1','op1','uploaded','2026-01-01','2026-01-02','2026-01-01','2026-01-01')")
        with self.assertRaises(sqlite3.IntegrityError):
            conn.execute("INSERT INTO phone_registry(phone_hmac,record_id,operator_id,status,accepted_at,operator_access_expires_at,created_at,updated_at) VALUES ('abc','rec2','op1','uploaded','2026-01-01','2026-01-02','2026-01-01','2026-01-01')")
        conn.close()

    def test_registry_does_not_have_raw_phone_columns(self):
        conn = sqlite3.connect(':memory:')
        conn.executescript((ROOT / 'database/d1/migrations/0001_initial.sql').read_text())
        columns = {row[1] for row in conn.execute('PRAGMA table_info(phone_registry)')}
        self.assertIn('phone_hmac', columns)
        self.assertNotIn('phone_number', columns)
        self.assertNotIn('phone_e164', columns)
        conn.close()

if __name__ == '__main__':
    unittest.main()
