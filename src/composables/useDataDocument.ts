import { api, commonUtil } from "@common";

type Params = Record<string, unknown>;
async function reportPage<T>(
  data: { dataDocumentId: string; pageIndex: number; pageSize: number; customParametersMap: Params; fieldsToSelect?: string },
  signal?: AbortSignal
): Promise<T[]> {
  const response = await api({ url: "oms/dataDocumentView", method: "post", data, signal });
  if(commonUtil.hasError(response)) {
    throw response;
  }
  if(!Array.isArray(response.data?.entityValueList)) {
    throw new Error(`Unable to read ${data.dataDocumentId}`);
  }

  return response.data.entityValueList;
}

async function allRows<T>(
  id: string,
  params: Params,
  orderByField: string,
  signal: AbortSignal,
  fieldsToSelect?: string
): Promise<T[]> {
  const rows: T[] = [];
  const pageSize = 500;
  for(let pageIndex = 0; ; pageIndex++) {
    signal.throwIfAborted();
    const batch = await reportPage<T>(
      { dataDocumentId: id, pageIndex, pageSize, customParametersMap: { ...params, orderByField }, fieldsToSelect },
      signal
    );
    rows.push(...batch);
    if(batch.length < pageSize) {
      return rows;
    }
  }
}

export function useDataDocument() {
  return { reportPage, allRows };
}
