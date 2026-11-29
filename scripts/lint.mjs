import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, "src");

const BUZZWORD_RE =
  /\b(AI Powered|Revolutionary|Next Generation|Seamless|Cutting Edge|Effortless)\b/i;
const OUTLINE_NONE_RE = /outline-none|outline:\s*(none|0)\b/;
const SECRET_LEAK_RE = /postgres(?:ql)?:\/\/[^/\s]+:[^@\s]+@/;

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, files);
    } else if (/\.(ts|tsx|css|mjs|js)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

const errors = [];
const srcFiles = walk(SRC_DIR);

for (const file of srcFiles) {
  const rel = path.relative(ROOT, file);
  const content = fs.readFileSync(file, "utf8");
  const lines = content.split(/\r?\n/);

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    if (line.includes("\u2014")) {
      errors.push(`${rel}:${lineNo} Disallowed em dash (R-02)`);
    }
    if (OUTLINE_NONE_RE.test(line)) {
      errors.push(`${rel}:${lineNo} Disallowed outline removal (R-32)`);
    }
    if (BUZZWORD_RE.test(line)) {
      errors.push(`${rel}:${lineNo} Disallowed AI marketing buzzword (R-16)`);
    }
    if (
      SECRET_LEAK_RE.test(line) &&
      !/postgresql:\/\/user:pass@host\/db/i.test(line)
    ) {
      errors.push(`${rel}:${lineNo} Hardcoded database credential detected`);
    }
  });

  if (file.endsWith(".tsx")) {
    const imgTags = content.match(/<img\b[\s\S]*?\/>/g) ?? [];
    for (const tag of imgTags) {
      if (!/\bwidth=/.test(tag) || !/\bheight=/.test(tag)) {
        errors.push(`${rel} <img> tag missing explicit width/height (R-40)`);
      }
    }
  }
}

if (errors.length > 0) {
  console.error("Static lint & Anti-Slop hygiene checks failed:\n");
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(
  `Static lint passed across ${srcFiles.length} source files (0 em dashes, 0 outline removals, 0 buzzwords, 0 credential leaks, 100% sized <img> tags).`
);
