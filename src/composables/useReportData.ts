import { onIonViewDidLeave, onIonViewWillEnter } from "@ionic/vue";
import { type WatchSource, onScopeDispose, ref, shallowRef, watch } from "vue";

// A filter change cancels the old load. Never show partial pages as completed totals.
export function useReportData<T>(source: WatchSource, read: (signal: AbortSignal) => Promise<T>) {
  const result = shallowRef<T>();
  const loading = ref(false);
  const failed = ref(false);
  let active = false;
  let request: AbortController | undefined;
  async function load() {
    request?.abort();
    const current = new AbortController();
    request = current;
    failed.value = false;
    loading.value = true;
    try {
      const value = await read(current.signal);
      if(!current.signal.aborted) {
        result.value = value;
      }
    } catch {
      if(!current.signal.aborted) {
        failed.value = true;
        result.value = undefined;
      }
    } finally {
      if(request === current) {
        loading.value = false;
      }
    }
  }
  watch(source, () => {
    result.value = undefined;
    if(active) {
      void load();
    }
  });
  onIonViewWillEnter(() => {
    active = true;
    void load();
  });
  onIonViewDidLeave(() => {
    active = false;
    request?.abort();
  });
  onScopeDispose(() => request?.abort());

  return { result, loading, failed, load };
}
