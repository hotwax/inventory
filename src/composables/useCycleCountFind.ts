import { commonUtil } from "@common";
import { onIonViewDidEnter } from "@ionic/vue";
import { computed, ref } from "vue";
import { useInventoryCountRun } from "@/composables/useInventoryCountRun";
import { useUserStore } from "@/store/user";

const queueStatuses = {
  assigned: "CYCLE_CNT_CREATED,CYCLE_CNT_IN_PRGS",
  pendingReview: "CYCLE_CNT_CMPLTD",
  closed: "CYCLE_CNT_CLOSED,CYCLE_CNT_CNCL",
};

export function useCycleCountFind(queue: keyof typeof queueStatuses) {
  const profile = useUserStore();
  const { getCycleCounts } = useInventoryCountRun();
  const filters = computed(() => profile.getListPageFilters(queue));
  const searchQuery = ref("");
  const cycleCounts = ref<any[]>([]);
  const total = ref(0);
  const loading = ref(false);
  const pageSize = Number(import.meta.env.VITE_VIEW_SIZE) || 20;
  let nextPage = 0;
  let generation = 0;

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

  async function fetchPage(pageIndex: number) {
    const request = ++generation;
    loading.value = true;
    try {
      const result = await getCycleCounts({
        pageIndex, pageSize, statusId: queueStatuses[queue], statusId_op: "in", ...buildFilterParams(),
      });
      if(request !== generation) {return;}
      cycleCounts.value = pageIndex ? cycleCounts.value.concat(result.cycleCounts) : result.cycleCounts;
      total.value = Math.max(cycleCounts.value.length, Number(result.total) || 0);
      nextPage = pageIndex + 1;
    } finally {
      if(request === generation) {loading.value = false;}
    }
  }

  function refreshList() {
    return fetchPage(0);
  }

  async function loadMoreCycleCounts(event: CustomEvent<void>) {
    try {
      if(!loading.value && cycleCounts.value.length < total.value) {await fetchPage(nextPage);}
    } finally {
      await (event.target as (HTMLElement & { complete(): Promise<void> })).complete();
    }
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

  onIonViewDidEnter(refreshList);

  return { filters, searchQuery, cycleCounts, total, loading, search, updateFilter, clearFilters, refreshList, loadMoreCycleCounts, buildFilterParams };
}
