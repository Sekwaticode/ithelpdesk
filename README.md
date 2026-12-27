# IT Help Desk

Staff report IT problems; the IT team works through them in one queue.

- **Requesters** open tickets, reply, and see only their own tickets.
- **Agents** see every ticket, assign work, change status and priority, and leave internal notes.
- **Admins** also change roles and reset passwords.

Each ticket has a deadline set by its priority: urgent 4 hours, high 24, medium 72, low 168 (in `src/lib/constants.ts`).
These are clock hours, not business hours.

## Run it

Needs Node.js 22.18 or newer.

```sh
npm install
npm run db:setup
npm run dev
```

Before `db:setup`, set up the database as described next.

Open http://localhost:3000 and create an account. **The first account becomes the admin**, so create yours before sharing
the address. Later accounts start as requesters; promote them on the Users page.

To try it with demo data, run `npm run seed` on an empty database. It prints the demo sign-ins.

## Set up the database

Data is stored in Postgres, hosted on Supabase. Sign-in is the app's own; Supabase Auth is not used.

1. In the Supabase project, open **Connect** and copy the **Transaction pooler** connection string (port 6543).
2. Copy `.env.example` to `.env.local` and set `DATABASE_URL` to that string, with your database password filled in.
3. Run `npm run db:setup` to create the tables. It is safe to run again.

Connections are encrypted. To also verify the server's certificate, download it from Supabase's database settings and set
`DATABASE_CA_CERT` to its contents.

## Design

The app follows the Corbel style in its black and white palette. Its tokens and classes are in `src/app/globals.css`.
Sign in and open `/style-guide` to see the original Corbel dashboard, which shows sample sales data, not help desk data.

Styling uses Tailwind CSS and the shadcn/ui layout: `npx shadcn@latest add <name>` puts components in
`src/components/ui`, and they pick up the Corbel colours. The first build downloads the Urbanist font from Google.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build`, then `npm start` | Production server |
| `npm run db:setup` | Create the database tables |
| `npm test` | Tests, on an in-memory Postgres |
| `npm run typecheck` | Type check |

## Hosting on Netlify

Set `DATABASE_URL` in the site's environment variables, and run `npm run db:setup` and create the admin account before the
first deploy. Deploy previews that share this `DATABASE_URL` use the same live data.

On another host, serve the app over HTTPS and have the proxy set `X-Forwarded-Proto`. Anyone who can reach the site can register as a requester. The app does not send email.
