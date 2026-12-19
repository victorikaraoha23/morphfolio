# GitHub Pages Publishing — Implementation Design

**Status:** Owner-only implementation present; end-to-end staging verification pending  
**Scope:** Owner-only publishing foundation, then staging proof  
**Provider:** GitHub Pages only for the first release

## 1. End-to-end flow

1. Owner signs in to MorphFolio and opens **Publishing**.
2. Owner selects exactly one destination repository already accessible through the existing MorphFolio GitHub App installation.
3. MorphFolio verifies repository access and inspects Pages configuration using repository-scoped read permissions. The App is granted Pages read/write, but each runtime token requests only the access required for its operation.
4. The owner explicitly clicks **Publish**. MorphFolio creates or updates only the dedicated `morphfolio-site` branch; connecting a repository never writes files.
5. If Pages is not enabled, the first publish still prepares the branch. MorphFolio then provides a direct link to that repository's Pages settings so the owner can select `morphfolio-site` and the root folder once.
6. MorphFolio re-checks Pages configuration through the Pages read API. If Pages read permission is unavailable, publishing files still works and the UI falls back to the direct settings link.
7. MorphFolio loads the latest immutable portfolio revision, validates it, renders the static artifact and computes a deterministic manifest/hash.
8. Publisher verifies the target branch ownership marker and reads the current branch head.
9. Publisher creates a complete Git tree, creates one commit and advances the publishing branch using an expected-head compare-and-swap.
10. MorphFolio records the deployment commit, source revision, artifact hash, status and safe diagnostic code. The owner can retry a failed publish or roll back to a previous successful generated version.

## 2. One GitHub App, separate capability scopes

Use the existing MorphFolio GitHub App for both repository synchronization and publishing. There is one App ID, private key, installation and installation-management experience. Do not create or configure a second App.

- App permissions: **Metadata: Read**, **Contents: Read and write**, and **Pages: Read and write**. Existing installation owners must approve permission updates in GitHub.
- Source sync mints/caches installation tokens with **Contents: Read** only.
- Publishing mints a short-lived installation token with **Contents: Write** and an explicit `repository_ids` allowlist containing only the selected destination repository. Publishing tokens are not cached, persisted or returned to the browser.
- Pages inspection mints a repository-scoped token with **Contents: Read** and **Pages: Read**. The App's Pages write grant is not automatically placed in runtime tokens.
- Publishing revalidates installation ownership, suspension state and granted permissions immediately before writes. No Administration or Actions permissions are requested.
- Pages write does not allow creation or modification of the Pages site configuration without Administration write. GitHub's manual Pages build endpoint builds from the default branch, so it is not safe for this design's dedicated `morphfolio-site` branch. The publisher relies on the configured branch's normal Pages build trigger and must not call the default-branch build endpoint.
- Repository selection uses the repositories already available to the existing installation. If the installation uses selected-repository access, the owner may need to add the destination repository in GitHub's existing installation settings; this is not a second installation.
- The same server-side App private key is used only to mint App JWTs. It is never exposed to the browser or logged.

Pages site configuration remains customer-controlled in the first iteration. The owner enables Pages in repository settings and selects `morphfolio-site` as the deployment branch. Pages write alone cannot configure this through the REST API; doing so would require the broad Administration write permission, which MorphFolio intentionally avoids.

## 3. Destination branch ownership contract

Use one dedicated branch: `morphfolio-site`.

The root contains:
- `.morphfolio-site.json` — ownership marker with format version, MorphFolio portfolio identifier and installation timestamp.
- `manifest.json` — generated path list, content hashes, template ID and source revision.
- `.nojekyll` — disables Jekyll processing of generated assets.
- Standalone generated HTML, CSS, JS and copied local assets.

Safety rules:
- A missing branch may be initialized with the ownership marker.
- An existing branch is writable only when the marker parses, has a supported format version, and identifies the same portfolio.
- If the marker is missing, malformed, unsupported or belongs to another portfolio, stop and require manual resolution.
- The publisher owns the entire dedicated branch after initialization. It must never target the default branch.
- Do not preserve arbitrary files in the MorphFolio branch; the branch is an isolated generated artifact. Do not touch any other branch.
- Build the complete tree from the new artifact and marker, then commit it atomically. Never update files one by one.
- Advance the ref only if the branch still points to the head SHA read at the start. If it moved, abort and retry from a fresh read; never force-push over a concurrent update.

