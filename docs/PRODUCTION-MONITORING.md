# NOKSHA TABLE Production monitoring

## Schedule and scope

The workflow `.github/workflows/production-monitor.yml` runs daily at 10:15 Asia/Dhaka, can be started manually, and runs on its dedicated branch push. It is read-only and uses Node.js built-ins; it does not install app dependencies. The monitor uses the read-only GitHub token only on trusted push, schedule, and manual-dispatch runs. Pull-request runs do not execute the monitor script or receive a token; they perform a syntax-only check.

It does not place orders, submit forms, read secrets, modify files outside its own run, change repository settings, create PRs, edit environment variables, enable reservations/payments, or deploy.

## Evidence collected

- Reads `src/data.js`, `src/App.jsx`, `vercel.json`, and `src/config/site.js` from the exact Vercel-recorded Production source SHA.
- Reads the current head SHA of the configured candidate PR (default #13) and repeats source-derived checks for that exact commit.
- Compares the Production release branch head with the recorded Production deployment SHA and reports drift.
- Probes the six public content routes and all Production dish routes on the Production domain; probes the six content routes and all candidate dish routes on the candidate Preview URL; verifies candidate-only dish routes return the expected 404 on Production; and checks a unique unknown route on both domains.
- Captures HTTP status, redirect chain, final URL, elapsed time, content type, selected response/security headers, page title, and TLS certificate details when the handshake succeeds.
- Checks unique dish, gallery, and hero image URLs (HEAD with ranged GET fallback), image content type, and CSP `img-src` compatibility.
- Reports blank public phone/email and sample/demo location or opening-hour text as owner-controlled data gaps.

## Interpretation

- A content route passes only when it returns same-origin HTML HTTP 200 on its corresponding environment.
- Candidate-only dish routes are expected to return 404 on Production until release; they are tested for HTTP 200 on the candidate Preview URL.
- The unknown route must return HTTP 404 on both environments.
- HTTP 5xx, unexpected route responses, cross-origin redirects, TLS verification failures, missing required homepage security headers, and CSP/image-origin mismatches are failures.
- DNS/transport failures and Vercel SSO/401/403 restrictions on Preview routes are marked UNVERIFIED. DNS failure across all Production route probes is explicitly not proof of a website outage. The workflow does not bypass or disable Preview protection. Image probes are restricted to HTTPS Unsplash and Pexels image hosts; credentials are stripped on cross-origin redirects.
- Image content-type confirms reachability only; it does not confirm the photo depicts the right dish or renders correctly.
- This workflow is not visual browser/device QA. It does not submit contact/order/reservation forms or validate order acceptance, stock, delivery coverage, delivery fee, minimum order, ETA, or actual opening hours.

## Source reference maintenance

The default `PRODUCTION_SOURCE_SHA` is `79c51071377506280fbe4cd5002d05ae00c513db`, taken from the verified Vercel Production deployment record `dpl_5m4wxZCSCiTfygocEddFWmL2mkPD`. Update it only after checking the latest Production deployment's exact commit SHA. The workflow compares it with `chore/sales-readiness-release-gates` and reports source drift.

The candidate defaults to PR #13. The workflow fetches the current PR head SHA at run time. The candidate Preview URL defaults to the Vercel deployment for commit `ea4c6647ed34493db20e9ec3bbd31fcb969c2e9d`; update it or pass a new URL in `workflow_dispatch` when Vercel creates a new Preview deployment. Use `workflow_dispatch` to select another candidate PR or override the site/source SHA/URL.

## Manual run

GitHub → Actions → Daily Production Monitor → Run workflow. Defaults are prefilled. No manually configured secret is required. The workflow passes the built-in read-only `GITHUB_TOKEN` only to trusted non-pull-request runs.

## Remaining independent monitoring

GitHub Actions is independent of ChatGPT's browsing runtime, but it is not a dedicated third-party uptime provider. A separate uptime/website-monitoring provider is still needed for alerts from a second monitoring network. The connected Vercel integration remains the source for deployment state; this workflow does not require a Vercel token.
