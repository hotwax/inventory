import { commonUtil, serviceState, useLiveEntity } from "@common";
import { onIonViewDidLeave, onIonViewWillEnter } from "@ionic/vue";
import { DateTime } from "luxon";
import { computed, ref } from "vue";
import { activateSyncDomains, createSyncDomainOwner, deactivateSyncDomains } from "@/db/appDbSync";
import { inventoryDb } from "@/db/inventoryDb";
import { useUserStore } from "@/store/user";
import type { CountQueue } from "@/types/cycleCount";

export function useCycleCountFind(queue: CountQueue) {
  const profile = useUserStore();
  const filters = computed(() => profile.getListPageFilters(queue));
  const searchQuery = ref("");
  const pageSize = Number(import.meta.env.VITE_VIEW_SIZE) || 20;
  const limit = ref(pageSize);
  const owner = createSyncDomainOwner(queue);
  onIonViewWillEnter(() => {
    limit.value = pageSize;
    void activateSyncDomains([{ name: "cycleCounts", args: { queue } }], owner);
  });
  onIonViewDidLeave(() => deactivateSyncDomains(owner));

  const { records, hydrated } = useLiveEntity<any>(inventoryDb.tables.cycleCounts, { equals: { queue } });
  const syncError = computed(() => serviceState.errors.cycleCounts || serviceState.errors.__start);
  const loading = computed(() => !syncError.value && (!hydrated.value || (!records.value.length && !serviceState.syncedAt.cycleCounts)));
  const matches = computed(() => {
    const { status, countType, facilityIds, createdDateFrom, createdDateTo, closedDate, closedDateTo } = filters.value;
    const term = searchQuery.value.trim().toLowerCase();
    const start = (day: string) => DateTime.fromISO(day).startOf("day").toMillis();
    const end = (day: string) => DateTime.fromISO(day).endOf("day").toMillis();
    const createdFrom = createdDateFrom && start(createdDateFrom);
    const createdTo = createdDateTo && end(createdDateTo);
    const closedFrom = closedDate && start(closedDate);
    const closedTo = closedDateTo && end(closedDateTo);

    return records.value.filter(count =>
      (!status || count.statusId === status) &&
      (!countType || count.workEffortPurposeTypeId === countType) &&
      (!facilityIds?.length || facilityIds.includes(count.facilityId)) &&
      (!createdFrom || count.createdDate >= createdFrom) && (!createdTo || count.createdDate <= createdTo) &&
      (!closedFrom || count.actualCompletionDate >= closedFrom) &&
      (!closedTo || !count.actualCompletionDate || count.actualCompletionDate <= closedTo) &&
      (!term || [count.workEffortName, count.workEffortId].some(value => value?.toLowerCase().includes(term)))).sort((a, b) => a.createdDate - b.createdDate || a.workEffortId.localeCompare(b.workEffortId));
  });
  const total = computed(() => matches.value.length);
  const cycleCounts = computed(() => matches.value.slice(0, limit.value));

  function buildFilterParams() {
    const { status, countType, facilityIds, createdDateFrom, createdDateTo, closedDate, closedDateTo } = filters.value;
    const params: Record<string, string> = {};
    if(status) {Object.assign(params, { statusId: status, statusId_op: "in" });}
    if(countType) {params.countType = countType;}
    if(facilityIds?.length) {Object.assign(params, { facilityId: facilityIds.join(","), facilityId_op: "in" });}
    if(searchQuery.value.trim()) {params.keyword = searchQuery.value.trim();}
    if(createdDateFrom) {params.createdDateFrom = commonUtil.formatDateTime(createdDateFrom, null, false);}
    if(createdDateTo) {params.createdDateTo = commonUtil.formatDateTime(createdDateTo, null, true);}
    if(closedDate) {params.closedDate = commonUtil.formatDateTime(closedDate, null, false);}
    if(closedDateTo) {params.closedDateTo = commonUtil.formatDateTime(closedDateTo, null, true);}

    return params;
  }

  function refreshList() {
    limit.value = pageSize;
  }

  async function loadMoreCycleCounts(event: CustomEvent<void>) {
    limit.value += pageSize;
    await (event.target as HTMLElement & { complete(): Promise<void> }).complete();
  }

  function search(value: string) {
    searchQuery.value = value;

    return refreshList();
  }

  function updateFilter(key: string, value: string | string[]) {
    profile.updateUiFilter(queue, key, value);

    return refreshList();
  }

  function clearFilters() {
    searchQuery.value = "";
    for(const key of Object.keys(filters.value)) {
      profile.updateUiFilter(queue, key, key === "facilityIds" ? [] : "");
    }

    return refreshList();
  }

  return { filters, searchQuery, cycleCounts, total, loading, syncError, search, updateFilter, clearFilters, refreshList, loadMoreCycleCounts, buildFilterParams };
}
