# TriageDesk

TriageDesk is a help desk for a small IT company that looks after other small businesses: their staff describe a problem in
plain English and can follow what happens to it. AI suggests how urgent it is, a likely fix and a reply, and a technician
checks every reply before it is sent.

**Live demo:** [ithelpdeskapp.netlify.app](https://ithelpdeskapp.netlify.app). On the first page, choose **Enter as client** to report a problem, then **Enter as
technician** in a private window to answer it. No account is needed, and all the companies and people are made up.

![The technician's dashboard: open tickets, reply times, and tickets by month, with invented data](docs/screenshots/dashboard.png)

![Messages: the conversations, the one being read, and the customer it is about](docs/screenshots/messages.png)

![A ticket with the client's message on the left and the AI's draft, waiting for approval, on the right](docs/screenshots/draft.png)

<img src="docs/screenshots/client-phone.png" width="300" alt="A client's dashboard on a phone">

## How it fits together

```mermaid
flowchart LR
  C[Client] --> W[Next.js web app]
  T[Technician] --> W
  W -->|"as the signed-in person"| D[("Supabase: sign-in, tickets, access rules")]
  W -->|"ticket text only"| A[Claude API]
  A -->|"draft"| W
  W -->|"draft, hidden from clients"| D
  M[Monitoring tool] -->|"signed alert"| W
  D -.->|"something changed"| T
```

1. A client sends a problem. It is saved straight away, and the AI runs afterwards, so an AI failure never loses a ticket.
2. The draft is saved where only technicians can read it.
3. A technician edits, approves or discards it. Approving sends the reply and records who approved it.
4. A monitoring tool can open tickets too. They go through the same steps, and appear on the open queue by themselves.

The full plan is in [SPEC.md](SPEC.md). All five phases are built.

## Pages

Everyone lands on the dashboard after signing in.

| Page | Client | Technician |
| --- | --- | --- |
| Dashboard, Analytics, Messages | Their own company | Every company |
| Tickets | Their company's tickets | The queue, most urgent first |
| Customers, Workspace (a board to move tickets on) | No | Yes |
| Report a problem | Yes | No |
| Settings, Help centre, Notifications | Yes | Yes |

## Set it up

Needs Node.js 22.18 or newer and a Supabase project.

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill it in. The comments say where each value comes from.
3. In Supabase, open **Authentication > Sign In / Providers** and turn off **Allow new users to sign up**.
4. `npm run db:push` creates the tables.
5. `npm run seed` adds three invented companies, six people and 15 tickets. It only runs on an empty database.
6. Optional: `npm run seed:history` adds about 340 invented, already fixed tickets from the last two years. Without them the
   charts are nearly empty.
7. `npm run dev`, then open http://localhost:3000.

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

The queue shows the AI's priority as a suggestion and is sorted by the priority a technician has confirmed.

## Monitoring alerts

`POST /api/webhooks/alerts` turns a signed alert into a ticket. Set `ALERT_WEBHOOK_SECRET` to random text of at least 32
characters. To see it work, open the queue as a technician and, with the app running, send an invented alert:

```sh
npm run demo:alert
```

For a hosted copy that uses the same database and secret, add its address: `npm run demo:alert -- https://your-site.example`.

A real monitoring tool sends JSON with `external_id`, `company_id`, `device`, `alert_type`, `message` and `occurred_at`, and
two headers:

- `x-triagedesk-timestamp`: the time in whole seconds since 1970.
- `x-triagedesk-signature`: HMAC SHA-256, in hex, of the timestamp, a full stop and the exact body, made with the secret.

A new alert answers 201 and a repeated one 200, both with the ticket's reference.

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
- **The service role key, which skips every rule, has two jobs in the web app:** saving the AI's triage, which the
  client whose ticket started it must not be able to read or write, and saving monitoring alerts, which come from a machine
  and not a signed-in person.
- **Alerts must be signed.** The signature covers the time and the whole message, so neither can be changed, and it expires
  after five minutes. It is compared in constant time, so it cannot be guessed piece by piece.
- **A repeated alert never makes a second ticket,** even if copies arrive together. The ticket and its receipt are saved in one
  database step.
- **The live signal carries no ticket data.** Page scripts cannot read the sign-in cookie, so the browser listens without
  signing in. All it hears is "something changed", and the page then fetches its data through the server as usual. A stranger
  could listen too, and would learn only when tickets change. Nobody can send a false signal.
- **AI retries are limited** to 20 an hour for each technician.
- **Every page checks the role on the server.** Hiding a link is not protection.
- **Charts follow the same rules as tickets.** Each figure is worked out from rows fetched as the signed-in person, so a
  client's dashboard cannot count another company's tickets.
- **Each person can open ten tickets an hour.** The database counts them, so calling the API directly does not get around it.
- **Clients see technicians as "Support team".** They have no access to technicians' profiles.
- **All text is shown as plain text.** HTML typed into a ticket is displayed, never run.
- **Page scripts cannot read the sign-in cookie,** and the live site only sends it over HTTPS.
- **Other sites cannot show this one in a frame,** where they could trick a technician into approving a reply.
- **Demo accounts cannot change their email or password.** Supabase normally allows it, and one visitor could lock out
  everyone else. The database refuses it for `example.com` addresses.
- **There is no sign-up.** If one is created anyway, an account without a profile can see nothing.

## Hosting

Set everything in `.env.example` except `DATABASE_URL`, which only `npm run db:push` uses. Mark `SUPABASE_SERVICE_ROLE_KEY`,
`ANTHROPIC_API_KEY`, `ALERT_WEBHOOK_SECRET` and `DEMO_PASSWORD` as secret if the host offers it. Netlify needs no other settings: it recognises Next.js
and reads the Node.js version from `.nvmrc`.

## Design

The look follows the Corbel style in black and white. Tokens and classes are in `src/app/globals.css`. Technicians can open
`/style-guide` to see the original, which shows sample sales data.

## How AI coding tools were used

Claude Code, Anthropic's coding assistant, wrote the code, the tests and this README. It worked from SPEC.md one phase at a
time, and stopped after each phase for the project owner to check it and decide what came next.

The access rules were not taken on trust. Tests sign in as different people and try to read and change things they should
not, and switching off the ticket rules made those tests fail, as it should.

## Known limitations

- Everyone who tries the demo shares the same accounts, so visitors see each other's tickets and the ten-an-hour limit
  is shared too.
- Technicians' pages update within seconds. Clients' pages refresh once a minute.
- Which notifications are read is remembered per browser, not per account.
- Charts use one time zone for everyone, set by `TIME_ZONE` (UTC if it is not set).
- "Answered within 4 hours" is a target chosen for the demo, not a real service agreement.
- There are no email notifications or file attachments.
- The AI has only been tested with sample answers so far, not with real ones from the Claude API.

## What would come next

- A connection to the service management platform an IT company already uses, so tickets are not kept in two places.
- Email notifications when a ticket gets a reply.
