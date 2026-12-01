const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const viewerSource = fs.readFileSync(path.join(__dirname, "notebook-viewer.js"), "utf8");
const styleSource = fs.readFileSync(path.join(__dirname, "notebook-styles.js"), "utf8");

assert.match(
  viewerSource,
  /querySelectorAll\("\.noted-latex-diff-add, \.noted-latex-diff-del"\)/,
  "LaTeX diff navigation should flash the rendered changed fragments",
);
assert.match(
  styleSource,
  /\.tex-math-diff \.noted-latex-diff-add\.diff-nav-flash[\s\S]*\.tex-math-diff \.noted-latex-diff-del\.diff-nav-flash/,
  "Rendered LaTeX additions and deletions should have a visible navigation flash",
);

console.log("LaTeX diff navigation flash checks passed");
