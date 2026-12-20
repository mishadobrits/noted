(function () {
  "use strict";

  var loader = document.getElementById("loader");
  var app = document.getElementById("app");
  var baseInput = document.getElementById("base-file");
  var studentInput = document.getElementById("student-files");
  var studentFileList = document.getElementById("student-file-list");
  var taskInput = document.getElementById("task-file");
  var gradesInput = document.getElementById("grades-file");
  var clearGradesFile = document.getElementById("clear-grades-file");
  var notesInput = document.getElementById("notes-files");
  var notesFileList = document.getElementById("notes-file-list");
  var settingsDialog = document.getElementById("settings-dialog");
  var settingsFileInput = document.getElementById("settings-file");
  var sessionFileInput = document.getElementById("session-file");
  var loadStatus = document.getElementById("load-status");
  var columnsRoot = document.getElementById("columns");
  var columnsViewport = document.getElementById("columns-viewport");
  var tableView = document.getElementById("table-view");
  var gradeMatrix = document.getElementById("grade-matrix");
  var toggleTableView = document.getElementById("toggle-table-view");
  var previewTaskRangesButton = document.getElementById("preview-task-ranges");
  var taskRangesDialog = document.getElementById("task-ranges-dialog");
  var taskRangesPreviewFrame = document.getElementById("task-ranges-preview-frame");
  var taskRangesList = document.getElementById("task-ranges-list");
  var taskRangesAddTask = document.getElementById("task-ranges-add");
  var taskRangesHelp = document.getElementById("task-ranges-help");
  var taskRangesStatus = document.getElementById("task-ranges-status");
  var taskRangesPreviewMode = document.getElementById("task-ranges-preview-mode");
  var taskRangesEditMode = document.getElementById("task-ranges-edit-mode");
  var taskRangesDownload = document.getElementById("task-ranges-download");
  var taskRangesClose = document.getElementById("task-ranges-close");
  var taskRangePreviewSyncBase = null;
  var taskRangePreviewSyncTimer = 0;
  var matrixNotePreview = null;
  var matrixNotePreviewCloseTimer = 0;
  var matrixNotePreviewIntent = null;
  var matrixNotePreviewAnchor = null;
  var gradeDialog = document.getElementById("grade-dialog");
  var gradeForm = document.getElementById("grade-form");
  var gradeContext = document.getElementById("grade-context");
  var gradeValue = document.getElementById("grade-value");
  var gradeComment = document.getElementById("grade-comment");
  var gradeAutoMessage = document.getElementById("grade-auto-message");
  var gradeNotesList = document.getElementById("grade-notes-list");
  var gradeDestination = document.getElementById("grade-destination");
  var gradeSubmit = document.getElementById("grade-submit");
  var gradeOpenContext = document.getElementById("grade-open-context");
  var matrixCellDialog = document.getElementById("matrix-cell-dialog");
  var matrixCellContext = document.getElementById("matrix-cell-context");
  var matrixCellNotesList = document.getElementById("matrix-cell-notes-list");
  var matrixOpenContext = document.getElementById("matrix-open-context");
  var notebookGradeDialog = document.getElementById("notebook-grade-dialog");
  var notebookGradeForm = document.getElementById("notebook-grade-form");
  var notebookGradeContext = document.getElementById("notebook-grade-context");
  var notebookGradeValue = document.getElementById("notebook-grade-value");
  var notebookGradeComment = document.getElementById("notebook-grade-comment");
  var toast = document.getElementById("toast");
  var navigationStatus = document.getElementById("navigation-status");
  var navigationStatusText = document.getElementById("navigation-status-text");
  var contextNotebookInput = document.getElementById("context-notebook-file");
  var contextNotebookDialog = document.getElementById("context-notebook-dialog");
  var contextNotebookName = document.getElementById("context-notebook-name");
  var contextNotebookWarning = document.getElementById("context-notebook-warning");
  var selectedStudentFiles = [];
  var selectedNotesFiles = [];
  var draggedStudentIndex = -1;
  var draggedStudentTarget = -1;
  var contextNotebookColumn = null;
  var pendingContextNotebook = null;
  var roomAdapter = null;
  var cache = MultiNotebookCache.create({
    namespace: "matrix-grader-notebooks",
    version: MultiNotebookCache.VERSION,
    maxMemoryBytes: 96 * 1024 * 1024,
    maxPersistentBytes: 768 * 1024 * 1024,
  });
  var DEFAULT_IGNORE_DELETION_PATTERNS = ["^[^A-Za-zА-Яа-яЁё0-9#]*$"];
  var DEFAULT_IGNORE_ADDITION_PATTERNS = ["^\\s*$"];
  var HTML_EXPORT_SETTING_KEYS = [
    "compactHtml", "hideTallOutputs", "includeNotes", "allowNotes", "allowNoteAnchors",
    "noteFocusHighlighting", "autoColorNotes", "showNoteCopyButtons",
    "notesHorizontalGap", "noteConnectorThickness", "defaultDownloadSettings"
  ];

  function normalizeNotesHorizontalGap(value) {
    if (value == null || value === "") return 5.125;
    var parsed = Number(value);
    if (!Number.isFinite(parsed)) return 5.125;
    return Math.max(0.5, Math.min(8, Math.round(parsed * 8) / 8));
  }

  function normalizeNoteConnectorThickness(value) {
    if (value == null || value === "") return 0.140625;
    var parsed = Number(value);
    if (!Number.isFinite(parsed)) return 0.140625;
    return Math.max(0.0625, Math.min(0.5, Math.round(parsed * 64) / 64));
  }

  function defaultHtmlExportSettings() {
    return {
      hideTallOutputs: true,
      allowNotes: true,
      allowNoteAnchors: true,
      noteFocusHighlighting: false,
      autoColorNotes: true,
      showNoteCopyButtons: true,
      notesHorizontalGap: 5.125,
      noteConnectorThickness: 0.140625,
      defaultDownloadSettings: "same"
    };
  }

  function normalizeHtmlExportSettings(parsed, defaults, path, seen) {
    defaults = defaults || defaultHtmlExportSettings();
    path = path || "settings";
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error(path + " must be an object");
    }
    seen = seen || [];
    if (seen.indexOf(parsed) >= 0) throw new Error(path + " must not contain a cycle");
    var nextSeen = seen.concat([parsed]);
    function has(key) { return Object.prototype.hasOwnProperty.call(parsed, key); }
    var result = {
      hideTallOutputs: has("hideTallOutputs") ? parsed.hideTallOutputs !== false : defaults.hideTallOutputs,
      allowNotes: has("allowNotes") ? parsed.allowNotes !== false : defaults.allowNotes,
      allowNoteAnchors: has("allowNoteAnchors") ? parsed.allowNoteAnchors !== false : defaults.allowNoteAnchors,
      noteFocusHighlighting: has("noteFocusHighlighting") ? parsed.noteFocusHighlighting === true : defaults.noteFocusHighlighting,
      autoColorNotes: has("autoColorNotes") ? parsed.autoColorNotes === true : defaults.autoColorNotes,
      showNoteCopyButtons: has("showNoteCopyButtons") ? parsed.showNoteCopyButtons !== false : defaults.showNoteCopyButtons,
      notesHorizontalGap: has("notesHorizontalGap") ? normalizeNotesHorizontalGap(parsed.notesHorizontalGap) : defaults.notesHorizontalGap,
      noteConnectorThickness: has("noteConnectorThickness") ? normalizeNoteConnectorThickness(parsed.noteConnectorThickness) : defaults.noteConnectorThickness
    };
    var nested = has("defaultDownloadSettings") ? parsed.defaultDownloadSettings : "same";
    if (nested == null || nested === "same") result.defaultDownloadSettings = "same";
    else if (nested && typeof nested === "object" && !Array.isArray(nested)) {
      result.defaultDownloadSettings = normalizeHtmlExportSettings(
        nested,
        result,
        path + ".defaultDownloadSettings",
        nextSeen
      );
    } else throw new Error(path + '.defaultDownloadSettings must be "same" or an object');
    return result;
  }

  var initialHtmlExportSettings = defaultHtmlExportSettings();
  var settingsStatus = settingsDialog.querySelector(".settings-help");
  settingsStatus.setAttribute("role", "status");

  function syncSettingsDialog() {
    NotedSettingsDialog.fields.forEach(function (field) {
      var input = document.getElementById(field.id);
      if (input.type === "checkbox") input.checked = initialHtmlExportSettings[field.key];
      else input.value = initialHtmlExportSettings[field.key];
    });
    NotedSettingsDialog.renderDefaults(document.getElementById("default-download-settings-editor"),
      function () { return initialHtmlExportSettings; },
      function (value) { initialHtmlExportSettings.defaultDownloadSettings = value; });
  }

  NotedSettingsDialog.fields.forEach(function (field) {
    var input = document.getElementById(field.id);
    input.addEventListener("change", function () {
      if (input.type === "checkbox") initialHtmlExportSettings[field.key] = input.checked;
      else {
        var normalize = field.key === "notesHorizontalGap" ? normalizeNotesHorizontalGap : normalizeNoteConnectorThickness;
        initialHtmlExportSettings[field.key] = normalize(input.value);
        input.value = initialHtmlExportSettings[field.key];
      }
    });
  });
  document.getElementById("btn-settings").addEventListener("click", function () {
    settingsStatus.textContent = "Used when exporting graded notebooks as HTML.";
    syncSettingsDialog();
    settingsDialog.showModal();
  });
  document.getElementById("btn-settings-reset").addEventListener("click", function () {
    initialHtmlExportSettings = defaultHtmlExportSettings();
    syncSettingsDialog();
    settingsStatus.textContent = "Defaults restored.";
  });
  document.getElementById("btn-settings-close").addEventListener("click", function () { settingsDialog.close(); });

  var state = {
    base: null,
    baseName: "hw.ipynb",
    submissions: [],
    tasks: [],
    columns: [],
    activeIndex: 0,
    currentTask: 0,
    currentLogicalIndex: 0,
    basePosition: null,
    gradingTask: null,
    gradingStudent: null,
    notebookGradingStudent: null,
    grades: {},
    notebookGrades: {},
    storageKey: "",
    scrollFrame: 0,
    syncing: false,
    horizontalWheelAmount: 0,
    horizontalWheelAt: 0,
    horizontalWheelLockedUntil: 0,
    horizontalWheelNavigated: false,
    warmGeneration: 0,
    preloadGeneration: 0,
    openGeneration: 0,
    requestedIndex: 0,
    navigationDirection: 1,
    navigationStatusTimer: 0,
    regionWarmGeneration: 0,
    regionWarmTimer: 0,
    warmSweepTimer: 0,
    resizeTimer: 0,
    viewMode: "notebooks",
    matrixTransposed: true,
    tableGeneration: 0,
    inspectingTask: null,
    inspectingStudent: null,
  };

  var taskRangeDraft = null;
  var taskRangeDraftFile = null;
  var taskRangeDraftBaseFile = null;
  var taskRangeDraftConfirmed = false;
  var taskRangePreviewModeValue = "preview";
  var taskRangePickTaskIndex = -1;
  var taskRangePickStartId = null;

  function setStatus(message, isError) {
    loadStatus.textContent = message;
    loadStatus.classList.toggle("error", !!isError);
  }

  function settingsEnvelope() {
    return {
      format: "noted-html-export-settings",
      version: 1,
      settings: initialHtmlExportSettings
    };
  }

  function applySettingsFile(text, label) {
    var parsed = JSON.parse(String(text || ""));
    var source = parsed && parsed.format === "noted-html-export-settings"
      ? parsed.settings
      : parsed;
    if (!source || typeof source !== "object" || Array.isArray(source) ||
        !HTML_EXPORT_SETTING_KEYS.some(function (key) {
          return Object.prototype.hasOwnProperty.call(source, key);
        })) {
      throw new Error((label || "File") + " does not contain HTML export settings.");
    }
    initialHtmlExportSettings = normalizeHtmlExportSettings(
      source,
      defaultHtmlExportSettings(),
      (label || "File") + ".settings"
    );
  }

  document.getElementById("btn-settings-download").addEventListener("click", function () {
    download("html-export-settings.json", settingsEnvelope());
    settingsStatus.textContent = "Downloaded the HTML export settings.";
  });
  document.getElementById("btn-settings-upload").addEventListener("click", function () {
    settingsFileInput.value = "";
    settingsFileInput.click();
  });
  settingsFileInput.addEventListener("change", function () {
    var file = settingsFileInput.files && settingsFileInput.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onerror = function () { settingsStatus.textContent = "Could not read HTML export settings."; };
    reader.onload = function () {
      try {
        applySettingsFile(String(reader.result || ""), file.name);
        syncSettingsDialog();
        settingsStatus.textContent = "Loaded HTML export settings from " + file.name + ".";
      } catch (error) {
        settingsStatus.textContent = "Could not load HTML export settings: " + (error && error.message ? error.message : error);
      }
    };
    reader.readAsText(file);
  });

  function fileActionButton(action, label) {
    var button = document.createElement("button");
    button.type = "button";
    button.dataset.fileAction = action;
    button.setAttribute("aria-label", label);
    button.title = label;
    button.className = "file-remove";
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l1 2h4v2H4V5h4l1-2Zm-3 6h12l-1 12H7L6 9Zm3 2v8h2v-8H9Zm4 0v8h2v-8h-2Z"/></svg>';
    return button;
  }

  function dragHandleButton(fileName) {
    var handle = document.createElement("button");
    handle.type = "button";
    handle.className = "file-drag-handle";
    handle.draggable = true;
    handle.setAttribute("aria-label", "Drag to reorder " + fileName);
    handle.title = "Drag to reorder";
    handle.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h14v2H5V6Zm0 5h14v2H5v-2Zm0 5h14v2H5v-2Z"/></svg>';
    return handle;
  }

  function renderFileList(container, files, description, reorderable) {
    container.replaceChildren();
    files.forEach(function (file, index) {
      var row = document.createElement("div");
      row.className = "file-list-row" + (reorderable ? " reorderable" : "");
      row.dataset.fileIndex = String(index);
      var name = document.createElement("span");
      name.className = "file-list-name";
      name.textContent = String(index + 1) + ". " + file.name;
      name.title = file.name;
      var actions = document.createElement("span");
      actions.className = "file-list-actions";
      actions.appendChild(fileActionButton("remove", "Remove " + description));
      if (reorderable) row.appendChild(dragHandleButton(file.name));
      row.appendChild(name);
      if (reorderable && roomAdapter && roomAdapter.adminSetup) {
        row.classList.add("room-student-row");
        var studentName = document.createElement("input");
        studentName.className = "student-name-input";
        studentName.type = "text";
        studentName.required = true;
        studentName.placeholder = "Student name";
        studentName.setAttribute("aria-label", "Student name for " + file.name);
        studentName.value = roomAdapter.studentName(file, index);
        studentName.addEventListener("input", function () {
          roomAdapter.setStudentName(file, studentName.value);
        });
        row.appendChild(studentName);
      }
      row.appendChild(actions);
      container.appendChild(row);
    });
  }

  function renderSelectedFiles() {
    renderFileList(studentFileList, selectedStudentFiles, "student notebook", true);
    renderFileList(notesFileList, selectedNotesFiles, "notes file", false);
  }

  function looksLikeNotebook(file) {
    return /\.ipynb$/i.test(String(file && file.name || ""));
  }

  function appendSelectedFiles(input, files, notebooksOnly) {
    var rejected = [];
    Array.prototype.forEach.call(input.files || [], function (file) {
      if (notebooksOnly && !looksLikeNotebook(file)) {
        rejected.push(file.name || "selected file");
        return;
      }
      files.push(file);
    });
    // Let the same file be selected again after it has been removed.
    input.value = "";
    renderSelectedFiles();
    if (rejected.length) setStatus("Only .ipynb notebook files are accepted.", true);
  }

  function handleFileListAction(event, kind) {
    var button = event.target.closest("button[data-file-action]");
    if (!button) return;
    var row = button.closest(".file-list-row");
    if (!row) return;
    var index = Number(row.dataset.fileIndex);
    var action = button.dataset.fileAction;
    var files = kind === "student" ? selectedStudentFiles : selectedNotesFiles;
    if (action === "remove") files.splice(index, 1);
    renderSelectedFiles();
  }

  function moveFile(files, fromIndex, toIndex) {
    if (fromIndex === toIndex || fromIndex < 0 || fromIndex >= files.length) return;
    toIndex = Math.max(0, Math.min(files.length - 1, toIndex));
    var moved = files.splice(fromIndex, 1)[0];
    files.splice(toIndex, 0, moved);
  }

  function clearStudentDropIndicators() {
    studentFileList.querySelectorAll(".drop-before, .drop-after").forEach(function (row) {
      row.classList.remove("drop-before", "drop-after");
    });
  }

  function resetStudentDrag() {
    clearStudentDropIndicators();
    studentFileList.querySelectorAll(".dragging").forEach(function (row) {
      row.classList.remove("dragging");
    });
    draggedStudentIndex = -1;
    draggedStudentTarget = -1;
  }

  studentInput.addEventListener("change", function () {
    appendSelectedFiles(studentInput, selectedStudentFiles, true);
  });
  function updateTaskRangePreviewAvailability() {
    previewTaskRangesButton.disabled = !(baseInput.files && baseInput.files.length);
    if (taskRangeDraftBaseFile && (!baseInput.files.length || taskRangeDraftBaseFile !== baseInput.files[0])) {
      taskRangeDraft = null;
      taskRangeDraftFile = null;
      taskRangeDraftBaseFile = null;
      taskRangeDraftConfirmed = false;
      taskRangeDraftBase = null;
    }
    if (taskRangeDraftFile && (!taskInput.files.length || taskRangeDraftFile !== taskInput.files[0])) {
      taskRangeDraft = null;
      taskRangeDraftFile = null;
      taskRangeDraftConfirmed = false;
      taskRangeDraftBase = null;
    }
  }
  baseInput.addEventListener("change", updateTaskRangePreviewAvailability);
  taskInput.addEventListener("change", updateTaskRangePreviewAvailability);
  notesInput.addEventListener("change", function () {
    appendSelectedFiles(notesInput, selectedNotesFiles, false);
  });
  studentFileList.addEventListener("click", function (event) {
    handleFileListAction(event, "student");
  });
  notesFileList.addEventListener("click", function (event) {
    handleFileListAction(event, "notes");
  });
  studentFileList.addEventListener("dragstart", function (event) {
    var handle = event.target.closest(".file-drag-handle");
    if (!handle) return;
    var row = handle.closest(".file-list-row");
    draggedStudentIndex = Number(row.dataset.fileIndex);
    draggedStudentTarget = draggedStudentIndex;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(draggedStudentIndex));
    window.setTimeout(function () { row.classList.add("dragging"); }, 0);
  });
  studentFileList.addEventListener("dragover", function (event) {
    if (draggedStudentIndex < 0) return;
    var row = event.target.closest(".file-list-row");
    if (!row) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    var rowIndex = Number(row.dataset.fileIndex);
    var bounds = row.getBoundingClientRect();
    var dropAfter = event.clientY >= bounds.top + bounds.height / 2;
    var insertionIndex = rowIndex + (dropAfter ? 1 : 0);
    draggedStudentTarget = insertionIndex > draggedStudentIndex
      ? insertionIndex - 1
      : insertionIndex;
    draggedStudentTarget = Math.max(0, Math.min(
      selectedStudentFiles.length - 1,
      draggedStudentTarget
    ));
    clearStudentDropIndicators();
    row.classList.add(dropAfter ? "drop-after" : "drop-before");
  });
  studentFileList.addEventListener("drop", function (event) {
    if (draggedStudentIndex < 0) return;
    event.preventDefault();
    moveFile(selectedStudentFiles, draggedStudentIndex, draggedStudentTarget);
    resetStudentDrag();
    renderSelectedFiles();
  });
  studentFileList.addEventListener("dragend", resetStudentDrag);
  renderSelectedFiles();
  updateTaskRangePreviewAvailability();
  previewTaskRangesButton.addEventListener("click", openTaskRangesDialog);
  taskRangesPreviewFrame.addEventListener("load", bindTaskRangePreviewFrame);
  taskRangesAddTask.addEventListener("click", function () {
    if (!taskRangeDraftBase) return;
    taskRangeDraft = Array.isArray(taskRangeDraft) ? taskRangeDraft : [];
    taskRangeDraft.push({
      start_cell_id: "",
      end_cell_id: "",
      points: 0,
      title: "Task " + String(taskRangeDraft.length + 1),
    });
    taskRangeDraftConfirmed = false;
    taskRangePickTaskIndex = taskRangeDraft.length - 1;
    taskRangePickStartId = null;
    taskRangePreviewModeValue = "edit";
    syncTaskRangesModeButtons();
    renderTaskRangeEditor(taskRangeDraftBase);
    syncTaskRangePreviewNotes(taskRangeDraftBase, true);
  });
  taskRangesPreviewMode.addEventListener("click", function () {
    taskRangePreviewModeValue = "preview";
    syncTaskRangesModeButtons();
    renderTaskRangeEditor(taskRangeDraftBase);
  });
  taskRangesEditMode.addEventListener("click", function () {
    taskRangePreviewModeValue = "edit";
    syncTaskRangesModeButtons();
    renderTaskRangeEditor(taskRangeDraftBase);
  });
  taskRangesDownload.addEventListener("click", function () {
    if (!taskRangeDraft || !taskRangeDraftBase) return;
    try {
      download("task_ranges.json", taskRangeExportDefinitions(taskRangeDraftBase));
      setTaskRangesStatus("Downloaded the current task_ranges.json draft.", false);
    } catch (error) {
      setTaskRangesStatus(error && error.message ? error.message : String(error), true);
    }
  });
  taskRangesClose.addEventListener("click", function () {
    try {
      if (!taskRangeDraftBase) throw new Error("Load the base notebook before confirming task ranges.");
      var confirmedDefinitions = taskRangeExportDefinitions(normalizePreviewBase(taskRangeDraftBase));
      download("task_ranges.confirmed.json", confirmedDefinitions);
      taskRangeDraftConfirmed = true;
      setTaskRangesStatus("Task ranges confirmed and saved. They will be used when the notebooks are opened.", false);
      taskRangesDialog.close();
    } catch (error) {
      setTaskRangesStatus(error && error.message ? error.message : String(error), true);
    }
  });
  taskRangesDialog.addEventListener("cancel", function () {
    taskRangePickTaskIndex = -1;
    taskRangePickStartId = null;
  });

  function readFile(file) {
    return file.text().then(function (text) {
      try { return JSON.parse(text); }
      catch (error) { throw new Error(file.name + ": " + error.message); }
    });
  }

  function notesFromLoadedFile(data, fileName) {
    if (data && Array.isArray(data.cells)) {
      throw new Error((fileName || "Notes file") + " is a notebook. Save notes as JSON instead.");
    }
    var raw = data && !Array.isArray(data) && Array.isArray(data.notes) ? data.notes : data;
    return IpynbToHtml.parseNotesList(raw, fileName || "notes");
  }

  function pairingName(fileName) {
    var name = String(fileName || "").trim().toLowerCase();
    name = name.replace(/\.json$/i, "");
    name = name.replace(/[._\-\s]+notes?$/i, "");
    name = name.replace(/\.ipynb$/i, "");
    name = name.replace(/[._\-\s]+notes?$/i, "");
    return name.replace(/[._\-\s]+/g, " ").trim();
  }

  function pairNotesByName(studentFiles, notesFiles) {
    var studentsByName = Object.create(null);
    studentFiles.forEach(function (file, index) {
      var key = pairingName(file.name);
      if (!key) throw new Error("A student notebook has an empty filename.");
      studentsByName[key] = studentsByName[key] || [];
      studentsByName[key].push(index);
    });
    var paired = studentFiles.map(function () { return null; });
    notesFiles.forEach(function (file) {
      var key = pairingName(file.name);
      var matches = studentsByName[key] || [];
      if (!matches.length) {
        throw new Error('Notes file "' + file.name + '" does not match any student notebook filename.');
      }
      if (matches.length > 1) {
        throw new Error('Notes file "' + file.name + '" matches more than one student notebook filename.');
      }
      var studentIndex = matches[0];
      if (paired[studentIndex]) {
        throw new Error('More than one notes file matches "' + studentFiles[studentIndex].name + '".');
      }
      paired[studentIndex] = file;
    });
    return paired;
  }

  function notebookIdentity() {
    return [state.baseName].concat(state.submissions.map(function (item) { return item.name; })).join("|");
  }

  function gradeKey(taskIndex, studentIndex) {
    return state.tasks[taskIndex].id + "::" + state.submissions[studentIndex].name;
  }

  function notebookGradeKey(studentIndex) {
    return state.submissions[studentIndex].name;
  }

  function loadGrades() {
    state.storageKey = "multi_notebook_grades::" + notebookIdentity();
    if (roomAdapter) {
      state.grades = {};
      state.notebookGrades = {};
      return;
    }
    try {
      var parsed = JSON.parse(localStorage.getItem(state.storageKey) || "{}");
      if (parsed && parsed.version === 2 && parsed.taskGrades && typeof parsed.taskGrades === "object") {
        state.grades = parsed.taskGrades;
        state.notebookGrades = parsed.notebookGrades && typeof parsed.notebookGrades === "object"
          ? parsed.notebookGrades
          : {};
      } else {
        state.grades = parsed && typeof parsed === "object" ? parsed : {};
        state.notebookGrades = {};
      }
    } catch (error) {
      state.grades = {};
      state.notebookGrades = {};
    }
  }

  function persistGrades() {
    if (roomAdapter) {
      roomAdapter.syncGrades(roomGradeSnapshot());
      return;
    }
    try {
      localStorage.setItem(state.storageKey, JSON.stringify({
        version: 2,
        taskGrades: state.grades,
        notebookGrades: state.notebookGrades,
      }));
    }
    catch (error) { /* local files may disallow persistent storage */ }
  }

  function importGrades(data) {
    var taskRecords = data && (data.taskGrades === undefined ? data.grades : data.taskGrades);
    var notebookRecords = data && (data.notebookGrades === undefined ? [] : data.notebookGrades);
    if (!Array.isArray(taskRecords) || !Array.isArray(notebookRecords)) {
      throw new Error("Choose a grades JSON file or a full session backup.");
    }
    if (data.baseNotebook != null && data.baseNotebook !== state.baseName) {
      throw new Error("These grades belong to a different base notebook: " + data.baseNotebook);
    }
    var students = new Set(state.submissions.map(function (item) { return item.name; }));
    if (students.size !== state.submissions.length) throw new Error("Importing grades requires unique student filenames.");
    var tasks = new Map(state.tasks.map(function (task) { return [task.id, task]; }));
    var total = state.tasks.reduce(function (sum, task) { return sum + task.points; }, 0);
    var taskGrades = Object.assign(Object.create(null), state.grades);
    var notebookGrades = Object.assign(Object.create(null), state.notebookGrades);
    function validate(record, maximum) {
      if (!record || !students.has(record.student)) throw new Error("Grades reference an unknown student notebook.");
      if (!Number.isFinite(record.grade) || record.grade < 0 || record.grade > maximum) {
        throw new Error("Invalid grade for " + record.student + ". Expected 0 to " + maximum + ".");
      }
    }
    taskRecords.forEach(function (record) {
      var task = record && tasks.get(record.taskId);
      if (!task) throw new Error("Grades reference a task outside the selected task ranges.");
      validate(record, task.points);
      taskGrades[task.id + "::" + record.student] = record;
      if (record.source !== "automatic-no-diff") delete notebookGrades[record.student];
    });
    notebookRecords.forEach(function (record) {
      validate(record, total);
      if (!Number.isFinite(record.maximum) || record.maximum < record.grade || record.maximum > total) {
        throw new Error("Invalid whole-notebook maximum for " + record.student + ".");
      }
      state.tasks.forEach(function (task) {
        var key = task.id + "::" + record.student;
        if (taskGrades[key] && taskGrades[key].source !== "automatic-no-diff") delete taskGrades[key];
      });
      notebookGrades[record.student] = record;
    });
    state.grades = taskGrades;
    state.notebookGrades = notebookGrades;
    persistGrades();
  }

  function download(name, value) {
    var blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
    var link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    document.body.appendChild(link);
    link.click();
    setTimeout(function () { URL.revokeObjectURL(link.href); link.remove(); }, 0);
  }

  function cloneJson(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function normalizePreviewBase(base) {
    if (!base || !Array.isArray(base.cells)) throw new Error("The base file is not a notebook.");
    return IpynbToHtml.ensureNotebookCellIds(base);
  }

  function taskRangeDefinitionsFromTasks(base, definitions) {
    var normalizedBase = normalizePreviewBase(base);
    if (!Array.isArray(definitions) || !definitions.length) return [];
    var tasks = MultiNotebookCore.splitTasksByCellIds(normalizedBase, definitions);
    return tasks.map(function (task, index) {
      var points = Number(definitions[index].points);
      if (!Number.isFinite(points) || points < 0) throw new Error("Task " + String(index + 1) + " points must be a non-negative number.");
      var start = normalizedBase.cells[task.startCell];
      var end = normalizedBase.cells[task.endCell];
      return {
        start_cell_id: String(start.id),
        end_cell_id: String(end.id),
        points: points,
        title: task.title,
        number: task.number,
        start_index: task.startCell,
        end_index: task.endCell,
      };
    });
  }

  function taskRangePreviewNotes(base, definitions) {
    var normalized = taskRangeDefinitionsFromTasks(base, definitions);
    var colors = ["#3584e4", "#9141ac", "#26a269", "#c64600", "#a51d2d", "#1c71d8"];
    return normalized.map(function (task, index) {
      var start = base.cells[task.start_index];
      var end = base.cells[task.end_index];
      var startLabel = "cell " + String(task.start_index + 1);
      var endLabel = "cell " + String(task.end_index + 1);
      return {
        note_id: index,
        runtime_note_id: "task-range-preview-" + (index + 1),
        color: colors[index % colors.length],
        opacity: 0.65,
        header: String(task.points) + " points",
        comment: String(task.title || ("Task " + (index + 1))) + "\n\nInclusive range: " + startLabel + "–" + endLabel + ". Click the upper or lower brace boundary to navigate.",
        anchors: [{
          target: "cell_range",
          start_cell_id: String(start.id),
          end_cell_id: String(end.id),
        }],
      };
    });
  }

  function setTaskRangesStatus(message, isError) {
    taskRangesStatus.textContent = message || "";
    taskRangesStatus.classList.toggle("error", !!isError);
  }

  function taskRangeDraftDefinitions() {
    return (taskRangeDraft || []).map(function (item) {
      return {
        start_cell_id: String(item.start_cell_id || ""),
        end_cell_id: String(item.end_cell_id || ""),
        points: Number(item.points),
      };
    });
  }

  function markTaskRangeDraftChanged() {
    taskRangeDraftConfirmed = false;
  }

  function taskRangeExportDefinitions(base) {
    var definitions = taskRangeDraftDefinitions();
    if (!definitions.length) throw new Error("Add at least one task range before downloading.");
    if (definitions.some(function (task) { return !task.start_cell_id || !task.end_cell_id; })) {
      throw new Error("Choose the cell range for every task before downloading.");
    }
    return taskRangeDefinitionsFromTasks(base, definitions).map(function (task) {
      return {
        start_cell_id: task.start_cell_id,
        end_cell_id: task.end_cell_id,
        points: task.points,
      };
    });
  }

  function taskRangeCellLabel(base, cellId) {
    var index = (base.cells || []).findIndex(function (cell) { return String(cell.id) === String(cellId); });
    var cell = index >= 0 ? base.cells[index] : null;
    var source = cell && Array.isArray(cell.source) ? cell.source.join("") : (cell && cell.source) || "";
    var firstLine = String(source).split(/\r?\n/, 1)[0].replace(/^\s*#{1,6}\s*/, "").trim();
    return "#" + String(index + 1) + (firstLine ? " · " + firstLine.slice(0, 60) : "");
  }

  function renderTaskRangeEditor(base) {
    taskRangesList.replaceChildren();
    (taskRangeDraft || []).forEach(function (task, index) {
      var row = document.createElement("li");
      row.className = "task-range-editor-row" + (taskRangePickTaskIndex === index ? " is-active" : "");
      var title = document.createElement("span");
      title.className = "task-range-editor-title";
      title.textContent = String(index + 1) + ". " + String(task.title || "Task " + (index + 1));
      row.appendChild(title);
      var meta = document.createElement("div");
      meta.className = "task-range-editor-meta";
      var range = document.createElement("span");
      range.textContent = taskRangePickTaskIndex === index && taskRangePickStartId
        ? "Start cell selected: " + taskRangeCellLabel(base, taskRangePickStartId) + " → choose the last cell"
        : task.start_cell_id && task.end_cell_id
        ? taskRangeCellLabel(base, task.start_cell_id) + " → " + taskRangeCellLabel(base, task.end_cell_id)
        : "Range not selected yet";
      meta.appendChild(range);
      var pointsLabel = document.createElement("label");
      pointsLabel.textContent = "Maximum points: ";
      var points = document.createElement("input");
      points.className = "task-range-editor-points";
      points.type = "number";
      points.min = "0";
      points.step = "any";
      points.value = String(task.points);
      points.addEventListener("change", function () {
        var value = Number(points.value);
        if (!Number.isFinite(value) || value < 0) {
          setTaskRangesStatus("Points must be a non-negative number.", true);
          points.value = String(task.points);
          return;
        }
        task.points = value;
        markTaskRangeDraftChanged();
        if (!editTaskRangePreviewNote(base, index)) syncTaskRangePreviewNotes(base, true);
      });
      pointsLabel.appendChild(points);
      meta.appendChild(pointsLabel);
      row.appendChild(meta);
      var pick = document.createElement("button");
      pick.type = "button";
      pick.textContent = taskRangePickTaskIndex !== index ? "Choose cell range" : (taskRangePickStartId ? "Choose last cell…" : "Choose first cell…");
      pick.addEventListener("click", function () {
        if (taskRangePickTaskIndex === index && taskRangePickStartId) {
          taskRangePickStartId = null;
          taskRangesHelp.textContent = "Selection restarted. Click the first included cell, then the last one. Esc cancels selection.";
          setTaskRangesStatus("Selection restarted. Choose the first cell for task " + String(index + 1) + ".", false);
        } else {
          taskRangePickTaskIndex = index;
          taskRangePickStartId = null;
          taskRangesHelp.textContent = "Click the first included cell in the preview, then the last one. The second click is included in the range. Esc cancels selection.";
          setTaskRangesStatus("Choose the first cell for task " + String(index + 1) + ".", false);
        }
        taskRangesPreviewModeValue = "edit";
        syncTaskRangesModeButtons();
        renderTaskRangeEditor(base);
      });
      row.appendChild(pick);
      var remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove task";
      remove.disabled = taskRangeDraft.length <= 1;
      remove.addEventListener("click", function () {
        taskRangeDraft.splice(index, 1);
        markTaskRangeDraftChanged();
        taskRangePickTaskIndex = -1;
        taskRangePickStartId = null;
        renderTaskRangeEditor(base);
        syncTaskRangePreviewNotes(base, true);
      });
      row.appendChild(remove);
      taskRangesList.appendChild(row);
    });
  }

  function syncTaskRangesModeButtons() {
    var editing = taskRangePreviewModeValue === "edit";
    taskRangesPreviewMode.setAttribute("aria-pressed", editing ? "false" : "true");
    taskRangesEditMode.setAttribute("aria-pressed", editing ? "true" : "false");
    taskRangesPreviewMode.classList.toggle("primary", !editing);
    taskRangesEditMode.classList.toggle("primary", editing);
    if (!editing) {
      taskRangePickTaskIndex = -1;
      taskRangePickStartId = null;
      taskRangesHelp.textContent = "Preview uses cell-range anchors. Switch to edit mode to choose the first and last cell for a task.";
    } else {
      taskRangesHelp.textContent = "Choose a task, then click the first and last included cells in the notebook preview. The edited JSON can be downloaded or opened in the grader.";
    }
  }

  function bindTaskRangePreviewFrame() {
    var frameDocument = taskRangesPreviewFrame.contentDocument;
    if (!frameDocument) return;
    frameDocument.addEventListener("click", function (event) {
      if (taskRangePreviewModeValue !== "edit" || taskRangePickTaskIndex < 0) return;
      var row = event.target && event.target.closest ? event.target.closest(".cell-row[data-cell-id]") : null;
      if (!row) return;
      event.preventDefault();
      event.stopPropagation();
      var cellId = row.getAttribute("data-cell-id");
      if (!taskRangePickStartId) {
        taskRangePickStartId = cellId;
        taskRangesHelp.textContent = "Now click the last included cell in the notebook preview. The second click is included in the range.";
        setTaskRangesStatus("Start cell selected: " + cellId + ". Now choose the last cell.", false);
        renderTaskRangeEditor(normalizePreviewBase(taskRangeDraftBase));
        return;
      }
      var base = normalizePreviewBase(taskRangeDraftBase);
      var startIndex = base.cells.findIndex(function (cell) { return String(cell.id) === String(taskRangePickStartId); });
      var endIndex = base.cells.findIndex(function (cell) { return String(cell.id) === String(cellId); });
      if (startIndex < 0 || endIndex < 0) return;
      var task = taskRangeDraft[taskRangePickTaskIndex];
      var oldStartId = task.start_cell_id;
      var oldEndId = task.end_cell_id;
      if (endIndex < startIndex) {
        var swap = taskRangePickStartId;
        taskRangePickStartId = cellId;
        cellId = swap;
      }
      task.start_cell_id = String(taskRangePickStartId);
      task.end_cell_id = String(cellId);
      markTaskRangeDraftChanged();
      try {
        taskRangeDefinitionsFromTasks(base, taskRangeDraftDefinitions().filter(function (entry) {
          return entry.start_cell_id && entry.end_cell_id;
        }));
      } catch (error) {
        task.start_cell_id = oldStartId;
        task.end_cell_id = oldEndId;
        taskRangePickTaskIndex = -1;
        taskRangePickStartId = null;
        setTaskRangesStatus(error && error.message ? error.message : String(error), true);
        renderTaskRangeEditor(base);
        return;
      }
      taskRangePickTaskIndex = -1;
      taskRangePickStartId = null;
      setTaskRangesStatus("Range updated. Preview refreshed.", false);
      renderTaskRangeEditor(base);
      syncTaskRangePreviewNotes(base, true);
    }, true);
    if (taskRangePreviewSyncBase === taskRangeDraftBase) scheduleTaskRangePreviewSync(taskRangeDraftBase);
  }

  function taskRangePreviewViewerApi() {
    var frameWindow = taskRangesPreviewFrame && taskRangesPreviewFrame.contentWindow;
    var api = frameWindow && frameWindow.__IPYNB_TO_HTML__;
    return api && typeof api.replaceNotes === "function" && typeof api.editNote === "function" ? api : null;
  }

  function scheduleTaskRangePreviewSync(base) {
    taskRangePreviewSyncBase = base;
    if (taskRangePreviewSyncTimer) return;
    var attempts = 0;
    function attempt() {
      taskRangePreviewSyncTimer = 0;
      if (taskRangePreviewSyncBase !== base || taskRangeDraftBase !== base) return;
      if (syncTaskRangePreviewNotes(base, false, true)) return;
      attempts += 1;
      if (attempts >= 120) {
        setTaskRangesStatus("The notebook preview is still loading; your task-range edits are kept in the draft.", true);
        return;
      }
      taskRangePreviewSyncTimer = window.setTimeout(attempt, 50);
    }
    taskRangePreviewSyncTimer = window.setTimeout(attempt, 0);
  }

  function syncTaskRangePreviewNotes(base, fallbackToRender, retrying) {
    var api = taskRangePreviewViewerApi();
    if (!api) {
      // The preview has already been rendered. Reassigning srcdoc here would
      // reload the whole notebook after every points/range/task edit. Wait for
      // the viewer API instead and apply the update in place.
      if (fallbackToRender && !taskRangesPreviewFrame.srcdoc) renderTaskRangePreview(base);
      if (!retrying) scheduleTaskRangePreviewSync(base);
      return false;
    }
    try {
      var definitions = taskRangeDraftDefinitions().filter(function (entry) {
        return entry.start_cell_id && entry.end_cell_id;
      });
      var notes = taskRangePreviewNotes(base, definitions);
      api.replaceNotes(notes, notes.map(function (note) { return note.runtime_note_id; }));
      taskRangePreviewSyncBase = null;
      return true;
    } catch (error) {
      setTaskRangesStatus(error && error.message ? error.message : String(error), true);
      return false;
    }
  }

  function editTaskRangePreviewNote(base, index) {
    var api = taskRangePreviewViewerApi();
    if (!api) return false;
    var definitions = taskRangeDraftDefinitions().filter(function (entry) {
      return entry.start_cell_id && entry.end_cell_id;
    });
    var task = taskRangeDraft[index];
    if (!task || !task.start_cell_id || !task.end_cell_id) return false;
    var noteIndex = definitions.findIndex(function (entry) {
      return entry.start_cell_id === String(task.start_cell_id) && entry.end_cell_id === String(task.end_cell_id);
    });
    if (noteIndex < 0) return false;
    try {
      var normalized = taskRangeDefinitionsFromTasks(base, definitions)[noteIndex];
      api.editNote("task-range-preview-" + String(noteIndex + 1), {
        header: String(normalized.points) + " points",
        comment: String(normalized.title || ("Task " + String(noteIndex + 1))) + "\n\nInclusive range: cell " + String(normalized.start_index + 1) + "–" + String(normalized.end_index + 1) + ". Click the upper or lower brace boundary to navigate.",
      });
      return true;
    } catch (error) {
      setTaskRangesStatus(error && error.message ? error.message : String(error), true);
      return false;
    }
  }

  function renderTaskRangePreview(base) {
    taskRangeDraftBase = base;
    var definitions = taskRangeDraftDefinitions();
    try {
      var completeDefinitions = definitions.filter(function (entry) {
        return entry.start_cell_id && entry.end_cell_id;
      });
      var normalized = taskRangeDefinitionsFromTasks(base, completeDefinitions);
      renderTaskRangeEditor(base);
      var notes = taskRangePreviewNotes(base, completeDefinitions);
      taskRangesPreviewFrame.srcdoc = IpynbToHtml.convertNotebookToHtml(base, {
        title: "Task ranges preview",
        sourceName: "task_ranges.json",
        notes: notes,
        allowNotes: false,
        allowNoteAnchors: false,
        includeNotes: true,
        compactHtml: false,
      });
      setTaskRangesStatus(
        completeDefinitions.length === definitions.length
          ? "Preview shows " + String(normalized.length) + " cell-range anchors."
          : "Select a cell range for every task. The preview currently shows " + String(normalized.length) + " anchors.",
        false
      );
    } catch (error) {
      setTaskRangesStatus(error && error.message ? error.message : String(error), true);
    }
  }

  function openTaskRangesDialog() {
    var baseFile = baseInput.files && baseInput.files[0];
    var taskFile = taskInput.files && taskInput.files[0];
    if (!baseFile) {
      setStatus("Choose the base notebook first.", true);
      return;
    }
    Promise.all([readFile(baseFile), taskFile ? readFile(taskFile) : Promise.resolve(null)]).then(function (values) {
      var base = normalizePreviewBase(values[0]);
      if (taskFile && !Array.isArray(values[1])) throw new Error("Task ranges JSON must contain an array of tasks.");
      var reuseConfirmedDraft = taskRangeDraftConfirmed &&
        taskRangeDraftBaseFile === baseFile && taskRangeDraftFile === taskFile &&
        Array.isArray(taskRangeDraft);
      taskRangeDraftFile = taskFile;
      taskRangeDraftBaseFile = baseFile;
      taskRangeDraftBase = base;
      taskRangeDraft = reuseConfirmedDraft ? cloneJson(taskRangeDraft) : taskFile ? cloneJson(values[1]) : [{
        start_cell_id: "",
        end_cell_id: "",
        points: 0,
        title: "Task 1",
      }];
      taskRangePreviewModeValue = taskFile ? "preview" : "edit";
      taskRangePickTaskIndex = taskFile ? -1 : 0;
      taskRangePickStartId = null;
      syncTaskRangesModeButtons();
      renderTaskRangePreview(base);
      taskRangesDialog.showModal();
    }).catch(function (error) {
      setTaskRangesStatus(error && error.message ? error.message : String(error), true);
    });
  }

  var taskRangeDraftBase = null;

  function currentViewerPosition() {
    var column = state.columns[state.activeIndex];
    var coordinate = logicalCoordinate(column) || state.basePosition || {
      logicalIndex: state.currentLogicalIndex,
      progress: 0,
    };
    return {
      student: column ? column.name : null,
      logicalIndex: Number(coordinate.logicalIndex) || 0,
      progress: Math.max(0, Math.min(1, Number(coordinate.progress) || 0)),
      currentTask: state.currentTask,
      viewMode: state.viewMode,
    };
  }

  function buildSessionBackup() {
    return state.columns.reduce(function (promise, column) {
      return promise.then(function () {
        return ensureArtifact(column).then(function () {
          currentColumnNotes(column);
          if (column.index !== state.activeIndex) releaseHeavyNotebook(column, true);
        });
      });
    }, Promise.resolve()).then(function () {
      return {
        format: "multi-notebook-grader-session",
        version: 1,
        savedAt: new Date().toISOString(),
        baseNotebook: state.baseName,
        submissions: state.submissions.map(function (item) { return item.name; }),
        taskIds: state.tasks.map(function (task) { return task.id; }),
        taskGrades: Object.values(state.grades),
        notebookGrades: Object.values(state.notebookGrades),
        notes: state.columns.map(function (column) {
          return { student: column.name, notes: cloneJson(currentColumnNotes(column)) };
        }),
        viewer: currentViewerPosition(),
      };
    });
  }

  function downloadSessionBackup() {
    if (app.hidden || !state.columns.length) return;
    showToast("Preparing complete session backup…");
    buildSessionBackup().then(function (backup) {
      download("multi-notebook-grader-session.json", backup);
      showToast("Session backup downloaded.");
    }).catch(function (error) {
      showToast(error.message);
    });
  }

  function validateSessionIdentity(data, label) {
    if (!data || data.format !== "multi-notebook-grader-session" || data.version !== 1) {
      throw new Error((label || "File") + " is not a supported grader session backup.");
    }
    if (data.baseNotebook !== state.baseName) {
      throw new Error("This session belongs to a different base notebook: " + data.baseNotebook);
    }
    var currentStudents = state.submissions.map(function (item) { return item.name; });
    var incomingStudents = Array.isArray(data.submissions) ? data.submissions : [];
    if (currentStudents.length !== incomingStudents.length || currentStudents.some(function (name) {
      return incomingStudents.indexOf(name) < 0;
    })) {
      throw new Error("This session belongs to a different set of student notebooks.");
    }
    var taskIds = state.tasks.map(function (task) { return task.id; });
    if (!Array.isArray(data.taskIds) || taskIds.length !== data.taskIds.length || taskIds.some(function (id, index) {
      return id !== data.taskIds[index];
    })) {
      throw new Error("This session uses different task ranges.");
    }
  }

  function sessionNotesByStudent(data, label) {
    if (!Array.isArray(data.notes)) throw new Error("The session backup has no notes collection.");
    var notesByStudent = new Map();
    data.notes.forEach(function (entry) {
      if (!entry || typeof entry.student !== "string" || notesByStudent.has(entry.student)) {
        throw new Error("The session backup has invalid student notes.");
      }
      notesByStudent.set(entry.student, notesFromLoadedFile(entry.notes, (label || "Session") + ": " + entry.student));
    });
    state.columns.forEach(function (column) {
      if (!notesByStudent.has(column.name)) {
        throw new Error("The session backup has no notes for " + column.name + ".");
      }
    });
    if (notesByStudent.size !== state.columns.length) {
      throw new Error("The session backup contains notes for an unknown student notebook.");
    }
    return notesByStudent;
  }

  function applySessionNotes(notesByStudent) {
    state.columns.forEach(function (column) {
      column.notes = cloneJson(notesByStudent.get(column.name));
      var notebookState = column.win && column.win.__IPYNB_TO_HTML__;
      if (notebookState) {
        notebookState.notes = cloneJson(column.notes);
        if (typeof notebookState.applyClientHighlights === "function") notebookState.applyClientHighlights();
      }
    });
  }

  function restoreSessionBackup(data, label) {
    validateSessionIdentity(data, label);
    var notesByStudent = sessionNotesByStudent(data, label);
    importGrades(data);
    applySessionNotes(notesByStudent);
    var viewer = data.viewer && typeof data.viewer === "object" ? data.viewer : {};
    var targetIndex = state.columns.findIndex(function (column) { return column.name === viewer.student; });
    if (targetIndex < 0) targetIndex = state.activeIndex;
    var coordinate = {
      logicalIndex: Number.isFinite(Number(viewer.logicalIndex))
        ? Math.max(0, Math.round(Number(viewer.logicalIndex)))
        : state.currentLogicalIndex,
      progress: Number.isFinite(Number(viewer.progress))
        ? Math.max(0, Math.min(1, Number(viewer.progress)))
        : 0,
    };
    state.currentLogicalIndex = coordinate.logicalIndex;
    state.basePosition = coordinate;
    applyGradeDecoration();
    updateDashboard();
    return selectColumn(targetIndex, false).then(function (column) {
      column = column || state.columns[targetIndex];
      state.currentLogicalIndex = coordinate.logicalIndex;
      state.basePosition = coordinate;
      if (column && column.doc) scrollToLogical(column, coordinate);
      synchronizeFromSelected();
      if (Number.isInteger(viewer.currentTask)) setCurrentTask(viewer.currentTask);
      setViewMode(viewer.viewMode === "table" ? "table" : "notebooks");
      showToast("Session restored from " + label + ".");
    });
  }

  function showToast(message) {
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(function () { toast.hidden = true; }, 2200);
  }

  function beginNavigationStatus(generation, target, sourceIndex) {
    clearTimeout(state.navigationStatusTimer);
    navigationStatus.hidden = true;
    state.navigationStatusTimer = setTimeout(function () {
      if (generation !== state.openGeneration) return;
      var direction = target.index < sourceIndex ? "←" : "→";
      navigationStatusText.textContent = direction + " Opening " + target.name + "…";
      navigationStatus.hidden = false;
    }, 500);
  }

  function finishNavigationStatus(generation) {
    if (generation !== state.openGeneration) return;
    clearTimeout(state.navigationStatusTimer);
    state.navigationStatusTimer = 0;
    navigationStatus.hidden = true;
  }

  function buildColumnModel(submission, index) {
    var identity = submission.file
      ? cache.fileIdentity(submission.file)
      : submission.name + ":memory:" + ((submission.notebook && submission.notebook.cells || []).length);
    return {
      index: index,
      name: submission.name,
      submission: submission,
      identity: identity,
      cachePrefix: cache.key(["notebook", state.baseIdentity, identity, state.taskIdentity]),
      notebook: submission.notebook || null,
      merged: null,
      logical: null,
      notes: submission.notes || null,
      artifact: null,
      artifactPromise: null,
      framePromise: null,
      sourcePromise: null,
      loadCancel: null,
      hydrationGeneration: 0,
      hydrationTimer: 0,
      viewportRevision: 0,
      noteJumpGeneration: 0,
      hydratedOutputs: new Set(),
      outputPromises: Object.create(null),
      outputHeights: Object.create(null),
      outputHeightsLoaded: false,
      outputHeightsPromise: null,
      outputHeightsSaveTimer: 0,
      isWarm: false,
      position: null,
      diffMode: "filtered",
      shell: null,
      host: null,
      iframe: null,
      doc: null,
      win: null,
      groups: {},
      groupWrappers: {},
      taskStarts: {},
      taskSections: {},
      diffByTask: {},
      focusedCell: null,
      notebookGradeStatus: null,
      notebookGradeButton: null,
    };
  }

  function readSubmissionNotebook(column) {
    if (column.notebook) return Promise.resolve(column.notebook);
    if (!column.submission.file) return Promise.reject(new Error(column.name + " has no notebook file."));
    return readFile(column.submission.file).then(function (notebook) {
      if (!notebook || !Array.isArray(notebook.cells)) throw new Error(column.name + " is not a notebook.");
      column.notebook = notebook;
      return notebook;
    });
  }

  function readSubmissionNotes(column) {
    if (column.notes != null) return Promise.resolve(column.notes);
    if (!column.submission.notesFile) {
      column.notes = [];
      return Promise.resolve(column.notes);
    }
    return readFile(column.submission.notesFile).then(function (data) {
      column.notes = notesFromLoadedFile(data, column.submission.notesFile.name);
      return column.notes;
    });
  }

  function artifactCacheKey(column) {
    var profile = JSON.stringify(initialHtmlExportSettings);
    var hash = 2166136261;
    for (var index = 0; index < profile.length; index += 1) {
      hash ^= profile.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return column.cachePrefix + "|lightweight-artifact|settings-" + (hash >>> 0).toString(16);
  }

  function outputHeightCacheKey(column) {
    return column.cachePrefix + "|measured-output-dimensions";
  }

  function ensureOutputHeightCache(column) {
    if (column.outputHeightsLoaded) return Promise.resolve(column.outputHeights);
    if (column.outputHeightsPromise) return column.outputHeightsPromise;
    column.outputHeightsPromise = cache.get(outputHeightCacheKey(column)).then(function (cached) {
      if (cached && cached.version === 2 && cached.heights && typeof cached.heights === "object") {
        column.outputHeights = cached.heights;
      }
      column.outputHeightsLoaded = true;
      column.outputHeightsPromise = null;
      return column.outputHeights;
    }, function () {
      column.outputHeightsLoaded = true;
      column.outputHeightsPromise = null;
      return column.outputHeights;
    });
    return column.outputHeightsPromise;
  }

  function persistOutputHeights(column) {
    if (column.outputHeightsSaveTimer) clearTimeout(column.outputHeightsSaveTimer);
    column.outputHeightsSaveTimer = setTimeout(function () {
      column.outputHeightsSaveTimer = 0;
      cache.put(outputHeightCacheKey(column), {
        version: 2,
        heights: column.outputHeights,
      }, { notebook: column.identity, kind: "output-dimensions" }).catch(function () {});
    }, 250);
  }

  function sourceModel(column) {
    if (column.merged && column.logical) return Promise.resolve(column);
    if (column.sourcePromise) return column.sourcePromise;
    column.sourcePromise = Promise.all([readSubmissionNotebook(column), readSubmissionNotes(column)]).then(function (values) {
      var notebook = values[0];
      var merged = NotebookDiff.mergeNotebooks(state.base, notebook, {
        baseName: state.baseName,
        headName: column.name,
      }).notebook;
      var filteredMerged = NotebookDiff.mergeNotebooks(state.base, notebook, {
        baseName: state.baseName,
        headName: column.name,
        ignoreDeletionPatterns: DEFAULT_IGNORE_DELETION_PATTERNS,
        ignoreAdditionPatterns: DEFAULT_IGNORE_ADDITION_PATTERNS,
      }).notebook;
      NotebookDiff.attachDiffVariant(merged, filteredMerged, "filtered");
      column.notes = IpynbToHtml.normalizeNotebookNotes(merged, column.notes || []);
      column.logical = MultiNotebookCore.logicalMapForMergedNotebook(
        state.base,
        notebook,
        merged,
        state.tasks
      );
      column.merged = merged;
      column.sourcePromise = null;
      return column;
    }, function (error) {
      column.sourcePromise = null;
      throw error;
    });
    return column.sourcePromise;
  }

  function artifactLookups(column) {
    var logicalByCellId = Object.create(null);
    var cellIdByLogicalIndex = Object.create(null);
    var cellIndexById = Object.create(null);
    (column.merged.cells || []).forEach(function (cell, index) {
      if (!cell || cell.id == null) return;
      var id = String(cell.id);
      var info = column.logical.byMergedCellId[id];
      cellIndexById[id] = index;
      if (!info) return;
      logicalByCellId[id] = { baseIndex: info.baseIndex, taskIndex: info.taskIndex };
      if (cellIdByLogicalIndex[info.baseIndex] == null) cellIdByLogicalIndex[info.baseIndex] = id;
    });
    return {
      logicalByCellId: logicalByCellId,
      cellIdByLogicalIndex: cellIdByLogicalIndex,
      cellIndexById: cellIndexById,
    };
  }

  function rawDiffSummary(column) {
    var taskHasRawDiff = state.tasks.map(function () { return false; });
    var seenLogical = Object.create(null);
    var rawDiffLogicalIndices = [];
    ((column.merged && column.merged.cells) || []).forEach(function (cell) {
      if (!cell || cell.id == null) return;
      var root = cell.metadata && cell.metadata.ipynb_to_html || {};
      var diff = root.diff;
      if (!diff || !diff.status || diff.status === "equal") return;
      var info = column.logical && column.logical.byMergedCellId[String(cell.id)];
      if (!info) return;
      if (!seenLogical[info.baseIndex]) {
        seenLogical[info.baseIndex] = true;
        rawDiffLogicalIndices.push(info.baseIndex);
      }
      if (info.taskIndex >= 0) taskHasRawDiff[info.taskIndex] = true;
    });
    rawDiffLogicalIndices.sort(function (a, b) { return a - b; });
    return {
      taskHasRawDiff: taskHasRawDiff,
      rawDiffLogicalIndices: rawDiffLogicalIndices,
    };
  }

  function automaticGradeRecord(taskIndex, studentIndex) {
    var task = state.tasks[taskIndex];
    return {
      taskId: task.id,
      taskNumber: task.number,
      taskTitle: task.title,
      points: task.points,
      student: state.submissions[studentIndex].name,
      grade: 0,
      comment: "",
      source: "automatic-no-diff",
      gradedAt: new Date().toISOString(),
    };
  }

  function ensureAutomaticGradesForColumn(column) {
    var artifact = column && column.artifact;
    if (!artifact || !Array.isArray(artifact.taskHasRawDiff)) return false;
    var changed = false;
    state.tasks.forEach(function (task, taskIndex) {
      var key = gradeKey(taskIndex, column.index);
      var existing = state.grades[key];
      if (!artifact.taskHasRawDiff[taskIndex]) {
        if (!existing || existing.source !== "automatic-no-diff" || Number(existing.grade) !== 0) {
          state.grades[key] = automaticGradeRecord(taskIndex, column.index);
          changed = true;
        }
      } else if (existing && existing.source === "automatic-no-diff") {
        delete state.grades[key];
        changed = true;
      }
    });
    if (changed) {
      persistGrades();
      applyGradeDecoration();
      updateDashboard();
    }
    return changed;
  }

  function notebookMaximum(column) {
    if (!column || !column.artifact || !Array.isArray(column.artifact.taskHasRawDiff)) return 0;
    return state.tasks.reduce(function (sum, task, taskIndex) {
      return sum + (column.artifact.taskHasRawDiff[taskIndex] ? Number(task.points) || 0 : 0);
    }, 0);
  }

  function buildArtifact(column) {
    return sourceModel(column).then(function () {
      var lookups = artifactLookups(column);
      var rawDiff = rawDiffSummary(column);
      var heavyOutputs = [];
      var html = IpynbToHtml.convertNotebookToHtml(column.merged, {
        title: column.name,
        sourceName: state.baseName + " → " + column.name,
        baseNotebook: state.base,
        baseSourceName: state.baseName,
        exportNotebook: column.notebook,
        exportSourceName: column.name,
        noteStorageKey: "multi-grader::" + state.baseName + "::" + column.name,
        notes: [],
        defaultDownloadSettings: initialHtmlExportSettings,
        autoColorNotes: initialHtmlExportSettings.autoColorNotes === true,
        diffInitialMode: "filtered",
        diffIgnoreDeletionPatterns: DEFAULT_IGNORE_DELETION_PATTERNS,
        diffIgnoreAdditionPatterns: DEFAULT_IGNORE_ADDITION_PATTERNS,
        deferHeavyOutputs: true,
        heavyOutputThreshold: 24000,
        omitExportNotebook: true,
        deferredOutputs: heavyOutputs,
      });
      var artifact = {
        version: 11,
        html: html,
        heavyOutputs: heavyOutputs,
        logicalByCellId: lookups.logicalByCellId,
        cellIdByLogicalIndex: lookups.cellIdByLogicalIndex,
        cellIndexById: lookups.cellIndexById,
        taskByBase: column.logical.taskByBase,
        taskHasRawDiff: rawDiff.taskHasRawDiff,
        rawDiffLogicalIndices: rawDiff.rawDiffLogicalIndices,
        totalCells: (column.merged.cells || []).length,
      };
      artifact.cacheBytes = artifact.html.length * 2 + heavyOutputs.reduce(function (sum, output) {
        var objectBytes = 0;
        try { objectBytes = JSON.stringify(output.output || null).length * 2; }
        catch (error) { objectBytes = 0; }
        return sum + String(output.html || "").length * 2 + objectBytes + 256;
      }, 0);
      column.artifact = artifact;
      function persist() {
        cache.put(artifactCacheKey(column), artifact, {
          notebook: column.identity,
          kind: "lightweight-notebook",
        }).catch(function () { /* memory-resident artifact remains usable */ });
      }
      if (typeof requestIdleCallback === "function") requestIdleCallback(persist, { timeout: 2000 });
      else setTimeout(persist, 50);
      ensureAutomaticGradesForColumn(column);
      return artifact;
    });
  }

  function ensureArtifact(column) {
    if (column.artifact) return Promise.resolve(column.artifact);
    if (column.artifactPromise) return column.artifactPromise;
    column.artifactPromise = Promise.all([
      cache.get(artifactCacheKey(column)),
      readSubmissionNotes(column),
    ]).then(function (values) {
      var cached = values[0];
      if (cached && cached.version === 11 && typeof cached.html === "string" && Array.isArray(cached.heavyOutputs) &&
          Array.isArray(cached.taskHasRawDiff) && Array.isArray(cached.rawDiffLogicalIndices)) {
        column.artifact = cached;
        column.artifactPromise = null;
        ensureAutomaticGradesForColumn(column);
        return cached;
      }
      return buildArtifact(column).then(function (artifact) {
        column.artifactPromise = null;
        return artifact;
      });
    }, function (error) {
      column.artifactPromise = null;
      throw error;
    });
    return column.artifactPromise;
  }

  function releaseHeavyNotebook(column, force) {
    if (!column || (!force && column.index === state.activeIndex)) return;
    column.merged = null;
    column.logical = null;
    if (column.submission.file) column.notebook = null;
  }

  function downloadBlobFile(name, blob) {
    var link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    document.body.appendChild(link);
    link.click();
    setTimeout(function () { URL.revokeObjectURL(link.href); link.remove(); }, 0);
  }

  function workGradeSummary(column) {
    var studentIndex = column.index;
    var notebookGrade = state.notebookGrades[notebookGradeKey(studentIndex)];
    if (notebookGrade && Number.isFinite(Number(notebookGrade.grade))) {
      return {
        mark: Number(notebookGrade.grade),
        ungradedPoints: 0,
        ungradedTasks: 0,
      };
    }
    var mark = 0;
    var ungradedPoints = 0;
    var ungradedTasks = 0;
    state.tasks.forEach(function (task, taskIndex) {
      var grade = state.grades[gradeKey(taskIndex, studentIndex)];
      if (grade && grade.grade != null && Number.isFinite(Number(grade.grade))) {
        mark += Number(grade.grade);
      } else {
        ungradedTasks += 1;
        ungradedPoints += Number(task.points) || 0;
      }
    });
    return {
      mark: mark,
      ungradedPoints: ungradedPoints,
      ungradedTasks: ungradedTasks,
    };
  }

  function gradeSummaryPrefix(column) {
    var summary = workGradeSummary(column);
    var prefix = String(summary.mark) + "_";
    if (summary.ungradedTasks) prefix += "\uff1f\u2044" + String(summary.ungradedPoints) + "_";
    return prefix;
  }

  function gradedWorkFileName(column, name) {
    return gradeSummaryPrefix(column) + name;
  }

  function downloadOriginalNotebook(column) {
    var name = gradedWorkFileName(column, column.name);
    if (column.submission.file) {
      downloadBlobFile(name, column.submission.file);
      return;
    }
    downloadBlobFile(name, new Blob(
      [JSON.stringify(column.notebook || column.submission.notebook, null, 1)],
      { type: "application/x-ipynb+json" }
    ));
  }

  function currentColumnNotes(column) {
    if (!column) return [];
    var notebookState = column.win && column.win.__IPYNB_TO_HTML__;
    if (notebookState && Array.isArray(notebookState.notes)) {
      try { column.notes = JSON.parse(JSON.stringify(notebookState.notes)); }
      catch (error) { /* retain the previous notes snapshot */ }
    }
    if (column.doc && column.doc.body) column.diffMode = column.doc.body.getAttribute("data-diff-mode") || column.diffMode;
    return column.notes || [];
  }

  function roomColumnNotes(column, supplied) {
    var notes = supplied;
    var notebookState = column && column.win && column.win.__IPYNB_TO_HTML__;
    if (!Array.isArray(notes) && notebookState && typeof notebookState.getNotesWithRuntimeIds === "function") {
      notes = notebookState.getNotesWithRuntimeIds();
    }
    notes = Array.isArray(notes) ? cloneJson(notes) : cloneJson(column && column.notes || []);
    var runtimeByLocalId = Object.create(null);
    notes.forEach(function (note, index) {
      if (!note.runtime_note_id && window.crypto && typeof window.crypto.randomUUID === "function") {
        note.runtime_note_id = window.crypto.randomUUID();
      }
      runtimeByLocalId[String(note.note_id == null ? index : note.note_id)] = note.runtime_note_id;
    });
    return notes.map(function (note) {
      var clean = cloneJson(note);
      delete clean.note_id;
      (clean.anchors || []).forEach(function (anchor) {
        if (anchor && anchor.target === "note") {
          anchor.parent_runtime_note_id = runtimeByLocalId[String(anchor.parent_note_id)] || anchor.parent_runtime_note_id;
          delete anchor.parent_note_id;
        }
      });
      return clean;
    });
  }

  function roomGradeSnapshot() {
    var taskGrades = [];
    var notebookGrades = [];
    state.submissions.forEach(function (submission, studentIndex) {
      if (!submission.roomHandle) return;
      state.tasks.forEach(function (task, taskIndex) {
        var record = state.grades[gradeKey(taskIndex, studentIndex)];
        if (!record) return;
        taskGrades.push({
          submission_handle: submission.roomHandle,
          task_id: task.id,
          grade: {
            grade: Number(record.grade), comment: String(record.comment || ""),
            source: record.source || "manual-task", graded_at: record.gradedAt || new Date().toISOString(),
          },
        });
      });
      var whole = state.notebookGrades[notebookGradeKey(studentIndex)];
      if (whole) {
        notebookGrades.push({
          submission_handle: submission.roomHandle,
          grade: {
            grade: Number(whole.grade), maximum: Number(whole.maximum), comment: String(whole.comment || ""),
            source: "manual-notebook", graded_at: whole.gradedAt || new Date().toISOString(),
          },
        });
      }
    });
    return { task_grades: taskGrades, notebook_grades: notebookGrades };
  }

  function roomNotesFromResources(column, resources) {
    var notebookState = column.win && column.win.__IPYNB_TO_HTML__;
    var existing = notebookState && typeof notebookState.getNotesWithRuntimeIds === "function"
      ? notebookState.getNotesWithRuntimeIds()
      : (column.notes || []);
    var localIdByRuntime = Object.create(null);
    var nextId = 0;
    (existing || []).forEach(function (note, index) {
      var localId = Number.isFinite(Number(note.note_id)) ? Number(note.note_id) : index;
      if (note.runtime_note_id) localIdByRuntime[String(note.runtime_note_id)] = localId;
      nextId = Math.max(nextId, localId + 1);
    });
    resources.forEach(function (resource) {
      if (!Object.prototype.hasOwnProperty.call(localIdByRuntime, resource.id)) {
        localIdByRuntime[resource.id] = nextId++;
      }
    });
    var runtimeIds = [];
    var notes = resources.map(function (resource) {
      var note = cloneJson(resource.note || {});
      note.note_id = localIdByRuntime[resource.id];
      runtimeIds.push(resource.id);
      delete note.runtime_note_id;
      (note.anchors || []).forEach(function (anchor) {
        if (anchor && anchor.target === "note") {
          anchor.parent_note_id = localIdByRuntime[String(anchor.parent_runtime_note_id)];
          delete anchor.parent_runtime_note_id;
        }
      });
      return note;
    });
    return { notes: notes, runtimeIds: runtimeIds };
  }

  function applyRoomWorkspace(workspace, force) {
    if (!roomAdapter || !workspace) return { deferred: false };
    var deferred = false;
    state.columns.forEach(function (column) {
      var handle = column.submission.roomHandle;
      var resources = (workspace.notes || []).filter(function (resource) {
        return resource.submission_handle === handle;
      });
      var converted = roomNotesFromResources(column, resources);
      var notebookState = column.win && column.win.__IPYNB_TO_HTML__;
      var editor = column.doc && column.doc.getElementById("note-modal");
      if (!force && editor && editor.classList.contains("open")) {
        var current = roomColumnNotes(column);
        if (JSON.stringify(current) !== JSON.stringify(resources.map(function (item) { return item.note; }))) deferred = true;
        return;
      }
      column.notes = cloneJson(converted.notes);
      if (notebookState && typeof notebookState.replaceNotes === "function") {
        notebookState.replaceNotes(converted.notes, converted.runtimeIds);
      }
    });
    var taskGrades = Object.create(null);
    var notebookGrades = Object.create(null);
    (workspace.task_grades || []).forEach(function (resource) {
      var studentIndex = state.submissions.findIndex(function (item) {
        return item.roomHandle === resource.submission_handle;
      });
      if (studentIndex < 0) return;
      var taskIndex = state.tasks.findIndex(function (task) { return task.id === resource.task_id; });
      if (taskIndex < 0) return;
      var grade = resource.grade || {};
      taskGrades[gradeKey(taskIndex, studentIndex)] = {
        taskId: resource.task_id, taskNumber: state.tasks[taskIndex].number,
        taskTitle: state.tasks[taskIndex].title, points: state.tasks[taskIndex].points,
        student: state.submissions[studentIndex].name, grade: Number(grade.grade),
        comment: String(grade.comment || ""), source: grade.source || "manual-task",
        gradedAt: grade.graded_at || resource.updated_at,
      };
    });
    (workspace.notebook_grades || []).forEach(function (resource) {
      var studentIndex = state.submissions.findIndex(function (item) {
        return item.roomHandle === resource.submission_handle;
      });
      if (studentIndex < 0) return;
      var grade = resource.grade || {};
      notebookGrades[notebookGradeKey(studentIndex)] = {
        student: state.submissions[studentIndex].name, grade: Number(grade.grade),
        maximum: Number(grade.maximum), comment: String(grade.comment || ""),
        source: "manual-notebook", gradedAt: grade.graded_at || resource.updated_at,
      };
    });
    state.grades = taskGrades;
    state.notebookGrades = notebookGrades;
    applyGradeDecoration();
    updateDashboard();
    return { deferred: deferred };
  }

  function downloadFullHtml(column) {
    showToast("Preparing complete HTML…");
    return sourceModel(column).then(function () {
      var activeDiffMode = column.doc && column.doc.body.getAttribute("data-diff-mode") || column.diffMode || "filtered";
      var notebookState = column.win && column.win.__IPYNB_TO_HTML__;
      var exportSettings = notebookState && typeof notebookState.getHtmlExportSettings === "function"
        ? notebookState.getHtmlExportSettings()
        : {};
      var html = IpynbToHtml.convertNotebookToHtml(column.merged, {
        title: column.name,
        sourceName: state.baseName + " → " + column.name,
        baseNotebook: state.base,
        baseSourceName: state.baseName,
        exportNotebook: column.notebook,
        exportSourceName: column.name,
        noteStorageKey: "multi-grader::" + state.baseName + "::" + column.name,
        notes: currentColumnNotes(column),
        allowNotes: exportSettings.allowNotes !== false,
        allowNoteAnchors: exportSettings.allowNoteAnchors !== false,
        hideTallOutputs: exportSettings.hideTallOutputs !== false,
        compactHtml: true,
        notesHorizontalGap: exportSettings.notesHorizontalGap,
        noteConnectorThickness: exportSettings.noteConnectorThickness,
        noteFocusHighlighting: exportSettings.noteFocusHighlighting === true,
        autoColorNotes: exportSettings.autoColorNotes === true,
        showNoteCopyButtons: exportSettings.showNoteCopyButtons !== false,
        defaultDownloadSettings: exportSettings.defaultDownloadSettings,
        diffInitialMode: activeDiffMode,
        diffExportMode: activeDiffMode,
        diffIgnoreDeletionPatterns: DEFAULT_IGNORE_DELETION_PATTERNS,
        diffIgnoreAdditionPatterns: DEFAULT_IGNORE_ADDITION_PATTERNS,
      });
      // Keep the standalone download's notebook/notes columns as wide as the
      // notebook mounted in the grader.  The generic converter intentionally
      // uses a narrower page for ordinary notebook exports.
      var exportLayoutStyle = [
        "html{scroll-behavior:auto!important}",
        "body{padding:.45rem .55rem 4rem!important;background:#f5f7f9!important}",
        ":root{--page-max:100vw!important;--notes-rail-width:17rem!important;--notes-rail-gap:.55rem!important}",
        ".cells-stack{gap:.34rem!important}"
      ].join("");
      html = html.replace("</head>", "<style data-multi-notebook-grader-layout>" + exportLayoutStyle + "</style>\\n</head>");
      var name = gradedWorkFileName(column, column.name.replace(/\.ipynb$/i, "") + ".html");
      downloadBlobFile(name, new Blob([html], { type: "text/html;charset=utf-8" }));
      showToast("Complete HTML prepared.");
    }).catch(function (error) { showToast(error.message); });
  }

  function frameStyle() {
    return [
      "html{scroll-behavior:auto!important}",
      "body{padding:.45rem .55rem 4rem!important;background:#f5f7f9!important}",
      ":root{--page-max:100vw!important;--notes-rail-width:17rem!important;--notes-rail-gap:.55rem!important}",
      ".doc-header,.doc-footer,.toolbar-bottom{display:none!important}",
      ".cells-stack{gap:.34rem!important}",
      ".grader-logical-group{display:flex;flex-direction:column;gap:.34rem;min-height:1px;overflow:auto;scrollbar-width:thin}",
      "body.grader-active-column .grader-logical-group{height:auto!important;overflow:visible!important}",
      ".grader-task-section{display:flex;flex-direction:column;gap:.34rem;border-top:6px solid #34495d;border-bottom:6px solid #34495d;border-radius:0!important;padding:.45rem .35rem .65rem;margin:.45rem 0;transition:background-color .14s ease,box-shadow .14s ease}",
      ".grader-task-section+.grader-task-section{border-top:0;margin-top:calc(-.34rem - .45rem)}",
      ".grader-task-divider{margin:-.45rem -.35rem .1rem;padding:.35rem .55rem;color:#263849;background:#dce4eb;border-bottom:2px solid #8b9aaa;font:800 13px/1.35 ui-sans-serif,system-ui,sans-serif}",
      ".grader-task-section.grader-task-graded{background:rgba(47,138,88,.2);border-radius:0!important;box-shadow:inset 6px 0 #2f8a58}",
      ".grader-task-section.grader-task-graded .grader-task-divider{color:#1f6841}",
      ".grader-task-section.grader-task-graded .cell:not(.diff-add):not(.diff-del){background:#dcefe3!important}",
      "body.diff-mode-off .grader-task-section.grader-task-graded .cell{background:#dcefe3!important}",
      ".grader-task-section.grader-task-automatic{background:#e7e9eb!important;box-shadow:inset 6px 0 #858c93!important}",
      ".grader-task-section.grader-task-automatic .grader-task-divider{color:#555e66!important;background:#d8dcdf}",
      ".grader-task-section.grader-task-automatic .cell{background:#eceeef!important}",
      ".grader-note-jump{outline:4px solid #d28a00!important;outline-offset:4px;transition:outline-color .2s ease}",
      ".grader-notebook-grade{display:flex;flex-direction:column;align-items:flex-start;gap:.7rem;margin:1.2rem 15rem 0 .35rem;padding:1rem;border:2px solid #8b9aaa;background:#f3f5f6;font:600 13px/1.35 ui-sans-serif,system-ui,sans-serif}",
      ".grader-notebook-grade-status{color:#394754}",
      ".grader-notebook-grade button{cursor:pointer;border:1px solid #3470a6;border-radius:5px;padding:.5rem .75rem;background:#3470a6;color:#fff;font-weight:700}",
      "@media(max-width:640px){.grader-notebook-grade{margin-right:.35rem;margin-bottom:18rem}}",
      ".grader-downloads{display:flex;flex-wrap:wrap;gap:.45rem;margin:1.2rem 0 0;padding:1rem .35rem;border-top:3px solid #8b9aaa;font:600 12px/1.35 ui-sans-serif,system-ui,sans-serif}",
      ".grader-downloads button{cursor:pointer;border:1px solid #aab4bf;border-radius:5px;padding:.4rem .65rem;background:#fff;color:#263849}",
      ".deferred-output-slot{box-sizing:border-box;min-height:1px;overflow:hidden;border:1px solid #d5dce3;border-radius:4px;background:#f8fafb}",
      ".deferred-output-slot[data-deferred-output-state=hydrated]{background:#fff;scrollbar-width:thin}",
      ".deferred-output-slot[data-deferred-output-layout=locked]{overflow:visible!important}",
      ".deferred-output-placeholder{height:100%;display:flex;align-items:center;justify-content:center;gap:.55rem;padding:1rem;color:#687582;font:600 12px/1.4 ui-sans-serif,system-ui,sans-serif;text-align:center}",
      ".deferred-output-spinner{width:.65rem;height:.65rem;background:#6f879d;border-radius:50%}",
    ].join("\n");
  }

  function logicalInfo(column, cellId) {
    if (column.logical && column.logical.byMergedCellId) {
      return column.logical.byMergedCellId[String(cellId)] || null;
    }
    return column.artifact && column.artifact.logicalByCellId
      ? column.artifact.logicalByCellId[String(cellId)] || null
      : null;
  }

  function addToMap(map, key, value) {
    if (!map[key]) map[key] = [];
    map[key].push(value);
  }

  function resetColumnDomMaps(column) {
    column.groups = {};
    column.groupWrappers = {};
    column.taskStarts = {};
    column.taskSections = {};
    column.diffByTask = {};
    column.focusedCell = null;
  }

  function reindexCompleteColumn(column) {
    resetColumnDomMaps(column);
    if (!column.doc) return;
    column.doc.querySelectorAll("section.cell[data-cell-id]").forEach(function (cell) {
      var info = logicalInfo(column, cell.getAttribute("data-cell-id"));
      if (!info) return;
      addToMap(column.groups, info.baseIndex, cell);
      if (info.taskIndex >= 0 && !column.taskStarts[info.taskIndex]) column.taskStarts[info.taskIndex] = cell;
      if (info.taskIndex >= 0 && cell.hasAttribute("data-diff-status")) addToMap(column.diffByTask, info.taskIndex, cell);
    });
    column.doc.querySelectorAll(".grader-logical-group[data-logical-index]").forEach(function (wrapper) {
      column.groupWrappers[wrapper.dataset.logicalIndex] = wrapper;
    });
    column.doc.querySelectorAll(".grader-task-section[data-task-index]").forEach(function (section) {
      if (!column.taskSections[section.dataset.taskIndex]) column.taskSections[section.dataset.taskIndex] = section;
    });
  }

  function configureCompleteNotebook(column, root) {
    if (!root) return;
    var doc = column.doc;
    root.querySelectorAll("section.cell[data-cell-id]").forEach(function (cell) {
      var info = logicalInfo(column, cell.getAttribute("data-cell-id"));
      if (!info) return;
      cell.dataset.logicalIndex = String(info.baseIndex);
      cell.dataset.taskIndex = String(info.taskIndex);
      var row = cell.closest(".cell-row");
      if (row) {
        row.dataset.logicalIndex = String(info.baseIndex);
        row.dataset.taskIndex = String(info.taskIndex);
      }
    });

    var currentLogical = null;
    var currentWrapper = null;
    Array.from(root.querySelectorAll(":scope > .cell-row[data-logical-index]")).forEach(function (row) {
      var logicalIndex = row.dataset.logicalIndex;
      if (logicalIndex !== currentLogical) {
        currentLogical = logicalIndex;
        currentWrapper = doc.createElement("div");
        currentWrapper.className = "grader-logical-group";
        currentWrapper.dataset.logicalIndex = logicalIndex;
        row.parentNode.insertBefore(currentWrapper, row);
      }
      currentWrapper.appendChild(row);
    });

    var currentTaskIndex = null;
    var currentTaskSection = null;
    Array.from(root.querySelectorAll(":scope > .grader-logical-group")).forEach(function (wrapper) {
      var logicalIndex = Number(wrapper.dataset.logicalIndex);
      var mappedCell = wrapper.querySelector("section.cell[data-task-index]");
      var taskIndex = mappedCell ? Number(mappedCell.dataset.taskIndex) : -1;
      wrapper.dataset.taskIndex = String(taskIndex);
      if (!(taskIndex >= 0)) {
        currentTaskIndex = null;
        currentTaskSection = null;
        return;
      }
      if (taskIndex !== currentTaskIndex) {
        currentTaskIndex = taskIndex;
        currentTaskSection = doc.createElement("div");
        currentTaskSection.className = "grader-task-section";
        currentTaskSection.dataset.taskIndex = String(taskIndex);
        var divider = doc.createElement("div");
        divider.className = "grader-task-divider";
        divider.textContent = state.tasks[taskIndex].title + " · " + state.tasks[taskIndex].points + " points";
        currentTaskSection.appendChild(divider);
        wrapper.parentNode.insertBefore(currentTaskSection, wrapper);
      }
      currentTaskSection.appendChild(wrapper);
    });
    reindexCompleteColumn(column);
  }

  function configureFrame(column, initialCellId) {
    var doc = column.iframe.contentDocument;
    var win = column.iframe.contentWindow;
    column.doc = doc;
    column.win = win;
    resetColumnDomMaps(column);
    var notebookState = win.__IPYNB_TO_HTML__;
    if (notebookState) {
      notebookState.baseNotebook = state.base;
      notebookState.baseSourceName = state.baseName;
      notebookState.exportNotebook = column.notebook;
      notebookState.exportSourceName = column.name;
      var initialNotes;
      try { initialNotes = JSON.parse(JSON.stringify(column.notes || [])); }
      catch (error) { initialNotes = column.notes || []; }
      // The room artifact is built before server notes are attached to the
      // iframe. Use the viewer API so this late replacement also runs its
      // automatic note-color assignment instead of reverting to yellow.
      if (typeof notebookState.replaceNotes === "function") notebookState.replaceNotes(initialNotes);
      else notebookState.notes = initialNotes;
      var initialIndex = column.artifact && column.artifact.cellIndexById
        ? column.artifact.cellIndexById[String(initialCellId)]
        : null;
      notebookState.initialCellNumber = initialIndex == null ? null : initialIndex + 1;
      if (typeof notebookState.applyClientHighlights === "function") notebookState.applyClientHighlights();
      notebookState.onNotesChanged = function (notes) {
        column.notes = cloneJson(notes || []);
        if (roomAdapter) roomAdapter.syncNotes(column.index, roomColumnNotes(column, notes));
      };
    }
    var style = doc.createElement("style");
    style.textContent = frameStyle();
    doc.head.appendChild(style);

    configureCompleteNotebook(column, doc.querySelector("#cells-stack"));
    // Wrapping rows into task sections changes their absolute positions.  Run
    // the same geometry pass used by the standalone viewer after the wrappers
    // exist so range braces and note cards are not left at their pre-wrap
    // coordinates.
    if (notebookState && typeof notebookState.refreshNoteGeometry === "function") {
      notebookState.refreshNoteGeometry();
    }

    var notebookGradePanel = doc.createElement("div");
    notebookGradePanel.className = "grader-notebook-grade";
    var notebookGradeStatus = doc.createElement("span");
    notebookGradeStatus.className = "grader-notebook-grade-status";
    var notebookGradeButton = doc.createElement("button");
    notebookGradeButton.type = "button";
    notebookGradeButton.textContent = "Grade whole notebook";
    notebookGradeButton.addEventListener("click", function () {
      selectColumn(column.index, true).then(function () { openNotebookGradeDialog(column.index); });
    });
    notebookGradePanel.appendChild(notebookGradeStatus);
    notebookGradePanel.appendChild(notebookGradeButton);
    column.notebookGradeStatus = notebookGradeStatus;
    column.notebookGradeButton = notebookGradeButton;

    var downloads = doc.createElement("div");
    downloads.className = "grader-downloads";
    [
      ["Download HTML", "downloadAsHtml"],
      ["Download IPYNB", "downloadIpynb"],
      ["Download notes", "downloadNotesJson"],
    ].forEach(function (entry) {
      var button = doc.createElement("button");
      button.type = "button";
      button.textContent = entry[0];
      button.addEventListener("click", function () {
        if (entry[1] === "downloadIpynb") { downloadOriginalNotebook(column); return; }
        if (entry[1] === "downloadAsHtml") { downloadFullHtml(column); return; }
        var notebookState = column.win.__IPYNB_TO_HTML__;
        if (!notebookState || typeof notebookState[entry[1]] !== "function") return;
        var graded = Array.from(doc.querySelectorAll(".grader-task-graded"));
        if (entry[1] === "downloadAsHtml") {
          graded.forEach(function (section) { section.classList.remove("grader-task-graded"); });
        }
        try { notebookState[entry[1]](); }
        finally {
          if (entry[1] === "downloadAsHtml") {
            graded.forEach(function (section) { section.classList.add("grader-task-graded"); });
          }
        }
      });
      if (entry[1] === "downloadAsHtml") {
        button.classList.add("js-download-html");
        button.title = "Right-click for HTML export settings";
        button.addEventListener("contextmenu", function (event) {
          event.preventDefault();
          var notebookState = column.win && column.win.__IPYNB_TO_HTML__;
          if (notebookState && typeof notebookState.openHtmlExportSettings === "function") {
            notebookState.openHtmlExportSettings();
          }
        });
      }
      downloads.appendChild(button);
    });
    var page = doc.querySelector(".page");
    var footer = doc.querySelector(".doc-footer");
    if (page) {
      page.insertBefore(notebookGradePanel, footer || null);
      page.insertBefore(downloads, footer || null);
    }
    updateNotebookGradePanels();

    doc.addEventListener("pointerdown", function (event) {
      selectColumn(column.index, true);
      var target = event.target && event.target.closest ? event.target.closest("section.cell[data-task-index]") : null;
      if (target) setFocusedCell(column, target, true);
    }, true);
    doc.addEventListener("wheel", function (event) {
      if (!handleHorizontalNotebookWheel(event, column.index)) {
        selectColumn(column.index, true);
      }
    }, { passive: false, capture: true });
    doc.addEventListener("keydown", handleNavigationKey, true);
    win.addEventListener("scroll", function () {
      column.viewportRevision += 1;
      if (column.index !== state.activeIndex || state.syncing) return;
      scheduleSync();
      scheduleHydration(column, true);
      scheduleRegionWarmNeighborhood();
    }, { passive: true });
    win.dispatchEvent(new Event("resize"));
  }

  function renderColumns() {
    columnsRoot.innerHTML = "";
    state.columns.forEach(function (column) {
      var shell = document.createElement("section");
      shell.className = "submission-column";
      shell.dataset.studentIndex = String(column.index);
      var head = document.createElement("div");
      head.className = "column-head";
      head.innerHTML = '<span class="student-name"></span><span class="spacer"></span><span class="grade-chip"></span>';
      head.querySelector(".student-name").textContent = column.name;
      head.addEventListener("click", function () { selectColumn(column.index, true); });
      var host = document.createElement("div");
      host.className = "notebook-host";
      host.innerHTML = '<div class="notebook-placeholder">Notebook will be prepared near the current position.</div>';
      shell.appendChild(head);
      shell.appendChild(host);
      columnsRoot.appendChild(shell);
      column.shell = shell;
      column.host = host;
    });
    return Promise.resolve();
  }

  function taskWindow(taskIndex) {
    return {
      start: taskIndex > 0 ? state.tasks[taskIndex - 1].endCell + 1 : 0,
      end: state.tasks[taskIndex].endCell,
    };
  }

  function matrixCell(taskIndex, studentIndex) {
    return gradeMatrix.querySelector(
      '.matrix-cell[data-task-index="' + taskIndex + '"][data-student-index="' + studentIndex + '"]'
    );
  }

  function updateMatrixCell(taskIndex, studentIndex) {
    var button = matrixCell(taskIndex, studentIndex);
    var column = state.columns[studentIndex];
    if (!button || !column) return;
    var grade = state.grades[gradeKey(taskIndex, studentIndex)];
    var notebookGrade = state.notebookGrades[notebookGradeKey(studentIndex)];
    var ready = !!column.artifact;
    var automatic = ready && !taskHasRawDiff(column, taskIndex);
    var graded = !!notebookGrade || !!grade;
    var scoredGrade = notebookGrade ? Number(notebookGrade.grade) : (!automatic && grade ? Number(grade.grade) : null);
    var maximum = notebookGrade ? Number(notebookGrade.maximum) : Number(state.tasks[taskIndex].points);
    var scoreAvailable = !!notebookGrade || (!!grade && !automatic);
    var isMaximum = scoreAvailable && Number.isFinite(scoredGrade) && Number.isFinite(maximum) && scoredGrade >= maximum;
    var isPartial = scoreAvailable && Number.isFinite(scoredGrade) && Number.isFinite(maximum) && scoredGrade < maximum;
    button.classList.toggle("is-loading", !ready);
    button.classList.toggle("is-automatic", automatic);
    button.classList.toggle("is-graded", ready && graded && !automatic);
    button.classList.toggle("is-ungraded", ready && !graded && !automatic);
    button.classList.toggle("is-max", ready && isMaximum);
    button.classList.toggle("is-partial", ready && isPartial);
    button.style.removeProperty("--matrix-score-percent");
    if (ready && isPartial && maximum > 0) {
      button.style.setProperty("--matrix-score-percent", Math.max(0, Math.min(100, scoredGrade / maximum * 100)) + "%");
    }
    button.disabled = false;
    button.setAttribute("aria-busy", ready ? "false" : "true");
    var gradeLabel = button.querySelector(".matrix-cell-grade");
    var notesLabel = button.querySelector(".matrix-cell-notes");
    if (!ready) {
      gradeLabel.textContent = "";
      notesLabel.textContent = "";
      return;
    }
    if (isMaximum) gradeLabel.textContent = "";
    else if (notebookGrade) gradeLabel.textContent = String(notebookGrade.grade);
    else if (grade && !automatic) gradeLabel.textContent = String(grade.grade);
    else gradeLabel.textContent = "";
    var noteCount = notesForTask(column, taskIndex).length;
    notesLabel.textContent = noteCount ? noteCount + " notes" : "";
    var gradeDescription = notebookGrade ? String(notebookGrade.grade) : (automatic ? "Not graded" : (grade ? String(grade.grade) : "Not graded"));
    button.setAttribute("aria-label", state.tasks[taskIndex].title + ", " + column.name + ", " +
      gradeDescription + ", " + notesLabel.textContent);
  }

  function hideMatrixNotePreview() {
    clearTimeout(matrixNotePreviewCloseTimer);
    matrixNotePreviewCloseTimer = 0;
    matrixNotePreviewIntent = null;
    matrixNotePreviewAnchor = null;
    if (!matrixNotePreview) return;
    matrixNotePreview.hidden = true;
    matrixNotePreview.replaceChildren();
  }

  function cancelMatrixNotePreviewClose() {
    clearTimeout(matrixNotePreviewCloseTimer);
    matrixNotePreviewCloseTimer = 0;
    matrixNotePreviewIntent = null;
  }

  function scheduleMatrixNotePreviewClose() {
    clearTimeout(matrixNotePreviewCloseTimer);
    matrixNotePreviewCloseTimer = setTimeout(hideMatrixNotePreview, 420);
  }

  function renderMatrixNotePreviewContent(content, column, note) {
    var sourceCard = column && column.doc && column.doc.getElementById("note-comment-" + note.note_id);
    if (sourceCard) {
      var header = sourceCard.querySelector(".note-card-header");
      var body = sourceCard.querySelector(".note-card-body");
      if (header) {
        var importedHeader = document.importNode(header, true);
        Array.from(importedHeader.querySelectorAll(".note-card-actions")).forEach(function (action) {
          action.remove();
        });
        content.appendChild(importedHeader);
      }
      if (body) content.appendChild(document.importNode(body, true));
    }
    if (!content.childNodes.length) {
      if (note.header) {
        var fallbackHeader = document.createElement("div");
        fallbackHeader.className = "note-card-header md-note";
        fallbackHeader.innerHTML = IpynbToHtml.markdownToHtml(String(note.header));
        content.appendChild(fallbackHeader);
      }
      var fallbackBody = document.createElement("div");
      fallbackBody.className = "note-card-body md-note";
      fallbackBody.innerHTML = IpynbToHtml.markdownToHtml(String(note.comment || ""));
      content.appendChild(fallbackBody);
    }
  }

  function openMatrixNoteInNotebook(column, note) {
    if (!column || !note) return;
    hideMatrixNotePreview();
    setViewMode("notebooks");
    selectColumn(column.index, true).then(function (activeColumn) {
      var target = activeColumn || column;
      var notebookState = target.win && target.win.__IPYNB_TO_HTML__;
      if (notebookState && typeof notebookState.jumpToNote === "function") {
        notebookState.jumpToNote(note.note_id);
        return;
      }
      var card = target.doc && target.doc.getElementById("note-comment-" + note.note_id);
      if (card && typeof card.scrollIntoView === "function") {
        card.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    });
  }

  function positionMatrixNotePreview(anchor) {
    if (!matrixNotePreview || matrixNotePreview.hidden) return;
    var rect = anchor.getBoundingClientRect();
    var gap = 10;
    matrixNotePreview.style.left = "0px";
    matrixNotePreview.style.top = "0px";
    var width = matrixNotePreview.offsetWidth;
    var height = matrixNotePreview.offsetHeight;
    var direction = rect.right + gap + width <= window.innerWidth - 8 ? "right" : "left";
    var intendedLeft = direction === "right" ? rect.right + gap : rect.left - width - gap;
    var left = Math.max(8, Math.min(intendedLeft, window.innerWidth - width - 8));
    var intendedTop = rect.top + (rect.height - height) / 2;
    var top = Math.max(8, Math.min(intendedTop, window.innerHeight - height - 8));
    matrixNotePreview.dataset.direction = direction;
    matrixNotePreview.style.left = Math.round(left) + "px";
    matrixNotePreview.style.top = Math.round(top) + "px";
  }

  function pointInsideMatrixNotePreview(x, y) {
    if (!matrixNotePreview || matrixNotePreview.hidden) return false;
    var rect = matrixNotePreview.getBoundingClientRect();
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  }

  function matrixNotePreviewIntentResult(intent, x, y) {
    if (pointInsideMatrixNotePreview(x, y)) return "preview";
    var totalTravel = intent.targetX - intent.startX;
    if (!totalTravel) return "outside";
    var progress = (x - intent.startX) / totalTravel;
    if (progress < 0 || progress > 1) return "outside";
    var distance = Math.abs(intent.targetX - x);
    if (distance > intent.lastDistance + 5) return "outside";
    var top = intent.startY + (intent.targetTop - intent.startY) * progress;
    var bottom = intent.startY + (intent.targetBottom - intent.startY) * progress;
    return y >= Math.min(top, bottom) - 12 && y <= Math.max(top, bottom) + 12 ? "corridor" : "outside";
  }

  function beginMatrixNotePreviewIntent(event) {
    if (!matrixNotePreview || matrixNotePreview.hidden || !matrixNotePreviewAnchor) return;
    var popupRect = matrixNotePreview.getBoundingClientRect();
    var direction = matrixNotePreview.dataset.direction || "right";
    var targetX = direction === "right" ? popupRect.left : popupRect.right;
    var hasTravelRoom = direction === "right" ? targetX > event.clientX : targetX < event.clientX;
    if (!hasTravelRoom) {
      scheduleMatrixNotePreviewClose();
      return;
    }
    matrixNotePreviewIntent = {
      startX: event.clientX,
      startY: event.clientY,
      targetX: targetX,
      targetTop: popupRect.top,
      targetBottom: popupRect.bottom,
      lastDistance: Math.abs(targetX - event.clientX),
    };
    scheduleMatrixNotePreviewClose();
  }

  function handleMatrixNotePreviewPointerMove(event) {
    var intent = matrixNotePreviewIntent;
    if (!intent || !matrixNotePreview || matrixNotePreview.hidden) return;
    var result = matrixNotePreviewIntentResult(intent, event.clientX, event.clientY);
    if (result === "preview") {
      cancelMatrixNotePreviewClose();
      return;
    }
    if (result === "corridor") {
      intent.lastDistance = Math.abs(intent.targetX - event.clientX);
      scheduleMatrixNotePreviewClose();
      return;
    }
    hideMatrixNotePreview();
  }

  function showMatrixNotePreview(anchor, column, taskIndex) {
    if (!column || !column.artifact) return;
    var entries = notesForTask(column, taskIndex);
    if (!entries.length) {
      hideMatrixNotePreview();
      return;
    }
    if (!matrixNotePreview) {
      matrixNotePreview = document.createElement("div");
      matrixNotePreview.className = "matrix-note-preview";
      matrixNotePreview.setAttribute("role", "tooltip");
      matrixNotePreview.hidden = true;
      matrixNotePreview.addEventListener("pointerenter", cancelMatrixNotePreviewClose);
      matrixNotePreview.addEventListener("pointerleave", function (event) {
        if (matrixNotePreviewAnchor && event.relatedTarget && matrixNotePreviewAnchor.contains(event.relatedTarget)) return;
        scheduleMatrixNotePreviewClose();
      });
      document.body.appendChild(matrixNotePreview);
    }
    matrixNotePreview.replaceChildren();
    entries.forEach(function (entry) {
      var note = entry.note;
      var item = document.createElement("div");
      item.className = "grade-note-content matrix-note-preview-entry";
      item.setAttribute("role", "button");
      item.tabIndex = 0;
      item.setAttribute("aria-label", "Open note " + String(note.header || note.note_id));
      item.style.setProperty("--note-color", note.color || "#ffe566");
      renderMatrixNotePreviewContent(item, column, note);
      item.addEventListener("click", function (event) {
        if (event.button != null && event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        openMatrixNoteInNotebook(column, note);
      });
      item.addEventListener("keydown", function (event) {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        event.stopPropagation();
        openMatrixNoteInNotebook(column, note);
      });
      item.addEventListener("contextmenu", function (event) {
        event.preventDefault();
        event.stopPropagation();
        openMatrixNoteInNotebook(column, note);
      });
      matrixNotePreview.appendChild(item);
    });
    matrixNotePreviewAnchor = anchor;
    cancelMatrixNotePreviewClose();
    matrixNotePreview.hidden = false;
    positionMatrixNotePreview(anchor);
  }

  document.addEventListener("pointermove", handleMatrixNotePreviewPointerMove);

  function updateMatrixStudent(studentIndex) {
    state.tasks.forEach(function (task, taskIndex) {
      updateMatrixCell(taskIndex, studentIndex);
    });
    updateMatrixSummary(studentIndex);
  }

  function updateMatrixSummary(studentIndex) {
    var column = state.columns[studentIndex];
    var cell = tableView.querySelector('.matrix-summary[data-student-index="' + studentIndex + '"]');
    if (!column || !cell) return;
    var notebookGrade = state.notebookGrades[notebookGradeKey(studentIndex)];
    var ready = !!column.artifact || !!notebookGrade;
    cell.classList.toggle("is-loading", !ready);
    if (!ready) {
      cell.innerHTML = '<span class="matrix-summary-mark">Preparing\u2026</span>';
      return;
    }
    var summary = workGradeSummary(column);
    cell.classList.toggle("is-complete", !summary.ungradedTasks);
    cell.classList.toggle("is-incomplete", !!summary.ungradedTasks);
    cell.innerHTML = '<span class="matrix-summary-mark"></span><span class="matrix-summary-status"></span>';
    cell.querySelector(".matrix-summary-mark").textContent = String(summary.mark) + " points";
    cell.querySelector(".matrix-summary-status").textContent = summary.ungradedTasks
      ? "?/" + String(summary.ungradedPoints) + " left"
      : "Complete";
  }

  function syncMatrixSummaryLayout() {
    var summaries = tableView.querySelector(".matrix-summaries");
    var headings = Array.from(gradeMatrix.querySelectorAll("thead th"));
    if (!summaries || !headings.length) return;
    var widths = headings.map(function (heading) { return heading.getBoundingClientRect().width; });
    summaries.style.gridTemplateColumns = widths.map(function (width) { return width + "px"; }).join(" ");
    summaries.style.width = widths.reduce(function (sum, width) { return sum + width; }, 0) + "px";
  }

  function updateMatrix() {
    if (!gradeMatrix || !gradeMatrix.childNodes.length) return;
    state.columns.forEach(function (column) { updateMatrixStudent(column.index); });
  }

  function renderGradeMatrix() {
    var previousSummaries = tableView.querySelector(".matrix-summaries");
    if (previousSummaries) previousSummaries.remove();
    gradeMatrix.replaceChildren();
    var head = document.createElement("thead");
    var headRow = document.createElement("tr");
    var corner = document.createElement("th");
    corner.className = "task-heading matrix-corner";
    corner.scope = "col";
    var transpose = document.createElement("button");
    transpose.type = "button";
    transpose.className = "matrix-transpose-button";
    transpose.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 18A13 13 0 0 1 18 5"></path><path d="M18 1l4 4-4 4"></path><path d="M1 18l4 4 4-4"></path></svg>';
    transpose.title = state.matrixTransposed ? "Show tasks as rows" : "Transpose table";
    transpose.setAttribute("aria-label", transpose.title);
    transpose.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      state.matrixTransposed = !state.matrixTransposed;
      hideMatrixNotePreview();
      renderGradeMatrix();
    });
    var cornerLabel = document.createElement("span");
    cornerLabel.className = "matrix-header-label";
    cornerLabel.textContent = state.matrixTransposed ? "Student × task" : "Task × student";
    corner.append(transpose, cornerLabel);
    headRow.appendChild(corner);
    var headerItems = state.matrixTransposed ? state.tasks : state.columns;
    headerItems.forEach(function (item, headerIndex) {
      var th = document.createElement("th");
      th.scope = "col";
      var label = document.createElement("span");
      label.className = "matrix-header-label";
      label.textContent = state.matrixTransposed
        ? item.title + " · " + item.points + " points"
        : item.name;
      th.title = label.textContent;
      th.appendChild(label);
      headRow.appendChild(th);
    });
    head.appendChild(headRow);
    gradeMatrix.appendChild(head);
    var body = document.createElement("tbody");
    var rowItems = state.matrixTransposed ? state.columns : state.tasks;
    rowItems.forEach(function (item, rowIndex) {
      var row = document.createElement("tr");
      var heading = document.createElement("th");
      heading.className = "task-heading";
      heading.scope = "row";
      heading.textContent = state.matrixTransposed
        ? item.name
        : item.title + " · " + item.points + " points";
      row.appendChild(heading);
      headerItems.forEach(function (_item, columnIndex) {
        var taskIndex = state.matrixTransposed ? columnIndex : rowIndex;
        var studentIndex = state.matrixTransposed ? rowIndex : columnIndex;
        var td = document.createElement("td");
        var button = document.createElement("button");
        button.type = "button";
        button.className = "matrix-cell is-loading";
        button.dataset.taskIndex = String(taskIndex);
        button.dataset.studentIndex = String(studentIndex);
        button.innerHTML = '<strong class="matrix-cell-grade"></strong>' +
          '<span class="matrix-cell-notes"></span>';
        button.addEventListener("click", function () {
          openMatrixCellDetails(taskIndex, studentIndex);
        });
        var notesLabel = button.querySelector(".matrix-cell-notes");
        notesLabel.addEventListener("pointerenter", function () {
          cancelMatrixNotePreviewClose();
          showMatrixNotePreview(notesLabel, state.columns[studentIndex], taskIndex);
        });
        notesLabel.addEventListener("pointerleave", beginMatrixNotePreviewIntent);
        notesLabel.addEventListener("focus", function () {
          cancelMatrixNotePreviewClose();
          showMatrixNotePreview(notesLabel, state.columns[studentIndex], taskIndex);
        });
        notesLabel.addEventListener("blur", hideMatrixNotePreview);
        td.appendChild(button);
        row.appendChild(td);
      });
      body.appendChild(row);
    });
    gradeMatrix.appendChild(body);
    var summaries = document.createElement("div");
    summaries.className = "matrix-summaries";
    summaries.setAttribute("aria-label", state.matrixTransposed ? "Task maximums" : "Grade summaries by student");
    var summarySpacer = document.createElement("div");
    summarySpacer.className = "matrix-summary-spacer";
    summarySpacer.setAttribute("aria-hidden", "true");
    summaries.appendChild(summarySpacer);
    var summaryItems = state.matrixTransposed ? state.tasks : state.columns;
    summaryItems.forEach(function (item, summaryIndex) {
      var summary = document.createElement("div");
      summary.className = "matrix-summary is-loading";
      summary.dataset.studentIndex = String(state.matrixTransposed ? -1 : summaryIndex);
      summary.innerHTML = state.matrixTransposed
        ? '<span class="matrix-summary-mark">' + String(item.points) + ' max</span>'
        : '<span class="matrix-summary-mark">Preparing\u2026</span>';
      summaries.appendChild(summary);
    });
    tableView.appendChild(summaries);
    syncMatrixSummaryLayout();
    requestAnimationFrame(syncMatrixSummaryLayout);
    updateMatrix();
  }

  function prepareGradeMatrix() {
    var generation = ++state.tableGeneration;
    return state.columns.reduce(function (promise, column) {
      return promise.then(function () {
        if (generation !== state.tableGeneration || state.viewMode !== "table") return null;
        return ensureArtifact(column).then(function () {
          if (generation !== state.tableGeneration) return null;
          updateMatrixStudent(column.index);
          if (column.index !== state.activeIndex) releaseHeavyNotebook(column, true);
          return column;
        });
      });
    }, Promise.resolve()).catch(function (error) {
      if (generation === state.tableGeneration) showToast(error.message);
    });
  }

  function setViewMode(mode) {
    var table = mode === "table";
    state.viewMode = table ? "table" : "notebooks";
    tableView.hidden = !table;
    columnsViewport.hidden = table;
    toggleTableView.textContent = table ? "Notebook view" : "Table view";
    toggleTableView.title = (table ? "Show notebook view" : "Show table view") + " (Ctrl+Shift+M)";
    toggleTableView.setAttribute("aria-keyshortcuts", "Control+Shift+M");
    toggleTableView.setAttribute("aria-pressed", table ? "true" : "false");
    if (table) {
      state.warmGeneration += 1;
      state.preloadGeneration += 1;
      state.regionWarmGeneration += 1;
      clearTimeout(state.regionWarmTimer);
      state.regionWarmTimer = 0;
      cancelWarmOutputSweep();
      renderGradeMatrix();
      prepareGradeMatrix();
    } else {
      state.tableGeneration += 1;
      alignColumnsToSelected();
      if (!app.hidden) scheduleWarmNeighborhood();
    }
  }

  function nearestLogicalCellId(artifact, logicalIndex) {
    var byLogical = artifact.cellIdByLogicalIndex || {};
    if (byLogical[logicalIndex] != null) return byLogical[logicalIndex];
    var keys = Object.keys(byLogical).map(Number);
    if (!keys.length) return null;
    var nearest = keys.reduce(function (best, value) {
      return Math.abs(value - logicalIndex) < Math.abs(best - logicalIndex) ? value : best;
    }, keys[0]);
    return byLogical[nearest];
  }

  function nextFrame(win) {
    return new Promise(function (resolve) {
      if (win && typeof win.requestAnimationFrame === "function") win.requestAnimationFrame(function () { resolve(); });
      else setTimeout(resolve, 16);
    });
  }

  function cellSelector(column, cellId) {
    var escaped = column.win.CSS && column.win.CSS.escape
      ? column.win.CSS.escape(String(cellId))
      : String(cellId).replace(/["\\]/g, "\\$&");
    return 'section.cell[data-cell-id="' + escaped + '"]';
  }

  function scrollToCellId(column, cellId) {
    if (!column || !column.doc || cellId == null) return null;
    var cell = column.doc.querySelector(cellSelector(column, cellId));
    if (!cell) return null;
    var top = cell.getBoundingClientRect().top + scrollElement(column).scrollTop - 12;
    scrollElement(column).scrollTop = Math.max(0, top);
    return cell;
  }

  function settleFramePosition(column, cellId, coordinate) {
    var previous = "";
    var stable = 0;
    var attempts = 0;
    function position() {
      if (coordinate) scrollToLogical(column, coordinate);
      else scrollToCellId(column, cellId);
    }
    position();
    function sample() {
      return nextFrame(column.win).then(function () {
        position();
        var scroller = scrollElement(column);
        var target = cellId == null ? null : column.doc.querySelector(cellSelector(column, cellId));
        var signature = Math.round(scroller.scrollHeight) + ":" + (target ? Math.round(target.getBoundingClientRect().top * 10) : 0);
        stable = signature === previous ? stable + 1 : 0;
        previous = signature;
        attempts += 1;
        if (stable >= 2 || attempts >= 12) return column;
        return sample();
      });
    }
    return sample();
  }

  function instantiateArtifactHtml(artifact, column, cellId) {
    var initialIndex = artifact.cellIndexById && artifact.cellIndexById[String(cellId)];
    var initialNumber = initialIndex == null ? "null" : String(initialIndex + 1);
    var notesJson = JSON.stringify(column.notes || []).replace(/<\//g, "<\\/");
    return artifact.html
      .replace('"initialCellNumber":null', '"initialCellNumber":' + initialNumber)
      .replace('"notes":[],"allowNotes"', '"notes":' + notesJson + ',"allowNotes"')
      .replace('"diffInitialMode":"filtered"', '"diffInitialMode":' + JSON.stringify(column.diffMode || "filtered"));
  }

  function ensureLightFrame(column, cellId) {
    if (column.doc && column.iframe) return Promise.resolve(column);
    if (column.framePromise) return column.framePromise;
    if (column.loadCancel) column.loadCancel();
    column.shell.classList.add("loading");
    column.framePromise = ensureArtifact(column).then(function (artifact) {
      var iframe = document.createElement("iframe");
      iframe.title = column.name + " lightweight diff";
      iframe.style.visibility = "hidden";
      column.iframe = iframe;
      column.host.replaceChildren(iframe);
      return new Promise(function (resolve, reject) {
        var settled = false;
        var started = false;
        var poll = 0;
        function finish(value, error) {
          if (settled) return;
          settled = true;
          clearInterval(poll);
          iframe.removeEventListener("load", onLoad);
          if (column.loadCancel === cancel) column.loadCancel = null;
          column.framePromise = null;
          column.shell.classList.remove("loading");
          if (error) {
            if (column.iframe === iframe) {
              column.iframe = null;
              column.doc = null;
              column.win = null;
            }
            iframe.remove();
            reject(error);
          } else resolve(value);
        }
        function cancel() {
          if (column.iframe === iframe) {
            column.iframe = null;
            column.doc = null;
            column.win = null;
          }
          iframe.remove();
          finish(null);
        }
        function start() {
          if (settled || started) return;
          if (!iframe.isConnected) { cancel(); return; }
          var notebookState = iframe.contentWindow && iframe.contentWindow.__IPYNB_TO_HTML__;
          if (!notebookState || typeof notebookState.measureDeferredOutput !== "function") return;
          started = true;
          try { configureFrame(column, cellId); }
          catch (error) { finish(null, error); return; }
          notebookState = column.win.__IPYNB_TO_HTML__;
          var initialReady = notebookState.lifecycle && notebookState.lifecycle.initialViewReady;
          var ready = initialReady ? Promise.resolve(initialReady).catch(function () {}) : Promise.resolve();
          scrollToCellId(column, cellId);
          ready.then(function () {
            if (!iframe.isConnected) { cancel(); return null; }
            return settleFramePosition(column, cellId, null);
          }).then(function (value) {
            if (value && iframe.isConnected) {
              finish(column);
            }
          }, function (error) { finish(null, error); });
        }
        function onLoad() { start(); }
        column.loadCancel = cancel;
        iframe.addEventListener("load", onLoad);
        iframe.srcdoc = instantiateArtifactHtml(artifact, column, cellId);
        poll = setInterval(start, 100);
      });
    }).catch(function (error) {
      column.framePromise = null;
      column.shell.classList.remove("loading");
      throw error;
    });
    return column.framePromise;
  }

  function cancelHydration(column) {
    if (!column) return;
    column.hydrationGeneration += 1;
    if (column.hydrationTimer) {
      clearTimeout(column.hydrationTimer);
      if (typeof cancelIdleCallback === "function") cancelIdleCallback(column.hydrationTimer);
      column.hydrationTimer = 0;
    }
  }

  function deferredDescriptor(column, id) {
    var outputs = column.artifact && column.artifact.heavyOutputs || [];
    for (var i = 0; i < outputs.length; i++) {
      if (outputs[i].id === id) return outputs[i];
    }
    return null;
  }

  function deferredSlot(column, descriptor) {
    if (!column.doc || !descriptor) return null;
    var selector = '[data-deferred-output-id="' + String(descriptor.id).replace(/["\\]/g, "\\$&") + '"]';
    return column.doc.querySelector(selector);
  }

  function deferredSlotWidth(column, descriptor) {
    var slot = deferredSlot(column, descriptor);
    if (!slot) return 1;
    var parent = slot.parentElement;
    var available = parent && (parent.clientWidth || parent.getBoundingClientRect().width);
    return Math.max(1, available || slot.clientWidth || slot.getBoundingClientRect().width || 1);
  }

  function exactOutputDimensions(column, descriptor, width) {
    var entry = column.outputHeights[descriptor.id];
    if (!entry || !(entry.displayedHeight > 0) || !(entry.width > 0)) return null;
    if (Math.abs(entry.width - width) > 2) return null;
    return {
      width: Math.max(1, Math.ceil(entry.width)),
      height: Math.max(1, Math.ceil(entry.displayedHeight)),
    };
  }

  function applyMeasuredDimensions(column, descriptor, dimensions) {
    var slot = deferredSlot(column, descriptor);
    if (!slot || !dimensions || !(dimensions.width > 0) || !(dimensions.height > 0)) return;
    var oldHeight = Math.max(1, slot.getBoundingClientRect().height);
    var rect = slot.getBoundingClientRect();
    var preserve = column.index === state.activeIndex && column.iframe &&
      column.iframe.style.visibility !== "hidden";
    var coordinate = preserve && rect.bottom >= 0 && rect.top <= column.win.innerHeight
      ? logicalCoordinate(column)
      : null;
    var notebookState = column.win && column.win.__IPYNB_TO_HTML__;
    if (notebookState && typeof notebookState.lockDeferredOutputDimensions === "function") {
      notebookState.lockDeferredOutputDimensions(descriptor, dimensions);
    } else {
      slot.dataset.deferredOutputLayout = "locked";
      slot.style.width = Math.ceil(dimensions.width) + "px";
      slot.style.height = Math.ceil(dimensions.height) + "px";
    }
    if (!preserve || Math.abs(dimensions.height - oldHeight) < 2) return;
    if (rect.bottom < 0) scrollElement(column).scrollTop += dimensions.height - oldHeight;
    else if (coordinate) scrollToLogical(column, coordinate);
  }

  function normalizeHydratedOutputLayouts(column) {
    if (!column || !column.doc) return;
    var preserve = column.index === state.activeIndex && column.iframe &&
      column.iframe.style.visibility !== "hidden";
    var coordinate = preserve ? logicalCoordinate(column) : null;
    (column.artifact && column.artifact.heavyOutputs || []).forEach(function (descriptor) {
      var width = deferredSlotWidth(column, descriptor);
      var dimensions = exactOutputDimensions(column, descriptor, width);
      if (dimensions) applyMeasuredDimensions(column, descriptor, dimensions);
    });
    if (coordinate) scrollToLogical(column, coordinate);
  }

  function displayedOutputHeight(column, descriptor) {
    var slot = deferredSlot(column, descriptor);
    if (!slot) return null;
    var height = Math.max(1, Math.ceil(slot.getBoundingClientRect().height));
    return height;
  }

  function applyCachedOutputHeights(column) {
    (column.artifact && column.artifact.heavyOutputs || []).forEach(function (descriptor) {
      var width = deferredSlotWidth(column, descriptor);
      var dimensions = exactOutputDimensions(column, descriptor, width);
      if (dimensions) applyMeasuredDimensions(column, descriptor, dimensions);
    });
  }

  function measureOutputDimensions(column, descriptor) {
    return ensureOutputHeightCache(column).then(function () {
      var width = deferredSlotWidth(column, descriptor);
      var cached = exactOutputDimensions(column, descriptor, width);
      if (cached) {
        applyMeasuredDimensions(column, descriptor, cached);
        return cached;
      }
      var notebookState = column.win && column.win.__IPYNB_TO_HTML__;
      if (!notebookState || typeof notebookState.measureDeferredOutput !== "function") {
        throw new Error("The notebook output measurer is unavailable.");
      }
      return notebookState.measureDeferredOutput(descriptor, descriptor, width, {
        displayed: true,
        retainPrepared: false,
      }).then(function (measurement) {
        if (!measurement || !(measurement.displayedHeight > 0)) {
          throw new Error("Could not measure notebook output " + descriptor.id + ".");
        }
        var slot = deferredSlot(column, descriptor);
        var computed = slot && column.win.getComputedStyle(slot);
        var borderHeight = computed
          ? (parseFloat(computed.borderTopWidth) || 0) + (parseFloat(computed.borderBottomWidth) || 0)
          : 0;
        column.outputHeights[descriptor.id] = {
          width: measurement.width,
          displayedHeight: Math.ceil(measurement.displayedHeight + borderHeight),
        };
        persistOutputHeights(column);
        var dimensions = exactOutputDimensions(column, descriptor, measurement.width);
        applyMeasuredDimensions(column, descriptor, dimensions);
        return dimensions;
      });
    });
  }

  function hydrateOutput(column, descriptor, shouldContinue) {
    if (column.hydratedOutputs.has(descriptor.id)) return Promise.resolve(descriptor);
    if (column.outputPromises[descriptor.id]) return column.outputPromises[descriptor.id];
    if (shouldContinue && !shouldContinue()) return Promise.resolve(null);
    var frameDocument = column.doc;
    var promise = measureOutputDimensions(column, descriptor).then(function (dimensions) {
      if (!column.doc || column.doc !== frameDocument) return null;
      if (shouldContinue && !shouldContinue() && !column.isWarm) return null;
      var notebookState = column.win && column.win.__IPYNB_TO_HTML__;
      if (!notebookState || typeof notebookState.hydrateDeferredOutput !== "function") return null;
      return Promise.resolve(notebookState.hydrateDeferredOutput(
        descriptor,
        descriptor,
        dimensions.height
      )).then(function (result) {
        if (!column.doc || column.doc !== frameDocument) return null;
        applyMeasuredDimensions(column, descriptor, dimensions);
        column.hydratedOutputs.add(descriptor.id);
        return descriptor;
      });
    }).finally(function () {
      if (column.outputPromises[descriptor.id] === promise) delete column.outputPromises[descriptor.id];
    });
    column.outputPromises[descriptor.id] = promise;
    return promise;
  }

  function dehydrateColumn(column) {
    if (!column || !column.doc || !column.win) return;
    cancelHydration(column);
    var generation = column.hydrationGeneration;
    var notebookState = column.win.__IPYNB_TO_HTML__;
    if (!notebookState || typeof notebookState.dehydrateDeferredOutput !== "function") return;
    var ids = Array.from(column.hydratedOutputs);
    function batch(deadline) {
      if (generation !== column.hydrationGeneration || column.index === state.activeIndex || column.isWarm || !column.doc) return;
      var count = 0;
      while (ids.length && count < 4 && (!deadline || deadline.timeRemaining() > 2)) {
        var id = ids.shift();
        var descriptor = deferredDescriptor(column, id);
        if (descriptor) {
          notebookState.dehydrateDeferredOutput(
            descriptor,
            displayedOutputHeight(column, descriptor) || descriptor.height
          );
        }
        column.hydratedOutputs.delete(id);
        count += 1;
      }
      if (!ids.length) return;
      if (typeof requestIdleCallback === "function") requestIdleCallback(batch, { timeout: 250 });
      else setTimeout(function () { batch(null); }, 16);
    }
    setTimeout(function () { batch(null); }, 0);
  }

  function invalidateChangedOutputWidths(column) {
    if (!column || !column.doc || !column.win) return;
    var changed = false;
    (column.artifact && column.artifact.heavyOutputs || []).forEach(function (descriptor) {
      var id = descriptor.id;
      var entry = column.outputHeights[id];
      if (!descriptor || !entry || Math.abs(entry.width - deferredSlotWidth(column, descriptor)) <= 16) return;
      var notebookState = column.win && column.win.__IPYNB_TO_HTML__;
      if (notebookState && typeof notebookState.unlockDeferredOutputDimensions === "function") {
        notebookState.unlockDeferredOutputDimensions(descriptor);
      }
      delete column.outputHeights[id];
      changed = true;
    });
    normalizeHydratedOutputLayouts(column);
    if (changed) persistOutputHeights(column);
  }

  function outputDistanceFromViewport(column, descriptor) {
    if (!column.doc) return Number.POSITIVE_INFINITY;
    var slot = deferredSlot(column, descriptor);
    if (!slot) return Number.POSITIVE_INFINITY;
    var rect = slot.getBoundingClientRect();
    var viewportHeight = column.win.innerHeight || column.doc.documentElement.clientHeight || 0;
    if (rect.bottom >= 0 && rect.top <= viewportHeight) return 0;
    return rect.top > viewportHeight ? rect.top - viewportHeight : -rect.bottom;
  }

  function hydrationOrder(column) {
    return (column.artifact && column.artifact.heavyOutputs || []).filter(function (descriptor) {
      return !column.hydratedOutputs.has(descriptor.id);
    }).map(function (descriptor, index) {
      return { descriptor: descriptor, distance: outputDistanceFromViewport(column, descriptor), index: index };
    }).sort(function (a, b) {
      return a.distance - b.distance || a.index - b.index;
    });
  }

  function scheduleHydration(column, immediate) {
    if (!column || column.index !== state.activeIndex || !column.doc || !column.win) return;
    cancelHydration(column);
    var generation = column.hydrationGeneration;
    function turn() {
      column.hydrationTimer = 0;
      if (generation !== column.hydrationGeneration || column.index !== state.activeIndex) return;
      var next = hydrationOrder(column)[0];
      if (!next || !Number.isFinite(next.distance)) return;
      hydrateOutput(column, next.descriptor, function () {
        return generation === column.hydrationGeneration && column.index === state.activeIndex;
      }).then(function () {
        if (generation !== column.hydrationGeneration || column.index !== state.activeIndex) return;
        scheduleTurn(next.distance === 0);
      }, function () {
        if (generation === column.hydrationGeneration) scheduleTurn(false);
      });
    }
    function scheduleTurn(urgent) {
      if (generation !== column.hydrationGeneration || column.hydrationTimer) return;
      if (urgent || immediate) {
        column.hydrationTimer = setTimeout(turn, 0);
        immediate = false;
      } else if (typeof requestIdleCallback === "function") {
        column.hydrationTimer = requestIdleCallback(turn, { timeout: 700 });
      } else column.hydrationTimer = setTimeout(turn, 40);
    }
    scheduleTurn(!!immediate);
  }

  function positionColumn(column, cellId, coordinate) {
    if (coordinate) scrollToLogical(column, coordinate);
    else scrollToCellId(column, cellId);
  }

  function outputsNearViewport(column, extraScreens) {
    var range = (column.win.innerHeight || column.doc.documentElement.clientHeight || 0) * Math.max(0, Number(extraScreens) || 0);
    return hydrationOrder(column).filter(function (entry) {
      return entry.distance <= range;
    }).map(function (entry) { return entry.descriptor; });
  }

  function outputsWithNoteAnchors(column) {
    return (column.artifact && column.artifact.heavyOutputs || []).filter(function (descriptor) {
      if (String(descriptor && descriptor.html || "").indexOf("data-note=") >= 0) return true;
      return (column.notes || []).some(function (note) {
        return (note.anchors || []).some(function (anchor) {
          return anchor.target === "output" &&
            String(anchor.cell_id) === String(descriptor.cellId) &&
            Number(anchor.output_index || 0) === Number(descriptor.outputIndex || 0);
        });
      });
    });
  }

  function ensureCompleteOutputDimensionCache(column, shouldContinue) {
    var descriptors = column.artifact && column.artifact.heavyOutputs || [];
    var nextOutput = 0;
    function measureNextBatch() {
      if (shouldContinue && !shouldContinue()) return Promise.resolve(null);
      var batch = descriptors.slice(nextOutput, nextOutput + 4);
      nextOutput += batch.length;
      if (!batch.length) return Promise.resolve();
      return Promise.all(batch.map(function (descriptor) {
        return measureOutputDimensions(column, descriptor);
      })).then(measureNextBatch);
    }
    return ensureOutputHeightCache(column).then(function () {
      return measureNextBatch();
    }).then(function () {
      if (shouldContinue && !shouldContinue()) return null;
      applyCachedOutputHeights(column);
      return column;
    });
  }

  function prepareColumnForReveal(column, cellId, coordinate, generation) {
    return ensureCompleteOutputDimensionCache(column, function () {
      return generation === state.openGeneration;
    }).then(function () {
      if (generation !== state.openGeneration) return null;
      positionColumn(column, cellId, coordinate);
      var pass = 0;
      function preparePass() {
        if (generation !== state.openGeneration) return null;
        positionColumn(column, cellId, coordinate);
        var candidates = outputsNearViewport(column, 1);
        if (!candidates.length || pass >= 4) return column;
        pass += 1;
        return candidates.reduce(function (promise, descriptor) {
          return promise.then(function () {
            if (generation !== state.openGeneration) return null;
            return hydrateOutput(column, descriptor, function () {
              return generation === state.openGeneration;
            }).then(function () {
              positionColumn(column, cellId, coordinate);
            });
          });
        }, Promise.resolve()).then(preparePass);
      }
      return outputsWithNoteAnchors(column).reduce(function (promise, descriptor) {
        return promise.then(function () {
          if (generation !== state.openGeneration) return null;
          return hydrateOutput(column, descriptor, function () {
            return generation === state.openGeneration;
          }).then(function () { positionColumn(column, cellId, coordinate); });
        });
      }, Promise.resolve()).then(preparePass).then(function () {
        if (generation !== state.openGeneration) return null;
        var notebookState = column.win && column.win.__IPYNB_TO_HTML__;
        if (notebookState && typeof notebookState.applyClientHighlights === "function") {
          notebookState.applyClientHighlights();
        }
        column.win.dispatchEvent(new column.win.Event("resize"));
        return nextFrame(column.win).then(function () { return nextFrame(column.win); });
      }).then(function () { return column; });
    });
  }

  function prepareDecodedColumnRegion(column, cellId, coordinate, shouldContinue) {
    return ensureOutputHeightCache(column).then(function () {
      if (shouldContinue && !shouldContinue()) return null;
      applyCachedOutputHeights(column);
      positionColumn(column, cellId, coordinate);
      var pass = 0;
      function preparePass() {
        if (shouldContinue && !shouldContinue()) return null;
        var latestCoordinate = state.basePosition || coordinate;
        positionColumn(column, cellId, latestCoordinate);
        var candidates = outputsNearViewport(column, 1);
        if (!candidates.length || pass >= 3) return column;
        pass += 1;
        return candidates.reduce(function (promise, descriptor) {
          return promise.then(function () {
            if (shouldContinue && !shouldContinue()) return null;
            return hydrateOutput(column, descriptor, shouldContinue).then(function () {
              positionColumn(column, cellId, state.basePosition || latestCoordinate);
            });
          });
        }, Promise.resolve()).then(preparePass);
      }
      return preparePass();
    });
  }

  function precalculateColumnRegion(column, cellId, coordinate, generation) {
    function shouldContinue() {
      return generation === state.warmGeneration && column.isWarm && !!column.doc;
    }
    return ensureCompleteOutputDimensionCache(column, shouldContinue).then(function () {
      if (!shouldContinue()) return null;
      return prepareDecodedColumnRegion(column, cellId, coordinate, shouldContinue);
    });
  }

  function cancelWarmOutputSweep() {
    if (!state.warmSweepTimer) return;
    clearTimeout(state.warmSweepTimer);
    if (typeof cancelIdleCallback === "function") cancelIdleCallback(state.warmSweepTimer);
    state.warmSweepTimer = 0;
  }

  function scheduleWarmOutputSweep(generation) {
    cancelWarmOutputSweep();
    function queueTurn() {
      if (generation !== state.warmGeneration || state.warmSweepTimer) return;
      if (typeof requestIdleCallback === "function") {
        state.warmSweepTimer = requestIdleCallback(turn, { timeout: 900 });
      } else state.warmSweepTimer = setTimeout(function () { turn(null); }, 60);
    }
    function turn() {
      state.warmSweepTimer = 0;
      if (generation !== state.warmGeneration) return;
      var candidates = [];
      state.columns.forEach(function (column) {
        if (!column.isWarm || column.index === state.activeIndex || !column.doc) return;
        var next = hydrationOrder(column)[0];
        if (!next || !Number.isFinite(next.distance)) return;
        var screen = column.win.innerHeight || column.doc.documentElement.clientHeight || 1;
        candidates.push({
          column: column,
          descriptor: next.descriptor,
          score: next.distance + Math.abs(column.index - state.activeIndex) * screen * 2,
        });
      });
      candidates.sort(function (a, b) { return a.score - b.score; });
      var next = candidates[0];
      if (!next) return;
      hydrateOutput(next.column, next.descriptor, function () {
        return generation === state.warmGeneration && next.column.isWarm && !!next.column.doc;
      }).then(function () {
        if (next.column.doc && state.basePosition) scrollToLogical(next.column, state.basePosition);
        queueTurn();
      }, queueTurn);
    }
    queueTurn();
  }

  function warmMountedRegions(generation) {
    var active = state.activeIndex;
    var direction = state.navigationDirection < 0 ? -1 : 1;
    var order = [];
    for (var distance = 1; distance <= 2; distance++) {
      var first = active + direction * distance;
      var second = active - direction * distance;
      if (first >= 0 && first < state.columns.length) order.push(first);
      if (second >= 0 && second < state.columns.length) order.push(second);
    }
    return order.reduce(function (promise, index) {
      return promise.then(function () {
        if (generation !== state.regionWarmGeneration) return null;
        var column = state.columns[index];
        if (!column || !column.isWarm || !column.doc || !column.artifact) return null;
        var coordinate = state.basePosition || {
          logicalIndex: state.currentLogicalIndex,
          progress: 0,
        };
        var cellId = nearestLogicalCellId(column.artifact, coordinate.logicalIndex);
        return prepareDecodedColumnRegion(column, cellId, coordinate, function () {
          return generation === state.regionWarmGeneration && column.isWarm && !!column.doc;
        });
      });
    }, Promise.resolve()).then(function () {
      if (generation === state.regionWarmGeneration) scheduleWarmOutputSweep(state.warmGeneration);
    });
  }

  function scheduleRegionWarmNeighborhood() {
    clearTimeout(state.regionWarmTimer);
    cancelWarmOutputSweep();
    var generation = ++state.regionWarmGeneration;
    state.regionWarmTimer = setTimeout(function () {
      state.regionWarmTimer = 0;
      warmMountedRegions(generation).catch(function (error) {
        if (generation === state.regionWarmGeneration) showToast(error.message);
      });
    }, 220);
  }

  function destroyColumnShell(column, placeholder, retainArtifact) {
    if (!column) return;
    currentColumnNotes(column);
    cancelHydration(column);
    if (column.loadCancel) column.loadCancel();
    column.loadCancel = null;
    column.framePromise = null;
    column.doc = null;
    column.win = null;
    column.notebookGradeStatus = null;
    column.notebookGradeButton = null;
    resetColumnDomMaps(column);
    if (column.iframe) column.iframe.remove();
    column.iframe = null;
    column.hydratedOutputs.clear();
    column.outputPromises = Object.create(null);
    if (column.host) {
      column.host.innerHTML = '<div class="notebook-placeholder">' +
        (placeholder || "Rendered document is cached and will reopen here.") + "</div>";
    }
    if (column.index !== state.activeIndex && !retainArtifact) column.artifact = null;
    releaseHeavyNotebook(column);
  }

  function preloadIdleTurn() {
    return new Promise(function (resolve) {
      if (typeof requestIdleCallback === "function") requestIdleCallback(function () { resolve(); }, { timeout: 500 });
      else setTimeout(resolve, 50);
    });
  }

  function preloadPriorityOrder() {
    var active = state.activeIndex;
    var direction = state.navigationDirection < 0 ? -1 : 1;
    var order = [];
    function add(index) {
      if (index >= 0 && index < state.columns.length && index !== active && order.indexOf(index) < 0) order.push(index);
    }
    for (var distance = 1; distance < state.columns.length; distance++) {
      add(active + direction * distance);
      add(active - direction * distance);
    }
    return order;
  }

  function preloadNotebookColumn(column, generation) {
    function current() {
      return generation === state.preloadGeneration && column.index !== state.activeIndex && !column.isWarm;
    }
    if (!current()) return Promise.resolve(null);
    return ensureArtifact(column).then(function (artifact) {
      if (!current()) return null;
      var cellId = nearestLogicalCellId(artifact, state.currentLogicalIndex);
      return ensureLightFrame(column, cellId).then(function () {
        if (!current()) return null;
        return ensureCompleteOutputDimensionCache(column, current);
      }).then(function (prepared) {
        if (!prepared || !current()) return null;
        destroyColumnShell(column, "Notebook is prepared and will reopen here.", true);
        return column;
      });
    });
  }

  function scheduleNotebookPreloading() {
    var generation = ++state.preloadGeneration;
    var order = preloadPriorityOrder();
    order.reduce(function (promise, index) {
      return promise.then(preloadIdleTurn).then(function () {
        if (generation !== state.preloadGeneration) return null;
        var column = state.columns[index];
        if (!column || column.isWarm || column.index === state.activeIndex) return null;
        return preloadNotebookColumn(column, generation);
      });
    }, Promise.resolve()).catch(function (error) {
      if (generation === state.preloadGeneration && window.console) console.warn("Notebook preload failed:", error);
    });
  }

  function scheduleWarmNeighborhood() {
    if (!state.columns.length) return;
    cancelWarmOutputSweep();
    clearTimeout(state.regionWarmTimer);
    state.regionWarmTimer = 0;
    state.regionWarmGeneration += 1;
    var generation = ++state.warmGeneration;
    var active = state.activeIndex;
    var activeCoordinate = state.basePosition || logicalCoordinate(state.columns[active]) || {
      logicalIndex: state.currentLogicalIndex,
      progress: 0,
    };
    var direction = state.navigationDirection < 0 ? -1 : 1;
    var order = [];
    for (var distance = 1; distance <= 2; distance++) {
      var first = active + direction * distance;
      var second = active - direction * distance;
      if (first >= 0 && first < state.columns.length) order.push(first);
      if (second >= 0 && second < state.columns.length) order.push(second);
    }
    var wanted = new Set([active].concat(order));
    state.columns.forEach(function (column) { column.isWarm = wanted.has(column.index); });
    state.columns.forEach(function (column) {
      if (!wanted.has(column.index) && column.iframe) destroyColumnShell(column);
    });
    order.reduce(function (promise, index) {
      return promise.then(function () {
        return preloadIdleTurn();
      }).then(function () {
        if (generation !== state.warmGeneration) return null;
        var column = state.columns[index];
        return ensureArtifact(column).then(function (artifact) {
          if (generation !== state.warmGeneration) return null;
          var cellId = nearestLogicalCellId(artifact, state.currentLogicalIndex);
          return ensureLightFrame(column, cellId).then(function () {
            if (generation !== state.warmGeneration) return null;
            return precalculateColumnRegion(column, cellId, activeCoordinate, generation).then(function () {
              if (generation !== state.warmGeneration) return null;
              scrollToLogical(column, state.basePosition || activeCoordinate);
              if (column.index !== state.activeIndex) column.iframe.style.visibility = "visible";
              releaseHeavyNotebook(column, true);
              applyGradeDecoration();
              alignColumnsToSelected();
              return column;
            });
          });
        });
      });
    }, Promise.resolve()).then(function () {
      if (generation === state.warmGeneration) {
        scheduleWarmOutputSweep(generation);
        scheduleNotebookPreloading();
      }
    }).catch(function (error) {
      if (generation === state.warmGeneration) showToast(error.message);
    });
  }

  function scrollElement(column) {
    return column.doc.scrollingElement || column.doc.documentElement;
  }

  function elementBounds(column, elements) {
    if (!elements || !elements.length) return null;
    var scrollTop = scrollElement(column).scrollTop;
    var first = elements[0].getBoundingClientRect();
    var last = elements[elements.length - 1].getBoundingClientRect();
    return { top: first.top + scrollTop, bottom: last.bottom + scrollTop };
  }

  function logicalCoordinate(column) {
    if (!column || !column.doc) return null;
    var scroller = scrollElement(column);
    var anchor = scroller.scrollTop + column.win.innerHeight * 0.28;
    var cell = cellNearReadingPosition(column, false);
    if (!cell) return null;
    var logicalIndex = Number(cell.dataset.logicalIndex);
    var bounds = elementBounds(column, column.groups[logicalIndex]);
    if (!bounds) return null;
    var height = Math.max(1, bounds.bottom - bounds.top);
    return {
      logicalIndex: logicalIndex,
      progress: Math.max(0, Math.min(1, (anchor - bounds.top) / height)),
    };
  }

  function scrollToLogical(column, coordinate) {
    if (!column || !coordinate) return Promise.resolve(null);
    if (!column.doc) return Promise.resolve(null);
    var keys = Object.keys(column.groups).map(Number).sort(function (a, b) { return a - b; });
    if (!keys.length) return;
    var key = coordinate.logicalIndex;
    if (!column.groups[key]) {
      key = keys.reduce(function (best, value) {
        return Math.abs(value - coordinate.logicalIndex) < Math.abs(best - coordinate.logicalIndex) ? value : best;
      }, keys[0]);
    }
    var bounds = elementBounds(column, column.groups[key]);
    if (!bounds) return;
    var height = Math.max(1, bounds.bottom - bounds.top);
    var top = bounds.top + coordinate.progress * height - column.win.innerHeight * 0.28;
    scrollElement(column).scrollTop = Math.max(0, top);
    return Promise.resolve(column);
  }

  function synchronizeFromSelected() {
    var active = state.columns[state.activeIndex];
    if (!active || !active.doc) return;
    var coordinate = logicalCoordinate(active);
    if (!coordinate) return;
    state.basePosition = coordinate;
    state.currentLogicalIndex = coordinate.logicalIndex;
    state.syncing = true;
    try {
      state.columns.forEach(function (column) {
        if (column.index === state.activeIndex || !column.doc) return;
        scrollToLogical(column, coordinate);
      });
    } finally {
      state.syncing = false;
    }
  }

  function alignColumnsToSelected() {
    state.columns.forEach(function (column) {
      if (!column.doc) return;
      column.doc.body.classList.toggle("grader-active-column", column.index === state.activeIndex);
      if (column.index !== state.activeIndex) return;
      normalizeHydratedOutputLayouts(column);
      Object.keys(column.groupWrappers).forEach(function (key) { column.groupWrappers[key].style.height = ""; });
    });
  }

  function scheduleSync() {
    if (state.scrollFrame) return;
    state.scrollFrame = requestAnimationFrame(function () {
      state.scrollFrame = 0;
      focusCellAtReadingPosition();
      synchronizeFromSelected();
    });
  }

  function cellNearReadingPosition(column, requireTask) {
    if (!column || !column.doc) return null;
    var anchor = column.win.innerHeight * 0.28;
    var width = column.win.innerWidth || column.doc.documentElement.clientWidth || 0;
    var xPoints = [width * 0.35, width * 0.55, width * 0.15];
    for (var i = 0; i < xPoints.length; i++) {
      var hit = column.doc.elementFromPoint(xPoints[i], anchor);
      var cell = hit && hit.closest ? hit.closest("section.cell[data-logical-index]") : null;
      if (cell && (!requireTask || Number(cell.dataset.taskIndex) >= 0)) return cell;
    }
    var best = null;
    column.doc.querySelectorAll("section.cell[data-task-index]").forEach(function (cell) {
      if (requireTask && Number(cell.dataset.taskIndex) < 0) return;
      var rect = cell.getBoundingClientRect();
      var distance = anchor < rect.top ? rect.top - anchor : anchor > rect.bottom ? anchor - rect.bottom : 0;
      if (!best || distance < best.distance) best = { cell: cell, distance: distance };
    });
    return best && best.cell;
  }

  function cellAtReadingPosition(column) {
    return cellNearReadingPosition(column, true);
  }

  function setFocusedCell(column, cell, updateTask) {
    if (!column || !cell || Number(cell.dataset.taskIndex) < 0) return false;
    column.focusedCell = cell;
    if (updateTask && column.index === state.activeIndex) {
      state.currentLogicalIndex = Number(cell.dataset.logicalIndex);
      setCurrentTask(Number(cell.dataset.taskIndex));
    }
    return true;
  }

  function focusCellAtReadingPosition() {
    var column = state.columns[state.activeIndex];
    var cell = cellAtReadingPosition(column);
    if (cell) setFocusedCell(column, cell, true);
  }

  function selectColumn(index, preservePosition, exactCellId) {
    if (!(index >= 0 && index < state.columns.length)) return Promise.resolve(null);
    var oldColumn = state.columns[state.activeIndex];
    if (index === state.activeIndex && oldColumn && oldColumn.doc) return Promise.resolve(oldColumn);
    var outgoing = preservePosition ? logicalCoordinate(oldColumn) : null;
    if (outgoing) {
      state.basePosition = outgoing;
      state.currentLogicalIndex = outgoing.logicalIndex;
    }
    var target = state.columns[index];
    var coordinate = preservePosition
      ? (outgoing || state.basePosition || { logicalIndex: state.currentLogicalIndex, progress: 0 })
      : { logicalIndex: state.currentLogicalIndex, progress: 0 };
    var generation = ++state.openGeneration;
    state.warmGeneration += 1;
    state.preloadGeneration += 1;
    state.regionWarmGeneration += 1;
    clearTimeout(state.regionWarmTimer);
    state.regionWarmTimer = 0;
    cancelWarmOutputSweep();
    state.navigationDirection = index < state.requestedIndex ? -1 : 1;
    state.requestedIndex = index;
    beginNavigationStatus(generation, target, oldColumn ? oldColumn.index : state.activeIndex);
    return ensureArtifact(target).then(function (artifact) {
      if (generation !== state.openGeneration) return null;
      var cellId = exactCellId != null && artifact.cellIndexById[String(exactCellId)] != null
        ? String(exactCellId)
        : nearestLogicalCellId(artifact, coordinate.logicalIndex);
      return ensureLightFrame(target, cellId).then(function (column) {
        if (!column || generation !== state.openGeneration) return null;
        column.iframe.style.visibility = "hidden";
        column.doc.body.classList.add("grader-active-column");
        positionColumn(column, cellId, exactCellId != null ? null : coordinate);
        return prepareColumnForReveal(
          column,
          cellId,
          exactCellId != null ? null : coordinate,
          generation
        ).then(function () { return { column: column, cellId: cellId }; });
      });
    }).then(function (result) {
      if (!result || !result.column || generation !== state.openGeneration) return result && result.column;
      var column = result.column;
      if (preservePosition && exactCellId == null && state.basePosition) coordinate = state.basePosition;
      currentColumnNotes(oldColumn);
      state.activeIndex = index;
      state.currentLogicalIndex = coordinate.logicalIndex;
      state.basePosition = coordinate;
      state.columns.forEach(function (item) {
        item.shell.classList.toggle("active", item.index === index);
      });
      normalizeHydratedOutputLayouts(column);
      if (exactCellId != null) scrollToCellId(column, result.cellId);
      else scrollToLogical(column, coordinate);
      column.iframe.style.visibility = "visible";
      if (exactCellId != null) state.basePosition = logicalCoordinate(column) || coordinate;
      synchronizeFromSelected();
      finishNavigationStatus(generation);
      var activeShell = column.shell;
      var left = activeShell.offsetLeft - Math.max(0, (columnsViewport.clientWidth - activeShell.offsetWidth) / 2);
      columnsViewport.scrollTo({ left: left, behavior: "auto" });
      releaseHeavyNotebook(column, true);
      setFocusedCell(column, cellAtReadingPosition(column), true);
      alignColumnsToSelected();
      scheduleHydration(column, true);
      scheduleWarmNeighborhood();
      applyGradeDecoration();
      updateDashboard();
      if (oldColumn && oldColumn !== column) {
        setTimeout(function () {
          if (oldColumn.index !== state.activeIndex && !oldColumn.isWarm) dehydrateColumn(oldColumn);
        }, 0);
      }
      return column;
    }).catch(function (error) {
      if (generation === state.openGeneration) {
        state.requestedIndex = state.activeIndex;
        finishNavigationStatus(generation);
        showToast(error.message);
      }
      return null;
    });
  }

  function handleHorizontalNotebookWheel(event, sourceIndex) {
    var horizontal = Number(event.deltaX) || 0;
    var vertical = Number(event.deltaY) || 0;
    if (Math.abs(horizontal) < 2 || Math.abs(horizontal) <= Math.abs(vertical)) return false;
    event.preventDefault();
    var now = Date.now();
    if (now - state.horizontalWheelAt > 180) {
      state.horizontalWheelAmount = 0;
      state.horizontalWheelNavigated = false;
    }
    state.horizontalWheelAt = now;
    if (now < state.horizontalWheelLockedUntil || state.horizontalWheelNavigated) return true;
    if (!state.horizontalWheelAmount && sourceIndex >= 0 && sourceIndex !== state.activeIndex) {
      selectColumn(sourceIndex, true);
    }
    state.horizontalWheelAmount += horizontal;
    if (Math.abs(state.horizontalWheelAmount) < 70) return true;
    var direction = state.horizontalWheelAmount > 0 ? 1 : -1;
    state.horizontalWheelAmount = 0;
    state.horizontalWheelNavigated = true;
    state.horizontalWheelLockedUntil = now + 320;
    selectColumn(state.requestedIndex + direction, true);
    return true;
  }

  function scrollTaskStart(taskIndex) {
    var column = state.columns[state.activeIndex];
    var start = column.taskSections[taskIndex] || column.taskStarts[taskIndex];
    if (!start) {
      var task = state.tasks[taskIndex];
      state.currentLogicalIndex = task.startCell;
      var cellId = nearestLogicalCellId(column.artifact, task.startCell);
      return Promise.resolve(cellId ? scrollToCellId(column, cellId) : null);
    }
    var top = start.getBoundingClientRect().top + scrollElement(column).scrollTop - 12;
    scrollElement(column).scrollTop = Math.max(0, top);
    scheduleSync();
    return Promise.resolve(start);
  }

  function setTask(taskIndex, shouldScroll) {
    if (!(taskIndex >= 0 && taskIndex < state.tasks.length)) return Promise.resolve(null);
    setCurrentTask(taskIndex);
    state.currentLogicalIndex = state.tasks[taskIndex].startCell;
    var scrolled = shouldScroll ? scrollTaskStart(taskIndex) : Promise.resolve(null);
    var column = state.columns[state.activeIndex];
    return Promise.resolve(scrolled).then(function () {
      var firstCell = column && column.taskStarts[taskIndex];
      if (firstCell) setFocusedCell(column, firstCell, false);
      scheduleWarmNeighborhood();
      return firstCell;
    });
  }

  function setCurrentTask(taskIndex) {
    if (!(taskIndex >= 0 && taskIndex < state.tasks.length)) return;
    state.currentTask = taskIndex;
    updateDashboard();
  }

  function columnFromReference(reference) {
    if (typeof reference === "number" && Number.isInteger(reference)) return state.columns[reference] || null;
    var name = String(reference == null ? "" : reference);
    return state.columns.find(function (column) { return column.name === name; }) || null;
  }

  function logicalIndexForStartCell(column, startCell) {
    if (typeof startCell === "number" && Number.isInteger(startCell)) return startCell;
    var cellId = String(startCell == null ? "" : startCell);
    var info = column.artifact.logicalByCellId && column.artifact.logicalByCellId[cellId];
    if (info) return info.baseIndex;
    var baseCells = (state.base && state.base.cells) || [];
    for (var i = 0; i < baseCells.length; i++) {
      if (baseCells[i] && String(baseCells[i].id) === cellId) return i;
    }
    throw new Error("Start cell was not found: " + cellId);
  }

  /**
   * Public one-boundary API. The caller chooses a notebook and the cell that
   * should be visible; the complete lightweight notebook layout is always mounted.
   */
  function openNotebookAtCell(notebookReference, startCell) {
    var column = columnFromReference(notebookReference);
    if (!column) return Promise.reject(new Error("Notebook was not found: " + notebookReference));
    return ensureArtifact(column).then(function () {
      var logicalIndex = logicalIndexForStartCell(column, startCell);
      state.currentLogicalIndex = logicalIndex;
      var exactId = String(startCell == null ? "" : startCell);
      return selectColumn(column.index, false, exactId).then(function () {
        var cellId = column.artifact.cellIndexById[exactId] != null
          ? exactId
          : nearestLogicalCellId(column.artifact, logicalIndex);
        if (cellId && column.doc) scrollToCellId(column, cellId);
        return column;
      });
    });
  }

  function noteRanges(column, note, notesById, seen) {
    if (!note) return [];
    var noteKey = String(note.note_id);
    seen = seen || Object.create(null);
    if (seen[noteKey]) return [];
    seen[noteKey] = true;
    var ranges = [];
    (note.anchors || []).forEach(function (anchor, anchorIndex) {
      if (!anchor) return;
      if (anchor.target === "note") {
        var parent = notesById[String(anchor.parent_note_id)];
        noteRanges(column, parent, notesById, seen).forEach(function (range) {
          ranges.push({
            start: range.start,
            end: range.end,
            anchorIndex: anchorIndex,
          });
        });
        return;
      }
      var startId = anchor.target === "cell_range" ? anchor.start_cell_id : anchor.cell_id;
      var endId = anchor.target === "cell_range" ? anchor.end_cell_id : anchor.cell_id;
      var startInfo = startId != null ? logicalInfo(column, startId) : null;
      var endInfo = endId != null ? logicalInfo(column, endId) : null;
      if (!startInfo && !endInfo) return;
      var start = startInfo ? startInfo.baseIndex : endInfo.baseIndex;
      var end = endInfo ? endInfo.baseIndex : startInfo.baseIndex;
      ranges.push({
        start: Math.min(start, end),
        end: Math.max(start, end),
        anchorIndex: anchorIndex,
      });
    });
    delete seen[noteKey];
    return ranges;
  }

  function notesForTask(column, taskIndex) {
    var notes = currentColumnNotes(column);
    var byId = Object.create(null);
    notes.forEach(function (note) { byId[String(note.note_id)] = note; });
    var windowRange = taskWindow(taskIndex);
    return notes.map(function (note) {
      return { note: note, ranges: noteRanges(column, note, byId) };
    }).filter(function (entry) {
      return entry.ranges.some(function (range) {
        return range.start <= windowRange.end && range.end >= windowRange.start;
      });
    });
  }

  function noteAnchorTargets(entry, taskIndex) {
    var windowRange = taskWindow(taskIndex);
    var seen = Object.create(null);
    return entry.ranges.filter(function (range) {
      return range.start <= windowRange.end && range.end >= windowRange.start;
    }).map(function (range) {
      return {
        logicalIndex: Math.max(windowRange.start, range.start),
        anchorIndex: range.anchorIndex,
        boundary: windowRange.start,
      };
    }).filter(function (target) {
      var key = target.anchorIndex + ":" + target.logicalIndex;
      if (seen[key]) return false;
      seen[key] = true;
      return true;
    }).sort(function (a, b) {
      return a.logicalIndex - b.logicalIndex || a.anchorIndex - b.anchorIndex;
    });
  }

  function noteJumpTarget(entry, taskIndex) {
    return noteAnchorTargets(entry, taskIndex)[0] || null;
  }

  function firstAnchorLogicalIndex(column, taskIndex) {
    var targets = [];
    notesForTask(column, taskIndex).forEach(function (entry) {
      targets = targets.concat(noteAnchorTargets(entry, taskIndex));
    });
    targets.sort(function (a, b) { return a.logicalIndex - b.logicalIndex; });
    return targets.length ? targets[0].logicalIndex : null;
  }

  function taskEntryLogicalIndex(column, taskIndex) {
    var task = state.tasks[taskIndex];
    var windowRange = taskWindow(taskIndex);
    var candidates = [task.startCell];
    var firstDiff = (column.artifact.rawDiffLogicalIndices || []).find(function (logicalIndex) {
      return logicalIndex >= windowRange.start && logicalIndex <= windowRange.end;
    });
    var firstAnchor = firstAnchorLogicalIndex(column, taskIndex);
    if (firstDiff != null) candidates.push(firstDiff);
    if (firstAnchor != null) candidates.push(firstAnchor);
    return Math.min.apply(Math, candidates);
  }

  function elementLogicalIndex(element) {
    var logical = element && element.closest ? element.closest("[data-logical-index]") : null;
    return logical ? Number(logical.getAttribute("data-logical-index")) : NaN;
  }

  function revealNoteInNotebook(column, note, target) {
    if (!column || !column.doc || !target) return Promise.resolve(null);
    var noteId = String(note.note_id);
    var anchorIndex = String(target.anchorIndex);
    var jumpGeneration = ++column.noteJumpGeneration;
    column.viewportRevision += 1;
    var notebookState = column.win && column.win.__IPYNB_TO_HTML__;
    if (notebookState && typeof notebookState.releaseInitialLayoutPin === "function") {
      notebookState.releaseInitialLayoutPin();
    }

    function targets() {
      var matching = Array.from(column.doc.querySelectorAll("[data-note][data-anchor]")).filter(function (element) {
        return element.getAttribute("data-note") === noteId && element.getAttribute("data-anchor") === anchorIndex;
      }).map(function (element) {
        return { element: element, logicalIndex: elementLogicalIndex(element) };
      }).filter(function (entry) {
        return !Number.isFinite(entry.logicalIndex) || entry.logicalIndex >= target.boundary;
      }).sort(function (a, b) {
        var left = Number.isFinite(a.logicalIndex) ? Math.abs(a.logicalIndex - target.logicalIndex) : Number.MAX_SAFE_INTEGER;
        var right = Number.isFinite(b.logicalIndex) ? Math.abs(b.logicalIndex - target.logicalIndex) : Number.MAX_SAFE_INTEGER;
        return left - right;
      });
      var card = column.doc.getElementById("note-comment-" + noteId);
      var element = matching.length ? matching[0].element : card;
      if (!element) {
        var cellId = nearestLogicalCellId(column.artifact, target.logicalIndex);
        element = cellId && Array.from(column.doc.querySelectorAll("section.cell[data-cell-id]")).find(function (cell) {
          return cell.getAttribute("data-cell-id") === cellId;
        });
      }
      return { element: element, card: card };
    }

    var initialTargets = targets();
    if (!initialTargets.element) return Promise.resolve(null);
    if (initialTargets.card) initialTargets.card.click();
    var attempts = 0;
    var stableFrames = 0;
    var previousSignature = "";
    function settleTargetGeometry() {
      if (!column.doc || column.noteJumpGeneration !== jumpGeneration || attempts >= 8 || stableFrames >= 2) {
        return Promise.resolve();
      }
      var currentNotebookState = column.win && column.win.__IPYNB_TO_HTML__;
      var refreshed = currentNotebookState && typeof currentNotebookState.refreshNoteGeometry === "function"
        ? currentNotebookState.refreshNoteGeometry()
        : null;
      return Promise.resolve(refreshed).then(function () {
        return nextFrame(column.win);
      }).then(function () {
        if (!column.doc || column.noteJumpGeneration !== jumpGeneration) return;
        var current = targets().element;
        if (!current || !current.isConnected) return;
        var rect = current.getBoundingClientRect();
        var signature = [rect.top, rect.bottom, rect.width, rect.height].map(function (value) {
          return Math.round(value * 2) / 2;
        }).join(":");
        stableFrames = signature && signature === previousSignature ? stableFrames + 1 : 0;
        previousSignature = signature;
        attempts += 1;
        return settleTargetGeometry();
      });
    }

    return settleTargetGeometry().then(function () {
      if (!column.doc || column.noteJumpGeneration !== jumpGeneration) return null;
      var current = targets();
      if (!current.element || !current.element.isConnected) return null;
      var rect = current.element.getBoundingClientRect();
      var scroller = scrollElement(column);
      column.viewportRevision += 1;
      scroller.scrollTop = Math.max(0, scroller.scrollTop + ((rect.top + rect.bottom) / 2) - (column.win.innerHeight * 0.28));
      [current.element, current.card].forEach(function (item) {
        if (!item) return;
        item.classList.add("grader-note-jump");
        setTimeout(function () { item.classList.remove("grader-note-jump"); }, 1600);
      });
      scheduleSync();
      return current.element;
    });
  }

  function openNotebookLogicalTarget(column, taskIndex, logicalIndex) {
    if (!column) return Promise.resolve(null);
    gradeDialog.close();
    if (matrixCellDialog.open) matrixCellDialog.close();
    state.gradingTask = null;
    state.gradingStudent = null;
    setViewMode("notebooks");
    state.currentTask = taskIndex;
    state.currentLogicalIndex = logicalIndex;
    state.basePosition = { logicalIndex: logicalIndex, progress: 0 };
    return selectColumn(column.index, false).then(function (selected) {
      if (!selected) return null;
      setCurrentTask(taskIndex);
      state.basePosition = { logicalIndex: logicalIndex, progress: 0 };
      return Promise.resolve(scrollToLogical(selected, state.basePosition)).then(function () {
        setFocusedCell(selected, cellAtReadingPosition(selected), false);
        scheduleSync();
        return selected;
      });
    });
  }

  function openRoomViewpoint(viewpoint) {
    if (!viewpoint || typeof viewpoint !== "object") return Promise.resolve(null);
    var handle = String(viewpoint.submission_handle || "");
    var column = state.columns.find(function (item) {
      return item.submission && item.submission.roomHandle === handle;
    });
    if (!column) return Promise.reject(new Error("The shared viewpoint references an unknown submission."));
    var logicalIndex = Number(viewpoint.logicalIndex);
    var progress = Number(viewpoint.progress);
    if (!Number.isInteger(logicalIndex) || logicalIndex < 0) {
      return Promise.reject(new Error("The shared viewpoint has an invalid logical index."));
    }
    var coordinate = {
      logicalIndex: logicalIndex,
      progress: Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0,
    };
    var exactCellId = viewpoint.cellId == null ? null : String(viewpoint.cellId);
    setViewMode("notebooks");
    state.currentLogicalIndex = coordinate.logicalIndex;
    state.basePosition = coordinate;
    return selectColumn(column.index, false, exactCellId).then(function (selected) {
      if (!selected) return null;
      state.currentLogicalIndex = coordinate.logicalIndex;
      state.basePosition = coordinate;
      var exactCell = exactCellId && selected.artifact && selected.artifact.cellIndexById
        && selected.artifact.cellIndexById[exactCellId] != null
        ? scrollToCellId(selected, exactCellId)
        : scrollToLogical(selected, coordinate);
      return Promise.resolve(exactCell).then(function () {
        setFocusedCell(selected, cellAtReadingPosition(selected), true);
        scheduleSync();
        return selected;
      });
    });
  }

  function showNoteInNotebook(column, note, target, taskIndex) {
    if (!column || !target) return Promise.resolve(null);
    return openNotebookLogicalTarget(column, taskIndex, target.logicalIndex).then(function (selected) {
      return selected ? revealNoteInNotebook(selected, note, target) : null;
    }).catch(function (error) { showToast(error.message); });
  }

  function renderTaskNotes(container, column, taskIndex) {
    container.replaceChildren();
    var entries = notesForTask(column, taskIndex);
    if (!entries.length) {
      var empty = document.createElement("p");
      empty.className = "grade-notes-empty";
      empty.textContent = "No notes in this task window.";
      container.appendChild(empty);
      return;
    }
    entries.forEach(function (entry) {
      var note = entry.note;
      var row = document.createElement("div");
      row.className = "grade-note";
      var content = document.createElement("div");
      content.className = "grade-note-content";
      content.style.setProperty("--note-color", note.color || "#ffe566");
      var sourceCard = column.doc && column.doc.getElementById("note-comment-" + note.note_id);
      if (sourceCard) {
        var header = sourceCard.querySelector(".note-card-header");
        var body = sourceCard.querySelector(".note-card-body");
        if (header) {
          var importedHeader = document.importNode(header, true);
          Array.from(importedHeader.querySelectorAll(".note-card-actions")).forEach(function (action) {
            action.remove();
          });
          content.appendChild(importedHeader);
        }
        if (body) content.appendChild(document.importNode(body, true));
      }
      if (!content.childNodes.length) {
        var fallback = document.createElement("div");
        fallback.className = "note-card-body";
        fallback.textContent = note.header || note.comment || "Highlight without text";
        content.appendChild(fallback);
      }
      var actions = document.createElement("div");
      actions.className = "grade-note-actions";
      var targets = noteAnchorTargets(entry, taskIndex);
      targets.forEach(function (target) {
        var button = document.createElement("button");
        button.type = "button";
        button.className = "grade-note-anchor";
        button.textContent = "Go to anchor " + (target.anchorIndex + 1) + " · cell " + (target.logicalIndex + 1);
        button.addEventListener("click", function () {
          showNoteInNotebook(column, note, target, taskIndex);
        });
        actions.appendChild(button);
      });
      row.appendChild(content);
      row.appendChild(actions);
      container.appendChild(row);
    });
  }

  function renderGradeNotes(column, taskIndex) {
    renderTaskNotes(gradeNotesList, column, taskIndex);
  }

  function openMatrixCellDetails(taskIndex, studentIndex) {
    var column = state.columns[studentIndex];
    if (!column) return;
    if (!column.artifact) {
      showToast("Preparing " + column.name + "…");
      ensureArtifact(column).then(function () {
        updateMatrixStudent(studentIndex);
        openMatrixCellDetails(taskIndex, studentIndex);
      }).catch(function (error) { showToast(error.message); });
      return;
    }
    var task = state.tasks[taskIndex];
    var grade = state.grades[gradeKey(taskIndex, studentIndex)];
    var notebookGrade = state.notebookGrades[notebookGradeKey(studentIndex)];
    var status = notebookGrade
      ? "Notebook grade: " + notebookGrade.grade + " / " + notebookGrade.maximum
      : grade
        ? (grade.source === "automatic-no-diff" ? "Automatic: 0" : "Grade: " + grade.grade + " / " + task.points)
        : "Not graded";
    state.inspectingTask = taskIndex;
    state.inspectingStudent = studentIndex;
    matrixCellContext.textContent = column.name + " · " + task.title + " · " + status;
    renderTaskNotes(matrixCellNotesList, column, taskIndex);
    if (matrixCellDialog.open) matrixCellDialog.close();
    matrixCellDialog.showModal();
  }

  function taskHasRawDiff(column, taskIndex) {
    return !!(column && column.artifact && column.artifact.taskHasRawDiff &&
      column.artifact.taskHasRawDiff[taskIndex]);
  }

  function updateTaskGradeDialog() {
    var taskIndex = state.gradingTask;
    var studentIndex = state.gradingStudent;
    if (!(taskIndex >= 0) || !(studentIndex >= 0)) return;
    var column = state.columns[studentIndex];
    var student = state.submissions[studentIndex];
    var task = state.tasks[taskIndex];
    var automatic = !taskHasRawDiff(column, taskIndex);
    var existing = state.grades[gradeKey(taskIndex, studentIndex)] || {};
    var maximum = Number(task.points);
    gradeContext.textContent = student.name + " · " + task.title + " · maximum " + task.points + " points";
    gradeValue.max = String(maximum);
    gradeValue.placeholder = "0–" + maximum;
    gradeValue.setCustomValidity("");
    gradeValue.disabled = automatic;
    gradeComment.disabled = automatic;
    gradeAutoMessage.hidden = !automatic;
    gradeValue.value = existing.grade != null ? existing.grade : (maximum === 0 ? "0" : "");
    gradeComment.value = existing.comment || "";
    gradeSubmit.textContent = automatic ? "Continue" : "Save grade";
  }

  function gradeFocusedTask(target) {
    var column = state.columns[state.activeIndex];
    var targetCell = target && target.closest ? target.closest("section.cell[data-task-index]") : null;
    var cell = targetCell || column.focusedCell || cellAtReadingPosition(column);
    if (!setFocusedCell(column, cell, true)) return;
    openGradeDialog(Number(cell.dataset.taskIndex));
  }

  function openGradeDialog(taskIndex) {
    setCurrentTask(taskIndex);
    openGradeDialogForStudent(taskIndex, state.activeIndex);
  }

  function openGradeDialogForStudent(taskIndex, studentIndex) {
    var column = state.columns[studentIndex];
    if (!column) return;
    if (!column.artifact) {
      showToast("Preparing " + column.name + "…");
      ensureArtifact(column).then(function () {
        updateMatrixStudent(studentIndex);
        openGradeDialogForStudent(taskIndex, studentIndex);
      }).catch(function (error) { showToast(error.message); });
      return;
    }
    setCurrentTask(taskIndex);
    state.gradingTask = taskIndex;
    state.gradingStudent = studentIndex;
    updateTaskGradeDialog();
    renderGradeNotes(column, taskIndex);
    if (gradeDialog.open) gradeDialog.close();
    gradeDialog.showModal();
    setTimeout(function () {
      if (gradeValue.disabled) gradeSubmit.focus();
      else { gradeValue.focus(); gradeValue.select(); }
    }, 0);
  }

  function updateNotebookGradePanels() {
    state.columns.forEach(function (column) {
      if (!column.notebookGradeStatus) return;
      var maximum = notebookMaximum(column);
      var grade = state.notebookGrades[notebookGradeKey(column.index)];
      column.notebookGradeStatus.textContent = grade
        ? "Whole notebook: " + grade.grade + " / " + maximum
        : "Whole notebook maximum: " + maximum + " points";
      column.notebookGradeButton.textContent = grade ? "Change whole-notebook grade" : "Grade whole notebook";
    });
  }

  function openNotebookGradeDialog(studentIndex) {
    var column = state.columns[studentIndex];
    if (!column || !column.artifact) return;
    var maximum = notebookMaximum(column);
    var existing = state.notebookGrades[notebookGradeKey(studentIndex)] || {};
    state.notebookGradingStudent = studentIndex;
    notebookGradeContext.textContent = state.submissions[studentIndex].name +
      " · maximum " + maximum + " points after fixed zero tasks";
    notebookGradeValue.max = String(maximum);
    notebookGradeValue.placeholder = "0–" + maximum;
    notebookGradeValue.setCustomValidity("");
    notebookGradeValue.value = existing.grade != null ? existing.grade : (maximum === 0 ? "0" : "");
    notebookGradeComment.value = existing.comment || "";
    notebookGradeDialog.showModal();
    setTimeout(function () { notebookGradeValue.focus(); notebookGradeValue.select(); }, 0);
  }

  function applyGradeDecoration() {
    state.columns.forEach(function (column) {
      if (!column.doc) return;
      var notebookGrade = state.notebookGrades[notebookGradeKey(column.index)];
      Object.keys(column.taskSections).forEach(function (key) {
        var taskIndex = Number(key);
        var section = column.taskSections[key];
        var automatic = column.artifact && column.artifact.taskHasRawDiff &&
          !column.artifact.taskHasRawDiff[taskIndex];
        var manualTask = state.grades[gradeKey(taskIndex, column.index)];
        var manual = !automatic && (!!notebookGrade || !!manualTask);
        section.classList.toggle("grader-task-automatic", !!automatic);
        section.classList.toggle("grader-task-graded", manual);
      });
    });
    updateNotebookGradePanels();
  }

  function updateDashboard() {
    if (!state.columns.length) return;
    state.columns.forEach(function (column) {
      var notebookGrade = state.notebookGrades[notebookGradeKey(column.index)];
      var grade = state.grades[gradeKey(state.currentTask, column.index)];
      var chip = column.shell.querySelector(".grade-chip");
      chip.classList.toggle("graded", !!notebookGrade || !!grade);
      if (notebookGrade) {
        chip.textContent = "Notebook: " + notebookGrade.grade + " / " + notebookGrade.maximum;
      } else if (grade && grade.source === "automatic-no-diff") {
        chip.textContent = "Automatic: 0";
      } else {
        chip.textContent = grade
          ? "Grade: " + grade.grade + " / " + state.tasks[state.currentTask].points
          : "Not graded";
      }
    });
    updateMatrix();
  }

  function isEditable(target) {
    if (!target) return false;
    var tag = String(target.tagName || "").toLowerCase();
    return target.isContentEditable || /^(input|textarea|select|button)$/.test(tag);
  }

  function isTextEditingTarget(target) {
    if (!target) return false;
    var element = target.nodeType === 1 ? target : target.parentElement;
    if (!element || !element.closest) return false;
    return element.isContentEditable || !!element.closest("input, textarea, select");
  }

  function handleNavigationKey(event) {
    var ownerDocument = event.target && event.target.ownerDocument;
    var notebookModalOpen = ownerDocument && ownerDocument !== document && ownerDocument.querySelector(".modal-backdrop.open");
    var dialogOpen = gradeDialog.open || matrixCellDialog.open || notebookGradeDialog.open || notebookModalOpen;
    var tableShortcut = !event.altKey && event.shiftKey && (event.ctrlKey || event.metaKey) &&
      String(event.key).toLowerCase() === "m";
    if (tableShortcut && !dialogOpen && !isTextEditingTarget(event.target) && !app.hidden) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) setViewMode(state.viewMode === "table" ? "notebooks" : "table");
      return;
    }
    var sessionShortcut = !event.altKey && event.shiftKey && (event.ctrlKey || event.metaKey) &&
      (String(event.key).toLowerCase() === "s" || String(event.key).toLowerCase() === "o");
    if (sessionShortcut && !dialogOpen && !app.hidden) {
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      if (String(event.key).toLowerCase() === "s") downloadSessionBackup();
      else {
        sessionFileInput.value = "";
        sessionFileInput.click();
      }
      return;
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      if (dialogOpen || isTextEditingTarget(event.target)) return;
      // Consume the key before the horizontally scrollable viewport or a
      // focused notebook toolbar button can use it as browser navigation.
      event.preventDefault();
      event.stopPropagation();
      selectColumn(state.requestedIndex + (event.key === "ArrowLeft" ? -1 : 1), true);
      return;
    }
    if (event.defaultPrevented || isEditable(event.target) || dialogOpen) return;
    if (event.key === "Enter") {
      event.preventDefault();
      gradeFocusedTask(event.target);
    }
  }

  function contextReplacementTaskDefinitions(baseNotebook) {
    var cells = (baseNotebook && baseNotebook.cells) || [];
    return state.tasks.map(function (task) {
      var start = cells[task.startCell];
      var end = cells[task.endCell];
      return {
        start_cell_id: start && start.id,
        end_cell_id: end && end.id,
        points: task.points,
      };
    });
  }

  function contextReplacementSubmissions() {
    return state.columns.map(function (column) {
      var notes = currentColumnNotes(column);
      return Object.assign({}, column.submission, {
        name: column.name,
        notebook: column.notebook || column.submission.notebook || null,
        notes: notes ? JSON.parse(JSON.stringify(notes)) : [],
      });
    });
  }

  function openContextNotebookPicker(sourceWindow) {
    contextNotebookColumn = state.columns.find(function (column) { return column.win === sourceWindow; }) ||
      state.columns[state.activeIndex] || null;
    contextNotebookInput.value = "";
    contextNotebookInput.click();
  }

  function showContextNotebookDialog(file, notebook) {
    pendingContextNotebook = { file: file, notebook: notebook };
    contextNotebookName.textContent = "\u201c" + file.name + "\u201d was selected. Which side should it replace?";
    var notes = contextNotebookColumn ? currentColumnNotes(contextNotebookColumn) : [];
    contextNotebookWarning.hidden = !notes.length;
    contextNotebookWarning.textContent = notes.length
      ? notes.length + (notes.length === 1 ? " existing note will be kept" : " existing notes will be kept") +
        " and remapped where possible."
      : "";
    contextNotebookDialog.showModal();
  }

  function applyContextNotebookReplacement(choice) {
    if (choice === "cancel" || !pendingContextNotebook || !contextNotebookColumn) {
      pendingContextNotebook = null;
      contextNotebookColumn = null;
      if (contextNotebookDialog.open) contextNotebookDialog.close();
      return;
    }
    var replacement = pendingContextNotebook;
    var targetIndex = contextNotebookColumn.index;
    var submissions = contextReplacementSubmissions();
    var nextBase = state.base;
    var nextBaseName = state.baseName;
    var nextBaseIdentity = state.baseIdentity;
    if (choice === "base") {
      nextBase = replacement.notebook;
      nextBaseName = replacement.file.name;
      nextBaseIdentity = cache.fileIdentity(replacement.file);
    } else {
      if (submissions[targetIndex].notes && contextNotebookColumn.notebook &&
          window.NotebookDiff && typeof NotebookDiff.remapNotesBetweenNotebooks === "function") {
        submissions[targetIndex].notes = NotebookDiff.remapNotesBetweenNotebooks(
          submissions[targetIndex].notes,
          contextNotebookColumn.notebook,
          replacement.notebook
        );
      }
      submissions[targetIndex] = Object.assign({}, submissions[targetIndex], {
        name: replacement.file.name,
        file: replacement.file,
        notebook: replacement.notebook,
        notesFile: null,
      });
    }
    var taskDefinitions = contextReplacementTaskDefinitions(nextBase);
    state.warmGeneration += 1;
    state.preloadGeneration += 1;
    state.openGeneration += 1;
    state.regionWarmGeneration += 1;
    cancelWarmOutputSweep();
    state.columns.forEach(function (column) {
      destroyColumnShell(column);
      column.artifact = null;
      releaseHeavyNotebook(column, true);
    });
    state.columns.forEach(function (column) {
      destroyColumnShell(column);
      column.artifact = null;
      releaseHeavyNotebook(column, true);
    });
    pendingContextNotebook = null;
    contextNotebookColumn = null;
    contextNotebookDialog.close();
    state.warmGeneration += 1;
    state.preloadGeneration += 1;
    state.openGeneration += 1;
    state.regionWarmGeneration += 1;
    setStatus("Rebuilding notebooks…", false);
    openNotebooks(nextBase, nextBaseName, submissions, taskDefinitions, nextBaseIdentity)
      .catch(function (error) { showToast(error.message); });
  }

  contextNotebookInput.addEventListener("change", function () {
    var file = contextNotebookInput.files && contextNotebookInput.files[0];
    if (!file) return;
    if (!looksLikeNotebook(file)) {
      showToast("Only .ipynb notebook files are accepted.");
      return;
    }
    readFile(file).then(function (notebook) {
      if (!notebook || !Array.isArray(notebook.cells)) throw new Error(file.name + " is not a notebook.");
      showContextNotebookDialog(file, notebook);
    }).catch(function (error) { showToast(error.message); });
  });
  contextNotebookDialog.addEventListener("click", function (event) {
    var button = event.target.closest && event.target.closest("[data-context-notebook-choice]");
    if (button) applyContextNotebookReplacement(button.getAttribute("data-context-notebook-choice"));
  });
  contextNotebookDialog.addEventListener("cancel", function () {
    pendingContextNotebook = null;
    contextNotebookColumn = null;
  });

  window.NotedFileActions = {
    handle: function (message, sourceWindow) {
      if (!message || message.type !== "noted:file-action") return false;
      if (message.action === "prepare-html-download") {
        var downloadColumn = state.columns.find(function (column) { return column.win === sourceWindow; });
        if (!downloadColumn) return false;
        return downloadFullHtml(downloadColumn).then(function () { return { handled: true }; });
      }
      if (message.action === "upload-notebook") {
        if (roomAdapter) {
          showToast("Notebook replacement is disabled in a finalized room.");
          return true;
        }
        openContextNotebookPicker(sourceWindow);
        return true;
      }
      // The embedded notebook owns its remembered HTML settings in this view.
      if (message.action === "html-settings") return false;
      return false;
    }
  };

  function openNotebooks(base, baseName, submissions, taskDefinitions, baseIdentity, grades) {
    base = normalizePreviewBase(base);
    if (!base || !Array.isArray(base.cells)) throw new Error("The base file is not a notebook.");
    if (!submissions.length) throw new Error("Choose at least one student submission.");
    submissions.forEach(function (submission) {
      if (!submission.file && (!submission.notebook || !Array.isArray(submission.notebook.cells))) {
        throw new Error(submission.name + " is not a notebook.");
      }
    });
    if (!Array.isArray(taskDefinitions) || !taskDefinitions.length) {
      throw new Error("Task ranges JSON must contain a non-empty array of tasks.");
    }
    var tasks = MultiNotebookCore.splitTasksByCellIds(base, taskDefinitions);
    state.base = base;
    state.baseName = baseName;
    state.baseIdentity = baseIdentity || baseName + ":" + base.cells.length;
    state.submissions = submissions;
    state.tasks = tasks;
    state.taskIdentity = JSON.stringify(state.tasks.map(function (task) {
      return [task.headingCellId, task.endBoundaryCellId, task.points];
    }));
    state.activeIndex = 0;
    state.requestedIndex = 0;
    state.currentTask = 0;
    state.currentLogicalIndex = state.tasks[0].startCell;
    state.basePosition = { logicalIndex: state.currentLogicalIndex, progress: 0 };
    loadGrades();
    if (grades !== undefined) importGrades(grades);
    state.columns = submissions.map(buildColumnModel);
    setStatus("Preparing the visible notebook and warm neighbors…", false);
    return renderColumns().then(function () {
      loader.hidden = true;
      app.hidden = false;
      state.columns.forEach(function (column) { column.shell.classList.toggle("active", column.index === 0); });
      updateDashboard();
      return selectColumn(0, false);
    }).then(function () {
      alignColumnsToSelected();
      applyGradeDecoration();
      setStatus("Ready. Nearby notebooks stay mounted while the remaining notebooks finish preparing in the background.", false);
    });
  }

  gradesInput.addEventListener("change", function () { clearGradesFile.hidden = !gradesInput.files.length; });
  clearGradesFile.addEventListener("click", function () {
    gradesInput.value = "";
    clearGradesFile.hidden = true;
  });

  sessionFileInput.addEventListener("change", function () {
    if (roomAdapter) {
      sessionFileInput.value = "";
      showToast("Session import is disabled in a finalized room.");
      return;
    }
    var file = sessionFileInput.files && sessionFileInput.files[0];
    if (!file) return;
    readFile(file).then(function (data) {
      return restoreSessionBackup(data, file.name);
    }).catch(function (error) {
      showToast(error.message);
    }).finally(function () {
      sessionFileInput.value = "";
    });
  });

  document.getElementById("open-selected").addEventListener("click", function () {
    var baseFile = baseInput.files && baseInput.files[0];
    var studentFiles = selectedStudentFiles.slice();
    var taskFile = taskInput.files && taskInput.files[0];
    var gradesFile = gradesInput.files[0];
    var notesFiles = selectedNotesFiles.slice();
    if (!baseFile || !studentFiles.length) {
      setStatus("Choose one base notebook and at least one student submission.", true);
      return;
    }
    if (!looksLikeNotebook(baseFile) || studentFiles.some(function (file) { return !looksLikeNotebook(file); })) {
      setStatus("Only .ipynb notebook files are accepted.", true);
      return;
    }
    var draftIsForCurrentBase = !taskFile && taskRangeDraftBaseFile === baseFile && Array.isArray(taskRangeDraft);
    if (!taskFile && !draftIsForCurrentBase) {
      setStatus("Choose a task ranges JSON file, or create one with Preview / edit task ranges.", true);
      previewTaskRangesButton.focus();
      return;
    }
    var notesByStudent;
    try {
      notesByStudent = pairNotesByName(studentFiles, notesFiles);
    } catch (error) {
      setStatus(error.message, true);
      return;
    }
    setStatus("Reading notebooks…", false);
    var openButton = document.getElementById("open-selected");
    openButton.disabled = true;
    Promise.all([readFile(baseFile), taskFile ? readFile(taskFile) : Promise.resolve(null), gradesFile ? readFile(gradesFile) : undefined]).then(function (values) {
      var submissions = studentFiles.map(function (file, index) {
        return {
          name: file.name,
          file: file,
          notesFile: notesByStudent[index],
        };
      });
      var useDraft = taskRangeDraft && ((taskFile && taskRangeDraftFile === taskFile) || (!taskFile && draftIsForCurrentBase));
      var taskDefinitions = useDraft
        ? taskRangeExportDefinitions(normalizePreviewBase(values[0]))
        : values[1];
      return openNotebooks(values[0], baseFile.name, submissions, taskDefinitions, cache.fileIdentity(baseFile), values[2]);
    }).then(function () {
      if (gradesFile && gradesInput.files[0] === gradesFile) {
        gradesInput.value = "";
        clearGradesFile.hidden = true;
      }
    }).catch(function (error) { setStatus(error.message, true); })
      .finally(function () { openButton.disabled = false; });
  });

  document.addEventListener("keydown", handleNavigationKey, true);
  columnsViewport.addEventListener("wheel", handleHorizontalNotebookWheel, { passive: false });
  toggleTableView.addEventListener("click", function () {
    setViewMode(state.viewMode === "table" ? "notebooks" : "table");
  });
  window.addEventListener("resize", function () {
    alignColumnsToSelected();
    syncMatrixSummaryLayout();
    scheduleSync();
    clearTimeout(state.resizeTimer);
    state.resizeTimer = setTimeout(function () {
      var column = state.columns[state.activeIndex];
      if (!column) return;
      invalidateChangedOutputWidths(column);
      ensureCompleteOutputDimensionCache(column).then(function () {
        normalizeHydratedOutputLayouts(column);
        scheduleHydration(column, true);
      }).catch(function () {
        scheduleHydration(column, true);
      });
    }, 180);
  });

  function nextStudentLogicalIndex(column, taskIndex) {
    return taskEntryLogicalIndex(column, taskIndex);
  }

  function navigateAfterGrade(destination, studentIndex, taskIndex) {
    if (destination === "next-student" && studentIndex + 1 < state.columns.length) {
      var target = state.columns[studentIndex + 1];
      ensureArtifact(target).then(function () {
        var logicalIndex = nextStudentLogicalIndex(target, taskIndex);
        state.currentTask = taskIndex;
        state.currentLogicalIndex = logicalIndex;
        state.basePosition = { logicalIndex: logicalIndex, progress: 0 };
        return selectColumn(studentIndex + 1, false);
      }).then(function () {
        setCurrentTask(taskIndex);
      }).catch(function (error) { showToast(error.message); });
    } else if (destination === "next-task" && taskIndex + 1 < state.tasks.length) {
      if (state.activeIndex !== studentIndex) {
        selectColumn(studentIndex, true).then(function () { return setTask(taskIndex + 1, true); });
      } else setTask(taskIndex + 1, true);
    }
  }

  gradeForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var taskIndex = state.gradingTask;
    var studentIndex = state.gradingStudent;
    if (!(taskIndex >= 0) || !(studentIndex >= 0)) return;
    var column = state.columns[studentIndex];
    if (!taskHasRawDiff(column, taskIndex)) {
      gradeDialog.close();
      state.gradingTask = null;
      state.gradingStudent = null;
      navigateAfterGrade(gradeDestination ? gradeDestination.value : "next-student", studentIndex, taskIndex);
      return;
    }
    var grade = Number(gradeValue.value);
    var maximum = Number(state.tasks[taskIndex].points);
    gradeValue.setCustomValidity("");
    if (!Number.isFinite(grade) || grade < 0 || grade > maximum) {
      gradeValue.setCustomValidity("Enter a grade from 0 to " + maximum + ".");
      gradeValue.reportValidity();
      return;
    }
    var notebookKey = notebookGradeKey(studentIndex);
    if (state.notebookGrades[notebookKey] && !window.confirm(
      "Replace the whole-notebook grade with individual task grading?"
    )) return;
    delete state.notebookGrades[notebookKey];
    state.grades[gradeKey(taskIndex, studentIndex)] = {
      taskId: state.tasks[taskIndex].id,
      taskNumber: state.tasks[taskIndex].number,
      taskTitle: state.tasks[taskIndex].title,
      points: state.tasks[taskIndex].points,
      student: state.submissions[studentIndex].name,
      grade: grade,
      comment: gradeComment.value.trim(),
      source: "manual-task",
      gradedAt: new Date().toISOString(),
    };
    persistGrades();
    gradeDialog.close();
    state.gradingTask = null;
    state.gradingStudent = null;
    applyGradeDecoration();
    updateDashboard();
    showToast("Grade saved for " + state.tasks[taskIndex].title + ".");
    var destination = gradeDestination ? gradeDestination.value : "next-student";
    navigateAfterGrade(destination, studentIndex, taskIndex);
  });
  gradeValue.addEventListener("input", function () { gradeValue.setCustomValidity(""); });
  gradeOpenContext.addEventListener("click", function () {
    var taskIndex = state.gradingTask;
    var studentIndex = state.gradingStudent;
    var column = state.columns[studentIndex];
    if (!(taskIndex >= 0) || !column || !column.artifact) return;
    openNotebookLogicalTarget(column, taskIndex, taskEntryLogicalIndex(column, taskIndex)).catch(function (error) {
      showToast(error.message);
    });
  });
  document.getElementById("grade-cancel").addEventListener("click", function () {
    gradeDialog.close();
    state.gradingTask = null;
    state.gradingStudent = null;
  });
  matrixOpenContext.addEventListener("click", function () {
    var taskIndex = state.inspectingTask;
    var studentIndex = state.inspectingStudent;
    var column = state.columns[studentIndex];
    if (!(taskIndex >= 0) || !column || !column.artifact) return;
    openNotebookLogicalTarget(column, taskIndex, taskEntryLogicalIndex(column, taskIndex)).catch(function (error) {
      showToast(error.message);
    });
  });
  document.getElementById("matrix-cell-close").addEventListener("click", function () {
    matrixCellDialog.close();
    state.inspectingTask = null;
    state.inspectingStudent = null;
    state.matrixTransposed = true;
  });
  notebookGradeForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var studentIndex = state.notebookGradingStudent;
    if (!(studentIndex >= 0)) return;
    var column = state.columns[studentIndex];
    var maximum = notebookMaximum(column);
    var grade = Number(notebookGradeValue.value);
    notebookGradeValue.setCustomValidity("");
    if (!Number.isFinite(grade) || grade < 0 || grade > maximum) {
      notebookGradeValue.setCustomValidity("Enter a grade from 0 to " + maximum + ".");
      notebookGradeValue.reportValidity();
      return;
    }
    var manualTaskKeys = state.tasks.map(function (task, index) {
      return gradeKey(index, studentIndex);
    }).filter(function (key) {
      return state.grades[key] && state.grades[key].source !== "automatic-no-diff";
    });
    if (manualTaskKeys.length && !window.confirm(
      "Replace the existing manual task grades with one whole-notebook grade?"
    )) return;
    manualTaskKeys.forEach(function (key) { delete state.grades[key]; });
    state.notebookGrades[notebookGradeKey(studentIndex)] = {
      student: state.submissions[studentIndex].name,
      grade: grade,
      maximum: maximum,
      comment: notebookGradeComment.value.trim(),
      source: "manual-notebook",
      gradedAt: new Date().toISOString(),
    };
    persistGrades();
    notebookGradeDialog.close();
    state.notebookGradingStudent = null;
    applyGradeDecoration();
    updateDashboard();
    showToast("Whole-notebook grade saved.");
  });
  notebookGradeValue.addEventListener("input", function () { notebookGradeValue.setCustomValidity(""); });
  document.getElementById("notebook-grade-cancel").addEventListener("click", function () {
    notebookGradeDialog.close();
    state.notebookGradingStudent = null;
  });
  document.getElementById("change-files").addEventListener("click", function () {
    if (gradeDialog.open) gradeDialog.close();
    if (matrixCellDialog.open) matrixCellDialog.close();
    if (notebookGradeDialog.open) notebookGradeDialog.close();
    if (taskRangesDialog.open) taskRangesDialog.close();
    state.gradingTask = null;
    state.gradingStudent = null;
    state.notebookGradingStudent = null;
    state.inspectingTask = null;
    state.inspectingStudent = null;
    taskRangeDraft = null;
    taskRangeDraftFile = null;
    taskRangeDraftBaseFile = null;
    taskRangeDraftConfirmed = false;
    taskRangeDraftBase = null;
    taskRangePickTaskIndex = -1;
    taskRangePickStartId = null;
    state.warmGeneration += 1;
    state.preloadGeneration += 1;
    state.openGeneration += 1;
    state.regionWarmGeneration += 1;
    clearTimeout(state.regionWarmTimer);
    state.regionWarmTimer = 0;
    cancelWarmOutputSweep();
    clearTimeout(state.navigationStatusTimer);
    state.navigationStatusTimer = 0;
    navigationStatus.hidden = true;
    state.columns.forEach(function (column) {
      destroyColumnShell(column);
      column.artifact = null;
      releaseHeavyNotebook(column, true);
    });
    app.hidden = true;
    setViewMode("notebooks");
    loader.hidden = false;
    setStatus("Choose a base notebook and student submissions. Task ranges can be loaded or created from scratch.", false);
  });

  window.MultiNotebookGrader = {
    openNotebookAtCell: openNotebookAtCell,
    cacheStats: function () { return cache.stats(); },
    setRoomAdapter: function (adapter) {
      roomAdapter = adapter || null;
      renderSelectedFiles();
    },
    selectedFiles: function () {
      return {
        base: baseInput.files && baseInput.files[0],
        students: selectedStudentFiles.slice(),
        tasks: taskInput.files && taskInput.files[0],
        grades: gradesInput.files && gradesInput.files[0],
        notes: selectedNotesFiles.slice(),
      };
    },
    readFile: readFile,
    notesFromLoadedFile: notesFromLoadedFile,
    pairNotesByName: pairNotesByName,
    openNotebooks: openNotebooks,
    cacheIdentity: function (file) { return cache.fileIdentity(file); },
    setStatus: setStatus,
    showToast: showToast,
    applyRoomWorkspace: applyRoomWorkspace,
    openRoomViewpoint: openRoomViewpoint,
    roomGradeSnapshot: roomGradeSnapshot,
    roomNotesSnapshot: function (studentIndex) {
      return roomColumnNotes(state.columns[studentIndex]);
    },
  };

})();
