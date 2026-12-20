-- What the analysis found in a report, kept when the report arrives so the list can show it and filter on it without opening any zip: `finding` is the code of the main finding (a cause
-- of high or medium confidence, else a mismatch, else empty) and `fingerprint` a short signature that groups the same bug across players (a crash is module+offset+BuildId, a refused
-- sign-in the normalised error, anything else the finding code). Two empty columns on each table of reports; nothing else is touched. Run it BEFORE deploying the relay that fills them
-- (the relay still takes and lists reports without them). Run once, after 0040 and before 0042:
-- npx wrangler d1 execute gameport-votes --remote --file=migrations/0041_report_finding.sql
ALTER TABLE reports ADD COLUMN finding TEXT;
ALTER TABLE reports ADD COLUMN fingerprint TEXT;
ALTER TABLE reports_test ADD COLUMN finding TEXT;
ALTER TABLE reports_test ADD COLUMN fingerprint TEXT;
