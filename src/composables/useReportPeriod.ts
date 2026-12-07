import { DateTime } from "luxon";
import { computed, ref } from "vue";
import { useUserStore } from "@/store/user";

export function useReportPeriod() {
  const user = useUserStore();
  const zone = computed(() => user.current.userTimeZone || DateTime.local().zoneName || "UTC");
  const from = ref(""), through = ref("");
  function setWeeks(weeks: number) {
    const today = DateTime.now().setZone(zone.value);
    from.value = today.startOf("week").minus({ weeks: weeks - 1 }).toISODate()!;
    through.value = today.toISODate()!;
  }
  setWeeks(6);
  const period = computed(() => {
    const start = DateTime.fromISO(from.value || "", { zone: zone.value }).startOf("day");
    const end = DateTime.fromISO(through.value || "", { zone: zone.value }).endOf("day");

    return start.isValid && end.isValid && start <= end ? { from: start.toMillis(), thru: end.toMillis(), zone: zone.value } : null;
  });

  return { from, through, period, zone, setWeeks };
}
