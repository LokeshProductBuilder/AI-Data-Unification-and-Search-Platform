# Unify

[![Live demo](https://img.shields.io/badge/Live%20demo-Try%20it-2563eb)](https://lokeshproductbuilder.github.io/AI-Data-Unification-and-Search-Platform/demo/)
[![CI](https://github.com/LokeshProductBuilder/AI-Data-Unification-and-Search-Platform/actions/workflows/ci.yml/badge.svg)](https://github.com/LokeshProductBuilder/AI-Data-Unification-and-Search-Platform/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A personal data platform. Connect Gmail and Outlook, upload files or pick them from Google Drive, and search them with natural language powered by Claude.

**[Visit the website](https://lokeshproductbuilder.github.io/AI-Data-Unification-and-Search-Platform/)**. A quick look at what Unify does, with an example you can try.

**[▶ Try the interactive demo](https://lokeshproductbuilder.github.io/AI-Data-Unification-and-Search-Platform/demo/)**. A clickable front-end prototype with sample data (no sign-in required). The full stack (auth, OAuth, embeddings, vector search, streaming answers) lives in this repo.

## Product docs

- [**Case study**](docs/case-study.md): the problem, product decisions and tradeoffs, and what I'd measure next.
- [**Product Requirements Document (PRD)**](PRD.md): problem, users, goals, requirements, success metrics, and phasing.
- [**Use cases**](docs/use-cases.md): user stories, flows, and the edge cases considered.
- [**Roadmap**](ROADMAP.md): what's shipped and what's next.

![Unify dashboard: AI search over Gmail + Outlook with cited sources](docs/dashboard.png)

> _Dashboard UI with sample data: a natural-language question is embedded, matched against your emails with a pgvector similarity search, and answered by Claude with citations back to the specific messages._

## Stack

| Concern         | Choice                                            |
| --------------- | ------------------------------------------------- |
| Framework       | Next.js 16 (App Router) + TypeScript              |
| Styling         | Tailwind CSS                                      |
| Auth            | Clerk (Google + Microsoft OAuth)                  |
| Database        | Postgres + Prisma + pgvector                      |
| Email ingest    | Gmail API + Microsoft Graph API                   |
| Embeddings      | OpenAI `text-embedding-3-small` (1536-dim)        |
| Search / answer | Anthropic `claude-sonnet-5-6` (streaming)         |
| Background jobs | Inngest                                           |

## What it does

1. **Sign in** with Google or Microsoft via Clerk.
2. **Connect an account**: OAuth grants mailbox access; tokens are encrypted at rest.
3. **Sync**: an Inngest job fetches your last 500 emails in groups, embeds each, and stores them
   with the sender, recipients, subject and text encrypted.
4. **Search**: type a question; we embed it, run a pgvector top-20 similarity search, and
   stream a Claude answer that cites which emails it used. Click a source to open it.
   Recent questions are remembered, and you can save the ones you ask often.
   Each user gets 10 searches a minute and 30 a day.
5. **Browse**: a date-sorted list of every email with a Gmail/Outlook badge.
6. **Manage**: disconnect a mailbox at any time, which deletes its stored emails and ends
   Gmail access. Deleting your account removes everything. `/privacy` has the details.

## Project structure

```
unified/
├── prisma/
│   └── schema.prisma            # User, ConnectedAccount, Email (+ vector(1536)), searches
├── src/
│   ├── proxy.ts                 # Clerk route protection
│   ├── app/
│   │   ├── layout.tsx           # ClerkProvider, fonts, global shell
│   │   ├── globals.css          # Tailwind + design tokens
│   │   ├── page.tsx             # Landing / redirect
│   │   ├── sign-in/[[...sign-in]]/page.tsx
│   │   ├── sign-up/[[...sign-up]]/page.tsx
│   │   ├── dashboard/page.tsx   # Search bar + connect + email list
│   │   ├── stats/page.tsx       # Owner-only activity: visits, sign-ins, mailboxes
│   │   ├── privacy/page.tsx     # What is stored, who sees it, how to delete it
│   │   └── api/
│   │       ├── connect/gmail/{route,callback}.ts
│   │       ├── connect/outlook/{route,callback}.ts
│   │       ├── emails/route.ts  # Paginated email list
│   │       ├── search/route.ts  # Embed → pgvector → stream Claude
│   │       ├── searches/route.ts # Recent + saved questions
│   │       ├── sync/route.ts    # Kick off a sync
│   │       ├── me/route.ts      # Delete the account and its data
│   │       ├── visit/route.ts   # Count a website or demo open
│   │       └── inngest/route.ts # Inngest endpoint
│   ├── components/
│   │   ├── top-bar.tsx          # Logo + Clerk UserButton
│   │   ├── connect-first.tsx    # First step: pick a mailbox
│   │   ├── dashboard.tsx        # Mailbox state shared by the panels below
│   │   ├── accounts-panel.tsx   # Mailboxes, live status, disconnect
│   │   ├── search-bar.tsx       # Streaming NL search + citations
│   │   ├── search-history.tsx   # Saved + recent questions dropdown
│   │   ├── skeleton.tsx         # Loading placeholders
│   │   ├── email-detail.tsx     # One email, opened over the page
│   │   ├── email-list.tsx       # Date-sorted, infinite scroll
│   │   └── provider-badge.tsx   # Gmail / Outlook colored badge
│   ├── inngest/
│   │   ├── client.ts            # Inngest client + event schema
│   │   └── functions.ts         # syncMailbox job
│   ├── lib/
│   │   ├── env.ts               # Validated env access + redirect URIs
│   │   ├── prisma.ts
│   │   ├── crypto.ts            # AES-256-GCM encryption
│   │   ├── email-crypto.ts      # Encrypts the text of stored emails
│   │   ├── user.ts              # Clerk <-> User sync helper
│   │   ├── accounts.ts          # Persist account + first sync
│   │   ├── sync.ts              # Queue sync jobs
│   │   ├── connect-status.ts    # Messages shown after connecting
│   │   ├── text.ts              # HTML to text + safe truncation
│   │   ├── tokens.ts            # Decrypt + transparent token refresh
│   │   ├── embeddings.ts        # OpenAI embeddings + vector literal
│   │   ├── email-store.ts       # Upsert emails + write pgvector column
│   │   ├── search-history.ts    # Record, save + clear questions
│   │   ├── rate-limit.ts        # Per-user search limit
│   │   ├── empty-inbox.ts       # Why the inbox is empty
│   │   ├── search.ts            # pgvector top-20 cosine search
│   │   ├── anthropic.ts         # Claude client
│   │   ├── format.ts            # Date/sender formatting helpers
│   │   ├── gmail.ts             # Gmail OAuth + fetch + normalise
│   │   └── outlook.ts           # Microsoft Graph OAuth + fetch
│   └── types/index.ts
```

## Local setup

```bash
cp .env.example .env          # fill in keys
npm install

# Postgres with pgvector (quickest: Docker)
docker run -d --name unified-pg -p 5432:5432 \
  -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=unified pgvector/pgvector:pg16

npm run db:push               # create tables + enable pgvector (re-run after schema changes)
npm run dev                   # http://localhost:3000

# In a second terminal, run the Inngest dev server for background sync:
npx inngest-cli@latest dev
```

### Required OAuth setup

- **Clerk**: create an app, enable Google and Microsoft social connections.
- **Google Cloud**: OAuth web client, scopes `gmail.readonly`, `drive.file` and
  `calendar.events.owned.readonly`, redirects
  `http://localhost:3000/api/connect/gmail/callback`,
  `http://localhost:3000/api/connect/drive/callback` and
  `http://localhost:3000/api/connect/calendar/callback`. Enable the Gmail, Drive,
  Calendar and Google Picker APIs. Drive reads only files the person picks.
- **Azure AD**: app registration, delegated `Mail.Read` + `User.Read` + `offline_access`, redirect
  `http://localhost:3000/api/connect/outlook/callback`.

Generate the token encryption key:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

## Testing

Unit tests run with [Vitest](https://vitest.dev), 115 tests covering the
security- and correctness-critical paths: AES-256-GCM token and email encryption, env
validation, date/sender formatting, embedding + pgvector serialization,
semantic-search query wiring, OAuth token refresh, incremental-sync query
building (Gmail + Graph), citation parsing, and the email APIs (message detail +
account disconnect), including user-scoping checks that prevent cross-account
reads or deletes:

```bash
npm test          # run once
npm run test:watch
```

Tests also run on every push and pull request via GitHub Actions.
