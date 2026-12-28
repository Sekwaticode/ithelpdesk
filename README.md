# TriageDesk

A help desk for a small IT support company that looks after other small businesses. Clients describe a problem in plain
English, and a technician reviews and answers every ticket.

The full plan is in [SPEC.md](SPEC.md). **Phases 1 to 3 are built:** clients report problems and
follow them, and technicians work through a queue. AI drafts a triage and a reply for each ticket, and nothing it writes
reaches a client until a technician approves it.

## Set it up

Needs Node.js 22.18 or newer and a Supabase project.

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill it in. The comments say where each value comes from.
3. In Supabase, open **Authentication > Sign In / Providers** and turn off **Allow new users to sign up**.
4. `npm run db:push` creates the tables.
5. `npm run seed` adds three invented companies, six people and 15 tickets. It only runs on an empty database.
6. `npm run dev`, then open http://localhost:3000.

Everyone in the sample data signs in with your `DEMO_PASSWORD`:

| Person | Email | Role |
| --- | --- | --- |
| Maya, Tom | `maya@example.com`, `tom@example.com` | Client, Ostrel Dental |
| Priya | `priya@example.com` | Client, Finch & Tallow Accounting |
| Luca | `luca@example.com` | Client, Karrow Building |
| Sam, Ines | `sam@example.com`, `ines@example.com` | Technician |

## AI triage

`AI_MODE=sample` returns saved answers and needs no API key. For real ones, set `AI_MODE=live` and `ANTHROPIC_API_KEY`, which
costs money per ticket. The AI is sent a ticket's title, description and source, and no names, emails or company. It gets
30 seconds and one retry if its answer is unusable. If it still fails, the ticket is unaffected and a technician can retry
or reply by hand.

## Tests

The access tests run against a local copy of Supabase, never the hosted project. They need Docker.

```sh
npm run db:start
npm test
```

`npm run typecheck` checks the types, and `npm run db:stop` stops the local Supabase.

## Security decisions

- **The database enforces access, not the pages.** Anyone can call Supabase's API directly with the public key, so every
  table has Row Level Security. A bug in a page cannot show one company another's tickets.
- **Clients can only send a ticket's title and description.** The database refuses any other column and fills in the
  company, author, status and priority itself.
- **Roles live in the `profiles` table, which nobody can edit through the API.** Supabase lets people edit their own
  account metadata, so a role stored there could be changed by its owner.
- **AI drafts have their own table.** Row Level Security hides rows, not columns, so a draft stored on the ticket would be
  readable by the client.
- **A technician must approve every AI draft.** Approving sends the reply under the technician's name, applies the priority
  and category they chose, and writes the audit log, all in one database step. Doing it twice sends one reply.
- **Ticket text cannot take over the AI.** The AI has no tools and can only fill in a fixed form, which is checked before it
  is saved. The worst a malicious ticket can do is produce a bad draft for a technician to discard.
- **Nobody can write to the audit log through the API,** technicians included. The database fills it in.
- **The service role key, which skips every rule, has one job in the web app:** saving the AI's triage. The client whose
  ticket started the triage must not be able to read or write it, so it cannot be saved as them.
- **AI retries are limited** to 20 an hour for each technician.
- **Every page checks the role on the server.** Hiding a link is not protection.
- **Each person can open ten tickets an hour.** The database counts them, so calling the API directly does not get around it.
- **Clients see technicians as "Support team".** They have no access to technicians' profiles.
- **All text is shown as plain text.** HTML typed into a ticket is displayed, never run.
- **There is no sign-up.** If one is created anyway, an account without a profile can see nothing.

## Hosting

Set everything in `.env.example` except `DATABASE_URL`, which only `npm run db:push` uses. Mark `SUPABASE_SERVICE_ROLE_KEY`,
`ANTHROPIC_API_KEY` and `DEMO_PASSWORD` as secret if the host offers it.

## Design

The look follows the Corbel style in black and white. Tokens and classes are in `src/app/globals.css`. Technicians can open
`/style-guide` to see the original, which shows sample sales data.
