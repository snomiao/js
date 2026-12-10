#!/usr/bin/env node
import { version as cliVersion } from "../package.json";
import myVersion from "./index";

(async function () {
  console.log(process.argv.length === 3 && process.argv[2] === "--cli-version" ? cliVersion : await myVersion());
})();
