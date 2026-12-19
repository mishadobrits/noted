(function (root, buildDiffPage) {
  "use strict";

  if (typeof module === "object" && module.exports) {
    module.exports = buildDiffPage;
    return;
  }

  importScripts(
    "./html-sanitize.js?v=jupyter-md-1",
    "./notebook-styles.js?v=structural-latex-css-1",
    "./notebook-viewer.js?v=source-selection-offset-1",
    "./notebook-diff-mode.js?v=standalone-diff-regex-1",
    "./marked.umd.js?v=marked-17.0.6",
    "./marked-bundle.js?v=marked-17.0.6",
    "./jsdiff.min.js?v=jsdiff-9.0.0",
    "./jupyter-remove-math.js?v=jupyter-removemath-1",
    "./latex-diff.js?v=structural-latex-3",
    "./ipynb-to-html.js?v=newline-gap-anchor-1",
    "./notebook-diff.js?v=standalone-diff-regex-1"
  );

  root.onmessage = function (event) {
    try {
      root.postMessage(buildDiffPage(event.data, {
        NotebookDiff: root.NotebookDiff,
        IpynbToHtml: root.IpynbToHtml,
      }));
    } catch (error) {
      root.postMessage({
        id: event.data && event.data.id,
        error: error && error.message ? error.message : String(error),
      });
    }
  };
})(typeof self !== "undefined" ? self : this, function buildDiffPage(payload, dependencies) {
  "use strict";

  var NotebookDiff = dependencies.NotebookDiff;
  var IpynbToHtml = dependencies.IpynbToHtml;
  var notes = Array.isArray(payload.notes) ? payload.notes : [];
  if (payload.notesSourceNotebook) {
    notes = NotebookDiff.remapNotesBetweenNotebooks(
      notes,
      payload.notesSourceNotebook,
      payload.headNb
    );
  }
  var preservedNotes = JSON.parse(JSON.stringify(notes));
  var merged = NotebookDiff.mergeNotebooks(payload.baseNb, payload.headNb, {
    baseName: payload.baseName || "base.ipynb",
    headName: payload.headName || "head.ipynb",
  });
  var filteredMerged = NotebookDiff.mergeNotebooks(payload.baseNb, payload.headNb, {
    baseName: payload.baseName || "base.ipynb",
    headName: payload.headName || "head.ipynb",
    ignoreDeletionPatterns: payload.ignoreDeletionPatterns || [],
    ignoreAdditionPatterns: payload.ignoreAdditionPatterns || [],
  });
  NotebookDiff.attachDiffVariant(merged.notebook, filteredMerged.notebook, "filtered");

  var baseStem = (payload.baseName || "base").replace(/\.ipynb$/i, "");
  var headStem = (payload.headName || "head").replace(/\.ipynb$/i, "");
  return {
    id: payload.id,
    html: IpynbToHtml.convertNotebookToHtml(merged.notebook, {
      title: baseStem + " → " + headStem,
      sourceName: (payload.baseName || "base.ipynb") + " → " + (payload.headName || "head.ipynb"),
      baseNotebook: payload.baseNb,
      baseSourceName: payload.baseName || "base.ipynb",
      exportNotebook: payload.headNb,
      exportSourceName: payload.headName || "head.ipynb",
      noteStorageKey: payload.headName || "head.ipynb",
      notes: notes,
      allowNotes: !payload.readonlyNotes,
      allowNoteAnchors: payload.allowNoteAnchors !== false,
      hideTallOutputs: payload.hideTallOutputs,
      compactHtml: payload.compactHtml !== false,
      notesHorizontalGap: payload.notesHorizontalGap,
      noteConnectorThickness: payload.noteConnectorThickness,
      noteFocusHighlighting: payload.noteFocusHighlighting === true,
      autoColorNotes: payload.autoColorNotes === true,
      showNoteCopyButtons: payload.showNoteCopyButtons !== false,
      defaultDownloadSettings: payload.defaultDownloadSettings,
      diffInitialMode: "filtered",
      diffIgnoreDeletionPatterns: payload.ignoreDeletionPatterns || [],
      diffIgnoreAdditionPatterns: payload.ignoreAdditionPatterns || [],
    }),
    lastName: baseStem + "__diff__" + headStem + ".html",
    notes: preservedNotes,
  };
});
