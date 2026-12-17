# duda-export-web

A password-protected web page that runs the **duda-export** tool for you: type a church's live domain, watch the
progress log, download the ZIP package. Built to run on Railway at `duda.churchwebglobal.com`.

```
browser (or an agent with the API token)  ->  this app (Express)  ->  duda-export (headless Chromium)  ->  ZIP
```

## Deploy on Railway

1. Put this folder in a **private** GitHub repo (e.g. `rmahabir1973/duda-export-web`).
2. Railway -> your new project -> **New -> GitHub Repo** -> pick it. Railway finds the `Dockerfile` and builds it
   (the first build takes a few minutes: it installs Chromium).
3. Service -> **Variables**:

   | Variable | Required | What |
   |---|---|---|
   | `APP_PASSWORD` | yes | The login password, 10+ characters (e.g. `openssl rand -base64 18`) |
   | `API_TOKEN` | no | 24+ characters. Lets scripts/agents call the API with `Authorization: Bearer ...` |
   | `DUDA_MCP_TOKEN` | no | Your DUDA MCP token (Duda account settings). Enables drafts, content library, blog authors/dates. Preferred |
| `DUDA_MCP_URL` | no | DUDA MCP endpoint; defaults to `https://mcp.duda.co/mcp` |
| `DUDA_API_USER`, `DUDA_API_PASS` | no | Alternative to the MCP token: DUDA REST API credentials (only if you have them) |
   | `ALLOWED_DOMAINS` | no | Comma list (e.g. `churchwebglobal.com,erindaleunited.church`) to restrict what can be exported |
   | `MAX_CONCURRENT_JOBS` | no | Default 1. Each job uses about 1 GB RAM while Chromium runs |
   | `RETENTION_HOURS` | no | Default 48. ZIPs and logs are deleted after this |
   | `MAX_PAGES_CAP` | no | Default 500 (upper limit for the "max pages" box) |
   | `JOB_TIMEOUT_MIN` | no | Default 45 |

   Do **not** set `PORT` (Railway sets it).
4. Service -> **Settings -> Deploy -> Healthcheck Path**: `/healthz`.
5. Service -> **Settings -> Networking -> Custom Domain**: `duda.churchwebglobal.com`. Railway shows the record(s) to
   add. In Cloudflare (DNS for churchwebglobal.com) add that CNAME (and the TXT verification record if Railway shows one).
   Leave it **DNS only (grey cloud)** until Railway shows the certificate as issued; you can turn the proxy on afterwards
   with SSL mode "Full (strict)".
6. Give the service at least **1-2 GB memory** (Chromium). Open the URL, sign in, run a small test with *Max pages = 3*.

Storage is the container's temp disk (`/tmp`), so exports disappear on a redeploy. That is intentional: they are
cheap to regenerate. For persistence add a Railway Volume mounted at `/data`, set `DATA_DIR=/data` and
`RAILWAY_RUN_UID=0`.

## Using it

* **Browser:** sign in, enter the church's live domain (`www.example.org`), optionally tick *Use the DUDA API*,
  press *Start export*. A full church site takes 4-8 minutes. Download the ZIP when the badge says *done*.
* **Agents/scripts** (needs `API_TOKEN`):
  ```
  curl -X POST https://duda.churchwebglobal.com/api/jobs \
    -H "Authorization: Bearer $API_TOKEN" -H "Content-Type: application/json" \
    -d '{"domain":"www.example.org","useApi":true}'
  curl -H "Authorization: Bearer $API_TOKEN" https://duda.churchwebglobal.com/api/jobs/<id>          # status + log
  curl -H "Authorization: Bearer $API_TOKEN" -o export.zip https://duda.churchwebglobal.com/api/jobs/<id>/download
  ```
  Other endpoints: `GET /api/jobs`, `POST /api/jobs/<id>/cancel`, `DELETE /api/jobs/<id>`, `GET /healthz`.

## Security notes

* One shared password; sessions are signed, HttpOnly, SameSite=Lax cookies (12 h). 5 wrong passwords lock that IP for 10 minutes.
  Writes from the browser also require a custom header and a same-site Origin (CSRF).
* The server fetches websites on your behalf, so it only accepts real domain names that resolve to **public** addresses
  (no IPs, localhost, private/link-local ranges) and can be restricted further with `ALLOWED_DOMAINS`.
  Known limit: a hostile site could change its DNS after the check (DNS rebinding) or redirect the browser to an
  internal address. The password gate and an `ALLOWED_DOMAINS` list are the mitigation; keep this internal.
* DUDA credentials stay in Railway variables and are passed only to the exporter process, never to the browser.
* Keep the GitHub repo private. Rotate `APP_PASSWORD` by changing the variable (all sessions stay valid until they expire unless you also change `SESSION_SECRET`).

## Run locally

```
npm install && npx playwright install chromium
APP_PASSWORD='a-long-password' node server.mjs        # http://localhost:3000
```
(Set `CHROMIUM_PATH` to use an existing Chrome/Chromium.)

## Tested / not tested

Tested locally: login and lockout, bearer token, CSRF refusal, rejection of private/internal/malformed domains, a real
export of the live Erindale site through the browser UI (progress log, summary, ZIP download), cancel, delete, sign out.
**Not tested:** the Docker image build and the Railway deployment itself (no Docker or Railway access from where this was built).
If the first Railway build fails, send the build log.

