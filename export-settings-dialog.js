// Shared by the notebook viewer and the multi-notebook import screen.
window.NotedSettingsDialog = (function () {
  "use strict";
  var dialog = document.getElementById("settings-dialog");
  var fields = [
    { key: "allowNotes", id: "allow-notes", label: "Allow editing notes" },
    { key: "allowNoteAnchors", id: "allow-note-anchors", label: "Allow anchors on notes" },
    { key: "hideTallOutputs", id: "hide-tall-outputs", label: "Hide tall outputs initially" },
    { key: "noteFocusHighlighting", id: "note-focus-highlighting", label: "Highlight notes on hover and click" },
    { key: "autoColorNotes", id: "auto-color-notes", label: "Automatically color new notes" },
    { key: "showNoteCopyButtons", id: "show-note-copy-buttons", label: "Show copy buttons on notes" },
    { key: "notesHorizontalGap", id: "note-column-spacing", label: "Note-column spacing", min: 0.5, max: 8, step: 0.125, fallback: 5.125 },
    { key: "noteConnectorThickness", id: "connector-thickness", label: "Connector and range-line thickness", min: 0.0625, max: 0.5, step: 0.015625, fallback: 0.140625 }
  ];
  dialog.innerHTML =
    '<h2 id="settings-dialog-title">HTML export settings</h2>' +
    '<p class="settings-help">Saved automatically and used when compiling future HTML downloads.</p>' +
    '<div class="current-settings"></div>' +
    '<div id="default-download-settings-editor" class="download-defaults-editor"></div>' +
    '<div class="row"><button type="button" id="btn-settings-download">Download settings</button>' +
    '<button type="button" id="btn-settings-upload">Upload settings</button>' +
    '<button type="button" id="btn-settings-reset">Reset defaults</button>' +
    '<button type="button" class="primary" id="btn-settings-close">Set</button></div>';

  var sequence = 0;
  function addRow(container, title, control, input) {
    var row = document.createElement("div");
    row.className = "setting-row";
    var label = document.createElement("label");
    label.textContent = title;
    if (!input.id) input.id = "download-setting-" + (++sequence);
    label.htmlFor = input.id;
    row.append(label, control);
    container.appendChild(row);
  }

  function renderFields(container, settings, onChange) {
    fields.forEach(function (field) {
      var input = document.createElement("input");
      var wrap = document.createElement("span");
      var decoration = document.createElement("span");
      if (!onChange) input.id = field.id;
      if (field.step) {
        wrap.className = "setting-number";
        input.type = "number";
        input.inputMode = "decimal";
        input.min = field.min;
        input.max = field.max;
        input.step = field.step;
        input.value = settings ? settings[field.key] : field.fallback;
        decoration.textContent = "rem";
      } else {
        wrap.className = "switch";
        input.type = "checkbox";
        input.setAttribute("role", "switch");
        input.checked = settings ? settings[field.key] : false;
        decoration.className = "switch-track";
      }
      if (onChange) input.addEventListener("change", function () {
        if (field.step) {
          var number = input.valueAsNumber;
          settings[field.key] = Number.isFinite(number)
            ? Math.max(field.min, Math.min(field.max, Math.round(number / field.step) * field.step))
            : field.fallback;
          input.value = settings[field.key];
        } else settings[field.key] = input.checked;
        onChange();
      });
      wrap.append(input, decoration);
      addRow(container, field.label, wrap, input);
    });
  }

  function renderDefaults(container, readSettings, setDefaults, hideTitle) {
    var settings = readSettings();
    container.replaceChildren();
    var title = document.createElement("strong");
    title.textContent = "Defaults for downloads made from exported HTML";
    title.hidden = !!hideTitle;
    container.appendChild(title);
    var mode = document.createElement("select");
    mode.innerHTML = '<option value="same">Same as current HTML settings</option><option value="custom">Custom</option>';
    mode.value = settings.defaultDownloadSettings === "same" ? "same" : "custom";
    addRow(container, "Mode", mode, mode);
    mode.addEventListener("change", function () {
      setDefaults(mode.value === "same" ? "same" : Object.assign({}, readSettings(), { defaultDownloadSettings: "same" }));
      renderDefaults(container, readSettings, setDefaults, hideTitle);
    });
    if (mode.value === "custom") {
      var child = document.createElement("div");
      child.className = "download-defaults-editor";
      container.appendChild(child);
      var defaults = settings.defaultDownloadSettings;
      renderFields(child, defaults, function () { setDefaults(defaults); });
      var nested = document.createElement("div");
      nested.className = "download-defaults-editor";
      child.appendChild(nested);
      renderDefaults(nested, function () { return defaults; }, function (value) {
        defaults.defaultDownloadSettings = value;
        setDefaults(defaults);
      });
    }
  }

  renderFields(dialog.querySelector(".current-settings"));
  return { fields: fields, renderDefaults: renderDefaults };
})();
