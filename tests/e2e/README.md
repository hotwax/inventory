# Find-page browser tests

From `apps/inventory`, run `pnpm exec playwright install chromium --only-shell` once, then `pnpm test:e2e`. Playwright starts the local app on port 5175 or reuses the running dev server.

Configure the default test OMS using the workspace’s [dev login guide](https://github.com/hotwax/accxui/blob/main/docs/DEV_AUTO_LOGIN.md). The runner uses the configured dev user, or signs in through the same form with `INVENTORY_E2E_USERNAME` and `INVENTORY_E2E_PASSWORD` supplied by your shell or CI secret store. The account needs access to Inventory Reports, Inventory Lookup, the transfer lists, Receiving Discrepancies, the three cycle count lists, and both bulk-upload pages. The upload tests download and map the app’s own templates locally. The picker tests use facilities returned by the test OMS and require two available facilities for the multi-selection case. Each list covered by the layout tests needs at least one result under its default filters. An empty list fails the test.

The desktop project checks field centerlines within rows and column edges across loaded rows at 1514 px. The phone project checks horizontal overflow of the page, Ionic scroll area, filters, rows, and visible row controls at 375 px. To run one case, use `pnpm test:e2e --project=phone -g "Assigned counts"`.
