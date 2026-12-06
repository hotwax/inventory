<template>
  <ion-header>
    <ion-toolbar>
      <ion-buttons slot="start">
        <ion-button :aria-label="translate('Close')" @click="modalController.dismiss()">
          <ion-icon slot="icon-only" :icon="closeOutline" />
        </ion-button>
      </ion-buttons>
      <ion-title>{{ translate("Select user login") }}</ion-title>
    </ion-toolbar>
    <ion-toolbar>
      <ion-searchbar :placeholder="translate('Search users')" :debounce="300" enterkeyhint="search" @ion-input="setTerm($event.detail.value)" @keyup.enter="setTerm($event.target.value)" />
    </ion-toolbar>
  </ion-header>
  <ion-content>
    <ion-list>
      <ion-radio-group v-model="selectedLogin" :aria-label="translate('User login')">
        <ion-item>
          <ion-radio value="" label-placement="end" justify="start">
            {{ translate("All users") }}
          </ion-radio>
        </ion-item>
        <ion-item v-for="user in users.values()" :key="user.userLoginId">
          <ion-radio :value="user.userLoginId" label-placement="end" justify="start">
            <ion-label class="ion-text-wrap">
              {{ [user.firstName, user.lastName].filter(Boolean).join(" ") || user.groupName || user.userLoginId }}
              <p v-if="user.firstName || user.lastName || user.groupName">
                {{ user.userLoginId }}
              </p>
            </ion-label>
          </ion-radio>
        </ion-item>
      </ion-radio-group>
    </ion-list>
    <ion-progress-bar v-if="loading" type="indeterminate" />
    <ion-item v-if="failed" lines="none" role="alert">
      <ion-label>{{ translate("Unable to load users") }}</ion-label>
      <ion-button fill="clear" @click="load()">
        {{ translate("Retry") }}
      </ion-button>
    </ion-item>
    <p v-else-if="!loading && !users.size" class="ion-padding ion-text-center">
      {{ translate("No users found") }}
    </p>
    <ion-infinite-scroll v-if="hasMore && !failed" @ion-infinite="loadMore">
      <ion-infinite-scroll-content />
    </ion-infinite-scroll>
    <ion-fab slot="fixed" vertical="bottom" horizontal="end">
      <ion-fab-button :aria-label="translate('Apply')" @click="apply">
        <ion-icon :icon="checkmarkOutline" />
      </ion-fab-button>
    </ion-fab>
  </ion-content>
</template>

<script setup lang="ts">
import { translate } from "@common";
import { type InfiniteScrollCustomEvent, IonButton, IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent, IonItem, IonLabel, IonList, IonProgressBar, IonRadio, IonRadioGroup, IonSearchbar, IonTitle, IonToolbar, modalController } from "@ionic/vue";
import { checkmarkOutline, closeOutline } from "ionicons/icons";
import { onMounted, ref, watch } from "vue";
import { type UserLogin, useUserLoginSearch } from "@/composables/useUserLoginSearch";

const props = defineProps<{ selected: string }>();
const selectedLogin = ref(props.selected);
const selection = ref<UserLogin>();
const { search } = useUserLoginSearch();
const users = ref(new Map<string, UserLogin>());
const loading = ref(false);
const failed = ref(false);
const hasMore = ref(false);
let term = "", nextPage = 0, generation = 0;

async function load() {
  const active = generation;
  loading.value = true;
  failed.value = false;
  try {
    const page = await search(term, nextPage);
    if(active !== generation) {return;}
    for(const user of page.users) {if(!users.value.has(user.userLoginId)) {users.value.set(user.userLoginId, user);}}
    nextPage++;
    hasMore.value = page.hasMore;
  } catch {
    if(active === generation) {failed.value = true;}
  } finally {
    if(active === generation) {loading.value = false;}
  }
}

function setTerm(value?: string | null) {
  const next = value?.trim() || "";
  if(term === next) {return;}
  term = next;
  generation++;
  users.value.clear();
  nextPage = 0;
  hasMore.value = false;
  void load();
}

async function loadMore(event: InfiniteScrollCustomEvent) {
  try {if(!loading.value) {await load();}} finally {await event.target.complete();}
}

watch(selectedLogin, id => { selection.value = users.value.get(id); });

function apply() {
  if(selectedLogin.value === props.selected) {void modalController.dismiss();} else {void modalController.dismiss(selection.value, "confirm");}
}

onMounted(load);
</script>
