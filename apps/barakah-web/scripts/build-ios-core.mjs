/** Bundle the shared calculations into the iPhone app: node scripts/build-ios-core.mjs */
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const IOS_CORE = join(root, "../barakah-ios/Barakah/Resources/ledger-core.js");
/** The same Mermaid as the website, so the iPhone draws every diagram the assistant can send. */
export const IOS_MERMAID = join(root, "../barakah-ios/Barakah/Resources/mermaid.min.js");
export const MERMAID = join(root, "node_modules/mermaid/dist/mermaid.min.js");

export async function bundleIosCore() {
  const out = await build({
    entryPoints: [join(root, "scripts/ios-core.entry.js")],
    absWorkingDir: root,
    bundle: true,
    write: false,
    format: "iife",
    target: "safari16",
    charset: "utf8",
    legalComments: "none",
    banner: { js: "// Made by apps/barakah-web/scripts/build-ios-core.mjs. Do not edit." },
  });
  return out.outputFiles[0].text;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { copyFile, writeFile } = await import("node:fs/promises");
  await writeFile(IOS_CORE, await bundleIosCore());
  await copyFile(MERMAID, IOS_MERMAID);
  console.log("Wrote ledger-core.js and mermaid.min.js");
}
