# Acceptance test plan

Production is not ready until all tests pass.

## Contact data
- [ ] Name, mobile/landline, gender, age, district, prakhand and profession mandatory.
- [ ] Designation and address optional.
- [ ] Validate age range and controlled gender/profession values.
- [ ] Normalize valid Indian mobile and complete landline variations across 0/+91/spaces.
- [ ] Reject short/local-only landlines.
- [ ] Do not represent format validity as proof of reachability.

## Duplicate prevention
- [ ] Concurrent submissions of same normalized number produce exactly one reservation.
- [ ] Excel imports and operator submissions use the same registry.
- [ ] PostgreSQL unique constraints provide a second defense.
- [ ] Failed uploads retry without duplicate records or unsafe reservation release.

## Access
- [ ] Operator sees only own records through server acceptance + 24 hours.
- [ ] Same operator can retrieve unexpired records from a second registered device.
- [ ] A different operator cannot retrieve those records.
- [ ] After 24 hours, all devices are denied, regardless of device clock.
- [ ] Admin has complete access and all admin actions are audited.
- [ ] Disabling/deleting operator access does not silently delete historical contacts.

## Synchronisation
- [ ] Offline entries remain available until acknowledged.
- [ ] R2 record retained until both laptop acknowledgement and review expiry.
- [ ] Laptop retries after commit but before acknowledgement do not create duplicate contacts.
- [ ] Quota exhaustion pauses new cloud submissions safely.
- [ ] Device loss and key recovery are tested.

## Import/export and recovery
- [ ] XLSX/CSV preview, field mapping and error reports.
- [ ] Duplicates within file and registry are reported.
- [ ] Filtered and complete database exports work.
- [ ] Every import/export is audited.
- [ ] Google Drive and external SSD backups restore successfully.
