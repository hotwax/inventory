import { translate } from "@common";
import { modalController } from "@ionic/vue";
import { type Ref, computed } from "vue";
import LinkThresholdFacilitiesToGroupModal from "@/components/LinkThresholdFacilitiesToGroupModal.vue";
import { useChannelStore } from "@/store/channel";
import { useProductStore } from "@/store/productStore";

function channelScopeError(channel: any) {
  if(!channel) {return "The selected channel is not available for this product store.";}
  if(channel.facilityMembershipLoadState === "error") {return "The channel configuration could not be loaded.";}
  if(channel.facilityMembershipLoadState === "ambiguous") {return "The selected channel has more than one configuration facility.";}

  return "";
}

export function useInventoryChannelScope(channelId: Ref<string>) {
  const channels = useChannelStore();
  const productStore = useProductStore();
  const inventoryChannels = computed(() => channels.inventoryChannels.filter(group => group.facilityGroupTypeId === "CHANNEL_FAC_GROUP"));
  const selectedChannel = computed(() => inventoryChannels.value.find(group => group.facilityGroupId === channelId.value));
  const selectedChannelConfigFacilityId = computed(() => selectedChannel.value?.selectedConfigFacility?.facilityId || "");
  const channelError = computed(() => channelScopeError(selectedChannel.value));

  async function configureChannel() {
    const group = selectedChannel.value;
    if(!group) {return false;}
    await productStore.fetchConfigFacilities();
    const modal = await modalController.create({
      component: LinkThresholdFacilitiesToGroupModal,
      componentProps: { group, selectedConfigFacility: group.selectedConfigFacility, title: translate("Add Config") },
    });
    await modal.present();
    await modal.onDidDismiss();
    await channels.fetchGroupFacilities(group.facilityGroupId);

    return true;
  }

  return { inventoryChannels, selectedChannel, selectedChannelConfigFacilityId, channelError, configureChannel };
}
