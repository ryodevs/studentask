import { createServer } from "node:http";
import { parse } from "node:url";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";

const DIST_DIR = join(process.cwd(), "dist");
const PORT = parseInt(process.env.PORT || "3000", 10);

async function serveStatic(req, res, filePath) {
  try {
    const contents = await readFile(filePath, "utf-8");
    const ext = filePath.split(".").pop();
    const contentTypes = {
      html: "text/html",
      css: "text/css",
      js: "application/javascript",
      json: "application/json",
      png: "image/png",
      svg: "image/svg+xml",
      webmanifest: "application/manifest+json",
    };
    const contentType = contentTypes[ext] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": contentType });
    res.end(contents);
  } catch (err) {
    if (err.code === "ENOENT") {
      res.writeHead(404);
      res.end("404 Not Found");
    } else {
      res.writeHead(500);
      res.end("Server Error");
    }
  }
}

async function handleRequest(req, res) {
  const parsed = parse(req.url, true);
  let path = join(DIST_DIR, parsed.pathname === "/" ? "index.html" : parsed.pathname);

  // If file doesn't exist, serve index.html for client-side routing
  if (!existsSync(path)) {
    path = join(DIST_DIR, "index.html");
  }

  serveStatic(req, res, path);
}

const server = createServer(handleRequest);

server.listen(PORT, () => {
  console.log(`Student TaskMate running at http://localhost:${PORT}`);
  console.log(`Serving files from: ${DIST_DIR}`);
});

server.on("error", (e) => {
  if (e.code === "EADDRINUSE") {
    console.log(`Port ${PORT} is already in use`);
  } else {
    console.error(e);
  }
});