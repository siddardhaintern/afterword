// Serves site/ on this computer at two addresses, so the sample organisations count as
// other sites and the visitor is asked before each is contacted.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("../site", import.meta.url)));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".hocon": "text/plain" };

async function answer(req, res) {
  try {
    let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (path.endsWith("/")) path += "index.html";
    const file = resolve(ROOT, `.${path}`);
    if (!file.startsWith(ROOT + sep)) throw new Error("outside the site");
    const body = await readFile(file);
    const headers = { "Content-Type": `${TYPES[extname(file)] || "application/octet-stream"}; charset=utf-8`, "Cache-Control": "no-store" };
    if (extname(file) === ".json") headers["Access-Control-Allow-Origin"] = "*";
    res.writeHead(200, headers).end(body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain" }).end("Not found");
  }
}

for (const port of [8080, 8081]) createServer(answer).listen(port, "127.0.0.1");
console.log("Afterword: http://127.0.0.1:8080/\nSample organisations: http://localhost:8081/desks/");
