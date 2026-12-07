// Renders WRITEUP.md to public/writeup/index.html so it is served at /writeup
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { marked } from "marked";

const md = readFileSync(new URL("../WRITEUP.md", import.meta.url), "utf8");
const body = marked.parse(md);
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Write-up</title>
<style>body{max-width:760px;margin:40px auto;padding:0 16px;font:16px/1.6 system-ui,sans-serif;color:#222}h1,h2{line-height:1.25}code{background:#f3f3f3;padding:1px 4px;border-radius:3px}pre{background:#f3f3f3;padding:12px;overflow:auto}img{max-width:100%}</style>
</head><body>${body}</body></html>`;
mkdirSync(new URL("../public/writeup/", import.meta.url), { recursive: true });
writeFileSync(new URL("../public/writeup/index.html", import.meta.url), html);
console.log("writeup -> public/writeup/index.html");
