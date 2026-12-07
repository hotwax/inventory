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
| Receiving discrepancies | List affected shipment lines individually, with origin and destination filters. The denominator is finalized lines dispatched during the selected dates. Include receipts posted after the selected period when reconciling those lines. |

Use the signed-in user's time zone for calendar filters. Read all pages before publishing totals. A failed page invalidates the result.

Reconcile receipt IDs once, across both legs when an inbound transfer identifies its corresponding outbound shipment. A partial receipt leaves units open. Record shortages only after receiving is finalized. Rejected and wrong-item units remain identifiable. Ambiguous receipts require investigation and do not establish a shortage.

## Incoming inventory on Inventory Detail

The chip lists outstanding purchase order and transfer order lines, requested inventory transfers and expected return shipments for the selected SKU and destination. Purchase orders on hold remain visible and count toward the displayed total. Order balances subtract cancellations and quantities already accepted or rejected on each line. Inventory Detail uses the same `InvPlanOrderSupply`, `InvPlanRoutes` and `InvOpsTransferReceipts` documents as Plan transfers. If a required source cannot be read, the chip shows “Incoming unavailable.”

## Plan transfers

Load `TransferPlanning.xml` alongside `InventoryOperationsAnalytics.xml`. The planner uses the signed-in OMS and its retail facility directory. No merchant data is bundled. The reporting window is the last 28 completed calendar days in the user's time zone. Positions compare active style/colour variants across all retail stores, including stores with no local demand.

- Weeks of supply divides sellable ATP by gross weekly local POS issues. Online orders and POS orders fulfilled by a different facility do not establish local selling velocity.
- Sell-through divides local POS issues less local customer returns by opening QOH plus received stock and nonlocal returns. Opening QOH rolls current QOH back through every movement since the start, including today. Incomplete balances, negative openings, unexplained positive adjustments and invalid denominators withhold the rate.
- **Below reorder point** uses the positive SKU/store reorder point. The need is the reorder point minus current physical on-hand and confirmed inbound, even for SKUs without recent sales. An absent inventory row with no movements represents an unstocked SKU at that store.
- **Broken size** uses a size with recent local sales and no sellable stock in its style and colour. Target a week of that SKU’s sales, less confirmed inbound for the size. If both reasons apply, show one move sized to the remaining gap to the reorder point.
- **Confirmed inbound** counts approved, open purchase and transfer lines (including sent purchase orders), less cancellations and accepted or rejected receipts. Purchase orders use the OMS receiving facility on the header, falling back to the ship group. Transfers use the ship-group destination. Draft and held transfers do not count as supply. Show outstanding requested or authorized physical customer returns separately. Returns never reduce the suggested quantity.
- Each source retains the greatest of its own reorder point, one unit and one week of local demand. An open outbound transfer excludes that SKU at the source. The planner assigns the same spare units only once and prioritizes a broken size below its reorder point, then other broken sizes, then other SKUs below their reorder points. Preparing and saving the suggested line recheck both stores. An existing unapproved inbound transfer disables drafting another one for that destination SKU.
- Map circles represent currently available units for the displayed styles. Undirected connections sum outbound shipment allocations across **all products** dispatched between retail stores in the same period. The route list breaks the totals down by direction. Current US postal-address coordinates come from the OMS. Stores without suitable coordinates remain available in the store selector.

The app bundles [Natural Earth public-domain state boundaries](https://www.naturalearthdata.com/about/terms-of-use/) from the 1:110m Admin 1 dataset. Map use sends no inventory or addresses to a tile or geocoding provider.
