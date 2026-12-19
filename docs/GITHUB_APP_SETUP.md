# GitHub App setup for MorphFolio

MorphFolio uses one GitHub App for both source synchronization and static portfolio publishing. Source sync remains read-only; publishing uses short-lived Contents-write tokens restricted to one selected destination repository.

## 1. Create the GitHub App

Recommended initial settings:

- Homepage URL: the deployed MorphFolio URL.
- Webhook URL: `https://YOUR_DOMAIN/api/webhooks/github`.
- Webhook: enabled; set a randomly generated webhook secret and store the same value as `GITHUB_APP_WEBHOOK_SECRET`.
- Setup URL: `https://YOUR_DOMAIN/api/github/install/callback`.
- Where can this GitHub App be installed? **Only on this account** for the personal-first release.

Grant Contents write at the App level only for the publisher; all runtime write tokens are restricted to the chosen destination repository.

## 2. Permissions

Grant only:

- **Metadata:** Read-only.
- **Contents:** Read and write.
- **Pages:** Read and write.
 
Metadata remains read-only. Contents read/write supports repository inventory and static-file publishing. Pages read/write enables Pages configuration inspection and the Pages-only operations supported by GitHub without repository Administration access. Runtime tokens remain narrower than the App grant: source sync requests Contents read; Pages inspection requests Pages read plus Contents read, scoped to the selected repository; publishing requests Contents write, scoped to the selected destination repository. Write-capable tokens are never cached or persisted.

**Important capability boundary:** Pages write alone does not let MorphFolio create, update, or delete the Pages site configuration. GitHub requires both Pages write and Administration write for those endpoints. We deliberately do not request Administration. The Pages build-request endpoint also builds from the repository's default branch, not MorphFolio's isolated `morphfolio-site` branch, so the current publisher must not call it. GitHub Pages automatically processes the configured publishing branch after its ref is updated. Keep Pages write available at the App level, but request only Pages read in the current status-check flow.

Do not grant Administration (read or write), Actions, checks, deployments, pull requests, issues, or any other write permissions beyond Contents and Pages. Subscribe to these webhook event families only: `installation`, `installation_repositories`, `repository`, and `push`.

## 3. Generate credentials

1. Save the GitHub App.
2. Copy its numeric App ID into `GITHUB_APP_ID`.
3. Generate a private key and store its PEM contents in `GITHUB_APP_PRIVATE_KEY`.
4. Sign in at `/sign-in` with the configured owner email, then connect GitHub from the owner dashboard.
5. GitHub returns to the configured Setup URL; the callback verifies the installation and stores its ID in Neon automatically.

The private key must remain server-side. In Vercel, add it as an encrypted environment variable for the environments that need GitHub integration. For multiline PEM values, preserve newlines or encode line breaks as literal `\
` sequences.

## 4. Owner sign-in and installation flow

Configure `MORPHFOLIO_OWNER_EMAIL` with the one permitted owner email address. Set `GITHUB_APP_SLUG` to the App's URL slug, and set `MORPHFOLIO_OWNER_GITHUB_ID` to the numeric ID of the one permitted personal GitHub account. The optional login variable is an additional consistency check, not the authorization boundary.

Set `MORPHFOLIO_SESSION_SECRET` to a randomly generated secret of at least 32 characters. Owner sessions are encrypted with AES-256-GCM, stored in an HttpOnly, Secure-in-production, SameSite=Lax cookie, and expire after seven days. Pilot sign-in compares the submitted email against `MORPHFOLIO_OWNER_EMAIL` and issues a session immediately on a match; no email is sent and no verification step is used. This is an intentionally low-assurance pilot shortcut: anyone who knows the configured email can sign in. GitHub App installation uses its own short-lived, HttpOnly state cookie. No GitHub OAuth access token is persisted.

The flow is:
1. The owner enters their email at `/sign-in`; the server compares it with the configured owner email and immediately issues a seven-day encrypted owner session on a match.
2. `GET /api/github/install` requires that owner session and redirects to the GitHub App installation page.
3. GitHub returns to `GET /api/github/install/callback`. MorphFolio validates the state cookie, fetches the installation directly with an App JWT, verifies that it belongs to the configured personal account and has Metadata read, Contents read/write, and Pages read/write App permissions, then persists it in Neon with an audit event.
4. `POST /api/auth/logout` clears the owner session cookie. `POST /api/github/disconnect` uses the GitHub App JWT to uninstall the app, marks the installation and repository records inaccessible, and safely unpublishes linked projects.
Only one active personal-account installation is permitted. The callback never trusts an installation ID supplied by the browser without verifying it against GitHub.

