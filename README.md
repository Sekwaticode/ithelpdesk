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
npm run dev
```

Open http://localhost:3000 and create an account. **The first account becomes the admin**, so create yours before sharing
the address. Later accounts start as requesters; promote them on the Users page.

To try it with demo data, run `npm run seed` on an empty database. It prints the demo sign-ins.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build`, then `npm start` | Production server |
| `npm test` | Tests |
| `npm run typecheck` | Type check |

## Data and hosting

Data is stored in the SQLite file `data/helpdesk.db`, which Git ignores. Set `HELPDESK_DB` to use another path.

Host it on a server with a persistent disk and run a single instance. Serverless hosts such as Netlify and Vercel do not
keep local files, so they would lose the data. Serve it over HTTPS, and have the proxy set `X-Forwarded-Proto`. Anyone who
can reach the site can register as a requester. The app does not send email.
