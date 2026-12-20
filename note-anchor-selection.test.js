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

function extractBalancedFunction(source, name) {
  const start = source.indexOf("function " + name + "(");
  assert.ok(start >= 0, "runtime contains " + name);
  const bodyStart = source.indexOf("{", start);
  let depth = 0;
  let quote = null;
  let escaped = false;
  for (let index = bodyStart; index < source.length; index += 1) {
    const character = source[index];
    if (quote) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === quote) quote = null;
      continue;
    }
    if (character === '"' || character === "'" || character === "`") { quote = character; continue; }
    if (character === "{") depth += 1;
    else if (character === "}" && --depth === 0) return source.slice(start, index + 1);
  }
  assert.fail("could not parse runtime function " + name);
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

let projectionCalls = 0;
const targetSource = "01234target_folder rest";
const normalizeAnchorToNewNotebook = new Function(
  "newNotebookTargetForCell", "exportCellById", "studentSourceForCell", "cellSource",
  "diffMetadataForCell", "projectDiffAnchorToRight", "occurrenceAtOffset", "findNth",
  "joinText", "stripAnsi", "htmlVisibleText",
  extractFunction(viewer, "anchorRangeText") + ";" +
  extractBalancedFunction(viewer, "normalizeAnchorToNewNotebook") + "; return normalizeAnchorToNewNotebook;"
)(
  cellId => ({ cellId }),
  () => ({}),
  () => targetSource,
  () => "merged diff source with unrelated offsets",
  () => ({}),
  () => { projectionCalls += 1; throw new Error("a submitted-source anchor must not be projected twice"); },
  (source, substring, offset) => source.slice(0, offset).split(substring).length - 1,
  (source, substring, occurrence) => {
    let offset = 0;
    for (let index = 0; index <= occurrence; index += 1) {
      offset = source.indexOf(substring, offset);
      if (offset < 0) return -1;
      if (index < occurrence) offset += substring.length;
    }
    return offset;
  },
  value => Array.isArray(value) ? value.join("") : String(value || ""),
  value => String(value || ""),
  value => String(value || "")
);
const submittedAnchor = normalizeAnchorToNewNotebook({
  target: "cell",
  cell_id: "cell",
  substring: "target_folder",
  occurrence: 0,
  range: [5, 18],
});
assert.equal(submittedAnchor.substring, "target_folder");
assert.deepEqual(submittedAnchor.range, [5, 18]);
assert.equal(projectionCalls, 0, "an exact submitted-source range bypasses diff projection");

const graderHtml = fs.readFileSync(path.resolve(__dirname, "multi-notebook-grader.html"), "utf8");
const graderJs = fs.readFileSync(path.resolve(__dirname, "multi-notebook-grader.js"), "utf8");
const matrixState = {
  columns: [{ artifact: {} }],
  tasks: [{ title: "Task", points: 4 }],
  grades: { "0:0": { grade: 2 } },
  notebookGrades: {},
};
let matrixNotes = [];
let matrixHasDiff = true;
function matrixButton() {
  const classes = {};
  const properties = {};
  const labels = { ".matrix-cell-grade": { textContent: "" }, ".matrix-cell-notes": { textContent: "" } };
  return {
    classes, properties, labels, attributes: {},
    classList: { toggle(name, enabled) { classes[name] = enabled; } },
    style: {
      removeProperty(name) { delete properties[name]; },
      setProperty(name, value) { properties[name] = value; },
    },
    querySelector(selector) { return labels[selector]; },
    setAttribute(name, value) { this.attributes[name] = value; },
  };
}
let activeMatrixButton = matrixButton();
const updateMatrixCell = new Function(
  "matrixCell", "state", "gradeKey", "notebookGradeKey", "taskHasRawDiff", "notesForTask",
  extractBalancedFunction(graderJs, "updateMatrixCell") + "; return updateMatrixCell;"
)(
  () => activeMatrixButton,
  matrixState,
  (taskIndex, studentIndex) => taskIndex + ":" + studentIndex,
  studentIndex => String(studentIndex),
  () => matrixHasDiff,
  () => matrixNotes
);
updateMatrixCell(0, 0);
assert.equal(activeMatrixButton.classes["is-partial"], true);
assert.equal(activeMatrixButton.properties["--matrix-score-percent"], "50%");
assert.equal(activeMatrixButton.labels[".matrix-cell-grade"].textContent, "2");
assert.equal(activeMatrixButton.labels[".matrix-cell-notes"].textContent, "");
matrixState.grades["0:0"].grade = 4;
matrixNotes = [{}, {}, {}];
activeMatrixButton = matrixButton();
updateMatrixCell(0, 0);
assert.equal(activeMatrixButton.classes["is-max"], true);
assert.equal(activeMatrixButton.labels[".matrix-cell-grade"].textContent, "");
assert.equal(activeMatrixButton.labels[".matrix-cell-notes"].textContent, "3 notes");
assert.match(graderHtml, /\.matrix-cell\.is-graded\.is-partial[\s\S]*color-mix\(in oklab[\s\S]*--matrix-score-percent[\s\S]*--danger-soft/);
assert.match(graderHtml, /--danger-soft:\s*#f6dddd/);
assert.doesNotMatch(graderHtml, /\.matrix-cell\.is-(?:graded|automatic|loading)\s*\{[^}]*box-shadow:/);
assert.match(graderHtml, /multi-notebook-grader\.js\?v=matrix-score-display-1/);
assert.match(graderJs, /var scoreAvailable = [\s\S]+var isMaximum = scoreAvailable[\s\S]+scoredGrade >= maximum/);
assert.match(graderJs, /if \(isMaximum\) gradeLabel\.textContent = ""/);
assert.match(graderJs, /notesLabel\.textContent = noteCount \? noteCount \+ " notes" : ""/);
assert.match(graderHtml, /\.matrix-note-preview-entry\s*\{[^}]*border-left:\s*4px solid var\(--note-color/s);
assert.match(graderHtml, /\.matrix-note-preview \.note-card-header\s*\{[^}]*background:\s*var\(--note-color/s);

console.log("Note anchor, matrix score and flyout verification passed.");
