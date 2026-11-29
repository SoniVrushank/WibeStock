# WibeStocks Data Hub

A deployable Netlify project with a public equity catalogue, About and guide pages, plus a token-gated quote, candle and news API for personal use. The About page links Vrushank Soni’s founder profile and Hevify Labs.

## Deploy on Netlify

On the existing Netlify site, link the GitHub repo before triggering a production build. Upload the **contents** of the extracted WibeStocks-Deploy archive to the root of the repository. After publishing, Deploy File Browser should show `index.html`, `favicon.ico` and `style.css` at its root. A request to `/api/market` without an access key should return HTTP 401. If you previously uploaded an enclosing folder, a fresh production deploy from GitHub replaces that deploy.

For manual drag-and-drop, use the separate WibeStocks-Public package and select the extracted folder whose immediate contents include `index.html`. That package serves the public stock catalogue, About and blog pages. The live market API and collector require the full GitHub deployment.


1. Extract this ZIP and push its contents to the root of your GitHub repository. Include the dotfiles. Verify that netlify.toml and package.json are visible at the repository root. Import that repository to Netlify. The build command, publish directory and functions directory are supplied in netlify.toml. Leave the Netlify base directory blank. Use Node 22 or later. Alternatively use the Netlify CLI with a project checkout and deploy with the build step. A static drag-and-drop upload of public/ will serve pages only.
2. Add WIBE_ACCESS_KEY (a private, random secret of at least 24 characters) and your own read-only UPSTOX_TOKEN in Netlify environment variables available to Functions. Add optional backup credentials and approved RSS URLs using .env.example as the schema. Never copy these values into the public files. Keep the access key and broker token server-side.
3. Set NSE_HOLIDAYS to a comma-separated list of current official exchange holidays in YYYY-MM-DD format. Default scheduling uses weekdays 09:15–15:30 IST. Special sessions require a schedule change. Validate site and function usage limits for your plan.
4. Deploy. The public catalogue, pages and local favourites are ready before account setup. The public Markets page shows the searchable NSE catalogue, browser-local watchlist, and TradingView quote and chart widgets for dual-listed stocks. Public widget values are BSE end-of-day data. The authenticated market API is the separate NSE data path. The first private quote snapshot is available via the API after a successful scheduled run during the session. Check function logs and source health. Validate all three adapters using your accounts before relying on failover. Backup token renewal, entitlements, IP prerequisites and symbol coverage are account/provider-specific.

## Operation

- The current catalogue is a deploy-time snapshot of 2,797 entries classified NSE_EQ / EQ in the official Upstox instrument file. It excludes derivatives, non-equity instrument classes and other exchanges. Refresh public/catalog.json and lib/catalog.json together when you rebuild. The third field in the public catalogue is the BSE trading symbol joined by ISIN against the BSE instrument snapshot. A null means no eligible BSE match. The browser links to the NSE equity quote in either case. The catalogue contains instrument identities, and the public API never returns protected quote snapshots without the site key.
- Netlify calls collect every minute in the configured window. The collector batches all configured quotes through Upstox. Each backup tries at most 80 unresolved symbols per run, with the priority list first. Failed quotes retain their previous fetch time. Displayed timestamps are fetch times, not guaranteed exchange trade timestamps. No scheduler can guarantee all quotes are fresh every minute.
- The private API caches completed 5-minute bars by symbol for about a minute. Intraday coverage depends on the active provider. RSS uses an owner-approved HTTPS feed list and refreshes on demand when its five-minute cache expires. The API returns titles, source and original links. This avoids republishing scraped article bodies.
- Private backend routes use Authorization: Bearer YOUR_SITE_KEY. GET /api/market returns the quote snapshot and source states. GET /api/market?symbol=RELIANCE returns normalized bars with rows [epoch milliseconds, open, high, low, close, volume]. GET /api/market?view=news returns approved headlines. For a separately hosted WibeStocks app, use its server to call this API so the key stays server-side.
- Quotes stay in a strongly consistent Netlify Blob snapshot. The collector uses a timestamp check to reduce stale overwrites. The design targets one scheduled collector, and the check is not a distributed lock. Candle and RSS cache misses from multiple simultaneous requests can still duplicate an upstream fetch. Shorter UI polling would read the same minute snapshot more often. Sub-minute collection requires a persistent streaming service and a provider plan that permits the intended usage.
- Keep live quotes and candle APIs private under the broker's applicable terms. About and guide pages are statically crawlable on the deployed URL. Submit the About URL in Search Console after deployment if you want indexing tracked. Search placement is not guaranteed.

## Sources

- Upstox market-quote docs: https://upstox.com/developer/api-documentation/get-full-market-quote/
- Upstox usage policy: https://upstox.com/developer/api-documentation/api-usage-policy/
- Official instrument snapshot: https://assets.upstox.com/market-quote/instruments/exchange/NSE.json.gz
- FYERS APIs: https://fyers.in/api-docs/v3/
- Angel One: https://smartapi.angelone.in/docs
- Netlify schedule: https://docs.netlify.com/build/functions/scheduled-functions/

Run npm ci and npm run check for offline checks. Live broker connections, Netlify cron execution and phone browser behavior require deployment verification.
