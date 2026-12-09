// Renders WRITEUP.md to /writeup (the application write-up) and METHOD.md to /method (how the tool works and its limits).
// The page follows DESIGN.md: same fonts, colours and type scale as the tool, sized up for long reading.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { marked } from "marked";

const out = new URL("../public/writeup/", import.meta.url);
mkdirSync(out, { recursive: true });
const FONTS = [
  ["@fontsource-variable/inter/files/inter-latin-wght-normal.woff2", "inter.woff2"],
  ["@fontsource/ibm-plex-sans-thai/files/ibm-plex-sans-thai-thai-400-normal.woff2", "plex-thai-400.woff2"],
  ["@fontsource/ibm-plex-sans-thai/files/ibm-plex-sans-thai-thai-600-normal.woff2", "plex-thai-600.woff2"],
];
for (const [from, to] of FONTS) copyFileSync(new URL(`../node_modules/${from}`, import.meta.url), new URL(to, out));

const css = `
@font-face{font-family:"Inter Variable";font-weight:100 900;font-display:swap;src:url(/writeup/inter.woff2) format("woff2")}
@font-face{font-family:"IBM Plex Sans Thai";font-weight:400;font-display:swap;src:url(/writeup/plex-thai-400.woff2) format("woff2");unicode-range:U+0E01-0E5B,U+200C-200D,U+25CC}
@font-face{font-family:"IBM Plex Sans Thai";font-weight:600;font-display:swap;src:url(/writeup/plex-thai-600.woff2) format("woff2");unicode-range:U+0E01-0E5B,U+200C-200D,U+25CC}
:root{--text:#1a1a1a;--text2:#5f5f5f;--surface:#fff;--canvas:#f5f5f5;--muted:#f0f0f0;--border:#e5e5e5;--brand-ink:#c2410c}
*{box-sizing:border-box}
body{margin:0;background:var(--canvas);color:var(--text);font:15px/24px "Inter Variable","IBM Plex Sans Thai",ui-sans-serif,system-ui,sans-serif;font-feature-settings:"cv11","ss03";-webkit-font-smoothing:antialiased}
main{max-width:800px;margin:32px auto;padding:32px 40px 48px;background:var(--surface);border:1px solid var(--border);border-radius:8px}
nav{max-width:800px;margin:24px auto -16px;padding:0 4px;font-size:13px}
h1{font-size:24px;line-height:32px;font-weight:600;letter-spacing:-.01em;margin:0 0 24px}
h2{font-size:18px;line-height:24px;font-weight:600;margin:40px 0 12px;padding-top:24px;border-top:1px solid var(--border)}
h3{font-size:15px;line-height:20px;font-weight:600;margin:24px 0 8px}
p,ul,ol{margin:0 0 12px}li{margin:4px 0}
a{color:var(--text);text-decoration:underline;text-underline-offset:2px}a:hover{color:var(--brand-ink)}
:focus-visible{outline:2px solid var(--text);outline-offset:2px}
code{background:var(--muted);padding:1px 4px;border-radius:6px;font-size:13px}
pre{background:var(--muted);padding:12px;border-radius:6px;overflow:auto}
img{max-width:100%}
table{width:100%;border-collapse:collapse;font-size:13px;line-height:18px;margin:12px 0;font-variant-numeric:tabular-nums}
th{text-align:left;font-size:11px;line-height:14px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--text2);padding:8px 12px 8px 0;border-bottom:1px solid var(--border)}
td{vertical-align:top;padding:8px 12px 8px 0;border-bottom:1px solid var(--border)}
td:first-child{white-space:nowrap;color:var(--text2)}
@media(max-width:640px){main{margin:0;padding:24px 16px;border:0;border-radius:0}nav{margin:16px 16px 12px}td:first-child{white-space:normal}}
`.trim();

const page = (file, title, dir) => {
  const md = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · Plot study</title>
<style>${css}</style>
</head><body><nav><a href="/">← Plot study</a></nav><main>${marked.parse(md)}</main></body></html>`;
  const to = new URL(`../public/${dir}/`, import.meta.url);
  mkdirSync(to, { recursive: true });
  writeFileSync(new URL("index.html", to), html);
  console.log(`${file} -> public/${dir}/index.html`);
};
page("WRITEUP.md", "Write-up", "writeup");
page("METHOD.md", "Method and limits", "method");
