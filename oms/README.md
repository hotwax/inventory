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
