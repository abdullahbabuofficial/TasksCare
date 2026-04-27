import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const a = {
  name: "make-server-83992acc",
  entrypoint_path: "index.tsx",
  verify_jwt: true,
  files: [
    {
      name: "index.tsx",
      content: readFileSync(join(root, "supabase/functions/make-server-83992acc/index.tsx"), "utf8"),
    },
    {
      name: "kv_store.tsx",
      content: readFileSync(join(root, "supabase/functions/make-server-83992acc/kv_store.tsx"), "utf8"),
    },
  ],
};
const s = JSON.stringify(a);
writeFileSync(join(root, "edge-mcp-args.json"), s, "utf8");
writeFileSync(join(root, "mcp-deploy-payload.json"), s, "utf8");
console.log("jsonBytes", Buffer.byteLength(s, "utf8"));
