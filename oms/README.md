# Inventory reporting on Moqui

Load `InvReportRecordedVariances.xml` and `InventoryOperationsAnalytics.xml` as entity data on each OMS that serves these pages. These definitions are read through `POST /rest/s1/oms/dataDocumentView`. They do not change stock, close shipments, or post adjustments.

| Inventory Reports | Source and calculation |
| --- | --- |
| Weekly count accuracy | Count decisions on closed counts, grouped by count completion date and both quantity snapshots. Divide exact matches by lines with both quantities present. Show missing snapshots separately. |
| Adjustments and repeat variances | Nonzero posted QOH changes on InventoryItemVariance. Group units added and removed separately. For repeat activity, count distinct physical inventory records for each product and facility. |
| Count completion | Counts with an estimated completion date in the period. Compare actual completion to the deadline, excluding canceled counts. |

| Transfer Dashboard | Source and calculation |
| --- | --- |
| Current queues | Distinct orders within each stage. One order can have different lines in different stages. |
| Outstanding units | Shipped allocations on fulfill-and-receive transfers, less receipts. Age remaining units from the dispatch event. |
| Receiving discrepancies | Group finalized shipped lines by origin and destination. The denominator is finalized lines dispatched during the selected dates. Include receipts posted after the selected period when reconciling those lines. |

Use the signed-in user's time zone for calendar filters. Read all pages before publishing totals. A failed page invalidates the result.

Reconcile receipt IDs once, across both legs when an inbound transfer identifies its corresponding outbound shipment. A partial receipt leaves units open. Record shortages only after receiving is finalized. Rejected and wrong-item units remain identifiable. Ambiguous receipts require investigation and do not establish a shortage.

## Plan transfers

Load `TransferPlanning.xml` alongside `InventoryOperationsAnalytics.xml`. The planner uses the signed-in OMS and its retail facility directory. No merchant data is bundled. The reporting window is the last 28 completed calendar days in the user's time zone. Positions compare active style/colour variants across all retail stores, including stores with no local demand.

- Weeks of supply divides sellable ATP by gross weekly local POS issues. Online orders and POS orders fulfilled by a different facility do not establish local selling velocity.
- Sell-through divides local POS issues less local customer returns by opening QOH plus received stock and nonlocal returns. Opening QOH rolls current QOH back through every movement since the start, including today. Incomplete balances, negative openings, unexplained positive adjustments and invalid denominators withhold the rate.
- A broken size previously sold locally and has no available stock across its same-colour variants. This is an observed selling size, not an assumed assortment plan. The suggested quantity restores up to one week's demand while retaining at least one unit and one week's local demand at the donor. Open inbound lines protect the destination and open outbound lines protect the source. Drafting rechecks the SKU and opens the existing transfer editor. Saving follows its normal Created lifecycle.
- Map circles represent currently available units for the displayed styles. Undirected connections sum outbound shipment allocations across **all products** dispatched between retail stores in the same period. The route list breaks the totals down by direction. Current US postal-address coordinates come from the OMS. Stores without suitable coordinates remain available in the store selector.

The app bundles [Natural Earth public-domain state boundaries](https://www.naturalearthdata.com/about/terms-of-use/) from the 1:110m Admin 1 dataset. Map use sends no inventory or addresses to a tile or geocoding provider.
