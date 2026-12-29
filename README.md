# GENOVEX 2.0 — Public browser deployment

GENOVEX is a responsive Solana token-research workspace. It discovers recent token profiles through DexScreener, records observations, and presents transparent descriptive indicators.

## What's improved

- Reworked visual identity and responsive browser experience
- Token explorer with search, sorting and one-click genome inspection
- Browser-local watchlist with address export
- Risk signal explanations and historical evolution view
- Latest-token dashboard now shows one current observation per token
- Scan cooldown to reduce accidental repeat requests
- Render deployment blueprint with persistent database storage

## What the data means (and doesn't)

The connected source is DexScreener's public token-profile and token-pair API. Current genome traits use reported pool liquidity, 24-hour buy share, volume/liquidity and pool age. Wallet histories, holder distribution, social data, developer attribution, contract security and honeypot checks are **not connected**. Risk flags are simple heuristics, not an audit. Nothing in GENOVEX predicts returns or certifies safety.

## Put it on a public browser link

The simplest supported route is Render:

1. Create a GitHub repository and upload the contents of this folder (the `api.py`, `static/`, `requirements.txt`, etc. should be at the repository root).
2. Sign in to [Render](https://render.com/) and choose **New → Blueprint**.
3. Connect the repository. Render detects `render.yaml` and creates the web service.
4. Wait for the first deployment to finish. Render will provide a public `https://....onrender.com` address.
5. Open that address on desktop and mobile and run a scan.

The included `render.yaml` configures a persistent disk at `/var/data`, so observations survive redeployments. A persistent disk generally requires a paid Render service; check current Render pricing before deploying. Do not remove the disk if you want to keep collected history.

### Manual Render setup

If you prefer to create the service manually:
- Runtime: Python
- Build command: `pip install -r requirements.txt`
- Start command: `uvicorn api:APP --host 0.0.0.0 --port $PORT`
- Environment: `GENOVEX_DATA=/var/data`
- Add a persistent disk mounted at `/var/data`

## Run locally

Python 3.11+:

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn api:APP --reload
```

Open http://127.0.0.1:8000.

## Before promoting this to a high-traffic public product

This is a public research demo, not a hardened financial service. Before a large launch, add managed PostgreSQL, distributed rate limiting, structured monitoring, automated tests, provider retry/backoff, abuse controls and a clear privacy/terms page. The current scan cooldown is per running process and is not a substitute for distributed rate limiting. The watchlist is stored in each visitor's browser, not in a user account. No wallet connection or user account is required.
