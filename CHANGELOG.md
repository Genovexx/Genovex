# Changelog

## 2.3.0
- Track identical token addresses independently across chains in dashboard, explorer, risk and evolution queries.
- Scope token detail/history lookups to a chain; frontend now passes the selected token's chain.
- Close SQLite connections reliably and enable WAL/busy-timeout settings.
- Apply one scan cooldown across Solana and X Layer to reduce provider request pressure.
- Preserve the 2.2 X Layer and Solana research feature set.
