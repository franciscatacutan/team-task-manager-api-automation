import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const cli = require.resolve("@playwright/test/cli");
// Separate processes give each batch fresh disposable owner credentials. Nine owner
// browser logins plus provisioning exceed the default eight-logins-per-identity limit.
const formCases =
  "owner creates|one-character|required fields,|selectors exclude";
const reportRoot =
  process.env.PLAYWRIGHT_HTML_OUTPUT_DIR ||
  "playwright-report/task-creation-ui";
for (const [name, filter] of [
  ["form", ["--grep", formCases]],
  ["workflow", ["--grep-invert", formCases]],
]) {
  const result = spawnSync(
    process.execPath,
    [
      cli,
      "test",
      "--project=ui-chromium",
      "tests/ui/tasks/create-task.spec.ts",
      ...filter,
      ...process.argv.slice(2),
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        PLAYWRIGHT_HTML_OUTPUT_DIR: path.join(reportRoot, name),
      },
    },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
