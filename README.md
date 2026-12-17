# Retail snapshot

Written by .github/workflows/retail-snapshot.yml on main (scripts/catalog/retail-snapshot.mjs).
The weekly shoe audit and monthly fuel audit routines read it because their sandbox cannot reach retailer sites.

- shoes.json: road and racing shoes on sale now, and which ones the catalog lacks
- fuel.json: fuel brand store listings and whether each linked product page still loads
- status.json: what each source returned on 2026-12-17
