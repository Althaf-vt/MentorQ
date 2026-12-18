# Database migration scripts

Idempotent, dry-runnable operational scripts for the API/button audit remediation. They are **never** run at application startup and must be executed manually against an explicit database name after taking a backup.

## Safety rules

- **Back up first.** Example: `mongodump --uri="mongodb://127.0.0.1:27017/mentorq_audit" --out=backups/mentorq_audit`.
- Every script is a **dry-run by default** and prints a JSON summary of planned changes. Pass `--apply` to write changes.
- `--db <databaseName>` is always required. `--uri <mongoUri>` or `MONGODB_URI` supplies the server/base URI (defaults to `mongodb://127.0.0.1:27017`).
- Run dry-run first, review the summary, apply to a copy/backup, then run `--apply` and repeat once to confirm zero remaining changes.
- Scripts are idempotent: re-running after a successful apply reports zero changes.
- Run migrations during a maintenance/quiescent window: some steps rewrite whole documents or arrays and are not transactional with concurrent application writes.

## Scripts

### `normalize-mentor-profiles.mjs`

Collection: `mentorprofiles` (archive: `mentorprofiles_archive`).

- Converts valid 24-hex string `user_id` values to `ObjectId`.
- Resolves duplicate `user_id` groups by keeping the most recently updated profile (`updated_at`, falling back to `updatedAt`/`created_at`) and archiving the rest to `mentorprofiles_archive` before deleting them from `mentorprofiles`.
- Normalizes 12-hour `operating_hours.start`/`end` values (for example `09:00 AM`, `6:00 PM`) to `HH:mm`; invalid time strings are reported and left untouched.
- Verifies no invalid or missing `user_id` values remain. If any exist, the script reports them and aborts before writing or creating the unique index.
- Ensures a unique index on `{ user_id: 1 }` (`user_id_1`).

### `normalize-favorites.mjs`

Collection: `users`.

- Converts valid 24-hex string entries in `favorite_mentors` to `ObjectId`.
- Removes invalid entries (reported in `invalidEntrySamples`) and deduplicates the resulting array.
- Reports non-array `favorite_mentors` fields without modifying them.

### `backfill-auth-fields.mjs`

Collections: `users`, `refreshtokens`.

- Sets `token_version: 0` on users where the field is missing or null.
- Creates the `refreshtokens` collection if needed and ensures indexes on `token_hash` (unique), `{ user_id: 1, revoked_at: 1 }`, and `{ expires_at: 1 }` with `expireAfterSeconds: 0`.
- The actual Mongoose schema uses the `refreshtokens` collection and snake_case fields (`token_hash`, `user_id`, `expires_at`); the audit report's camelCase names are conceptual.
- Announce a forced re-login to users as part of the token actor/version rollout; do not try to preserve old JWTs indefinitely.

### Ticket history casing decision (F4)

`tickets.status_history[].feedback_note` stays in the database as `feedback_note`; `TicketDtoMapper` translates it to camelCase `feedbackNote` in API responses. No database migration is required, and the API never exposes both spellings.

## Usage examples

Run from the repository root:

```powershell
node backend/scripts/migrations/normalize-mentor-profiles.mjs --db mentorq_audit
node backend/scripts/migrations/normalize-mentor-profiles.mjs --db mentorq_audit --apply
node backend/scripts/migrations/normalize-favorites.mjs --db mentorq_audit
node backend/scripts/migrations/normalize-favorites.mjs --db mentorq_audit --apply
node backend/scripts/migrations/backfill-auth-fields.mjs --db mentorq_audit
node backend/scripts/migrations/backfill-auth-fields.mjs --db mentorq_audit --apply
```

Use `--uri` to point at another server, for example `--uri mongodb://127.0.0.1:27017 --db mentorq_audit`.

## Verification

```powershell
node --check backend/scripts/migrations/normalize-mentor-profiles.mjs
node --check backend/scripts/migrations/normalize-favorites.mjs
node --check backend/scripts/migrations/backfill-auth-fields.mjs
```

## Rollback

Restore the database from the backup taken before `--apply`. The `mentorprofiles_archive` collection preserves duplicate profiles with `archived_at`, `archive_reason`, and `kept_profile_id` metadata for inspection.
