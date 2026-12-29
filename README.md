# 🧬 GENOVEX — Solana Market Intelligence

**Decode the market. Discover the DNA.**

GENOVEX is a Solana token research workspace for exploring emerging token profiles, inspecting measurable market characteristics, reviewing transparent rule-based risk signals and tracking observations over time.

🌐 **Live platform:** Add your public Render URL here.

## What you can explore

- **Token Scanner** — discover recently surfaced Solana token profiles, search and sort observed market data.
- **Genome Lab** — inspect measurable traits, a visual DNA fingerprint, historical observations and trait explanations.
- **Token Comparison** — compare two or three observed tokens side by side.
- **Risk Monitor** — review simple rule-based prompts based on reported liquidity, trading activity and volume.
- **Evolution** — inspect changes across repeated observations.
- **Watchlist** — save token addresses locally in your browser.
- **Research Notes** — keep private notes for a token in the current browser.

## GENOVEX 2.1

This release focuses on making token research more interactive while preserving the 2.0 data and deployment foundation.

- Interactive genome radar and clickable trait explanations.
- Side-by-side comparison for up to three tokens.
- Historical token price chart when multiple observations exist.
- Browser-local research notes.
- Responsive layouts for desktop and mobile.

## Data transparency

GENOVEX currently uses DexScreener's public token-profile and token-pair endpoints. Current measurable genome traits are derived from reported pool liquidity, 24-hour buy share, volume/liquidity and pool age.

Wallet histories, holder distribution, social data, developer attribution, contract-security checks and honeypot checks are not connected in this release. Missing traits are explicitly shown as unavailable; they are not treated as zero.

Risk flags are basic heuristics, not an audit or safety certification. GENOVEX does not predict returns and is not financial advice. Provider-reported market data may be incomplete, delayed or inaccurate.

## Deploy with Render

1. Upload the contents of this folder to the root of a public or private GitHub repository.
2. In Render, choose **New → Blueprint** and connect the repository.
3. Render detects `render.yaml` and creates the web service.
4. Wait for the deployment to finish, then open the Render-provided public URL.

The included `render.yaml` configures persistent storage at `/var/data`. A persistent disk generally requires a paid Render service. Keep the disk mounted if you want observations to survive redeployments.

## Manual setup

- Runtime: Python
- Install: `pip install -r requirements.txt`
- Start: `uvicorn api:APP --host 0.0.0.0 --port $PORT`
- Environment: `GENOVEX_DATA=/var/data`
- Persistent disk mount: `/var/data`

## Local development

```bash
pip install -r requirements.txt
uvicorn api:APP --reload
```

Then open `http://127.0.0.1:8000`.

---

**GENOVEX — Research beyond the ticker.** 🧬
