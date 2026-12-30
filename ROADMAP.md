# Roadmap

Unify is built and maintained incrementally. This is the running list of what's
done and what's next.

## Shipped

- [x] Project scaffold (Next.js 16, TypeScript, Tailwind)
- [x] Prisma schema with `User`, `ConnectedAccount`, `Email` + pgvector
- [x] Clerk auth (Google + Microsoft)
- [x] Gmail + Outlook OAuth connect flow with encrypted tokens
- [x] Inngest background sync (fetch → embed → store)
- [x] Dense, date-sorted email list with provider badges
- [x] Semantic search: pgvector top-20 + streaming Claude answers with citations
- [x] CI (lint, type-check, build) + Docker Compose for local Postgres
- [x] Keyboard shortcuts for search (`/`, `⌘K`, `Esc`)
- [x] Account settings: disconnect a mailbox and delete its emails (user-scoped, cascading)
- [x] Encrypted email text, account deletion and a privacy page
- [x] Email detail view (slide-over drawer with full message)
- [x] Incremental sync: after the first backfill, only fetch mail newer than `lastSyncedAt`
- [x] Clickable `[n]` citations in the answer that jump to and highlight the source email
- [x] Search history and saved searches
- [x] Rate limiting on the search endpoint (10 searches a minute and 30 a day per user)
- [x] Loading skeletons + empty states that say what to do next
- [x] Open a source email straight from an answer
- [x] Unit tests (Vitest, 104 tests): `crypto`, `format`, embeddings, `env`, semantic search wiring, token refresh, incremental-sync query building, citation parsing, retry and partial-sync handling, search streaming, search history and limits, and the email APIs (detail + disconnect, incl. user scoping)

## Next up

- [ ] Per-thread summaries

## Later

- [ ] More connectors (Slack, Notion, Google Drive)
- [ ] Deploy a public demo (Vercel + hosted Postgres)