## Non-DUDA sites and prospect previews

The exporter also works on **any other church website** (WordPress, Wix, Squarespace, Weebly, GoDaddy, hand-built). *Website type* defaults to automatic detection. Generic mode detects the main content of each page, drops menus, sidebars, footers and cookie banners, removes blocks repeated on most pages (logged in `data/boilerplate-removed.md`), and also finds pages from the home page menu when there is no sitemap.

**Preview only** exports the home page plus up to 6 key pages (about, worship/times, visit/contact, ministries, staff), skips documents, and adds preview prompts to `assistant-prompts.md`. The package also contains:
- `site-brief.md`: service times, address lines, schema.org data, phone and email found.
- `data/brand.json` and a "Brand colours" section: dominant colours of the logo and the site's CSS, with a suggested primary and accent colour to use as custom colours in the Design gallery.

Content belongs to the church: keep previews password-protected and noindex, and do not reuse photos of identifiable people.

## Batch of prospects

The "Batch of prospects" card takes up to 40 churches at a time, one per line: `Church name, website` (or just the website; rows pasted from a spreadsheet work). They run one after another using the same settings as a single export, with "Preview only" ticked by default (home + key pages, no documents), which is the right size for outreach previews. Each ZIP downloads under the church's name, and "Download the list as a spreadsheet" gives a CSV of every export with status, page and image counts and anything flagged to check. `MAX_QUEUE` (default 40) caps how many jobs can wait at once.

## Deploy a church

Each customer is a **project**. The Deploy page opens on a **board**: one column per phase (Domain setup → Preview site → Review & approval → Switch domain → Go live → Email → Handover → Done), one card per customer showing progress and the next task. Add a customer when they sign up; open the card for their project page, which has a tab per phase with that phase's tasks.

**Hostinger is driven through its API** (`HOSTINGER_API_KEY`): create the preview site, install WordPress, add the church's real domain to the site (parked domain) and issue the certificate. Plugins are copied from the template site over SSH. Optional: `WP_ADMIN_EMAIL` (WordPress admin email when the customer has no contact email yet). Optional: `WP_ADMIN_PASSWORD` (one shared password for the `cwadmin` login on every new site; left unset, each site gets its own password, shown under the site's admin login in the portal).

Open **Deploy a church** (top right of the Exporter). Add a church (name, optional current website, plan). The page shows eight stages. Each stage is a short list of plain questions, checked live:

- ✔ **yes**: nothing to do.
- ✖ **no** with a button: one click fixes it (for example "Add the DNS record", "Connect it", "Add it to Cloudflare").
- ✖ **no** with "How to do this by hand": the few things a person must do (create the site in hPanel, the church switching nameservers, the Oxygen licence, mailboxes). Tick **Done** where it asks, or press Re-check: where the app can look, it detects the change itself.
- Items wait ("…") until the item they depend on is done, so the order is always safe.

**Check everything** looks at all eight stages without changing anything. **Fix everything that can be fixed** in a stage runs the safe fixes in order and stops at the first problem. Switching a church's email (MX) is never part of that: it has its own button and its own confirmation.

| # | Stage | Questions it answers |
|---|-------|----------------------|
| 1 | Preview site | Created on Hostinger? Preview address in DNS? AI Assistant plugin active and connected to our gateway? Address, name and preview mode right? Oxygen licensed? |
| 2 | Where is the church today? | Read-only: where DNS, the website and email are now; SPF health |
| 3 | Approval and payment | Approved, plan, paid, registrar contact (tick-boxes) |
| 4 | Move the domain's DNS | In our Cloudflare? Records copied? Nameservers switched? Website pointing at Hostinger? |
| 5 | Go live | Domain shows the new site? SSL valid? WordPress address real? Preview mode off? www, robots, sitemap fine? |
| 6 | Email accounts (Email plan) | Mailboxes created? Old mail moved? Email now going to our server? |
| 7 | Sending email (Postmark) | Domain in Postmark? Records in Cloudflare? One SPF + DMARC? Verified? Website sending through Postmark? |
| 8 | Hand over | Church login? Staff view on? AI Assistant switched on? Welcome email, Stripe, backups, monitoring |

## Email setup page

Open **Email setup** (top of the screen). Four steps, in this order:
1. **Create the church's email**: enter the domain, the addresses (just the part before the @) and one default password. It adds the domain on our SmarterMail server and creates each mailbox. *Preview* shows exactly what it will do first. Passwords are never saved or shown again.
2. **Send outgoing email through Postmark**: adds the domain at Postmark, puts DKIM, Return-Path, one merged SPF and DMARC in Cloudflare, and asks Postmark to verify. The domain must already be in our Cloudflare (Deploy page, Domain setup).
3. **Check that everything is set up**: an MX-toolbox-style read-only check (MX, mail server address, reverse DNS, ports 587/993, certificate, SPF, DKIM, DMARC, autodiscover).
4. **Send a test email** through Postmark.

SmarterMail variables: `SMARTERMAIL_URL`, `SMARTERMAIL_ADMIN_USER`, `SMARTERMAIL_ADMIN_PASSWORD`. Optional: `SMARTERMAIL_DOMAIN_PATH` (default `C:\SmarterMail\Domains\{domain}`: check it against an existing domain) and `SMARTERMAIL_DOMAIN_ADMIN` (default `postmaster`). Not yet tested against the live mail server.

