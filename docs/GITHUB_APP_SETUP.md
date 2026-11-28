# GitHub App setup

This guide configures the read-only GitHub App integration used by MorphFolio.

## 1. Create the GitHub App

Create a GitHub App under the personal account that owns the portfolio. Use a clear name such as **MorphFolio**.

Recommended initial settings:

- Homepage URL: the deployed MorphFolio URL.
- Webhook: leave disabled until the webhook-ingress milestone is implemented.
- Callback URL / user authorization: leave unconfigured until the owner sign-in milestone is implemented.
- Where can this GitHub App be installed? **Only on this account** for the personal-first release.

Do not enable repository write permissions.

## 2. Repository permissions

Set the minimum permissions required for repository discovery and README synchronization:

| Permission | Access |
|---|---|
| Metadata | Read-only (required) |
| Contents | Read-only |
| Administration | No access |
| Actions | No access |
| Checks | No access |
| Deployments | No access |
| Issues | No access |
| Pull requests | No access |
| Workflows | No access |

Subscribe to no webhook events yet. Webhook subscriptions will be added with the verified webhook endpoint.

## 3. Generate credentials

1. Save the GitHub App.
2. Copy its numeric App ID into `GITHUB_APP_ID`.
3. Generate a private key and store its PEM contents in `GITHUB_APP_PRIVATE_KEY`.
4. Install the app on the intended personal account.
5. Record the numeric installation ID from the installation URL or GitHub App installation details.

The private key must remain server-side. In Vercel, add it as an encrypted environment variable for the environments that need GitHub integration. For multiline PEM values, preserve newlines or encode line breaks as literal `\n` sequences.

## 4. Environment variables

Required by the server-side GitHub App client:

- `GITHUB_APP_ID`
- `GITHUB_APP_PRIVATE_KEY`

The installation ID is supplied to the server-side integration from trusted application state; never accept an arbitrary installation ID from an unauthenticated visitor.

Other GitHub variables in `.env.example` are reserved for later webhook and owner-authorization milestones. Do not create placeholder secrets for them.

## 5. Current implementation boundary

The current server module:

- Signs short-lived RS256 GitHub App JWTs.
- Exchanges an App JWT for an installation access token.
- Caches installation tokens in process memory until shortly before expiry.
- Retrieves all repositories available to an installation using 100-item pagination.
- Validates GitHub API responses with Zod.
- Uses read-only API calls for repository discovery.
- Never logs tokens, private keys, or GitHub error response bodies.

It does **not** yet persist installation/repository records, expose an owner-facing connect flow, receive webhooks, or run background synchronization. Those are separate milestones. The App's permission configuration must remain read-only.
