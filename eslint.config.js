import { fileURLToPath } from "node:url";
import shared, { inputOutline, resultsUi } from "../../eslint.config.js";

export default [
  ...shared,
  ...resultsUi,
  inputOutline,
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
