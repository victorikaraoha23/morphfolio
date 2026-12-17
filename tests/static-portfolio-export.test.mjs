import test from "node:test";
import assert from "node:assert/strict";
import { gunzipSync } from "node:zlib";
import { createPortfolioTarGzip } from "../src/lib/templates/archive.ts";

function readTar(buffer) {
  const files = new Map();
  let offset = 0;
  while (offset + 512 <= buffer.length) {
    const header = buffer.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const name = header.subarray(0, 100).toString("ascii").replace(/\0.*$/, "");
    const size = Number.parseInt(header.subarray(124, 136).toString("ascii").replace(/\0.*$/, "").trim(), 8);
    const start = offset + 512;
    files.set(name, buffer.subarray(start, start + size).toString("utf8"));
    offset = start + Math.ceil(size / 512) * 512;
  }
  return files;
}

test("creates a readable gzip-compressed tar archive with independent files", () => {
  const archive = createPortfolioTarGzip({
    "index.html": "<!doctype html><title>Portfolio</title>",
    "projects.html": "<h1>Projects</h1>",
    ".nojekyll": "",
    "README.txt": "Upload this folder to GitHub Pages."
  });
  const files = readTar(gunzipSync(archive));
  assert.equal(files.get("index.html"), "<!doctype html><title>Portfolio</title>");
  assert.equal(files.get("projects.html"), "<h1>Projects</h1>");
  assert.equal(files.get("README.txt"), "Upload this folder to GitHub Pages.");
  assert.equal(files.get(".nojekyll"), "");
});

test("rejects traversal paths and oversized bundles", () => {
  assert.throws(() => createPortfolioTarGzip({ "../secret": "no" }), /invalid archive path/);
  assert.throws(() => createPortfolioTarGzip({ "large.txt": "x".repeat(10 * 1024 * 1024 + 1) }), /10 MB limit/);
});