Ascio (the registrar) on the Domains tab: `ASCIO_ACCOUNT` and `ASCIO_PASSWORD` (a dedicated Ascio portal user, not a person's login). Ascio Web Service v3 is SOAP and only answers from IPs whitelisted under Account Settings → Whitelisting in the Ascio portal, so every Railway static outbound IP has to be listed there. Optional: `ASCIO_ENV=ote` for Ascio's test system, `ASCIO_URL` to override the endpoint. `GET /api/hosted/ascio-test` checks the login and whitelist without a full sync. The **Registrar** tab (under Support) lists live registrations soonest-expiry first with a decision per domain; renewal alerts go by email to `DOMAIN_ALERT_TO` (falls back to `PROSPECT_ALERT_TO`, then `SUPPORT_ESCALATE_TO`) once per domain per window (60/30/14/7/1 days), checked every `DOMAIN_ALERT_HOURS` (default 24). Stop Ascio's own emails at the source: Ascio portal → Account Settings → Callback Settings and Notifications.

Document → PDF conversion runs through **Gotenberg** (LibreOffice behind HTTP), a separate Docker-image service in the same Railway project (`gotenberg/gotenberg:8`, no public domain). Set `CONVERT_URL` on the portal to its private address, e.g. `http://gotenberg.railway.internal:3000`. Portal users use Tools → Convert to PDF; church sites call `POST /api/v1/convert/pdf` with their gateway token.

### Environment variables (set as Railway variables, never in chat)

`GATEWAY_ADMIN_KEY`, `GATEWAY_URL`, `DEFAULT_DAILY_TOKENS`, `DEFAULT_DAILY_IMAGES` · `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_PREVIEW_ZONE_ID`, `PREVIEW_DOMAIN`, `HOSTINGER_IP`, `TEMPLATE_SLUG` · `POSTMARK_ACCOUNT_TOKEN`, `POSTMARK_SERVER_TOKEN` · `SSH_HOST`, `SSH_PORT`, `SSH_USER`, `SSH_PRIVATE_KEY` (use `\n` for line breaks), `SSH_PASSPHRASE`, `SITE_ROOT` (default `$HOME/domains/{host}/public_html`), `WP_CLI` · `DUDA_IPS`, `DUDA_HOSTS`, `OUR_MX_HOSTS`, `MAIL_HOST`, `DMARC_RUA`, `DNS_SERVERS` · `SMARTERMAIL_API_READY`.

Cloudflare token permissions: Zone:Create (account), Zone:Read, DNS:Edit for all zones. The top of the page shows which services are configured.

### Safety rules built in
- Checking never changes anything. A fix only runs when someone presses its button, and only if that item currently checks "no".
- The site folder is found automatically (Hostinger puts subdomains in different places).
- DNS records are only added or changed. A conflicting record is flagged for a person to remove.
- One SPF record per domain (existing ones are merged, never duplicated).
- MX is never changed until mailboxes exist and old mail is moved.
- Secrets (gateway keys, Postmark token, temporary passwords) are masked in output and not stored. Temporary passwords are shown once.
- Every value placed in a shell command is quoted. One action at a time per church. Every action is logged on the church's page.

### Not yet tested against the real services
Cloudflare, Postmark, SSH/WP-CLI on Hostinger and the gateway mint call are tested only against fakes (`npm test`). Do a first run on a throwaway church. Not yet automated: creating the subdomain/clone in hPanel, adding the domain in hPanel, and the SmarterMail domain/mailboxes (needs your server's `/Documentation/api`).

## ChurchWeb Portal (v7.0)

The app is now a team portal: sign-in accounts, a shared activity log, the United Church of Canada directory, and the existing deploy and email tools, all behind one login.

### Railway variables
| Variable | What it does |
|---|---|
| `DATABASE_URL` (or `NEON_DATABASE_URL`) | Neon connection string. Tables are created automatically. Without it the portal falls back to the old single password and the new tabs show a "needs the database" page. |
| `PORTAL_ENC_KEY` | Long random value that encrypts everyone's two-step secrets. Set it once and never change it. |
| `SESSION_SECRET` | Long random value for sessions. |
| `APP_PASSWORD` | Bootstrap password. The first sign-in with it creates the first admin; after that it only matters for the legacy fallback. |
| `DATA_DIR=/data` | Re-add once the entrypoint-fix build is live. |
| `REQUIRE_2FA` | Leave unset. `0` turns the two-step requirement off (emergency only). |
| `RESET_2FA_FOR` | Emergency: an email whose two-step setup is cleared on next start. Remove it afterwards. |
| `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD` | Optional. When both are set, every request must carry a valid Cloudflare Access token. Strongly recommended. |

### Accounts and security
- Each person has their own login. Two-step codes (authenticator app) are mandatory, with 8 single-use recovery codes.
- Passwords: 12+ characters, scrypt-hashed. 5 wrong tries locks the account for 15 minutes. Sessions are stored hashed in the database, expire after 12 hours idle (7 days max), and use Secure/HttpOnly/SameSite=Strict cookies.
- Admins create accounts (a one-time temporary password is shown once) and can reset passwords and two-step. The last admin cannot be removed. Only admins can delete a customer's hosted site.
- The activity log is shared by everyone, records who did what and when, and never stores passwords or keys.

### Renaming to portal.churchwebglobal.com
Railway: Settings, Networking, add custom domain `portal.churchwebglobal.com`, then add the CNAME and verification TXT it shows in Cloudflare (DNS only until Railway verifies). Keep the old domain until the new one works.

### Directory
Directory tab: import the exported CSV once under "Manage data". Customers are matched by website or email domain against the customer-domain list.

## v7.1: customer types, prospect email (Loops), and the portal assistant

### Customer types
Every customer is either a **New site** (a prospect: stages start with Prospect and agreement) or **From DUDA** (adds "Move the content from DUDA" after the preview, and "retire the DUDA site / cancel DUDA" at handover). Pick the type when adding a customer; it can be changed under Customer details. Older customers count as New site. On the Directory, **＋ Prospect** adds a church to the board with its email and notes filled in.

### Prospect email through Loops
Set in Railway: `LOOPS_API_KEY`, `LOOPS_WEBHOOK_SECRET` (below), and optionally `LOOPS_OUTREACH_EVENT` (default `prospect_outreach`) and `OUTREACH_DAILY_CAP` (default 25, hard maximum 200).

One-time setup in Loops:
1. Add contact properties `churchName`, `city`, `province` (Settings, Contact properties). Add event properties `churchName` and `city` if you want them in the email.
2. Create a **Loop** that starts on the event `prospect_outreach` and sends the intro email. Use the Loops unsubscribe link and put the company name and address in the footer.
3. Settings, Webhooks: endpoint `https://portal.churchwebglobal.com/webhooks/loops`, tick the email and contact events (delivered, opened, clicked, bounced, unsubscribed, spam reported), and copy the signing secret (`whsec_...`) into `LOOPS_WEBHOOK_SECRET`.

Sending: Directory, filter, "Email these churches", Preview, type the exact number, Send. Customers, bounced/unsubscribed/complaint addresses, anyone emailed in the last 60 days (same campaign) and duplicate addresses are always skipped. Loops reports back through the webhook, which fills the stats and the do-not-contact list. The webhook path is the only unauthenticated one: it is exempt from Cloudflare Access and accepts only requests signed by Loops (checked on the raw body, 5 minute window).

### The portal assistant
A chat panel on every page (needs `GATEWAY_ADMIN_KEY`, which it uses to get its own gateway token for the site id `portal`, or `ANTHROPIC_API_KEY` to call Anthropic directly; `PORTAL_AI_MODEL` overrides the model). It can read customers, run checks, check email DNS, search the directory and see outreach results. It can **propose** changes (fix one task, change a mailbox password, set outreach status, add a prospect); each shows an Approve card and nothing runs until a person approves it. New passwords are generated server-side and shown once to the person, never to the AI. Every approved or declined change is in the Activity log. Mailbox passwords are changed through the SmarterMail API and confirmed by signing in with the new password; if SmarterMail does not accept the API call the assistant says so and nothing changes.

### WHMCS: how customers pay (v7.5)
The **WHMCS** tab (admins only) is a read-only copy of WHMCS, built to answer "how many customers pay by cheque?" before deciding on a move to Stripe. It lists, for active services, customers and annual recurring amounts by payment kind (card, cheque or mail-in, bank transfer, other), plus paid invoices, unpaid and overdue invoices and the average days to pay over the last 12 months. It also lists each customer with a CSV download. The portal guesses each WHMCS gateway's kind from its name; change a wrong guess in the gateway table and the numbers update at once. Free and one-time services do not decide how a customer "pays".

It can only read: the client refuses every WHMCS action except `GetClients`, `GetClientsProducts`, `GetInvoices` and `GetPaymentMethods`, sends the API login only in the request body over https, and keeps the last good copy if a sync fails. Annual amounts are shown per currency and are never added across currencies; the currency comes from each customer's latest invoice.

Set in Railway: `WHMCS_URL` (for example `https://my.churchwebglobal.com`), `WHMCS_API_IDENTIFIER` (or `WHMCS_API_ID`), `WHMCS_API_SECRET`. If WHMCS restricts the API by IP, add the portal's outbound IP in WHMCS (Settings > Security > API IP Access Restriction) or set `WHMCS_ACCESS_KEY` to the `$api_access_key` from WHMCS's `configuration.php`. In WHMCS, create the API credential with an API Role that allows only the four actions above. Optional: `WHMCS_SYNC_HOURS` (default 12, `0` turns the automatic sync off). Exports and syncs appear in the Activity log.

### Analytics (v7.6)
The **Analytics** tab (admins only, it includes billing figures) gathers every number we can read, one source at a time, for 7, 30 or 90 days. A source that is not set up or fails shows its own message and never hides the others; a failed refresh keeps the last good numbers, marked as old. Results are cached for 10 minutes. Nothing on it changes anything.

Sources: **Google Analytics 4** (churchwebglobal.com: visitors, sessions, page views, engagement, key events, daily trend, top pages, channels, sources, countries, devices, events, each compared with the period before), **Cloudflare** (requests, page views, visitors, bandwidth, threats and cache rate for every customer domain, busiest sites), **Postmark** (sent, delivered, bounced, opens, spam complaints), **outreach** (sent and failed per day and campaign, Loops events, do-not-contact reasons), **customers** (where each customer is in setup, live versus in progress, days in progress, longest waiting), **directory** (customers versus prospects, outreach status, provinces), **domains we host**, **billing** (from the last WHMCS sync) and **portal activity** (actions per day, who, failures).

Needs in Railway: `GOOGLE_ANALYTICS_PROPERTY_ID` (the numeric GA4 property ID, not the `G-` measurement ID), `GOOGLE_SERVICE_ACCOUNT_EMAIL` and `GOOGLE_SERVICE_ACCOUNT_KEY` (the `private_key` from the service account JSON, or the whole JSON file). In GA4, add the service account's email as a **Viewer** (Admin > Property access management) and enable the **Google Analytics Data API** in its Google Cloud project. Cloudflare traffic needs the existing `CLOUDFLARE_API_TOKEN` to include **Account Analytics: Read** (or Zone Analytics: Read) on the churches account. Postmark needs `POSTMARK_SERVER_TOKEN`. Not collected yet: per-site AI assistant usage (the gateway has no list-all-sites call), DUDA site statistics, Stripe.

The WHMCS sync now copes with a record that WHMCS cannot encode ("Malformed UTF-8"): it splits the page until that record is alone, leaves it out, finishes the sync, and the WHMCS tab names the record's neighbour so it can be repaired in WHMCS.

### Assistant knows the whole portal, and sorting (v7.7)
The assistant now has a built-in guide to every screen (what each does, how fresh its data is), knows which screen the person is on ("this page"), and can answer from the new data: `whmcs_summary` and `whmcs_customers` (filter by payment kind, search, and **sort** by name, email, status, services, payment kind, annual amount or next due date, either direction), `analytics_overview` (any Analytics source for 7, 30 or 90 days, with long daily lists summarised) and `recent_activity` (who did what in the portal). These four are **admin only**: they are not offered to staff, and a forged call to one is refused. The WHMCS customer table can also be sorted by clicking a column heading. Sections on the WHMCS and Analytics screens can be collapsed, and the portal remembers which you closed. Records WHMCS could not return are listed in a closed-by-default note, grouped, with the IDs on each side so they can be found and repaired.

Note for admins: when the assistant answers a billing question, the customer names, emails and amounts it looked up are sent to the AI model that powers it (through your gateway), like everything else it reads. No card numbers exist in the portal's WHMCS copy.

### Support (v7.8)
The **Support** tab reads the WHMCS support tickets every 5 minutes (`SUPPORT_POLL_MINUTES`, `0` turns it off) and the AI labels each one: category (spam, registrar notice, billing, website, email, domain, sales, thanks, other), priority 1 to 4, a one-line summary, and a draft reply. **What happens is decided by fixed rules in code, not by the AI**: spam from a stranger (90% sure or more) is closed, spam-looking mail from a registered client is never closed, registrar (Ascio) notices without a deadline are closed and listed in one daily digest email (after 8 am Toronto time) while ones with a deadline or required action are escalated, billing, unhappy senders, requests for a person, urgent tickets and anything the knowledge text does not cover are escalated, and a reply is sent only when the AI quotes the knowledge line that backs it, is 85% sure, and the sender is a registered client (or a sales question). Never answered: no-reply addresses. Escalation = an email to `SUPPORT_ESCALATE_TO` (or the Settings list) with the summary, the reason and the suggested reply, plus priority High and a flag for `SUPPORT_FLAG_ADMIN_ID` in WHMCS.

Modes (admins switch them): **Off**, **Draft** (the default: sorts, drafts and emails escalations, but sends nothing to customers and changes nothing in WHMCS) and **Automatic** (replies and closes by itself, only for tickets whose last message is under 48 hours old, at most 10 automatic actions an hour, never more than two automatic replies on one ticket, and every automatic reply ends with a note that an AI wrote it). Turning on Automatic is a deliberate click and asks for confirmation. Everything is logged under "What the assistant did" and in the Activity log. The AI call has no tools, and ticket text is cut off from the instructions (tags inside it are neutralised); it can only return labels and a draft.

Setup in Railway: `WHMCS_SUPPORT_API_ID` and `WHMCS_SUPPORT_API_SECRET` (a **second** WHMCS API credential whose role allows only `GetTickets`, `GetTicket`, `AddTicketReply` and `UpdateTicket`; the portal refuses any other action on it, and the billing credential stays read-only), `SUPPORT_ADMIN_USERNAME` (the WHMCS admin username replies are posted as), `SUPPORT_ESCALATE_TO` (comma separated emails), optionally `SUPPORT_FLAG_ADMIN_ID` (numeric WHMCS admin ID to flag escalations for), `SUPPORT_FROM` (default `support@churchwebglobal.com`, must be on a Postmark-verified domain) and `PORTAL_URL`. Without the support credential the tab can still read and sort tickets using the billing credential if its role also allows `GetTickets` and `GetTicket`, but it cannot reply, close or flag. Then fill in the **knowledge text** under Settings: the assistant answers only from it, so an empty one means everything is escalated.

### Domains we host (sync)
The **DUDA migration** tab (under Customers) lists every DUDA site that is or was published, soonest renewal first, so sites are moved to
WordPress before DUDA bills them again. The status (published, unpublished, deleted) is read from DUDA with the same `DUDA_MCP_TOKEN`, every
`DUDA_SITES_SYNC_HOURS` (default 6, `0` turns the timer off) or on **Sync from DUDA now**; a site DUDA no longer lists is marked deleted, but only
after a complete read. The renewal date is an estimate: the anniversary of the site's first publish. Staff tick **Migrated** and can keep a note;
a ticked site that DUDA still publishes is flagged, because it is still billed.

The **Domains** tab lists every domain found in Cloudflare (the churches account), DUDA (published sites' custom domains), SmarterMail (email domains) and Hostinger (sites and parked domains), and shows the gaps (for example "in DUDA, not in Cloudflare"). It syncs on start (after 45 seconds) and every 6 hours (`HOSTED_SYNC_HOURS`, `0` turns it off), or press Sync now. Each source reports its own result; one failing never wipes the others. Everything found (except our own domains, `OWN_DOMAINS`, default `churchwebglobal.com,churchwebsupport.com`) becomes a customer domain, so the Directory's customer marks and the assistant's `lookup_domain` answer "do we host this church?" from real data.

Needs in Railway: `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` (the churches account), `DUDA_MCP_TOKEN` (the same token the exporter uses; `DUDA_API_USER/PASS` alone are not enough for the list), `SMARTERMAIL_*`, `HOSTINGER_API_KEY`. SmarterMail's domain-list call differs between versions; if the sync reports it could not list domains, the error says which calls were tried.

### Where the data lives
Everything that matters is in Neon: accounts, sessions, the activity log, the directory, outreach, hosted domains, and (since v7.2) **the Customers board**, saved as one record in the `kv` table on every change. The data folder (`DATA_DIR`) now only holds export job files (large ZIPs), which are disposable. On first start after upgrading, the board is copied from the old file into Neon if Neon has none yet; after that Neon is the source of truth and a redeploy cannot lose customers. To recover customers from before this change, set `DATA_DIR=/data` (the Railway volume) for one deploy so the old `deploy/churches.json` is found and copied in.

### Rebuilding the Customers board from Hostinger
If customers are missing from the board (for example after a redeploy wiped the old file), open **Domains**: any site on Hostinger named `slug.churchwebglobal.com` that is not on the board is listed, with the real domain parked on it and a guess at the type (from DUDA if that domain is also a DUDA site). Tick them and press "Add". Then open each customer and press "Check everything" to bring its tasks up to date.

### Changing PORTAL_ENC_KEY without locking anyone out
Two-step secrets are encrypted with `PORTAL_ENC_KEY` (or, when that is not set, `SESSION_SECRET`). The portal now also tries `SESSION_SECRET` and any keys listed in `PORTAL_ENC_KEY_OLD` (comma separated) when it opens a secret, and on a successful sign-in it re-saves the secret under the current key. So adding `PORTAL_ENC_KEY` later, or rotating it, does not break existing sign-ins: put the previous key in `PORTAL_ENC_KEY_OLD` until everyone has signed in once. Recovery codes never depend on the key.

Support follow-up (v7.9): routine registrar messages (autorenew order pending, receipts, order status) are no longer treated as deadlines, so they go to the daily digest instead of being escalated. Escalation emails are limited to 8 per run and only for tickets whose last message is recent; older ones and the overflow stay in the queue and are listed in the daily summary email ("Needing a person"). Admins get a **Sort all open tickets again** button to re-run the sorting after changing the knowledge text or rules.

## Prospects (v8.0)

One screen replaces the Exporter and the Customers checklist for new churches (the old checklist page now redirects here). Menu: **Prospects**.

1. **Add church**: website address (name and platform are found automatically), contact email, Preview (home + 5 key pages) or Full site, optional notes and documents. The "＋ Prospect" button in the Directory pre-fills this.
2. **Export**: runs the exporter (preview mode for a Preview).
3. **Create site**: `slug.churchwebglobal.com` on Hostinger, WordPress, our plugins, the AI Assistant key from the gateway, Preview Mode, staff view, team login, and the Oxygen licence. The runner reuses the existing checks and fixes (Details → "Open the full checklist" still shows them) and does them one after another with no Re-check presses.
4. **Build site**: the portal gives the site signed links to the ZIP and the design brief; the plugin (v1.11.0+) imports the content and images and runs the assistant on its own. If the assistant needs a person it asks inside the portal ("Needs you"); the build resumes when you answer.
5. **Ready**: preview link. Unconverted previews are deleted 30 days after the site is created (warnings at 7 and 2 days, +7 days extends it).

Settings (Railway):
- `OXYGEN_LICENSE_KEY` (or `oxygen_license_key`): written into each new site's wp-config.php as `OXYGEN_LICENSE_KEY`. The key is never shown.
- `PORTAL_URL` (default `https://portal.churchwebglobal.com`): the address the sites call back to.
- `PROSPECT_ALERT_TO` (default `SUPPORT_ESCALATE_TO`): who is emailed when a run stops. The person who started the run is emailed when it is ready or needs an answer.
- `PROSPECT_AUTODELETE=on`: really delete expired previews. Off by default: the portal only warns. Live sites and the template are never deleted.
- `PROSPECTS_RUN=off`: stop the background runner (for a safe deploy).
- Optional `BUILD_LINK_SECRET`: signs the plugin links (otherwise derived from other secrets). Links last 8 hours and work for one church only.

Plugin bridge (plugin v1.11.0, `includes/class-cwai-portal.php`):
- `GET /wp-json/cwai/v1/portal/ping` and `/portal/build`: version, capabilities, import and build state. Authenticated with the site's own AI key as a bearer token.
- `wp cwai portal-build --package=… --brief=… --callback=… --token=… --mode=preview|full` (and `--resume --answer=…`): runs in the background over SSH. The assistant ends a message with `QUESTION:` (optionally `OPTIONS: a | b`) when it needs a person and `DONE:` when finished. It approves its own steps but never deletes.
- Until the plugin is updated on the template site (build2), the Build stage shows "waiting for the plugin update" with the manual import as a fallback.

Portal callback endpoints (no sign-in, signed token per church): `/api/build/:id/package.zip`, `brief.md`, `docs/:n`, `state`, and `POST status`.

## Prospects dashboard, full site, one-click login, documents (v8.1)

- **Dashboard.** Prospects is now a table of every church: type, status, time left until the preview is deleted, who added it and when, pages exported. Click Details for the five stages, the AI's question box, notes and documents. Search by name, website or email.
- **Delete.** Removes the Hostinger site, the AI key and the record (two clicks). Live (go-live) sites and the template can't be deleted here.
- **+7 days.** Adds 7 days to the preview's end date each press, never past 30 days from today (an overdue preview restarts from today). The 7- and 2-day warnings reset.
- **Build full site.** On a finished preview. Keeps the same WordPress site and design, runs a fresh full export, and the AI adds the remaining pages in the same style (it is told not to rebuild or duplicate the existing pages). It may ask about duplicates in this mode.
- **WP-Admin (one click).** Needs plugin v1.12.0 on the template site. The portal runs `wp cwai portal-login` over SSH, which returns a single-use link valid for two minutes (only a hash of the token is stored). The portal only opens it if the link is for that church's own address. For older sites, Details still has the admin password (admins only).
- **Reading documents.** Word (.docx), Excel (.xlsx), OpenDocument (.odt/.ods), PDF, RTF, text, CSV and HTML are read into the AI's brief (up to 30,000 characters in total, 12,000 per file). Old .doc/.xls files and scanned (picture-only) PDFs can't be read; the file list says so, and the AI is only told the file name. Pure JavaScript (fflate, unpdf), nothing extra to install on Railway.
- The old checklist screen (/deploy) is retired: it redirects to Prospects, and the Details toggle is gone; every church always shows its stages.
- Preview sites never touch DNS: *.churchwebglobal.com resolves through the wildcard, so the Create site step skips the DNS check and Cloudflare is not called. DNS is for go-live only.
- The Hostinger plugins are now removed as the last step, after the build (it never holds up the run; if it fails it's noted under the church's details).
- The sign-in gate for /api no longer covers /api/build/*: the sites' plugin calls those with a signed per-church token (it was being refused with 401 "Not signed in", so the build could neither download its package nor report back).
- **Stop & restart** (build stage): stops this church's build on the site and starts it again from the beginning. Shown while a build is running, waiting for you, or blocked.
- If a build goes quiet for a minute, the portal asks the site directly (wp option get cwai_portal_build over SSH) and shows the real result or error, so a blocked progress message can't leave it stuck at 5%.
- The portal now puts the export ZIP and the design brief on the site's server over SSH (plugin v1.13.0 imports them from there), because a site that can't connect to the portal over HTTPS (seen: cURL error 28, timed out) otherwise can't fetch them or report back. Progress, questions and results are read from the site's saved state (`wp option get cwai_portal_build`) every 15 seconds while it is quiet. Without SSH it falls back to the signed download links.
- **v8.9, Oxygen licence.** Oxygen has no wp-config setting for its key (the old step wrote `OXYGEN_LICENSE_KEY` there and reported success, but Oxygen never read it, so Settings → License stayed empty). The step now calls Oxygen's own licence manager over WP-CLI (`LicenseKeyManager::getInstance()->changeLicenseKey()`, the same call as its Settings page), then checks the licence reads back as valid. If Oxygen refuses it, the step fails with Oxygen's own word (for example "invalid" or no free site slot). Deleting a preview first releases its Oxygen activation (best effort) so previews don't use up the licence's site limit. Needs `OXYGEN_LICENSE_KEY` in Railway.
- **v8.9, Build full site confirm button** had white text on a white background; it is now purple (and the delete confirmation red).
- **v9.0, AI cost per job.** Each church site has its own gateway key, and the gateway counts every AI call per site and model, cache tokens included. The portal takes a reading when a build starts, then prices the difference (live every ~30 s while building, final when the build finishes). The Prospects table has an **AI cost** column (preview and full site shown separately; a retry adds to the same job because it is real money), the card shows calls and tokens by type and model, and the tiles show the last 30 days and the average cost of a preview and of a full site. Figures are kept in `ai-costs.json` in the data folder so deleted previews still count toward the averages. Prices are Anthropic's list prices (Sonnet 5.5 $2/$10, Haiku 5.5 $0.10/$0.50, cache write 1.25x, cache read 0.1x of input); override or add models with `AI_PRICES` in Railway, for example `{"claude-sonnet-5-5":{"in":2,"out":10,"cw":2.5,"cr":0.1}}`. Haiku 5.5 charges more for very long prompts and the gateway doesn't record prompt length, so Haiku is priced at the lower rate and marked "estimate". **Needs the new gateway**: deploy `cwai-gateway.zip` (adds `GET /v1/admin/usage-detail`). Until then the column says "no reading" with that reason, and builds are unaffected. Builds already started before this release have no starting reading.
- **v9.2, Oxygen licence button.** Sites made before the licence fix (or where Oxygen refused the key) can now be licensed from the dashboard: press **Oxygen licence** on a ready preview (`POST /api/prospects/:id/license`). It does nothing if the site is already licensed, and otherwise shows Oxygen's own reason if it refuses. Every build also checks the licence first and records a warning on the card if it isn't valid; it never blocks the build.
- **v10.0, Customers (step 1).** New menu: Prospects, Customers, Directory, Users, Support. Customers has a second row (Customers, Email setup) and Support has one too (Support, Domains, Analytics, WHMCS, Activity), with the same permissions as before. A ready prospect gets a **Make customer** button: the church's domain, whether *we* or *the church* manages DNS, whether email is hosted with us, and a contact email. The church then moves from Prospects to Customers (and its preview is no longer cleared by the 30-day timer). A customer row opens a **DNS plan**: exactly what would be added, copied, replaced or switched on later (website `@` and `www` proxied after the certificate; `mail.<domain>` → the mail server, autodiscover/autoconfig, and email never proxied; MX held back until mailboxes exist; one merged SPF record; DMARC). **Nothing in DNS is changed yet**: this step only shows the plan. Settings: `MAIL_SERVER_IP` (default 212.28.180.63) and the existing `HOSTINGER_IP`.
- **v10.0.1, the standard email records.** For a church whose email is with us the plan is now the same for every church: `A mail` → the mail server, `MX @` → `mail.<domain>` (10), `CNAME autodiscover` and `autoconfig` → `mail.<domain>`, `TXT` SPF `v=spf1 ip4:<mail server> ~all`, `TXT _dmarc` `v=DMARC1; p=quarantine; pct=100`, and the DKIM record SmarterMail generates (added once the domain exists in SmarterMail). Nothing points at churchwebsupport.com any more: its SPF include is dropped, and an old DMARC that mails reports to the old postmaster box is replaced. Their other senders in SPF and a DMARC of their own are kept. If their mail already comes to our server the MX is copied straight away (so it doesn't stop when the nameservers change); otherwise it waits for the mailboxes. A church whose email is *not* with us keeps its mail records exactly as they are (a strict DMARC could send someone else's mail to spam). The Email setup page and the MX check now accept `mail.<domain>` as ours. Removed the v10.0 `AUTODISCOVER_TARGET` / `AUTOCONFIG_TARGET` settings.

## v10.1 — Customers: set up DNS in Cloudflare (we manage DNS)
- **Set up DNS in Cloudflare** (Customers → DNS plan): adds the domain to our Cloudflare if needed, copies their records, adds the website and email records. Records are written DNS-only; a wrong record at the same name is corrected in place, never deleted. Anything stray is listed for a person. Nothing changes for the church until they switch nameservers.
- **Nameserver email**: editable draft (contact email prefilled) sent through Postmark from `SUPPORT_FROM` (default support@churchwebglobal.com). Asks for a screenshot/PDF of their current DNS first, and warns about DNSSEC.
- **Test**: checks nameservers, each planned record in public DNS, and whether the domain shows our site.
- Not yet: moving the site onto the live domain, the proxy switch-on after SSL, the church-manages-DNS email (next releases).

## v10.2 — Customers: one place for the whole job
- **Test no longer fails on `queryNs ETIMEOUT`**: DNS lookups that time out fall back to DNS-over-HTTPS.
- **All DNS at once**: the MX record is written with everything else (no more "switch on later"). Only DKIM is added later, once SmarterMail has made the key.
- **Customers page** now has Build full site, Move preview to the live domain (add domain, certificate, WordPress address, preview off, www/robots/sitemap, then Cloudflare proxy on), the email setup history and a per-customer History.
- **Email setup** remembers the fields (never the password), keeps working if you leave the page, and shows the last result of each step when you return. Results are also kept on the customer.
- **AI cost** shows a running total for the church since its preview began, beside the preview and full-site figures.

## v10.3
- Customers list shows Site (Preview / Full / Live), email setup progress and AI cost on every row.
- DNS plan lists every other record already in the zone (old Namecheap forwarding MX, stray records) with a **Remove** button (confirmed). The website and standard mail records can't be removed from here.
- Email setup has a customer picker, fills the domain and mailbox names, and shows what has been done.
- A web address pasted as the church name is replaced by the name found on the site (cleaner Hostinger site names).

## v10.5 — safeguards for sites that already exist
- A new prospect never reuses a short name that already exists as a Hostinger site.
- The build stops before changing anything if a site already sits at the preview address and this prospect did not create it (this is what overwrote a live WordPress site).
- Go-live refuses to attach a domain that is already its own site on Hostinger.
- The Prospects row warns when the church is already WordPress or already on our hosting.
## v10.4
- Email setup: **Show mailboxes on the server** reads the real mailbox list from SmarterMail (best effort: it tries the known API calls and, if none work, shows which it tried). The result is kept on the customer and shown in its Email section. Setup run before v10.2 was never recorded, which is why nothing showed.
