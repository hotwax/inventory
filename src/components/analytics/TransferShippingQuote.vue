<template>
  <ion-item>
    <ion-label class="ion-text-wrap" aria-live="polite">
      <h2>{{ t("Shipping if sent separately") }}</h2>
      <template v-if="quote">
        <p>{{ t("FedEx Ground {total} for the transfer, {perUnit} per unit", { total: money(quote.amount), perUnit: money(quote.amount / move.quantity) }) }}</p>
        <p>{{ t("Estimated for one box, {length} × {width} × {height} {unit}, {weight} lb.", { ...quote.parcel, unit: quote.parcel.dimensionUnit.toLowerCase(), weight: quote.parcel.weightValue }) }}</p>
        <p v-if="!quote.parcel.includesBoxWeight">
          {{ t("Carton weight is unavailable and excluded.") }}
        </p>
      </template>
      <p v-else-if="message">
        {{ message }}
      </p>
      <p v-else>
        {{ t("Check the sending store’s FedEx Ground account rate for this move.") }}
      </p>
      <p v-if="hasOpenTransfer">
        {{ t("Packing with an open transfer may lower the extra shipping cost.") }}
      </p>
      <ion-button size="small" fill="outline" :disabled="busy" @click="check">
        {{ busy ? t("Checking FedEx…") : quote ? t("Refresh FedEx rate") : t("Check FedEx rate") }}
      </ion-button>
    </ion-label>
  </ion-item>
</template>
<script setup lang="ts">
import { commonUtil, translate as t } from "@common";
import { IonButton, IonItem, IonLabel } from "@ionic/vue";
import { onScopeDispose, ref, watch } from "vue";
import { useTransferPlanning } from "@/composables/useTransferPlanning";
import type { Move } from "@/utils/transferPlanning";

const props = defineProps<{ move: Move; hasOpenTransfer: boolean }>();
const { requestShippingQuote } = useTransferPlanning();
type Quote = { amount: number; currency: string; parcel: { length: number; width: number; height: number; dimensionUnit: string; weightValue: number; includesBoxWeight: boolean } };
const quote = ref<Quote>();
const message = ref(""), busy = ref(false);
let request: AbortController | undefined;
const money = (value: number) => commonUtil.formatCurrency(value, quote.value!.currency);
function reset() {
  request?.abort();
  quote.value = undefined;
  message.value = "";
  busy.value = false;
}
watch(() => props.move, reset, { flush: "sync" });
onScopeDispose(reset);
async function check() {
  if(busy.value) {return;}
  reset();
  const current = new AbortController();
  request = current;
  busy.value = true;
  try {
    const result = await requestShippingQuote(props.move, current.signal);
    current.signal.throwIfAborted();
    const reasons: Record<string, string> = {
      NO_SHARED_STORE: t("These facilities do not share a product store."),
      ACCOUNT_NOT_CONFIGURED: t("FedEx account rating is not configured for the sending store."),
      PACKAGE_DATA_REQUIRED: t("A shipping weight and carton dimensions are needed to get a rate."),
      US_ADDRESS_REQUIRED: t("FedEx Ground requires a US postal address for both stores."),
      MULTIPLE_PACKAGES: t("This move exceeds the weight limit for a single parcel."),
    };
    if(result?.amount != null && Number.isFinite(Number(result.amount)) && /^[A-Z]{3}$/.test(result.currency) && result.parcel?.dimensionUnit) {
      quote.value = { ...result, amount: Number(result.amount) };
    } else {
      message.value = reasons[result?.unavailableReason] || t("No FedEx account quote is available for this move.");
    }
  } catch {
    if(!current.signal.aborted) {message.value = t("A live FedEx quote is unavailable from this OMS.");}
  } finally {
    if(request === current) {busy.value = false;}
  }
}
</script>
