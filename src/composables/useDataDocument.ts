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

async function batches<T>(doc: string, field: string, ids: (string | undefined)[], params: Params, order: string, signal: AbortSignal, fields?: string) {
  const keys = [...new Set(ids.filter(Boolean))],
    rows: T[] = [];
  let offset = 0;
  async function next() {
    while(offset < keys.length) {
      const batch = keys.slice(offset, offset + 220);
      offset += batch.length;
      rows.push(...(await allRows<T>(doc, { ...params, [field]: batch.join(","), [`${field}_op`]: "in" }, order, signal, fields)));
    }
  }
  await Promise.all([next(), next(), next()]);

  return rows;
}

export function useDataDocument() {
  return { reportPage, allRows, batches };
}
