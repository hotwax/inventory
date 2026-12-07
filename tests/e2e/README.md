# Find-page browser tests

From `apps/inventory`, run `pnpm exec playwright install chromium --only-shell` once, then `pnpm test:e2e`. Playwright starts the local app on port 5175 or reuses the running dev server.

Configure the default test OMS using the workspace’s [dev login guide](https://github.com/hotwax/accxui/blob/main/docs/DEV_AUTO_LOGIN.md). The runner uses the configured dev user, or signs in through the same form with `INVENTORY_E2E_USERNAME` and `INVENTORY_E2E_PASSWORD` supplied by your shell or CI secret store. Set `INVENTORY_E2E_OMS` to choose a specific OMS at sign-in. The variance picker tests read real users and variance lines on that instance. The account needs access to Inventory Reports, Inventory Lookup, the transfer lists, transfer order creation, the Transfer Dashboard, the three cycle count lists, and both bulk-upload pages. The upload tests download and map the app’s own templates locally. The picker tests use facilities returned by the test OMS and require two available facilities for the multi-selection case. Each list covered by the layout tests needs at least one result under its default filters. An empty list fails the test. The draft transfer search uses the product ID from the first inventory transfer and expects a searchable variant.

The desktop project checks field centerlines within rows and column edges across loaded rows at 1514 px. The phone project checks horizontal overflow of the page, Ionic scroll area, filters, rows, and visible row controls at 375 px. To run one case, use `pnpm test:e2e --project=phone -g "Assigned counts"`.

The [analytics browser tests](report-analytics.e2e.ts) use the [Moqui report definitions](../../oms/README.md) and run against the configured OMS on both desktop and phone.

To check that the incoming stock chip reconciles with its breakdown, set `INVENTORY_E2E_INBOUND_PRODUCT` and `INVENTORY_E2E_INBOUND_FACILITY` to a SKU and store with an outstanding purchase order. Run `pnpm test:e2e -g "incoming stock reconciles"`.
