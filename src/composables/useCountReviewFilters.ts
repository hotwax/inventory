import { type Ref, computed, ref } from "vue";
import { useUserStore } from "@/store/user";
import type { CountQueue } from "@/types/cycleCount";

export function useCountReviewFilters(items: Ref<any[]>, queue: CountQueue) {
  const profile = useUserStore();
  const search = ref("");
  const filteredSessionItems = computed(() => {
    const { status, compliance, sort, threshold } = profile.uiFilters.reviewDetail;
    const term = search.value.trim().toLowerCase();
    const result = items.value.filter(item => {
      if(term && ![item.primaryId, item.secondaryId, item.productIdentifier, item.internalName].some(id => id?.toLowerCase().includes(term))) {return false;}
      if(queue === "assigned") {return true;}
      const outcome = item.decisionOutcomeEnumId;
      if((status === "open" && outcome) || (status === "accepted" && outcome !== "APPLIED") || (status === "rejected" && outcome !== "SKIPPED")) {return false;}
      if(compliance === "all") {return true;}
      const variance = Math.abs(item.proposedVarianceQuantity);
      const limit = threshold.unit === "percent" ? Math.abs(item.quantityOnHand || 0) * threshold.value / 100 : threshold.value;
      const withinThreshold = variance <= limit;

      return compliance === "rejectable" ? !withinThreshold : withinThreshold;
    });
    if(sort === "alphabetic") {
      const label = (item: any) => item.primaryId || item.internalName || "";

      return result.sort((a, b) => label(a).localeCompare(label(b)));
    }
    const direction = sort === "variance-desc" ? -1 : 1;

    return result.sort((a, b) => direction * (Math.abs(a.proposedVarianceQuantity) - Math.abs(b.proposedVarianceQuantity)));
  });

  return { search, filteredSessionItems };
}
