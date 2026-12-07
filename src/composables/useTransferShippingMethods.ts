import { useLiveEntity } from "@common/db";
import { onIonViewWillEnter } from "@ionic/vue";
import { computed, ref } from "vue";
import { inventoryDb } from "@/db/inventoryDb";

interface StoreShipmentMethod {
  productStoreId: string;
  partyId: string;
  roleTypeId: string;
  shipmentMethodTypeId: string;
  description?: string;
  fromDate?: number;
  thruDate?: number;
}

export function useTransferShippingMethods(storeId: () => string, carrierId: () => string) {
  const { records } = useLiveEntity<StoreShipmentMethod>(inventoryDb.tables.productStoreShipmentMethods, () => ({
    equals: { productStoreId: storeId() || "" },
  }));
  const asOf = ref(Date.now());
  onIonViewWillEnter(() => { asOf.value = Date.now(); });
  const methodsByCarrier = computed(() => {
    const methods: Record<string, StoreShipmentMethod[]> = {};
    for(const row of records.value) {
      if(row.productStoreId !== storeId() || row.roleTypeId !== "CARRIER" || row.shipmentMethodTypeId === "STOREPICKUP") {continue;}
      if((row.fromDate != null && row.fromDate > asOf.value) || (row.thruDate != null && row.thruDate <= asOf.value)) {continue;}
      (methods[row.partyId] ||= []).push(row);
    }

    return methods;
  });
  const carrierMethods = computed(() => methodsByCarrier.value[carrierId()] || []);

  return { methodsByCarrier, carrierMethods };
}
