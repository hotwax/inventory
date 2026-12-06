import { translate } from "@common";
import { useSeedData } from "@common/db";
import { computed } from "vue";
import { bootstrapState } from "@/db/appDbSync";

export function useVarianceReasons() {
  const seed = useSeedData();
  const snapshot = computed(() => {
    const business = seed.enumsByType.withSync("INV_VARIANCE_REASON");

    return business.data.length ? business : seed.enumsByType.withSync("IID_REASON");
  });
  const usingLegacy = computed(() => snapshot.value.data[0]?.enumTypeId === "IID_REASON");
  const reasons = computed(() => snapshot.value.data
    .map(({ enumId, description }) => ({ value: enumId as string, label: (description || enumId) as string }))
    .sort((a, b) => a.label.localeCompare(b.label) || a.value.localeCompare(b.value)));
  const reasonMessage = computed(() => {
    if(reasons.value.length) {
      return usingLegacy.value ? translate("Using legacy inventory reasons.") : "";
    }
    if(bootstrapState.errors.enum || bootstrapState.errors.__start) {return translate("Could not load inventory variance reasons.");}

    return snapshot.value.synced ? translate("No inventory variance reasons are configured on this OMS.") : "";
  });

  return { reasons, reasonMessage, usingLegacy };
}
