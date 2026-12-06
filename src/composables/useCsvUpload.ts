import { commonUtil, translate } from "@common";
import { computed, ref } from "vue";

export interface CsvField {
  label: string;
  description: string;
  required: boolean;
}
type CsvRow = Record<string, string>;

export function useCsvUpload(fields: Record<string, CsvField>, templateRows: CsvRow[], templateName: string) {
  const file = ref<HTMLInputElement>();
  const fileName = ref("");
  const content = ref<CsvRow[]>([]);
  const fieldMapping = ref<Record<string, string>>({});
  const fileColumns = computed(() => Object.keys(content.value[0] || {}));
  const requiredFields = Object.keys(fields).filter(key => fields[key].required);
  const mapped = computed(() => requiredFields.every(key => fieldMapping.value[key]));
  let revision = 0;

  function resetDefaults() {
    revision++;
    fieldMapping.value = {};
    content.value = [];
    fileName.value = "";
    if(file.value) {file.value.value = "";}
  }

  async function parse(event: Event) {
    const selected = (event.target as HTMLInputElement).files?.[0];
    if(!selected) {return;}
    const request = ++revision;
    fieldMapping.value = {};
    content.value = [];
    fileName.value = selected.name;
    try {
      const rows = await commonUtil.parseCsv(selected) as CsvRow[];
      if(request !== revision) {return;}
      if(!rows.length) {throw new Error("Empty CSV");}
      content.value = rows;
      commonUtil.showToast(translate("File uploaded successfully"));
    } catch {
      if(request === revision) {commonUtil.showToast(translate("Please upload a valid csv to continue"));}
    }
  }

  function downloadTemplate() {
    const columns = Object.keys(fields);
    const rows = templateRows.map(row => columns.length
      ? Object.fromEntries(columns.map(key => [key, row[key] ?? ""]))
      : row);
    commonUtil.jsonToCsv(rows, { download: true, name: templateName });
  }

  return { file, fileName, content, fieldMapping, mapped, fileColumns, resetDefaults, downloadTemplate, parse };
}
