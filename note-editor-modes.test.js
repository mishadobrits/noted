#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const converter = require("./ipynb-to-html.js");
const viewerSource = require("./notebook-viewer.js");

const notebook = {
  nbformat: 4,
  nbformat_minor: 5,
  metadata: {},
  cells: [
    {
      cell_type: "markdown",
      metadata: {},
      source: ["# Preview fixture\n", "Select this text to make a note."]
    }
  ]
};

const html = converter.convertNotebookToHtml(notebook, {
  allowNotes: true,
  compactHtml: false
});

assert.match(html, /id="note-editor" data-mode="side-by-side"/);
assert.match(html, /data-note-editor-mode="source" aria-pressed="false">Source</);
assert.match(html, /data-note-editor-mode="side-by-side" aria-pressed="true">Side by side</);
assert.match(html, /data-note-editor-mode="preview" aria-pressed="false">Preview</);
assert.match(html, /id="note-comment-preview"[^>]*aria-live="polite"/);

assert.match(viewerSource, /function renderNoteCommentPreview\(\)/);
assert.match(viewerSource, /function setNoteEditorMode\(mode, focusSource\)/);
assert.match(viewerSource, /setNoteEditorMode\("side-by-side"\);/);
assert.match(viewerSource, /fieldComment\.addEventListener\("input", renderNoteCommentPreview\)/);

console.log("note editor mode checks passed");
