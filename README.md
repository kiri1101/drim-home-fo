# DrymHome — client app

The Nuxt client of DrymHome: rent and sale listings in Douala.

## Running the app

**Prerequisites.**
- Node 24.
- The backend at `D:\laragon\www\drim-home`, served by Laragon as `drim-home.test`, with Redis running and PHP's `redis` extension enabled.
- With Laragon on Nginx, the user environment variable `PHP_FCGI_MAX_REQUESTS=0`, then a full Laragon restart (tray → Exit, then start it again). Without it each PHP worker exits after 500 requests and Laragon does not start a new one, so a test run drains them all and every request answers 502.
- Run the commands below from Bash (Git Bash on Windows), not PowerShell.

**The backend, once.** Seed the demo catalogue and its photos, then raise the backend's rate limits for development: every browser test comes from one machine.

```bash
# in D:\laragon\www\drim-home
php artisan migrate:fresh --seed && php artisan demo:seed && php artisan storage:link
# in its .env: API_RATE_LIMIT_PER_MINUTE=100000, PUBLIC_RATE_LIMIT_PER_MINUTE=100000,
# API_RATE_LIMIT_PER_IP_PER_MINUTE=1000000, MAIL_MAILER=smtp, QUEUE_CONNECTION=sync, then: php artisan config:clear
```

**This app.** `cp .env.example .env`. The defaults point at `drim-home.test`.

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
