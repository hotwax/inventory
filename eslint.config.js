import { fileURLToPath } from "node:url";
import shared, { inputOutline, resultsUi } from "../../eslint.config.js";
import menuNavigation from "../../scripts/lint/menu-navigation.js";

export default [
  ...shared,
  ...resultsUi,
  inputOutline,
  menuNavigation,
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
