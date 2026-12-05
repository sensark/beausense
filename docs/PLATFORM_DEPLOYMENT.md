# Beau-Sense platform deployment

The app serves the Super Admin portal and all parlour workspaces from one Node.js service. The central MySQL/MariaDB database stores platform accounts and parlour metadata. Each parlour's branch, customer, appointment, billing, inventory and other operational data are stored in that parlour's own database.

## Database configuration

The platform database is configured with `MAISON_DB_HOST` (default `127.0.0.1`), `MAISON_DB_PORT` (default `3306`), `MAISON_DB_USER`, `MAISON_DB_PASSWORD` and `MAISON_DB_NAME`. It needs the tables created automatically on startup.

The `MAISON_*` environment variable names are retained for compatibility with existing deployments; they are configuration identifiers and do not affect the Beau-Sense branding.

Set `MAISON_DB_SSL=1` to require TLS with certificate verification for platform and tenant database connections. Use this for remote databases that support trusted TLS certificates.

Set `MAISON_CREDENTIALS_KEY` to a persistent 64-character hexadecimal key. It encrypts each parlour's database password and WhatsApp Cloud API token before storing them. Generate a new key securely, store it only in the Node.js app's environment settings, and keep a protected backup. If it is lost, the app cannot decrypt saved credentials. Do not change it without first re-encrypting stored credentials.

Create each parlour's database and a dedicated database user in cPanel before onboarding that parlour. Grant that user privileges on its database. Enter the exact cPanel-prefixed database name, username and password in the Super Admin onboarding form. The app verifies access and creates the parlour tables. It does not create cPanel databases or database users automatically. Tenant database credentials are encrypted in the platform database and are not shown in the parlour list.

The Node app uses its central database host and port to connect to tenant databases too, so all these databases must be reachable at that host and port.

Tests (`npm test`) create disposable databases using `TEST_DB_HOST`, `TEST_DB_PORT`, `TEST_DB_USER` and `TEST_DB_PASSWORD`. The test account must be allowed to create and drop databases.

## Local use

`npm start` loads optional `.env` and `.env.local` files; existing environment variables take precedence. Set the database variables above in `.env`. The lower-case names `db_host`, `db_port`, `db_user`, `db_password` and `db_name` are also accepted, with `MAISON_DB_*` taking precedence. Keep these files private and out of source control.

For local testing with a single database, put `MAISON_LOCAL_SHARED_DB=1` in `.env.local`. The platform and all new parlours share the configured database, and no separate tenant credentials or `MAISON_CREDENTIALS_KEY` are required for those parlours unless WhatsApp credentials will be saved. Set `MAISON_CREDENTIALS_KEY` locally to enable encrypted WhatsApp token storage. The database user must be able to create and modify tables. This mode is rejected when `NODE_ENV=production` or `HOST` is not loopback, and does not provide database-level isolation; use only disposable test data. Existing separately configured parlours still need their original credentials key. Shared-mode parlours cannot be used in the normal separate-database mode without migrating their data and configuring tenant databases.

Run `npm start`, then open `http://localhost:4173` (or `http://127.0.0.1:4173`) for the Super Admin portal. Create the first Super Admin there. Parlour workspaces are reached through their assigned subdomains, such as `http://trim.localhost:4173` during local development. Direct `node server.mjs` invocations do not automatically load `.env` files.

## Production and cPanel

1. In cPanel, create the central platform database and a dedicated database user for it. Add the user to the central database with the privileges needed by the app. Set `MAISON_DB_HOST=localhost`, `MAISON_DB_NAME`, `MAISON_DB_USER` and `MAISON_DB_PASSWORD` in the Node.js app environment.
2. Set `MAISON_CREDENTIALS_KEY` in the same environment. Generate a separate random 32-byte key represented as 64 hexadecimal characters. Never put it in source control or a website file.
3. Use **Setup Node.js App** with Node.js 22.13 or newer, an application root outside `public_html` (for example `~/beau-sense-app`), startup file `server.mjs`, and the app mapped to `admin.beau-sense.com`. Upload `server.mjs`, `db.mjs`, `tenant-secrets.mjs`, `whatsapp.mjs`, `index.html`, `app.js`, `styles.css`, `favicon.svg`, `package.json` and `package-lock.json`; then run `npm install`.
4. Configure `NODE_ENV=production`, `PLATFORM_BASE_DOMAIN=beau-sense.com`, and `SUPER_ADMIN_SETUP_KEY` (or both `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` for bootstrap) in the app environment. Keep all passwords and keys out of uploaded files.
5. Add DNS and SSL for `admin.beau-sense.com` and `*.beau-sense.com`. The root `beau-sense.com` can continue serving the main website; tenant workspaces use subdomains such as `trim.beau-sense.com`.
6. In cPanel, create a separate database and database user for each client. Grant each user privileges only on its own database, then enter that database's credentials when creating the parlour in the Super Admin portal. For TRIM, use the exact database and username shown by cPanel.
7. Restart the Node.js app. Back up the central database, every tenant database, and `MAISON_CREDENTIALS_KEY` regularly. Restoring databases without their matching encryption key will make tenant credentials unusable.

Before initial setup, production requires `SUPER_ADMIN_SETUP_KEY` if the bootstrap email/password variables are not used. Do not serve setup over an untrusted connection.

## WhatsApp Cloud API

Each parlour connects its own WhatsApp Business phone number from **Settings → WhatsApp Business**. In Meta's developer dashboard, create a WhatsApp app, add the business phone number, then create a system user and generate a long-lived token with `whatsapp_business_messaging` permission. Enter the phone number ID (not the displayed phone number) and token in the parlour's settings; never put the token in browser code, source control, or chat. The token is encrypted with `MAISON_CREDENTIALS_KEY`.

Create and get approval for a separate WhatsApp message template for each enabled automation. Configure the exact approved template name and language code in the settings page. The body placeholders must be in this order:

- Appointment reminder: customer, studio, service, date, time.
- Birthday and anniversary greetings: customer, studio, occasion.
- Bill summary: customer, studio, bill ID, service, date, total.

The app sends approved template messages only, so automations work outside the 24-hour customer-service window. Meta must approve the template and its category; the app does not create or approve templates. The bill automation sends a text summary when a new bill is saved after it is enabled; it does not attach a PDF. Existing bills are not sent retroactively.

Appointment lead time, greeting time, and IANA time zone (default `Asia/Kolkata`) are configurable per parlour. The running Node.js process checks for due reminders once a minute. Automated messages are sent only for customer records with the WhatsApp consent checkbox enabled; existing records default to no consent. Record and retain customer consent according to applicable laws and Meta policy. `WHATSAPP_GRAPH_API_VERSION` can override the default Graph API version (`v23.0`) in the Node.js app environment.

Message delivery-status webhooks and inbound message handling are not included. The existing WhatsApp draft actions continue to open WhatsApp for staff to review and send manually.

## Operational limits

- Database servers and tenant databases must be provisioned manually; tenant-specific user management through a secrets vault and automated database creation are not implemented.
- Email addresses remain globally unique across the platform, so one email cannot yet be used for owner accounts at multiple parlours.
- Browser clients require access to the matching tenant hostname; serving the app only from one hostname does not replace wildcard DNS and TLS setup.
- Review and test backups, restore procedures, monitoring, rate limits and data-retention requirements before a public commercial launch.
