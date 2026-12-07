import { DateTime } from "luxon";
import { useDataDocument } from "@/composables/useDataDocument";
import { useInventoryFacilities } from "@/composables/useInventoryFacilities";
import { useReportData } from "@/composables/useReportData";
import { useStoreLocations } from "@/composables/useStoreLocations";
import { useUserStore } from "@/store/user";
import type { Dispatch, ShipmentLine } from "@/utils/transferAnalytics";
import { key } from "@/utils/transferPlanning";

export interface MapNode {
  id: string;
  name: string;
  coordinates?: [number, number];
}
export interface Lane {
  from: string;
  to: string;
  units: number;
}
export function useTransferNetwork(isVisible: () => boolean) {
  const { allRows, batches } = useDataDocument();
  const readLocations = useStoreLocations();
  const { readRetailStores } = useInventoryFacilities();
  const user = useUserStore();

  return useReportData(
    () => [user.current.userTimeZone, isVisible()],
    async (signal) => {
      if(!isVisible()) {
        return;
      }
      const end = DateTime.now()
        .setZone(user.current.userTimeZone || "local")
        .startOf("day");
      const stores = await readRetailStores();
      const ids = stores.map((s) => s.facilityId);
      const [addresses, events] = await Promise.all([
        readLocations(ids, signal),
        allRows<Dispatch>(
          "InvOpsTransferDispatch",
          {
            orderTypeId: "TRANSFER_ORDER",
            shipmentTypeId: "OUT_TRANSFER",
            statusId: "SHIPMENT_SHIPPED",
            statusDate_from: end.minus({ days: 28 }).toMillis(),
            statusDate_thru: end.toMillis() - 1,
          },
          "shipmentStatusId",
          signal
        ),
      ]);
      const lines = await batches<ShipmentLine>(
        "InvOpsTransferShipped",
        "shipmentId",
        events.map((e) => e.shipmentId),
        { orderTypeId: "TRANSFER_ORDER", shipmentTypeId: "OUT_TRANSFER" },
        "orderId,orderItemSeqId,shipGroupSeqId,shipmentId,shipmentItemSeqId",
        signal
      );
      const lanes = new Map<string, Lane>();
      for(const l of lines) {
        const from = l.originFacilityId,
          to = l.destinationFacilityId;
        if(!from || !to || from === to || !ids.includes(from) || !ids.includes(to) || !(l.quantity > 0)) {
          continue;
        }
        const k = key(from, to),
          lane = lanes.get(k) ?? { from, to, units: 0 };
        lane.units += Number(l.quantity);
        lanes.set(k, lane);
      }
      const nodes: MapNode[] = stores.map((s) => {
        const location = addresses.get(s.facilityId);
        const coordinates = location && ["USA", "US"].includes(location.country || "") ? location.coordinates : undefined;

        return { id: s.facilityId, name: s.facilityName || s.facilityId, coordinates };
      });

      return { nodes, lanes: [...lanes.values()].sort((a, b) => b.units - a.units) };
    }
  );
}
