# Shared records and flowers

The Worker uses the `DB` D1 binding. Apply `migrations/0001_records.sql` to an isolated local database before testing. The Worker and browser share the story validator in `src/shared/story.ts`. The client generates 32 random bytes with Web Crypto, encodes them as lowercase hexadecimal, stores the token locally and sends it as `Authorization: Bearer <token>` for writes and optional board highlighting. The token is never returned. Only its SHA-256 digest is stored. Losing browser storage loses access to that anonymous identity.

## Routes

| Method | Route | Response |
| --- | --- | --- |
| GET | `/api/health` | `{ok:true}` after a database query |
| GET | `/api/board?category=bloom` | `{category,entries}` |
| GET | `/api/flowers` | `{flowers}`, up to eight recent visitors |
| POST | `/api/score` | `{ok:true}`, with a completed Submission JSON body |
| POST | `/api/flowers` | `{ok:true}`, with `{run,flower,message?}` JSON |

Board categories are `bloom`, `speed`, `combat` and `endings`. Each entry has rank, name, avatar, stats, result, ending and me. Results are Bloom points, elapsed milliseconds, combat performance out of 1,000, or distinct endings out of five. The top 50 and the current player's entry are returned. Equal results share a rank. A player's best eligible run represents that player on each board. Endings count distinct endings across that player's posted runs. Only completed victories qualify for the Guardian board.

The speed clock is supplied by the client, starting at first player control and stopping at the final choice. Rewinding a branch or teleporting makes a journey ineligible for Fastest. Walking to a map pin or following the gold star still qualifies. The save remembers `mapTravel` for the results screen. Submissions use the existing `replay` flag for either kind of assisted run, so the D1 schema stays the same. These runs can earn Bloom, Guardian and Endings records. Bloom has no speed tie-breaker. Flower planting validates a completed journey, but never posts it to the boards. Flower and message values come from the constants in `src/shared/records.ts`. A flower can be planted once per journey. Repeating the same write is safe. Changing its payload under the same journey ID returns 409. Score posting uses the same rule independently.

## Limits and privacy

JSON bodies are limited to 32 KiB. Writes require a valid token and are rate-limited per token and, when available, per Cloudflare connecting IP. Rate counters expire after 48 hours on subsequent writes. Display names are public and may be duplicated. The public API omits identity hashes, run IDs and raw event histories. Flowers contain only preset messages. Render names as text.

The server checks story transitions and calculates scores from validated events. This is a casual browser competition. A modified client can fabricate a legal event history, timing or combat statistics. Browser tokens identify installations without verifying the person behind the browser. Rate limits reduce casual abuse and cannot prevent determined cheating.

## Local checks

Run `node scripts/check-records.mjs` for an isolated in-memory SQLite smoke test, or `npm test` for the Vitest suite. The SQLite adapter implements the D1 operations used by the Worker and applies the actual migration. It never connects to a remote database. Node 24 or newer is recommended for the built-in SQLite module. Test identities and entries exist only in memory. Use the project's Wrangler local migration command to verify the Cloudflare runtime separately.
