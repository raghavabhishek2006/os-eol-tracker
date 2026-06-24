# 🗓️ OS End-of-Life Tracker

A fast, static website showing **end-of-life (EOL)** and **end-of-support** dates for every operating system flavour on the market — Windows, macOS, the major Linux distributions, the BSDs, mobile OSes and more.

Data comes from the excellent [endoflife.date](https://endoflife.date) project (its `os` category — ~60+ products), baked into a single `data.json` at build time and refreshable live from the browser.

## What it shows

For each OS and each of its releases:

| Column | Meaning |
| --- | --- |
| **Released** | General-availability date |
| **Active support ends** | End of active/mainstream support (`eoas`) |
| **Security / EOL** | End of life / end of security support (`eol`) |
| **Extended** | End of extended security support (`eoes`), where applicable |
| **Status** | `Supported` · `Security only` · `Ending soon` (≤180 days) · `EOL` |

Plus search, status filters, summary stats, light/dark themes, and a one-click **live refresh** straight from the endoflife.date API.

## Develop locally

```bash
node build.mjs          # fetch data -> public/data.json
npx serve public        # serve the static site
```

There is no framework and no bundler — `public/` is the entire site.

## Deploy to Cloudflare Pages

### Option A — automatic (GitHub Actions, recommended)

`.github/workflows/deploy.yml` rebuilds `data.json` and deploys on every push to `main` **and** daily (so the dates stay current). Add two repository secrets:

| Secret | Where to get it |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare dashboard → My Profile → API Tokens → *Edit Cloudflare Workers* (or a token with the **Pages: Edit** permission) |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare dashboard → Workers & Pages → Account ID |

### Option B — manual

```bash
npm run deploy          # builds data + `wrangler pages deploy public`
```

(Requires `wrangler login` or `CLOUDFLARE_API_TOKEN` in your environment.)

## License

MIT. Data © the [endoflife.date](https://endoflife.date) contributors (CC-BY-4.0).
