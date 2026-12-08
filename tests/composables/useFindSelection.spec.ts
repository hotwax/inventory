import { expect, it } from "vitest";
import { ref } from "vue";
import { useFindSelection } from "@/composables/useFindSelection";

it("keeps checked rows when paging and drops rows removed by a filter", () => {
  const rows = ref(["a", "b"]);
  const selection = useFindSelection(rows);
  selection.selectAll(true);
  expect(selection.selectedIds.value).toEqual([]);
  selection.toggleSelectMode();
  selection.selectAll(true);
  expect(selection.allSelected.value).toBe(true);
  rows.value = ["a", "b", "c"];
  expect(selection.selectedIds.value).toEqual(["a", "b"]);
  expect(selection.someSelected.value).toBe(true);
  expect(selection.allSelected.value).toBe(false);
  rows.value = ["c", "b"];
  expect(selection.selectedIds.value).toEqual(["b"]);
  selection.toggleSelectMode();
  expect(selection.selectedIds.value).toEqual([]);
});
