#!/usr/bin/env node
/**
 * Convert a Jupyter notebook (.ipynb) to an interactive annotated HTML file.
 * No npm dependencies. Markdown is rendered the way JupyterLab does it:
 * vendored removeMath, then the vendored marked build, then the sanitizer.
 * Generated pages inline those builds, plus CSS and client code from
 * notebook-styles.js, notebook-viewer.js, and notebook-diff-mode.js.
 *
 * Usage:
 *   node ipynb-to-html.js notebook.ipynb
 *   node ipynb-to-html.js --settings settings.json
 *   node ipynb-to-html.js notebook.ipynb -o out.html
 *   node ipynb-to-html.js notebook.ipynb --notes notes.json
 *   node ipynb-to-html.js notebook.ipynb --readonly-notes
 *   node ipynb-to-html.js notebook.ipynb --no-hide-tall-outputs
 *   node ipynb-to-html.js notebook.ipynb --no-compact-html
 *
 * Notes are not read from or written into the notebook. Pass --notes to
 * include a notes JSON file. --readonly-notes shows those notes but blocks
 * adding or editing them. The same lock is viewer.html?readonly-notes.
 * Tall outputs start collapsed; --no-hide-tall-outputs leaves them expanded.
 * A settings file requires `notebook` and may contain `diff` and `notes` paths.
 * Relative paths in it are resolved from the settings file's directory. `diff`
 * is the older/base notebook; `notebook` is the newer notebook shown/exported.
 * `defaultDownloadSettings` is either `"same"` (the default) or a partial,
 * recursively nested object of HTML export settings.
 *
 * Module API (CommonJS / browser global IpynbToHtml):
 *   convertNotebookToHtml(notebookObj, {
 *     title, sourceName, notes, allowNotes, allowNoteAnchors,
 *     hideTallOutputs, notesHorizontalGap,
 *     noteConnectorThickness,
 *     noteFocusHighlighting,
 *     baseNotebook, baseSourceName, exportNotebook, exportSourceName,
 *     noteStorageKey, diffInitialMode,
 *     diffExportMode,
 *     defaultDownloadSettings,
 *     initialCellNumber, deferHeavyOutputs, heavyOutputThreshold,
 *     omitExportNotebook, deferredOutputs, compactHtml
 *   })
 *   convertNotebookPreviewToHtml(notebookObj, {
 *     title, sourceName, notes, startIndex, endIndex,
 *     deferHeavyOutputs, heavyOutputThreshold
 *   })
 *   convertNotebookToHtml({ notebook: notebookObj, diff?, notes?, ...options })
 *   parseNotesList(data, label)
 *   notesFromNotebook(nb)
 *   loadNotebookJson(text) / validateNotebook(nb)
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.IpynbToHtml = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function loadSibling(file, globalName) {
    if (typeof require === "function") return require("./" + file);
    var value = globalThis[globalName];
    if (value == null) throw new Error("Load " + file + " before ipynb-to-html.js");
    return value;
  }

  var pageStyles = loadSibling("notebook-styles.js", "NotebookViewerStyles");
  var HtmlSanitize = loadSibling("html-sanitize.js", "HtmlSanitize");
  var MarkedBundle = loadSibling("marked-bundle.js", "MarkedBundle");
  var JupyterRemoveMath = loadSibling("jupyter-remove-math.js", "JupyterRemoveMath");
  var JsDiff = loadSibling("jsdiff.min.js", "Diff");
  var LatexDiff = loadSibling("latex-diff.js", "LatexDiff");
  var CSS = pageStyles.css;
  var CONTINUOUS_CELL_FLOW_CSS = pageStyles.flow;
  var DIFF_EXTRA_CSS = pageStyles.diff;
  var INTERACTIVE_JS_WITH_DIFF_SUPPORT = loadSibling("notebook-viewer.js", "NotebookViewerSource");
  var DIFF_INTERACTIVE_JS = loadSibling("notebook-diff-mode.js", "NotebookDiffModeSource");

  function normalizeNotesHorizontalGap(value) {
    var parsed = Number(value);
    if (!Number.isFinite(parsed)) return 5.125;
    return Math.max(0.5, Math.min(8, Math.round(parsed * 8) / 8));
  }

  function normalizeNoteConnectorThickness(value) {
    var parsed = Number(value);
    if (!Number.isFinite(parsed)) return 0.140625;
    return Math.max(0.0625, Math.min(0.5, Math.round(parsed * 64) / 64));
  }

  function normalizeNoteHeaderGroups(groups) {
    if (!Array.isArray(groups)) return null;
    return groups.map(function (group) {
      if (!group || group.id == null) return null;
      var criteria = Array.isArray(group.criteria)
        ? group.criteria.map(function (value) { return String(value).trim(); }).filter(Boolean)
        : [];
      if (!criteria.length) return null;
      return {
        id: String(group.id),
        name: String(group.name == null ? group.id : group.name).trim(),
        criteria: criteria,
      };
    }).filter(Boolean);
  }

  var DOWNLOAD_SETTING_KEYS = {
    compactHtml: true,
    hideTallOutputs: true,
    includeNotes: true,
    allowNotes: true,
    allowNoteAnchors: true,
    noteFocusHighlighting: true,
    autoColorNotes: true,
    showNoteCopyButtons: true,
    notesHorizontalGap: true,
    noteConnectorThickness: true,
    defaultDownloadSettings: true,
  };

  function normalizeDefaultDownloadSettingsOption(value, path, seen) {
    if (value == null || value === "same") return "same";
    path = path || "defaultDownloadSettings";
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error(path + ' must be "same" or an object');
    }
    seen = seen || [];
    if (seen.indexOf(value) >= 0) throw new Error(path + " must not contain a cycle");
    var nextSeen = seen.concat([value]);
    var result = {};
    Object.keys(value).forEach(function (key) {
      if (!DOWNLOAD_SETTING_KEYS[key]) {
        throw new Error(path + "." + key + " is not a download setting");
      }
      // Older settings files may contain options that are now unconditional.
      // Accept them for compatibility, but do not carry them forward.
      if (key === "includeNotes" || key === "compactHtml") return;
      if (key === "defaultDownloadSettings") {
        result[key] = normalizeDefaultDownloadSettingsOption(
          value[key],
          path + ".defaultDownloadSettings",
          nextSeen
        );
      } else {
        result[key] = value[key];
      }
    });
    return result;
  }

  // Also inlined at the top of notebook-viewer.js for downloaded pages.
  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || "")); };
      reader.onerror = function () { reject(reader.error || new Error("Could not read downloaded asset")); };
      reader.readAsDataURL(blob);
    });
  }

  async function inlineCssAssetUrls(cssText, stylesheetUrl) {
    var matches = Array.from(String(cssText).matchAll(/url\(\s*(["']?)([^"')]+)\1\s*\)/g));
    var replacements = Object.create(null);
    await Promise.all(matches.map(async function (match) {
      var raw = match[2].trim();
      if (!raw || /^(?:data:|blob:|#)/i.test(raw) || replacements[raw]) return;
      var absolute = new URL(raw, stylesheetUrl).href;
      var response = await fetch(absolute);
      if (!response.ok) throw new Error("Could not download " + absolute + " (" + response.status + ")");
      replacements[raw] = await blobToDataUrl(await response.blob());
    }));
    return String(cssText).replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, function (whole, quote, raw) {
      return replacements[raw.trim()] ? 'url("' + replacements[raw.trim()] + '")' : whole;
    });
  }

  async function makeHtmlSelfContained(html) {
    var doc = new DOMParser().parseFromString(String(html), "text/html");
    var stylesheets = Array.from(doc.querySelectorAll('link[rel="stylesheet"][href]'));
    for (var i = 0; i < stylesheets.length; i++) {
      var link = stylesheets[i];
      var href = link.href || link.getAttribute("href");
      var cssResponse = await fetch(href);
      if (!cssResponse.ok) throw new Error("Could not download " + href + " (" + cssResponse.status + ")");
      var style = doc.createElement("style");
      style.textContent = await inlineCssAssetUrls(await cssResponse.text(), href);
      link.replaceWith(style);
    }
    var scripts = Array.from(doc.querySelectorAll("script[src]"));
    for (var j = 0; j < scripts.length; j++) {
      var oldScript = scripts[j];
      var src = oldScript.src || oldScript.getAttribute("src");
      var jsResponse = await fetch(src);
      if (!jsResponse.ok) throw new Error("Could not download " + src + " (" + jsResponse.status + ")");
      var script = doc.createElement("script");
      script.textContent = (await jsResponse.text()).replace(/<\/script/gi, "<\\/script");
      oldScript.replaceWith(script);
    }
    return "<!DOCTYPE html>\n" + doc.documentElement.outerHTML;
  }

  const NOTES_META_KEY = "ipynb_to_html";

  const MATH_RE =
    /(\$\$[\s\S]+?\$\$)|(\$[^\$\n]+?\$)|(\\\[[\s\S]+?\\\])|(\\\([\s\S]+?\\\))/g;

  const PY_KEYWORDS = {
    False: 1, None: 1, True: 1, and: 1, as: 1, assert: 1, async: 1, await: 1,
    break: 1, class: 1, continue: 1, def: 1, del: 1, elif: 1, else: 1, except: 1,
    finally: 1, for: 1, from: 1, global: 1, if: 1, import: 1, in: 1, is: 1,
    lambda: 1, nonlocal: 1, not: 1, or: 1, pass: 1, raise: 1, return: 1, try: 1,
    while: 1, with: 1, yield: 1,
  };

  const TOKEN_RE =
    /(#.*?$)|('''[\s\S]*?'''|"""[\s\S]*?"""|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")|(\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)|([\s\S])/gm;

  const ANSI_ESCAPE = /\x1b\[[0-9;]*m/g;
  const HTML_TAG = /<[^>]+>/g;

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#x27;");
  }

  var COMPACT_ASSET_KEY = "__ipynb_to_html_asset__";
  var COMPACT_STRING_MIN = 128;

  function normalizeCompactNotebook(nb) {
    if (!nb || !Array.isArray(nb.cells)) return;
    nb.cells.forEach(function (cell) {
      if (Array.isArray(cell.source) && cell.source.every(function (part) { return typeof part === "string"; })) {
        cell.source = cell.source.join("");
      }
      (cell.outputs || []).forEach(function (output) {
        if (!output || typeof output !== "object") return;
        if (Array.isArray(output.text) && output.text.every(function (part) { return typeof part === "string"; })) {
          output.text = output.text.join("");
        }
        Object.keys(output.data || {}).forEach(function (mime) {
          var value = output.data[mime];
          if (Array.isArray(value) && value.every(function (part) { return typeof part === "string"; }) &&
              /^(?:text\/|image\/)/i.test(mime)) {
            value = value.join("");
            output.data[mime] = value;
          }
          if (/^image\/(?:png|jpe?g)$/i.test(mime) && typeof value === "string") {
            output.data[mime] = value.replace(/\s+/g, "");
          }
        });
      });
    });
  }

  function buildCompactPayload(bootstrap, bodyHtml) {
    var state = JSON.parse(JSON.stringify(bootstrap));
    normalizeCompactNotebook(state.notebook);
    normalizeCompactNotebook(state.exportNotebook);
    var assets = [];
    var assetIndexes = new Map();

    function pack(value) {
      if (typeof value === "string" && value.length >= COMPACT_STRING_MIN) {
        var index = assetIndexes.get(value);
        if (index == null) {
          index = assets.length;
          assetIndexes.set(value, index);
          assets.push(value);
        }
        var ref = {};
        ref[COMPACT_ASSET_KEY] = index;
        return ref;
      }
      if (Array.isArray(value)) return value.map(pack);
      if (value && typeof value === "object") {
        var copy = {};
        Object.keys(value).forEach(function (key) { copy[key] = pack(value[key]); });
        return copy;
      }
      return value;
    }

    var packedState = pack(state);
    var packedHtml = String(bodyHtml || "");
    assets.map(function (value, index) { return { value: value, index: index }; })
      .sort(function (a, b) { return b.value.length - a.value.length; })
      .forEach(function (entry) {
        var value = entry.value;
        var token = "\uE000" + entry.index;
        var escaped = escapeHtml(value);
        if (escaped !== value && escaped.length > token.length + 2 && packedHtml.indexOf(escaped) >= 0) {
          packedHtml = packedHtml.split(escaped).join(token + "H\uE001");
        }
        var encoded;
        try { encoded = encodeURIComponent(value); }
        catch (error) { encoded = value; }
        if (encoded !== value && encoded.length > token.length + 2 && packedHtml.indexOf(encoded) >= 0) {
          packedHtml = packedHtml.split(encoded).join(token + "U\uE001");
        }
        if (value.length > token.length + 2 &&
            /^[A-Za-z0-9+/=\r\n\t .,:;_(){}\[\]-]+$/.test(value) &&
            packedHtml.indexOf(value) >= 0) {
          packedHtml = packedHtml.split(value).join(token + "R\uE001");
        }
      });
    return { version: 1, state: packedState, html: packedHtml, assets: assets };
  }

  function compactRuntime(payload) {
    var ASSET_KEY = "__ipynb_to_html_asset__";
    var MIN_STRING = 128;

    function escapeHtmlRuntime(text) {
      return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;")
        .replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&#x27;");
    }

    function normalizeNotebook(nb) {
      if (!nb || !Array.isArray(nb.cells)) return;
      nb.cells.forEach(function (cell) {
        if (Array.isArray(cell.source) && cell.source.every(function (part) { return typeof part === "string"; })) {
          cell.source = cell.source.join("");
        }
        (cell.outputs || []).forEach(function (output) {
          if (!output || typeof output !== "object") return;
          if (Array.isArray(output.text) && output.text.every(function (part) { return typeof part === "string"; })) {
            output.text = output.text.join("");
          }
          Object.keys(output.data || {}).forEach(function (mime) {
            var value = output.data[mime];
            if (Array.isArray(value) && value.every(function (part) { return typeof part === "string"; }) &&
                /^(?:text\/|image\/)/i.test(mime)) value = output.data[mime] = value.join("");
            if (/^image\/(?:png|jpe?g)$/i.test(mime) && typeof value === "string") {
              output.data[mime] = value.replace(/\s+/g, "");
            }
          });
        });
      });
    }

    function unpackValue(value, assets) {
      if (Array.isArray(value)) return value.map(function (item) { return unpackValue(item, assets); });
      if (value && typeof value === "object") {
        var keys = Object.keys(value);
        if (keys.length === 1 && keys[0] === ASSET_KEY) return assets[value[ASSET_KEY]] || "";
        var copy = {};
        keys.forEach(function (key) { copy[key] = unpackValue(value[key], assets); });
        return copy;
      }
      return value;
    }

    function expandHtml(value, assets) {
      return String(value || "").replace(/\uE000(\d+)([HRU])\uE001/g, function (_, rawIndex, mode) {
        var asset = assets[Number(rawIndex)] || "";
        if (mode === "H") return escapeHtmlRuntime(asset);
        if (mode === "U") return encodeURIComponent(asset);
        return asset;
      });
    }

    function packPayload(bootstrap, bodyHtml) {
      var state = JSON.parse(JSON.stringify(bootstrap));
      normalizeNotebook(state.notebook);
      normalizeNotebook(state.exportNotebook);
      var assets = [];
      var indexes = new Map();
      function pack(value) {
        if (typeof value === "string" && value.length >= MIN_STRING) {
          var index = indexes.get(value);
          if (index == null) { index = assets.length; indexes.set(value, index); assets.push(value); }
          var ref = {}; ref[ASSET_KEY] = index; return ref;
        }
        if (Array.isArray(value)) return value.map(pack);
        if (value && typeof value === "object") {
          var copy = {}; Object.keys(value).forEach(function (key) { copy[key] = pack(value[key]); }); return copy;
        }
        return value;
      }
      var html = String(bodyHtml || "");
      var packedState = pack(state);
      assets.map(function (value, index) { return { value: value, index: index }; })
        .sort(function (a, b) { return b.value.length - a.value.length; })
        .forEach(function (entry) {
          var value = entry.value;
          var token = "\uE000" + entry.index;
          var escaped = escapeHtmlRuntime(value);
          if (escaped !== value && escaped.length > token.length + 2 && html.indexOf(escaped) >= 0)
            html = html.split(escaped).join(token + "H\uE001");
          var encoded;
          try { encoded = encodeURIComponent(value); }
          catch (error) { encoded = value; }
          if (encoded !== value && encoded.length > token.length + 2 && html.indexOf(encoded) >= 0)
            html = html.split(encoded).join(token + "U\uE001");
          if (value.length > token.length + 2 && /^[A-Za-z0-9+/=\r\n\t .,:;_(){}\[\]-]+$/.test(value) && html.indexOf(value) >= 0)
            html = html.split(value).join(token + "R\uE001");
        });
      return { version: 1, state: packedState, html: html, assets: assets };
    }

    function scriptFor(nextPayload) {
      var json = JSON.stringify(nextPayload).replace(/<\//g, "<\\/");
      return "window.__IPYNB_TO_HTML_COMPACT_PAYLOAD__ = " + json + ";\n(" +
        compactRuntime.toString() + ")(window.__IPYNB_TO_HTML_COMPACT_PAYLOAD__);";
    }

    function snapshot(bootstrap) {
      var root = document.documentElement.cloneNode(true);
      var stack = root.querySelector("#cells-stack");
      var script = root.querySelector("#ipynb-to-html-bootstrap");
      if (!stack || !script) throw new Error("Could not find compact notebook payload in page");
      var nextPayload = packPayload(bootstrap, stack.innerHTML);
      stack.innerHTML = "";
      script.textContent = scriptFor(nextPayload);
      return "<!DOCTYPE html>\n" + root.outerHTML;
    }

    var assets = payload && payload.assets || [];
    var state = unpackValue(payload && payload.state || {}, assets);
    state.compactHtml = true;
    window.__IPYNB_TO_HTML__ = state;
    var stack = document.getElementById("cells-stack");
    if (stack) stack.innerHTML = expandHtml(payload && payload.html, assets);
    window.__IPYNB_TO_HTML_COMPACT_API__ = { snapshot: snapshot, pack: packPayload };
  }

  function compactBootstrapScript(bootstrap, bodyHtml) {
    var payloadJson = JSON.stringify(buildCompactPayload(bootstrap, bodyHtml)).replace(/<\//g, "<\\/");
    return "window.__IPYNB_TO_HTML_COMPACT_PAYLOAD__ = " + payloadJson + ";\n(" +
      compactRuntime.toString() + ")(window.__IPYNB_TO_HTML_COMPACT_PAYLOAD__);";
  }

  function unescapeHtml(text) {
    return String(text)
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#x27;/g, "'")
      .replace(/&#39;/g, "'")
      .replace(/&apos;/g, "'")
      .replace(/&#(\d+);/g, function (_, n) {
        return String.fromCharCode(parseInt(n, 10));
      })
      .replace(/&#x([0-9a-fA-F]+);/g, function (_, h) {
        return String.fromCharCode(parseInt(h, 16));
      })
      .replace(/&amp;/g, "&");
  }

  function warn() {
    var args = Array.prototype.slice.call(arguments);
    if (typeof process !== "undefined" && process.stderr && process.stderr.write) {
      process.stderr.write("warning: " + args.join(" ") + "\n");
    } else if (typeof console !== "undefined" && console.warn) {
      console.warn.apply(console, ["warning:"].concat(args));
    }
  }

  var markedApi = null;
  function getMarkedApi() {
    if (!markedApi) {
      var api = null;
      if (typeof require === "function") {
        try { api = require("./marked.umd.js"); } catch (e) { api = null; }
      }
      if (!api && typeof globalThis !== "undefined") api = globalThis.marked;
      if (!api || typeof api.parse !== "function")
        throw new Error("Load marked.umd.js before ipynb-to-html.js");
      markedApi = api;
    }
    return markedApi;
  }

  function markedParse(src) {
    var html = getMarkedApi().parse(src, { async: false, gfm: true, breaks: false });
    if (html && typeof html.then === "function")
      throw new Error("marked.parse returned a promise");
    return String(html || "");
  }

  // Same pipeline as JupyterLab: removeMath, parse GFM with marked, sanitize.
  function markdownToHtml(src) {
    var extracted = JupyterRemoveMath.removeMath(String(src || ""));
    var html = HtmlSanitize.sanitizeHtml(markedParse(extracted.text));
    return JupyterRemoveMath.restoreMathSpans(html, extracted.math, escapeHtml);
  }

  function tokenStyleMap(code) {
    var styles = new Array(code.length);
    for (var i = 0; i < styles.length; i++) styles[i] = null;
    TOKEN_RE.lastIndex = 0;
    var m;
    while ((m = TOKEN_RE.exec(code)) !== null) {
      var text = m[0];
      var css = null;
      if (m[4] != null && PY_KEYWORDS[text]) css = "tok-kw";
      else if (m[1] != null) css = "tok-comment";
      else if (m[2] != null) css = "tok-str";
      else if (m[3] != null) css = "tok-num";
      for (var k = m.index; k < m.index + text.length; k++) styles[k] = css;
      if (text.length === 0) TOKEN_RE.lastIndex++;
    }
    return styles;
  }

  function highlightPython(code) {
    return renderStyledPlain(code, tokenStyleMap(code), []);
  }

  function clampOpacity(value, label) {
    label = label || "opacity";
    var op = Number(value);
    if (!Number.isFinite(op)) throw new Error(label + " must be a number");
    if (op < 0 || op > 1)
      throw new Error(label + " must be between 0 and 1 inclusive");
    return op;
  }

  function colorWithOpacity(color, opacity) {
    opacity = Math.max(0, Math.min(1, Number(opacity)));
    if (!Number.isFinite(opacity)) opacity = 1;
    var c = HtmlSanitize.safeHexColor(color);
    var m = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.exec(c);
    if (m) {
      var h = m[1];
      var r, g, b;
      if (h.length === 3) {
        r = parseInt(h[0] + h[0], 16);
        g = parseInt(h[1] + h[1], 16);
        b = parseInt(h[2] + h[2], 16);
      } else if (h.length === 6) {
        r = parseInt(h.slice(0, 2), 16);
        g = parseInt(h.slice(2, 4), 16);
        b = parseInt(h.slice(4, 6), 16);
      } else {
        r = parseInt(h.slice(0, 2), 16);
        g = parseInt(h.slice(2, 4), 16);
        b = parseInt(h.slice(4, 6), 16);
        var aHex = parseInt(h.slice(6, 8), 16) / 255;
        opacity = Math.max(0, Math.min(1, aHex * opacity));
      }
      if (Math.abs(opacity - 1) < 1e-9) {
        if (h.length === 3) return c;
        return (
          "#" +
          [r, g, b]
            .map(function (x) {
              return ("0" + x.toString(16)).slice(-2);
            })
            .join("")
        );
      }
      // match Python :g style roughly
      var opStr = String(opacity);
      return "rgba(" + r + ", " + g + ", " + b + ", " + opStr + ")";
    }
    return "#ffe566";
  }


  function cellIdHash(value) {
    var h = 0x811c9dc5;
    value = String(value == null ? "" : value);
    for (var i = 0; i < value.length; i++) {
      h ^= value.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return ("00000000" + (h >>> 0).toString(16)).slice(-8);
  }

  function generateCellId(cell, index, salt) {
    cell = cell || {};
    var source = Array.isArray(cell.source)
      ? cell.source.join("")
      : String(cell.source == null ? "" : cell.source);
    return cellIdHash(
      String(cell.cell_type || "") + "\0" + source + "\0" +
      String(index == null ? 0 : index) + "\0" + String(salt || 0)
    );
  }

  function ensureNotebookCellIds(nb) {
    var cells = (nb && nb.cells) || [];
    var seen = Object.create(null);
    var reserved = Object.create(null);
    for (var r = 0; r < cells.length; r++) {
      var existing = cells[r] && typeof cells[r].id === "string" ? cells[r].id.trim() : "";
      if (existing) reserved[existing] = true;
    }
    for (var i = 0; i < cells.length; i++) {
      var cell = cells[i];
      var id = cell && typeof cell.id === "string" ? cell.id.trim() : "";
      if (!id || seen[id]) {
        var salt = 0;
        do {
          id = generateCellId(cell, i, salt++);
        } while (seen[id] || reserved[id]);
        cell.id = id;
      }
      seen[id] = true;
    }
    return nb;
  }

  function cellIdAtIndex(nb, index) {
    var cells = (nb && nb.cells) || [];
    var cell = cells[index];
    return cell && cell.id ? String(cell.id) : null;
  }

  function cellIndexById(nb, cellId) {
    if (cellId == null || cellId === "") return -1;
    var cells = (nb && nb.cells) || [];
    var want = String(cellId);
    for (var i = 0; i < cells.length; i++) {
      if (cells[i] && cells[i].id === want) return i;
    }
    return -1;
  }

  function resolveAnchorCellId(anchor, nb) {
    if (!anchor || anchor.target === "note") return anchor;
    if (anchor.target === "cell_range") {
      if (anchor.start_cell_id != null) anchor.start_cell_id = String(anchor.start_cell_id);
      if (anchor.end_cell_id != null) anchor.end_cell_id = String(anchor.end_cell_id);
      return anchor;
    }
    if (anchor.cell_id != null && String(anchor.cell_id)) {
      anchor.cell_id = String(anchor.cell_id);
      delete anchor.cell;
      delete anchor.legacy_cell;
      return anchor;
    }
    var legacy =
      anchor.legacy_cell != null
        ? anchor.legacy_cell
        : anchor.cell != null
          ? anchor.cell
          : null;
    if (legacy != null && nb) {
      var idx = Number(legacy);
      if (Number.isFinite(idx) && Math.floor(idx) === idx && idx >= 0) {
        var cid = cellIdAtIndex(nb, idx);
        if (cid) {
          anchor.cell_id = cid;
          delete anchor.cell;
          delete anchor.legacy_cell;
          return anchor;
        }
      }
    }
    return anchor;
  }

  function resolveNotesCellIds(notes, nb) {
    ensureNotebookCellIds(nb);
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      var anchors = n.anchors || [];
      for (var j = 0; j < anchors.length; j++) {
        resolveAnchorCellId(anchors[j], nb);
      }
    }
    return notes;
  }


  function makeAnchor(fields) {
    var cell_id = null;
    var legacy_cell = null;
    if (fields.cell_id != null && String(fields.cell_id) !== "") {
      cell_id = String(fields.cell_id);
    } else if (fields.legacy_cell != null) {
      legacy_cell = fields.legacy_cell;
    } else if (fields.cell != null && typeof fields.cell === "number") {
      legacy_cell = fields.cell;
    } else if (fields.cell != null && typeof fields.cell === "string" && fields.cell !== "") {
      // Treat non-empty string cell as cell_id (defensive)
      cell_id = String(fields.cell);
    }
    return {
      target: fields.target || "cell",
      substring: fields.substring || "",
      occurrence: fields.occurrence != null ? fields.occurrence : 0,
      cell_id: cell_id,
      legacy_cell: legacy_cell,
      output_index: fields.output_index != null ? fields.output_index : null,
      parent_note_id:
        fields.parent_note_id != null ? fields.parent_note_id : null,
      after_line: fields.after_line != null ? fields.after_line : null,
      side: fields.side != null ? fields.side : null,
      line: fields.line != null ? fields.line : null,
      start_cell_id: fields.start_cell_id != null ? String(fields.start_cell_id) : null,
      end_cell_id: fields.end_cell_id != null ? String(fields.end_cell_id) : null,
      range: fields.range || null,
      line_range: fields.line_range || null,
      start: fields.start != null ? fields.start : -1,
      end: fields.end != null ? fields.end : -1,
    };
  }

  function newRuntimeNoteId() {
    var cryptoObject = typeof globalThis !== "undefined" ? globalThis.crypto : null;
    if (cryptoObject && typeof cryptoObject.randomUUID === "function") {
      return cryptoObject.randomUUID();
    }
    var random = "";
    for (var i = 0; i < 4; i++) {
      random += Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, "0");
    }
    return "noted-" + random;
  }

  function runtimeNoteId(value) {
    return value != null && String(value).trim() ? String(value).trim() : newRuntimeNoteId();
  }


  function anchorToJsonObj(a) {
    var obj = {
      target: a.target,
    };
    if (a.target === "between_cells") {
      if (a.cell_id != null) obj.cell_id = a.cell_id;
      obj.side = a.side === "above" ? "above" : "below";
      if (a.line != null) obj.line = a.line | 0;
      return obj;
    }
    if (a.target === "cell_range") {
      obj.start_cell_id = a.start_cell_id;
      obj.end_cell_id = a.end_cell_id;
      return obj;
    }
    if (a.target === "between_lines") {
      if (a.cell_id != null) obj.cell_id = a.cell_id;
      if (a.line_range) obj.line_range = [a.line_range[0] | 0, a.line_range[1] | 0];
      else {
        var selectedLine = (a.after_line != null ? a.after_line | 0 : 0) +
          (a.side === "above" ? 1 : 0);
        obj.line_range = [Math.max(0, selectedLine), Math.max(0, selectedLine) + 1];
      }
      if (a.side === "above" || a.side === "below") obj.side = a.side;
      else if (a.position === "above" || a.position === "below") obj.side = a.position;
      if (a.substring) obj.substring = a.substring;
      return obj;
    }
    if (a.range) obj.range = [a.range[0] | 0, a.range[1] | 0];
    else if (a.start >= 0 && a.end >= a.start) obj.range = [a.start | 0, a.end | 0];
    else {
      obj.substring = a.substring;
      obj.occurrence = a.occurrence != null ? a.occurrence : 0;
    }
    if (a.target === "note") obj.parent_note_id = a.parent_note_id;
    else if (a.target === "output") {
      if (a.cell_id != null) obj.cell_id = a.cell_id;
      obj.output_index = a.output_index != null ? a.output_index | 0 : 0;
    } else if (a.cell_id != null) {
      obj.cell_id = a.cell_id;
    }
    return obj;
  }

  function makeNote(fields) {
    var n = {
      note_id: fields.note_id,
      runtime_note_id: runtimeNoteId(fields.runtime_note_id),
      kind: fields.kind === "individual" ? "individual" : null,
      individual_comment_id: fields.individual_comment_id == null ? null : String(fields.individual_comment_id),
      confidence: fields.confidence != null && Number.isFinite(Number(fields.confidence)) ? Number(fields.confidence) : null,
      color: fields.color,
      color_mode: fields.color_mode === "manual" ? "manual" : (fields.color_mode === "auto" ? "auto" : null),
      header: fields.header || "",
      comment: fields.comment || "",
      opacity: fields.opacity != null ? fields.opacity : 1,
      anchors: fields.anchors || [],
      start: fields.start != null ? fields.start : -1,
      end: fields.end != null ? fields.end : -1,
      anchor_index: fields.anchor_index != null ? fields.anchor_index : 0,
    };
    return n;
  }

  function notePrimary(n) {
    if (!n.anchors || !n.anchors.length)
      throw new Error("note " + n.note_id + " has no anchors");
    return n.anchors[0];
  }

  function noteHasComment(n) {
    return !!(n.comment && String(n.comment).trim());
  }

  /** Card + connector: empty header AND empty comment → highlight only. */
  function noteShowsCard(n) {
    var h = n.header && String(n.header).trim();
    var c = n.comment && String(n.comment).trim();
    return !!(h || c);
  }

  function noteTarget(n) {
    return n.anchors && n.anchors.length ? notePrimary(n).target : "cell";
  }


  function noteCell(n) {
    // Returns cell_id string (or null) for the primary anchor
    if (!(n.anchors && n.anchors.length)) return null;
    var p = notePrimary(n);
    if (p.target === "cell_range") return p.start_cell_id != null ? p.start_cell_id : null;
    return p.cell_id != null ? p.cell_id : null;
  }

  function noteOutputIndex(n) {
    return n.anchors && n.anchors.length ? notePrimary(n).output_index : null;
  }

  function noteParentId(n) {
    return n.anchors && n.anchors.length
      ? notePrimary(n).parent_note_id
      : null;
  }

  function noteIsNoteTarget(n) {
    return noteTarget(n) === "note";
  }

  function noteIsOutputTarget(n) {
    return noteTarget(n) === "output";
  }

  function noteHighlightCssBg(n) {
    return colorWithOpacity(n.color, n.opacity);
  }

  function noteSpanForAnchor(n, anchorIndex, start, end) {
    return makeNote({
      note_id: n.note_id,
      runtime_note_id: n.runtime_note_id,
      kind: n.kind,
      individual_comment_id: n.individual_comment_id,
      confidence: n.confidence,
      color: n.color,
      color_mode: n.color_mode,
      header: n.header,
      comment: n.comment,
      opacity: n.opacity,
      anchors: n.anchors,
      start: start,
      end: end,
      anchor_index: anchorIndex,
    });
  }


  function noteToJsonObj(n) {
    // Note-level fields only. Positioning / match fields live on anchors.
    // Legacy flat notes are still accepted by parseOneAnchor / parseNotesList.
    var obj = {
      color: n.color,
      opacity: n.opacity,
      anchors: (n.anchors || []).map(anchorToJsonObj),
    };
    if (n.color_mode === "auto" || n.color_mode === "manual") obj.color_mode = n.color_mode;
    if (n.kind === "individual") obj.kind = "individual";
    if (n.individual_comment_id) obj.individual_comment_id = String(n.individual_comment_id);
    if (n.confidence != null && Number.isFinite(Number(n.confidence))) obj.confidence = Number(n.confidence);
    if (n.header && String(n.header).trim()) obj.header = String(n.header);
    if (n.comment) obj.comment = n.comment;
    return obj;
  }


  function parseOneAnchor(item, label) {
    var target = item.target || "cell";
    if (
      target !== "cell" &&
      target !== "note" &&
      target !== "output" &&
      target !== "between_lines" &&
      target !== "between_cells" &&
      target !== "cell_range"
    )
      throw new Error(
        label + ": target must be 'cell', 'note', 'output', 'between_lines', 'between_cells', or 'cell_range'"
      );

    var substring = item.substring != null ? item.substring : "";
    if (typeof substring !== "string") substring = String(substring);
    var range = null;
    if (item.range != null) {
      if (!Array.isArray(item.range) || item.range.length !== 2)
        throw new Error(label + ": range must be [start, end]");
      var rangeStart = Number(item.range[0]);
      var rangeEnd = Number(item.range[1]);
      if (!Number.isFinite(rangeStart) || Math.floor(rangeStart) !== rangeStart ||
          !Number.isFinite(rangeEnd) || Math.floor(rangeEnd) !== rangeEnd ||
          rangeStart < 0 || rangeEnd <= rangeStart)
        throw new Error(label + ": range must contain integers with 0 <= start < end");
      range = [rangeStart | 0, rangeEnd | 0];
    }
    if (target !== "between_lines" && target !== "between_cells" && target !== "cell_range" && substring === "" && !range)
      throw new Error(label + ": requires range or a legacy non-empty substring");

    var occRaw = item.occurrence != null ? item.occurrence : 0;
    if (typeof occRaw === "boolean")
      throw new Error(label + ": occurrence must be an integer");
    var occurrence = Number(occRaw);
    if (!Number.isFinite(occurrence) || Math.floor(occurrence) !== occurrence)
      throw new Error(label + ": occurrence must be an integer");
    occurrence = occurrence | 0;
    if (occurrence < 0)
      throw new Error(label + ": occurrence must be >= 0");

    var cell_id = null;
    var legacy_cell = null;
    var output_index = null;
    var parent_note_id = null;
    var after_line = null;
    var line_range = null;
    var cell_line = null;
    var start_cell_id = null;
    var end_cell_id = null;

    function parseCellRef(obj, lbl) {
      if (obj.cell_id != null && String(obj.cell_id).trim() !== "") {
        return { cell_id: String(obj.cell_id), legacy_cell: null };
      }
      if (!("cell" in obj))
        throw new Error(lbl + " requires cell_id (or legacy numeric cell)");
      var cell = Number(obj.cell);
      if (!Number.isFinite(cell) || Math.floor(cell) !== cell)
        throw new Error(lbl + ": cell must be an integer when cell_id is absent");
      return { cell_id: null, legacy_cell: cell | 0 };
    }

    if (target === "note") {
      if (!("parent_note_id" in item))
        throw new Error(label + ": note target requires parent_note_id");
      parent_note_id = Number(item.parent_note_id);
      if (!Number.isFinite(parent_note_id) || Math.floor(parent_note_id) !== parent_note_id)
        throw new Error(label + ": parent_note_id must be an integer");
      parent_note_id = parent_note_id | 0;
    } else if (target === "output") {
      var cref = parseCellRef(item, label + ": output target");
      cell_id = cref.cell_id;
      legacy_cell = cref.legacy_cell;
      if (!("output_index" in item))
        throw new Error(label + ": output target requires output_index");
      output_index = Number(item.output_index);
      if (!Number.isFinite(output_index) || Math.floor(output_index) !== output_index)
        throw new Error(label + ": output_index must be an integer");
      output_index = output_index | 0;
      if (output_index < 0)
        throw new Error(label + ": output_index must be >= 0");
    } else if (target === "cell_range") {
      if (item.start_cell_id == null || String(item.start_cell_id).trim() === "")
        throw new Error(label + ": cell_range target requires start_cell_id");
      if (item.end_cell_id == null || String(item.end_cell_id).trim() === "")
        throw new Error(label + ": cell_range target requires end_cell_id");
      start_cell_id = String(item.start_cell_id);
      end_cell_id = String(item.end_cell_id);
    } else if (target === "between_cells") {
      cref = parseCellRef(item, label + ": between_cells target");
      cell_id = cref.cell_id;
      legacy_cell = cref.legacy_cell;
      var cellSide = item.side != null ? item.side : item.position;
      if (cellSide !== "above" && cellSide !== "below")
        throw new Error(label + ': between_cells target requires side "above" or "below"');
      if (item.line != null) {
        var parsedLine = Number(item.line);
        if (!Number.isFinite(parsedLine) || Math.floor(parsedLine) !== parsedLine || parsedLine < 0)
          throw new Error(label + ": line must be an integer >= 0");
        cell_line = parsedLine | 0;
      }
    } else if (target === "between_lines") {
      cref = parseCellRef(item, label + ": between_lines target");
      cell_id = cref.cell_id;
      legacy_cell = cref.legacy_cell;
      if (item.line_range != null) {
        if (!Array.isArray(item.line_range) || item.line_range.length !== 2)
          throw new Error(label + ": line_range must be [start, end]");
        var lineStart = Number(item.line_range[0]);
        var lineEnd = Number(item.line_range[1]);
        if (!Number.isFinite(lineStart) || Math.floor(lineStart) !== lineStart ||
            !Number.isFinite(lineEnd) || Math.floor(lineEnd) !== lineEnd ||
            lineStart < 0 || lineEnd <= lineStart)
          throw new Error(label + ": line_range must contain integers with 0 <= start < end");
        line_range = [lineStart | 0, lineEnd | 0];
      } else {
        if (!("after_line" in item))
          throw new Error(label + ": between_lines target requires line_range (or legacy after_line)");
        after_line = Number(item.after_line);
        if (!Number.isFinite(after_line) || Math.floor(after_line) !== after_line)
          throw new Error(label + ": after_line must be an integer");
        after_line = after_line | 0;
        if (after_line < -1)
          throw new Error(label + ": after_line must be >= -1");
      }
    } else {
      cref = parseCellRef(item, label + ": cell target");
      cell_id = cref.cell_id;
      legacy_cell = cref.legacy_cell;
    }

    var side = null;
    if (target === "between_cells") {
      side = cellSide;
    } else if (target === "between_lines") {
      var sideRaw = item.side != null ? item.side : item.position;
      if (sideRaw === "above" || sideRaw === "below") side = sideRaw;
      if (line_range) after_line = side === "above" ? line_range[0] - 1 : line_range[1] - 1;
    }

    return makeAnchor({
      target: target,
      substring: substring,
      occurrence: occurrence,
      cell_id: cell_id,
      legacy_cell: legacy_cell,
      output_index: output_index,
      parent_note_id: parent_note_id,
      after_line: after_line,
      range: range,
      line_range: line_range,
      side: side,
      line: cell_line,
      start_cell_id: start_cell_id,
      end_cell_id: end_cell_id,
    });
  }

  function parseNotesList(data, label) {
    label = label || "notes";
    if (data == null) return [];
    if (!Array.isArray(data))
      throw new Error(label + " must be a JSON array");
    var notes = [];
    var runtimeIds = Object.create(null);
    for (var i = 0; i < data.length; i++) {
      var item = data[i];
      if (!item || typeof item !== "object" || Array.isArray(item))
        throw new Error(label + "[" + i + "] must be an object");
      if (!("color" in item))
        throw new Error(label + "[" + i + "] requires color");
      var color = item.color;
      if (typeof color !== "string" || !color.trim())
        throw new Error(label + "[" + i + "]: color must be a non-empty string");
      color = HtmlSanitize.safeHexColor(color);
      var color_mode = item.color_mode == null ? null : String(item.color_mode);
      if (color_mode !== null && color_mode !== "auto" && color_mode !== "manual")
        throw new Error(label + "[" + i + "].color_mode must be auto or manual");
      var comment = item.comment || "";
      if (typeof comment !== "string") comment = String(comment);
      var header = item.header || "";
      if (typeof header !== "string") header = String(header);
      var kind = item.kind == null ? null : String(item.kind);
      if (kind !== null && kind !== "individual")
        throw new Error(label + "[" + i + "].kind must be individual");
      var individual_comment_id = item.individual_comment_id == null ? null : String(item.individual_comment_id).trim();
      if (item.individual_comment_id != null && !individual_comment_id)
        throw new Error(label + "[" + i + "].individual_comment_id must be a non-empty string");
      var confidence = null;
      if (item.confidence != null) {
        confidence = Number(item.confidence);
        if (!Number.isFinite(confidence) || confidence < 0 || confidence > 100)
          throw new Error(label + "[" + i + "].confidence must be between 0 and 100");
      }
      var opacity;
      if ("opacity" in item && item.opacity != null)
        opacity = clampOpacity(item.opacity, label + "[" + i + "].opacity");
      else if ("alpha" in item && item.alpha != null)
        opacity = clampOpacity(item.alpha, label + "[" + i + "].alpha");
      else opacity = 1.0;

      var anchors = [];
      var anchorsRaw = item.anchors;
      if (anchorsRaw != null) {
        if (!Array.isArray(anchorsRaw) || !anchorsRaw.length)
          throw new Error(label + "[" + i + "]: anchors must be a non-empty array");
        for (var j = 0; j < anchorsRaw.length; j++) {
          var a = anchorsRaw[j];
          if (!a || typeof a !== "object" || Array.isArray(a))
            throw new Error(
              label + "[" + i + "].anchors[" + j + "] must be an object"
            );
          anchors.push(
            parseOneAnchor(a, label + "[" + i + "].anchors[" + j + "]")
          );
        }
      } else {
        if (
          item.target !== "between_lines" &&
          item.target !== "between_cells" &&
          !("substring" in item)
        )
          throw new Error(label + "[" + i + "] requires substring (or anchors)");
        anchors.push(parseOneAnchor(item, label + "[" + i + "]"));
      }
      var note = makeNote({
          note_id: i,
          runtime_note_id: item.runtime_note_id,
          kind: kind,
          individual_comment_id: individual_comment_id,
          confidence: confidence,
          color: color,
          color_mode: color_mode,
          header: header,
          comment: comment,
          opacity: opacity,
          anchors: anchors,
        });
      if (runtimeIds[note.runtime_note_id])
        throw new Error(label + "[" + i + "].runtime_note_id must be unique");
      runtimeIds[note.runtime_note_id] = true;
      notes.push(note);
    }
    return notes;
  }

  function notesFromNotebook(nb) {
    var meta = (nb && nb.metadata) || {};
    var block = meta[NOTES_META_KEY] || {};
    if (!block || typeof block !== "object" || Array.isArray(block)) return [];
    return parseNotesList(
      block.notes,
      "metadata." + NOTES_META_KEY + ".notes"
    );
  }

  function stripStoredNotes(nb) {
    if (!nb || !nb.metadata || !nb.metadata[NOTES_META_KEY]) return nb;
    delete nb.metadata[NOTES_META_KEY].notes;
    return nb;
  }

  function findNthOccurrence(source, substring, occurrence) {
    var start = 0;
    var found = 0;
    while (true) {
      var idx = source.indexOf(substring, start);
      if (idx < 0) return -1;
      if (found === occurrence) return idx;
      found += 1;
      start = idx + substring.length;
    }
  }


  function matchNotesToSource(source, notes) {
    var spans = [];
    for (var ni = 0; ni < notes.length; ni++) {
      var note = notes[ni];
      for (var ai = 0; ai < note.anchors.length; ai++) {
        var anc = note.anchors[ai];
        if (anc.target !== "cell" && anc.target !== "output") continue;
        var idx = anc.range ? anc.range[0] : findNthOccurrence(source, anc.substring, anc.occurrence);
        var end = anc.range ? anc.range[1] : idx + anc.substring.length;
        if (anc.range && (idx < 0 || end > source.length || end <= idx)) idx = -1;
        if (idx < 0) {
          warn(
            "note " +
              note.note_id +
              " anchor[" +
              ai +
              "] substring not found (target=" +
              anc.target +
              ", cell_id=" +
              anc.cell_id +
              ", output_index=" +
              anc.output_index +
              ", occurrence=" +
              anc.occurrence +
              ")"
          );
          continue;
        }
        anc.start = idx;
        anc.end = end;
        anc.substring = source.slice(idx, end);
        spans.push(noteSpanForAnchor(note, ai, anc.start, anc.end));
      }
    }
    return spans;
  }


  function matchCellSourceAnchors(source, notes, cellId) {
    var spans = [];
    for (var ni = 0; ni < notes.length; ni++) {
      var note = notes[ni];
      for (var ai = 0; ai < note.anchors.length; ai++) {
        var anc = note.anchors[ai];
        if (anc.target !== "cell" || anc.cell_id !== cellId) continue;
        var idx = anc.range ? anc.range[0] : findNthOccurrence(source, anc.substring, anc.occurrence);
        var end = anc.range ? anc.range[1] : idx + anc.substring.length;
        if (anc.range && (idx < 0 || end > source.length || end <= idx)) idx = -1;
        if (idx < 0) {
          warn(
            "note " +
              note.note_id +
              " anchor[" +
              ai +
              "] not in cell_id " +
              cellId +
              " source (occurrence=" +
              anc.occurrence +
              ")"
          );
          continue;
        }
        anc.start = idx;
        anc.end = end;
        anc.substring = source.slice(idx, end);
        spans.push(noteSpanForAnchor(note, ai, anc.start, anc.end));
      }
    }
    return spans;
  }


  function matchOutputAnchors(source, notes, cellId, outputIndex) {
    var spans = [];
    for (var ni = 0; ni < notes.length; ni++) {
      var note = notes[ni];
      for (var ai = 0; ai < note.anchors.length; ai++) {
        var anc = note.anchors[ai];
        if (
          anc.target !== "output" ||
          anc.cell_id !== cellId ||
          anc.output_index !== outputIndex
        )
          continue;
        var idx = anc.range ? anc.range[0] : findNthOccurrence(source, anc.substring, anc.occurrence);
        var end = anc.range ? anc.range[1] : idx + anc.substring.length;
        if (anc.range && (idx < 0 || end > source.length || end <= idx)) idx = -1;
        if (idx < 0) {
          warn(
            "note " +
              note.note_id +
              " anchor[" +
              ai +
              "] not in cell_id " +
              cellId +
              " output " +
              outputIndex
          );
          continue;
        }
        anc.start = idx;
        anc.end = end;
        anc.substring = source.slice(idx, end);
        spans.push(noteSpanForAnchor(note, ai, anc.start, anc.end));
      }
    }
    return spans;
  }


  function resolveAllNoteMatches(notes) {
    var byId = {};
    for (var i = 0; i < notes.length; i++) byId[notes[i].note_id] = notes[i];
    for (var ni = 0; ni < notes.length; ni++) {
      var note = notes[ni];
      for (var ai = 0; ai < note.anchors.length; ai++) {
        var anc = note.anchors[ai];
        if (anc.target !== "note") continue;
        var parent =
          anc.parent_note_id != null ? byId[anc.parent_note_id] : null;
        if (!parent || !noteHasComment(parent)) {
          warn(
            "note " +
              note.note_id +
              " anchor[" +
              ai +
              "] parent_note_id=" +
              anc.parent_note_id +
              " missing"
          );
          anc.start = -1;
          anc.end = -1;
          continue;
        }
        var idx = anc.range ? anc.range[0] : findNthOccurrence(
          parent.comment,
          anc.substring,
          anc.occurrence
        );
        var end = anc.range ? anc.range[1] : idx + anc.substring.length;
        if (anc.range && (idx < 0 || end > parent.comment.length || end <= idx)) idx = -1;
        if (idx < 0) {
          warn(
            "note " +
              note.note_id +
              " anchor[" +
              ai +
              "] substring not found in parent comment"
          );
          anc.start = -1;
          anc.end = -1;
          continue;
        }
        anc.start = idx;
        anc.end = end;
        anc.substring = parent.comment.slice(idx, end);
        try {
          anc.cell_id = noteCell(parent);
        } catch (e) {
          /* ignore */
        }
      }
    }
    return notes;
  }

  function lineSegments(start, end, text) {
    var segments = [];
    var i = start;
    while (i < end) {
      var nl = text.indexOf("\n", i);
      if (nl === -1 || nl >= end) {
        if (i < end) segments.push([i, end]);
        break;
      }
      if (nl > i) segments.push([i, nl]);
      i = nl + 1;
    }
    return segments;
  }

  function noteIntervals(source, notes) {
    var intervals = [];
    for (var ni = 0; ni < notes.length; ni++) {
      var note = notes[ni];
      if (note.start < 0) continue;
      var segs = lineSegments(note.start, note.end, source);
      for (var si = 0; si < segs.length; si++) {
        var a = segs[si][0];
        var b = segs[si][1];
        if (a < b) intervals.push({ a: a, b: b, note: note });
      }
    }
    return intervals;
  }

  function isDiffDecoration(note) {
    return String(note && note.note_id != null ? note.note_id : "").indexOf("__diff_") === 0;
  }

  function decorationMarkClass(note) {
    var id = String(note && note.note_id != null ? note.note_id : "");
    if (id.indexOf("__diff_del_") === 0) return "diff-inline diff-inline-del";
    if (id.indexOf("__diff_add_") === 0) return "diff-inline diff-inline-add";
    return "note-hl";
  }

  function decorationKey(note) {
    return note.note_id + ":" + (note.anchor_index != null ? note.anchor_index : 0);
  }

  function isPartialNoteDiffCrossing(a, b) {
    if (isDiffDecoration(a) === isDiffDecoration(b)) return false;
    var note = isDiffDecoration(a) ? b : a;
    var diff = isDiffDecoration(a) ? a : b;
    if (note.start >= diff.end || diff.start >= note.end) return false;
    var noteContains = note.start <= diff.start && note.end >= diff.end;
    var diffContains = diff.start <= note.start && diff.end >= note.end;
    return !noteContains && !diffContains;
  }

  function containmentContainerKeys(notes) {
    var containers = {};
    var userNotes = notes.filter(function (note) { return !isDiffDecoration(note); });
    var diffs = notes.filter(isDiffDecoration);
    function setContainer(container, contained, level) {
      var key = decorationKey(container);
      var containedKey = decorationKey(contained);
      var info = containers[key] || { level: 0, padLeft: false, padRight: false, children: {} };
      info.level = Math.max(info.level, level);
      if (container.start === contained.start) info.padLeft = true;
      if (container.end === contained.end) info.padRight = true;
      if (key !== containedKey) info.children[containedKey] = true;
      containers[key] = info;
    }
    function compareNoteOrder(a, b) {
      var la = a.end - a.start;
      var lb = b.end - b.start;
      if (a.start !== b.start) return a.start - b.start;
      if (la !== lb) return lb - la;
      if (a.note_id !== b.note_id) {
        if (typeof a.note_id === "number" && typeof b.note_id === "number") {
          return a.note_id - b.note_id;
        }
        return String(a.note_id).localeCompare(String(b.note_id));
      }
      return (a.anchor_index || 0) - (b.anchor_index || 0);
    }
    for (var ni = 0; ni < userNotes.length; ni++) {
      var note = userNotes[ni];
      for (var di = 0; di < diffs.length; di++) {
        var diff = diffs[di];
        if (note.start >= diff.end || diff.start >= note.end) continue;
        var same = note.start === diff.start && note.end === diff.end;
        var noteContains = note.start <= diff.start && note.end >= diff.end;
        var diffContains = diff.start <= note.start && diff.end >= note.end;
        if (same || diffContains) setContainer(diff, note, 1);
        else if (noteContains || isPartialNoteDiffCrossing(note, diff)) {
          setContainer(note, diff, 1);
        }
      }
    }
    for (var ai = 0; ai < userNotes.length; ai++) {
      for (var bi = ai + 1; bi < userNotes.length; bi++) {
        var a = userNotes[ai];
        var b = userNotes[bi];
        if (decorationKey(a) === decorationKey(b) || a.start >= b.end || b.start >= a.end) continue;
        var aContains = a.start <= b.start && a.end >= b.end;
        var bContains = b.start <= a.start && b.end >= a.end;
        var outer;
        var inner;
        if (aContains && !bContains) {
          outer = a; inner = b;
        } else if (bContains && !aContains) {
          outer = b; inner = a;
        } else if (compareNoteOrder(a, b) <= 0) {
          outer = a; inner = b;
        } else {
          outer = b; inner = a;
        }
        setContainer(outer, inner, 1);
      }
    }
    function resolveLevel(key, visiting) {
      var info = containers[key];
      if (!info) return 0;
      if (info.resolved) return info.level;
      if (visiting[key]) return info.level;
      visiting[key] = true;
      var level = Math.max(1, info.level);
      Object.keys(info.children).forEach(function (childKey) {
        level = Math.max(level, 1 + resolveLevel(childKey, visiting));
      });
      delete visiting[key];
      info.level = level;
      info.resolved = true;
      return level;
    }
    Object.keys(containers).forEach(function (key) { resolveLevel(key, {}); });
    return containers;
  }

  function addOverlapClass(classes, index, name) {
    classes[index] += (classes[index] ? " " : "") + name;
  }

  function overlapPresentationForEdges(cover, containerKeys, isFirst, isLast) {
    var classes = [];
    var noteIndex = -1;
    var diffIndex = -1;
    for (var i = 0; i < cover.length; i++) {
      var containerInfo = containerKeys[decorationKey(cover[i])];
      var containerClass = "";
      if (containerInfo) {
        containerClass = "note-diff-container" +
          (containerInfo.level > 1 ? " note-diff-outer-container" : "") +
          (containerInfo.padLeft && isFirst(cover[i]) ? " note-diff-pad-left" : "") +
          (containerInfo.padRight && isLast(cover[i]) ? " note-diff-pad-right" : "");
      }
      classes.push(containerClass);
      if (cover.length > 1) addOverlapClass(classes, i, "note-overlap-intermediate");
      if (!isFirst(cover[i])) addOverlapClass(classes, i, "note-overlap-open-left");
      else if (containerInfo) addOverlapClass(classes, i, "note-overlap-exposed-left");
      if (!isLast(cover[i])) addOverlapClass(classes, i, "note-overlap-open-right");
      else if (containerInfo) addOverlapClass(classes, i, "note-overlap-exposed-right");
      if (isDiffDecoration(cover[i])) diffIndex = i;
      else noteIndex = i;
    }
    if (noteIndex < 0 || diffIndex < 0) return classes;
    for (i = 0; i < cover.length; i++) {
      if (i !== noteIndex && !isDiffDecoration(cover[i])) {
        addOverlapClass(classes, i, "note-overlap-muted");
      }
    }
    var note = cover[noteIndex];
    var diff = cover[diffIndex];
    var same = note.start === diff.start && note.end === diff.end;
    if (same) {
      addOverlapClass(classes, diffIndex, "note-diff-equal");
    }
    return classes;
  }

  function overlapPresentation(cover, containerKeys, segmentStart, segmentEnd) {
    return overlapPresentationForEdges(
      cover,
      containerKeys,
      function (note) { return segmentStart === note.start; },
      function (note) { return segmentEnd === note.end; }
    );
  }

  function overlapPaintStyle(note, containerKeys) {
    var info = containerKeys[decorationKey(note)];
    if (!info) return "";
    var expand = (18 + (Math.max(1, info.level) - 1) * 16) / 100;
    return "--note-overlap-expand:" + expand.toFixed(2).replace(/^0/, "") + "em;";
  }

  function nestOrder(notes, containerKeys) {
    return notes.slice().sort(function (a, b) {
      var aLevel = containerKeys[decorationKey(a)] ? containerKeys[decorationKey(a)].level : 0;
      var bLevel = containerKeys[decorationKey(b)] ? containerKeys[decorationKey(b)].level : 0;
      if (aLevel !== bLevel) return bLevel - aLevel;
      if (isPartialNoteDiffCrossing(a, b)) {
        return isDiffDecoration(a) ? 1 : -1;
      }
      var la = a.end - a.start;
      var lb = b.end - b.start;
      if (a.start !== b.start) return a.start - b.start;
      if (la !== lb) return lb - la;
      if (a.note_id !== b.note_id) {
        if (isDiffDecoration(a) !== isDiffDecoration(b)) {
          return isDiffDecoration(a) ? -1 : 1;
        }
        if (typeof a.note_id === "number" && typeof b.note_id === "number") {
          return a.note_id - b.note_id;
        }
        return String(a.note_id).localeCompare(String(b.note_id));
      }
      return a.anchor_index - b.anchor_index;
    });
  }

  function renderStyledPlain(source, styles, notes) {
    var intervals = noteIntervals(source, notes);
    var containerKeys = containmentContainerKeys(notes);
    var bounds = { 0: true };
    bounds[source.length] = true;
    for (var ii = 0; ii < intervals.length; ii++) {
      bounds[intervals[ii].a] = true;
      bounds[intervals[ii].b] = true;
    }
    var points = Object.keys(bounds)
      .map(Number)
      .sort(function (a, b) {
        return a - b;
      });

    function covering(pos, end) {
      var hit = [];
      var seen = {};
      for (var k = 0; k < intervals.length; k++) {
        var iv = intervals[k];
        var key = iv.note.note_id + ":" + iv.note.anchor_index;
        if (iv.a < end && iv.b > pos && !seen[key]) {
          hit.push(iv.note);
          seen[key] = true;
        }
      }
      return nestOrder(hit, containerKeys);
    }

    var segments = [];
    for (var pi = 0; pi < points.length - 1; pi++) {
      var a = points[pi];
      var b = points[pi + 1];
      if (a >= b) continue;
      segments.push({ a: a, b: b, cover: covering(a, b) });
    }

    var anchorSeg = {};
    for (var si = 0; si < segments.length; si++) {
      var cover = segments[si].cover;
      for (var ci = 0; ci < cover.length; ci++) {
        var note = cover[ci];
        if (noteShowsCard(note))
          anchorSeg[note.note_id + ":" + note.anchor_index] = si;
      }
    }

    var out = [];
    for (si = 0; si < segments.length; si++) {
      a = segments[si].a;
      b = segments[si].b;
      cover = segments[si].cover;
      var overlapClasses = overlapPresentation(cover, containerKeys, a, b);
      var chunk = source.slice(a, b);
      var styledParts = [];
      var i = 0;
      while (i < chunk.length) {
        var absI = a + i;
        var st = absI < styles.length ? styles[absI] : null;
        var j = i + 1;
        while (j < chunk.length) {
          var absJ = a + j;
          var stJ = absJ < styles.length ? styles[absJ] : null;
          if (stJ !== st) break;
          j++;
        }
        var piece = escapeHtml(chunk.slice(i, j));
        if (st) piece = '<span class="' + st + '">' + piece + "</span>";
        styledParts.push(piece);
        i = j;
      }
      var inner = styledParts.join("");
      if (
        cover.length &&
        containerKeys[decorationKey(cover[cover.length - 1])]
      ) {
        inner = '<span class="note-overlap-content">' + inner + "</span>";
      }
      var opens = [];
      var closes = [];
      for (ci = 0; ci < cover.length; ci++) {
        note = cover[ci];
        var diffDecoration = isDiffDecoration(note);
        var bg = noteHighlightCssBg(note);
        var isAnchor =
          noteShowsCard(note) &&
          anchorSeg[note.note_id + ":" + note.anchor_index] === si;
        var anchor = isAnchor ? ' data-note-anchor="1"' : "";
        opens.push(
          '<mark class="' +
            decorationMarkClass(note) +
            (overlapClasses[ci] ? " " + overlapClasses[ci] : "") +
            '" data-note="' +
            note.note_id +
            '" data-anchor="' +
            note.anchor_index +
            '"' +
            anchor +
            ' style="' +
            overlapPaintStyle(note, containerKeys) +
            (diffDecoration ? "--diff-highlight:" : "--note-highlight:") +
            escapeHtml(bg) +
            ";background-color:" +
            escapeHtml(bg) +
            '">'
        );
        closes.push("</mark>");
      }
      out.push(opens.join("") + inner + closes.reverse().join(""));
    }
    return out.join("");
  }

  function highlightPythonWithNotes(source, notes) {
    return renderStyledPlain(source, tokenStyleMap(source), notes);
  }

  function renderPlainWithNotes(source, notes) {
    var styles = new Array(source.length);
    for (var i = 0; i < styles.length; i++) styles[i] = null;
    return renderStyledPlain(source, styles, notes);
  }

  function softVisibleNeedle(frag) {
    var linesOut = [];
    var lines = String(frag).replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    for (var li = 0; li < lines.length; li++) {
      var s = lines[li].trim();
      s = s.replace(/^#{1,6}\s+/, "");
      s = s.replace(/^[-*+]\s+/, "");
      s = s.replace(/^\d+\.\s+/, "");
      s = s.replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1");
      s = s.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
      s = s.replace(/`([^`]+)`/g, "$1");
      s = s.replace(/\*\*/g, "").replace(/__/g, "");
      s = s.replace(/(?<!\w)\*([^*]+)\*(?!\w)/g, "$1");
      s = s.replace(/(?<!\w)_([^_]+)_(?!\w)/g, "$1");
      if (s) linesOut.push(s);
    }
    return linesOut.join("\n");
  }

  function htmlTextChunks(htmlFrag) {
    var chunks = [];
    var i = 0;
    var n = htmlFrag.length;
    while (i < n) {
      if (htmlFrag[i] === "<") {
        var j = htmlFrag.indexOf(">", i);
        if (j < 0) {
          chunks.push(["text", htmlFrag.slice(i)]);
          break;
        }
        chunks.push(["tag", htmlFrag.slice(i, j + 1)]);
        i = j + 1;
      } else {
        j = htmlFrag.indexOf("<", i);
        if (j < 0) {
          chunks.push(["text", htmlFrag.slice(i)]);
          break;
        }
        chunks.push(["text", htmlFrag.slice(i, j)]);
        i = j;
      }
    }
    return chunks;
  }

  function findInText(haystack, needle, occurrence) {
    occurrence = occurrence || 0;
    if (!needle) return -1;
    var start = 0;
    var found = 0;
    while (true) {
      var idx = haystack.indexOf(needle, start);
      if (idx < 0) return -1;
      if (found === occurrence) return idx;
      found += 1;
      start = idx + needle.length;
    }
  }

  // CommonMark drops a backslash that escapes ASCII punctuation (\{ \} \_ ...).
  function markdownUnescapePunct(text) {
    return String(text).replace(/\\([!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~])/g, "$1");
  }

  function countNeedleBefore(haystack, needle, beforeIndex) {
    if (!needle) return 0;
    var start = 0;
    var found = 0;
    while (true) {
      var idx = haystack.indexOf(needle, start);
      if (idx < 0 || idx >= beforeIndex) return found;
      found += 1;
      start = idx + needle.length;
    }
  }

  // Source needle after Markdown eats escape backslashes. Occurrence is counted
  // in the unescaped source so a later copy (two \right\} in one formula) wins.
  function rangeForMarkdownEscapes(textContent, source, noteStart, frag) {
    var visibleFrag = markdownUnescapePunct(frag);
    if (!visibleFrag || visibleFrag === frag) return null;
    var needles = [visibleFrag];
    var soft = softVisibleNeedle(visibleFrag);
    if (soft && soft !== visibleFrag && soft !== frag) needles.push(soft);
    var visibleSource = markdownUnescapePunct(source);
    var visibleStart = markdownUnescapePunct(source.slice(0, Math.max(0, noteStart))).length;
    for (var n = 0; n < needles.length; n++) {
      var needle = needles[n];
      var occ = countNeedleBefore(visibleSource, needle, visibleStart);
      var at = findInText(textContent, needle, occ);
      if (at < 0) at = findInText(textContent, needle, 0);
      if (at >= 0) return [at, at + needle.length];
    }
    return null;
  }

  function renderedNeedleCandidates(text) {
    var unescaped = markdownUnescapePunct(text);
    var list = [text, unescaped, softVisibleNeedle(unescaped), softVisibleNeedle(text), String(text).trim()];
    var out = [];
    var seen = {};
    for (var i = 0; i < list.length; i++) {
      var cand = list[i];
      if (!cand || seen[cand]) continue;
      seen[cand] = true;
      out.push(cand);
    }
    return out;
  }

  function findRenderedNeedle(textContent, source, noteStart, needle) {
    if (!needle) return -1;
    var srcAt = source.indexOf(needle, Math.max(0, noteStart));
    var at;
    if (srcAt >= 0) {
      at = findInText(textContent, needle, countNeedleBefore(source, needle, srcAt));
      if (at < 0) at = findInText(textContent, needle, 0);
      return at;
    }
    var visibleSource = markdownUnescapePunct(source);
    var visibleStart = markdownUnescapePunct(source.slice(0, Math.max(0, noteStart))).length;
    at = findInText(textContent, needle, countNeedleBefore(visibleSource, needle, visibleStart));
    if (at < 0) at = findInText(textContent, needle, 0);
    return at;
  }

  function noteTextRangesInRendered(textContent, source, note) {
    var frag = source.slice(note.start, note.end);
    var idx = findInText(textContent, frag, 0);
    if (idx >= 0) return [[idx, idx + frag.length]];
    var escaped = rangeForMarkdownEscapes(textContent, source, note.start, frag);
    if (escaped) return [escaped];
    var soft = softVisibleNeedle(frag);
    if (soft) {
      idx = findInText(textContent, soft, 0);
      if (idx >= 0) return [[idx, idx + soft.length]];
      var softFlat = soft.replace(/\s+/g, " ").trim();
      var flatText = textContent.replace(/\s+/g, " ");
      idx = findInText(flatText, softFlat, 0);
      if (idx >= 0 && soft.indexOf("\n") < 0) {
        var idx2 = findInText(textContent, softFlat, 0);
        if (idx2 >= 0) return [[idx2, idx2 + softFlat.length]];
      }
    }
    var ranges = [];
    var segs = lineSegments(note.start, note.end, source);
    for (var si = 0; si < segs.length; si++) {
      var lineFrag = source.slice(segs[si][0], segs[si][1]);
      var candidates = renderedNeedleCandidates(lineFrag);
      for (var c = 0; c < candidates.length; c++) {
        var cand = candidates[c];
        idx = findRenderedNeedle(textContent, source, segs[si][0], cand);
        if (idx >= 0) {
          ranges.push([idx, idx + cand.length]);
          break;
        }
      }
    }
    return ranges;
  }

  function injectNoteMarksIntoHtml(htmlFrag, source, notes) {
    var matched = notes.filter(function (n) {
      return n.start >= 0;
    });
    if (!matched.length) return htmlFrag;
    var containerKeys = containmentContainerKeys(matched);

    var chunks = htmlTextChunks(htmlFrag);
    var textParts = [];
    var inTex = 0;
    var includable = [];
    for (var ci = 0; ci < chunks.length; ci++) {
      var kind = chunks[ci][0];
      var val = chunks[ci][1];
      if (kind === "tag") {
        var low = val.toLowerCase();
        var normalized = low.replace(/'/g, '"');
        if (low.indexOf("<span") === 0 && normalized.indexOf('class="tex-math"') >= 0)
          inTex += 1;
        else if (low.indexOf("</span") === 0 && inTex)
          inTex = Math.max(0, inTex - 1);
        includable.push(false);
        continue;
      }
      if (inTex) {
        includable.push(false);
        continue;
      }
      includable.push(true);
      textParts.push(unescapeHtml(val));
    }
    var textContent = textParts.join("");
    if (!textContent) return htmlFrag;

    var cover = [];
    for (var i = 0; i < textContent.length; i++) cover[i] = [];
    for (var ni = 0; ni < matched.length; ni++) {
      var note = matched[ni];
      var ranges = noteTextRangesInRendered(textContent, source, note);
      for (var ri = 0; ri < ranges.length; ri++) {
        var a = Math.max(0, Math.min(ranges[ri][0], textContent.length));
        var b = Math.max(0, Math.min(ranges[ri][1], textContent.length));
        for (i = a; i < b; i++) cover[i].push(note);
      }
    }

    function nestKey(n) {
      return [n.start, -(n.end - n.start), n.note_id, n.anchor_index];
    }
    function cmpNest(a, b) {
      var aLevel = containerKeys[decorationKey(a)] ? containerKeys[decorationKey(a)].level : 0;
      var bLevel = containerKeys[decorationKey(b)] ? containerKeys[decorationKey(b)].level : 0;
      if (aLevel !== bLevel) return bLevel - aLevel;
      var ka = nestKey(a);
      var kb = nestKey(b);
      for (var k = 0; k < ka.length; k++) {
        if (ka[k] !== kb[k]) return ka[k] < kb[k] ? -1 : 1;
      }
      return 0;
    }

    for (i = 0; i < cover.length; i++) {
      var seen = {};
      var uniq = [];
      for (var ui = 0; ui < cover[i].length; ui++) {
        var n = cover[i][ui];
        var key = n.note_id + ":" + n.anchor_index;
        if (!seen[key]) {
          uniq.push(n);
          seen[key] = true;
        }
      }
      uniq.sort(cmpNest);
      cover[i] = uniq;
    }

    var pieces = [];
    var textPos = 0;
    for (ci = 0; ci < chunks.length; ci++) {
      kind = chunks[ci][0];
      val = chunks[ci][1];
      if (kind === "tag") {
        pieces.push({ html: val, notes: null });
        continue;
      }
      if (!includable[ci]) {
        pieces.push({ html: val, notes: null });
        continue;
      }
      var decoded = unescapeHtml(val);
      if (!decoded) continue;
      i = 0;
      while (i < decoded.length) {
        var absI = textPos + i;
        var sig =
          absI < cover.length
            ? cover[absI]
                .map(function (nn) {
                  return nn.note_id + ":" + nn.anchor_index;
                })
                .join(",")
            : "";
        var j = i + 1;
        while (j < decoded.length) {
          var absJ = textPos + j;
          var sigJ =
            absJ < cover.length
              ? cover[absJ]
                  .map(function (nn) {
                    return nn.note_id + ":" + nn.anchor_index;
                  })
                  .join(",")
              : "";
          if (sigJ !== sig) break;
          j++;
        }
        var notesHere =
          sig && absI < cover.length ? cover[absI] : [];
        pieces.push({
          html: escapeHtml(decoded.slice(i, j)),
          notes: notesHere.length ? notesHere : null,
        });
        i = j;
      }
      textPos += decoded.length;
    }

    var anchorPiece = {};
    var firstPiece = {};
    var lastPiece = {};
    for (var pi = 0; pi < pieces.length; pi++) {
      if (!pieces[pi].notes) continue;
      for (ni = 0; ni < pieces[pi].notes.length; ni++) {
        note = pieces[pi].notes[ni];
        var pieceKey = decorationKey(note);
        if (firstPiece[pieceKey] == null) firstPiece[pieceKey] = pi;
        lastPiece[pieceKey] = pi;
        if (noteShowsCard(note))
          anchorPiece[pieceKey] = pi;
      }
    }

    var out = [];
    for (pi = 0; pi < pieces.length; pi++) {
      var htmlPiece = pieces[pi].html;
      var notesHere2 = pieces[pi].notes;
      if (!notesHere2) {
        out.push(htmlPiece);
        continue;
      }
      var overlapClasses = overlapPresentationForEdges(
        notesHere2,
        containerKeys,
        function (candidate) { return firstPiece[decorationKey(candidate)] === pi; },
        function (candidate) { return lastPiece[decorationKey(candidate)] === pi; }
      );
      if (containerKeys[decorationKey(notesHere2[notesHere2.length - 1])]) {
        htmlPiece = '<span class="note-overlap-content">' + htmlPiece + "</span>";
      }
      var opens = [];
      var closes = [];
      for (ni = 0; ni < notesHere2.length; ni++) {
        note = notesHere2[ni];
        var diffDecoration = isDiffDecoration(note);
        var bg = noteHighlightCssBg(note);
        var isAnchor =
          noteShowsCard(note) &&
          anchorPiece[decorationKey(note)] === pi;
        var anchor = isAnchor ? ' data-note-anchor="1"' : "";
        opens.push(
          '<mark class="' + decorationMarkClass(note) +
            (overlapClasses[ni] ? " " + overlapClasses[ni] : "") +
            '" data-note="' +
            note.note_id +
            '" data-anchor="' +
            note.anchor_index +
            '"' +
            anchor +
            ' style="' + overlapPaintStyle(note, containerKeys) +
            (diffDecoration ? "--diff-highlight:" : "--note-highlight:") +
            escapeHtml(bg) +
            ";background-color:" + escapeHtml(bg) +
            '">'
        );
        closes.push("</mark>");
      }
      out.push(opens.join("") + htmlPiece + closes.reverse().join(""));
    }
    return out.join("");
  }

  function renderMarkdownWithNotes(source, notes) {
    var rendered = markdownToHtml(source);
    if (notes && notes.length)
      rendered = injectNoteMarksIntoHtml(rendered, source, notes);
    return (
      '<div class="md-rendered annotatable" data-role="md-rendered">' +
      rendered +
      "</div>"
    );
  }

  function markdownDiffNote(status, start, end, serial) {
    return {
      note_id: "__diff_" + (status === "-" ? "del" : "add") + "_md_" + serial,
      color: status === "-" ? "#ffcdd2" : "#c8e6c9",
      opacity: 1,
      comment: "",
      header: "",
      anchors: [],
      anchor_index: 0,
      start: start,
      end: end,
    };
  }

  function markdownDiffTokenIsMeaningful(raw) {
    if (/^[\uE000-\uF8FF]$/u.test(raw)) return true;
    if (/^\p{N}+$/u.test(raw)) return true;
    return /^[\p{L}\p{M}\p{N}_]+$/u.test(raw) && Array.from(raw).length >= 2;
  }

  function markdownDiffTokenIsMatchable(raw) {
    return /^[\uE000-\uF8FF]$/u.test(raw) || /^[\p{L}\p{M}\p{N}_]+$/u.test(raw);
  }

  function markdownDiffTokens(value, side) {
    var rawTokens = String(value || "").match(
      /[\uE000-\uF8FF]|[\p{L}\p{M}\p{N}_]+|(?:\r\n|[\r\n])|[^\S\r\n]+|\${1,2}|[^\p{L}\p{M}\p{N}_\s\uE000-\uF8FF$]+/gu
    ) || [];
    var tokens = rawTokens.map(function (raw) {
      return {
        raw: raw,
        matchable: markdownDiffTokenIsMatchable(raw),
        meaningful: markdownDiffTokenIsMeaningful(raw),
        key: "",
        mathDelimiterKey: "",
      };
    });
    var openMath = null;
    tokens.forEach(function (token, index) {
      if (token.raw !== "$" && token.raw !== "$$") return;
      var preceding = index ? tokens[index - 1].raw : "";
      var slashCount = 0;
      for (var slash = preceding.length - 1; slash >= 0 && preceding.charAt(slash) === "\\"; slash--) {
        slashCount += 1;
      }
      if (slashCount % 2) return;
      if (!openMath) {
        openMath = { index: index, delimiter: token.raw };
        return;
      }
      if (openMath.delimiter !== token.raw) return;
      var interior = tokens.slice(openMath.index + 1, index).filter(function (item) {
        return item.matchable;
      });
      var first = interior.length ? interior[0].raw : "";
      // Keep delimiters stable when the tail of a formula changes. Including
      // the last math token made an x -> y edit duplicate $$, backslashes,
      // and adjacent punctuation in the readable source view.
      var signature = token.raw + "\u0000" + first;
      tokens[openMath.index].mathDelimiterKey = "math-open\u0000" + signature;
      token.mathDelimiterKey = "math-close\u0000" + signature;
      openMath = null;
    });
    var previous = "";
    var next = new Array(tokens.length);
    for (var i = tokens.length - 1; i >= 0; i--) {
      next[i] = previous;
      if (tokens[i].matchable) previous = tokens[i].raw;
    }
    previous = "";
    tokens.forEach(function (token, index) {
      token.previousMatchable = previous;
      token.nextMatchable = next[index];
      if (token.mathDelimiterKey) return;
      if (token.matchable) {
        token.key = "word\u0000" + token.raw;
        previous = token.raw;
        return;
      }
      token.key = "unmatched\u0000" + side + "\u0000" + index;
    });
    return tokens;
  }

  function markdownUnicodeWordDiff(baseValue, headValue, options) {
    var baseTokens = markdownDiffTokens(baseValue, "base");
    var headTokens = markdownDiffTokens(headValue, "head");
    var changes = JsDiff.diffArrays(baseTokens, headTokens, {
      timeout: options && options.timeout,
      maxEditLength: options && options.maxEditLength,
      comparator: function (base, head) {
        if (base.mathDelimiterKey || head.mathDelimiterKey) {
          return !!base.mathDelimiterKey && base.mathDelimiterKey === head.mathDelimiterKey;
        }
        if (base.matchable || head.matchable) {
          return base.matchable && head.matchable && base.raw === head.raw;
        }
        if (base.raw !== head.raw) return false;
        if (/^\s+$/u.test(base.raw)) return true;
        // Punctuation can follow a neighbouring word, but it cannot form a
        // sparse anchor by itself. Matching either neighbour is enough to
        // retain a shared ')' or '\\' when the other side is the actual edit.
        return !!(
          (base.previousMatchable && base.previousMatchable === head.previousMatchable) ||
          (base.nextMatchable && base.nextMatchable === head.nextMatchable)
        );
      },
    });
    if (!changes) return null;
    var baseMeaningful = baseTokens.filter(function (token) { return token.meaningful; }).length;
    var headMeaningful = headTokens.filter(function (token) { return token.meaningful; }).length;
    var commonMeaningful = 0;
    var changeGroups = 0;
    var inChange = false;
    var firstChange = -1;
    var lastChange = -1;
    changes.forEach(function (change, index) {
      if (change.added || change.removed) {
        if (!inChange) changeGroups += 1;
        inChange = true;
        if (firstChange < 0) firstChange = index;
        lastChange = index;
      } else {
        inChange = false;
        commonMeaningful += change.value.filter(function (token) { return token.meaningful; }).length;
      }
    });
    var maxInteriorCommon = 0;
    changes.forEach(function (change, index) {
      if (index <= firstChange || index >= lastChange || change.added || change.removed) return;
      maxInteriorCommon = Math.max(
        maxInteriorCommon,
        change.value.filter(function (token) { return token.meaningful; }).length
      );
    });
    var coverage = commonMeaningful / Math.max(baseMeaningful, headMeaningful, 1);
    var split = (baseMeaningful >= 8 && headMeaningful >= 8 && coverage < 0.35) ||
      (changeGroups >= 3 && maxInteriorCommon < 2);
    return {
      changes: changes.map(function (change) {
        return {
          value: change.value.map(function (token) { return token.raw; }).join(""),
          added: !!change.added,
          removed: !!change.removed,
        };
      }),
      split: split,
      coverage: coverage,
      changeGroups: changeGroups,
    };
  }

  function markdownWordDecorations(baseSource, headSource) {
    var result = markdownUnicodeWordDiff(String(baseSource || ""), String(headSource || ""), {
      timeout: 250,
      maxEditLength: 8000,
    });
    var changes = result && result.changes;
    if (!changes) {
      changes = [];
      if (baseSource) changes.push({ value: String(baseSource), removed: true });
      if (headSource) changes.push({ value: String(headSource), added: true });
    }
    var base = [];
    var head = [];
    var baseOffset = 0;
    var headOffset = 0;
    var serial = 0;
    changes.forEach(function (change) {
      var value = String(change.value || "");
      if (change.removed) {
        if (value) base.push(markdownDiffNote("-", baseOffset, baseOffset + value.length, serial++));
        baseOffset += value.length;
      } else if (change.added) {
        if (value) head.push(markdownDiffNote("+", headOffset, headOffset + value.length, serial++));
        headOffset += value.length;
      } else {
        baseOffset += value.length;
        headOffset += value.length;
      }
    });
    return { base: base, head: head };
  }

  function readableMarkdownSourceVariant(baseSource, headSource) {
    var result = markdownUnicodeWordDiff(
      String(baseSource || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n"),
      String(headSource || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n"),
      { timeout: 250, maxEditLength: 8000 }
    );
    if (!result || result.split) return null;
    var source = "";
    var absoluteRuns = [];
    result.changes.forEach(function (change) {
      var value = String(change.value || "");
      var start = source.length;
      source += value;
      if (value && (change.removed || change.added)) {
        absoluteRuns.push({
          status: change.removed ? "-" : "+",
          start: start,
          end: source.length,
        });
      }
    });
    var sourceLines = source.split("\n");
    if (sourceLines.length && sourceLines[sourceLines.length - 1] === "") sourceLines.pop();
    var statuses = [];
    var inlineRuns = [];
    var offset = 0;
    sourceLines.forEach(function (line) {
      var lineEnd = offset + line.length;
      var runs = [];
      absoluteRuns.forEach(function (run) {
        var start = Math.max(offset, run.start);
        var end = Math.min(lineEnd, run.end);
        if (end <= start) return;
        runs.push({ status: run.status, start: start - offset, end: end - offset });
      });
      statuses.push(runs.length ? "~" : " ");
      inlineRuns.push(runs.length ? runs : null);
      offset = lineEnd + 1;
    });
    return {
      source: source,
      diff: { status: "change", lines: statuses, inline_runs: inlineRuns },
    };
  }

  function markdownSourceDiffSides(source, diff) {
    var sourceLines = String(source || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    if (sourceLines.length && sourceLines[sourceLines.length - 1] === "") sourceLines.pop();
    var base = [];
    var head = [];
    sourceLines.forEach(function (line, index) {
      var status = (diff.lines || [])[index] || " ";
      if (status === "-") base.push(line);
      else if (status === "+") head.push(line);
      else if (status === "~") {
        base.push(inlineSideLine(line, (diff.inline_runs || [])[index], "-").text);
        head.push(inlineSideLine(line, (diff.inline_runs || [])[index], "+").text);
      } else {
        base.push(line);
        head.push(line);
      }
    });
    return {
      base: base.length ? base.join("\n") + "\n" : "",
      head: head.length ? head.join("\n") + "\n" : "",
    };
  }

  function restoreMarkdownBlockMath(raw, math) {
    return String(raw || "").replace(/@@(\d+)@@/g, function (match, index) {
      return math[index] == null ? match : math[index];
    });
  }

  function markdownBlocks(source) {
    var extracted = JupyterRemoveMath.removeMath(String(source || ""));
    var tokens = getMarkedApi().lexer(extracted.text, {
      async: false,
      gfm: true,
      breaks: false,
    });
    return tokens.map(function (token) {
      return {
        type: String(token.type || "text"),
        raw: restoreMarkdownBlockMath(token.raw || token.text || "", extracted.math),
        depth: token.depth == null ? null : Number(token.depth),
        ordered: token.ordered == null ? null : !!token.ordered,
      };
    });
  }

  function markdownBlockKey(block) {
    return block.type + "\u0000" + block.raw;
  }

  function renderMarkdownDiffFragment(source, decorations) {
    var html = markdownToHtml(source);
    if (decorations && decorations.length) {
      html = injectNoteMarksIntoHtml(html, source, decorations);
      html = markDiffDecorationClasses(html);
      var texSearchFrom = 0;
      html = html.replace(
        /<span class="tex-math" data-tex="([^"]*)">[\s\S]*?<\/span>/g,
        function (whole, encodedTex) {
          var tex = unescapeHtml(encodedTex);
          var start = String(source || "").indexOf(tex, texSearchFrom);
          if (start < 0) start = String(source || "").indexOf(tex);
          if (start < 0) return whole;
          var end = start + tex.length;
          texSearchFrom = end;
          var decoration = decorations.find(function (note) {
            return note.start < end && note.end > start;
          });
          if (!decoration) return whole;
          var deleted = String(decoration.note_id).indexOf("__diff_del_") === 0;
          return (
            '<mark class="diff-inline ' + (deleted ? "diff-inline-del" : "diff-inline-add") +
            '" data-note="' + decoration.note_id + '" data-anchor="0">' + whole + "</mark>"
          );
        }
      );
    }
    return html;
  }

  function markdownDiffSideHtml(source, side, decorations) {
    if (!source && !decorations.length) return "";
    var label = side === "old" ? "Previous Markdown" : "New Markdown";
    return (
      '<div class="markdown-diff-side markdown-diff-' + side + '" aria-label="' + label + '">' +
      renderMarkdownDiffFragment(source, decorations) +
      "</div>"
    );
  }

  function renderMarkdownChangedBlocks(baseBlocks, headBlocks) {
    return alignMarkdownBlocks(baseBlocks, headBlocks).map(function (op) {
      if (op.type === "equal") return markdownToHtml(op.head.raw);
      if (op.type === "pair") return renderMarkdownInlinePair(op.base, op.head);
      if (op.type === "delete") return markdownDiffSideHtml(op.base.raw, "old", []);
      return markdownDiffSideHtml(op.head.raw, "new", []);
    }).join("");
  }

  function renderedVisibleText(html) {
    return htmlTextChunks(String(html || "")).map(function (chunk) {
      return chunk[0] === "text" ? unescapeHtml(chunk[1]) : "";
    }).join("").replace(/\s+/g, " ").trim();
  }

  function visibleSimilarity(a, b) {
    a = String(a || "");
    b = String(b || "");
    if (a === b) return 1;
    if (!a || !b) return 0;
    var result = markdownUnicodeWordDiff(a, b, { timeout: 100, maxEditLength: 4000 });
    if (!result) return 0;
    var common = 0;
    result.changes.forEach(function (change) {
      if (!change.added && !change.removed) common += String(change.value || "").length;
    });
    return common / Math.max(a.length, b.length, 1);
  }

  function blocksCompatible(base, head) {
    if (!base || !head || base.type !== head.type) return false;
    if (base.type === "heading" && base.depth !== head.depth) return false;
    if (base.type === "list" && base.ordered !== head.ordered) return false;
    return true;
  }

  function visibleHtmlSimilarity(baseHtml, headHtml) {
    var atomized = atomizeMarkdownMathPair(baseHtml, headHtml);
    var similarity = visibleSimilarity(
      renderedVisibleText(atomized.base),
      renderedVisibleText(atomized.head)
    );
    // Two math-bearing blocks remain plausible partners even when the formulas
    // are too different for structural inline alignment. Pairing them lets the
    // renderer show a complete old-formula/new-formula replacement in place.
    if (markdownMathSpans(baseHtml).length && markdownMathSpans(headHtml).length) {
      similarity = Math.max(similarity, 0.1);
    }
    return similarity;
  }

  function alignSimilarSequences(baseItems, headItems, options) {
    options = options || {};
    var n = baseItems.length;
    var m = headItems.length;
    var dp = new Array(n + 1);
    var back = new Array(n + 1);
    for (var i = 0; i <= n; i++) {
      dp[i] = new Array(m + 1).fill(Infinity);
      back[i] = new Array(m + 1).fill(null);
    }
    dp[0][0] = 0;
    for (i = 1; i <= n; i++) {
      dp[i][0] = i;
      back[i][0] = "delete";
    }
    for (var j = 1; j <= m; j++) {
      dp[0][j] = j;
      back[0][j] = "add";
    }
    for (i = 1; i <= n; i++) {
      for (j = 1; j <= m; j++) {
        var del = dp[i - 1][j] + 1;
        var add = dp[i][j - 1] + 1;
        var best = del;
        var kind = "delete";
        if (add < best) {
          best = add;
          kind = "add";
        }
        var base = baseItems[i - 1];
        var head = headItems[j - 1];
        var equal = options.equal ? options.equal(base, head) : base === head;
        var compatible = equal || !options.compatible || options.compatible(base, head);
        var similarity = equal ? 1 : compatible && options.similarity
          ? options.similarity(base, head)
          : 0;
        if (equal || (compatible && similarity >= (options.threshold == null ? 0.12 : options.threshold))) {
          var pairCost = dp[i - 1][j - 1] + (equal ? 0 : 1.35 - 0.75 * similarity);
          if (pairCost <= best) {
            best = pairCost;
            kind = equal ? "equal" : "pair";
          }
        }
        dp[i][j] = best;
        back[i][j] = kind;
      }
    }
    var ops = [];
    i = n;
    j = m;
    while (i || j) {
      kind = back[i][j];
      if ((kind === "equal" || kind === "pair") && i && j) {
        ops.push({ type: kind, base: baseItems[i - 1], head: headItems[j - 1] });
        i--;
        j--;
      } else if (kind === "delete" && i) {
        ops.push({ type: "delete", base: baseItems[i - 1] });
        i--;
      } else {
        ops.push({ type: "add", head: headItems[j - 1] });
        j--;
      }
    }
    return ops.reverse();
  }

  function alignMarkdownBlocks(baseBlocks, headBlocks) {
    return alignSimilarSequences(baseBlocks, headBlocks, {
      equal: function (base, head) {
        return base.type === head.type && base.raw === head.raw;
      },
      compatible: blocksCompatible,
      similarity: function (base, head) {
        return visibleHtmlSimilarity(markdownToHtml(base.raw), markdownToHtml(head.raw));
      },
      threshold: 0.1,
    });
  }

  function markdownMathSpans(html) {
    var spans = [];
    String(html || "").replace(
      /<span class="tex-math" data-tex="([^"]*)">[\s\S]*?<\/span>/g,
      function (whole, encodedTex, offset) {
        spans.push({ whole: whole, tex: unescapeHtml(encodedTex), offset: offset });
        return whole;
      }
    );
    return spans;
  }

  function alignMarkdownMathSpans(baseSpans, headSpans) {
    var n = baseSpans.length;
    var m = headSpans.length;
    var dp = new Array(n + 1);
    var back = new Array(n + 1);
    var comparisons = new Array(n);
    for (var i = 0; i <= n; i++) {
      dp[i] = new Array(m + 1).fill(Infinity);
      back[i] = new Array(m + 1).fill(null);
      if (i < n) comparisons[i] = new Array(m);
    }
    dp[0][0] = 0;
    for (i = 1; i <= n; i++) {
      dp[i][0] = i;
      back[i][0] = "delete";
    }
    for (var j = 1; j <= m; j++) {
      dp[0][j] = j;
      back[0][j] = "add";
    }
    for (i = 1; i <= n; i++) {
      for (j = 1; j <= m; j++) {
        var del = dp[i - 1][j] + 1;
        var add = dp[i][j - 1] + 1;
        var best = del;
        var kind = "delete";
        if (add < best) {
          best = add;
          kind = "add";
        }
        var comparison = LatexDiff.compareFormulas(baseSpans[i - 1].tex, headSpans[j - 1].tex);
        comparisons[i - 1][j - 1] = comparison;
        if (comparison.kind !== "replace") {
          var pairCost = dp[i - 1][j - 1] + (comparison.kind === "equal" ? 0 : 0.9);
          if (pairCost <= best) {
            best = pairCost;
            kind = "pair";
          }
        }
        dp[i][j] = best;
        back[i][j] = kind;
      }
    }
    var ops = [];
    i = n;
    j = m;
    while (i || j) {
      kind = back[i][j];
      if (kind === "pair" && i && j) {
        ops.push({
          type: "pair",
          baseIndex: i - 1,
          headIndex: j - 1,
          comparison: comparisons[i - 1][j - 1],
        });
        i--;
        j--;
      } else if (kind === "delete" && i) {
        ops.push({ type: "delete", baseIndex: --i });
      } else {
        ops.push({ type: "add", headIndex: --j });
      }
    }
    return ops.reverse();
  }

  function markdownLatexDiffSpan(comparison) {
    var additionsAttr = comparison.additionsTex
      ? ' data-latex-diff-additions-tex="' + escapeHtml(comparison.additionsTex) + '"'
      : "";
    return (
      '<span class="tex-math tex-math-diff" data-tex="' + escapeHtml(comparison.headRaw) +
      '" data-latex-diff-base="' + escapeHtml(comparison.baseRaw) +
      '" data-latex-diff-tex="' + escapeHtml(comparison.diffTex) + '"' + additionsAttr + '>' +
      escapeHtml(comparison.headRaw) + "</span>"
    );
  }

  function atomizeMarkdownMathPair(baseHtml, headHtml) {
    var baseSpans = markdownMathSpans(baseHtml);
    var headSpans = markdownMathSpans(headHtml);
    var baseKeys = new Array(baseSpans.length);
    var headKeys = new Array(headSpans.length);
    var atoms = {};
    var next = 0;
    var needsAtomRender = false;
    alignMarkdownMathSpans(baseSpans, headSpans).forEach(function (op) {
      var key = String.fromCharCode(0xe000 + next++);
      if (op.type === "pair") {
        var baseSpan = baseSpans[op.baseIndex];
        var headSpan = headSpans[op.headIndex];
        baseKeys[op.baseIndex] = key;
        headKeys[op.headIndex] = key;
        atoms[key] = {
          tex: headSpan.tex,
          base: baseSpan.whole,
          head: op.comparison.kind === "inline"
            ? markdownLatexDiffSpan(op.comparison)
            : headSpan.whole,
        };
        if (baseSpan.whole !== headSpan.whole || op.comparison.kind === "inline") needsAtomRender = true;
      } else if (op.type === "delete") {
        baseKeys[op.baseIndex] = key;
        atoms[key] = { tex: baseSpans[op.baseIndex].tex, base: baseSpans[op.baseIndex].whole, head: null };
      } else {
        headKeys[op.headIndex] = key;
        atoms[key] = { tex: headSpans[op.headIndex].tex, base: null, head: headSpans[op.headIndex].whole };
      }
    });
    function atomize(html, spans, keys) {
      var index = 0;
      return String(html || "").replace(
        /<span class="tex-math" data-tex="([^"]*)">[\s\S]*?<\/span>/g,
        function () { return keys[index++]; }
      );
    }
    return {
      base: atomize(baseHtml, baseSpans, baseKeys),
      head: atomize(headHtml, headSpans, headKeys),
      atoms: atoms,
      needsAtomRender: needsAtomRender,
    };
  }

  function visibleHtmlModel(html) {
    var chunks = htmlTextChunks(String(html || ""));
    var visible = "";
    chunks.forEach(function (chunk) {
      if (chunk[0] === "text") visible += unescapeHtml(chunk[1]);
    });
    return { html: String(html || ""), chunks: chunks, visible: visible };
  }

  function renderAtomizedText(value, atoms, side) {
    var out = [];
    var plain = "";
    function flush() {
      if (!plain) return;
      out.push(escapeHtml(plain));
      plain = "";
    }
    Array.from(String(value || "")).forEach(function (ch) {
      if (atoms[ch]) {
        flush();
        out.push(atoms[ch][side] || atoms[ch].head || atoms[ch].base || escapeHtml(atoms[ch].tex));
      } else {
        plain += ch;
      }
    });
    flush();
    return out.join("");
  }

  function diffMarkHtml(kind, html) {
    if (!html) return "";
    return '<mark class="diff-inline diff-inline-' + kind + '">' + html + "</mark>";
  }

  function mergeRenderedHtml(baseHtml, headHtml) {
    var atomized = atomizeMarkdownMathPair(baseHtml, headHtml);
    var baseModel = visibleHtmlModel(atomized.base);
    var headModel = visibleHtmlModel(atomized.head);
    if (baseModel.visible === headModel.visible && !atomized.needsAtomRender) return headHtml;
    var wordDiff = markdownUnicodeWordDiff(baseModel.visible, headModel.visible, {
      timeout: 250,
      maxEditLength: 8000,
    });
    if (!wordDiff || wordDiff.split) return null;
    var changes = wordDiff.changes;
    var additions = new Array(headModel.visible.length).fill(false);
    var insertions = {};
    var headOffset = 0;
    changes.forEach(function (change) {
      var value = String(change.value || "");
      if (change.removed) {
        if (!insertions[headOffset]) insertions[headOffset] = [];
        insertions[headOffset].push(value);
      } else if (change.added) {
        for (var ai = headOffset; ai < headOffset + value.length; ai++) additions[ai] = true;
        headOffset += value.length;
      } else {
        headOffset += value.length;
      }
    });

    var out = [];
    var pos = 0;
    var emitted = {};
    function emitRemoved(at) {
      if (emitted[at] || !insertions[at]) return;
      emitted[at] = true;
      insertions[at].forEach(function (value) {
        out.push(diffMarkHtml("del", renderAtomizedText(value, atomized.atoms, "base")));
      });
    }
    headModel.chunks.forEach(function (chunk) {
      if (chunk[0] === "tag") {
        if (/^<\//.test(chunk[1])) emitRemoved(pos);
        out.push(chunk[1]);
        return;
      }
      var decoded = unescapeHtml(chunk[1]);
      var i = 0;
      while (i < decoded.length) {
        emitRemoved(pos);
        var added = !!additions[pos];
        var j = i + 1;
        while (j < decoded.length && !!additions[pos + j - i] === added && !insertions[pos + j - i]) j++;
        var rendered = renderAtomizedText(decoded.slice(i, j), atomized.atoms, "head");
        out.push(added ? diffMarkHtml("add", rendered) : rendered);
        pos += j - i;
        i = j;
      }
    });
    emitRemoved(pos);
    return out.join("");
  }

  function extractTopLevelListItems(html) {
    var items = [];
    var re = /<\/?li\b[^>]*>/gi;
    var depth = 0;
    var start = -1;
    var openEnd = -1;
    var openTag = "";
    var match;
    while ((match = re.exec(String(html || "")))) {
      var closing = /^<\//.test(match[0]);
      if (!closing) {
        if (depth === 0) {
          start = match.index;
          openEnd = re.lastIndex;
          openTag = match[0];
        }
        depth++;
      } else if (depth) {
        depth--;
        if (depth === 0) {
          items.push({
            start: start,
            end: re.lastIndex,
            openTag: openTag,
            closeTag: match[0],
            inner: String(html || "").slice(openEnd, match.index),
            whole: String(html || "").slice(start, re.lastIndex),
          });
        }
      }
    }
    return items;
  }

  function addHtmlClass(openTag, className) {
    if (/\bclass\s*=/.test(openTag)) {
      return openTag.replace(/\bclass=(['"])(.*?)\1/, function (_, quote, classes) {
        return "class=" + quote + classes + " " + className + quote;
      });
    }
    return openTag.replace(/>$/, ' class="' + className + '">');
  }

  function mergeRenderedLists(baseHtml, headHtml) {
    var baseItems = extractTopLevelListItems(baseHtml);
    var headItems = extractTopLevelListItems(headHtml);
    if (!baseItems.length || !headItems.length) return null;
    var ops = alignSimilarSequences(baseItems, headItems, {
      equal: function (base, head) { return base.inner === head.inner; },
      similarity: function (base, head) {
        return visibleHtmlSimilarity(base.inner, head.inner);
      },
      threshold: 0.08,
    });
    var prefix = headHtml.slice(0, headItems[0].start);
    var suffix = headHtml.slice(headItems[headItems.length - 1].end);
    var body = ops.map(function (op) {
      if (op.type === "equal") return op.head.whole;
      if (op.type === "pair") {
        var merged = mergeRenderedHtml(op.base.inner, op.head.inner);
        if (merged == null) {
          return addHtmlClass(op.base.openTag, "markdown-diff-list-item-old") +
            op.base.inner + op.base.closeTag +
            addHtmlClass(op.head.openTag, "markdown-diff-list-item-new") +
            op.head.inner + op.head.closeTag;
        }
        return op.head.openTag + merged + op.head.closeTag;
      }
      if (op.type === "delete") {
        return addHtmlClass(op.base.openTag, "markdown-diff-list-item-old") + op.base.inner + op.base.closeTag;
      }
      return addHtmlClass(op.head.openTag, "markdown-diff-list-item-new") + op.head.inner + op.head.closeTag;
    }).join("");
    return prefix + body + suffix;
  }

  function renderMarkdownInlinePair(baseBlock, headBlock) {
    var baseHtml = markdownToHtml(baseBlock.raw);
    var headHtml = markdownToHtml(headBlock.raw);
    var merged = baseBlock.type === "list"
      ? mergeRenderedLists(baseHtml, headHtml)
      : mergeRenderedHtml(baseHtml, headHtml);
    if (merged == null) {
      return markdownDiffSideHtml(baseBlock.raw, "old", []) +
        markdownDiffSideHtml(headBlock.raw, "new", []);
    }
    if (renderedVisibleText(baseHtml) === renderedVisibleText(headHtml) && baseHtml !== headHtml) {
      var decorations = markdownWordDecorations(baseBlock.raw, headBlock.raw);
      return markdownDiffSideHtml(baseBlock.raw, "old", decorations.base) +
        markdownDiffSideHtml(headBlock.raw, "new", decorations.head);
    }
    return '<div class="markdown-diff-inline-block">' + merged + "</div>";
  }

  function markdownVisualSignature(html) {
    var normalizedMath = String(html || "").replace(
      /<span class="tex-math" data-tex="([^"]*)">[\s\S]*?<\/span>/g,
      function (whole, encodedTex) {
        var tex = unescapeHtml(encodedTex);
        var key = LatexDiff.semanticKey(tex);
        return key == null ? whole : '<span class="tex-math">' + escapeHtml(key) + "</span>";
      }
    );
    return htmlTextChunks(normalizedMath).map(function (chunk) {
      if (chunk[0] === "tag") return chunk[1];
      return unescapeHtml(chunk[1]).replace(/\s+/g, " ");
    }).join("").replace(/>\s+</g, "><").trim();
  }

  function renderMarkdownSemanticDiff(baseSource, headSource) {
    baseSource = String(baseSource || "");
    headSource = String(headSource || "");
    var baseHtml = markdownToHtml(baseSource);
    var headHtml = markdownToHtml(headSource);
    if (markdownVisualSignature(baseHtml) === markdownVisualSignature(headHtml)) {
      return { html: headHtml, sourceOnly: baseSource !== headSource };
    }

    var baseBlocks = markdownBlocks(baseSource);
    var headBlocks = markdownBlocks(headSource);
    return {
      html: renderMarkdownChangedBlocks(baseBlocks, headBlocks),
      sourceOnly: false,
    };
  }


  function noteCardHtml(n, bodyHtml, depth) {
    depth = depth || 0;
    var body =
      bodyHtml != null
        ? bodyHtml
        : n.comment
          ? markdownToHtml(String(n.comment))
          : "";
    var nestCls = noteIsNoteTarget(n) ? " note-card-nested" : "";
    var cellId = noteCell(n);
    var cellAttr =
      cellId != null && cellId !== ""
        ? ' data-cell-id="' + escapeHtml(String(cellId)) + '"'
        : "";
    var parent = noteParentId(n);
    var hdr = n.header && String(n.header).trim() ? String(n.header).trim() : "";
    var headerHtml = hdr
      ? '<div class="note-card-header md-note"><div class="note-card-title">' + markdownToHtml(hdr) + "</div></div>"
      : "";
    var noteColor = HtmlSanitize.safeHexColor(n.color);
    return (
      '<div class="note-card' +
      nestCls +
      '" id="note-comment-' +
      n.note_id +
      '" data-note="' +
      n.note_id +
      '" data-parent-note="' +
      (parent != null ? parent : "") +
      '" data-depth="' +
      depth +
      '"' +
      cellAttr +
      ' style="border-left-color:' +
      escapeHtml(noteColor) +
      ";--note-color:" +
      escapeHtml(noteColor) +
      '">' +
      headerHtml +
      '<div class="note-card-body annotatable-note md-note" data-note-body="' +
      n.note_id +
      '">' +
      body +
      "</div></div>"
    );
  }


  function cellNotesRailHtml(cellId) {
    var safe = escapeHtml(String(cellId));
    return (
      '<div class="notes-cascade" data-cell-id="' +
      safe +
      '" id="notes-cascade-' +
      safe +
      '"></div>'
    );
  }

  function buildSourceProjection(source) {
    var maths = [];
    MATH_RE.lastIndex = 0;
    var m;
    while ((m = MATH_RE.exec(source)) !== null) {
      maths.push({ start: m.index, end: m.index + m[0].length, raw: m[0] });
      if (m[0].length === 0) MATH_RE.lastIndex++;
    }
    var visibleChars = [];
    var i = 0;
    var mathI = 0;
    while (i < source.length) {
      if (mathI < maths.length && i === maths[mathI].start) {
        var a = maths[mathI].start;
        var b = maths[mathI].end;
        var raw = maths[mathI].raw;
        for (var k = 0; k < raw.length; k++) {
          visibleChars.push(raw[k]);
        }
        i = b;
        mathI += 1;
        continue;
      }
      visibleChars.push(source[i]);
      i += 1;
    }
    // The current projection is identity. Store that fact instead of one JSON
    // integer per source character; the viewer expands indices only if it
    // reaches the markdown-selection fallback.
    return { visible: visibleChars.join(""), identity: true };
  }

  function sourceText(cell) {
    var src = cell.source;
    if (Array.isArray(src)) return src.join("");
    return src == null ? "" : String(src);
  }

  function joinText(value) {
    if (Array.isArray(value)) return value.join("");
    if (value == null) return "";
    return String(value);
  }

  function executionCount(cell) {
    var n = cell.execution_count;
    return n != null ? String(n) : " ";
  }

  var maxPromptChars = 0;
  function notePromptWidth(text) {
    var n = String(text == null ? "" : text).length;
    if (n > maxPromptChars) maxPromptChars = n;
  }

  function stripHtmlTags(text) {
    return String(text).replace(HTML_TAG, "");
  }

  function outputAnnotatableText(output) {
    var otype = output.output_type || "";
    if (otype === "stream") return joinText(output.text);
    if (otype === "error") {
      var ename = output.ename || "Error";
      var evalue = output.evalue || "";
      var traceback = output.traceback || [];
      var tbLines = traceback.map(function (line) {
        return String(line).replace(ANSI_ESCAPE, "");
      });
      if (!tbLines.length) return ename + ": " + evalue;
      return tbLines.join("\n");
    }
    if (otype === "execute_result" || otype === "display_data") {
      var data = output.data || {};
      if (data["text/html"] != null)
        return HtmlSanitize.visibleHtmlText(joinText(data["text/html"]));
      if (data["text/plain"] != null) return joinText(data["text/plain"]);
      return "";
    }
    return "";
  }

  function outputTextSize(output) {
    var total = 0;
    function add(value) {
      if (Array.isArray(value)) {
        for (var i = 0; i < value.length; i++) add(value[i]);
      } else if (value && typeof value === "object") {
        try { total += JSON.stringify(value).length; }
        catch (error) { total += String(value).length; }
      } else if (value != null) total += String(value).length;
    }
    add(output && output.text);
    add(output && output.traceback);
    var data = output && output.data || {};
    Object.keys(data).forEach(function (key) { add(data[key]); });
    return total;
  }

  function isHeavyOutput(output, threshold) {
    var data = output && output.data || {};
    if (data["image/png"] != null || data["image/jpeg"] != null ||
        data["image/jpg"] != null || data["image/svg+xml"] != null ||
        data["text/html"] != null) return true;
    return outputTextSize(output) >= (Number(threshold) || 24000);
  }

  function estimatedDeferredOutputHeight(output) {
    var data = output && output.data || {};
    var metadata = output && output.metadata || {};
    var imageMeta = metadata["image/png"] || metadata["image/jpeg"] || metadata;
    var declared = Number(imageMeta && imageMeta.height);
    if (declared > 0) return Math.max(96, Math.min(720, Math.round(declared + 28)));
    if (data["image/png"] != null || data["image/jpeg"] != null || data["image/jpg"] != null ||
        data["image/svg+xml"] != null) return 360;
    if (data["text/html"] != null) return 300;
    var text = outputAnnotatableText(output);
    var lines = Math.max(1, String(text || "").split("\n").length);
    return Math.max(96, Math.min(480, 28 + lines * 18));
  }

  function deferredOutputPlaceholder(id, height) {
    return '<div class="deferred-output-slot" data-deferred-output-id="' +
      escapeHtml(String(id)) + '" data-deferred-output-state="placeholder" style="height:' +
      Math.max(1, Number(height) || 240) + 'px"><div class="deferred-output-placeholder">' +
      '<span class="deferred-output-spinner" aria-hidden="true"></span>' +
      '<span>Output loads when it is near the viewport</span></div></div>';
  }

  function lightweightHydrationOutput(output) {
    if (!output || typeof output !== "object") return output;
    var copy = Object.assign({}, output);
    var data = output.data;
    if (data) {
      var lightweightData = {};
      Object.keys(data).forEach(function (key) {
        if (key !== "image/png" && key !== "image/jpeg" && key !== "image/jpg" && key !== "image/svg+xml") {
          lightweightData[key] = data[key];
        }
      });
      copy.data = lightweightData;
    }
    return JSON.parse(JSON.stringify(copy));
  }

  function renderOutput(output, outputIndex, cellIndex, notes, renderOptions) {
    var otype = output.output_type || "";
    var matched = (notes || []).filter(function (n) {
      return n.start >= 0;
    });

    function annotAttrs(extraCls) {
      var cls = ("output-body " + (extraCls || "")).trim();
      return (
        'class="' +
        cls +
        ' annotatable-output" data-role="cell-output" data-cell-id="' +
        escapeHtml(String(cellIndex)) +
        '" data-output-index="' +
        outputIndex +
        '"'
      );
    }

    function row(promptHtml, bodyHtml) {
      return '<div class="output-row">' + promptHtml + bodyHtml + "</div>";
    }

    if (renderOptions && renderOptions.deferHeavyOutputs && isHeavyOutput(output, renderOptions.heavyOutputThreshold)) {
      var deferredId = "output-" + renderOptions.deferredOutputs.length;
      var deferredHeight = estimatedDeferredOutputHeight(output);
      var fullHtml = renderOutput(output, outputIndex, cellIndex, notes, null);
      renderOptions.deferredOutputs.push({
        id: deferredId,
        cellId: String(cellIndex),
        cellIndex: renderOptions.currentCellIndex,
        outputIndex: outputIndex,
        synthetic: !!renderOptions.currentSyntheticOutput,
        height: deferredHeight,
        html: fullHtml,
        output: lightweightHydrationOutput(output),
      });
      return deferredOutputPlaceholder(deferredId, deferredHeight);
    }

    if (otype === "stream") {
      var raw = joinText(output.text);
      var name = output.name || "stdout";
      var cls = name === "stderr" ? "stderr" : "stdout";
      var prompt = name === "stderr" ? "err" : "out";
      notePromptWidth("[" + prompt + "]");
      var inner = matched.length
        ? renderPlainWithNotes(raw, matched)
        : escapeHtml(raw);
      var body = "<div " + annotAttrs(cls) + ">" + inner + "</div>";
      return row(
        '<div class="prompt ' + prompt + '">[' + prompt + "]</div>",
        body
      );
    }

    if (otype === "execute_result" || otype === "display_data") {
      var data = output.data || {};
      var promptN = output.execution_count;
      var label = promptN != null ? String(promptN) : String(outputIndex);
      notePromptWidth("Out[" + label + "]:");
      var promptHtml =
        '<div class="prompt out">Out[' + escapeHtml(label) + "]:</div>";
      if (data["text/html"] != null) {
        var rawHtml = HtmlSanitize.sanitizeHtml(joinText(data["text/html"]));
        if (matched.length) {
          rawHtml = injectNoteMarksIntoHtml(
            rawHtml,
            outputAnnotatableText(output),
            matched
          );
        }
        body = "<div " + annotAttrs("html-out") + ">" + rawHtml + "</div>";
        return row(promptHtml, body);
      }
      if (data["image/png"] != null) {
        body = HtmlSanitize.rasterImageHtml("image/png", joinText(data["image/png"]));
        return '<div class="output-row">' + promptHtml + body + "</div>";
      }
      if (data["image/jpeg"] != null || data["image/jpg"] != null) {
        var key = data["image/jpeg"] != null ? "image/jpeg" : "image/jpg";
        body = HtmlSanitize.rasterImageHtml(key, joinText(data[key]));
        return '<div class="output-row">' + promptHtml + body + "</div>";
      }
      if (data["image/svg+xml"] != null) {
        var svg = joinText(data["image/svg+xml"]);
        body = HtmlSanitize.svgImageHtml(svg);
        return row(promptHtml, body);
      }
      if (data["text/plain"] != null) {
        raw = joinText(data["text/plain"]);
        inner = matched.length
          ? renderPlainWithNotes(raw, matched)
          : escapeHtml(raw);
        body = "<div " + annotAttrs() + ">" + inner + "</div>";
        return row(promptHtml, body);
      }
      raw =
        "(unsupported output: " + Object.keys(data).join(", ") + ")";
      body = '<div class="output-body">' + escapeHtml(raw) + "</div>";
      return row(promptHtml, body);
    }

    if (otype === "error") {
      raw = outputAnnotatableText(output);
      inner = matched.length
        ? renderPlainWithNotes(raw, matched)
        : escapeHtml(raw);
      body = "<div " + annotAttrs("error") + ">" + inner + "</div>";
      notePromptWidth("err");
      return row('<div class="prompt err">err</div>', body);
    }

    raw = JSON.stringify(output, null, 2);
    body =
      '<div class="output-body">' + escapeHtml(raw.slice(0, 2000)) + "</div>";
    notePromptWidth("?");
    return row('<div class="prompt out">?</div>', body);
  }


  function cellDiffMeta(cell) {
    var block =
      cell &&
      cell.metadata &&
      cell.metadata[NOTES_META_KEY] &&
      cell.metadata[NOTES_META_KEY].diff;
    return block && typeof block === "object" ? block : null;
  }

  function cellSyntheticMeta(cell) {
    var block =
      cell && cell.metadata && cell.metadata[NOTES_META_KEY]
        ? cell.metadata[NOTES_META_KEY]
        : null;
    return block && block.synthetic ? block : null;
  }

  function diffStatusClass(diff) {
    if (!diff || !diff.status || diff.status === "equal") return "";
    // Wholly add/del → soft background. Change cells: line stripes + tint only
    // (class "diff-change" is a nav/marker hook, not a left bar).
    if (diff.status === "del") return " diff-del";
    if (diff.status === "add") return " diff-add";
    if (diff.status === "change") return " diff-change";
    return "";
  }

  /**
   * Run-based left stripe on the code content: one red (or green) bar spanning
   * consecutive deleted (or added) lines. No −/+ glyphs. Skipped for wholly
   * add/del cells (background suffices) and for compact inline/equal lines.
   */
  function diffLineRuns(lineStatuses) {
    var runs = [];
    var i = 0;
    while (i < lineStatuses.length) {
      var status = lineStatuses[i];
      var kind = status === "-" ? "del" : status === "+" ? "add" : "pad";
      var j = i + 1;
      while (j < lineStatuses.length) {
        status = lineStatuses[j];
        var nextKind = status === "-" ? "del" : status === "+" ? "add" : "pad";
        if (nextKind !== kind) break;
        j++;
      }
      runs.push({ kind: kind, count: j - i });
      i = j;
    }
    return runs;
  }

  function stripeRailHtml(lineStatuses, wholeStatus) {
    if (!lineStatuses || !lineStatuses.length) return "";
    if (wholeStatus === "add" || wholeStatus === "del") return "";
    var hasMark = false;
    for (var i = 0; i < lineStatuses.length; i++) {
      if (lineStatuses[i] === "-" || lineStatuses[i] === "+") {
        hasMark = true;
        break;
      }
    }
    if (!hasMark) return "";
    var runs = diffLineRuns(lineStatuses);
    // flex-grow by line count: rail stretches to the <pre> height so stripes
    // stay aligned even when highlight metrics differ slightly from em math.
    var parts = runs.map(function (r) {
      return (
        '<span class="diff-stripe-run ' +
        r.kind +
        '" style="flex:' +
        r.count +
        ' 0 0"></span>'
      );
    });
    return (
      '<div class="diff-stripe-rail" aria-hidden="true">' +
      parts.join("") +
      "</div>"
    );
  }

  /**
   * Full-line red/green backgrounds from the same diff.lines array as the
   * stripe rail. Solid flex rows avoid Chromium's blurred and slightly shifted
   * rendering of long gradients with many hard color stops.
   */
  function diffLineTintHtml(lineStatuses) {
    if (!lineStatuses || !lineStatuses.length) return "";
    var has = false;
    for (var i = 0; i < lineStatuses.length; i++) {
      if (lineStatuses[i] === "-" || lineStatuses[i] === "+") {
        has = true;
        break;
      }
    }
    if (!has) return "";
    var parts = diffLineRuns(lineStatuses).map(function (run) {
      return (
        '<span class="diff-line-tint ' +
        run.kind +
        '" style="flex:' +
        run.count +
        ' 0 0"></span>'
      );
    });
    return '<span class="diff-line-tints" aria-hidden="true">' + parts.join("") + "</span>";
  }

  function diffDecorationSpans(source, diff) {
    var spans = [];
    var rows = (diff && diff.inline_runs) || [];
    if (!rows.length) return spans;
    var lines = String(source).replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    var offset = 0;
    var serial = 0;
    for (var i = 0; i < lines.length; i++) {
      var runs = rows[i] || [];
      for (var j = 0; j < runs.length; j++) {
        var run = runs[j];
        if (!run || run.end <= run.start) continue;
        spans.push({
          note_id: "__diff_" + (run.status === "-" ? "del" : "add") +
            "_line_" + (i + 1) + "_" + serial++,
          color: run.status === "-" ? "#ffcdd2" : "#c8e6c9",
          opacity: 1,
          comment: "",
          header: "",
          anchors: [],
          anchor_index: 0,
          start: offset + run.start,
          end: offset + run.end,
        });
      }
      offset += lines[i].length + 1;
    }
    return spans;
  }

  function diffProjectionToRight(displaySource, diff, rightSource) {
    displaySource = String(displaySource || "");
    rightSource = String(rightSource || "");
    if (!diff || !Array.isArray(diff.lines)) return null;
    var included = new Array(displaySource.length).fill(true);
    var lines = displaySource.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    var offset = 0;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var status = diff.lines[i] || " ";
      if (status === "-") {
        for (var j = offset; j < offset + line.length; j++) included[j] = false;
      } else if (status === "~") {
        var runs = (diff.inline_runs && diff.inline_runs[i]) || [];
        for (var ri = 0; ri < runs.length; ri++) {
          var run = runs[ri];
          if (!run || run.status !== "-") continue;
          var a = Math.max(0, Math.min(line.length, Number(run.start) || 0));
          var b = Math.max(a, Math.min(line.length, Number(run.end) || 0));
          for (j = offset + a; j < offset + b; j++) included[j] = false;
        }
      }
      var newline = offset + line.length;
      if (newline < displaySource.length && status === "-") included[newline] = false;
      offset = newline + 1;
    }
    var projected = "";
    var displayForProjected = [];
    for (i = 0; i < displaySource.length; i++) {
      if (!included[i]) continue;
      displayForProjected.push(i);
      projected += displaySource[i];
    }
    if (projected === rightSource + "\n" && displayForProjected.length) {
      displayForProjected.pop();
      projected = projected.slice(0, -1);
    }
    var displayForRight = new Array(rightSource.length).fill(-1);
    var rightOffset = 0;
    for (i = 0; i < projected.length; i++) {
      var found = rightSource.indexOf(projected.charAt(i), rightOffset);
      if (found < 0) {
        if (i === projected.length - 1 && projected.charAt(i) === "\n") break;
        return null;
      }
      displayForRight[found] = displayForProjected[i];
      rightOffset = found + 1;
    }
    return {
      rightRangeToDisplay: function (start, end) {
        if (!(end > start) || start < 0 || end > displayForRight.length) return null;
        var first = -1;
        var last = -1;
        for (var i = start; i < end; i++) {
          var di = displayForRight[i];
          if (di < 0) continue;
          if (first < 0) first = di;
          last = di;
        }
        return first < 0 ? null : { start: first, end: last + 1 };
      },
    };
  }

  function projectMatchedSpansToDiffSource(displaySource, diff, rightSource, matched) {
    displaySource = String(displaySource || "");
    rightSource = String(rightSource || "");
    if (!diff || displaySource === rightSource) return matched.slice();
    var projection = diffProjectionToRight(displaySource, diff, rightSource);
    if (!projection) return [];
    var projected = [];
    for (var i = 0; i < matched.length; i++) {
      var range = projection.rightRangeToDisplay(matched[i].start, matched[i].end);
      if (!range) continue;
      projected.push(noteSpanForAnchor(
        matched[i],
        matched[i].anchor_index,
        range.start,
        range.end
      ));
    }
    return projected;
  }

  function inlineSideLine(line, runs, side) {
    var text = "";
    var mappedRuns = [];
    var cursor = 0;
    for (var i = 0; i < (runs || []).length; i++) {
      var run = runs[i];
      text += line.slice(cursor, run.start);
      if (run.status === side) {
        var start = text.length;
        text += line.slice(run.start, run.end);
        mappedRuns.push({ status: run.status, start: start, end: text.length });
      }
      cursor = run.end;
    }
    text += line.slice(cursor);
    return { text: text, runs: mappedRuns };
  }

  function additionsOnlyVariant(source, diff) {
    if (!diff || !diff.lines) return null;
    var sourceLines = String(source || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    if (sourceLines.length && sourceLines[sourceLines.length - 1] === "") sourceLines.pop();
    var lines = [];
    var statuses = [];
    var inlineRuns = [];
    for (var i = 0; i < sourceLines.length; i++) {
      var status = diff.lines[i] || " ";
      if (status === "-") continue;
      if (status === "~") {
        var side = inlineSideLine(sourceLines[i], (diff.inline_runs || [])[i], "+");
        lines.push(side.text);
        statuses.push(side.runs.length ? "~" : " ");
        inlineRuns.push(side.runs.length ? side.runs : null);
      } else {
        lines.push(sourceLines[i]);
        statuses.push(status);
        inlineRuns.push(null);
      }
    }
    return {
      source: lines.length ? lines.join("\n") + "\n" : "",
      diff: { status: diff.status, lines: statuses, inline_runs: inlineRuns },
    };
  }

  function namedDiffVariant(diff, name) {
    var variant = diff && diff.variants && diff.variants[name];
    if (!variant || variant.hidden) return null;
    return {
      source: String(variant.source || ""),
      diff: {
        status: variant.status,
        lines: variant.lines || [],
        inline_runs: variant.inline_runs || [],
      },
    };
  }

  function markDiffDecorationClasses(html) {
    return String(html)
      .replace(
        /<mark class="note-hl" data-note="__diff_del_/g,
        '<mark class="diff-inline diff-inline-del" data-note="__diff_del_'
      )
      .replace(
        /<mark class="note-hl" data-note="__diff_add_/g,
        '<mark class="diff-inline diff-inline-add" data-note="__diff_add_'
      );
  }

  function sourceDiffView(codeInnerHtml, diff, className) {
    var rail = stripeRailHtml(diff.lines, diff.status);
    var tints = diffLineTintHtml(diff.lines);
    var lined = tints ? " diff-lined" : "";
    var pre =
      '<pre class="source annotatable' +
      lined +
      '" data-role="cell-source">' +
      tints +
      "<code>" +
      codeInnerHtml +
      "</code></pre>";
    var content = rail
      ? '<div class="source-wrap">' + rail + pre + "</div>"
      : pre;
    return '<div class="diff-source-view ' + className + '">' + content + "</div>";
  }

  function wrapSourceWithOptionalGutter(codeInnerHtml, diff, rightInnerHtml, filteredView, additionsView) {
    if (!diff || !diff.lines || !diff.lines.length) {
      return (
        '<pre class="source annotatable" data-role="cell-source"><code>' +
        codeInnerHtml +
        "</code></pre>"
      );
    }
    var fullView = sourceDiffView(codeInnerHtml, diff, "diff-full-source");
    if (rightInnerHtml == null && !filteredView && !additionsView) return fullView;
    return (
      fullView +
      (filteredView
        ? sourceDiffView(filteredView.html, filteredView.diff, "diff-filtered-source")
        : "") +
      (additionsView
        ? sourceDiffView(additionsView.html, additionsView.diff, "diff-additions-source")
        : "") +
      (rightInnerHtml != null
        ? '<pre class="source annotatable diff-right-source" data-role="cell-source"><code>' +
          rightInnerHtml +
          "</code></pre>"
        : "")
    );
  }

  function wrapCell(cellId, cellClasses, bodyInner, notes, diff) {
    var matched = notes.filter(function (n) {
      return n.start >= 0;
    });
    var classes = "cell " + cellClasses;
    var hasComments =
      matched.some(function (n) {
        return noteShowsCard(n) && !noteIsNoteTarget(n);
      }) ||
      notes.some(function (n) {
        return noteShowsCard(n) && noteIsOutputTarget(n);
      });
    if (hasComments) classes += " cell-has-comments";
    var safe = escapeHtml(String(cellId));
    var diffAttr = "";
    if (diff && diff.status && diff.status !== "equal") {
      var diffAttrName =
        diff.nav_target === false
          ? "data-diff-decoration-status"
          : "data-diff-status";
      diffAttr =
        " " +
        diffAttrName +
        '="' +
        escapeHtml(String(diff.status)) +
        '"';
    }
    var rowClass =
      "cell-row" +
      (diff && diff.variants && diff.variants.filtered && diff.variants.filtered.hidden
        ? " diff-filtered-hidden"
        : "");
    return (
      '<div class="' + rowClass + '" data-cell-id="' +
      safe +
      '"><section class="' +
      classes +
      '" id="cell-' +
      safe +
      '" data-cell-id="' +
      safe +
      '"' +
      diffAttr +
      '><div class="cell-body">' +
      bodyInner +
      "</div></section>" +
      cellNotesRailHtml(cellId) +
      '<svg class="cell-connectors" data-cell-id="' +
      safe +
      '" aria-hidden="true"></svg></div>'
    );
  }

  function renderCell(cell, cellIndex, language, allNotes, renderOptions) {
    var ctype = cell.cell_type || "";
    var src = sourceText(cell);
    var cellId = cell.id != null ? String(cell.id) : String(cellIndex);
    var diff = cellDiffMeta(cell);
    var noteSource =
      diff && diff.right_source != null ? String(diff.right_source) : src;
    var matched = matchCellSourceAnchors(noteSource, allNotes, cellId);
    var outAnchorNotes = allNotes.filter(function (n) {
      return (n.anchors || []).some(function (a) {
        return a.target === "output" && a.cell_id === cellId;
      });
    });
    var synth = cellSyntheticMeta(cell);
    var diffCls = diffStatusClass(diff);

    if (synth && synth.synthetic === "output") {
      // Prefer the real output object so figures and HTML go through
      // renderOutput — no plain-text synthetic <pre> path.
      var outObj =
        synth.output && typeof synth.output === "object"
          ? synth.output
          : { output_type: "stream", name: "stdout", text: src };
      var outputMatched = synth.from_right
        ? matchOutputAnchors(
            outputAnnotatableText(outObj),
            allNotes,
            synth.from_cell_id || cellId,
            synth.output_index != null ? synth.output_index : 0
          )
        : [];
      if (renderOptions) {
        renderOptions.currentCellIndex = cellIndex;
        renderOptions.currentSyntheticOutput = true;
      }
      var body = renderOutput(
        outObj,
        synth.output_index != null ? synth.output_index : 0,
        cellId,
        outputMatched,
        renderOptions
      );
      if (renderOptions) renderOptions.currentSyntheticOutput = false;
      return wrapCell(
        cellId,
        "cell-raw cell-synthetic-output" + diffCls,
        body,
        outputMatched.concat(outAnchorNotes),
        diff
      );
    }

    if (ctype === "markdown") {
      if (!diff || !diff.markdown || diff.status === "equal") {
        var inner = renderMarkdownWithNotes(src, matched);
        return wrapCell(
          cellId,
          "cell-md" + diffCls,
          inner,
          matched.concat(outAnchorNotes),
          diff
        );
      }

      var markdownBaseSource = String(diff.base_source || "");
      var markdownHeadSource = String(diff.right_source || "");
      var semantic = renderMarkdownSemanticDiff(markdownBaseSource, markdownHeadSource);
      var markdownSourceVariant = readableMarkdownSourceVariant(
        markdownBaseSource,
        markdownHeadSource
      ) || { source: src, diff: diff };
      diff.readable_source = {
        source: markdownSourceVariant.source,
        status: markdownSourceVariant.diff.status,
        lines: markdownSourceVariant.diff.lines,
        inline_runs: markdownSourceVariant.diff.inline_runs,
      };
      var markdownDecorations = diffDecorationSpans(
        markdownSourceVariant.source,
        markdownSourceVariant.diff
      );
      var markdownSourceNotes = projectMatchedSpansToDiffSource(
        markdownSourceVariant.source,
        markdownSourceVariant.diff,
        markdownHeadSource,
        matched
      ).concat(markdownDecorations);
      var markdownSourceHtml = markDiffDecorationClasses(
        renderPlainWithNotes(markdownSourceVariant.source, markdownSourceNotes)
      );
      var markdownRightHtml = renderPlainWithNotes(markdownHeadSource, matched);
      var markdownFiltered = namedDiffVariant(diff, "filtered");
      if (markdownFiltered) {
        var markdownFilteredSides = markdownSourceDiffSides(
          markdownFiltered.source,
          markdownFiltered.diff
        );
        markdownFiltered = readableMarkdownSourceVariant(
          markdownFilteredSides.base,
          markdownFilteredSides.head
        ) || markdownFiltered;
        if (diff.variants && diff.variants.filtered) {
          diff.variants.filtered.readable_source = {
            source: markdownFiltered.source,
            status: markdownFiltered.diff.status,
            lines: markdownFiltered.diff.lines,
            inline_runs: markdownFiltered.diff.inline_runs,
          };
        }
      }
      var markdownAdditions = additionsOnlyVariant(
        markdownFiltered ? markdownFiltered.source : markdownSourceVariant.source,
        markdownFiltered ? markdownFiltered.diff : markdownSourceVariant.diff
      );
      var markdownFilteredNotes = markdownFiltered
        ? projectMatchedSpansToDiffSource(
            markdownFiltered.source,
            markdownFiltered.diff,
            markdownHeadSource,
            matched
          )
        : [];
      var markdownAdditionsNotes = markdownAdditions
        ? projectMatchedSpansToDiffSource(
            markdownAdditions.source,
            markdownAdditions.diff,
            markdownHeadSource,
            matched
          )
        : [];
      var markdownSourceViews = wrapSourceWithOptionalGutter(
        markdownSourceHtml,
        markdownSourceVariant.diff,
        markdownRightHtml,
        markdownFiltered
          ? {
              html: markDiffDecorationClasses(
                renderPlainWithNotes(
                  markdownFiltered.source,
                  markdownFilteredNotes.concat(
                    diffDecorationSpans(markdownFiltered.source, markdownFiltered.diff)
                  )
                )
              ),
              diff: markdownFiltered.diff,
            }
          : null,
        markdownAdditions
          ? {
              html: markDiffDecorationClasses(
                renderPlainWithNotes(
                  markdownAdditions.source,
                  markdownAdditionsNotes.concat(
                    diffDecorationSpans(markdownAdditions.source, markdownAdditions.diff)
                  )
                )
              ),
              diff: markdownAdditions.diff,
            }
          : null
      );
      inner =
        '<div class="markdown-diff-toolbar">' +
        (semantic.sourceOnly
          ? '<span class="markdown-source-changed">Source changed</span>'
          : "") +
        '<button type="button" class="markdown-diff-toggle" data-markdown-diff-toggle aria-pressed="false">Source diff</button>' +
        "</div>" +
        '<div class="markdown-diff-rendered-view">' +
        '<div class="md-rendered annotatable markdown-diff-rendered" data-role="md-rendered">' +
        semantic.html +
        "</div></div>" +
        '<div class="markdown-diff-head-view">' +
        renderMarkdownWithNotes(markdownHeadSource, matched) +
        "</div>" +
        '<div class="markdown-diff-source-view">' + markdownSourceViews + "</div>";
      return wrapCell(
        cellId,
        "cell-md cell-md-diff" + diffCls,
        inner,
        matched.concat(outAnchorNotes),
        diff
      );
    }
    if (ctype === "raw") {
      var rawDecorations = diffDecorationSpans(src, diff);
      var rawDisplayNotes = projectMatchedSpansToDiffSource(
        src,
        diff,
        noteSource,
        matched
      ).concat(rawDecorations);
      var annotated = markDiffDecorationClasses(
        renderPlainWithNotes(src, rawDisplayNotes)
      );
      var rightAnnotated =
        diff && diff.right_source != null
          ? renderPlainWithNotes(noteSource, matched)
          : null;
      var rawFiltered = namedDiffVariant(diff, "filtered");
      var rawAdditions = additionsOnlyVariant(
        rawFiltered ? rawFiltered.source : src,
        rawFiltered ? rawFiltered.diff : diff
      );
      var rawFilteredNotes = rawFiltered
        ? projectMatchedSpansToDiffSource(
            rawFiltered.source,
            rawFiltered.diff,
            noteSource,
            matched
          )
        : [];
      var rawAdditionsNotes = rawAdditions
        ? projectMatchedSpansToDiffSource(
            rawAdditions.source,
            rawAdditions.diff,
            noteSource,
            matched
          )
        : [];
      inner = wrapSourceWithOptionalGutter(
        annotated,
        diff,
        rightAnnotated,
        rawFiltered
          ? {
              html: markDiffDecorationClasses(
                renderPlainWithNotes(
                  rawFiltered.source,
                  rawFilteredNotes.concat(
                    diffDecorationSpans(rawFiltered.source, rawFiltered.diff)
                  )
                )
              ),
              diff: rawFiltered.diff,
            }
          : null,
        rawAdditions
          ? {
              html: markDiffDecorationClasses(
                renderPlainWithNotes(
                  rawAdditions.source,
                  rawAdditionsNotes.concat(
                    diffDecorationSpans(rawAdditions.source, rawAdditions.diff)
                  )
                )
              ),
              diff: rawAdditions.diff,
            }
          : null
      );
      return wrapCell(
        cellId,
        "cell-raw" + diffCls,
        inner,
        matched.concat(outAnchorNotes),
        diff
      );
    }
    if (ctype === "code") {
      var codeDecorations = diffDecorationSpans(src, diff);
      var codeDisplayNotes = projectMatchedSpansToDiffSource(
        src,
        diff,
        noteSource,
        matched
      ).concat(codeDecorations);
      var highlighted = markDiffDecorationClasses(
        highlightPythonWithNotes(src, codeDisplayNotes)
      );
      var rightHighlighted =
        diff && diff.right_source != null
          ? highlightPythonWithNotes(noteSource, matched)
          : null;
      var codeFiltered = namedDiffVariant(diff, "filtered");
      var codeAdditions = additionsOnlyVariant(
        codeFiltered ? codeFiltered.source : src,
        codeFiltered ? codeFiltered.diff : diff
      );
      var codeFilteredNotes = codeFiltered
        ? projectMatchedSpansToDiffSource(
            codeFiltered.source,
            codeFiltered.diff,
            noteSource,
            matched
          )
        : [];
      var codeAdditionsNotes = codeAdditions
        ? projectMatchedSpansToDiffSource(
            codeAdditions.source,
            codeAdditions.diff,
            noteSource,
            matched
          )
        : [];
      var ec = executionCount(cell);
      notePromptWidth("In[" + ec + "]:");
      var blocks = [
        '<div class="input-row">',
        '<div class="prompt in">In[' + escapeHtml(ec) + "]:</div>",
        wrapSourceWithOptionalGutter(
          highlighted,
          diff,
          rightHighlighted,
          codeFiltered
            ? {
                html: markDiffDecorationClasses(
                  highlightPythonWithNotes(
                    codeFiltered.source,
                    codeFilteredNotes.concat(
                      diffDecorationSpans(codeFiltered.source, codeFiltered.diff)
                    )
                  )
                ),
                diff: codeFiltered.diff,
              }
            : null,
          codeAdditions
            ? {
                html: markDiffDecorationClasses(
                  highlightPythonWithNotes(
                    codeAdditions.source,
                    codeAdditionsNotes.concat(
                      diffDecorationSpans(codeAdditions.source, codeAdditions.diff)
                    )
                  )
                ),
                diff: codeAdditions.diff,
              }
            : null
        ),
        "</div>",
      ];
      var outputs = cell.outputs || [];
      if (outputs.length) {
        blocks.push('<div class="outputs">');
        for (var i = 0; i < outputs.length; i++) {
          var oiSpans = matchOutputAnchors(
            outputAnnotatableText(outputs[i]),
            allNotes,
            cellId,
            i
          );
          if (renderOptions) {
            renderOptions.currentCellIndex = cellIndex;
            renderOptions.currentSyntheticOutput = false;
          }
          blocks.push(renderOutput(outputs[i], i, cellId, oiSpans, renderOptions));
        }
        blocks.push("</div>");
      }
      return wrapCell(
        cellId,
        "cell-code" + diffCls,
        blocks.join("\n"),
        matched.concat(outAnchorNotes),
        diff
      );
    }
    return "";
  }

  function normalizedNotesForNotebook(nb, value) {
    var notes = value;
    if (notes == null) {
      notes = [];
    } else if (!Array.isArray(notes)) {
      notes = parseNotesList(notes);
    } else if (
      notes.length && notes[0] &&
      typeof notes[0].note_id === "number" &&
      Array.isArray(notes[0].anchors)
    ) {
      notes = notes.slice();
    } else {
      notes = parseNotesList(notes);
    }
    notes = notes.slice();
    resolveNotesCellIds(notes, nb);
    notes.forEach(function (note) {
      (note.anchors || []).forEach(function (anchor) {
        if (!anchor || anchor.target !== "cell" || !Array.isArray(anchor.range) || anchor.range.length !== 2) return;
        var cellIndex = cellIndexById(nb, anchor.cell_id);
        if (cellIndex < 0) return;
        var cell = nb.cells[cellIndex];
        var diff = cellDiffMeta(cell);
        var source = diff && diff.right_source != null
          ? String(diff.right_source)
          : sourceText(cell);
        var start = Math.max(0, Math.min(source.length, Number(anchor.range[0]) || 0));
        var end = Math.max(start, Math.min(source.length, Number(anchor.range[1]) || 0));
        var selected = source.slice(start, end);
        if (!selected || selected.indexOf("\n") < 0 || /\S/.test(selected)) return;
        var middle = (start + end - 1) / 2;
        var newline = -1;
        var distance = Infinity;
        for (var index = start; index < end; index++) {
          if (source.charAt(index) !== "\n") continue;
          var candidateDistance = Math.abs(index - middle);
          if (candidateDistance < distance) {
            newline = index;
            distance = candidateDistance;
          }
        }
        if (newline < 0) return;
        var line = source.slice(0, newline).split("\n").length - 1;
        anchor.target = "between_lines";
        anchor.substring = "";
        anchor.occurrence = 0;
        anchor.line_range = [line, line + 1];
        anchor.after_line = line;
        anchor.side = "below";
        anchor.range = null;
      });
    });
    resolveAllNoteMatches(notes);
    return notes;
  }

  function attachGeneratedDiffVariants(notebook) {
    for (var i = 0; i < ((notebook && notebook.cells) || []).length; i++) {
      var cell = notebook.cells[i];
      var diff = cellDiffMeta(cell);
      var filtered = diff && diff.variants && diff.variants.filtered;
      var additionsBase = filtered && !filtered.hidden && filtered.readable_source
        ? filtered.readable_source
        : filtered && !filtered.hidden
          ? filtered
          : diff && diff.readable_source
            ? diff.readable_source
            : diff;
      var additions = additionsOnlyVariant(
        additionsBase && additionsBase.source != null
          ? String(additionsBase.source)
          : sourceText(cell),
        additionsBase
      );
      if (!diff || !additions) continue;
      diff.variants = diff.variants || {};
      diff.variants.additions = {
        source: additions.source,
        status: additions.diff.status,
        lines: additions.diff.lines,
        inline_runs: additions.diff.inline_runs,
      };
    }
  }

  /** Render reusable cell rows without generating another document shell. */
  function renderNotebookChunk(nb, options) {
    maxPromptChars = 0;
    options = options || {};
    ensureNotebookCellIds(nb);
    var allCells = nb.cells || [];
    var startIndex = options.startIndex == null ? 0 : Number(options.startIndex);
    var endIndex = options.endIndex == null ? allCells.length : Number(options.endIndex);
    if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex) ||
        startIndex < 0 || endIndex < startIndex || endIndex > allCells.length) {
      throw new Error("Invalid notebook chunk range");
    }
    var notes = options.notesResolved
      ? (Array.isArray(options.notes) ? options.notes.slice() : [])
      : normalizedNotesForNotebook(nb, options.notes);
    var meta = nb.metadata || {};
    var kernelspec = meta.kernelspec || {};
    var language = kernelspec.language || ((meta.language_info || {}).name) || "python";
    var cells = allCells.slice(startIndex, endIndex);
    var parts = [];
    var deferredOutputs = Array.isArray(options.deferredOutputs) ? options.deferredOutputs : [];
    var renderOptions = options.deferHeavyOutputs ? {
      deferHeavyOutputs: true,
      heavyOutputThreshold: options.heavyOutputThreshold,
      deferredOutputs: deferredOutputs,
      currentCellIndex: null,
      currentSyntheticOutput: false,
    } : null;
    var cellMdHtml = {};
    var cellProjections = {};
    var hasFilteredDiffVariant = false;
    for (var i = 0; i < cells.length; i++) {
      var originalIndex = startIndex + i;
      var cell = cells[i];
      parts.push(renderCell(cell, originalIndex, language, notes, renderOptions));
      var cellId = cell.id != null ? String(cell.id) : String(originalIndex);
      var source = sourceText(cell);
      var cellDiff = cellDiffMeta(cell);
      var canonicalSource = cell.cell_type === "markdown" && cellDiff && cellDiff.right_source != null
        ? String(cellDiff.right_source)
        : source;
      cellProjections[cellId] = buildSourceProjection(canonicalSource);
      if (cell.cell_type === "markdown") cellMdHtml[cellId] = markdownToHtml(canonicalSource);
      if (cellDiff && cellDiff.variants && cellDiff.variants.filtered) {
        hasFilteredDiffVariant = true;
      }
    }
    var deferredByCell = Object.create(null);
    deferredOutputs.forEach(function (entry) {
      if (entry.cellIndex < startIndex || entry.cellIndex >= endIndex) return;
      var key = String(entry.cellIndex);
      if (!deferredByCell[key]) deferredByCell[key] = [];
      deferredByCell[key].push(entry);
    });
    var notebook = {
      nbformat: nb.nbformat,
      nbformat_minor: nb.nbformat_minor,
      metadata: JSON.parse(JSON.stringify(nb.metadata || {})),
      cells: cells.map(function (cell, localIndex) {
        var entries = deferredByCell[String(startIndex + localIndex)] || [];
        if (!entries.length) return JSON.parse(JSON.stringify(cell));
        var prepared = Object.assign({}, cell);
        entries.forEach(function (entry) {
          if (entry.synthetic) {
            prepared.metadata = Object.assign({}, prepared.metadata || {});
            var syntheticMeta = Object.assign({}, prepared.metadata[NOTES_META_KEY] || {});
            syntheticMeta.output = null;
            prepared.metadata[NOTES_META_KEY] = syntheticMeta;
          } else if (Array.isArray(prepared.outputs) && entry.outputIndex < prepared.outputs.length) {
            if (prepared.outputs === cell.outputs) prepared.outputs = cell.outputs.slice();
            prepared.outputs[entry.outputIndex] = null;
          }
        });
        return JSON.parse(JSON.stringify(prepared));
      }),
    };
    stripStoredNotes(notebook);
    attachGeneratedDiffVariants(notebook);
    return {
      version: 1,
      startIndex: startIndex,
      endIndex: endIndex,
      totalCells: allCells.length,
      html: parts.join("\n"),
      notebook: notebook,
      cellMarkdownHtml: cellMdHtml,
      cellProjections: cellProjections,
      notes: notes,
      hasFilteredDiffVariant: hasFilteredDiffVariant,
      promptChars: maxPromptChars,
      deferredOutputs: deferredOutputs,
    };
  }

  function settingsNotes(settings) {
    if (settings.notes != null) return settings.notes;
    if (settings.notesJson != null) return settings.notesJson;
    return settings["notes.json"];
  }

  /**
   * One-object convenience API. `notebook` is the primary/new notebook and
   * optional `diff` is its old/base notebook. All remaining fields are normal
   * convertNotebookToHtml options.
   */
  function convertSettingsToHtml(settings) {
    if (!settings || typeof settings !== "object" || Array.isArray(settings))
      throw new Error("settings must be an object");
    if (settings.notebook == null) throw new Error("settings.notebook is required");
    var head = validateNotebook(settings.notebook);
    var options = {};
    Object.keys(settings).forEach(function (key) {
      if (key !== "notebook" && key !== "diff" && key !== "notesJson" && key !== "notes.json")
        options[key] = settings[key];
    });
    options.notes = settingsNotes(settings);
    if (settings.diff == null) return convertNotebookToHtml(head, options);

    var base = validateNotebook(settings.diff);
    var notebookDiffApi = typeof require === "function"
      ? require("./notebook-diff.js")
      : globalThis.NotebookDiff;
    if (!notebookDiffApi || typeof notebookDiffApi.mergeNotebooks !== "function")
      throw new Error("Load notebook-diff.js before converting settings with diff");
    var baseName = settings.baseName || settings.diffName || "base.ipynb";
    var headName = settings.headName || settings.sourceName || "notebook.ipynb";
    var merged = notebookDiffApi.mergeNotebooks(base, head, {
      baseName: baseName,
      headName: headName,
    });
    var filtered = notebookDiffApi.mergeNotebooks(base, head, {
      baseName: baseName,
      headName: headName,
      ignoreDeletionPatterns: settings.diffIgnoreDeletionPatterns,
      ignoreAdditionPatterns: settings.diffIgnoreAdditionPatterns,
    });
    notebookDiffApi.attachDiffVariant(merged.notebook, filtered.notebook, "filtered");
    options.title = settings.title ||
      String(baseName).replace(/\.ipynb$/i, "") + " → " + String(headName).replace(/\.ipynb$/i, "");
    options.sourceName = settings.sourceName || baseName + " → " + headName;
    options.baseNotebook = settings.baseNotebook || base;
    options.baseSourceName = settings.baseSourceName || baseName;
    options.exportNotebook = settings.exportNotebook || head;
    options.exportSourceName = settings.exportSourceName || headName;
    options.noteStorageKey = settings.noteStorageKey || headName;
    if (settings.diffInitialMode == null) options.diffInitialMode = "filtered";
    return convertNotebookToHtml(merged.notebook, options);
  }

  function convertNotebookToHtml(nb, options) {
    if (arguments.length === 1 && nb && typeof nb === "object" && !Array.isArray(nb) &&
        Object.prototype.hasOwnProperty.call(nb, "notebook")) {
      return convertSettingsToHtml(nb);
    }
    options = options || {};
    var title = options.title != null ? options.title : "notebook";
    var sourceName = options.sourceName != null ? options.sourceName : "notebook.ipynb";
    var allowNotes = options.allowNotes !== false;
    var compactHtml = options.compactHtml !== false;
    var chunk = renderNotebookChunk(nb, {
      startIndex: options.startIndex,
      endIndex: options.endIndex,
      notes: options.notes,
      deferHeavyOutputs: options.deferHeavyOutputs,
      heavyOutputThreshold: options.heavyOutputThreshold,
      deferredOutputs: options.deferredOutputs,
    });
    var notes = chunk.notes;
    var meta = nb.metadata || {};
    var nbEmbed = chunk.notebook;
    var exportEmbed = null;
    if (!options.omitExportNotebook && options.exportNotebook) {
      exportEmbed = JSON.parse(
        JSON.stringify(options.exportNotebook)
      );
      ensureNotebookCellIds(exportEmbed);
      stripStoredNotes(exportEmbed);
      attachGeneratedDiffVariants(exportEmbed);
    }
    var baseEmbed = null;
    if (!options.omitExportNotebook && options.baseNotebook) {
      baseEmbed = JSON.parse(JSON.stringify(options.baseNotebook));
      ensureNotebookCellIds(baseEmbed);
      stripStoredNotes(baseEmbed);
      attachGeneratedDiffVariants(baseEmbed);
    }
    var body = chunk.html;

    var notesState = notes.map(function (n) {
      var o = noteToJsonObj(n);
      o.note_id = n.note_id;
      if (options.includeRuntimeNoteIds === true) o.runtime_note_id = n.runtime_note_id;
      return o;
    });
    var cellMdHtml = chunk.cellMarkdownHtml;
    var cellProjections = chunk.cellProjections;
    var hasFilteredDiffVariant = chunk.hasFilteredDiffVariant;

    var bootstrap = {
      notebook: nbEmbed,
      baseNotebook: baseEmbed,
      baseSourceName: options.baseSourceName || null,
      exportNotebook: exportEmbed,
      exportSourceName: options.exportSourceName || sourceName,
      noteStorageKey: options.noteStorageKey || sourceName,
      notes: notesState,
      allowNotes: allowNotes,
      allowNoteAnchors: options.allowNoteAnchors !== false,
      sourceName: sourceName,
      cellMarkdownHtml: cellMdHtml,
      cellProjections: cellProjections,
      diffHasFilteredVariant: hasFilteredDiffVariant,
      diffInitialMode:
        options.diffInitialMode || (hasFilteredDiffVariant ? "filtered" : "full"),
      diffExportMode: /^(full|filtered|additions|off)$/.test(options.diffExportMode || "")
        ? options.diffExportMode
        : null,
      diffIgnoreDeletionPatterns: Array.isArray(options.diffIgnoreDeletionPatterns)
        ? options.diffIgnoreDeletionPatterns.map(String)
        : [],
      diffIgnoreAdditionPatterns: Array.isArray(options.diffIgnoreAdditionPatterns)
        ? options.diffIgnoreAdditionPatterns.map(String)
        : [],
      hideTallOutputs: options.hideTallOutputs !== false,
      notesHorizontalGap: normalizeNotesHorizontalGap(options.notesHorizontalGap),
      noteConnectorThickness: normalizeNoteConnectorThickness(options.noteConnectorThickness),
      noteFocusHighlighting: options.noteFocusHighlighting === true,
      noteHeaderOptions: Array.isArray(options.noteHeaderOptions)
        ? options.noteHeaderOptions.map(String)
        : null,
      noteHeaderGroups: normalizeNoteHeaderGroups(options.noteHeaderGroups),
      noteHeaderDefault: options.noteHeaderDefault == null ? "" : String(options.noteHeaderDefault),
      noteHeaderRequired: options.noteHeaderRequired === true,
      noteIndividualOption: options.noteIndividualOption === true,
      noteIndividualOptionValue: "__individual__",
      noteUiLocale: options.noteUiLocale === "ru" ? "ru" : "en",
      autoColorNotes: options.autoColorNotes === true,
      showNoteCopyButtons: options.showNoteCopyButtons !== false,
      defaultDownloadSettings: normalizeDefaultDownloadSettingsOption(
        options.defaultDownloadSettings,
        "defaultDownloadSettings"
      ),
      compactHtml: compactHtml,
      deferredOutputs: chunk.deferredOutputs.map(function (entry) {
        return { id: entry.id, cellId: entry.cellId, outputIndex: entry.outputIndex, height: entry.height };
      }),
      // One-based notebook cell number.  The embedded viewer positions itself
      // before its first visible load, so callers do not need an open-then-
      // scroll sequence.
      initialCellNumber: Number(options.initialCellNumber) || null,
    };
    var bootstrapJson = JSON.stringify(bootstrap).replace(/<\//g, "<\\/");
    var bootstrapScript = compactHtml
      ? compactBootstrapScript(bootstrap, body)
      : "window.__IPYNB_TO_HTML__ = " + bootstrapJson + ";";
    if (compactHtml) body = "";

    var katexCss =
      "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css";
    var katexJs =
      "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js";
    var katexAuto =
      "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js";
    var katexCssIntegrity =
      "sha384-nB0miv6/jRmo5UMMR1wu3Gz6NLsoTkbqJghGIsx//Rlm+ZU03BU6SQNC66uf4l5+";
    var katexJsIntegrity =
      "sha384-7zkQWkzuo3B5mTepMUcHkMB5jZaolc2xDwL6VFqjFALcbeS9Ggm/Yr2r3Dy4lfFg";
    var katexAutoIntegrity =
      "sha384-43gviWU0YVjaDtb/GhzOouOXtZMP/7XUzwPTstBeZFe/+rCMvRwr4yROQP43s0Xk";
    var bundledKatex = typeof globalThis !== "undefined" && globalThis.NotedKatexAssets;
    var hasBundledKatex = bundledKatex &&
      typeof bundledKatex.css === "string" &&
      typeof bundledKatex.js === "string" &&
      typeof bundledKatex.autoRenderJs === "string";
    var katexHead = hasBundledKatex
      ? '<style data-bundled-katex="true">' +
        bundledKatex.css.replace(/<\/style/gi, "<\\/style") +
        "</style>\n"
      : '<link rel="stylesheet" href="' + katexCss + '" integrity="' +
        katexCssIntegrity + '" crossorigin="anonymous">\n';
    var katexScripts = hasBundledKatex
      ? '<script data-bundled-katex="true">' +
        bundledKatex.js.replace(/<\/script/gi, "<\\/script") +
        "</script>\n" +
        '<script data-bundled-katex-auto-render="true">' +
        bundledKatex.autoRenderJs.replace(/<\/script/gi, "<\\/script") +
        "</script>\n"
      : '<script src="' + katexJs + '" integrity="' + katexJsIntegrity +
        '" crossorigin="anonymous"></script>\n' +
        '<script src="' + katexAuto + '" integrity="' + katexAutoIntegrity +
        '" crossorigin="anonymous"></script>\n';
    var sanitizeBoot =
      "window.HtmlSanitize = " +
      HtmlSanitize.factorySource.replace(/<\/script/gi, "<\\/script") +
      ";\n";
    var markedBoot = String(MarkedBundle.source || "").replace(/<\/script/gi, "<\\/script");
    var removeMathBoot = String(JupyterRemoveMath.source || "").replace(/<\/script/gi, "<\\/script");
    var notebookDiff =
      meta[NOTES_META_KEY] &&
      meta[NOTES_META_KEY].diff &&
      meta[NOTES_META_KEY].diff.generated;
    var notebookDiffBoot = "";
    if (notebookDiff) {
      var notebookDiffApi = typeof require === "function"
        ? require("./notebook-diff.js")
        : globalThis.NotebookDiff;
      notebookDiffBoot = String((notebookDiffApi && notebookDiffApi.source) || "")
        .replace(/<\/script/gi, "<\\/script");
    }
    var noteHeaderOptions = Array.isArray(options.noteHeaderOptions)
      ? options.noteHeaderOptions.map(function (value) { return String(value).trim(); }).filter(Boolean)
      : null;
    var noteHeaderGroups = normalizeNoteHeaderGroups(options.noteHeaderGroups);
    var russianNotes = options.noteUiLocale === "ru";
    var individualOption = options.noteIndividualOption === true
      ? '      <option value="__individual__">' + (russianNotes ? "Индивидуальный комментарий…" : "Individual comment…") + "</option>\n"
      : "";
    var noteHeaderMarkup = noteHeaderGroups && noteHeaderGroups.length && options.noteIndividualOption === true
      ? '    <div class="note-classification-fields">\n' +
        '      <div class="note-classification-cascade">\n' +
        '        <label id="note-classification-label">' + (russianNotes ? "Задача или комментарий" : "Task or comment") + '</label>\n' +
        '        <button type="button" id="note-classification-trigger" class="note-classification-trigger" aria-haspopup="menu" aria-expanded="false" aria-labelledby="note-classification-label note-classification-trigger-text"><span id="note-classification-trigger-text" class="note-classification-trigger-text"></span><span class="note-classification-trigger-arrow" aria-hidden="true"></span></button>\n' +
        '        <div id="note-classification-menu-stack" class="note-classification-menu-stack" hidden>\n' +
        '          <div id="note-classification-primary-menu" class="note-classification-menu" role="menu" aria-labelledby="note-classification-label"></div>\n' +
        '          <div id="note-classification-secondary-menu" class="note-classification-menu note-classification-secondary-menu" role="menu" aria-label="' + (russianNotes ? "Критерий или комментарий" : "Criterion or comment") + '" hidden></div>\n' +
        '        </div>\n' +
        '      </div>\n' +
        '      <select id="note-header-group" class="note-classification-native" required aria-hidden="true" tabindex="-1">\n' +
        noteHeaderGroups.map(function (group) {
          return '          <option value="' + escapeHtml(group.id) + '">' + escapeHtml(group.name) + "</option>\n";
        }).join("") +
        '          <option value="__new_individual__">' + (russianNotes ? "Новый индивидуальный комментарий" : "New individual comment") + '</option>\n' +
        '          <option value="__individual__">' + (russianNotes ? "Индивидуальный комментарий" : "Individual comment") + '</option>\n' +
        '      </select>\n' +
        '      <div id="note-header-field" class="note-classification-field note-classification-native-field" hidden>\n' +
        '        <label for="note-header">' + (russianNotes ? "Критерий" : "Criterion") + '</label>\n' +
        '        <select id="note-header"' + (options.noteHeaderRequired === true ? " required" : "") + '>\n' +
        noteHeaderGroups.map(function (group) {
          return group.criteria.map(function (value) {
            return '          <option value="' + escapeHtml(value) + '" data-note-group="' + escapeHtml(group.id) + '">' + escapeHtml(value) + "</option>\n";
          }).join("");
        }).join("") +
        '        </select>\n' +
        '      </div>\n' +
        '      <div id="note-individual-group-field" class="note-classification-field note-classification-native-field" hidden>\n' +
        '        <label for="note-individual-group">' + (russianNotes ? "Комментарий" : "Comment") + '</label>\n' +
        '        <select id="note-individual-group"></select>\n' +
        '      </div>\n' +
        '    </div>\n' +
        '    <div id="note-individual-fields" class="note-individual-fields note-individual-title-only" hidden>\n' +
        '      <div class="note-individual-field note-individual-title-field">\n' +
        '        <label for="note-individual-title" id="note-individual-title-label">' + (russianNotes ? "Название комментария" : "Comment title") + '</label>\n' +
        '        <input type="text" id="note-individual-title" placeholder="' + (russianNotes ? "Введите название" : "Enter a title") + '" autocomplete="off">\n' +
        '      </div>\n' +
        '    </div>\n'
      : noteHeaderOptions
      ? '    <label for="note-header">' + (russianNotes ? "Критерий или тип комментария" : "Criterion") + '</label>\n' +
        '    <select id="note-header"' + (options.noteHeaderRequired === true ? " required" : "") + '>\n' +
        '      <option value="" disabled>' + (russianNotes ? "Выберите критерий" : "Select a criterion") + '</option>\n' +
        noteHeaderOptions.map(function (value) {
          return '      <option value="' + escapeHtml(value) + '">' + escapeHtml(value) + "</option>\n";
        }).join("") +
        individualOption +
        "    </select>\n" +
        (options.noteIndividualOption === true
          ? '    <div id="note-individual-fields" class="note-individual-fields" hidden>\n' +
            '      <div id="note-individual-group-field" class="note-individual-field">\n' +
            '        <label for="note-individual-group">' + (russianNotes ? "Комментарий" : "Comment") + '</label>\n' +
            '        <select id="note-individual-group"><option value="__new__">' + (russianNotes ? "Новый" : "New") + '</option></select>\n' +
            '      </div>\n' +
            '      <div class="note-individual-field note-individual-title-field">\n' +
            '        <label for="note-individual-title" id="note-individual-title-label">' + (russianNotes ? "Название комментария" : "Comment title") + '</label>\n' +
            '        <input type="text" id="note-individual-title" placeholder="' + (russianNotes ? "Введите название" : "Enter a title") + '" autocomplete="off">\n' +
            '      </div>\n' +
            '    </div>\n'
          : "")
      : '    <label for="note-header">Header (optional)</label>\n' +
        '    <input type="text" id="note-header" placeholder="Short title shown on the card" autocomplete="off">\n';
    return (
      "<!DOCTYPE html>\n" +
      '<html lang="en">\n' +
      "<head>\n" +
      '<meta charset="utf-8">\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
      "<title>" +
      escapeHtml(title) +
      "</title>\n" +
      katexHead +
      "<style>" +
      CSS +
      CONTINUOUS_CELL_FLOW_CSS +
      "\n::highlight(pending-note-selections){background:rgba(255,229,102,.72);color:inherit}" +
      (notebookDiff ? DIFF_EXTRA_CSS : "") +
      "\n:root{--notes-horizontal-gap:" + normalizeNotesHorizontalGap(options.notesHorizontalGap) + "rem;--note-connector-thickness:" + normalizeNoteConnectorThickness(options.noteConnectorThickness) + "rem}" +
      (chunk.promptChars ? "\n:root{--prompt-chars:" + chunk.promptChars + "}" : "") +
      "</style>\n" +
      "</head>\n" +
      "<body" + (allowNotes ? "" : ' data-allow-notes="false"') + ">\n" +
      '<div class="page">\n' +
      '<header class="doc-header">\n' +
      '<div class="toolbar">\n' +
      "  <h1>" +
      escapeHtml(sourceName) +
      "</h1>\n" +
      '  <div class="toolbar-actions">\n' +
      '    <button type="button" class="primary js-download-html" id="btn-download-html">Download as HTML</button>\n' +
      '    <button type="button" class="js-download-notes" id="btn-download-notes">' + (russianNotes ? "Скачать комментарии JSON" : "Download notes JSON") + '</button>\n' +
      (allowNotes
        ? '    <button type="button" id="btn-load-notes" title="' + (russianNotes ? "Заменить текущие комментарии из файла JSON" : "Replace current notes with a notes JSON file") + '">' + (russianNotes ? "Загрузить комментарии" : "Load notes") + '</button>\n' +
          '    <input type="file" id="notes-file-input" accept="application/json,.json" hidden>\n'
        : "") +
      "  </div>\n" +
      "</div>\n" +
      "</header>\n" +
      '<main class="cells-stack" id="cells-stack">\n' +
      body +
      "\n</main>\n" +
      '<div class="toolbar toolbar-bottom">\n' +
      '  <div class="toolbar-actions">\n' +
      '    <button type="button" class="primary js-download-html">Download as HTML</button>\n' +
      '    <button type="button" class="js-download-notes">' + (russianNotes ? "Скачать комментарии JSON" : "Download notes JSON") + '</button>\n' +
      "  </div>\n" +
      "</div>\n" +
      '<footer class="doc-footer">' + (russianNotes ? "Создано ipynb-to-html.js (stdlib) · интерактивные комментарии · KaTeX CDN" : "Generated by ipynb-to-html.js (stdlib) · interactive notes · KaTeX CDN") + '</footer>\n' +
      "</div>\n\n" +
      '<div id="sel-bar" class="sel-bar" role="toolbar">\n' +
      '  <span id="sel-bar-count" class="sel-bar-count" hidden></span>\n' +
      '  <div id="sel-bar-actions" class="sel-bar-actions">\n' +
      '    <div class="sel-action">\n' +
      '      <button type="button" id="btn-make-note">' + (russianNotes ? "Создать комментарий" : "Make a note") + '</button>\n' +
      '      <button type="button" class="sel-more" id="btn-make-note-more" title="Other anchor types">...</button>\n' +
      '    </div>\n' +
      '    <div class="sel-action">\n' +
      '      <button type="button" id="btn-select-another">Select first anchor</button>\n' +
      '      <button type="button" class="sel-more" id="btn-select-another-more" title="Other anchor types">...</button>\n' +
      '    </div>\n' +
      '    <div class="sel-action">\n' +
      '      <button type="button" id="btn-attach-note">' + (russianNotes ? "Добавить к комментарию" : "Attach to existing note") + '</button>\n' +
      '      <button type="button" class="sel-more" id="btn-attach-note-more" title="Other anchor types">...</button>\n' +
      '    </div>\n' +
      '  </div>\n' +
      '  <div id="anchor-reselect-actions" class="sel-bar-actions" hidden>\n' +
      '    <button type="button" class="primary" id="anchor-reselect-select">Select</button>\n' +
      '    <button type="button" id="anchor-reselect-cancel">Cancel</button>\n' +
      "  </div>\n" +
      '  <span id="sel-bar-multi-hint" class="sel-bar-multi-hint" hidden>Select other anchors and finish/cancel</span>\n' +
      "</div>\n\n" +
      '<div id="attach-pick-banner" class="attach-pick-banner" role="status" aria-live="polite" hidden>\n' +
      '  ' + (russianNotes ? "Выберите карточку комментария · Esc — отмена" : "Click a note card to attach the selection · Esc to cancel") + '\n' +
      "</div>\n\n" +
      '<div id="cell-range-pick-banner" class="attach-pick-banner cell-range-pick-banner" role="status" aria-live="polite" hidden>\n' +
      '  Click the first cell in the range · Esc to cancel\n' +
      "</div>\n\n" +
      '<div id="placement-modal" class="modal-backdrop placement-modal-backdrop" role="dialog" aria-modal="true">\n' +
      '  <div class="modal placement-modal">\n' +
      '    <h2 id="placement-modal-title">Other anchor types</h2>\n' +
      '    <p class="placement-attach-target" id="placement-attach-line" hidden>Attaching to: <strong id="placement-attach-label"></strong></p>\n' +
      '    <p class="placement-scope" id="placement-scope" hidden></p>\n' +
      '    <div class="placement-step-label" id="placement-step-label">Choose anchor type</div>\n' +
      '    <div class="note-placement-row placement-choice-grid" id="placement-only-row">\n' +
      '      <label class="placement-selected-text"><input type="radio" name="placement-only" id="place-only-selection" value="selection" checked> Substring</label>\n' +
      '      <label class="placement-direction-option"><input type="radio" name="placement-only" id="place-only-above" value="above"> Above this line</label>\n' +
      '      <label class="placement-direction-option"><input type="radio" name="placement-only" id="place-only-below" value="below"> Below this line</label>\n' +
      '      <label class="placement-direction-option"><input type="radio" name="placement-only" id="place-only-cell-above" value="cell-above"> Above this cell</label>\n' +
      '      <label class="placement-direction-option"><input type="radio" name="placement-only" id="place-only-cell-below" value="cell-below"> Below this cell</label>\n' +
      '      <label class="placement-context-option"><input type="radio" name="placement-only" id="place-only-between-lines" value="between-lines"> In-between-lines</label>\n' +
      '      <label class="placement-context-option"><input type="radio" name="placement-only" id="place-only-between-cells" value="between-cells"> In-between-cells</label>\n' +
      '      <label><input type="radio" name="placement-only" id="place-only-cell-range" value="cell-range"> Cells range</label>\n' +
      "    </div>\n" +
      '    <div class="preview placement-preview" id="placement-preview" aria-live="polite"></div>\n' +
      '    <div class="actions">\n' +
      '      <button type="button" id="placement-cancel">Cancel</button>\n' +
      '      <button type="button" class="primary" id="placement-confirm">Continue</button>\n' +
      "    </div>\n" +
      '    <div class="shortcut-hint">Esc cancels · Enter continues</div>\n' +
      "  </div>\n" +
      "</div>\n\n" +
      '<div id="viewport-nav" class="viewport-nav">\n' +
      '  <div id="diff-nav" class="diff-nav" role="navigation" aria-label="Cells with diffs off screen" hidden>\n' +
      '    <div class="diff-nav-label">Diff cells</div>\n' +
      (notebookDiff
        ? '    <div class="diff-mode-grid" aria-label="Diff display mode">\n' +
          '      <button type="button" data-diff-mode="full" aria-pressed="false" title="Show every addition and deletion">Full</button>\n' +
          '      <button type="button" data-diff-mode="filtered" aria-pressed="false" title="Filter matching deletions and additions; right-click to edit filters">Filtered ±</button>\n' +
          '      <button type="button" data-diff-mode="additions" aria-pressed="false" title="Hide deletions and filter matching additions">Only additions</button>\n' +
          '      <button type="button" data-diff-mode="off" aria-pressed="false" title="Show the new notebook without diff highlighting">No diff</button>\n' +
          '    </div>\n' +
          '    <div class="diff-nav-position" id="diff-nav-position">No diff selected</div>\n'
        : "") +
      '    <button type="button" id="diff-nav-prev" disabled aria-keyshortcuts="Control+Shift+ArrowUp" title="Ctrl+Shift+↑">\n' +
      '      ← Previous diff\n' +
      "    </button>\n" +
      '    <button type="button" id="diff-nav-next" disabled aria-keyshortcuts="Control+Shift+ArrowDown" title="Ctrl+Shift+↓">\n' +
      '      Next diff →\n' +
      "    </button>\n" +
      "  </div>\n" +
      '  <div id="note-nav" class="note-nav" role="navigation" aria-label="' + (russianNotes ? "Комментарии за пределами экрана" : "Notes off screen") + '">\n' +
      '    <button type="button" id="note-nav-above" disabled aria-keyshortcuts="Control+ArrowUp" title="Ctrl+↑">\n' +
      '      ← <span class="note-nav-count" id="note-nav-above-count">0</span> ' + (russianNotes ? "предыдущая заметка" : "previous note") + '\n' +
      "    </button>\n" +
      '    <button type="button" id="note-nav-below" disabled aria-keyshortcuts="Control+ArrowDown" title="Ctrl+↓">\n' +
      '      → <span class="note-nav-count" id="note-nav-below-count">0</span> ' + (russianNotes ? "следующая заметка" : "next note") + '\n' +
      "    </button>\n" +
      "  </div>\n" +
      "</div>\n\n" +
      '<div id="note-modal" class="modal-backdrop" role="dialog" aria-modal="true">\n' +
      '  <div class="modal note-editor-modal">\n' +
      '    <h2 id="modal-title">' + (russianNotes ? "Добавить комментарий" : "Add note") + '</h2>\n' +
      '    <div id="note-attach-picked" class="attach-picked-hint" hidden>\n' +
      '      ' + (russianNotes ? "Добавление к:" : "Attaching to:") + ' <strong id="note-attach-picked-label"></strong>\n' +
      "    </div>\n" +
      '    <div id="note-placement-row" class="note-placement-row">\n' +
      '      <span class="note-placement-label">Placement</span>\n' +
      '      <label><input type="radio" name="note-placement" id="note-place-selection" value="selection" checked> Substring</label>\n' +
      '      <label><input type="radio" name="note-placement" id="note-place-above" value="above"> Above this line</label>\n' +
      '      <label><input type="radio" name="note-placement" id="note-place-below" value="below"> Below this line</label>\n' +
      "    </div>\n" +
      noteHeaderMarkup +
      '    <div class="note-editor" id="note-editor" data-mode="side-by-side">\n' +
      '      <div class="note-editor-toolbar">\n' +
      '        <span class="note-editor-toolbar-label">' + (russianNotes ? "Комментарий" : "Comment") + '</span>\n' +
      '        <div class="note-editor-mode-switch" role="group" aria-label="' + (russianNotes ? "Режим редактора комментария" : "Comment editor view") + '">\n' +
      '          <button type="button" data-note-editor-mode="source" aria-pressed="false">' + (russianNotes ? "Текст" : "Source") + '</button>\n' +
      '          <button type="button" data-note-editor-mode="side-by-side" aria-pressed="true">' + (russianNotes ? "Рядом" : "Side by side") + '</button>\n' +
      '          <button type="button" data-note-editor-mode="preview" aria-pressed="false">' + (russianNotes ? "Предпросмотр" : "Preview") + '</button>\n' +
      "        </div>\n" +
      "      </div>\n" +
      '      <div class="note-editor-panes">\n' +
      '        <div class="note-editor-pane note-editor-source-pane">\n' +
      '          <label for="note-comment">' + (russianNotes ? "Текст комментария (Markdown)" : "Your comment (markdown)") + '</label>\n' +
      '          <textarea id="note-comment" placeholder="Markdown + KaTeX: `code`, **bold**, $...$ / $$...$$"></textarea>\n' +
      "        </div>\n" +
      '        <div class="note-editor-pane note-editor-preview-pane">\n' +
      '          <div class="note-editor-pane-label">' + (russianNotes ? "Предпросмотр" : "Preview") + '</div>\n' +
      '          <div id="note-comment-preview" class="note-comment-preview note-card-body md-note" aria-live="polite"></div>\n' +
      "        </div>\n" +
      "      </div>\n" +
      "    </div>\n" +
      '    <label for="note-color">Color</label>\n' +
      '    <div class="row">\n' +
      '      <input type="color" id="note-color" value="#ffe566">\n' +
      '      <button type="button" id="note-color-auto" hidden>Reset to automatic</button>\n' +
      '      <span class="hint" id="note-color-mode">Stored color</span>\n' +
      "    </div>\n" +
      '    <label for="note-opacity">Highlight opacity (<span id="note-opacity-val">70.0%</span>)</label>\n' +
      '    <div class="row">\n' +
      '      <input type="range" id="note-opacity" min="0" max="1" step="0.001" value="0.7" style="flex:1">\n' +
      "    </div>\n" +
      '    <div id="note-anchors-panel" class="note-anchors-panel" hidden>\n' +
      '      <div class="note-anchors-heading">\n' +
      "        <label>Anchors</label>\n" +
      '        <button type="button" id="note-add-anchor">Add anchor</button>\n' +
      "      </div>\n" +
      '      <ul id="note-anchors-list" class="note-anchors-list"></ul>\n' +
      '      <div class="hint" style="margin-top:0.35rem;font-size:0.75rem;color:var(--muted)">\n' +
      "        " + (russianNotes ? "Новая привязка добавляет ещё одно место. Повторный выбор заменяет привязку; удаление последней привязки удаляет комментарий." : "Add anchor attaches another location. Reselect replaces one anchor. Unattach removes it; removing the last anchor deletes the note.") + "\n" +
      "      </div>\n" +
      "    </div>\n" +
      '    <div class="actions">\n' +
      '      <button type="button" id="modal-delete" class="danger" style="display:none;margin-right:auto">' + (russianNotes ? "Удалить" : "Delete") + '</button>\n' +
      '      <button type="button" id="modal-paste-note">' + (russianNotes ? "Вставить комментарий" : "Paste note") + '</button>\n' +
      '      <button type="button" id="modal-cancel">' + (russianNotes ? "Отмена" : "Cancel") + '</button>\n' +
      '      <button type="button" class="primary" id="modal-save">' + (russianNotes ? "Сохранить" : "Save") + '</button>\n' +
      "    </div>\n" +
      '    <div class="shortcut-hint">' + (russianNotes ? "Сочетания клавиш: Ctrl/Cmd+V — вставить комментарий · Ctrl/Cmd+Enter — сохранить · Esc — отмена · Delete — удалить комментарий (при редактировании). Enter сохраняет вне поля текста; в тексте комментария Enter вставляет новую строку." : "Shortcuts: Ctrl/Cmd+V paste note · Ctrl/Cmd+Enter save · Esc cancel · Delete delete note (edit only). Enter saves outside the comment box; Enter in the comment inserts a newline.") + '</div>\n' +
      "  </div>\n" +
      "</div>\n\n" +
      '<script id="ipynb-to-html-bootstrap">\n' +
      bootstrapScript +
      "\n" +
      "</script>\n" +
      katexScripts +
      "<script>\n" +
      sanitizeBoot +
      "</script>\n" +
      "<script>\n" +
      markedBoot +
      "\n</script>\n" +
      "<script>\n" +
      removeMathBoot +
      "\n</script>\n" +
      (notebookDiff
        ? "<script>\n" + notebookDiffBoot + "\n</script>\n"
        : "") +
      "<script>\n" +
      INTERACTIVE_JS_WITH_DIFF_SUPPORT +
      "\n</script>\n" +
      (notebookDiff
        ? "<script>\n" + DIFF_INTERACTIVE_JS + "\n</script>\n"
        : "") +
      "</body>\n" +
      "</html>\n"
    );
  }

  /**
   * Render the notebook-only preview used by the task-range editor.
   *
   * This deliberately does not embed the full notebook viewer, its editor
   * controls, or a second copy of the notebook in bootstrap state.  A review
   * page can have a large base notebook (and several such pages can be open at
   * once), so putting the full interactive document in an iframe needlessly
   * increases renderer memory and IPC pressure.  The returned document keeps
   * the already-rendered Markdown/LaTeX and cell-row data attributes, and adds
   * only the small amount of script needed to typeset math and mark cell ranges.
   */
  function convertNotebookPreviewToHtml(nb, options) {
    options = options || {};
    var title = options.title != null ? options.title : "Notebook preview";
    var sourceName = options.sourceName != null ? options.sourceName : "notebook.ipynb";
    var deferredOutputs = [];
    var chunk = renderNotebookChunk(nb, {
      startIndex: options.startIndex,
      endIndex: options.endIndex,
      notes: options.notes,
      deferHeavyOutputs: options.deferHeavyOutputs !== false,
      heavyOutputThreshold: options.heavyOutputThreshold,
      deferredOutputs: deferredOutputs,
    });
    var rangeNotes = chunk.notes.map(function (note) {
      return {
        note_id: note.note_id,
        color: note.color,
        opacity: note.opacity,
        header: note.header,
        anchors: (note.anchors || []).filter(function (anchor) {
          return anchor.target === "cell_range" &&
            anchor.start_cell_id != null && anchor.end_cell_id != null;
        }).map(function (anchor) {
          return {
            target: "cell_range",
            start_cell_id: String(anchor.start_cell_id),
            end_cell_id: String(anchor.end_cell_id),
          };
        }),
      };
    }).filter(function (note) { return note.anchors.length > 0; });
    var rangeJson = JSON.stringify(rangeNotes).replace(/<\//g, "<\\/");
    var katexCss =
      "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css";
    var katexJs =
      "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js";
    var katexCssIntegrity =
      "sha384-nB0miv6/jRmo5UMMR1wu3Gz6NLsoTkbqJghGIsx//Rlm+ZU03BU6SQNC66uf4l5+";
    var katexJsIntegrity =
      "sha384-7zkQWkzuo3B5mTepMUcHkMB5jZaolc2xDwL6VFqjFALcbeS9Ggm/Yr2r3Dy4lfFg";
    var bundledKatex = typeof globalThis !== "undefined" && globalThis.NotedKatexAssets;
    var hasBundledKatex = bundledKatex &&
      typeof bundledKatex.css === "string" &&
      typeof bundledKatex.js === "string";
    var katexHead = hasBundledKatex
      ? '<style data-bundled-katex="true">' +
        bundledKatex.css.replace(/<\/style/gi, "<\\/style") +
        "</style>\n"
      : '<link rel="stylesheet" href="' + katexCss + '" integrity="' +
        katexCssIntegrity + '" crossorigin="anonymous">\n';
    var katexScript = hasBundledKatex
      ? '<script data-bundled-katex="true">' +
        bundledKatex.js.replace(/<\/script/gi, "<\\/script") +
        "</script>\n"
      : '<script src="' + katexJs + '" integrity="' + katexJsIntegrity +
        '" crossorigin="anonymous"></script>\n';
    var staticPreviewBoot =
      "(function () {\n" +
      "  var ranges = " + rangeJson + ";\n" +
      "  var rows = Array.prototype.slice.call(document.querySelectorAll('.cell-row[data-cell-id]'));\n" +
      "  var indexes = Object.create(null);\n" +
      "  rows.forEach(function (row, index) { indexes[row.getAttribute('data-cell-id')] = index; });\n" +
      "  var colors = ['#3584e4', '#9141ac', '#26a269', '#c64600', '#a51d2d', '#1c71d8'];\n" +
      "  ranges.forEach(function (note, noteIndex) {\n" +
      "    (note.anchors || []).forEach(function (anchor) {\n" +
      "      var start = indexes[anchor.start_cell_id]; var end = indexes[anchor.end_cell_id];\n" +
      "      if (start == null || end == null) return;\n" +
      "      if (end < start) { var swap = start; start = end; end = swap; }\n" +
      "      var color = note.color || colors[noteIndex % colors.length];\n" +
      "      for (var index = start; index <= end; index += 1) {\n" +
      "        var section = rows[index].querySelector('section.cell');\n" +
      "        if (!section) continue;\n" +
      "        section.classList.add('task-range-cell');\n" +
      "        section.style.setProperty('--task-range-color', color);\n" +
      "      }\n" +
      "      var first = rows[start].querySelector('section.cell');\n" +
      "      var last = rows[end].querySelector('section.cell');\n" +
      "      if (first) first.classList.add('task-range-start');\n" +
      "      if (last) last.classList.add('task-range-end');\n" +
      "      if (first) {\n" +
      "        var cascade = rows[start].querySelector('.notes-cascade');\n" +
      "        if (cascade) {\n" +
      "          var rail = document.createElement('aside');\n" +
      "          rail.className = 'cell-notes-rail static-range-rail';\n" +
      "          var card = document.createElement('div');\n" +
      "          card.className = 'note-card static-range-note';\n" +
      "          card.setAttribute('data-note', String(note.note_id));\n" +
      "          card.setAttribute('data-anchor-target', 'cell_range');\n" +
      "          card.setAttribute('data-start-cell-id', String(anchor.start_cell_id));\n" +
      "          card.setAttribute('data-end-cell-id', String(anchor.end_cell_id));\n" +
      "          card.style.borderLeftColor = color;\n" +
      "          card.style.setProperty('--note-color', color);\n" +
      "          var header = document.createElement('div');\n" +
      "          header.className = 'note-card-header md-note';\n" +
      "          header.textContent = note.header || ('Task range ' + String(noteIndex + 1));\n" +
      "          var body = document.createElement('div');\n" +
      "          body.className = 'note-card-body md-note';\n" +
      "          body.textContent = '\u0434\u0438\u0430\u043f\u0430\u0437\u043e\u043d \u044f\u0447\u0435\u0435\u043a: ' + String(start + 1) + '\u2013' + String(end + 1);\n" +
      "          card.appendChild(header);\n" +
      "          card.appendChild(body);\n" +
      "          rail.appendChild(card);\n" +
      "          cascade.appendChild(rail);\n" +
      "        }\n" +
      "      }\n" +
      "    });\n" +
      "  });\n" +
      "  var overlay = document.createElement('div');\n" +
      "  overlay.className = 'task-range-overlay';\n" +
      "  overlay.setAttribute('aria-hidden', 'true');\n" +
      "  document.body.appendChild(overlay);\n" +
      "  function drawRangeBraces() {\n" +
      "    overlay.replaceChildren();\n" +
      "    var pageWidth = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth, window.innerWidth);\n" +
      "    var pageHeight = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight, window.innerHeight);\n" +
      "    overlay.style.width = pageWidth + 'px'; overlay.style.height = pageHeight + 'px';\n" +
      "    ranges.forEach(function (note, noteIndex) {\n" +
      "      (note.anchors || []).forEach(function (anchor) {\n" +
      "        var start = indexes[anchor.start_cell_id]; var end = indexes[anchor.end_cell_id];\n" +
      "        if (start == null || end == null) return;\n" +
      "        if (end < start) { var swap = start; start = end; end = swap; }\n" +
      "        var first = rows[start].querySelector('section.cell'); var last = rows[end].querySelector('section.cell');\n" +
      "        if (!first || !last) return;\n" +
      "        var firstRect = first.getBoundingClientRect(); var lastRect = last.getBoundingClientRect();\n" +
      "        var x = Math.max(12, Math.min(firstRect.left, lastRect.left) - 13 + window.scrollX);\n" +
      "        var top = firstRect.top + window.scrollY; var bottom = lastRect.bottom + window.scrollY;\n" +
      "        var width = Math.max(18, Math.min(42, firstRect.left - 18));\n" +
      "        var color = note.color || colors[noteIndex % colors.length];\n" +
      "        var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');\n" +
      "        svg.classList.add('task-range-brace'); svg.style.left = x + 'px'; svg.style.top = top + 'px'; svg.style.width = width + 'px'; svg.style.height = Math.max(20, bottom - top) + 'px';\n" +
      "        svg.style.color = color; svg.setAttribute('data-range-top-boundary', String(start)); svg.setAttribute('data-range-bottom-boundary', String(end));\n" +
      "        svg.setAttribute('data-note', String(note.note_id)); svg.setAttribute('aria-label', note.header || ('Task range ' + String(noteIndex + 1)));\n" +
      "        var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');\n" +
      "        path.setAttribute('d', 'M ' + (width - 2) + ' 2 H 7 Q 2 2 2 7 V ' + Math.max(7, bottom - top - 7) + ' Q 2 ' + Math.max(7, bottom - top - 2) + ' 7 ' + Math.max(7, bottom - top - 2) + ' H ' + (width - 2));\n" +
      "        path.setAttribute('fill', 'none'); path.setAttribute('stroke', 'currentColor'); path.setAttribute('stroke-width', '2'); path.setAttribute('vector-effect', 'non-scaling-stroke');\n" +
      "        svg.appendChild(path); overlay.appendChild(svg);\n" +
      "      });\n" +
      "    });\n" +
      "  }\n" +
      "  overlay.addEventListener('click', function (event) {\n" +
      "    var brace = event.target.closest && event.target.closest('.task-range-brace'); if (!brace) return;\n" +
      "    var index = Number(event.clientY + window.scrollY - parseFloat(brace.style.top || '0')) <= brace.clientHeight / 2\n" +
      "      ? Number(brace.getAttribute('data-range-top-boundary')) : Number(brace.getAttribute('data-range-bottom-boundary'));\n" +
      "    if (rows[index]) rows[index].scrollIntoView({ block: 'start', behavior: 'smooth' });\n" +
      "  });\n" +
      "  function typesetMath() {\n" +
      "    if (!window.katex || typeof window.katex.render !== 'function') return;\n" +
      "    document.querySelectorAll('.tex-math[data-tex]').forEach(function (element) {\n" +
      "      if (element.querySelector('.katex')) return;\n" +
      "      var raw = element.getAttribute('data-tex') || '';\n" +
      "      var display = false;\n" +
      "      var tex = raw.trim();\n" +
      "      if (tex.slice(0, 2) === '$$' && tex.slice(-2) === '$$') { display = true; tex = tex.slice(2, -2); }\n" +
      "      else if (tex.slice(0, 2) === '\\\\[' && tex.slice(-2) === '\\\\]') { display = true; tex = tex.slice(2, -2); }\n" +
      "      else if (tex.slice(0, 2) === '\\\\(' && tex.slice(-2) === '\\\\)') tex = tex.slice(2, -2);\n" +
      "      else if (tex.charAt(0) === '$' && tex.charAt(tex.length - 1) === '$') tex = tex.slice(1, -1);\n" +
      "      try { window.katex.render(tex, element, { throwOnError: false, displayMode: display }); } catch (_error) {}\n" +
      "    });\n" +
      "  }\n" +
      "  function refreshPreviewGeometry() { drawRangeBraces(); }\n" +
      "  window.addEventListener('resize', refreshPreviewGeometry);\n" +
      "  window.addEventListener('load', refreshPreviewGeometry);\n" +
      "  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { typesetMath(); setTimeout(refreshPreviewGeometry, 0); }); else { typesetMath(); setTimeout(refreshPreviewGeometry, 0); }\n" +
      "}());\n";
    var previewCss =
      CSS + CONTINUOUS_CELL_FLOW_CSS +
      "\n" +
      ".task-range-cell { box-shadow: inset 4px 0 0 var(--task-range-color, #3584e4); }\n" +
      ".task-range-start { border-top-color: var(--task-range-color, #3584e4); border-top-width: 2px; }\n" +
      ".task-range-end { border-bottom-color: var(--task-range-color, #3584e4); border-bottom-width: 2px; }\n" +
      ".task-range-overlay { position:absolute; inset:0 auto auto 0; pointer-events:none; z-index:30; }\n" +
      ".task-range-brace { position:absolute; overflow:visible; pointer-events:auto; cursor:pointer; }\n" +
      ".task-range-brace:hover { filter:brightness(.82); }\n" +
      ".static-range-rail { width: var(--notes-rail-width); min-height: 0; }\n" +
      ".static-range-note { position: relative; border-left: 4px solid var(--note-color, #3584e4); }\n" +
      ".static-range-note .note-card-header { font-weight: 700; }\n" +
      ".deferred-output-slot { display:flex; align-items:center; justify-content:center; min-height:96px; color:#657384; background:#f7f9fb; border:1px dashed #c9d3dd; border-radius:4px; }\n" +
      ".deferred-output-placeholder { display:flex; align-items:center; gap:.5rem; font: .85rem/1.3 system-ui,sans-serif; }\n" +
      ".deferred-output-spinner { width:.8rem; height:.8rem; border:2px solid #c9d3dd; border-top-color:#3584e4; border-radius:50%; }\n";
    return (
      "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n" +
      "<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n" +
      "<title>" + escapeHtml(title) + "</title>\n" +
      katexHead +
      "<style>" + previewCss + "</style>\n</head>\n<body>\n" +
      '<main class="page"><h1 class="sr-only">' + escapeHtml(sourceName) + "</h1>\n" +
      '<main class="cells-stack" id="cells-stack">\n' + chunk.html +
      "\n</main></main>\n" +
      katexScript +
      "<script>" + staticPreviewBoot + "</script>\n</body>\n</html>\n"
    );
  }

  function loadNotebookJson(text) {
    var data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      throw new Error("Invalid JSON in notebook: " + e.message);
    }
    if (!data || typeof data !== "object" || Array.isArray(data) || !("cells" in data))
      throw new Error(
        "File does not look like a Jupyter notebook (missing 'cells')"
      );
    return data;
  }

  function validateNotebook(nb) {
    if (!nb || typeof nb !== "object" || Array.isArray(nb) || !("cells" in nb))
      throw new Error(
        "File does not look like a Jupyter notebook (missing 'cells')"
      );
    return nb;
  }

  function embeddedStateFromHtml(html) {
    var source = String(html || "");
    var compactMarker = "window.__IPYNB_TO_HTML_COMPACT_PAYLOAD__ = ";
    var compactStart = source.indexOf(compactMarker);
    if (compactStart >= 0) {
      var payloadStart = compactStart + compactMarker.length;
      var payloadEnd = source.indexOf(";\n(", payloadStart);
      if (payloadEnd < 0) throw new Error("Could not parse compact embedded notebook state");
      var payload = JSON.parse(source.slice(payloadStart, payloadEnd));
      function unpack(value) {
        if (Array.isArray(value)) return value.map(unpack);
        if (value && typeof value === "object") {
          var keys = Object.keys(value);
          if (keys.length === 1 && keys[0] === COMPACT_ASSET_KEY) {
            return (payload.assets || [])[value[COMPACT_ASSET_KEY]] || "";
          }
          var copy = {};
          keys.forEach(function (key) { copy[key] = unpack(value[key]); });
          return copy;
        }
        return value;
      }
      return unpack(payload.state || {});
    }
    var marker = "window.__IPYNB_TO_HTML__ = ";
    var start = source.indexOf(marker);
    var end = source.indexOf(";\n</script>", start + marker.length);
    if (start < 0 || end < 0) throw new Error("Could not parse embedded notebook state");
    return JSON.parse(source.slice(start + marker.length, end));
  }

  return {
    convertNotebookToHtml: convertNotebookToHtml,
    convertNotebookPreviewToHtml: convertNotebookPreviewToHtml,
    convertSettingsToHtml: convertSettingsToHtml,
    renderNotebookChunk: renderNotebookChunk,
    normalizeNotebookNotes: normalizedNotesForNotebook,
    makeHtmlSelfContained: makeHtmlSelfContained,
    parseNotesList: parseNotesList,
    notesFromNotebook: notesFromNotebook,
    loadNotebookJson: loadNotebookJson,
    validateNotebook: validateNotebook,
    embeddedStateFromHtml: embeddedStateFromHtml,
    markdownToHtml: markdownToHtml,
    highlightPython: highlightPython,
    findNthOccurrence: findNthOccurrence,
    NOTES_META_KEY: NOTES_META_KEY,
    clampOpacity: clampOpacity,
    colorWithOpacity: colorWithOpacity,
    ensureNotebookCellIds: ensureNotebookCellIds,
    resolveNotesCellIds: resolveNotesCellIds,
    noteToJsonObj: noteToJsonObj,
    newRuntimeNoteId: newRuntimeNoteId,
    cellIdAtIndex: cellIdAtIndex,
    cellIndexById: cellIndexById,
    generateCellId: generateCellId,
    outputAnnotatableText: outputAnnotatableText,
  };

});

if (typeof require !== "undefined" && typeof module !== "undefined" && require.main === module) {
  (function () {
    "use strict";
    var fs = require("fs");
    var path = require("path");
    var api = module.exports;

    function usage() {
      process.stderr.write(
        "Usage: node ipynb-to-html.js notebook.ipynb [-o out.html] [--title T] [--notes notes.json]\n" +
          "       node ipynb-to-html.js --settings settings.json [-o out.html]\n" +
          "       node ipynb-to-html.js settings.json [-o out.html]\n" +
          "       [--readonly-notes] [--source-name NAME] [--export-notebook file.ipynb]\n" +
          "       [--export-source-name NAME] [--note-storage-key KEY]\n" +
          "       [--diff base.ipynb]\n" +
          "       [--diff-initial-mode full|filtered|additions|off]\n" +
          "       [--hide-tall-outputs | --no-hide-tall-outputs]\n" +
          "       [--compact-html | --no-compact-html]\n" +
          "Settings JSON: {\"notebook\":\"new.ipynb\",\"diff\":\"base.ipynb\",\"notes\":\"notes.json\"}\n"
      );
    }

    function requireValue(flag, argv, i) {
      if (i + 1 >= argv.length) throw new Error(flag + " requires a value");
      return argv[i + 1];
    }

    function parseArgs(argv) {
      var args = {
        notebook: null,
        settings: null,
        diff: null,
        output: null,
        title: null,
        notes: null,
        readonlyNotes: false,
        sourceName: null,
        exportNotebook: null,
        exportSourceName: null,
        noteStorageKey: null,
        diffInitialMode: null,
        hideTallOutputs: true,
        compactHtml: null,
      };
      var i = 0;
      while (i < argv.length) {
        var a = argv[i];
        if (a === "-o" || a === "--output") {
          args.output = requireValue(a, argv, i);
          i++;
        } else if (a === "--title") {
          args.title = requireValue(a, argv, i);
          i++;
        } else if (a === "--notes") {
          args.notes = requireValue(a, argv, i);
          i++;
        } else if (a === "--settings") {
          args.settings = requireValue(a, argv, i);
          i++;
        } else if (a === "--diff") {
          args.diff = requireValue(a, argv, i);
          i++;
        } else if (a === "--readonly-notes") {
          args.readonlyNotes = true;
        } else if (a === "--source-name") {
          args.sourceName = requireValue(a, argv, i);
          i++;
        } else if (a === "--export-notebook") {
          args.exportNotebook = requireValue(a, argv, i);
          i++;
        } else if (a === "--export-source-name") {
          args.exportSourceName = requireValue(a, argv, i);
          i++;
        } else if (a === "--note-storage-key") {
          args.noteStorageKey = requireValue(a, argv, i);
          i++;
        } else if (a === "--diff-initial-mode") {
          var mode = requireValue(a, argv, i);
          if (!/^(full|filtered|additions|off)$/.test(mode)) {
            throw new Error("--diff-initial-mode must be full, filtered, additions, or off");
          }
          args.diffInitialMode = mode;
          i++;
        } else if (a === "--hide-tall-outputs") {
          args.hideTallOutputs = true;
        } else if (a === "--no-hide-tall-outputs") {
          args.hideTallOutputs = false;
        } else if (a === "--compact-html") {
          args.compactHtml = true;
        } else if (a === "--no-compact-html") {
          args.compactHtml = false;
        } else if (a === "-h" || a === "--help") {
          usage();
          process.exit(0);
        } else if (a.charAt(0) === "-") {
          throw new Error("unknown option: " + a);
        } else if (args.notebook == null) {
          args.notebook = a;
        } else {
          throw new Error("unexpected argument: " + a);
        }
        i++;
      }
      // A JSON positional argument is a shorthand for --settings. A notebook
      // has always been required to use the .ipynb suffix, so this is
      // unambiguous with the original command form.
      if (!args.settings && args.notebook && /\.json$/i.test(args.notebook)) {
        args.settings = args.notebook;
        args.notebook = null;
      }
      if (!args.notebook && !args.settings) throw new Error("notebook path or --settings required");
      return args;
    }

    function loadSettings(value) {
      var source = String(value || "").trim();
      var label = "settings";
      var baseDir = process.cwd();
      var data;
      try {
        if (source.charAt(0) === "{") {
          data = JSON.parse(source);
        } else {
          if (!fs.existsSync(source)) throw new Error("Settings file not found: " + source);
          var st = fs.statSync(source);
          if (!st.isFile()) throw new Error("Settings path is not a file: " + source);
          label = source;
          baseDir = path.dirname(path.resolve(source));
          data = JSON.parse(fs.readFileSync(source, "utf8"));
        }
      } catch (e) {
        if (/^(Settings file not found|Settings path is not a file):/.test(e.message)) throw e;
        throw new Error("Invalid settings JSON in " + label + ": " + e.message);
      }
      if (!data || typeof data !== "object" || Array.isArray(data))
        throw new Error("Settings JSON must be an object");

      function settingPath(raw, name) {
        if (raw == null || raw === false) return null;
        if (raw === true && name === "notes") raw = "notes.json";
        if (typeof raw !== "string" || !raw.trim())
          throw new Error("settings." + name + " must be a non-empty path string");
        return path.isAbsolute(raw) ? raw : path.resolve(baseDir, raw);
      }

      var notesValue = data.notes;
      if (notesValue == null) notesValue = data.notesJson;
      if (notesValue == null) notesValue = data["notes.json"];
      return {
        notebook: settingPath(data.notebook, "notebook"),
        diff: settingPath(data.diff, "diff"),
        notes: settingPath(notesValue, "notes"),
        compactHtml: data.compactHtml == null ? null : data.compactHtml !== false,
      };
    }

    function loadNotesFile(p) {
      if (!fs.existsSync(p)) throw new Error("Notes file not found: " + p);
      var st = fs.statSync(p);
      if (!st.isFile()) throw new Error("Notes path is not a file: " + p);
      var data;
      try {
        data = JSON.parse(fs.readFileSync(p, "utf8"));
      } catch (e) {
        throw new Error("Invalid notes JSON: " + e.message);
      }
      return api.parseNotesList(data, p);
    }

    function loadNotebook(p) {
      if (!fs.existsSync(p)) throw new Error("File not found: " + p);
      var st = fs.statSync(p);
      if (!st.isFile()) throw new Error("Not a file: " + p);
      if (path.extname(p).toLowerCase() !== ".ipynb")
        throw new Error(
          "Expected a .ipynb file, got: " + (path.extname(p) || "(no suffix)")
        );
      return api.loadNotebookJson(fs.readFileSync(p, "utf8"));
    }

    var exitCode = 0;
    try {
      var args = parseArgs(process.argv.slice(2));
      if (args.settings != null) {
        var settings = loadSettings(args.settings);
        if (args.notebook == null) args.notebook = settings.notebook;
        if (args.diff == null) args.diff = settings.diff;
        if (args.notes == null) args.notes = settings.notes;
        if (args.compactHtml == null) args.compactHtml = settings.compactHtml;
      }
      if (!args.notebook) throw new Error("settings.notebook is required");
      var nbPath = args.notebook;
      var nb = loadNotebook(nbPath);
      var notes = args.notes != null ? loadNotesFile(args.notes) : [];
      var ext = path.extname(nbPath);
      var outPath;
      if (args.output != null) {
        outPath = args.output;
      } else {
        if (args.diff != null) {
          var diffStem = path.basename(args.diff, path.extname(args.diff));
          var notebookStem = path.basename(nbPath, ext);
          outPath = path.join(path.dirname(nbPath), diffStem + "__diff__" + notebookStem + ".html");
        } else {
          outPath = ext.toLowerCase() === ".ipynb"
            ? nbPath.slice(0, -ext.length) + ".html"
            : nbPath + ".html";
        }
      }
      var title =
        args.title != null
          ? args.title
          : path.basename(nbPath, path.extname(nbPath));
      var convertOptions = {
        title: title,
        sourceName: args.sourceName != null ? args.sourceName : path.basename(nbPath),
        notes: notes,
        allowNotes: !args.readonlyNotes,
        hideTallOutputs: args.hideTallOutputs,
        compactHtml: args.compactHtml !== false,
      };
      if (args.diff != null) {
        var base = loadNotebook(args.diff);
        var NotebookDiff = require("./notebook-diff.js");
        var baseName = path.basename(args.diff);
        var headName = path.basename(nbPath);
        var merged = NotebookDiff.mergeNotebooks(base, nb, {
          baseName: baseName,
          headName: headName,
        });
        var filtered = NotebookDiff.mergeNotebooks(base, nb, {
          baseName: baseName,
          headName: headName,
        });
        NotebookDiff.attachDiffVariant(merged.notebook, filtered.notebook, "filtered");
        convertOptions.title = args.title != null
          ? args.title
          : path.basename(args.diff, path.extname(args.diff)) + " → " + path.basename(nbPath, ext);
        convertOptions.sourceName = args.sourceName != null
          ? args.sourceName
          : baseName + " → " + headName;
        convertOptions.baseNotebook = base;
        convertOptions.baseSourceName = baseName;
        convertOptions.exportNotebook = nb;
        convertOptions.exportSourceName = args.exportSourceName || headName;
        convertOptions.noteStorageKey = args.noteStorageKey || headName;
        if (args.diffInitialMode == null) convertOptions.diffInitialMode = "filtered";
        nb = merged.notebook;
      }
      if (args.exportNotebook != null) {
        convertOptions.exportNotebook = loadNotebook(args.exportNotebook);
      }
      if (args.exportSourceName != null) convertOptions.exportSourceName = args.exportSourceName;
      if (args.noteStorageKey != null) convertOptions.noteStorageKey = args.noteStorageKey;
      if (args.diffInitialMode != null) convertOptions.diffInitialMode = args.diffInitialMode;
      var html = api.convertNotebookToHtml(nb, convertOptions);
      var dir = path.dirname(outPath);
      if (dir && dir !== ".") fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(outPath, html, "utf8");
      process.stdout.write(
        "Wrote " + outPath + " (" + notes.length + " notes)\n"
      );
    } catch (e) {
      process.stderr.write("error: " + e.message + "\n");
      exitCode = 1;
    }
    process.exit(exitCode);
  })();
}
