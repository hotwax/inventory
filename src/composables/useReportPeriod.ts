import { DateTime } from "luxon";
import { computed, ref } from "vue";
import { useUserStore } from "@/store/user";

export function useReportPeriod() {
  const user = useUserStore();
  const zone = computed(() => user.current.userTimeZone || DateTime.local().zoneName || "UTC");
  const today = DateTime.now().setZone(zone.value);
  const from = ref(today.startOf("week").minus({ weeks: 5 }).toISODate()!);
  const through = ref(today.toISODate()!);
  const period = computed(() => {
    const start = DateTime.fromISO(from.value || "", { zone: zone.value }).startOf("day");
    const end = DateTime.fromISO(through.value || "", { zone: zone.value }).endOf("day");

    return start.isValid && end.isValid && start <= end ? { from: start.toMillis(), thru: end.toMillis(), zone: zone.value } : null;
  });

  return { from, through, period, zone };
}
