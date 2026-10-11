# DrymHome — client app

The Nuxt client of DrymHome: rent and sale listings in Douala.

## Running the app

**Prerequisites.** Node 24. The backend checked out at `D:\laragon\www\drim-home` is needed only to capture fixtures. Run the commands below from Bash (Git Bash on Windows), not PowerShell.

```bash
npm install
npm run dev            # http://localhost:3000
```

**Tests.**

```bash
npm run typecheck
npm run test:unit && npm run test:nuxt && npm run test:api
npm run build && npm run test:browser   # the browser tests run against the built server
npm run verify:mockups
```

**What the demo contains.** Phase B serves captured API responses (`fixtures/`), not a live backend. Only some filter combinations were captured; any other combination shows a notice saying so. The map shows up to 500 pins per search, but only about 250 listings have a captured detail page, so 345 of the 500 rent pins open the "Cette annonce n’est pas dans la démonstration" page. That is expected, not a bug.

**Regenerating fixtures.** Reset the backend, then capture:

```bash
# in D:\laragon\www\drim-home
php artisan migrate:fresh --seed && php artisan demo:seed
# in this repository
npm run fixtures:capture
npm run fixtures:check   # must report no difference
```
