// Builds the server copy that the Netlify loader runs (see netlify/functions-src/api.mjs):
// site/server/core-<hash>.mjs + site/server/manifest.json. Run: node tools/build-server.mjs
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
execSync("npm run -s bundle:remote", { stdio: "inherit" });
const code = fs.readFileSync("dist/server/core.mjs", "utf8");
const sha256 = createHash("sha256").update(code).digest("hex");
const file = `core-${sha256.slice(0, 12)}.mjs`;
fs.rmSync("site/server", { recursive: true, force: true });
fs.mkdirSync("site/server", { recursive: true });
fs.writeFileSync("site/server/" + file, code);
let commit = process.env.GITHUB_SHA?.slice(0, 7);
if (!commit) try { commit = execSync("git rev-parse --short HEAD").toString().trim(); } catch {}
const version = (code.match(/VERSION = "([^"]+)"/) || [])[1];
fs.writeFileSync("site/server/manifest.json", JSON.stringify({ file, sha256, commit, version, built: new Date().toISOString() }, null, 1));
console.log("server bundle", file, (code.length / 1024).toFixed(0) + " KB", "version", version);
