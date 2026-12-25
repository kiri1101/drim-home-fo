# DrymHome — client app

The Nuxt client of DrymHome: rent and sale listings in Douala.

## Running the app

**Prerequisites.**
- Node 24.
- The backend, `drim-home`, checked out beside this folder and running in Docker at `http://localhost:8000` (its README has every command).
- Run the commands below from Bash (Git Bash on Windows), not PowerShell.

**The backend, once.** In its `.env`, set:

| Setting | Why |
|---|---|
| `API_RATE_LIMIT_PER_MINUTE=100000`, `PUBLIC_RATE_LIMIT_PER_MINUTE=100000`, `API_RATE_LIMIT_PER_IP_PER_MINUTE=1000000`, `ACCOUNT_RATE_LIMIT_PER_IP_PER_MINUTE=100000` | Every browser test comes from one machine. |
| `MAIL_MAILER=smtp` | Emails go to Mailpit, where the account journeys read their links. |
| `QUEUE_CONNECTION=sync` | Account emails are queued; this sends them at once, without a worker. |

Then start it and seed the demo catalogue with its photos. `migrate:fresh` empties the development database.

```bash
# in the drim-home folder
docker compose up -d
docker compose exec app php artisan config:clear
docker compose exec app php artisan migrate:fresh --seed
docker compose exec app php artisan demo:seed
docker compose exec app php artisan storage:link
```

**This app.** `cp .env.example .env`. The defaults point at the Docker backend. Sign-in needs a `NUXT_SESSION_PASSWORD` of at least 32 characters.

```bash
npm install
npm run dev            # http://localhost:3000
```

The device cookie is `Secure`, which browsers accept on `localhost` only. Opened from another machine's address over plain HTTP, every request gets a new device id, so only the per-IP limit applies.

**Tests.** They run against the live backend; the browser tests snapshot what it says before they start.

```bash
npm run typecheck
npm run test:unit && npm run test:nuxt && npm run test:api
npm run build && npm run test:browser   # the browser tests run against the built server
npm run verify:mockups
```

The account journeys follow the links Laravel emails, which `test/browser/mail.ts` reads from Mailpit at `http://localhost:8025`. Set `MAILPIT_URL` when it is elsewhere.

`test:browser` refuses to start when the build is older than the source, because it would otherwise test old code. Run `npm run build` first.
