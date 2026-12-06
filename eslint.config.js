import { fileURLToPath } from "node:url";
import shared, { resultsUi } from "../../eslint.config.js";

export default [
  ...shared,
  ...resultsUi,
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
