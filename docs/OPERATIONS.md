# Operations runbook (draft)

## Daily
- Confirm laptop sync agent has no failed/dead-letter records.
- Check pending R2 queue age and free storage thresholds.
- Verify encrypted backup completion and checksum.

## Weekly
- Restore a recent backup into an isolated PostgreSQL instance.
- Review operator/device status and security audit events.
- Review Cloudflare request, D1 and R2 quotas.

## Device lost
- Disable operator or revoke the lost device immediately.
- Revoke device key and active sessions.
- Re-provision replacement device using approved secure recovery.

## Laptop unavailable
- Surveyors may continue submitting encrypted envelopes to Cloudflare while quotas permit.
- Do not delete R2 objects until laptop commit acknowledgement AND operator review expiry.
- Pause cloud acceptance at a safe storage threshold and retain unsent records on devices if laptop is unavailable for an extended period.

## Restore
- Provision a clean trusted Linux host.
- Restore encrypted backup only after retrieving the protected backup key.
- Verify schema version, row counts, constraints and audit history.
- Resume sync only after validation.
