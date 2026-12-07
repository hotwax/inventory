import { api, commonUtil, translate } from "@common";
import { useSeedData } from "@common/db";
import { computed } from "vue";
import { bootstrapState, refreshAfterMutation } from "@/db/appDbSync";

const reasonType = "INV_VARIANCE_REASON";
export type VarianceReason = { value: string; label: string };

export function useVarianceReasons() {
  const seed = useSeedData();
  const configured = computed(() => seed.enumsByType.withSync(reasonType));
  const options = (rows: typeof configured.value.data): VarianceReason[] => rows
    .map(row => ({ value: String(row.enumId), label: String(row.description || row.enumName || row.enumId) }))
    .sort((a, b) => a.label.localeCompare(b.label) || a.value.localeCompare(b.value));
  const configuredReasons = computed(() => options(configured.value.data));
  const snapshot = computed(() => configuredReasons.value.length ? configured.value : seed.enumsByType.withSync("IID_REASON"));
  const usingLegacy = computed(() => snapshot.value.data[0]?.enumTypeId === "IID_REASON");
  const reasons = computed(() => usingLegacy.value ? options(snapshot.value.data) : configuredReasons.value);
  const reasonMessage = computed(() => {
    if(reasons.value.length) {
      return usingLegacy.value ? translate("Using legacy inventory reasons.") : "";
    }
    if(bootstrapState.errors.enum || bootstrapState.errors.__start) {return translate("Could not load inventory variance reasons.");}

    return snapshot.value.synced ? translate("No inventory variance reasons are configured on this OMS.") : "";
  });

  // Only the management page needs to distinguish an empty catalog from an unupgraded OMS.
  const types = computed(() => seed.enumTypes.withSync());
  const installed = computed(() => types.value.data.some(type => type.enumTypeId === reasonType));
  const ready = computed(() => configured.value.synced && types.value.synced);
  const loadError = computed(() => bootstrapState.errors.enum || bootstrapState.errors.enumType || bootstrapState.errors.__start);

  async function write(method: "post" | "put" | "delete", id?: string, data?: Record<string, string>) {
    if(!ready.value || !installed.value || (method !== "post" && !configuredReasons.value.some(reason => reason.value === id))) {
      throw new Error(translate("This variance reason is unavailable."));
    }
    const response = await api({ url: id ? `admin/enums/${encodeURIComponent(id)}` : "admin/enums", method, data });
    if(commonUtil.hasError(response)) {throw response.data;}
    try {
      const enumId = id || response.data?.enumId;
      if(!enumId) {throw new Error("Missing enumId");}
      await refreshAfterMutation("enum", { enumId });
    } catch {
      await commonUtil.showToast(translate("The server change was saved, but this view could not be refreshed. Refresh before retrying."));
    }
  }

  // Moqui assigns the immutable ID. Recreating a label never repurposes a historical code.
  function saveReason(label: string, id?: string) {
    const description = label.trim();
    if(!description) {throw new Error(translate("Enter a variance reason."));}

    // Company displays enumName, while Inventory uses description for its pickers.
    const fields = { enumName: description, description };

    return id ? write("put", id, fields) : write("post", undefined, { enumTypeId: reasonType, ...fields });
  }
  const deleteReason = (id: string) => write("delete", id);

  return { reasons, reasonMessage, usingLegacy, configuredReasons, installed, ready, loadError, saveReason, deleteReason };
}