## 4. Data model proposal (migration required)

Add three workspace-scoped tables after confirming exact naming and constraints in implementation review:

### `portfolio_publication_targets`
One active target per portfolio for MVP:
- id, portfolio_id, workspace_id
- provider = `github_pages`
- GitHub installation ID, immutable repository ID, owner login, repository name
- branch name (fixed to `morphfolio-site` for MVP)
- Pages configuration state (unknown, needs_setup, configured, blocked)
- connection state (active, revoked, inaccessible)
- created_at, updated_at

Use composite foreign keys to `portfolios(id, workspace_id)`. Never trust repository owner/name or workspace identifiers from browser input without resolving them against the authenticated installation.

### `portfolio_deployments`
Immutable deployment attempts:
- id, portfolio_id, workspace_id, target_id
- status (queued, running, succeeded, failed, superseded, rolled_back)
- source_revision_number, template_id, artifact_hash
- target_branch, previous_commit_sha, resulting_commit_sha
- safe_error_code, started_at, completed_at, created_at

Use workspace-safe composite foreign keys. Do not store installation tokens, private keys, full GitHub error bodies or user secrets.

### `portfolio_deployment_files` (optional)
Only add if rollback cannot be reconstructed reliably from the immutable deployment manifest and commit history. Prefer GitHub commit/tree history over duplicating every generated file in Postgres. Re-evaluate after proving rollback.

## 5. State machine

`queued → running → succeeded`
`queued → cancelled`
`running → failed`
`failed → queued` (explicit retry creates a new attempt)
`succeeded → rolled_back` (rollback is a new deployment attempt targeting a previous known-good generated tree)

A failed attempt must not replace the last-known-good deployment pointer. Store the last-known-good commit on the target only after GitHub confirms the ref update succeeded. If GitHub accepts the commit but the database write fails, reconcile by reading the ownership marker, branch head and deployment manifest before retrying; never blindly create a second deployment.

## 6. Security and reliability requirements

- Owner authentication and same-origin write protection on every mutation.
- Resolve workspace and portfolio on the server; never accept client-supplied workspace IDs as authorization.
- Revalidate installation ownership, repository ID, selected-repository access and current permissions immediately before writes.
- Pin destination by immutable GitHub repository ID; owner/name can change.
- Validate every archive/tree path: relative only, no traversal, no absolute paths, no duplicate paths, bounded file count and total bytes.
- Escape content and allow only safe HTTP(S) external links in generated HTML.
- Bound GitHub API response sizes and apply request timeouts.
- Use idempotency keys for publish requests and a database lease/lock to prevent concurrent deployment attempts per target.
- Use compare-and-swap on branch ref updates; no force push.
- Keep last-known-good commit and artifact hash. Failed render, upload or database recording must not destroy the currently served site.
- Return safe diagnostic codes to the UI; log correlation IDs, not secrets or raw GitHub error payloads.
- Audit connect, disconnect, publish, retry and rollback actions.

## 7. Delivery sequence

1. **Foundation:** schema/migration, typed provider contract, existing GitHub App permission validation, destination connection/preflight UI. No writes to customer repositories yet.
2. **Staging-only schema:** apply the migration to staging only after explicit approval; verify constraints, tenant scoping and rollback procedure.
3. **First publish:** create marker/branch, atomic tree+commit+ref update, deployment history, status and safe errors.
4. **Pages onboarding:** repository-scoped Pages read preflight, first-publish branch initialization, direct settings link and post-setup verification.
5. **Rollback and resilience:** last-known-good tracking, retry/idempotency, race tests, GitHub outage handling and reconciliation.
6. **Visual and functional review:** desktop/mobile dashboard states, empty/setup/loading/success/error states, real test repository and published-site smoke test.
7. **Production gate:** separate explicit approval for production migration, existing GitHub App permission approval and deployment.

## 8. Out of scope for the first release

- Publishing to the default branch.
- GitHub Actions workflows or customer workflow-file modification.
- Automatic Pages settings changes or custom-domain DNS changes.
- Multiple hosting providers.
- Private source repository hosting guarantees without checking the customer's GitHub plan.
- Arbitrary branch/file synchronization or preserving files in the MorphFolio-owned branch.
- Public signup until tenant isolation and publishing authorization are proven.
