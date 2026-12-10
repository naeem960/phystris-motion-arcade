# Deployment and rollback

Run npm test and npm run build. The build writes a standalone dist directory and versions the service-worker cache from source content. Serve dist as the website root. MIME types must recognize .mjs as JavaScript and .webmanifest as a web manifest. Use HTTPS for camera access.

Cloudflare Pages can build this with npm run build and publish dist. Its Free plan documents 500 builds per month and a 25 MiB maximum per asset. Static solo has no database, paid subscriptions or application environment variables. See the [current Pages limits](https://developers.cloudflare.com/pages/platform/limits/) and [pricing](https://developers.cloudflare.com/pages/functions/pricing/).

CI tests the engine and uploads the static build artifact. Keep previous artifacts for rollback. Redeploy the matching earlier commit and its dist output. A camera smoke test on HTTPS should exercise allow, deny, calibration, actions and camera teardown. Refresh to activate an updated service worker after its old clients have closed.

## First release

The first build was deployed as a static ChatGPT Site in private mode. The hosting manifest points to dist and the release uses source revision 9940c88b2ade27376ce1254c244bbe43d57f3307 in the dedicated Site repository. The host confirmed successful HTTPS deployment and the browser showed the expected private sign-in gate. Public audience activation requires direct approval. The Site release has no database bindings, application secrets or paid-service configuration. The workspace Git repository is independent of the managed Site source repository.

To update the Site, prepare the new build, package and push it through the authorized Site source workflow, save the version and deploy it. For rollback, redeploy the last known good saved version.

## Online replacement

Preserve the public solo Site at https://phystris-motion-arcade.blitheepoch128.chatgpt.site/ until the replacement passes signed-out production tests. The public Site was verified with a fresh Chromium browser context, HTTP 200 and a scored hard drop.

Build the Worker assets with npm ci and npm run build. The Wrangler configuration binds dist and provisions the SQLite-backed ArcadeState class with migration v1. Authenticate to a user-owned Cloudflare Workers Free account with npx wrangler login and confirm the account with npx wrangler whoami. Run npx wrangler deploy from the workspace. Use the actual HTTPS URL returned by Wrangler. With two clean browser contexts, confirm a private room, match start, live scoring, reconnect, rematch, and optional video controls before switching any links. Rollback can use a previous Worker version or the preserved solo Site. Schema creation is idempotent and state persists across Worker releases.

Cloudflare Workers Free currently includes 100,000 requests per day, and SQLite Durable Objects Free includes 100,000 daily rows written, five million rows read and 5 GB of account-wide storage. A continuously active two-player match uses roughly 8 requests and room-row writes per second before extra inputs and signaling. Use the Free plan only. Additional TURN service or higher quotas need separate authorization. [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) · [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)

GitHub access requires an authenticated user-owned account. Install GitHub CLI if absent, then authorize with gh auth login --hostname github.com --web --git-protocol https. After authorization create phystris-motion-arcade on that account and push this repository's existing history. The original upstream remains independent.
