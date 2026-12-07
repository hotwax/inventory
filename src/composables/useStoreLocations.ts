import { useDataDocument } from "@/composables/useDataDocument";
import { type StoreAddress, storeLocations } from "@/utils/transferRoute";

export function useStoreLocations() {
  const { batches } = useDataDocument();

  return async (ids: string[], signal: AbortSignal) => storeLocations(
    await batches<StoreAddress>("InvPlanStoreLocations", "facilityId", ids, {}, "facilityId,-fromDate,contactMechId", signal),
    Date.now()
  );
}
