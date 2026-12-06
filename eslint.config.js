import { fileURLToPath } from "node:url";
import shared from "../../eslint.config.js";

// Clear controls can sit beside a field. A modal picker in a find filter is an Ionic item row.
const filterButton = "VElement[name=/^(ion-button|ionbutton|button)$/] > VStartTag:not(:has(VAttribute[key.name='type'][value.value='reset']))";
const filterMessage = "Use <ion-item button detail> with a label and current value for modal find filters. Use type=reset for a separate clear button.";

export default [
  ...shared,
  {
    files: ["src/**/*.vue"],
    rules: {
      "vue/no-restricted-syntax": ["error", {
        selector: `VElement[name=/^(findfiltercard|find-filter-card)$/] ${filterButton}`,
        message: filterMessage,
      }],
    },
  },
  {
    files: ["src/components/**/*FilterItem.vue"],
    rules: {
      "vue/no-restricted-syntax": ["error", { selector: filterButton, message: filterMessage }],
    },
  },
  {
    settings: {
      "import-x/resolver": {
        typescript: {
          project: fileURLToPath(new URL("./tsconfig.json", import.meta.url)),
          extensions: [".ts", ".tsx", ".js", ".mjs", ".json", ".vue"],
        },
      },
    },
  },
];
