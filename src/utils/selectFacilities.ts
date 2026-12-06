import { modalController } from "@ionic/vue";
import FacilitySelectModal, { type FacilityOption } from "@/components/FacilitySelectModal.vue";

export async function selectFacilities(options: {
  facilities: FacilityOption[] | (() => FacilityOption[]);
  currentFacilityIds: string[];
  disabledFacilityId?: string;
  single?: boolean;
  allowAll?: boolean;
}): Promise<string[] | undefined> {
  const modal = await modalController.create({ component: FacilitySelectModal, componentProps: options });
  await modal.present();
  const { data } = await modal.onDidDismiss<{ facilityIds: string[] }>();

  return data?.facilityIds;
}
