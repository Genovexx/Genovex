# GENOVEX 2.3 — Multi-chain token intelligence

GENOVEX is a research workspace for exploring token market data, inspecting measurable traits, recording observations and comparing assets. It is designed to help people investigate—not to predict returns or certify token safety.

## What's new in 2.3
- Chain-scoped observation identity so the same address on different networks is tracked independently.
- Chain-aware genome history and detail lookup, preventing cross-network history from being mixed.
- SQLite WAL mode, explicit connection cleanup and a busy timeout for more reliable concurrent reads/writes.
- Shared scan cooldown for Solana and X Layer to reduce provider pressure.

## What's new in 2.2
- Dedicated X Layer research workspace with network status check (chain ID 196).
- Automatic X Layer token-profile discovery through DexScreener where profiles are available.
- Manual X Layer contract lookup for supported market pairs.
- X Layer observations stored with the network identifier.
- Existing Solana explorer and research tools retained.
- Read-only experience; wallet connection is not required.

## Existing research tools
- Solana token explorer and market scan.
- Genome Lab with explicit data coverage and unavailable traits.
- Rule-based risk signals with explanations.
- Historical observations and evolution.
- Token comparison.
- Browser-local watchlist and research notes.

## Data transparency
- Market data is provider-reported and may be incomplete or delayed.
- Automatic X Layer discovery depends on provider coverage.
- A contract can exist without a tracked market pair.
- A missing metric is unavailable, not zero.
- Genome values are descriptive transformations, not investment ratings.
- Risk flags are prompts for further investigation, not audits or safety guarantees.
- Watchlists and notes are stored locally in the browser in this version.

## X Layer network
- Mainnet chain ID: `196`
- Native gas asset: OKB
- RPC: `https://rpc.xlayer.tech`
- Market listings: DexScreener provider endpoints

## Run locally
```bash
pip install -r requirements.txt
uvicorn api:APP --host 0.0.0.0 --port 8000
```
Open `http://localhost:8000`.

## Deployment
The repository includes `render.yaml` and a Dockerfile for deployment. Configure persistent storage for the `GENOVEX_DATA` directory so SQLite observations survive service restarts. Never commit API keys, credentials, or private information.

## Important
GENOVEX is an informational research tool, not financial advice. Always independently verify contract addresses, liquidity, permissions, and market conditions.
