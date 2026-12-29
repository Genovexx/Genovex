# GENOVEX 2.2 deployment checklist

- [ ] Keep a backup of the current working 2.1 deployment and database.
- [ ] Confirm the Render persistent disk is mounted at the configured `GENOVEX_DATA` path.
- [ ] Deploy the new source and verify `/api/health`.
- [ ] Open the X Layer page and confirm the network check reports chain ID 196.
- [ ] Test manual lookup with a known X Layer token contract that has a supported market pair.
- [ ] Test automatic discovery and review saved/failed counts.
- [ ] Confirm Solana scanning, Genome Lab, notes, comparison and watchlist still work.
- [ ] Check logs for provider rate limits or RPC errors.
- [ ] Hard-refresh the site after deployment.

Do not announce full X Layer availability until the live network check, manual lookup and automatic discovery have been tested.
