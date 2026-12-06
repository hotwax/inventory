import { ref } from "vue";
import { useDataDocument } from "@/composables/useDataDocument";
import { useReportData } from "@/composables/useReportData";
import { useReportPeriod } from "@/composables/useReportPeriod";
import { type CountDecision, type DueCount, type Posted, inventorySummary } from "@/utils/inventoryReports";

export function useInventoryReports() {
  const { allRows } = useDataDocument();
  const dates = useReportPeriod();
  const facility = ref("");
  const report = useReportData(
    () => [dates.period.value, facility.value],
    async (signal) => {
      const p = dates.period.value;
      if(!p) {
        return;
      }
      const scope = facility.value ? { facilityId: facility.value } : {};
      const range = (field: string) => ({ ...scope, [`${field}_from`]: p.from, [`${field}_thru`]: p.thru });
      const [decisions, due, posted] = await Promise.all([
        allRows<CountDecision>(
          "InvOpsCountDecisions",
          { ...range("closedAt"), countStatus: "CYCLE_CNT_CLOSED", effortType: "CYCLE_COUNT_RUN" },
          "closedAt,countedQuantity,systemQuantity",
          signal,
          "closedAt,countedQuantity,systemQuantity,lineCount"
        ),
        allRows<DueCount>("InvOpsCountDue", { ...range("dueAt"), workEffortTypeId: "CYCLE_COUNT_RUN" }, "workEffortId", signal),
        allRows<Posted>(
          "InvReportRecordedVariances",
          range("createdStamp"),
          "physicalInventoryId,inventoryItemId",
          signal,
          "physicalInventoryId,inventoryItemId,productId,facilityId,sku,reasonEnumId,varianceReasonId,legacyReasonDescription,quantityOnHandVar,createdStamp"
        ),
      ]);

      return inventorySummary(decisions, due, posted, p, Date.now());
    }
  );

  return { ...dates, ...report, facility };
}
