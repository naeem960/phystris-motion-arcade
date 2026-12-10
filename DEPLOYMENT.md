# Deployment and rollback

Run npm test and npm run build. The build writes a standalone dist directory and versions the service-worker cache from source content. Serve dist as the website root. MIME types must recognize .mjs as JavaScript and .webmanifest as a web manifest. Use HTTPS for camera access.

Cloudflare Pages can build this with npm run build and publish dist. Its Free plan documents 500 builds per month and a 25 MiB maximum per asset. Static solo has no database, paid subscriptions or application environment variables. See the [current Pages limits](https://developers.cloudflare.com/pages/platform/limits/) and [pricing](https://developers.cloudflare.com/pages/functions/pricing/).

CI tests the engine and uploads the static build artifact. Keep previous artifacts for rollback. Redeploy the matching earlier commit and its dist output. A camera smoke test on HTTPS should exercise allow, deny, calibration, actions and camera teardown. Refresh to activate an updated service worker after its old clients have closed.

## First release

The first build was deployed as a static ChatGPT Site in private mode. The hosting manifest points to dist and the release uses source revision 9940c88b2ade27376ce1254c244bbe43d57f3307 in the dedicated Site repository. The host confirmed successful HTTPS deployment and the browser showed the expected private sign-in gate. Public audience activation requires direct approval. The Site release has no database bindings, application secrets or paid-service configuration. The workspace Git repository is independent of the managed Site source repository.

To update the Site, prepare the new build, package and push it through the authorized Site source workflow, save the version and deploy it. For rollback, redeploy the last known good saved version.
