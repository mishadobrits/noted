#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Html = require("./ipynb-to-html.js");

function extractFunction(source, name) {
  const start = source.indexOf("function " + name + "(");
  assert.ok(start >= 0, "runtime contains " + name);
  const next = source.indexOf("\n  function ", start + 10);
  assert.ok(next > start, "runtime function is followed by another declaration");
  return source.slice(start, next).trim();
}

const notebook = {
  nbformat: 4,
  nbformat_minor: 5,
  metadata: {},
  cells: [{
    cell_type: "code",
    id: "newline-note-cell",
    metadata: {},
    execution_count: null,
    outputs: [],
    source: "import os\nimport requests\n",
  }],
};
const normalized = Html.normalizeNotebookNotes(notebook, [{
  color: "#ffe566",
  comment: "newline anchor",
  anchors: [{ target: "cell", cell_id: "newline-note-cell", range: [9, 10] }],
}]);
assert.equal(normalized[0].anchors[0].target, "between_lines");
assert.deepEqual(normalized[0].anchors[0].line_range, [0, 1]);
assert.equal(normalized[0].anchors[0].after_line, 0);
assert.equal(normalized[0].anchors[0].range, null);

const viewer = fs.readFileSync(path.resolve(__dirname, "notebook-viewer.js"), "utf8");
const mapSelectionToSource = new Function(
  "diffViewForRoot", "cellType", "occurrenceAtSourceStart", "occurrenceNear",
  "selectionAnchorInStudentSource", "collectDomProjection", "selectionOffsetsInProjection",
  "mapProjSliceToSource", "selectionIntersectsMath", "mapSelectedMathToSource",
  extractFunction(viewer, "selectionTextLength") + ";" +
  extractFunction(viewer, "selectionBoundaryOffset") + ";" +
  extractFunction(viewer, "sourceSelectionOffsets") + ";" +
  extractFunction(viewer, "mapSelectionToSource") + "; return mapSelectionToSource;"
)(
  () => ({ source: "same old same new", diff: {} }),
  () => "markdown",
  (source, substring, start) => source.slice(start, start + substring.length) === substring
    ? { substring, occurrence: 1, start }
    : null,
  () => null,
  (_cellId, anchor) => anchor,
  () => { throw new Error("exact source selections must not use DOM projection"); },
  () => null,
  () => null,
  () => false,
  () => null
);

function text(value) {
  return { nodeType: 3, nodeValue: value };
}
function element(children, attributes) {
  return {
    nodeType: 1,
    childNodes: children,
    getAttribute(name) { return attributes && attributes[name] || null; },
  };
}

const selected = text("same");
const root = element([
  element([text("decorative text")], { "aria-hidden": "true" }),
  element([text("same old "), element([selected]), text(" new")]),
]);
root.matches = () => true;
const anchor = mapSelectionToSource("cell", root, {
  startContainer: selected,
  startOffset: 0,
  endContainer: selected,
  endOffset: 4,
  toString: () => "same",
});
assert.deepEqual(anchor.range, [9, 13], "nested DOM selection keeps the second repeated token");

const graderHtml = fs.readFileSync(path.resolve(__dirname, "multi-notebook-grader.html"), "utf8");
assert.match(graderHtml, /\.matrix-note-preview-entry\s*\{[^}]*border-left:\s*4px solid var\(--note-color/s);
assert.match(graderHtml, /\.matrix-note-preview \.note-card-header\s*\{[^}]*background:\s*var\(--note-color/s);

console.log("Note anchor and matrix flyout verification passed.");
