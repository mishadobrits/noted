/**
 * CSS inlined into generated notebook HTML.
 * On desktop, note cards overlay the notebook beside each cell. A note whose
 * anchors span several cells can sit at their centroid. Narrow layouts keep
 * notes in normal flow below their cell.
 */
(function (root, factory) {
  var styles = factory();
  if (typeof module === "object" && module.exports) module.exports = styles;
  else root.NotebookViewerStyles = styles;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  return {
    css: `
:root {
  --bg: #f5f5f5;
  --surface: #ffffff;
  --ink: #1a1a1a;
  --muted: #5c5c5c;
  --border: #c8c8c8;
  --cell-border: #bfbfbf;
  --code-bg: #ffffff;
  --code-fg: #24292e;
  --code-border: #d0d0d0;
  --md-accent: #0b6e4f;
  --out-bg: #fafafa;
  --err-bg: #fdecea;
  --err-fg: #8a1f11;
  --prompt: #303f9f;
  --radius: 6px;
  --notes-rail-width: 17rem;
  --notes-horizontal-gap: 5.125rem;
  --range-brace-extra-gap: 0px;
  --notes-stack-gap: 0.75rem;
  /* Midpoint of the former 1.5px connector and 3px between-cell bar at 16px/rem. */
  --note-connector-thickness: 0.140625rem;
  --note-connector-selected-width: calc(var(--note-connector-thickness) * 1.6);
  --cell-range-brace-thickness: 3px;
  --cell-range-brace-selected-width: calc(var(--cell-range-brace-thickness) * 1.6);
  /* Widest In/Out/err in this notebook, set as --prompt-chars when the page is built. */
  --prompt-pad-left: 0.4rem;
  --prompt-chars: 6;
  --prompt-col: calc(var(--prompt-pad-left) + var(--prompt-chars) * 1ch);
  --prompt-gap: 0.5rem;
  --source-pad-x: 1rem;
  /* Cell width like c4ae8f7 (page max 96rem minus one notes rail + gap); notes still grow right */
  --page-max: 96rem;
  --cell-column-width: min(
    calc(var(--page-max) - var(--notes-rail-width) - var(--notes-horizontal-gap)),
    calc(100vw - 2.5rem - var(--notes-rail-width) - var(--notes-horizontal-gap))
  );
}
* { box-sizing: border-box; }
body {
  margin: 0;
  padding: 1.25rem 1rem 4rem;
  font-family: "Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif;
  font-size: 1.05rem;
  line-height: 1.55;
  color: var(--ink);
  text-align: left;
  background: var(--bg);
  overflow-x: auto;
}
.page {
  /* Grow with notes cascade; at least full viewport width */
  width: max-content;
  min-width: 100%;
  max-width: none;
  margin: 0;
  text-align: left;
}
.cells-stack {
  display: flex;
  flex-direction: column;
  /* Classic Jupyter / nbviewer: tight gap between cells (~5–8px) */
  gap: 0.4rem;
}
.cell-row {
  display: grid;
  /* minmax(0, …) matches c4ae8f7 fluid cell column; notes column is max-content (grows) */
  grid-template-columns: minmax(0, var(--cell-column-width)) max-content;
  gap: calc(var(--notes-horizontal-gap) + var(--range-brace-extra-gap));
  align-items: start;
  position: relative;
  width: max-content;
  min-width: 100%;
}
.notes-cascade {
  display: flex;
  flex-direction: row;
  flex-wrap: nowrap;
  gap: var(--notes-horizontal-gap);
  align-items: stretch;
  position: relative;
  width: max-content;
  min-width: var(--notes-rail-width);
  overflow: visible;
  box-sizing: border-box;
}
.cell-notes-rail {
  position: relative;
  width: var(--notes-rail-width);
  flex: 0 0 var(--notes-rail-width);
  min-height: 0;
  font-family: ui-sans-serif, system-ui, sans-serif;
  font-size: 0.82rem;
  line-height: 1.4;
}
.note-card {
  position: absolute;
  left: 0;
  width: 100%;
  z-index: 2;
  cursor: pointer;
}
.note-card .annotatable-note { cursor: text; }
.note-card-nested {
  /* nested cards sit in their own depth rail (same geometry as L1), not indented inside parent */
}
.annotatable-output { cursor: text; }
svg.cell-connectors {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  overflow: visible;
  z-index: 3;
}
.note-connector-group {
  transition: opacity 0.14s ease;
}
.note-connector-group:focus { outline: none; }
.note-connector-hit {
  fill: none;
  stroke: transparent;
  stroke-width: 24px;
  pointer-events: stroke;
  cursor: pointer;
}
.note-connector-line {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: opacity 0.14s ease, stroke-width 0.14s ease;
}
.note-connector-line {
  stroke-width: var(--note-connector-thickness);
  opacity: 0.85;
}
body.note-selection-active .note-connector-group:not(.is-selected) {
  opacity: 0.28;
}
.note-connector-group.is-selected .note-connector-line,
.note-connector-group:focus-visible .note-connector-line {
  stroke-width: var(--note-connector-selected-width);
  opacity: 0.85;
}
.note-connector-group.cell-range-brace .note-connector-line {
  stroke-width: var(--cell-range-brace-thickness);
  /* Boundary bars end flat; a round SVG cap overlaps them and creates a dark seam. */
  stroke-linecap: butt;
}
.note-connector-group.cell-range-brace.is-selected .note-connector-line,
.note-connector-group.cell-range-brace:focus-visible .note-connector-line {
  stroke-width: var(--cell-range-brace-selected-width);
}
mark.note-anchor-nav-flash {
  outline: 2px solid var(--md-accent);
  outline-offset: 2px;
}
header.doc-header {
  margin-bottom: 1.25rem;
}
header.doc-header .toolbar {
  padding-bottom: 0.75rem;
  border-bottom: 2px solid var(--border);
}
header.doc-header h1 {
  margin: 0;
  font-size: 1.35rem;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.3;
  min-width: 0;
  overflow-wrap: anywhere;
}
header.doc-header .meta {
  color: var(--muted);
  font-size: 0.9rem;
  font-family: ui-sans-serif, system-ui, sans-serif;
}
.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem 1rem;
  align-items: center;
  justify-content: space-between;
  width: var(--cell-column-width);
  max-width: 100%;
  margin: 0;
  font-family: ui-sans-serif, system-ui, sans-serif;
  font-size: 0.85rem;
}
.toolbar-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
  margin-left: auto;
}
.toolbar-bottom {
  margin-top: 1.75rem;
  justify-content: flex-end;
}
.toolbar button, .modal button, .note-card-actions button, .sel-bar button {
  font: inherit;
  cursor: pointer;
  border: 1px solid var(--border);
  background: #fff;
  border-radius: var(--radius);
  padding: 0.35rem 0.7rem;
  color: var(--ink);
}
.toolbar button:hover, .modal button:hover, .note-card-actions button:hover, .sel-bar button:hover {
  background: #f0f0f0;
}
.toolbar button.primary {
  background: #1a1a1a;
  color: #fff;
  border-color: #1a1a1a;
}
.modal button.danger {
  background: #fff;
  color: #8a1f11;
  border-color: #e0a8a0;
}
.modal button.danger:hover { background: #fdecea; }
.toolbar .hint { color: var(--muted); margin-left: 0.25rem; }
.note-nav {
  position: fixed;
  right: 0.85rem;
  bottom: 0.85rem;
  z-index: 45;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  font-family: ui-sans-serif, system-ui, sans-serif;
  font-size: 0.78rem;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 0.35rem;
  box-shadow: 0 4px 16px rgba(0,0,0,0.12);
  max-width: calc(100vw - 1.7rem);
}
.note-nav button {
  font: inherit;
  cursor: pointer;
  border: 1px solid var(--border);
  background: #fff;
  border-radius: var(--radius);
  padding: 0.35rem 0.6rem;
  color: var(--ink);
  text-align: left;
  white-space: nowrap;
}
.note-nav button:hover:not(:disabled) { background: #f0f0f0; }
.note-nav button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.note-nav .note-nav-count {
  font-variant-numeric: tabular-nums;
  font-weight: 650;
  min-width: 1.25em;
  display: inline-block;
  text-align: center;
}
.note-card.note-nav-flash {
  outline: 2px solid var(--md-accent);
  outline-offset: 2px;
}
@media (max-width: 640px) {
  .note-nav {
    right: 0.5rem;
    bottom: 0.5rem;
    left: 0.5rem;
    max-width: none;
  }
  .note-nav button { white-space: normal; }
}
.cell {
  position: relative;
  margin: 0;
  width: 100%;
  min-width: 0;
  background: var(--surface);
  border: 1px solid var(--cell-border);
  border-radius: var(--radius);
}
.cell.note-range-selected::after {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 6;
  pointer-events: none;
  border-radius: inherit;
  background: color-mix(in srgb, var(--selected-note-color, #ffe566) 8%, transparent);
}
.cell-body { padding: 0.55rem 0.65rem 0.65rem; min-width: 0; }
/* Leave room under a collapsed button so its rounded corners stay visible. */
.cell-body:has(> .outputs > .output-collapse.is-tall:not(.is-open)),
.cell-body:has(> .output-collapse.is-tall:not(.is-open)) {
  padding-bottom: 0.45rem;
}
/* Drop the inset before In/Out so the code column picks up that width. */
.cell-code .cell-body,
.cell-synthetic-output .cell-body { padding-left: 0; }
/* White markdown cell stays full width; its text lines up with the code.
   Prompt font here so 1ch in --prompt-col matches the In/Out labels. */
.cell-md .cell-body {
  font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font-size: 0.8rem;
  padding: 5px 0 5px calc(var(--prompt-col) + var(--prompt-gap) + var(--source-pad-x));
}
.tex-math { white-space: pre-wrap; }
/* Inline vs display after KaTeX auto-render */
.md-rendered .tex-math > .katex { display: inline; }
.md-rendered .tex-math > .katex-display,
.note-card-body .tex-math > .katex-display {
  display: block;
  margin: 0.75em 0;
  text-align: center;
}

/* Markdown cells follow JupyterLab rendered HTML. Note cards stay compact. */
.cell-md .md-rendered {
  color: rgba(0, 0, 0, 0.87);
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol";
  font-size: 14px;
  line-height: 1.6;
  padding-right: 20px;
}
.cell-md .md-rendered em { font-style: italic; }
.cell-md .md-rendered strong { font-weight: bold; }
.cell-md .md-rendered u { text-decoration: underline; }
.cell-md .md-rendered a:link { color: #0d47a1; text-decoration: none; }
.cell-md .md-rendered a:hover { text-decoration: underline; }
.cell-md .md-rendered a:visited { color: #7b1fa2; text-decoration: none; }
.cell-md .md-rendered h1,
.cell-md .md-rendered h2,
.cell-md .md-rendered h3,
.cell-md .md-rendered h4,
.cell-md .md-rendered h5,
.cell-md .md-rendered h6 {
  color: inherit;
  font-weight: 500;
  font-style: normal;
  line-height: 1;
  margin: 1.2em 0 0.8em;
}
.cell-md .md-rendered h1 { font-size: 2.0736em; }
.cell-md .md-rendered h2 { font-size: 1.728em; }
.cell-md .md-rendered h3 { font-size: 1.44em; }
.cell-md .md-rendered h4 { font-size: 1.2em; }
.cell-md .md-rendered h5 { font-size: 1em; }
.cell-md .md-rendered h6 { font-size: 0.83333em; }
.cell-md .md-rendered :is(h1, h2, h3, h4, h5, h6):first-child { margin-top: 0.6em; }
.cell-md .md-rendered :is(h1, h2, h3, h4, h5, h6):last-child { margin-bottom: 0.4em; }
.cell-md .md-rendered :is(h1, h2, h3, h4, h5, h6) em,
.cell-md .md-rendered :is(h1, h2, h3, h4, h5, h6) i,
.note-card-body.md-note :is(h1, h2, h3, h4, h5, h6) em,
.note-card-body.md-note :is(h1, h2, h3, h4, h5, h6) i {
  font-style: italic;
  font-weight: inherit;
}
.cell-md .md-rendered p { text-align: left; margin: 0 0 1em; }
.cell-md .md-rendered ul,
.cell-md .md-rendered ol { padding-left: 2em; margin: 0 0 1em; }
.cell-md .md-rendered ul { list-style: disc; }
.cell-md .md-rendered ul ul { list-style: square; }
.cell-md .md-rendered ul ul ul { list-style: circle; }
.cell-md .md-rendered ol { list-style: decimal; }
.cell-md .md-rendered ol ol { list-style: upper-alpha; }
.cell-md .md-rendered ol ol ol { list-style: lower-alpha; }
.cell-md .md-rendered ol ol ol ol { list-style: lower-roman; }
.cell-md .md-rendered ul ul,
.cell-md .md-rendered ul ol,
.cell-md .md-rendered ol ul,
.cell-md .md-rendered ol ol { margin-bottom: 0; }
.cell-md .md-rendered hr {
  border: 0;
  height: 1px;
  background: #bdbdbd;
  margin: 1em 0;
}
.cell-md .md-rendered > pre { margin: 1.5em 2em; }
.cell-md .md-rendered pre,
.cell-md .md-rendered code {
  border: 0;
  background: #fff;
  color: rgba(0, 0, 0, 0.87);
  font-family: Menlo, Consolas, "DejaVu Sans Mono", monospace;
  font-size: inherit;
  line-height: 1.3077;
  padding: 0;
  white-space: pre-wrap;
}
.cell-md .md-rendered :not(pre) > code {
  background: #eee;
  padding: 1px 5px;
  border-radius: 2px;
}
.cell-md .md-rendered pre code {
  background: none;
  padding: 0;
  color: inherit;
  white-space: inherit;
  display: block;
}
.cell-md .md-rendered table {
  border-collapse: collapse;
  border-spacing: 0;
  border: none;
  color: rgba(0, 0, 0, 0.87);
  font-size: 13px;
  table-layout: fixed;
  margin: 0 auto 1em;
}
.cell-md .md-rendered thead {
  border-bottom: 1px solid #bdbdbd;
  vertical-align: bottom;
}
.cell-md .md-rendered td,
.cell-md .md-rendered th,
.cell-md .md-rendered tr {
  vertical-align: middle;
  padding: 0.5em;
  line-height: normal;
  white-space: normal;
  max-width: none;
  border: none;
}
.cell-md .md-rendered th { font-weight: bold; }
.cell-md .md-rendered tbody tr:nth-child(odd) { background: #fff; }
.cell-md .md-rendered tbody tr:nth-child(even) { background: #f5f5f5; }
.cell-md .md-rendered tbody tr:hover { background: #e1f5fe; }
.cell-md .md-rendered blockquote {
  margin: 1em 2em;
  padding: 0 1em;
  border-left: 5px solid #e0e0e0;
}
.cell-md .md-rendered img { max-width: 100%; height: auto; }
.cell-md .md-rendered > img { display: block; margin: 0 0 1em; }
.cell-md .md-rendered input[type="checkbox"] {
  margin: 0 0.35em 0 0;
  vertical-align: middle;
}
.cell-md .md-rendered > *:last-child { margin-bottom: 0.5em; }
.note-card-body.md-note table {
  border-collapse: collapse;
  border-spacing: 0;
  margin: 0.6em 0;
  border: none;
}
.note-card-body.md-note thead {
  border-bottom: 1px solid var(--border);
  vertical-align: bottom;
}
.note-card-body.md-note th,
.note-card-body.md-note td {
  padding: 0.4em 0.6em;
  border: none;
  vertical-align: middle;
}
.note-card-body.md-note th { font-weight: 700; }
.note-card-body.md-note tbody tr:nth-child(odd) { background: #f6f7f9; }
.note-card-body.md-note blockquote {
  margin: 0.6em 0 0.6em 0.15em;
  padding: 0 0.8em;
  border-left: 4px solid var(--border);
}
.note-card-body.md-note input[type="checkbox"] {
  margin: 0 0.35em 0 0;
  vertical-align: middle;
}
.md-rendered.annotatable {
  cursor: text;
}
.cell-code .input-row {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: var(--prompt-gap);
  align-items: start;
}
.prompt {
  font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font-size: 0.8rem;
  color: var(--prompt);
  padding: 0.85rem 0 0 var(--prompt-pad-left);
  min-width: var(--prompt-col);
  text-align: left;
  white-space: nowrap;
  user-select: none;
}
.prompt.in { color: #303f9f; }
.prompt.out { color: #a05a2c; }
.prompt.in,
.prompt.out { text-align: right; }
.prompt.err { color: var(--err-fg); }
pre.source {
  margin: 0;
  padding: 0.85rem var(--source-pad-x);
  background: var(--code-bg);
  color: var(--code-fg);
  border: 1px solid var(--code-border);
  border-radius: var(--radius);
  overflow-x: auto;
  font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font-size: 0.86rem;
  line-height: 1.45;
  white-space: pre;
  tab-size: 4;
}
pre.source code {
  display: block;
  font-family: inherit;
  font-size: inherit;
  line-height: inherit;
  color: inherit;
  background: none;
  padding: 0;
  white-space: pre;
  tab-size: 4;
}
.tok-kw { color: #d73a49; font-weight: 600; }
.tok-str { color: #032f62; }
.tok-comment { color: #6a737d; font-style: italic; }
.tok-num { color: #005cc5; }
mark.note-hl {
  color: inherit;
  /* No vertical padding — it inflates line boxes and desyncs diff run stripes */
  padding: 0;
  border-radius: 2px;
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
  cursor: pointer;
}
/* The contained range keeps the ordinary text-height box. Its containing
   range paints a taller band without inflating the line or moving diff rails.
   These rules live in the always-loaded note stylesheet because note anchors
   can intersect even when the notebook has no diff metadata. */
mark.note-hl.note-overlap-muted{background:transparent!important}
mark.note-hl.note-overlap-muted::before{display:none}
mark.note-diff-container{position:relative;z-index:0;-webkit-box-decoration-break:clone;box-decoration-break:clone}
mark.note-hl.note-diff-container,
mark.diff-inline.note-diff-container{background-color:transparent!important}
mark.note-diff-container::before{content:"";position:absolute;z-index:0;top:50%;right:0;bottom:auto;left:0;height:calc(1em + var(--note-overlap-expand,.18em) + var(--note-overlap-expand,.18em));transform:translateY(-50%);border-radius:2px;pointer-events:none}
mark.note-hl.note-diff-container::before{background:var(--note-highlight)}
mark.diff-inline.note-diff-container::before{background:var(--diff-highlight)}
mark.note-hl.note-overlap-muted.note-diff-container::before{display:block}
/* Adjacent fragments can snap to different device pixels at fractional text
   widths. Overlap only their internal paint edges enough to hide that seam. */
mark.note-diff-container.note-overlap-open-left::before{left:-.04em}
mark.note-diff-container.note-overlap-open-right::before{right:-.04em}
mark.note-diff-pad-left::before{left:-.16em}
mark.note-diff-pad-right::before{right:-.16em}
/* Each inner mark is painted above its larger containing band. Intersection
   rectangles and internal fragment edges stay square; only truly exposed
   anchor ends retain the ordinary rounded corners. */
mark.note-diff-container > mark{position:relative;z-index:1}
.note-overlap-content{position:relative;z-index:2}
mark.note-overlap-intermediate,
mark.note-overlap-intermediate::before{border-radius:0}
mark.note-overlap-open-left,
mark.note-overlap-open-left::before{border-top-left-radius:0;border-bottom-left-radius:0}
mark.note-overlap-open-right,
mark.note-overlap-open-right::before{border-top-right-radius:0;border-bottom-right-radius:0}
mark.note-overlap-exposed-left::before{border-top-left-radius:2px;border-bottom-left-radius:2px}
mark.note-overlap-exposed-right::before{border-top-right-radius:2px;border-bottom-right-radius:2px}
/* KaTeX is rendered before formula notes are wrapped. Make that wrapper own
   the complete formula box so fractions, matrices, and other tall math receive
   highlight color across their full height instead of a text-height stripe. */
.tex-math > mark.note-hl {
  display: inline-block;
  vertical-align: middle;
  max-width: 100%;
}
.tex-math > mark.note-hl.note-hl-math-display {
  display: block;
  width: fit-content;
  max-width: 100%;
  margin-left: auto;
  margin-right: auto;
}
.md-rendered .tex-math > mark.note-hl > .katex-display,
.note-card-body .tex-math > mark.note-hl > .katex-display {
  display: block;
  margin: 0.75em 0;
  text-align: center;
}
.outputs { margin-top: 0.45rem; }
.output-row {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: var(--prompt-gap);
  align-items: start;
  margin-top: 0.35rem;
}
.output-body {
  background: var(--out-bg);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 0.7rem 0.9rem;
  overflow-x: auto;
  font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font-size: 0.86rem;
  white-space: pre-wrap;
  word-break: break-word;
}
.output-body.html-out {
  /* JupyterLab .jp-RenderedHTMLCommon: proportional text, not the stream font. */
  font-family: system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif;
  font-size: 14px;
  line-height: 1.6;
  color: rgba(0, 0, 0, 0.87);
  white-space: normal;
  word-break: normal;
  background: var(--surface);
}
/* Same table rules as JupyterLab rendermime. Non-markdown HTML is right-aligned.
   Pandas ships the index rules in a <style> block; the sanitizer drops it. */
.output-body.html-out table {
  border-collapse: collapse;
  border-spacing: 0;
  border: none;
  color: rgba(0, 0, 0, 0.87);
  font-size: 13px;
  table-layout: fixed;
  margin: 0 auto 1em;
}
.output-body.html-out thead {
  border-bottom: 1px solid #bdbdbd;
  vertical-align: bottom;
}
.output-body.html-out td,
.output-body.html-out th,
.output-body.html-out tr {
  vertical-align: middle;
  padding: 0.5em;
  line-height: normal;
  white-space: normal;
  word-break: normal;
  max-width: none;
  border: none;
  text-align: right;
}
.output-body.html-out th { font-weight: bold; }
.output-body.html-out tbody tr:nth-child(odd) { background: #fff; }
.output-body.html-out tbody tr:nth-child(even) { background: #f5f5f5; }
.output-body.html-out tbody tr:hover { background: #e1f5fe; }
.output-body.html-out .dataframe tbody tr th { vertical-align: top; }
.output-body.html-out .dataframe tbody tr th:only-of-type { vertical-align: middle; }
.output-body.html-out .dataframe thead th { text-align: right; }
.output-body.html-out p { text-align: left; margin: 0 0 1em; }
.output-body.html-out > *:last-child { margin-bottom: 0.5em; }
.output-body.stderr, .output-body.error {
  background: var(--err-bg); color: var(--err-fg); border-color: #f0c2bc;
}
.output-body img { max-width: 100%; height: auto; display: block; }
.output-collapse { position: relative; }
.output-collapse-body { display: flow-root; }
/* Clip the hidden text inside the body so the rounded button can sit on the
   cell border without being cut off. scrollHeight still reports the full height. */
.output-collapse.is-tall:not(.is-open) { overflow: visible; }
/* Same prompt column and font as the code row, so 1ch matches and both
   the show and hide buttons line up with the code block. */
.cell-code .output-collapse.is-tall,
.cell-synthetic-output .output-collapse.is-tall {
  display: grid;
  grid-template-columns: var(--prompt-col) minmax(0, 1fr);
  column-gap: var(--prompt-gap);
  font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font-size: 0.8rem;
}
.output-collapse.is-tall.is-open > .output-collapse-body {
  grid-column: 1 / -1;
  grid-row: 2;
}
.output-collapse.is-tall:not(.is-open) > .output-collapse-body {
  position: absolute;
  left: 0;
  width: 100%;
  height: 0;
  overflow: hidden;
  visibility: hidden;
  pointer-events: none;
}
.output-collapse-toggle {
  display: none;
  box-sizing: border-box;
  width: 100%;
  margin: 0;
  cursor: pointer;
  font-family: ui-sans-serif, system-ui, sans-serif;
  font-size: 0.85rem;
  color: var(--muted);
  text-align: left;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  padding: 0.35rem 0.6rem;
}
.output-collapse.is-tall > .output-collapse-toggle {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  grid-column: 2;
  grid-row: 1;
  width: 100%;
}
.output-collapse-toggle::before {
  content: "";
  flex: 0 0 auto;
  width: 0;
  height: 0;
  border-left: 0.34em solid transparent;
  border-right: 0.34em solid transparent;
}
/* Down while the output is hidden (show it); up while it is open (hide it). */
.output-collapse.is-tall:not(.is-open) > .output-collapse-toggle::before {
  border-top: 0.42em solid currentColor;
}
.output-collapse.is-tall.is-open > .output-collapse-toggle::before {
  border-bottom: 0.42em solid currentColor;
}
.output-collapse.is-tall.is-open > .output-collapse-toggle { margin-bottom: 0.35rem; }
.output-collapse-toggle:hover { background: #f3f3f3; }
.note-card {
  background: #fff;
  border: 1px solid var(--border);
  border-left: 4px solid #888;
  border-radius: var(--radius);
  padding: 0.45rem 0.55rem;
  margin-bottom: 0.55rem;
  color: var(--ink);
}
.note-card:last-child { margin-bottom: 0; }
.note-card-header {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 1.7rem;
  font-family: ui-sans-serif, system-ui, sans-serif;
  font-size: 0.78rem;
  font-weight: 650;
  letter-spacing: 0.01em;
  line-height: 1.3;
  color: var(--ink);
  margin: -0.45rem -0.55rem 0.35rem;
  padding: 0.35rem 0.55rem 0.32rem;
  border: none;
  background: var(--note-color, transparent);
  /* square on the left so header meets the accent bar with no white gap */
  border-radius: 0 var(--radius) 0 0;
}
.note-card-header.md-note { line-height: 1.35; }
.note-card-header.md-note .note-card-title { min-width: 0; flex: 1 1 auto; }
.note-card-header.md-note .note-card-title > :first-child { margin-top: 0; }
.note-card-header.md-note .note-card-title > :last-child { margin-bottom: 0; }
.note-card-header.md-note p { margin: 0.25em 0; }
.note-card-header.md-note ul, .note-card-header.md-note ol { margin: 0.25em 0 0.25em 1.15em; padding: 0; }
.note-card-header.md-note h1, .note-card-header.md-note h2, .note-card-header.md-note h3,
.note-card-header.md-note h4, .note-card-header.md-note h5, .note-card-header.md-note h6 {
  margin: 0.25em 0 0.15em;
  color: inherit;
  font-size: 1em;
  line-height: 1.25;
}
.note-card-title {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}
.note-card-title-row-empty {
  display: flex;
  justify-content: flex-end;
  min-height: 1.55rem;
  margin: -0.25rem -0.3rem 0.1rem 0;
}
.note-card-body {
  white-space: normal;
  word-break: break-word;
  font-size: 0.92em;
  line-height: 1.45;
}
.note-card-body.md-note > *:first-child { margin-top: 0; }
.note-card-body.md-note > *:last-child { margin-bottom: 0; }
.note-card-body.md-note p { margin: 0.35em 0; }
.note-card-body.md-note ul, .note-card-body.md-note ol { margin: 0.35em 0 0.35em 1.2em; padding: 0; }
.note-card-body.md-note li > p:first-child { margin-top: 0; }
.note-card-body.md-note li > p:last-child { margin-bottom: 0; }
.note-card-body.md-note li > ul, .note-card-body.md-note li > ol { margin-top: 0.2em; margin-bottom: 0.2em; }
.note-card-body.md-note h1, .note-card-body.md-note h2, .note-card-body.md-note h3,
.note-card-body.md-note h4, .note-card-body.md-note h5, .note-card-body.md-note h6 {
  /* Comment markdown headings stay compact — distinct from cell .cell-md headings */
  color: inherit;
  font-weight: 650;
  line-height: 1.25;
  margin: 0.45em 0 0.25em;
  border: none;
  padding: 0;
  font-style: normal;
}
.note-card-body.md-note h1 { font-size: 1.15em; }
.note-card-body.md-note h2 { font-size: 1.08em; }
.note-card-body.md-note h3 { font-size: 1.02em; }
.note-card-body.md-note h4, .note-card-body.md-note h5, .note-card-body.md-note h6 { font-size: 1em; }
.note-card-body.md-note code {
  font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font-size: 0.88em;
  background: #f0f0f0;
  padding: 0.1em 0.3em;
  border-radius: 3px;
}
.note-card-body.md-note a { color: var(--md-accent); }
.note-card-actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 0.18rem;
  margin-left: auto;
}
.note-card-actions button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.08rem;
  width: 1.65rem;
  height: 1.55rem;
  padding: 0;
  border-color: rgba(0,0,0,0.2);
  background: rgba(255,255,255,0.72);
}
.note-card-actions button[data-copy-note="anchors"] { width: 2.4rem; }
.note-card-actions button:hover { background: #fff; }
.note-action-icon {
  width: 0.88rem;
  height: 0.88rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.note-action-icon-anchor {
  width: 0.78rem;
  height: 0.78rem;
}
.note-clipboard-status {
  position: fixed;
  left: 50%;
  bottom: 1.25rem;
  z-index: 120;
  max-width: min(32rem, calc(100vw - 2rem));
  transform: translate(-50%, 0.75rem);
  border-radius: var(--radius);
  padding: 0.55rem 0.8rem;
  background: #1a1a1a;
  color: #fff;
  font: 0.82rem/1.35 ui-sans-serif, system-ui, sans-serif;
  box-shadow: 0 4px 18px rgba(0,0,0,0.24);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.12s ease, transform 0.12s ease;
}
.note-clipboard-status[data-kind="error"] { background: #8a1f11; }
.note-clipboard-status.open { opacity: 1; transform: translate(-50%, 0); }
.sel-bar {
  display: none;
  position: fixed;
  z-index: 50;
  background: #1a1a1a;
  color: #fff;
  padding: 0.4rem 0.55rem;
  border-radius: var(--radius);
  font-family: ui-sans-serif, system-ui, sans-serif;
  font-size: 0.8rem;
  box-shadow: 0 4px 16px rgba(0,0,0,0.2);
  gap: 0.35rem;
  align-items: flex-start;
  flex-wrap: wrap;
  max-width: min(42rem, calc(100vw - 1.5rem));
}
.sel-bar.open { display: flex; }
body[data-allow-notes="false"] .sel-bar:not(.file-context-menu),
body[data-allow-notes="false"] #note-modal,
body[data-allow-notes="false"] #placement-modal,
body[data-allow-notes="false"] #attach-pick-banner {
  display: none !important;
}
.sel-bar-count {
  flex: 1 0 100%;
  font-size: 0.72rem;
  opacity: 0.8;
}
.sel-bar-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  align-items: flex-start;
}
.sel-bar-actions[hidden] { display: none !important; }
.sel-bar-multi-hint {
  margin: 0;
  padding: 0.2rem 0.15rem;
  line-height: 1.35;
}
.sel-bar-multi-hint[hidden] { display: none !important; }
.sel-bar button { background: #fff; white-space: nowrap; }
.sel-action {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  min-width: 0;
}
.sel-action > .sel-more {
  display: none;
  margin-top: 0.28rem;
  padding: 0.08rem 0.45rem;
  line-height: 1.1;
  letter-spacing: 0.12em;
  text-align: center;
}
.sel-action:hover > .sel-more,
.sel-action:focus-within > .sel-more {
  display: block;
}
.sel-bar.context-anchor-menu .sel-action > .sel-more { display: none !important; }
.file-context-actions {
  display: none;
  flex: 0 1 auto;
  width: max-content;
  min-width: 0;
  max-width: calc(100vw - 3rem);
}
.sel-bar.file-context-menu.open {
  display: grid;
  grid-template-columns: minmax(0, max-content);
  width: max-content;
}
.sel-bar.file-context-menu .file-context-actions { display: grid; gap: 0.4rem; }
.file-context-separator { height: 1px; background: rgba(255,255,255,0.24); }
.file-context-edit { justify-self: start; }
.file-context-table {
  display: grid;
  grid-template-columns: repeat(5, max-content);
  align-items: center;
  gap: 0.35rem 0.45rem;
  max-width: 100%;
  overflow-x: auto;
}
.file-context-row {
  display: contents;
}
.file-context-kind { font-size: 0.72rem; opacity: 0.76; }
.file-context-cell {
  display: flex;
  justify-content: center;
  gap: 0.35rem;
  min-width: 0;
}
.file-context-cell > button {
  flex: 0 0 auto;
  min-width: 0;
  padding-left: 0.5rem;
  padding-right: 0.5rem;
}
.file-settings-help,
.notes-import-modal p { color: var(--muted); margin: 0.35rem 0 0.75rem; }
.file-settings-modal { width: min(32rem, 92vw); max-height: 88vh; overflow: auto; }
.file-settings-list { display: grid; gap: 0.2rem; }
.file-settings-row {
  display: flex !important;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  margin: 0 !important;
  min-height: 2rem;
  color: var(--ink) !important;
  font-size: 0.85rem !important;
}
.file-settings-row > input[type="checkbox"] { width: 1rem; height: 1rem; }
.file-settings-row > span:last-child { display: inline-flex; align-items: center; gap: 0.35rem; }
.file-settings-row input[type="number"] { width: 6rem !important; }
.file-settings-row select { min-width: 12rem; }
.file-settings-nested {
  display: grid;
  gap: 0.35rem;
  margin-top: 0.65rem;
  padding: 0.7rem;
  border: 1px solid var(--border);
  border-radius: 0.55rem;
  background: var(--surface);
}
.file-settings-nested-editor {
  display: grid;
  gap: 0.2rem;
  margin-top: 0.25rem;
  padding-left: 0.65rem;
  border-left: 2px solid var(--border);
}
@media (max-width: 640px) {
  .file-context-table { gap: 0.3rem; }
}
/* Marker in the gap between consecutive source lines (must be <mark.note-hl>
   so layoutNoteCards / connectors find it like substring highlights).
   Absolutely positioned — must not expand cell line spacing. */
.between-lines-mark {
  display: block;
  width: 100%;
  height: 3px;
  margin: 0;
  padding: 0;
  border: none;
  border-radius: 1px;
  position: absolute;
  left: 0;
  right: 0;
  pointer-events: auto;
  z-index: 4;
  background-color: var(--between-color, #ffe566) !important;
  box-shadow: 0 0 0 1px rgba(0,0,0,0.08);
  line-height: 0;
  font-size: 0;
  overflow: visible;
  box-sizing: border-box;
}
/* Same bar as between-lines. Each one adds twice its height to the gap between cell rows. The bar uses one height; the other height is split equally above and below the bar. */
.between-cells-mark {
  z-index: 5;
  opacity: var(--between-cell-opacity, 1);
  transition: filter 0.14s ease, opacity 0.14s ease;
}
body.note-selection-active .between-cells-mark:not(.is-selected) {
  filter: opacity(0.28);
}
.between-cells-mark.cell-range-boundary {
  border-radius: 0;
  box-shadow: none;
  /* The complete range outline is drawn by one SVG path; this remains a hit target. */
  background-color: transparent !important;
}
.between-cells-mark.cell-range-boundary::before {
  content: none;
}
.modal-backdrop {
  display: none;
  position: fixed; inset: 0;
  background: rgba(0,0,0,0.35);
  z-index: 60;
  align-items: center;
  justify-content: center;
}
.modal-backdrop.open { display: flex; }
.modal {
  background: #fff;
  border-radius: var(--radius);
  padding: 1rem 1.15rem;
  width: min(24rem, 92vw);
  font-family: ui-sans-serif, system-ui, sans-serif;
  font-size: 0.9rem;
  box-shadow: 0 8px 32px rgba(0,0,0,0.2);
}
.modal h2 { margin: 0 0 0.75rem; font-size: 1.05rem; }
.modal label { display: block; margin: 0.5rem 0 0.2rem; color: var(--muted); font-size: 0.8rem; }
.modal input[type="text"], .modal input[type="number"], .modal input[type="color"], .modal textarea, .modal select {
  width: 100%;
  font: inherit;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 0.4rem 0.5rem;
}
.modal textarea { min-height: 4rem; resize: vertical; }
#note-modal .modal {
  width: min(68rem, calc(100vw - 2rem));
  max-height: calc(100vh - 2rem);
  overflow-y: auto;
}
.note-editor { margin-top: 0.65rem; }
.note-editor-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.35rem;
}
.note-editor-toolbar-label {
  color: var(--muted);
  font-size: 0.8rem;
}
.note-editor-mode-switch {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
}
.note-editor-mode-switch button {
  border: 0;
  border-right: 1px solid var(--border);
  border-radius: 0;
  padding: 0.3rem 0.65rem;
  background: #fff;
  font-size: 0.78rem;
}
.note-editor-mode-switch button:last-child { border-right: 0; }
.note-editor-mode-switch button[aria-pressed="true"] {
  background: #2f3742;
  color: #fff;
}
.note-editor-mode-switch button:focus-visible {
  position: relative;
  z-index: 1;
  outline: 2px solid #6b46c1;
  outline-offset: -2px;
}
.note-editor-panes {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 0.75rem;
}
.note-editor-pane { min-width: 0; }
.note-editor-pane > label,
.note-editor-pane-label {
  display: block;
  margin: 0 0 0.2rem;
  color: var(--muted);
  font-size: 0.8rem;
}
.modal .note-editor-source-pane textarea {
  display: block;
  min-height: 12rem;
  height: clamp(12rem, 38vh, 24rem);
  line-height: 1.45;
}
.note-comment-preview {
  min-height: 12rem;
  height: clamp(12rem, 38vh, 24rem);
  overflow: auto;
  padding: 0.4rem 0.5rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: #fff;
}
.note-comment-preview-empty {
  margin: 0;
  color: var(--muted);
  font-style: italic;
}
.note-editor[data-mode="source"] .note-editor-panes,
.note-editor[data-mode="preview"] .note-editor-panes {
  grid-template-columns: minmax(0, 1fr);
}
.modal .row { display: flex; gap: 0.5rem; align-items: center; }
.note-classification-fields {
  display: block;
}
.note-classification-cascade {
  position: relative;
}
.note-classification-trigger {
  display: flex;
  width: 100%;
  min-height: 2.15rem;
  align-items: center;
  justify-content: space-between;
  gap: 0.7rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 0.4rem 0.55rem;
  color: var(--ink);
  background: #fff;
  font: inherit;
  text-align: left;
}
.note-classification-trigger:hover, .note-classification-trigger:focus-visible,
.note-classification-trigger[aria-expanded="true"] {
  border-color: #7aa7c7;
  background: #f7fbfe;
}
.note-classification-trigger-arrow {
  flex: 0 0 auto;
  width: 0;
  height: 0;
  border-left: 0.28rem solid transparent;
  border-right: 0.28rem solid transparent;
  border-top: 0.38rem solid currentColor;
}
.note-classification-menu-stack {
  position: absolute;
  z-index: 80;
  top: calc(100% + 0.25rem);
  left: 0;
  display: flex;
  align-items: flex-start;
  gap: 0.3rem;
}
.note-classification-menu-stack[hidden], .note-classification-menu[hidden] { display: none !important; }
.note-classification-menu {
  width: min(16rem, 42vw);
  max-height: min(22rem, 55vh);
  overflow: auto;
  border: 1px solid #aeb8c2;
  border-radius: 0.45rem;
  padding: 0.25rem;
  background: #fff;
  box-shadow: 0 0.55rem 1.4rem rgba(20, 34, 48, 0.22);
}
.note-classification-secondary-menu { width: min(22rem, 48vw); }
.note-classification-menu-item {
  position: relative;
  display: flex;
  width: 100%;
  min-height: 2rem;
  align-items: center;
  border: 0;
  border-radius: 0.3rem;
  padding: 0.38rem 1.55rem 0.38rem 0.55rem;
  color: var(--ink);
  background: transparent;
  font: inherit;
  text-align: left;
}
.modal .note-classification-menu-item {
  border: 0;
  box-shadow: none;
  background: transparent;
}
.note-classification-menu-item:hover, .note-classification-menu-item:focus-visible,
.note-classification-menu-item.is-active {
  outline: 0;
  background: #e8f2f9;
}
.note-classification-menu-item[disabled] { color: var(--muted); opacity: 0.62; }
.note-classification-menu-item.has-submenu::after {
  content: "›";
  position: absolute;
  right: 0.55rem;
  font-size: 1.15rem;
  line-height: 1;
}
.note-classification-native, .note-classification-native-field { display: none !important; }
.note-classification-trigger-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.note-classification-menu-item-text { overflow-wrap: anywhere; }
.note-classification-field { min-width: 0; }
.note-classification-field[hidden] { display: none !important; }
@media (max-width: 620px) {
  .note-classification-menu-stack { width: 100%; }
  .note-classification-menu { width: min(13rem, 45vw); }
  .note-classification-secondary-menu { width: min(16rem, 50vw); }
}
.note-individual-fields {
  display: grid;
  grid-template-columns: minmax(8rem, 0.9fr) minmax(10rem, 1.4fr);
  gap: 0.5rem;
  align-items: end;
}
.note-individual-fields[hidden] { display: none !important; }
.note-individual-fields:not(.has-groups) { grid-template-columns: 1fr; }
.note-individual-fields:not(.has-groups) #note-individual-group-field { display: none; }
.note-individual-title-only { grid-template-columns: 1fr; }
.note-individual-field { min-width: 0; }
.modal .actions { margin-top: 0.9rem; display: flex; gap: 0.5rem; justify-content: flex-end; flex-wrap: wrap; }
.modal .shortcut-hint {
  margin-top: 0.45rem;
  font-size: 0.72rem;
  color: var(--muted);
  line-height: 1.35;
}
.note-anchors-panel { margin-top: 0.65rem; }
.note-anchors-panel[hidden] { display: none !important; }
.note-anchors-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.note-anchors-heading button {
  flex: 0 0 auto;
  font-size: 0.75rem;
  padding: 0.2rem 0.45rem;
}
.note-anchors-list {
  list-style: none;
  margin: 0.35rem 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  max-height: 10rem;
  overflow: auto;
}
.note-anchors-list li {
  display: flex;
  gap: 0.5rem;
  align-items: flex-start;
  justify-content: space-between;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 0.4rem 0.5rem;
  background: #fafafa;
  font-size: 0.8rem;
}
.note-anchors-list li.focus-anchor {
  border-color: #1a1a1a;
  background: #fff;
}
.note-anchors-list .anchor-meta {
  min-width: 0;
  flex: 1;
  word-break: break-word;
  white-space: pre-wrap;
  font-family: ui-monospace, Menlo, Consolas, monospace;
}
.note-anchors-list .anchor-kind {
  display: block;
  font-family: ui-sans-serif, system-ui, sans-serif;
  color: var(--muted);
  font-size: 0.72rem;
  margin-bottom: 0.15rem;
}
.note-anchors-list .anchor-actions {
  display: flex;
  flex: 0 0 auto;
  gap: 0.3rem;
  align-items: center;
}
.note-anchors-list button {
  flex: 0 0 auto;
  font-size: 0.75rem;
  padding: 0.2rem 0.45rem;
}
.modal .preview {
  margin-top: 0.5rem;
  font-family: ui-monospace, Menlo, Consolas, monospace;
  font-size: 0.8rem;
  white-space: pre-wrap;
  background: #f7f7f7;
  border-radius: var(--radius);
  padding: 0.4rem 0.5rem;
  max-height: 6rem;
  overflow: auto;
  border: 1px solid var(--border);
}
footer.doc-footer {
  margin-top: 3rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border);
  color: var(--muted);
  font-size: 0.8rem;
  font-family: ui-sans-serif, system-ui, sans-serif;
}
@media (max-width: 900px) {
  :root {
    --cell-column-width: 100%;
  }
  .page { width: 100%; min-width: 0; }
  .cell-row {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--notes-stack-gap);
    width: 100%;
    min-width: 0;
  }
  .notes-cascade {
    flex-direction: column;
    gap: var(--notes-stack-gap);
    width: 100%;
    max-width: 100%;
    min-width: 0;
    overflow: visible;
  }
  .cell-notes-rail { min-height: 0; width: 100%; flex: 1 1 auto; }
  .note-card { position: relative; margin-bottom: 0.5rem; top: auto !important; }
  svg.cell-connectors { display: none; }
  body { padding: 1rem 0.75rem 4rem; }
  #note-modal .modal { width: min(42rem, calc(100vw - 2rem)); }
  .note-editor-panes { grid-template-columns: minmax(0, 1fr); }
  .note-editor-toolbar { align-items: flex-start; flex-direction: column; }
}


.note-placement-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem 0.85rem;
  align-items: center;
  margin: 0.55rem 0 0.15rem;
  padding: 0.45rem 0.55rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: #fafafa;
  font-size: 0.85rem;
}
.note-placement-row .note-placement-label {
  color: var(--muted);
  font-size: 0.8rem;
  margin-right: 0.15rem;
}
.note-placement-row label {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  margin: 0;
  color: inherit;
  font-size: 0.85rem;
  cursor: pointer;
}
.attach-picked-hint {
  margin: 0.45rem 0 0.15rem;
  padding: 0.4rem 0.55rem;
  border-radius: var(--radius);
  border: 1px solid #8a9bb5;
  background: #eef3fb;
  font-size: 0.85rem;
  color: var(--ink);
}
.attach-pick-banner {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 10000;
  padding: 0.65rem 1rem;
  text-align: center;
  font-size: 0.95rem;
  font-weight: 600;
  color: #102033;
  background: linear-gradient(180deg, #ffe08a 0%, #ffd45c 100%);
  border-bottom: 2px solid #c9a227;
  box-shadow: 0 2px 10px rgba(0,0,0,0.12);
}
.attach-pick-banner[hidden],
.cell-range-pick-banner[hidden] { display: none !important; }
body.attach-pick-mode {
  cursor: crosshair;
}
body.attach-pick-mode .note-card {
  cursor: pointer;
  outline: 2px dashed #2f6fed;
  outline-offset: 2px;
  box-shadow: 0 0 0 3px rgba(47, 111, 237, 0.18);
  transition: outline-color 0.15s ease, box-shadow 0.15s ease, transform 0.15s ease;
}
body.attach-pick-mode .note-card:hover {
  outline-style: solid;
  outline-color: #1d4ed8;
  box-shadow: 0 0 0 4px rgba(29, 78, 216, 0.28);
  transform: translateY(-1px);
}
body.attach-pick-mode .cells-stack {
  filter: saturate(0.85);
}
body.attach-pick-mode .sel-bar { display: none !important; }
body.cell-range-pick-mode .cell-row {
  cursor: pointer;
}
body.cell-range-pick-mode .cell {
  transition: outline-color 0.12s ease, box-shadow 0.12s ease;
}
body.cell-range-pick-mode .cell-row:hover .cell {
  outline: 2px solid #2f6fed;
  outline-offset: 2px;
  box-shadow: 0 0 0 3px rgba(47, 111, 237, 0.14);
}
body.cell-range-pick-mode .cell-row.range-pick-start .cell {
  outline: 3px solid #1d4ed8;
  outline-offset: 2px;
  box-shadow: 0 0 0 4px rgba(29, 78, 216, 0.2);
}
body.anchor-gap-pick-mode {
  cursor: crosshair;
}
body.anchor-gap-pick-mode .sel-bar { display: none !important; }
.anchor-line-gap-target {
  position: fixed;
  z-index: 10000;
  height: 14px;
  transform: translateY(-50%);
  cursor: pointer;
  background: transparent;
}
.anchor-gap-pick-preview {
  position: fixed;
  z-index: 10001;
  height: 4px;
  transform: translateY(-50%);
  min-width: 4rem;
  border-radius: 999px;
  background: #d5a900;
  box-shadow: 0 0 0 4px rgba(255, 229, 102, 0.45);
  pointer-events: none;
}
.placement-modal .placement-context-option { display: none; }
.placement-modal.context-anchor-types .placement-direction-option { display: none; }
.placement-modal.context-anchor-types .placement-context-option { display: inline-flex; }


.placement-modal-backdrop.open { display: flex; }
.placement-modal {
  width: min(28rem, 92vw);
}
.placement-modal .placement-choice-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.45rem;
  align-items: stretch;
}
.placement-modal .placement-choice-grid .placement-selected-text {
  display: none;
}
.placement-modal .placement-choice-grid label {
  margin: 0;
  padding: 0.55rem 0.65rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: #fff;
}
.placement-modal .placement-choice-grid label:has(input:checked) {
  border-color: #1a1a1a;
  background: #f4f4f4;
}
.placement-modal .placement-choice-grid label:has(input:disabled) {
  opacity: 0.45;
  cursor: not-allowed;
}
.placement-scope {
  margin: 0.35rem 0 0;
  color: var(--muted);
  font-size: 0.85rem;
}
.placement-attach-target {
  margin: 0.35rem 0 0.55rem;
  font-size: 0.9rem;
  color: var(--ink);
}
.placement-step-label {
  margin: 0.65rem 0 0.35rem;
  color: var(--ink);
  font-size: 0.85rem;
  font-weight: 650;
}
.placement-modal .note-placement-row {
  margin-top: 0;
}
.placement-preview {
  margin-top: 0.65rem;
  min-height: 2.3rem;
}
.between-lines-preview {
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: calc(var(--radius) - 1px);
  background: #f7f8fa;
}
.between-lines-preview-line {
  display: grid;
  grid-template-columns: 2.75rem minmax(0, 1fr);
  min-height: 1.75rem;
  align-items: center;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.78rem;
}
.between-lines-preview-number {
  align-self: stretch;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding-right: 0.65rem;
  color: var(--muted);
  background: #eef0f3;
  border-right: 1px solid var(--border);
  user-select: none;
}
.between-lines-preview-code {
  overflow: hidden;
  padding: 0 0.7rem;
  color: var(--ink);
  text-overflow: ellipsis;
  white-space: pre;
}
.between-lines-preview-gap {
  position: relative;
  height: 1.25rem;
  background: #fff8d7;
}
.between-lines-preview-gap::before {
  content: "";
  position: absolute;
  left: 2.75rem;
  right: 0;
  top: 50%;
  height: 3px;
  transform: translateY(-50%);
  border-radius: 999px;
  background: #d5a900;
}
.between-lines-preview-gap span {
  position: absolute;
  z-index: 1;
  right: 0.55rem;
  top: 50%;
  transform: translateY(-50%);
  padding: 0.05rem 0.35rem;
  border-radius: 999px;
  color: #5f4b00;
  background: #fff8d7;
  font-size: 0.7rem;
  font-weight: 700;
}
.between-lines-preview-summary {
  margin: 0.45rem 0 0;
  color: var(--muted);
  font-size: 0.8rem;
}

/* Unified notebook diff: run stripes + whole-cell backgrounds (no −/+ glyphs) */
:root {
  --diff-del-bg: #fce8e6;
  --diff-add-bg: #e6f4ea;
  --diff-del-ink: #c5221f;
  --diff-add-ink: #137333;
  --diff-stripe-width: 4px;
  --diff-line-height: 1.45em; /* em relative to .diff-stripe-rail font-size */
}
.source-wrap {
  display: flex;
  align-items: stretch;
  gap: 0;
  min-width: 0;
  width: 100%;
  border: 1px solid var(--code-border);
  border-radius: 4px;
  background: var(--code-bg);
  overflow: auto;
  position: relative;
}
.source-wrap > pre.source {
  border: none;
  border-radius: 0;
  flex: 1 1 auto;
  min-width: 0;
  margin: 0;
}
.diff-stripe-rail {
  flex: 0 0 var(--diff-stripe-width);
  width: var(--diff-stripe-width);
  align-self: stretch;
  /* Same vertical padding as .source so content boxes share start/end */
  padding: 0.85rem 0;
  user-select: none;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  box-sizing: border-box;
  min-height: 100%;
}
.diff-stripe-run {
  display: block;
  width: 100%;
  min-height: 0;
  border-radius: 1px;
}
.diff-stripe-run.del { background: var(--diff-del-ink); }
.diff-stripe-run.add { background: var(--diff-add-ink); }
.diff-stripe-run.pad { background: transparent; }
pre.source.diff-lined {
  /* Line tints from diff.lines — same flex rows as the stripe rail. */
  position: relative;
  background-color: var(--code-bg);
  /* Keep cached gradient markup aligned while a page updates its scripts. */
  background-repeat: no-repeat;
  background-origin: content-box;
  background-clip: content-box;
}
pre.source.diff-lined .diff-line-tints {
  position: absolute;
  z-index: 0;
  top: 0.85rem;
  right: var(--source-pad-x);
  bottom: 0.85rem;
  left: var(--source-pad-x);
  display: flex;
  flex-direction: column;
  pointer-events: none;
  user-select: none;
}
.diff-line-tint {
  display: block;
  width: 100%;
  min-height: 0;
}
.diff-line-tint.del { background: var(--diff-del-bg); }
.diff-line-tint.add { background: var(--diff-add-bg); }
.diff-line-tint.pad { background: transparent; }
pre.source.diff-lined code {
  position: relative;
  z-index: 1;
  background: transparent;
}
/* Wholly added/removed cell or output: soft background (no left bar) */
.cell.diff-del {
  background: var(--diff-del-bg);
}
.cell.diff-add {
  background: var(--diff-add-bg);
}
.cell-synthetic-output.diff-del .output-body,
.cell-synthetic-output.diff-add .output-body,
.cell.diff-del .annotatable-output,
.cell.diff-add .annotatable-output {
  border-radius: 4px;
}
.cell-synthetic-output .prompt.out { color: var(--muted); }
.cell-synthetic-output .source-wrap,
.cell-synthetic-output pre.source {
  background: var(--out-bg);
}
.cell-synthetic-output .output-row,
.cell-synthetic-output .input-row {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: var(--prompt-gap);
  align-items: start;
}
/* Diff nav sits above notes nav */
.viewport-nav {
  position: fixed;
  right: 0.85rem;
  bottom: 0.85rem;
  z-index: 45;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  max-width: calc(100vw - 1.7rem);
}
.viewport-nav .note-nav,
.viewport-nav .diff-nav {
  position: static;
  right: auto;
  bottom: auto;
  box-shadow: 0 4px 16px rgba(0,0,0,0.12);
}
.diff-nav {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  font-family: ui-sans-serif, system-ui, sans-serif;
  font-size: 0.78rem;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 0.35rem;
}
.diff-nav[hidden] { display: none !important; }
.diff-nav .diff-nav-label {
  font-size: 0.68rem;
  font-weight: 650;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--muted);
  padding: 0.1rem 0.35rem 0.15rem;
}
.diff-nav button {
  font: inherit;
  cursor: pointer;
  border: 1px solid var(--border);
  background: #fff;
  border-radius: var(--radius);
  padding: 0.35rem 0.6rem;
  color: var(--ink);
  text-align: left;
  white-space: nowrap;
}
.diff-nav button:hover:not(:disabled) { background: #f0f0f0; }
.diff-nav button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.diff-nav .diff-nav-count {
  font-variant-numeric: tabular-nums;
  font-weight: 650;
  min-width: 1.25em;
  display: inline-block;
  text-align: center;
}
.cell.diff-nav-flash,
.diff-stripe-run.diff-nav-flash,
mark.diff-inline.diff-nav-flash,
.tex-math-diff.diff-nav-flash,
.markdown-diff-side.diff-nav-flash,
.markdown-diff-list-item-old.diff-nav-flash,
.markdown-diff-list-item-new.diff-nav-flash {
  outline: 2px solid var(--diff-add-ink);
  outline-offset: 2px;
}
.tex-math-diff .noted-latex-diff-add.diff-nav-flash,
.tex-math-diff .noted-latex-diff-del.diff-nav-flash {
  outline: 3px solid var(--prompt);
  outline-offset: 2px;
  box-shadow: 0 0 0 1px var(--surface);
}
@media (max-width: 640px) {
  .viewport-nav {
    right: 0.5rem;
    bottom: 0.5rem;
    left: 0.5rem;
    max-width: none;
  }
  .diff-nav button { white-space: normal; }
}
`,
    flow: `
@media (min-width: 901px) {
  .cell-row {
    grid-template-columns: minmax(0, var(--cell-column-width)) var(--notes-rail-width);
  }
  .notes-cascade {
    grid-column: 2;
    grid-row: 1;
    position: absolute;
    top: 0;
    left: 0;
  }
}
@media (max-width: 900px) {
  .notes-cascade {
    grid-column: auto;
    grid-row: auto;
    position: relative;
    top: auto;
    left: auto;
  }
}
`,
    diff: `
.diff-inline{border-radius:2px;padding:0 .02em;pointer-events:none}
.diff-inline-del{background:#ffcdd2!important;color:#8a1f11!important;text-decoration:line-through;text-decoration-thickness:1.5px}
.diff-inline-del *{color:#8a1f11!important}
.diff-inline-add{background:#c8e6c9!important;color:#0d6b2f!important}
.diff-inline-add *{color:#0d6b2f!important}
mark.diff-inline mark.note-hl{pointer-events:auto}
.noted-latex-diff-del,.noted-latex-diff-add{border-radius:2px;padding:0 .04em}
.noted-latex-diff-del{background:#ffcdd2!important;color:#8a1f11!important;text-decoration:none}
.noted-latex-diff-del *{color:#8a1f11!important}
.noted-latex-diff-add{background:#c8e6c9!important;color:#0d6b2f!important}
.noted-latex-diff-add *{color:#0d6b2f!important}
.noted-latex-diff-container{background:transparent!important;text-decoration:none!important;padding:0}
.noted-latex-diff-container .noted-latex-diff-keep,.noted-latex-diff-container .noted-latex-diff-keep *{color:var(--ink,#1a1a1a)!important}
.noted-latex-diff-container .noted-latex-diff-keep .noted-latex-diff-del,.noted-latex-diff-container .noted-latex-diff-keep .noted-latex-diff-del *{color:#8a1f11!important}
.noted-latex-diff-container .noted-latex-diff-keep .noted-latex-diff-add,.noted-latex-diff-container .noted-latex-diff-keep .noted-latex-diff-add *{color:#0d6b2f!important}
.tex-math-diff{white-space:normal}
.latex-diff-additions-head{display:none!important}
.markdown-diff-toolbar{display:flex;align-items:center;justify-content:flex-end;gap:.45rem;margin:0 20px .25rem 0;min-height:1.75rem}
.markdown-diff-toggle{font:600 .72rem/1.2 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;padding:.28rem .5rem;border:1px solid var(--border);border-radius:.3rem;background:#fff;color:var(--ink);cursor:pointer}
.markdown-diff-toggle:hover{background:#f4f4f4}
.markdown-diff-toggle[aria-pressed=true]{background:#1a1a1a;color:#fff;border-color:#1a1a1a}
.markdown-source-changed{font:600 .7rem/1.2 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#735c0f;background:#fff4bf;border:1px solid #e4cf72;border-radius:999px;padding:.22rem .48rem}
.markdown-diff-source-view,.markdown-diff-head-view{display:none}
.markdown-diff-side{position:relative;margin:.2rem 0 .65rem;padding:.15rem .65rem .05rem;border-left:3px solid transparent;border-radius:0 .2rem .2rem 0}
.markdown-diff-old{border-left-color:var(--diff-del-ink);background:color-mix(in srgb,var(--diff-del-bg) 38%,transparent);user-select:none}
.markdown-diff-new{border-left-color:var(--diff-add-ink);background:color-mix(in srgb,var(--diff-add-bg) 38%,transparent)}
.markdown-diff-old mark.diff-inline{pointer-events:none}
.markdown-diff-inline-block{position:relative;margin:.2rem 0 .65rem}
.markdown-diff-inline-block mark.diff-inline-del{user-select:none}
.markdown-diff-list-item-old{background:color-mix(in srgb,var(--diff-del-bg) 38%,transparent)}
.markdown-diff-list-item-new{background:color-mix(in srgb,var(--diff-add-bg) 38%,transparent)}
.markdown-diff-list-item-old{background:color-mix(in srgb,var(--diff-del-bg) 45%,transparent);color:var(--diff-del-ink);text-decoration:line-through;user-select:none}
.markdown-diff-list-item-new{background:color-mix(in srgb,var(--diff-add-bg) 45%,transparent);color:var(--diff-add-ink)}
.cell-md-diff.markdown-source-open .markdown-diff-rendered-view,.cell-md-diff.markdown-source-open .markdown-diff-head-view{display:none!important}
.cell-md-diff.markdown-source-open .markdown-diff-source-view{display:block}
.cell-md-diff.markdown-source-open .markdown-diff-toggle{background:#1a1a1a;color:#fff;border-color:#1a1a1a}
body.diff-mode-additions .markdown-diff-old{display:none}
body.diff-mode-additions mark.diff-inline-del,body.diff-mode-additions .markdown-diff-list-item-old{display:none}
body.diff-mode-additions .noted-latex-diff-del{display:none}
body.diff-mode-additions .tex-math-diff[data-latex-diff-additions-tex]>.latex-diff-decorated{display:none!important}
body.diff-mode-additions .tex-math-diff[data-latex-diff-additions-tex]>.latex-diff-additions-head.katex{display:inline!important}
body.diff-mode-additions .tex-math-diff[data-latex-diff-additions-tex]>.latex-diff-additions-head.katex-display{display:block!important}
body.diff-mode-off .markdown-diff-rendered-view{display:none}
body.diff-mode-off .markdown-diff-head-view{display:block}
body.diff-mode-off .cell-md-diff.markdown-source-open .markdown-diff-head-view{display:none}
.markdown-diff-source-view pre.source{font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;font-size:.8rem}
.markdown-diff-source-view mark.diff-inline{box-shadow:inset 0 -2px currentColor}
.diff-right-source,.diff-filtered-source,.diff-additions-source{display:none}
body.diff-mode-filtered .cell-row.diff-filtered-hidden,body.diff-mode-additions .cell-row.diff-filtered-hidden{display:none}
.diff-source-view{min-width:0;flex:1}
.diff-source-view>.source-wrap,.diff-source-view>pre{width:100%}
body.diff-mode-filtered .diff-full-source{display:none}
body.diff-mode-filtered .diff-filtered-source{display:block}
body.diff-mode-additions .diff-full-source,body.diff-mode-additions .diff-filtered-source{display:none}
body.diff-mode-additions .diff-additions-source{display:block}
body.diff-mode-additions .diff-removed-row,body.diff-mode-off .diff-removed-row{display:none!important}
body.diff-mode-additions .diff-change{background:var(--surface)!important;border-left-color:var(--cell-border)!important}
body.diff-mode-off .diff-source-view{display:none}
body.diff-mode-off .diff-right-source{display:block}
body.diff-mode-off .diff-stripe-rail{display:none}
body.diff-mode-off .diff-lined{background-image:none!important}
body.diff-mode-off .diff-line-tints{display:none}
body.diff-mode-off .diff-add,body.diff-mode-off .diff-change{background:var(--surface)!important;border-left-color:var(--cell-border)!important}
.diff-mode-grid{display:grid;grid-template-columns:1fr 1fr;gap:.25rem}
.diff-mode-grid button[aria-pressed=true],.diff-mode-grid button.diff-mode-active{background:#1a1a1a!important;color:#fff!important;border-color:#1a1a1a!important}
.diff-regex-dialog{width:min(38rem,calc(100vw - 2rem));border:1px solid var(--border);border-radius:.4rem;padding:1rem 1.15rem;color:var(--ink);background:var(--surface);box-shadow:0 12px 42px rgba(0,0,0,.24)}
.diff-regex-dialog::backdrop{background:rgba(0,0,0,.38)}
.diff-regex-dialog form{margin:0}
.diff-regex-dialog h2{margin:0 0 .8rem;font-size:1.15rem}
.diff-regex-dialog label{display:block;margin:.65rem 0 .3rem;font-size:.9rem;font-weight:600}
.diff-regex-dialog textarea{display:block;width:100%;min-height:4.4rem;resize:vertical;padding:.55rem .65rem;border:1px solid var(--border);border-radius:.3rem;background:#fff;color:var(--ink);font:.84rem/1.4 ui-monospace,Menlo,Consolas,monospace}
.diff-regex-dialog textarea:focus{outline:2px solid var(--md-accent);outline-offset:1px}
.diff-regex-hint{margin:.3rem 0;color:var(--muted);font-size:.78rem;line-height:1.35}
.diff-regex-error{margin:.65rem 0 0;color:#a1261d}
.diff-regex-actions{display:flex;justify-content:flex-end;gap:.5rem;margin-top:1rem}
.diff-regex-actions button{font:inherit;font-size:.95rem;padding:.45rem .9rem;border:1px solid var(--border);border-radius:.3rem;background:#fff;color:var(--ink);cursor:pointer}
.diff-regex-actions button:hover{background:#f0f0f0}
.diff-regex-actions button.primary{background:var(--md-accent);border-color:var(--md-accent);color:#f7fffc}
.diff-regex-actions button.primary:hover{background:#095d43}
.diff-nav-position{font-size:.76rem;color:var(--muted);padding:.1rem .35rem;white-space:nowrap}`,
  };
});
