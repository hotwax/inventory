import { api, logger } from "@common";
import { ref } from "vue";

const availableTimeZones = ref<any[]>([]);
let timeZonesInFlight: Promise<any[]> | null = null;

export function useTimeZones() {
  function loadTimeZones(): Promise<any[]> {
    if(availableTimeZones.value.length) {return Promise.resolve(availableTimeZones.value);}
    if(timeZonesInFlight) {return timeZonesInFlight;}

    timeZonesInFlight = (async () => {
      try {
        const resp: any = await api({ url: "admin/user/getAvailableTimeZones", method: "get", cache: true });
        const data = resp?.data;
        availableTimeZones.value = data?.timeZones ?? (Array.isArray(data) ? data : []);
      } catch (error) {
        logger.error("Failed to load available time zones", error);
      } finally {
        timeZonesInFlight = null;
      }

      return availableTimeZones.value;
    })();

    return timeZonesInFlight;
  }

  return { timeZones: availableTimeZones, loadTimeZones };
}
