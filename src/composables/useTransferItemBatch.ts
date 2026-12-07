import { commonUtil, logger } from "@common";
import { reactive } from "vue";

export function useTransferItemBatch() {
  const state = reactive({ running: false, finished: false, succeeded: 0, failed: 0 });

  async function submit<T>(items: readonly T[], send: (batch: T[]) => Promise<any>) {
    if(state.running || state.finished || !items.length) {return;}
    state.running = true;
    try {
      for(let offset = 0; offset < items.length; offset += 200) {
        const batch = items.slice(offset, offset + 200);
        try {
          const response = await send(batch);
          if(commonUtil.hasError(response)) {throw response.data;}
          state.succeeded += batch.length;
        } catch (error) {
          state.failed += batch.length;
          logger.error("Failed to process transfer order items", error);
        }
      }
      state.finished = true;
    } finally {
      state.running = false;
    }
  }

  return { state, submit };
}
