/*
 * Bundle one of the site's own lib/ files so a Node script can call the real
 * code (not a copy). React's cache(), next/cache and server-only are stubbed.
 *
 *   import { loadLib } from "./bundle-lib.mjs";
 *   const music = await loadLib("lib/music/shared.ts");
 */
import { build } from "esbuild";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const stub = {
  name: "stubs",
  setup(b) {
    b.onResolve({ filter: /^(react|next\/cache|server-only)$/ }, (a) => ({ path: a.path, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({
      contents: a.path === "react" ? "export const cache = (f) => f;" : "export const unstable_cache = (f) => f; export const revalidatePath = () => {}; export const revalidateTag = () => {};",
      loader: "js"
    }));
  }
};
export async function loadLib(file) {
  const outfile = path.join(root, ".tmp", "dev-lib", file.replace(/[\\/]/g, "_").replace(/\.tsx?$/, "") + `-${process.pid}.mjs`);
  await build({ entryPoints: [path.join(root, file)], bundle: true, platform: "node", format: "esm", target: "node20", packages: "external", plugins: [stub], outfile, logLevel: "warning", tsconfig: path.join(root, "tsconfig.json"), loader: { ".json": "json" } });
  return import(pathToFileURL(outfile).href);
}
export { root };