## 5. Repository inventory synchronization

After connecting the App, an authenticated owner can trigger an inventory reconciliation with:

`POST /api/github/sync`

The route:
- Requires the encrypted owner session and rejects cross-origin requests.
- Loads the active installation from Neon using the numeric owner ID in the session; it does not accept an installation ID from the request.
- Re-fetches installation ownership, suspension state, and granted permissions from GitHub before listing repositories.
- Lists every accessible repository using the App installation token and paginated GitHub API.
- Upserts repository metadata by immutable GitHub repository ID, preserving owner-controlled analysis, exclusion, and private-content consent settings.
- Marks repositories no longer returned by the installation as inaccessible and safely unpublishes linked projects while retaining their historical content.
- Queues the first README processing pass for eligible public repositories.
- Records a sync run and owner audit event.

Default-branch pushes queue repository-scoped README jobs. The worker re-fetches current repository metadata, verifies owner identity and visibility, resolves the default-branch head and GitHub-selected README, and compares the README blob SHA before calling AI. Unchanged README SHAs skip AI. Changed README content is stored as a bounded snapshot with evidence excerpts and analyzed through the existing structured repository-profile schema. New eligible repositories receive pending-review drafts; already-published database-backed projects may receive validated automatic updates.

Private/internal README content is not fetched unless the owner explicitly enables per-repository consent in the owner workspace. The consent control discloses that README excerpts are sent to the configured external AI provider. Revoking consent scrubs retained README bodies, evidence excerpts, AI outputs, and AI-generated project content. The six existing manually curated portfolio entries remain static and are not overwritten or duplicated until their database migration.

## 6. Environment variables

Configure these server-side environment variables:

- `GITHUB_APP_ID` and `GITHUB_APP_PRIVATE_KEY` for App JWT signing.
- `MORPHFOLIO_OWNER_EMAIL` for the single-owner pilot email allowlist.
- `GITHUB_APP_SLUG` for the installation redirect.
- `MORPHFOLIO_OWNER_GITHUB_ID` for the numeric owner allowlist; optionally set `MORPHFOLIO_OWNER_GITHUB_LOGIN` as a secondary consistency check.
- `MORPHFOLIO_SESSION_SECRET` for encrypted owner sessions (at least 32 characters).
- `GITHUB_APP_WEBHOOK_SECRET` for signed webhook verification.
- `CRON_SECRET` for authorizing the scheduled reconciliation endpoint.
- `AI_GATEWAY_API_KEY` for local server-side AI calls. Vercel deployments can use Vercel OIDC; `AI_GATEWAY_MODEL` is optional and defaults to `google/gemini-3.1-flash-lite`.
- `NEXT_PUBLIC_APP_URL` to the canonical deployed origin, with no trailing slash.

The installation ID is verified against GitHub and persisted in Neon; never accept an arbitrary installation ID from an unauthenticated visitor. Set `GITHUB_APP_WEBHOOK_SECRET` to the exact secret configured in the GitHub App settings. Set `CRON_SECRET` to a separate random secret of at least 32 characters.

## 7. Current implementation boundary

The server-side GitHub App client:
- Creates short-lived RS256 App JWTs.
- Exchanges them for installation access tokens and caches tokens only until shortly before expiry.
- Lists all repositories accessible to the installation with 100-item pagination and Zod response validation.
- Uses read-only API calls for repository discovery.
- Never logs tokens, private keys, or GitHub error response bodies.

The webhook endpoint is `POST /api/webhooks/github`. It verifies signatures over raw request bytes, stores delivery IDs once, and enqueues minimal jobs. Repository and installation lifecycle events refresh the authoritative installation inventory; installation deletion marks repositories inaccessible and withdraws linked public projects. Default-branch pushes queue targeted README processing; non-default-branch pushes are ignored. The Neon queue uses leases, bounded retries, per-scope deduplication, and Vercel post-response processing. `GET /api/cron/github-reconcile` is protected by `CRON_SECRET` and runs daily through Vercel Cron as a recovery path. The App's configured Contents permission is read/write for the publishing capability. Source-sync installation tokens are explicitly restricted to Contents read; publishing tokens are restricted to Contents write and the selected destination repository ID.
