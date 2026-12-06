import { commonUtil, translate } from "@common";
import { useSeedData } from "@common/db";
import { DateTime } from "luxon";
import { Ref, computed, ref } from "vue";
import { useOrderStore } from "@/store/order";
import { useProductCatalogStore } from "@/store/productCatalog";

export function useOrderTimeline(orderId: Ref<string>) {
  const orderStore = useOrderStore();
  const productStore = useProductCatalogStore();
  const seed = useSeedData();
  const rawTimeline = ref<any[]>([]);
  let request = 0;

  const currentOrder = computed(() => orderStore.current);

  const orderTimeline = computed(() => {
    const timeline = rawTimeline.value.map(event => ({ ...event }));

    // Add shipments to timeline reactively
    const shipments = currentOrder.value?.shipments || [];
    shipments.filter((shipment: any) => (shipment.shipmentStatusId ?? shipment.statusId) === "SHIPMENT_SHIPPED").forEach((shipment: any) => {
      timeline.push({
        ...shipment,
        statusDatetime: commonUtil.parseDateTimeValue(shipment.statusDate)?.toMillis(),
        eventType: "SHIPMENT",
        statusDesc: translate("Shipped"),
        carrierDesc: seed.carrierName(shipment.routeSegCarrierPartyId),
        shipmentMethodDesc: seed.shipmentMethodDescription(shipment.routeSegShipmentMethodTypeId),
      });
    });

    // Add receipts to timeline reactively
    const receipts = currentOrder.value?.receipts || {};
    Object.keys(receipts).forEach((datetimeReceived: any) => {
      const respReceipts = receipts[datetimeReceived];
      timeline.push({
        statusDatetime: commonUtil.parseDateTimeValue(datetimeReceived)?.toMillis(),
        eventType: "RECEIPT",
        statusDesc: translate("Receipt"),
        items: respReceipts,
        receivedByUserLoginId: respReceipts[0]?.receivedByUserLoginId
      });
    });

    // Resolve labels and diffs reactively
    const eventsWithLabels = timeline.map((event: any) => {
      if(!event.statusDesc && event.statusId) {
        event.statusDesc = seed.statusDescription(event.statusId);
      }

      return event;
    });

    // Group item cancellations by timestamp window (within 1 minute)
    const processedTimeline = [] as any[];
    const groupedCancellations = [] as any[];

    eventsWithLabels.forEach((event: any) => {
      if(event.orderItemSeqId && event.statusId === "ITEM_CANCELLED") {
        const time = event.statusDatetime;
        let groupFound = false;

        for(const group of groupedCancellations) {
          const firstEventTime = group[0].statusDatetime;
          // Group if within 1 minute (60000ms)
          if(Math.abs(time - firstEventTime) <= 60000) {
            group.push(event);
            groupFound = true;
            break;
          }
        }

        if(!groupFound) {
          groupedCancellations.push([event]);
        }
      } else {
        processedTimeline.push(event);
      }
    });

    // Handle grouped cancellations
    groupedCancellations.forEach((groupedEvents: any[]) => {
      const timestamp = groupedEvents[0].statusDatetime;

      if(groupedEvents.length > 1) {
        const items = groupedEvents.map((event: any) => {
          const item = currentOrder.value?.items?.find((i: any) => i.orderItemSeqId === event.orderItemSeqId);
          const product = productStore.getProduct(item?.productId);

          return {
            ...event,
            productId: item?.productId,
            productName: product?.productName || item?.productId || event.orderItemSeqId,
            statusUserLogin: event.statusUserLogin
          };
        });

        processedTimeline.push({
          statusDatetime: timestamp,
          statusId: "GROUPED_CANCELLATIONS",
          statusDesc: `${groupedEvents.length} ${translate("items cancelled")}`,
          items,
          eventType: "CANCELLATION"
        });
      } else {
        const event = groupedEvents[0];
        const item = currentOrder.value?.items?.find((i: any) => i.orderItemSeqId === event.orderItemSeqId);
        const product = productStore.getProduct(item?.productId);
        const productName = product?.productName || item?.productId || event.orderItemSeqId;

        processedTimeline.push({
          ...event,
          statusDesc: `${translate("Cancelled")}: ${productName}`,
          eventType: "CANCELLATION",
          items: [{
            ...event,
            productId: item?.productId,
            productName,
            statusUserLogin: event.statusUserLogin
          }]
        });
      }
    });

    // Sort timeline chronologically
    processedTimeline.sort((a: any, b: any) => (a.statusDatetime || 0) - (b.statusDatetime || 0));

    // Calculate time differences relative to previous event
    if(processedTimeline.length > 1) {
      processedTimeline.forEach((event: any, index: number) => {
        if(event.statusDatetime && index > 0) {
          const prevEvent = processedTimeline[index - 1];
          if(prevEvent.statusDatetime) {
            event.timeDiff = findTimeDiff(prevEvent.statusDatetime, event.statusDatetime);
          }
        }
      });
    }

    return processedTimeline;
  });

  function findTimeDiff(startTime: any, endTime: any): string {
    if(!endTime || !startTime) {
      return "";
    }

    const timeDiff = DateTime.fromMillis(endTime).diff(DateTime.fromMillis(startTime), [
      "years",
      "months",
      "days",
      "hours",
      "minutes",
    ]);
    let diffString = "+ ";
    if(timeDiff.years) {diffString += `${Math.round(timeDiff.years)} years `;}
    if(timeDiff.months) {diffString += `${Math.round(timeDiff.months)} months `;}
    if(timeDiff.days) {diffString += `${Math.round(timeDiff.days)} days `;}
    if(timeDiff.hours) {diffString += `${Math.round(timeDiff.hours)} hours `;}
    if(timeDiff.minutes) {diffString += `${Math.round(timeDiff.minutes)} minutes `;}

    return diffString.trim() !== "+" ? diffString.trim().toUpperCase() : "";
  }

  async function fetchOrderTimeline() {
    const id = orderId.value;
    const active = ++request;
    rawTimeline.value = [];
    if(!id) {return;}
    const response = await orderStore.fetchOrderStatusHistory({ orderId: id, pageSize: "250" });
    if(active !== request || id !== orderId.value) {return;}
    if(commonUtil.hasError(response) || !Array.isArray(response.data)) {throw new Error("Failed to load order timeline");}
    rawTimeline.value = response.data
      .filter((event: any) => !event.orderItemSeqId || event.statusId === "ITEM_CANCELLED")
      .map((event: any) => ({ ...event, statusDatetime: commonUtil.parseDateTimeValue(event.statusDatetime)?.toMillis() }));
  }

  return { orderTimeline, fetchOrderTimeline };
}
