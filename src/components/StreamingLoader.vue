<template>
  <ion-modal :is-open="isOpen" :backdrop-dismiss="false">
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-button :aria-label="translate('Close')" :disabled="!hasError" @click="$emit('dismiss')">
            <ion-icon slot="icon-only" :icon="closeOutline" />
          </ion-button>
        </ion-buttons>
        <ion-title>{{ translate("Fetching Data") }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      <p>{{ translate("Please wait while we set things up") }}</p>
      <ion-list lines="none">
        <ion-item v-for="(task, key) in tasks" :key="key">
          <ion-icon
            slot="start"
            :icon="task.status === 'success' ? checkmarkCircleOutline : task.status === 'error' ? alertCircleOutline : ellipseOutline"
            :color="task.status === 'success' ? 'success' : task.status === 'error' ? 'danger' : 'medium'"
          />
          <ion-label>
            {{ translate(task.label) }}
          </ion-label>
          <ion-spinner v-if="task.status === 'pending'" slot="end" name="crescent" size="small" />
        </ion-item>
      </ion-list>

      <div v-if="hasError" class="error-section ion-padding-top">
        <ion-item lines="none" class="error-message-item">
          <ion-icon slot="start" :icon="warningOutline" color="danger" />
          <ion-label class="ion-text-wrap">
            {{ translate("Error") }}: {{ firstErrorMessage }}
          </ion-label>
        </ion-item>

        <div class="diagnostics-toggle ion-text-center ion-margin-vertical" @click="showDiagnostics = !showDiagnostics">
          <ion-text color="medium">
            <small>{{ translate(showDiagnostics ? 'Hide Advanced Diagnostics' : 'Show Advanced Diagnostics') }}</small>
          </ion-text>
          <ion-icon :icon="showDiagnostics ? chevronUpOutline : chevronDownOutline" color="medium" class="ion-margin-start" />
        </div>

        <div v-if="showDiagnostics" class="diagnostics-content ion-margin-bottom">
          <div class="diagnostics-header">
            <ion-button fill="clear" size="small" class="ion-no-padding" @click="copyDiagnostics">
              <ion-icon slot="start" :icon="copyOutline" />
              {{ translate("Copy for support") }}
            </ion-button>
          </div>
          <pre class="error-stack">{{ diagnosticData }}</pre>
        </div>

        <div class="actions">
          <ion-button expand="block" fill="outline" @click="$emit('dismiss')">
            {{ translate("View anyway") }}
          </ion-button>
          <div class="secondary-actions ion-padding-top">
            <ion-button fill="clear" class="ion-no-padding" @click="$emit('reload')">
              {{ translate("Reload") }}
            </ion-button>
            <ion-button fill="clear" color="medium" class="ion-no-padding" @click="$emit('go-back')">
              {{ translate("Go back") }}
            </ion-button>
          </div>
        </div>
      </div>
    </ion-content>
  </ion-modal>
</template>

<script lang="ts">
import { commonUtil, logger, translate } from "@common";
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonSpinner,
  IonText,
  IonTitle,
  IonToolbar
} from "@ionic/vue";
import {
  alertCircleOutline,
  checkmarkCircleOutline,
  chevronDownOutline,
  chevronUpOutline,
  closeOutline,
  copyOutline,
  ellipseOutline,
  warningOutline
} from "ionicons/icons";
import { computed, defineComponent, ref } from "vue";

export default defineComponent({
  name: "StreamingLoader",
  components: {
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonTitle,
    IonToolbar,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonModal,
    IonSpinner,
    IonText
  },
  props: {
    tasks: {
      type: Object,
      required: true
    },
    isOpen: {
      type: Boolean,
      default: false
    }
  },
  emits: ["dismiss", "reload", "go-back"],
  setup(props) {
    const showDiagnostics = ref(false);

    const hasError = computed(() => {
      return Object.values(props.tasks).some((task: any) => task.status === "error");
    });

    const firstErrorMessage = computed(() => {
      const errorTask = Object.values(props.tasks).find((task: any) => task.status === "error") as any;
      if(!errorTask) {return "";}

      const e = errorTask.fullError;
      const errors = e?.response?.data?.errors;

      // Handle array of errors or single error message
      return (Array.isArray(errors) ? errors.join(", ") : errors) || e?.message || errorTask.errorMessage || translate("An unexpected error occurred");
    });

    const diagnosticData = computed(() => {
      const errorTask = Object.values(props.tasks).find((task: any) => task.status === "error") as any;
      if(!errorTask || !errorTask.fullError) {return translate("No diagnostic data available");}

      const e = errorTask.fullError;

      return JSON.stringify({
        task: errorTask.label,
        message: e.message,
        response: e.response?.data,
        status: e.response?.status,
        url: e.config?.url,
        params: e.config?.params
      }, null, 2);
    });

    const copyDiagnostics = async () => {
      try {
        if(navigator.clipboard) {
          await navigator.clipboard.writeText(diagnosticData.value);
        }
        commonUtil.showToast(translate("Diagnostics copied to clipboard"));
      } catch (err) {
        logger.error("Failed to copy", err);
      }
    }

    return {
      closeOutline,
      checkmarkCircleOutline,
      alertCircleOutline,
      ellipseOutline,
      warningOutline,
      chevronDownOutline,
      chevronUpOutline,
      copyOutline,
      hasError,
      firstErrorMessage,
      diagnosticData,
      showDiagnostics,
      copyDiagnostics,
      translate
    };
  }
});
</script>

<style scoped>
.error-message-item {
  --background: rgba(var(--ion-color-danger-rgb), 0.1);
  border-radius: 8px;
  margin-bottom: 8px;
  font-size: 0.9rem;
}

.diagnostics-toggle {
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.diagnostics-content {
  border: 1px solid var(--ion-color-light-shade);
  border-radius: 8px;
  background: var(--ion-color-light);
  overflow: hidden;
}

.diagnostics-header {
  display: flex;
  justify-content: flex-end;
  background: var(--ion-color-light-shade);
  padding: 0 8px;
}

.error-stack {
  margin: 0;
  padding: 12px;
  font-size: 0.75rem;
  max-height: 200px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  font-family: monospace;
}

.secondary-actions {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}

ion-icon {
  font-size: 20px;
}

</style>
