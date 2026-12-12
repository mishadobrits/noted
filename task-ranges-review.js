(function () {
  "use strict";

  var baseInput = document.getElementById("base-file");
  var taskInput = document.getElementById("task-file");
  var loading = document.getElementById("loading");
  var layout = document.getElementById("review-layout");
  var subtitle = document.getElementById("review-subtitle");
  var preview = document.getElementById("notebook-preview");
  var taskList = document.getElementById("task-list");
  var help = document.getElementById("editor-help");
  var status = document.getElementById("review-status");
  var addTaskButton = document.getElementById("add-task");
  var downloadDraftButton = document.getElementById("download-draft");
  var confirmTaskRangesButton = document.getElementById("confirm-task-ranges");
  var state = { base: null, draft: null, activeTask: -1, activeStart: null, loading: false };
  var pendingNoteEdits = typeof WeakMap === "function" ? new WeakMap() : null;

  function clone(value) { return JSON.parse(JSON.stringify(value)); }

  function readFile(file) {
    return file.text().then(function (text) {
      try { return JSON.parse(text.replace(/^\uFEFF/, "")); }
      catch (_error) { throw new Error("Could not parse " + file.name + " as JSON."); }
    });
  }

  function fnv1a(value) {
    var result = 0x811c9dc5;
    for (var index = 0; index < value.length; index += 1) {
      result ^= value.charCodeAt(index);
      result = Math.imul(result, 0x01000193) >>> 0;
    }
    return result.toString(16).padStart(8, "0");
  }

  function ensureCellIds(base) {
    var reserved = Object.create(null);
    var seen = Object.create(null);
    base.cells.forEach(function (cell) {
      var id = cell && typeof cell.id === "string" ? cell.id.trim() : "";
      if (id) reserved[id] = true;
    });
    base.cells.forEach(function (cell, index) {
      var id = cell && typeof cell.id === "string" ? cell.id.trim() : "";
      var source = Array.isArray(cell.source) ? cell.source.join("") : (cell.source || "");
      if (!id || seen[id]) {
        var salt = 0;
        do { id = fnv1a(String(cell.cell_type || "") + "\0" + String(source) + "\0" + String(index) + "\0" + String(salt)); salt += 1; }
        while (seen[id] || reserved[id]);
        cell.id = id;
      }
      seen[id] = true;
    });
    return base;
  }

  function normalizeBase(base) {
    if (!base || !Array.isArray(base.cells)) throw new Error("The base file is not a notebook.");
    if (window.IpynbToHtml && typeof window.IpynbToHtml.ensureNotebookCellIds === "function") {
      return window.IpynbToHtml.ensureNotebookCellIds(base);
    }
    return ensureCellIds(base);
  }

  function sourceFirstLine(cell) {
    var source = Array.isArray(cell && cell.source) ? cell.source.join("") : (cell && cell.source) || "";
    return String(source).split(/\r?\n/, 1)[0].replace(/^\s*#{1,6}\s*/, "").replace(/[_*`]+/g, "").trim();
  }

  function cellIndex(cellId) {
    return state.base.cells.findIndex(function (cell) { return String(cell.id) === String(cellId); });
  }

  function cellLabel(cellId) {
    var index = cellIndex(cellId);
    var line = sourceFirstLine(index >= 0 ? state.base.cells[index] : null);
    return "#" + String(index + 1) + (line ? " · " + line.slice(0, 70) : "");
  }

  function definitions() {
    return (state.draft || []).map(function (item) {
      return {
        start_cell_id: String(item.start_cell_id || ""),
        end_cell_id: String(item.end_cell_id || ""),
        points: Number(item.points),
        preview_runtime_id: String(item.preview_runtime_id || ""),
      };
    });
  }

  function completeDefinitions() {
    return definitions().filter(function (item) { return item.start_cell_id && item.end_cell_id; });
  }

  function sortDraftByStart() {
    return state.draft.slice().sort(function (left, right) {
      var leftIndex = cellIndex(left.start_cell_id); var rightIndex = cellIndex(right.start_cell_id);
      if (leftIndex < 0) return 1;
      if (rightIndex < 0) return -1;
      return leftIndex - rightIndex;
    });
  }

  function normalizedTasks(defs) {
    if (!Array.isArray(defs) || !defs.length) throw new Error("Task ranges must contain at least one task.");
    var previousEnd = -1;
    return defs.map(function (definition, index) {
      var start = cellIndex(definition.start_cell_id);
      var end = cellIndex(definition.end_cell_id);
      if (start < 0) throw new Error("Task start cell was not found: " + definition.start_cell_id);
      if (end < 0) throw new Error("Task end cell was not found: " + definition.end_cell_id);
      if (end < start) throw new Error("Task end cell precedes its start: " + definition.start_cell_id);
      if (start <= previousEnd) throw new Error("Task ranges must be ordered and must not overlap.");
      var points = Number(definition.points);
      if (!Number.isFinite(points) || points < 0) throw new Error("Task " + String(index + 1) + " points must be a non-negative number.");
      previousEnd = end;
      return {
        start_cell_id: String(state.base.cells[start].id), end_cell_id: String(state.base.cells[end].id), points: points,
        title: sourceFirstLine(state.base.cells[start]) || "Task " + String(index + 1), number: String(index + 1),
        start_index: start, end_index: end,
        preview_runtime_id: String(definition.preview_runtime_id || ""),
      };
    });
  }

  function exportedDefinitions() {
    var defs = definitions();
    if (!defs.length || defs.some(function (item) { return !item.start_cell_id || !item.end_cell_id; })) {
      throw new Error("Choose the cell range for every task before confirming.");
    }
    return normalizedTasks(defs).map(function (task) {
      return { start_cell_id: task.start_cell_id, end_cell_id: task.end_cell_id, points: task.points };
    });
  }

  function setStatus(message, isError) { status.textContent = message || ""; status.classList.toggle("error", !!isError); }

  function clearConfirmation() {
    window.taskRangesReview.confirmed = false;
    window.taskRangesReview.result = null;
    confirmTaskRangesButton.disabled = false;
  }

  function setEditorEnabled(enabled) {
    addTaskButton.disabled = !enabled;
    downloadDraftButton.disabled = !enabled;
    confirmTaskRangesButton.disabled = !enabled;
  }

  function ensurePreviewRuntimeIds() {
    var used = Object.create(null);
    var next = 1;
    (state.draft || []).forEach(function (item) {
      var runtimeId = String(item.preview_runtime_id || "");
      if (!runtimeId || used[runtimeId]) {
        do { runtimeId = "task-range-preview-" + String(next++); } while (used[runtimeId]);
        item.preview_runtime_id = runtimeId;
      }
      used[runtimeId] = true;
    });
  }

  function newPreviewRuntimeId() {
    var used = Object.create(null);
    (state.draft || []).forEach(function (item) { used[String(item.preview_runtime_id || "")] = true; });
    var next = 1;
    var runtimeId;
    do { runtimeId = "task-range-preview-" + String(next++); } while (used[runtimeId]);
    return runtimeId;
  }

  function renderRows() {
    taskList.replaceChildren();
    var defs = Array.isArray(state.draft) ? state.draft : [];
    var definitionValues = definitions();
    var taskInfo = [];
    if (definitionValues.length && definitionValues.every(function (item) { return item.start_cell_id && item.end_cell_id; })) {
      try { taskInfo = normalizedTasks(definitionValues); } catch (_error) { /* validation is shown in renderPreview */ }
    }
    defs.forEach(function (item, index) {
      var info = taskInfo[index];
      var row = document.createElement("li");
      row.className = "task-row" + (state.activeTask === index ? " active" : "");
      var title = document.createElement("span");
      title.className = "task-title";
      title.textContent = String(index + 1) + ". " + String(info ? info.title : item.title || ("Task " + (index + 1)));
      row.appendChild(title);
      var range = document.createElement("span");
      range.className = "task-range";
      range.textContent = item.start_cell_id && item.end_cell_id ? cellLabel(item.start_cell_id) + " → " + cellLabel(item.end_cell_id) : "Range not selected yet";
      row.appendChild(range);
      var controls = document.createElement("div");
      controls.className = "task-controls";
      var pointsLabel = document.createElement("label");
      pointsLabel.textContent = "Maximum points";
      var points = document.createElement("input");
      points.className = "task-points"; points.type = "number"; points.min = "0"; points.step = "any"; points.value = String(item.points == null ? 0 : item.points);
      points.addEventListener("input", function () {
        var value = Number(points.value);
        if (!Number.isFinite(value) || value < 0) { setStatus("Points must be a non-negative number.", true); points.value = String(item.points); return; }
        item.points = value;
        clearConfirmation();
        queuePreviewNoteEdit(item);
      });
      points.addEventListener("change", function () {
        var value = Number(points.value);
        if (!Number.isFinite(value) || value < 0) { setStatus("Points must be a non-negative number.", true); points.value = String(item.points); return; }
        item.points = value;
        clearConfirmation();
        queuePreviewNoteEdit(item, true);
      });
      pointsLabel.appendChild(points); controls.appendChild(pointsLabel);
      var choose = document.createElement("button");
      choose.type = "button"; choose.textContent = state.activeTask === index ? "Click the first cell…" : "Choose cell range";
      choose.addEventListener("click", function () {
        state.activeTask = index; state.activeStart = null; clearConfirmation();
        help.textContent = "Click the first included cell in the preview, then the last one.";
        setStatus("Select the first cell for task " + String(index + 1) + ".", false); renderRows();
      });
      controls.appendChild(choose);
      var remove = document.createElement("button");
      remove.type = "button"; remove.textContent = "Remove"; remove.disabled = defs.length <= 1;
      remove.addEventListener("click", function () {
        var removedItem = state.draft[index];
        var removedNote = false;
        try { removedNote = removePreviewNote(removedItem); }
        catch (error) { setStatus(error.message || String(error), true); return; }
        state.draft.splice(index, 1);
        state.activeTask = -1; state.activeStart = null; clearConfirmation(); renderRows();
        try { if (!removedNote || !syncPreviewNotes()) throw new Error("The notebook viewer could not update task-range notes."); }
        catch (error) { setStatus(error.message || String(error), true); return; }
        var complete = completeDefinitions();
        if (complete.length !== state.draft.length) setStatus("Select a cell range for every task before confirming.", false);
        else setStatus("All " + String(complete.length) + " task ranges are selected.", false);
      });
      controls.appendChild(remove); row.appendChild(controls); taskList.appendChild(row);
    });
  }

  function bindPreviewClicks() {
    var frameDocument = preview.contentDocument;
    if (!frameDocument) return;
    frameDocument.addEventListener("click", function (event) {
      if (state.activeTask < 0) return;
      var row = event.target && event.target.closest ? event.target.closest(".cell-row[data-cell-id]") : null;
      if (!row) return;
      event.preventDefault(); event.stopPropagation();
      var cellId = row.getAttribute("data-cell-id");
      if (!state.activeStart) { state.activeStart = cellId; help.textContent = "Now click the last included cell in the preview."; setStatus("Start cell selected: " + cellLabel(cellId) + ".", false); return; }
      var startIndex = cellIndex(state.activeStart); var endIndex = cellIndex(cellId);
      if (startIndex < 0 || endIndex < 0) return;
      var item = state.draft[state.activeTask]; var oldStart = item.start_cell_id; var oldEnd = item.end_cell_id;
      if (endIndex < startIndex) { var swap = state.activeStart; state.activeStart = cellId; cellId = swap; }
      item.start_cell_id = String(state.activeStart); item.end_cell_id = String(cellId);
      try {
        if (completeDefinitions().length === state.draft.length) {
          var candidate = sortDraftByStart(); normalizedTasks(candidate.map(function (item) {
            return { start_cell_id: item.start_cell_id, end_cell_id: item.end_cell_id, points: item.points, preview_runtime_id: item.preview_runtime_id };
          }));
          state.draft = candidate;
        }
      } catch (error) {
        item.start_cell_id = oldStart; item.end_cell_id = oldEnd;
        state.activeStart = null;
        help.textContent = "Range rejected. Choose the task again and select a non-overlapping range.";
        setStatus(error.message || String(error), true);
        renderRows();
        return;
      }
      state.activeTask = -1; state.activeStart = null;
      help.textContent = "Review every range and point value. To change a boundary, choose a task and click its first and last included cells in the notebook preview.";
      clearConfirmation();
      renderRows();
      try { syncPreviewNotes(); }
      catch (error) { setStatus(error.message || String(error), true); return; }
      var complete = completeDefinitions();
      if (complete.length !== state.draft.length) setStatus("Select a cell range for every task before confirming.", false);
      else setStatus("All " + String(complete.length) + " task ranges are selected.", false);
    }, true);
  }

  function previewNotes(taskInfo) {
    var colors = ["#3584e4", "#9141ac", "#26a269", "#c64600", "#a51d2d", "#1c71d8"];
    return taskInfo.map(function (task, index) {
      return {
        note_id: index, runtime_note_id: task.preview_runtime_id || "task-range-preview-" + String(index + 1), color: colors[index % colors.length], opacity: .65,
        header: String(task.title) + " · " + String(task.points) + " points",
        comment: "Inclusive range: cells " + String(task.start_index + 1) + "–" + String(task.end_index + 1) + ".",
        anchors: [{ target: "cell_range", start_cell_id: task.start_cell_id, end_cell_id: task.end_cell_id }],
      };
    });
  }

  function previewViewerApi() {
    var frameWindow = preview && preview.contentWindow;
    var api = frameWindow && frameWindow.__IPYNB_TO_HTML__;
    return api && typeof api.editNote === "function" && typeof api.removeNote === "function" && typeof api.replaceNotes === "function" ? api : null;
  }

  function previewNoteIndexForItem(item) {
    if (!item || !item.start_cell_id || !item.end_cell_id) return -1;
    return completeDefinitions().findIndex(function (definition) {
      return String(definition.start_cell_id) === String(item.start_cell_id) &&
        String(definition.end_cell_id) === String(item.end_cell_id);
    });
  }

  function editPreviewNote(item) {
    var noteIndex = previewNoteIndexForItem(item);
    var api = previewViewerApi();
    if (noteIndex < 0 || !api) return false;
    var taskInfo;
    try { taskInfo = normalizedTasks(completeDefinitions()); }
    catch (_error) { return false; }
    var task = taskInfo[noteIndex];
    if (!task) return false;
    var runtimeId = String(item.preview_runtime_id || task.preview_runtime_id || "task-range-preview-" + String(noteIndex + 1));
    return api.editNote(runtimeId, {
      header: String(task.title) + " · " + String(task.points) + " points",
    });
  }

  function syncPreviewNotes() {
    var api = previewViewerApi();
    if (!api) return false;
    var complete = completeDefinitions();
    var taskInfo = complete.length ? normalizedTasks(complete) : [];
    api.replaceNotes(previewNotes(taskInfo));
    return true;
  }

  function removePreviewNote(item) {
    var api = previewViewerApi();
    if (!api || !item || !item.start_cell_id || !item.end_cell_id) return false;
    return api.removeNote(String(item.preview_runtime_id || ""));
  }

  function queuePreviewNoteEdit(item, flush) {
    if (pendingNoteEdits && pendingNoteEdits.has(item)) {
      window.clearTimeout(pendingNoteEdits.get(item));
      pendingNoteEdits.delete(item);
    }
    var run = function () {
      if (pendingNoteEdits) pendingNoteEdits.delete(item);
      var edited = false;
      try { edited = editPreviewNote(item); }
      catch (error) { setStatus(error.message || String(error), true); return; }
      if (!edited) {
        // The iframe may still be completing its initial load. Do not rebuild
        // it just to change a note; retry through the same viewer API instead.
        window.setTimeout(function () {
          try { editPreviewNote(item); }
          catch (error) { setStatus(error.message || String(error), true); }
        }, 50);
      }
    };
    var timer = window.setTimeout(run, flush ? 0 : 120);
    if (pendingNoteEdits) pendingNoteEdits.set(item, timer);
  }

  function notebookPreviewSrcdoc(taskInfo) {
    // Use the shared notebook renderer so cell_range anchors get the same
    // side cards and connectors as the grader interface. Editing is still
    // owned by this page; the iframe only displays the native anchors.
    return window.IpynbToHtml.convertNotebookToHtml(state.base, {
      title: "Task ranges preview",
      sourceName: "task_ranges.json",
      notes: previewNotes(taskInfo),
      includeRuntimeNoteIds: true,
      allowNotes: false,
      allowNoteAnchors: false,
      includeNotes: true,
      compactHtml: false,
      deferHeavyOutputs: true,
      heavyOutputThreshold: 24000,
    });
  }

  function renderPreview() {
    renderRows();
    var complete = completeDefinitions(); var taskInfo = []; var validationError = "";
    try { taskInfo = normalizedTasks(complete); } catch (error) { validationError = error.message || String(error); }
    if (!window.IpynbToHtml || typeof window.IpynbToHtml.convertNotebookToHtml !== "function") {
      setStatus("The notebook renderer could not be loaded.", true); return;
    }
    preview.srcdoc = notebookPreviewSrcdoc(taskInfo);
    if (validationError) setStatus(validationError, true);
    else if (complete.length !== state.draft.length) setStatus("Select a cell range for every task before confirming.", false);
    else setStatus("All " + String(complete.length) + " task ranges are selected.", false);
  }

  function download(name, value) {
    var link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" })); link.download = name;
    document.body.appendChild(link); link.click(); setTimeout(function () { URL.revokeObjectURL(link.href); link.remove(); }, 0);
  }

  function loadSelectedFiles() {
    if (state.loading || !baseInput.files.length || !taskInput.files.length) return;
    state.loading = true;
    Promise.all([readFile(baseInput.files[0]), readFile(taskInput.files[0])]).then(function (values) { loadData(values[0], values[1], baseInput.files[0].name); })
      .catch(function (error) { setStatus(error.message || String(error), true); loading.textContent = "The task-range review could not be loaded."; })
      .finally(function () { state.loading = false; });
  }

  function loadData(baseData, taskData, baseName) {
    state.base = normalizeBase(clone(baseData));
    if (!Array.isArray(taskData)) throw new Error("Task ranges JSON must contain an array of tasks.");
    state.draft = clone(taskData); ensurePreviewRuntimeIds(); state.activeTask = -1; state.activeStart = null; loading.hidden = true; layout.hidden = false;
    setEditorEnabled(true);
    subtitle.textContent = "Review the ranges in " + String(baseName || "the base notebook") + ". Confirmation finishes this review step.";
    window.taskRangesReview.ready = true; setStatus("Review every task boundary and point value, then press Confirm task ranges.", false); setTimeout(renderPreview, 0);
  }

  window.taskRangesReview = { ready: false, confirmed: false, result: null, loadSelectedFiles: loadSelectedFiles, loadData: loadData };
  setEditorEnabled(false);
  baseInput.addEventListener("change", loadSelectedFiles); taskInput.addEventListener("change", loadSelectedFiles); preview.addEventListener("load", bindPreviewClicks);
  addTaskButton.addEventListener("click", function () {
    if (!Array.isArray(state.draft) || !state.base) { setStatus("Load the base notebook and task ranges before editing.", true); return; }
    state.draft.push({ start_cell_id: "", end_cell_id: "", points: 0, title: "Task " + String(state.draft.length + 1), preview_runtime_id: newPreviewRuntimeId() }); state.activeTask = state.draft.length - 1; state.activeStart = null; clearConfirmation(); help.textContent = "Click the first included cell in the preview, then the last one."; setStatus("Select the first cell for task " + String(state.draft.length) + ".", false); renderRows();
  });
  downloadDraftButton.addEventListener("click", function () { try { download("task_ranges.draft.json", exportedDefinitions()); } catch (error) { setStatus(error.message || String(error), true); } });
  confirmTaskRangesButton.addEventListener("click", function () {
    try { var result = exportedDefinitions(); download("task_ranges.confirmed.json", result); window.taskRangesReview.confirmed = true; window.taskRangesReview.result = result; this.disabled = true; setStatus("Task ranges confirmed. This review step is complete.", false); subtitle.textContent = "Task ranges confirmed. The confirmed file is ready for the next grading step."; }
    catch (error) { setStatus(error.message || String(error), true); }
  });
}());
