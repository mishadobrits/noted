/**
 * Notes and highlighting UI inlined into generated notebook HTML.
 * Edit this as normal JavaScript. The wrapper publishes the script text
 * and does not run it.
 *
 * blobToDataUrl, inlineCssAssetUrls, and makeHtmlSelfContained are duplicated
 * in ipynb-to-html.js so the landing page can inline KaTeX the same way a
 * downloaded notebook page does.
 */
(function (root, factory) {
  var source = "(" + factory.toString() + ")();" + "\n";
  if (typeof module === "object" && module.exports) module.exports = source;
  else root.NotebookViewerSource = source;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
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

  const state = window.__IPYNB_TO_HTML__;
  if (!state) return;
  function newRuntimeNoteId() {
    if (window.IpynbToHtml && typeof window.IpynbToHtml.newRuntimeNoteId === "function") {
      return window.IpynbToHtml.newRuntimeNoteId();
    }
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    return "noted-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
  }
  function runtimeNoteId(value) {
    return value != null && String(value).trim() ? String(value).trim() : newRuntimeNoteId();
  }
  function normalizeNotesHorizontalGap(value) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return 5.125;
    return Math.max(0.5, Math.min(8, Math.round(parsed * 8) / 8));
  }
  function normalizeNoteConnectorThickness(value) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return 0.140625;
    return Math.max(0.0625, Math.min(0.5, Math.round(parsed * 64) / 64));
  }
  state.notesHorizontalGap = normalizeNotesHorizontalGap(state.notesHorizontalGap);
  state.noteConnectorThickness = normalizeNoteConnectorThickness(state.noteConnectorThickness);
  state.noteFocusHighlighting = state.noteFocusHighlighting === true;
  state.autoColorNotes = state.autoColorNotes === true;
  state.showNoteCopyButtons = state.showNoteCopyButtons !== false;
  state.allowNoteAnchors = state.allowNoteAnchors !== false;
  state.baseNotebook = state.baseNotebook || null;
  state.baseSourceName = state.baseSourceName || null;
  if (document.documentElement.style && document.documentElement.style.setProperty) {
    document.documentElement.style.setProperty("--notes-horizontal-gap", state.notesHorizontalGap + "rem");
    document.documentElement.style.setProperty("--note-connector-thickness", state.noteConnectorThickness + "rem");
  }
  const notesLocked = state.allowNotes === false;
  if (notesLocked) document.body.setAttribute("data-allow-notes", "false");

  const PY_KEYWORDS = {
    False:1, None:1, True:1, and:1, as:1, assert:1, async:1, await:1, break:1,
    class:1, continue:1, def:1, del:1, elif:1, else:1, except:1, finally:1,
    for:1, from:1, global:1, if:1, import:1, in:1, is:1, lambda:1, nonlocal:1,
    not:1, or:1, pass:1, raise:1, return:1, try:1, while:1, with:1, yield:1
  };

  function notes() { return state.notes; }

  let selectedNoteId = null;
  let hoveredNoteId = null;

  function applySelectedNoteVisuals() {
    const activeNoteId = state.noteFocusHighlighting
      ? (hoveredNoteId != null ? hoveredNoteId : selectedNoteId)
      : null;
    document.body.classList.toggle("note-selection-active", activeNoteId != null);
    document.querySelectorAll(".note-connector-group.is-selected").forEach(function (el) {
      el.classList.remove("is-selected");
    });
    document.querySelectorAll(".between-cells-mark.is-selected").forEach(function (el) {
      el.classList.remove("is-selected");
    });
    document.querySelectorAll(".cell.note-range-selected").forEach(function (el) {
      el.classList.remove("note-range-selected");
      el.style.removeProperty("--selected-note-color");
    });
    if (activeNoteId == null) return;
    document.querySelectorAll('.note-connector-group[data-note="' + CSS.escape(String(activeNoteId)) + '"]').forEach(function (el) {
      el.classList.add("is-selected");
    });
    document.querySelectorAll('.between-cells-mark[data-note="' + CSS.escape(String(activeNoteId)) + '"]').forEach(function (el) {
      el.classList.add("is-selected");
    });
    const note = notes().find(function (item) { return String(item.note_id) === String(activeNoteId); });
    if (!note) {
      if (hoveredNoteId != null) hoveredNoteId = null;
      else selectedNoteId = null;
      document.body.classList.remove("note-selection-active");
      return;
    }
    const color = safeHexColor(note.color);
    const norm = normalizeNote(note, note.note_id);
    (norm.anchors || []).forEach(function (anchor) {
      const range = normalizedCellRange(anchor);
      if (!range) return;
      for (let index = range.start; index <= range.end; index++) {
        const cell = state.notebook.cells[index];
        if (!cell || cell.id == null) continue;
        const section = document.querySelector('section.cell[data-cell-id="' + CSS.escape(String(cell.id)) + '"]');
        if (!section) continue;
        section.classList.add("note-range-selected");
        section.style.setProperty("--selected-note-color", color);
      }
    });
  }

  function selectNote(noteId) {
    selectedNoteId = state.noteFocusHighlighting && noteId != null ? String(noteId) : null;
    applySelectedNoteVisuals();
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
    const source = Array.isArray(cell.source)
      ? cell.source.join("")
      : String(cell.source == null ? "" : cell.source);
    return cellIdHash(
      String(cell.cell_type || "") + "\0" + source + "\0" +
      String(index == null ? 0 : index) + "\0" + String(salt || 0)
    );
  }

  function ensureNotebookCellIds() {
    const cells = (state.notebook && state.notebook.cells) || [];
    const seen = Object.create(null);
    const reserved = Object.create(null);
    for (let i = 0; i < cells.length; i++) {
      const existing = cells[i] && typeof cells[i].id === "string" ? cells[i].id.trim() : "";
      if (existing) reserved[existing] = true;
    }
    for (let i = 0; i < cells.length; i++) {
      let id = cells[i] && typeof cells[i].id === "string" ? cells[i].id.trim() : "";
      if (!id || seen[id]) {
        let salt = 0;
        do { id = generateCellId(cells[i], i, salt++); } while (seen[id] || reserved[id]);
        cells[i].id = id;
      }
      seen[id] = true;
    }
  }

  function cellIndexById(cellId) {
    if (cellId == null || cellId === "") return -1;
    const cells = (state.notebook && state.notebook.cells) || [];
    const want = String(cellId);
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] && cells[i].id === want) return i;
    }
    return -1;
  }

  function cellIdAtIndex(index) {
    const cells = (state.notebook && state.notebook.cells) || [];
    const cell = cells[index];
    return cell && cell.id != null ? String(cell.id) : null;
  }

  function scrollToInitialCell() {
    const number = Math.trunc(Number(state.initialCellNumber));
    if (!(number >= 1)) return null;
    const rows = document.querySelectorAll("#cells-stack .cell-row");
    const target = rows[number - 1];
    if (!target) return null;
    const top = target.getBoundingClientRect().top + window.pageYOffset - 12;
    window.scrollTo(0, Math.max(0, top));
    return target;
  }

  const lifecycleStartedAt = performance.now();
  let resolveInitialViewReady;
  let resolveDocumentComplete;
  const lifecycle = {
    version: 1,
    initial: null,
    complete: null,
    initialViewReady: new Promise(function (resolve) { resolveInitialViewReady = resolve; }),
    documentComplete: new Promise(function (resolve) { resolveDocumentComplete = resolve; })
  };
  state.lifecycle = lifecycle;

  function readinessFrame(callback) {
    let called = false;
    let frame = 0;
    const timer = setTimeout(run, 100);
    function run() {
      if (called) return;
      called = true;
      clearTimeout(timer);
      if (frame && typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame);
      callback();
    }
    if (typeof requestAnimationFrame === "function") frame = requestAnimationFrame(run);
  }

  function readinessRows() {
    return Array.from(document.querySelectorAll("#cells-stack .cell-row"));
  }

  function readinessVisibleRows(rows, target) {
    const height = window.innerHeight || document.documentElement.clientHeight || 0;
    const visible = rows.filter(function (row) {
      const rect = row.getBoundingClientRect();
      return rect.bottom > 0 && rect.top < height;
    });
    if (target && visible.indexOf(target) < 0) visible.push(target);
    return visible;
  }

  function readinessImages(rows) {
    const images = [];
    rows.forEach(function (row) {
      row.querySelectorAll("img").forEach(function (image) { images.push(image); });
    });
    return images;
  }

  function waitForReadinessImages(images, timeoutMs) {
    const pending = images.map(function (image) {
      if (image.complete) return Promise.resolve();
      if (typeof image.decode === "function") {
        return image.decode().then(function () {}, function () {});
      }
      return new Promise(function (resolve) {
        image.addEventListener("load", resolve, { once: true });
        image.addEventListener("error", resolve, { once: true });
      });
    });
    if (!pending.length) return Promise.resolve(false);
    return Promise.race([
      Promise.all(pending).then(function () { return false; }),
      new Promise(function (resolve) { setTimeout(function () { resolve(true); }, timeoutMs); })
    ]);
  }

  function waitForVisibleFonts(rows, timeoutMs) {
    if (!document.fonts || typeof document.fonts.load !== "function" || typeof getComputedStyle !== "function") {
      return Promise.resolve(false);
    }
    const samples = Object.create(null);
    rows.forEach(function (row) {
      const nodes = [row].concat(Array.from(row.querySelectorAll(".md-rendered, pre, code, .output-row, .tex-math, .katex, .note-card")));
      nodes.forEach(function (node) {
        const text = String(node.textContent || "").trim();
        if (!text) return;
        const font = String(getComputedStyle(node).font || "").trim();
        if (!font) return;
        samples[font] = String(samples[font] || "") + text.slice(0, 64);
      });
    });
    const pending = Object.keys(samples).map(function (font) {
      return document.fonts.load(font, samples[font].slice(0, 128)).then(function () {}, function () {});
    });
    if (!pending.length) return Promise.resolve(false);
    return Promise.race([
      Promise.all(pending).then(function () { return false; }),
      new Promise(function (resolve) { setTimeout(function () { resolve(true); }, timeoutMs); })
    ]);
  }

  function waitForStableVisibleLayout(rows, timeoutMs) {
    return new Promise(function (resolve) {
      let previous = "";
      let stableFrames = 0;
      const started = performance.now();
      function sample() {
        const signature = rows.map(function (row) {
          if (!row.isConnected) return "removed";
          const rect = row.getBoundingClientRect();
          return [rect.top, rect.width, rect.height].map(function (value) {
            return Math.round(value * 10) / 10;
          }).join(":");
        }).join("|");
        stableFrames = signature === previous ? stableFrames + 1 : 0;
        previous = signature;
        if (stableFrames >= 2 || performance.now() - started >= timeoutMs) {
          resolve(performance.now() - started >= timeoutMs);
          return;
        }
        readinessFrame(sample);
      }
      readinessFrame(sample);
    });
  }

  let stopInitialLayoutPin = null;
  let noteGeometryRefreshPromise = null;
  let noteGeometryObserver = null;
  let noteGeometrySizes = new WeakMap();

  function refreshNoteGeometry() {
    if (noteGeometryRefreshPromise) return noteGeometryRefreshPromise;
    noteGeometryRefreshPromise = new Promise(function (resolve, reject) {
      readinessFrame(function () {
        try {
          // Output collapsing can change a row's height, so settle it before
          // measuring between-cell bars, note cards, and their connectors.
          syncTallOutputs();
          placeBetweenCellMarkers();
          layoutNoteCards();
          resolve();
        } catch (error) {
          reject(error);
        } finally {
          noteGeometryRefreshPromise = null;
        }
      });
    });
    return noteGeometryRefreshPromise;
  }

  function observeNoteGeometry() {
    if (noteGeometryObserver) noteGeometryObserver.disconnect();
    noteGeometryObserver = null;
    noteGeometrySizes = new WeakMap();
    if (typeof ResizeObserver !== "function") return;
    const rows = readinessRows();
    noteGeometryObserver = new ResizeObserver(function (entries) {
      let changed = false;
      entries.forEach(function (entry) {
        const rect = entry.contentRect || entry.target.getBoundingClientRect();
        const next = [Math.round(rect.width * 10) / 10, Math.round(rect.height * 10) / 10];
        const previous = noteGeometrySizes.get(entry.target);
        noteGeometrySizes.set(entry.target, next);
        // The first delivery is also useful: it runs after the browser's
        // initial layout and catches a reflow that happened before observing.
        if (!previous || previous[0] !== next[0] || previous[1] !== next[1]) changed = true;
      });
      if (changed) refreshNoteGeometry();
    });
    rows.forEach(function (row) { noteGeometryObserver.observe(row); });
  }

  function pinInitialTarget(target, rowsBeforeTarget) {
    if (!target || !rowsBeforeTarget.length || typeof ResizeObserver !== "function") return;
    const targetTop = target.getBoundingClientRect().top;
    let stopped = false;
    let timeout = 0;
    const observer = new ResizeObserver(function () {
      if (stopped || !target.isConnected) return;
      const delta = target.getBoundingClientRect().top - targetTop;
      if (Math.abs(delta) >= 0.5) window.scrollBy(0, delta);
    });
    rowsBeforeTarget.forEach(function (row) { observer.observe(row); });
    function stop() {
      if (stopped) return;
      stopped = true;
      observer.disconnect();
      if (timeout) clearTimeout(timeout);
      if (stopInitialLayoutPin === stop) stopInitialLayoutPin = null;
    }
    timeout = setTimeout(stop, 15000);
    stopInitialLayoutPin = stop;
  }

  function releaseInitialLayoutPin() {
    if (stopInitialLayoutPin) stopInitialLayoutPin();
  }

  ["wheel", "touchstart", "pointerdown", "mousedown", "keydown"].forEach(function (eventName) {
    window.addEventListener(eventName, releaseInitialLayoutPin, { passive: eventName !== "keydown" });
  });

  function settleLifecycle(name, detail) {
    if (name === "initial") {
      if (lifecycle.initial) return;
      lifecycle.initial = detail;
      resolveInitialViewReady(detail);
      window.dispatchEvent(new CustomEvent("noted:initial-view-ready", { detail: detail }));
      return;
    }
    if (lifecycle.complete) return;
    lifecycle.complete = detail;
    resolveDocumentComplete(detail);
    window.dispatchEvent(new CustomEvent("noted:document-complete", { detail: detail }));
  }

  function startDocumentCompletion() {
    const loaded = document.readyState === "complete"
      ? Promise.resolve()
      : new Promise(function (resolve) { window.addEventListener("load", resolve, { once: true }); });
    loaded.then(function () {
      const rows = readinessRows();
      const images = readinessImages(rows);
      const imageStarted = performance.now();
      return waitForReadinessImages(images, 30000).then(function (timedOut) {
        const fontStarted = performance.now();
        const fonts = document.fonts && document.fonts.ready
          ? Promise.resolve(document.fonts.ready).then(function () {}, function () {})
          : Promise.resolve();
        return fonts.then(function () {
          refreshNoteGeometry();
          readinessFrame(function () {
            settleLifecycle("complete", {
              version: 1,
              totalMs: performance.now() - lifecycleStartedAt,
              imagesMs: fontStarted - imageStarted,
              fontsMs: performance.now() - fontStarted,
              imageCount: images.length,
              timedOut: timedOut
            });
          });
        });
      });
    }).catch(function (error) {
      settleLifecycle("complete", {
        version: 1,
        totalMs: performance.now() - lifecycleStartedAt,
        error: error && error.message ? error.message : String(error)
      });
    });
  }

  function startInitialViewReadiness() {
    const rows = readinessRows();
    const requested = Math.trunc(Number(state.initialCellNumber));
    const target = requested >= 1 ? rows[requested - 1] : null;
    if (target) {
      scrollToInitialCell();
      pinInitialTarget(target, rows.slice(0, requested - 1));
    }
    const visible = readinessVisibleRows(rows, target);
    const images = readinessImages(visible);
    images.forEach(function (image) {
      image.loading = "eager";
      if ("fetchPriority" in image) image.fetchPriority = "high";
    });
    const imageStarted = performance.now();
    let imageTimedOut = false;
    let fontTimedOut = false;
    let imagesMs = 0;
    let fontsMs = 0;
    const imagesReady = waitForReadinessImages(images, 10000).then(function (timedOut) {
      imageTimedOut = timedOut;
      imagesMs = performance.now() - imageStarted;
    });
    const fontStarted = performance.now();
    const fontsReady = waitForVisibleFonts(visible, 10000).then(function (timedOut) {
      fontTimedOut = timedOut;
      fontsMs = performance.now() - fontStarted;
    });
    Promise.all([imagesReady, fontsReady]).then(function () {
      const stableStarted = performance.now();
      return waitForStableVisibleLayout(visible, 10000).then(function (layoutTimedOut) {
        refreshNoteGeometry();
        readinessFrame(function () {
          settleLifecycle("initial", {
            version: 1,
            requestedCellNumber: requested >= 1 ? requested : null,
            visibleCellNumbers: visible.map(function (row) { return rows.indexOf(row) + 1; }),
            totalMs: performance.now() - lifecycleStartedAt,
            imagesMs: imagesMs,
            fontsMs: fontsMs,
            stableLayoutMs: performance.now() - stableStarted,
            visibleImageCount: images.length,
            totalImageCount: readinessImages(rows).length,
            timedOut: imageTimedOut || fontTimedOut || layoutTimedOut
          });
        });
      });
    }).catch(function (error) {
      settleLifecycle("initial", {
        version: 1,
        requestedCellNumber: requested >= 1 ? requested : null,
        totalMs: performance.now() - lifecycleStartedAt,
        error: error && error.message ? error.message : String(error)
      });
    });
  }

  function resolveLegacyCellOnAnchor(a) {
    if (!a || a.target === "note") return a;
    if (a.target === "cell_range") {
      if (a.start_cell_id != null) a.start_cell_id = String(a.start_cell_id);
      if (a.end_cell_id != null) a.end_cell_id = String(a.end_cell_id);
      return a;
    }
    if (a.cell_id != null && String(a.cell_id) !== "") {
      a.cell_id = String(a.cell_id);
      delete a.cell;
      delete a.legacy_cell;
      return a;
    }
    const legacy = a.legacy_cell != null ? a.legacy_cell : a.cell;
    if (legacy != null) {
      const idx = Number(legacy);
      if (Number.isFinite(idx) && Math.floor(idx) === idx && idx >= 0) {
        const cid = cellIdAtIndex(idx);
        if (cid) {
          a.cell_id = cid;
          delete a.cell;
          delete a.legacy_cell;
        }
      }
    }
    return a;
  }

  function resolveNotesCellIds(noteList) {
    ensureNotebookCellIds();
    (noteList || notes()).forEach(function (n) {
      const anchors = n.anchors || [];
      anchors.forEach(function (anchor) {
        resolveLegacyCellOnAnchor(anchor);
        normalizeAnchorToNewNotebook(anchor);
      });
      if (n.cell_id == null && n.cell != null) {
        resolveLegacyCellOnAnchor(n);
      }
    });
  }

  function pickCellId(obj) {
    if (!obj) return null;
    if (obj.cell_id != null && String(obj.cell_id) !== "") return String(obj.cell_id);
    if (obj.cell != null && typeof obj.cell === "string" && obj.cell !== "" && !/^\d+$/.test(obj.cell)) {
      return String(obj.cell);
    }
    if (obj.cell != null && Number.isFinite(Number(obj.cell))) {
      return cellIdAtIndex(Number(obj.cell));
    }
    if (obj.legacy_cell != null) return cellIdAtIndex(Number(obj.legacy_cell));
    return null;
  }

  function normalizeWhitespaceGapAnchor(anchor) {
    if (!anchor || anchor.target !== "cell" || !Array.isArray(anchor.range) || anchor.range.length !== 2) {
      return anchor;
    }
    const cellId = pickCellId(anchor);
    if (cellId == null) return anchor;
    const source = studentSourceForCell(cellId);
    const start = Math.max(0, Math.min(source.length, Number(anchor.range[0]) || 0));
    const end = Math.max(start, Math.min(source.length, Number(anchor.range[1]) || 0));
    const selected = source.slice(start, end);
    if (!selected || selected.indexOf("\n") < 0 || /\S/.test(selected)) return anchor;
    const middle = (start + end - 1) / 2;
    let newline = -1;
    let distance = Infinity;
    for (let index = start; index < end; index++) {
      if (source.charAt(index) !== "\n") continue;
      const candidateDistance = Math.abs(index - middle);
      if (candidateDistance < distance) {
        newline = index;
        distance = candidateDistance;
      }
    }
    if (newline < 0) return anchor;
    const line = source.slice(0, newline).split("\n").length - 1;
    return {
      target: "between_lines",
      cell_id: String(cellId),
      substring: "",
      occurrence: 0,
      range: null,
      line_range: [line, line + 1],
      after_line: line,
      side: "below"
    };
  }

  function normalizeNote(item, noteId) {
    const opacity = noteOpacity(item);
    let anchors = item.anchors;
    if (!Array.isArray(anchors) || !anchors.length) {
      const target = item.target || "cell";
      const a = {
        target: target,
        substring: item.substring || "",
        occurrence: item.occurrence || 0,
        range: Array.isArray(item.range) ? item.range.slice(0, 2) : null,
        line_range: Array.isArray(item.line_range) ? item.line_range.slice(0, 2) : null
      };
      if (target === "note") a.parent_note_id = item.parent_note_id;
      else if (target === "output") {
        a.cell_id = pickCellId(item);
        if (a.cell_id == null && item.cell != null && typeof item.cell === "number") a.legacy_cell = item.cell;
        a.output_index = item.output_index != null ? item.output_index : 0;
      } else if (target === "between_lines") {
        a.cell_id = pickCellId(item);
        if (a.cell_id == null && item.cell != null && typeof item.cell === "number") a.legacy_cell = item.cell;
        if (item.side === "above" || item.side === "below") a.side = item.side;
        else if (item.position === "above" || item.position === "below") a.side = item.position;
        if (Array.isArray(a.line_range)) a.after_line = a.side === "above" ? a.line_range[0] - 1 : a.line_range[1] - 1;
        else a.after_line = item.after_line != null ? item.after_line : 0;
      } else if (target === "cell_range") {
        a.start_cell_id = item.start_cell_id != null ? String(item.start_cell_id) : "";
        a.end_cell_id = item.end_cell_id != null ? String(item.end_cell_id) : "";
      } else if (target === "between_cells") {
        a.cell_id = pickCellId(item);
        if (a.cell_id == null && item.cell != null && typeof item.cell === "number") a.legacy_cell = item.cell;
        if (item.side === "above" || item.side === "below") a.side = item.side;
        else if (item.position === "above" || item.position === "below") a.side = item.position;
        else a.side = "below";
        if (item.line != null && item.line !== "") {
          const keptLine = Number(item.line);
          if (Number.isFinite(keptLine)) a.line = Math.max(0, keptLine | 0);
        }
      } else {
        a.cell_id = pickCellId(item);
        if (a.cell_id == null && item.cell != null && typeof item.cell === "number") a.legacy_cell = item.cell;
      }
      anchors = [a];
    } else {
      anchors = anchors.map(function (a) {
        const o = {
          target: a.target || "cell",
          substring: a.substring || "",
          occurrence: a.occurrence || 0,
          range: Array.isArray(a.range) ? a.range.slice(0, 2) : null,
          line_range: Array.isArray(a.line_range) ? a.line_range.slice(0, 2) : null
        };
        if (o.target === "note") o.parent_note_id = a.parent_note_id;
        else if (o.target === "output") {
          o.cell_id = pickCellId(a);
          if (o.cell_id == null && a.cell != null && typeof a.cell === "number") o.legacy_cell = a.cell;
          o.output_index = a.output_index != null ? a.output_index : 0;
        } else if (o.target === "between_lines") {
          o.cell_id = pickCellId(a);
          if (o.cell_id == null && a.cell != null && typeof a.cell === "number") o.legacy_cell = a.cell;
          if (a.side === "above" || a.side === "below") o.side = a.side;
          else if (a.position === "above" || a.position === "below") o.side = a.position;
          if (Array.isArray(o.line_range)) o.after_line = o.side === "above" ? o.line_range[0] - 1 : o.line_range[1] - 1;
          else o.after_line = a.after_line != null ? a.after_line : 0;
        } else if (o.target === "cell_range") {
          o.start_cell_id = a.start_cell_id != null ? String(a.start_cell_id) : "";
          o.end_cell_id = a.end_cell_id != null ? String(a.end_cell_id) : "";
        } else if (o.target === "between_cells") {
          o.cell_id = pickCellId(a);
          if (o.cell_id == null && a.cell != null && typeof a.cell === "number") o.legacy_cell = a.cell;
          if (a.side === "above" || a.side === "below") o.side = a.side;
          else if (a.position === "above" || a.position === "below") o.side = a.position;
          else o.side = "below";
          if (a.line != null && a.line !== "") {
            const keptLine = Number(a.line);
            if (Number.isFinite(keptLine)) o.line = Math.max(0, keptLine | 0);
          }
        } else {
          o.cell_id = pickCellId(a);
          if (o.cell_id == null && a.cell != null && typeof a.cell === "number") o.legacy_cell = a.cell;
        }
        return o;
      });
    }
    anchors.forEach(resolveLegacyCellOnAnchor);
    anchors = anchors.map(normalizeWhitespaceGapAnchor);
    const primary = anchors[0] || {};
    let header = item.header;
    if (header == null) header = "";
    else if (typeof header !== "string") header = String(header);
    return {
      note_id: noteId != null ? noteId : item.note_id,
      runtime_note_id: runtimeNoteId(item.runtime_note_id),
      kind: item.kind === "individual" ? "individual" : null,
      individual_comment_id: item.individual_comment_id == null ? null : String(item.individual_comment_id),
      confidence: item.confidence != null && Number.isFinite(Number(item.confidence)) ? Number(item.confidence) : null,
      color: item.color,
      color_mode: item.color_mode === "manual" ? "manual" : (item.color_mode === "auto" ? "auto" : null),
      opacity: opacity,
      header: header,
      comment: item.comment || "",
      anchors: anchors,
      substring: primary.substring || "",
      occurrence: primary.occurrence || 0,
      target: primary.target || "cell",
      cell_id: primary.cell_id != null ? primary.cell_id : (primary.target === "cell_range" ? primary.start_cell_id : null),
      output_index: primary.output_index,
      parent_note_id: primary.parent_note_id,
      after_line: primary.after_line,
      side: primary.side
    };
  }

  function primaryAnchor(n) {
    if (n.anchors && n.anchors.length) return n.anchors[0];
    return {
      target: n.target || "cell",
      substring: n.substring,
      occurrence: n.occurrence || 0,
      cell_id: n.cell_id != null ? n.cell_id : pickCellId(n),
      output_index: n.output_index,
      parent_note_id: n.parent_note_id,
      after_line: n.after_line,
      side: n.side
    };
  }

  function noteLabel(n) {
    const hdr = (n.header && String(n.header).trim()) || "";
    const c = (n.comment && String(n.comment).trim()) || "";
    const sub = primaryAnchor(n).substring || "";
    const labelSrc = hdr || c;
    const head = labelSrc
      ? labelSrc.replace(/\s+/g, " ").slice(0, 48)
      : ("“" + sub.replace(/\s+/g, " ").slice(0, 40) + "”");
    const long = labelSrc.length > 48 || (!labelSrc && sub.length > 40);
    return "#" + n.note_id + " · " + head + (long ? "…" : "");
  }

  let focusAnchorIndex = 0;

  function anchorKindLabel(a) {
    if (!a) return "cell";
    if (a.target === "note") return "nested under #" + (a.parent_note_id != null ? a.parent_note_id : "?");
    if (a.target === "output") {
      return "output cell_id " + (a.cell_id || "?") + "[" + (a.output_index || 0) + "]";
    }
    if (a.target === "between_lines") {
      const side = a.side === "above" ? "above" : (a.side === "below" ? "below" : "gap");
      return (side === "above" ? "above this line" : side === "below" ? "below this line" : "between lines " + side) + " · after L" + (a.after_line != null ? a.after_line : "?") +
        " (cell_id " + (a.cell_id || "?") + ")";
    }
    if (a.target === "between_cells") {
      const side = a.side === "above" ? "above this cell" : "below this cell";
      return "between cells " + side + " (cell_id " + (a.cell_id || "?") + ")";
    }
    if (a.target === "cell_range") {
      return "cell range " + (a.start_cell_id || "?") + " → " + (a.end_cell_id || "?");
    }
    return "cell_id " + (a.cell_id || "?");
  }

  function truncatePreview(s, n) {
    const t = String(s || "").replace(/\s+/g, " ");
    return t.length > n ? t.slice(0, n) + "…" : t;
  }

  function findNth(source, substring, occurrence) {
    let start = 0, found = 0;
    while (true) {
      const idx = source.indexOf(substring, start);
      if (idx < 0) return -1;
      if (found === occurrence) return idx;
      found++;
      start = idx + substring.length;
    }
  }

  function cellSource(cellId) {
    const idx = cellIndexById(cellId);
    if (idx < 0) return "";
    const cell = state.notebook.cells[idx];
    if (!cell) return "";
    const s = cell.source;
    return Array.isArray(s) ? s.join("") : String(s || "");
  }

  function cellType(cellId) {
    const idx = cellIndexById(cellId);
    if (idx < 0) return "";
    const cell = state.notebook.cells[idx];
    return (cell && cell.cell_type) || "";
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function safeHexColor(color) {
    if (typeof HtmlSanitize !== "undefined" && HtmlSanitize && typeof HtmlSanitize.safeHexColor === "function")
      return HtmlSanitize.safeHexColor(color);
    var c = String(color || "").replace(/^\s+|\s+$/g, "");
    return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(c) ? c : "#ffe566";
  }

  function sanitizeNotebookHtml(html) {
    if (typeof HtmlSanitize !== "undefined" && HtmlSanitize && typeof HtmlSanitize.sanitizeHtml === "function")
      return HtmlSanitize.sanitizeHtml(html);
    return "";
  }

  function noteOpacity(n) {
    const v = (n && n.opacity != null) ? Number(n.opacity)
      : ((n && n.alpha != null) ? Number(n.alpha) : 1);
    if (!(v >= 0 && v <= 1)) return 1;
    return v;
  }

  function highlightBg(note) {
    const opacity = noteOpacity(note);
    const c = safeHexColor(note && note.color);
    const m = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.exec(c);
    if (m) {
      let h = m[1];
      let r, g, b, op = opacity;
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
        op = Math.max(0, Math.min(1, (parseInt(h.slice(6, 8), 16) / 255) * opacity));
      }
      if (Math.abs(op - 1) < 1e-9) {
        return "#" + [r, g, b].map(function (x) {
          return ("0" + x.toString(16)).slice(-2);
        }).join("");
      }
      return "rgba(" + r + ", " + g + ", " + b + ", " + op + ")";
    }
    return "#ffe566";
  }


  function scrubLegacyCellKeys(value) {
    if (Array.isArray(value)) {
      value.forEach(scrubLegacyCellKeys);
      return value;
    }
    if (!value || typeof value !== "object") return value;
    if (Object.prototype.hasOwnProperty.call(value, "cell") && typeof value.cell === "number") {
      delete value.cell;
    }
    if (Object.prototype.hasOwnProperty.call(value, "legacy_cell")) {
      delete value.legacy_cell;
    }
    Object.keys(value).forEach(function (k) {
      scrubLegacyCellKeys(value[k]);
    });
    return value;
  }

  function replaceNoteInPlace(n, next) {
    if (!n || !next) return next;
    Object.keys(n).forEach(function (k) { delete n[k]; });
    Object.keys(next).forEach(function (k) { n[k] = next[k]; });
    delete n.cell;
    delete n.legacy_cell;
    return n;
  }

  function anchorTextForRange(a) {
    if (a.target === "cell_range") return "";
    if (a.target === "note") { const p = notes().find(function (n) { return n.note_id === a.parent_note_id; }); return p ? String(p.comment || "") : ""; }
    if (a.target === "output") return outputText(a.cell_id, a.output_index || 0);
    return studentSourceForCell(a.cell_id);
  }

  function anchorToExportObj(a) {
    resolveLegacyCellOnAnchor(a);
    const x = { target: a.target || "cell" };
    if (x.target === "cell_range") {
      x.start_cell_id = String(a.start_cell_id || "");
      x.end_cell_id = String(a.end_cell_id || "");
      return scrubLegacyCellKeys(x);
    }
    if (a.cell_id != null && String(a.cell_id) !== "") x.cell_id = String(a.cell_id);
    if (x.target === "between_cells") {
      x.side = a.side === "above" ? "above" : "below";
      if (a.line != null && a.line !== "") x.line = Math.max(0, Number(a.line) | 0);
      return scrubLegacyCellKeys(x);
    }
    if (x.target === "between_lines") {
      const selected = Array.isArray(a.line_range) ? a.line_range[0] : ((Number(a.after_line) || 0) + (a.side === "above" ? 1 : 0));
      x.line_range = [Math.max(0, selected), Math.max(0, selected) + 1];
      if (a.side === "above" || a.side === "below") x.side = a.side;
      return scrubLegacyCellKeys(x);
    }
    const text = anchorTextForRange(a);
    let range = Array.isArray(a.range) ? a.range.slice(0, 2) : null;
    if (!range && a.substring) { const start = findNth(text, a.substring, a.occurrence || 0); if (start >= 0) range = [start, start + a.substring.length]; }
    if (range) x.range = [range[0] | 0, range[1] | 0];
    else { x.substring = a.substring || ""; x.occurrence = a.occurrence || 0; }
    if (x.target === "note") x.parent_note_id = a.parent_note_id;
    if (x.target === "output") x.output_index = a.output_index != null ? a.output_index : 0;
    return scrubLegacyCellKeys(x);
  }

  function noteToExportObj(n) {
    const norm = normalizeNote(n, n.note_id);
    resolveNotesCellIds([norm]);
    // Note-level only: color/opacity/header/comment (+ anchors).
    // No top-level mirrors of primary-anchor position fields.
    const o = {
      color: norm.color,
      opacity: noteOpacity(norm),
      anchors: (norm.anchors || []).map(anchorToExportObj)
    };
    if (norm.color_mode === "auto" || norm.color_mode === "manual") o.color_mode = norm.color_mode;
    if (norm.header && String(norm.header).trim()) o.header = String(norm.header);
    if (norm.comment) o.comment = norm.comment;
    return scrubLegacyCellKeys(o);
  }

  const NOTE_CLIPBOARD_FORMAT = "noted-note";
  const NOTE_CLIPBOARD_VERSION = 1;

  function clipboardCellSignature(cell) {
    if (!cell) return "";
    const source = Array.isArray(cell.source) ? cell.source.join("") : String(cell.source || "");
    const input = String(cell.cell_type || "") + "\0" + source;
    let hash = 2166136261;
    for (let i = 0; i < input.length; i++) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
  }

  function clipboardCellLocator(cellId) {
    const cells = (notebookForExport() && notebookForExport().cells) || [];
    const wanted = String(cellId == null ? "" : cellId);
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] && String(cells[i].id) === wanted) {
        return { index: i, signature: clipboardCellSignature(cells[i]) };
      }
    }
    return null;
  }

  function addClipboardAnchorLocators(anchor) {
    if (!anchor || anchor.target === "note") return anchor;
    if (anchor.target === "cell_range") {
      anchor._clipboard_start_cell = clipboardCellLocator(anchor.start_cell_id);
      anchor._clipboard_end_cell = clipboardCellLocator(anchor.end_cell_id);
    } else {
      anchor._clipboard_cell = clipboardCellLocator(anchor.cell_id);
    }
    return anchor;
  }

  function resolveClipboardCellId(cellId, locator) {
    if (cellId != null && cellId !== "" &&
        (cellIndexById(cellId) >= 0 || exportCellById(cellId))) return String(cellId);
    if (!locator || !Number.isInteger(locator.index) || typeof locator.signature !== "string") return cellId;
    const cells = (notebookForExport() && notebookForExport().cells) || [];
    const indexed = cells[locator.index];
    if (indexed && clipboardCellSignature(indexed) === locator.signature) return String(indexed.id);
    const matches = cells.filter(function (cell) { return clipboardCellSignature(cell) === locator.signature; });
    return matches.length === 1 ? String(matches[0].id) : cellId;
  }

  function restoreClipboardAnchorLocations(note) {
    const copy = JSON.parse(JSON.stringify(note || {}));
    (copy.anchors || []).forEach(function (anchor) {
      if (!anchor || anchor.target === "note") return;
      if (anchor.target === "cell_range") {
        anchor.start_cell_id = resolveClipboardCellId(anchor.start_cell_id, anchor._clipboard_start_cell);
        anchor.end_cell_id = resolveClipboardCellId(anchor.end_cell_id, anchor._clipboard_end_cell);
        delete anchor._clipboard_start_cell;
        delete anchor._clipboard_end_cell;
      } else {
        anchor.cell_id = resolveClipboardCellId(anchor.cell_id, anchor._clipboard_cell);
        delete anchor._clipboard_cell;
      }
    });
    return copy;
  }

  function clipboardAnchorIsPasteable(anchor) {
    if (!anchor) return false;
    if (anchor.target === "note") {
      if (!state.allowNoteAnchors) return false;
      return notes().some(function (note) { return String(note.note_id) === String(anchor.parent_note_id); });
    }
    if (anchor.target === "cell_range") {
      return cellIndexById(anchor.start_cell_id) >= 0 && cellIndexById(anchor.end_cell_id) >= 0;
    }
    return cellIndexById(anchor.cell_id) >= 0;
  }

  function noteClipboardPayload(n, includeAnchors) {
    const note = noteToExportObj(n);
    if (!includeAnchors) delete note.anchors;
    else (note.anchors || []).forEach(addClipboardAnchorLocators);
    return {
      format: NOTE_CLIPBOARD_FORMAT,
      version: NOTE_CLIPBOARD_VERSION,
      anchors_included: !!includeAnchors,
      note: note
    };
  }

  function serializeNoteClipboard(n, includeAnchors) {
    return JSON.stringify(noteClipboardPayload(n, includeAnchors), null, 2);
  }

  function parseNoteClipboardText(text) {
    let payload;
    try { payload = JSON.parse(String(text || "").trim()); }
    catch (_error) { return null; }
    if (!payload || payload.format !== NOTE_CLIPBOARD_FORMAT || payload.version !== NOTE_CLIPBOARD_VERSION ||
        !payload.note || typeof payload.note !== "object" || Array.isArray(payload.note)) return null;
    const note = payload.note;
    if (note.header != null && typeof note.header !== "string") return null;
    if (note.comment != null && typeof note.comment !== "string") return null;
    if (note.color != null && typeof note.color !== "string") return null;
    if (note.opacity != null && !Number.isFinite(Number(note.opacity))) return null;
    if (note.anchors != null && !Array.isArray(note.anchors)) return null;
    return {
      anchorsIncluded: payload.anchors_included === true && Array.isArray(note.anchors),
      note: note
    };
  }

  function notesForExport() {
    resolveNotesCellIds(notes());
    // Replace in-memory notes so stale numeric `cell` cannot linger after Object.assign upgrades
    state.notes = notes().map(function (n, i) {
      const next = normalizeNote(n, n.note_id != null ? n.note_id : i);
      resolveNotesCellIds([next]);
      delete next.cell;
      delete next.legacy_cell;
      (next.anchors || []).forEach(function (a) {
        delete a.cell;
        delete a.legacy_cell;
      });
      return next;
    });
    return scrubLegacyCellKeys(notes().map(noteToExportObj));
  }

  function downloadBlob(filename, text, mime) {
    const blob = new Blob([text], { type: mime || "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 0);
  }

  function downloadNotesJson() {
    const exported = notesForExport();
    const MIRROR = {
      cell: 1, cell_id: 1, legacy_cell: 1, substring: 1, occurrence: 1,
      target: 1, after_line: 1, side: 1, output_index: 1, parent_note_id: 1,
      position: 1
    };
    exported.forEach(function (note) {
      scrubLegacyCellKeys(note);
      Object.keys(MIRROR).forEach(function (k) { delete note[k]; });
    });
    downloadBlob("notes.json", JSON.stringify(exported, null, 2), "application/json");
  }

  function joinText(v) {
    if (Array.isArray(v)) return v.join("");
    return v == null ? "" : String(v);
  }

  function stripAnsi(s) {
    return String(s).replace(/\u001b\[[0-9;]*m/g, "");
  }

  function stripHtmlTags(s) {
    return String(s).replace(/<[^>]+>/g, "");
  }

  function htmlVisibleText(html) {
    if (typeof HtmlSanitize !== "undefined" && HtmlSanitize && typeof HtmlSanitize.visibleHtmlText === "function")
      return HtmlSanitize.visibleHtmlText(html);
    return stripHtmlTags(html);
  }

  function outputText(cellId, outputIndex) {
    const idx = cellIndexById(cellId);
    if (idx < 0) return "";
    const cell = state.notebook.cells[idx];
    if (!cell || !cell.outputs || !cell.outputs[outputIndex]) return "";
    const output = cell.outputs[outputIndex];
    const otype = output.output_type || "";
    if (otype === "stream") return joinText(output.text);
    if (otype === "error") {
      const tb = output.traceback || [];
      if (tb.length) return tb.map(stripAnsi).join("\n");
      return (output.ename || "Error") + ": " + (output.evalue || "");
    }
    if (otype === "execute_result" || otype === "display_data") {
      const data = output.data || {};
      if (data["text/html"] != null) return htmlVisibleText(joinText(data["text/html"]));
      if (data["text/plain"] != null) return joinText(data["text/plain"]);
      return "";
    }
    return "";
  }

  function outputRawHtml(cellId, outputIndex) {
    const idx = cellIndexById(cellId);
    if (idx < 0) return "";
    const cell = state.notebook.cells[idx];
    if (!cell || !cell.outputs || !cell.outputs[outputIndex]) return "";
    const data = (cell.outputs[outputIndex].data || {});
    return data["text/html"] != null ? joinText(data["text/html"]) : "";
  }

  function stripStoredNotes(nb) {
    if (!nb || !nb.metadata || !nb.metadata.ipynb_to_html) return nb;
    delete nb.metadata.ipynb_to_html.notes;
    return nb;
  }

  function downloadIpynb(side) {
    const useBase = side === "base" && state.baseNotebook;
    const sourceNotebook = useBase ? state.baseNotebook : notebookForExport();
    const nb = JSON.parse(JSON.stringify(sourceNotebook));
    stripStoredNotes(nb);
    const exportName = useBase
      ? (state.baseSourceName || "base.ipynb")
      : (state.exportSourceName || state.sourceName || "notebook.ipynb");
    const name = /\.ipynb$/i.test(exportName) ? exportName : exportName.replace(/\.html$/i, "") + ".ipynb";
    downloadBlob(name, JSON.stringify(nb, null, 1), "application/x-ipynb+json");
  }

  function buildBootstrapPayload(exportSettings) {
    exportSettings = exportSettings || {};
    notesForExport();
    const nb = JSON.parse(JSON.stringify(state.notebook));
    stripStoredNotes(nb);
    const baseNotebook = state.baseNotebook
      ? JSON.parse(JSON.stringify(state.baseNotebook))
      : null;
    if (baseNotebook) stripStoredNotes(baseNotebook);
    const exportNotebook = JSON.parse(JSON.stringify(notebookForExport()));
    stripStoredNotes(exportNotebook);
    const notesState = notes().map(function (n, i) {
      const id = n.note_id != null ? n.note_id : i;
      const exported = Object.assign({}, normalizeNote(n, id), { note_id: id });
      delete exported.runtime_note_id;
      return exported;
    });
    const diffMode = document.body.getAttribute("data-diff-mode") || state.diffInitialMode || "filtered";
    return {
      notebook: nb,
      baseNotebook: baseNotebook,
      baseSourceName: state.baseSourceName,
      exportNotebook: exportNotebook,
      exportSourceName: state.exportSourceName,
      noteStorageKey: state.noteStorageKey,
      notes: notesState,
      allowNotes: exportSettings.allowNotes == null ? !notesLocked : exportSettings.allowNotes !== false,
      allowNoteAnchors: exportSettings.allowNoteAnchors == null
        ? state.allowNoteAnchors !== false
        : exportSettings.allowNoteAnchors !== false,
      sourceName: state.sourceName,
      diffHasFilteredVariant: state.diffHasFilteredVariant,
      diffInitialMode: diffMode,
      // A downloaded snapshot must open in the mode visible at export time,
      // even when this browser has an older mode stored for the same notebook.
      diffExportMode: diffMode,
      diffIgnoreDeletionPatterns: Array.isArray(state.diffIgnoreDeletionPatterns)
        ? state.diffIgnoreDeletionPatterns.slice()
        : [],
      diffIgnoreAdditionPatterns: Array.isArray(state.diffIgnoreAdditionPatterns)
        ? state.diffIgnoreAdditionPatterns.slice()
        : [],
      hideTallOutputs: exportSettings.hideTallOutputs == null ? state.hideTallOutputs !== false : exportSettings.hideTallOutputs !== false,
      notesHorizontalGap: normalizeNotesHorizontalGap(exportSettings.notesHorizontalGap == null ? state.notesHorizontalGap : exportSettings.notesHorizontalGap),
      noteConnectorThickness: normalizeNoteConnectorThickness(exportSettings.noteConnectorThickness == null ? state.noteConnectorThickness : exportSettings.noteConnectorThickness),
      noteFocusHighlighting: exportSettings.noteFocusHighlighting == null ? state.noteFocusHighlighting === true : exportSettings.noteFocusHighlighting === true,
      autoColorNotes: exportSettings.autoColorNotes == null ? state.autoColorNotes === true : exportSettings.autoColorNotes === true,
      showNoteCopyButtons: exportSettings.showNoteCopyButtons == null ? state.showNoteCopyButtons !== false : exportSettings.showNoteCopyButtons !== false,
      defaultDownloadSettings: exportSettings.defaultDownloadSettings === "same"
        ? "same"
        : JSON.parse(JSON.stringify(exportSettings.defaultDownloadSettings || "same")),
      compactHtml: true,
      cellMarkdownHtml: state.cellMarkdownHtml || {},
      cellProjections: state.cellProjections || {}
    };
  }

  function escapeBootstrapJson(obj) {
    return JSON.stringify(obj).replace(/<\//g, "<\\/");
  }

  function replaceEmbeddedBootstrap(html, bootstrapJson) {
    const marker = "window.__IPYNB_TO_HTML__ = ";
    const idx = html.indexOf(marker);
    if (idx < 0) throw new Error("Could not find embedded notebook state in page");
    const start = idx + marker.length;
    let depth = 0, inStr = false, esc = false, end = -1;
    for (let p = start; p < html.length; p++) {
      const c = html[p];
      if (inStr) {
        if (esc) esc = false;
        else if (c === "\\") esc = true;
        else if (c === '"') inStr = false;
        continue;
      }
      if (c === '"') { inStr = true; continue; }
      if (c === "{") depth++;
      else if (c === "}") {
        depth--;
        if (depth === 0) { end = p + 1; break; }
      }
    }
    if (end < 0) throw new Error("Could not parse embedded notebook state");
    let after = end;
    if (html.charAt(after) === ";") after++;
    return html.slice(0, idx) + marker + bootstrapJson + ";" + html.slice(after);
  }

  const HTML_EXPORT_SETTINGS_KEY = "noted::html-export-settings::v1";
  const HTML_EXPORT_SETTINGS_PROFILE_PREFIX = "noted::html-export-settings::v2::";
  const hasEmbeddedDefaultDownloadSettings = Object.prototype.hasOwnProperty.call(
    state,
    "defaultDownloadSettings"
  );

  function pageHtmlExportSettings() {
    return {
      hideTallOutputs: state.hideTallOutputs !== false,
      allowNotes: !notesLocked,
      allowNoteAnchors: state.allowNoteAnchors !== false,
      noteFocusHighlighting: state.noteFocusHighlighting === true,
      autoColorNotes: state.autoColorNotes === true,
      showNoteCopyButtons: state.showNoteCopyButtons !== false,
      notesHorizontalGap: normalizeNotesHorizontalGap(state.notesHorizontalGap),
      noteConnectorThickness: normalizeNoteConnectorThickness(state.noteConnectorThickness),
      defaultDownloadSettings: "same"
    };
  }

  const HTML_EXPORT_SETTING_KEYS = [
    "compactHtml", "hideTallOutputs", "includeNotes", "allowNotes", "allowNoteAnchors",
    "noteFocusHighlighting", "autoColorNotes", "showNoteCopyButtons",
    "notesHorizontalGap", "noteConnectorThickness", "defaultDownloadSettings"
  ];

  function normalizeHtmlExportSettings(parsed, defaults, path, seen) {
    defaults = defaults || pageHtmlExportSettings();
    path = path || "settings";
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error(path + " must be an object");
    }
    seen = seen || [];
    if (seen.indexOf(parsed) >= 0) throw new Error(path + " must not contain a cycle");
    const nextSeen = seen.concat([parsed]);
    function has(key) { return Object.prototype.hasOwnProperty.call(parsed, key); }
    const result = {
      hideTallOutputs: has("hideTallOutputs") ? parsed.hideTallOutputs !== false : defaults.hideTallOutputs,
      allowNotes: has("allowNotes") ? parsed.allowNotes !== false : defaults.allowNotes,
      allowNoteAnchors: has("allowNoteAnchors") ? parsed.allowNoteAnchors !== false : defaults.allowNoteAnchors,
      noteFocusHighlighting: has("noteFocusHighlighting") ? parsed.noteFocusHighlighting === true : defaults.noteFocusHighlighting,
      autoColorNotes: has("autoColorNotes") ? parsed.autoColorNotes === true : defaults.autoColorNotes,
      showNoteCopyButtons: has("showNoteCopyButtons") ? parsed.showNoteCopyButtons !== false : defaults.showNoteCopyButtons,
      notesHorizontalGap: has("notesHorizontalGap") ? normalizeNotesHorizontalGap(parsed.notesHorizontalGap) : defaults.notesHorizontalGap,
      noteConnectorThickness: has("noteConnectorThickness") ? normalizeNoteConnectorThickness(parsed.noteConnectorThickness) : defaults.noteConnectorThickness
    };
    const nested = has("defaultDownloadSettings") ? parsed.defaultDownloadSettings : "same";
    if (nested == null || nested === "same") {
      result.defaultDownloadSettings = "same";
    } else if (nested && typeof nested === "object" && !Array.isArray(nested)) {
      result.defaultDownloadSettings = normalizeHtmlExportSettings(
        nested,
        result,
        path + ".defaultDownloadSettings",
        nextSeen
      );
    } else {
      throw new Error(path + '.defaultDownloadSettings must be "same" or an object');
    }
    return result;
  }

  function defaultHtmlExportSettings() {
    const pageSettings = pageHtmlExportSettings();
    if (!hasEmbeddedDefaultDownloadSettings || state.defaultDownloadSettings == null ||
        state.defaultDownloadSettings === "same") {
      return pageSettings;
    }
    try {
      return normalizeHtmlExportSettings(
        state.defaultDownloadSettings,
        pageSettings,
        "defaultDownloadSettings"
      );
    } catch (error) {
      return pageSettings;
    }
  }

  function htmlExportSettingsProfile(settings) {
    return JSON.stringify(settings);
  }

  function htmlExportSettingsProfileKey(profile) {
    let hash = 2166136261;
    for (let i = 0; i < profile.length; i++) {
      hash ^= profile.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return HTML_EXPORT_SETTINGS_PROFILE_PREFIX + (hash >>> 0).toString(16);
  }

  function readHtmlExportSettings() {
    const defaults = defaultHtmlExportSettings();
    try {
      if (!hasEmbeddedDefaultDownloadSettings) {
        const legacy = JSON.parse(storageGet(HTML_EXPORT_SETTINGS_KEY) || "null");
        return legacy ? normalizeHtmlExportSettings(legacy, defaults) : defaults;
      }
      const profile = htmlExportSettingsProfile(defaults);
      const parsed = JSON.parse(storageGet(htmlExportSettingsProfileKey(profile)) || "null");
      if (!parsed || parsed.profile !== profile || !parsed.settings) return defaults;
      return normalizeHtmlExportSettings(parsed.settings, defaults);
    } catch (error) {
      return defaults;
    }
  }

  function writeHtmlExportSettings(settings) {
    const defaults = defaultHtmlExportSettings();
    const normalized = normalizeHtmlExportSettings(settings, defaults);
    if (!hasEmbeddedDefaultDownloadSettings) {
      storageSet(HTML_EXPORT_SETTINGS_KEY, JSON.stringify(normalized));
      return;
    }
    const profile = htmlExportSettingsProfile(defaults);
    storageSet(htmlExportSettingsProfileKey(profile), JSON.stringify({
      profile: profile,
      settings: normalized
    }));
  }

  function downloadHtmlExportSettings() {
    htmlExportSettings = readHtmlExportSettings();
    downloadBlob("html-export-settings.json", JSON.stringify({
      format: "noted-html-export-settings",
      version: 1,
      settings: htmlExportSettings
    }, null, 2), "application/json");
  }

  function applyHtmlExportSettingsFile(text, label) {
    const parsed = JSON.parse(String(text || ""));
    const source = parsed && parsed.format === "noted-html-export-settings"
      ? parsed.settings
      : parsed;
    if (!source || typeof source !== "object" || Array.isArray(source) ||
        !HTML_EXPORT_SETTING_KEYS.some(function (key) {
          return Object.prototype.hasOwnProperty.call(source, key);
        })) {
      throw new Error((label || "File") + " does not contain HTML export settings.");
    }
    htmlExportSettings = normalizeHtmlExportSettings(
      source,
      defaultHtmlExportSettings(),
      (label || "File") + ".settings"
    );
    writeHtmlExportSettings(htmlExportSettings);
    if (htmlSettingsBackdrop) syncHtmlSettingsDialog();
  }

  function uploadHtmlExportSettings() {
    let input = document.getElementById("html-settings-file-input");
    if (!input) {
      input = document.createElement("input");
      input.type = "file";
      input.id = "html-settings-file-input";
      input.accept = "application/json,.json";
      input.hidden = true;
      document.body.appendChild(input);
      input.addEventListener("change", function () {
        const file = input.files && input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onerror = function () { alert("Could not read HTML export settings."); };
        reader.onload = function () {
          try {
            applyHtmlExportSettingsFile(String(reader.result || ""), file.name);
          } catch (error) {
            alert("Could not load HTML export settings: " + (error && error.message ? error.message : error));
          }
        };
        reader.readAsText(file);
      });
    }
    input.value = "";
    input.click();
  }

  let htmlExportSettings = readHtmlExportSettings();
  let htmlSettingsBackdrop = null;

  function htmlSettingRow(label, input) {
    const row = document.createElement("label");
    row.className = "file-settings-row";
    const text = document.createElement("span");
    text.textContent = label;
    row.appendChild(text);
    row.appendChild(input);
    return row;
  }

  function renderHtmlSettingsEditor(container, settings, onChange) {
    container.innerHTML = "";
    function changed() {
      onChange();
    }
    function checkbox(key, label) {
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = settings[key] !== false;
      input.addEventListener("change", function () {
        settings[key] = input.checked;
        changed();
      });
      container.appendChild(htmlSettingRow(label, input));
    }
    checkbox("hideTallOutputs", "Hide tall outputs initially");
    checkbox("allowNotes", "Allow editing notes");
    checkbox("allowNoteAnchors", "Allow anchors on notes");
    checkbox("showNoteCopyButtons", "Show copy buttons on notes");
    checkbox("noteFocusHighlighting", "Highlight notes on hover and click");
    checkbox("autoColorNotes", "Automatically color new notes");
    function numberInput(key, label, min, max, step) {
      const wrap = document.createElement("span");
      wrap.className = "file-settings-number";
      const input = document.createElement("input");
      input.type = "number";
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.value = String(settings[key]);
      const unit = document.createElement("span");
      unit.textContent = "rem";
      wrap.appendChild(input);
      wrap.appendChild(unit);
      input.addEventListener("change", function () {
        settings[key] = key === "notesHorizontalGap"
          ? normalizeNotesHorizontalGap(input.value)
          : normalizeNoteConnectorThickness(input.value);
        input.value = String(settings[key]);
        changed();
      });
      container.appendChild(htmlSettingRow(label, wrap));
    }
    numberInput("notesHorizontalGap", "Note-column spacing", 0.5, 8, 0.125);
    numberInput("noteConnectorThickness", "Connector and range-line thickness", 0.0625, 0.5, 0.015625);

    const nested = document.createElement("div");
    nested.className = "file-settings-nested";
    const heading = document.createElement("strong");
    heading.textContent = "Defaults for downloads made from exported HTML";
    nested.appendChild(heading);
    const select = document.createElement("select");
    select.setAttribute("aria-label", heading.textContent);
    select.innerHTML = '<option value="same">Same as these settings</option><option value="custom">Custom</option>';
    select.value = settings.defaultDownloadSettings === "same" ? "same" : "custom";
    nested.appendChild(htmlSettingRow("Mode", select));
    select.addEventListener("change", function () {
      settings.defaultDownloadSettings = select.value === "same"
        ? "same"
        : normalizeHtmlExportSettings({}, settings);
      changed();
      renderHtmlSettingsEditor(container, settings, onChange);
    });
    if (settings.defaultDownloadSettings !== "same") {
      const child = document.createElement("div");
      child.className = "file-settings-nested-editor";
      nested.appendChild(child);
      renderHtmlSettingsEditor(child, settings.defaultDownloadSettings, onChange);
    }
    container.appendChild(nested);
  }

  function ensureHtmlSettingsDialog() {
    if (htmlSettingsBackdrop) return htmlSettingsBackdrop;
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop file-settings-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.innerHTML =
      '<div class="modal file-settings-modal">' +
      '<h2>HTML export settings</h2>' +
      '<p class="file-settings-help">Saved automatically and used for future HTML downloads.</p>' +
      '<div class="file-settings-list"></div>' +
      '<div class="actions"><button type="button" data-settings-reset>Reset defaults</button><button type="button" class="primary" data-settings-close>Set</button></div>' +
      '</div>';
    backdrop.querySelector("[data-settings-close]").addEventListener("click", function () {
      backdrop.classList.remove("open");
    });
    backdrop.querySelector("[data-settings-reset]").addEventListener("click", function () {
      htmlExportSettings = defaultHtmlExportSettings();
      writeHtmlExportSettings(htmlExportSettings);
      syncHtmlSettingsDialog();
    });
    backdrop.addEventListener("click", function (event) {
      if (event.target === backdrop) backdrop.classList.remove("open");
    });
    document.body.appendChild(backdrop);
    htmlSettingsBackdrop = backdrop;
    return backdrop;
  }

  function syncHtmlSettingsDialog() {
    const backdrop = ensureHtmlSettingsDialog();
    renderHtmlSettingsEditor(backdrop.querySelector(".file-settings-list"), htmlExportSettings, function () {
      writeHtmlExportSettings(htmlExportSettings);
    });
  }

  function requestHostFileAction(action, detail) {
    const message = Object.assign({ type: "noted:file-action", action: action }, detail || {});
    try {
      if (window.parent !== window && window.parent.NotedFileActions &&
          typeof window.parent.NotedFileActions.handle === "function") {
        return window.parent.NotedFileActions.handle(message, window) !== false;
      }
    } catch (error) {}
    if (window.parent !== window) {
      window.parent.postMessage(message, "*");
      return true;
    }
    return false;
  }

  async function prepareHostHtmlDownload() {
    if (window.parent === window || !window.parent.NotedFileActions ||
        typeof window.parent.NotedFileActions.handle !== "function") return false;
    const result = await window.parent.NotedFileActions.handle({
      type: "noted:file-action",
      action: "prepare-html-download"
    }, window);
    return !!(result && result.handled === true);
  }

  function openHtmlExportSettings() {
    if (requestHostFileAction("html-settings")) return;
    htmlExportSettings = readHtmlExportSettings();
    syncHtmlSettingsDialog();
    const backdrop = ensureHtmlSettingsDialog();
    backdrop.classList.add("open");
    const first = backdrop.querySelector("input");
    if (first) first.focus();
  }

  async function downloadAsHtml() {
    try {
      if (await prepareHostHtmlDownload()) return;
      // Persist current notes into state before snapshot
      state.notes = notes().map(function (n, i) {
        return normalizeNote(n, n.note_id != null ? n.note_id : i);
      });
      htmlExportSettings = readHtmlExportSettings();
      const bootstrapPayload = buildBootstrapPayload(htmlExportSettings);
      const bootstrapJson = escapeBootstrapJson(bootstrapPayload);
      // Close transient UI in the snapshot
      const backdrop = document.getElementById("note-modal");
      const sel = document.getElementById("sel-bar");
      const hadModal = backdrop && backdrop.classList.contains("open");
      const hadSel = sel && sel.classList.contains("open");
      const hadSelectedNoteId = selectedNoteId;
      if (backdrop) backdrop.classList.remove("open");
      if (sel) sel.classList.remove("open");
      selectNote(null);
      let html;
      if (window.__IPYNB_TO_HTML_COMPACT_API__ &&
          typeof window.__IPYNB_TO_HTML_COMPACT_API__.snapshot === "function") {
        html = window.__IPYNB_TO_HTML_COMPACT_API__.snapshot(bootstrapPayload);
      } else {
        html = "<!DOCTYPE html>\n" + document.documentElement.outerHTML;
        html = replaceEmbeddedBootstrap(html, bootstrapJson);
      }
      if (hadModal && backdrop) backdrop.classList.add("open");
      if (hadSel && sel) sel.classList.add("open");
      if (hadSelectedNoteId != null) selectNote(hadSelectedNoteId);
      html = await makeHtmlSelfContained(html);
      const name = (state.sourceName || "notebook").replace(/\.ipynb$/i, "") + ".html";
      downloadBlob(name, html, "text/html;charset=utf-8");
    } catch (e) {
      alert("Could not download HTML: " + (e && e.message ? e.message : e));
    }
  }

  function coerceNotesArray(data) {
    if (Array.isArray(data)) return data;
    if (data && typeof data === "object" && Array.isArray(data.notes)) return data.notes;
    throw new Error("Expected a notes JSON array, or { notes: [...] }");
  }

  function parseLoadedNotes(data) {
    const list = coerceNotesArray(data);
    return list.map(function (item, i) {
      if (!item || typeof item !== "object") {
        throw new Error("notes[" + i + "] must be an object");
      }
      if (!item.color || !String(item.color).trim()) {
        throw new Error("notes[" + i + "] requires color");
      }
      if (item.color_mode != null && item.color_mode !== "auto" && item.color_mode !== "manual") {
        throw new Error("notes[" + i + "].color_mode must be auto or manual");
      }
      const hasAnchors = Array.isArray(item.anchors) && item.anchors.length;
      const isBetween =
        item.target === "between_lines" ||
        item.target === "between_cells" ||
        item.target === "cell_range" ||
        (hasAnchors && item.anchors.some(function (a) {
          return a && (a.target === "between_lines" || a.target === "between_cells" || a.target === "cell_range");
        }));
      if (!hasAnchors && !isBetween && !(item.substring && String(item.substring))) {
        throw new Error("notes[" + i + "] requires substring or anchors");
      }
      if (!hasAnchors && item.target === "between_lines" && item.after_line == null && item.line_range == null) {
        throw new Error("notes[" + i + "] between_lines requires after_line");
      }
      if (!hasAnchors && item.target === "between_cells" && item.side !== "above" && item.side !== "below" && item.position !== "above" && item.position !== "below") {
        throw new Error("notes[" + i + "] between_cells requires side");
      }
      return normalizeNote(item, i);
    });
  }

  function loadNotesFromText(text, label) {
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      throw new Error("Invalid JSON" + (label ? " in " + label : "") + ": " + e.message);
    }
    const parsed = parseLoadedNotes(data);
    resolveNotesCellIds(parsed);
    return parsed;
  }

  let notesImportBackdrop = null;

  function notesImportChoice(currentCount, incomingCount, label) {
    if (!currentCount) return Promise.resolve("replace");
    if (!notesImportBackdrop) {
      notesImportBackdrop = document.createElement("div");
      notesImportBackdrop.className = "modal-backdrop notes-import-backdrop";
      notesImportBackdrop.setAttribute("role", "dialog");
      notesImportBackdrop.setAttribute("aria-modal", "true");
      notesImportBackdrop.innerHTML =
        '<div class="modal notes-import-modal">' +
        '<h2>Import notes</h2>' +
        '<p data-notes-import-file></p>' +
        '<p data-notes-import-counts></p>' +
        '<div class="actions">' +
        '<button type="button" data-notes-choice="cancel">Cancel</button>' +
        '<button type="button" data-notes-choice="replace">Replace existing</button>' +
        '<button type="button" class="primary" data-notes-choice="add">Add to existing</button>' +
        '</div></div>';
      document.body.appendChild(notesImportBackdrop);
    }
    const fileLine = notesImportBackdrop.querySelector("[data-notes-import-file]");
    const countsLine = notesImportBackdrop.querySelector("[data-notes-import-counts]");
    fileLine.textContent = (label ? "\u201c" + label + "\u201d" : "The selected file") +
      " contains " + incomingCount + (incomingCount === 1 ? " note." : " notes.");
    countsLine.textContent = "This notebook already has " + currentCount +
      (currentCount === 1 ? " note." : " notes.");
    notesImportBackdrop.classList.add("open");
    return new Promise(function (resolve) {
      function finish(choice) {
        notesImportBackdrop.classList.remove("open");
        notesImportBackdrop.removeEventListener("click", onClick);
        document.removeEventListener("keydown", onKey, true);
        resolve(choice);
      }
      function onClick(event) {
        const button = event.target.closest && event.target.closest("[data-notes-choice]");
        if (button) finish(button.dataset.notesChoice);
        else if (event.target === notesImportBackdrop) finish("cancel");
      }
      function onKey(event) {
        if (event.key === "Escape") {
          event.preventDefault();
          finish("cancel");
        }
      }
      notesImportBackdrop.addEventListener("click", onClick);
      document.addEventListener("keydown", onKey, true);
      const primary = notesImportBackdrop.querySelector('[data-notes-choice="add"]');
      if (primary) primary.focus();
    });
  }

  function appendLoadedNotes(parsed) {
    const existing = notes();
    let nextId = existing.reduce(function (maxId, note) {
      const id = Number(note && note.note_id);
      return Number.isFinite(id) ? Math.max(maxId, id + 1) : maxId;
    }, 0);
    const idMap = Object.create(null);
    parsed.forEach(function (note, index) {
      const oldId = note.note_id != null ? note.note_id : index;
      idMap[String(oldId)] = nextId++;
    });
    const added = parsed.map(function (note, index) {
      const oldId = note.note_id != null ? note.note_id : index;
      const copy = normalizeNote(JSON.parse(JSON.stringify(note)), idMap[String(oldId)]);
      copy.note_id = idMap[String(oldId)];
      (copy.anchors || []).forEach(function (anchor) {
        if (anchor.parent_note_id != null && Object.prototype.hasOwnProperty.call(idMap, String(anchor.parent_note_id))) {
          anchor.parent_note_id = idMap[String(anchor.parent_note_id)];
        }
      });
      return copy;
    });
    state.notes = existing.concat(added);
  }

  async function applyLoadedNotes(parsed, label) {
    if (notesLocked) return false;
    const choice = await notesImportChoice(notes().length, parsed.length, label);
    if (choice === "cancel") return false;
    resolveNotesCellIds(parsed);
    if (choice === "add") appendLoadedNotes(parsed);
    else state.notes = parsed;
    recolorAutoNotes();
    applyClientHighlights();
    return true;
  }

  function wireLoadNotesButton() {
    const btn = document.getElementById("btn-load-notes");
    let input = document.getElementById("notes-file-input");
    if (!btn) return;
    if (!input) {
      input = document.createElement("input");
      input.type = "file";
      input.id = "notes-file-input";
      input.accept = "application/json,.json";
      input.hidden = true;
      document.body.appendChild(input);
    }
    btn.addEventListener("click", function () {
      input.value = "";
      input.click();
    });
    input.addEventListener("change", function () {
      const file = input.files && input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onerror = function () {
        alert("Could not read file.");
      };
      reader.onload = function () {
        try {
          const parsed = loadNotesFromText(String(reader.result || ""), file.name);
          applyLoadedNotes(parsed, file.name).catch(function (e) {
            alert("Could not load notes: " + (e && e.message ? e.message : e));
          });
        } catch (e) {
          alert("Could not load notes: " + (e && e.message ? e.message : e));
        }
      };
      reader.readAsText(file);
    });
  }

  function tokenStyleMap(code) {
    const styles = new Array(code.length);
    for (let i = 0; i < styles.length; i++) styles[i] = null;
    const TQ = String.fromCharCode(39,39,39);
    const DQ3 = String.fromCharCode(34,34,34);
    const stringRe = new RegExp(
      TQ + "[\\s\\S]*?" + TQ + "|" + DQ3 + "[\\s\\S]*?" + DQ3 +
      "|'((?:\\\\.|[^'\\\\])*)'|\"((?:\\\\.|[^\"\\\\])*)\"",
      "g"
    );
    const commentRe = /#.*?$/gm;
    const numberRe = /\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/g;
    const nameRe = /\b[A-Za-z_][A-Za-z0-9_]*\b/g;
    function paint(re, cssOrFn) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(code)) !== null) {
        const css = typeof cssOrFn === "function" ? cssOrFn(m[0]) : cssOrFn;
        for (let i = m.index; i < m.index + m[0].length; i++) {
          if (styles[i] == null) styles[i] = css;
        }
        if (m[0].length === 0) re.lastIndex++;
      }
    }
    function force(re, css) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(code)) !== null) {
        for (let i = m.index; i < m.index + m[0].length; i++) styles[i] = css;
        if (m[0].length === 0) re.lastIndex++;
      }
    }
    paint(nameRe, function (t) { return PY_KEYWORDS[t] ? "tok-kw" : null; });
    paint(numberRe, "tok-num");
    force(stringRe, "tok-str");
    force(commentRe, "tok-comment");
    return styles;
  }

  function lineSegments(start, end, text) {
    const segs = [];
    let i = start;
    while (i < end) {
      const nl = text.indexOf("\n", i);
      if (nl < 0 || nl >= end) {
        if (i < end) segs.push([i, end]);
        break;
      }
      if (nl > i) segs.push([i, nl]);
      i = nl + 1;
    }
    return segs;
  }

  function matchNotesOnText(text, noteList) {
    // Legacy: match each note's primary substring against text
    const matched = [];
    noteList.forEach(function (n) {
      const norm = normalizeNote(n, n.note_id);
      norm.anchors.forEach(function (a, ai) {
        const idx = Array.isArray(a.range) ? a.range[0] : findNth(text, a.substring, a.occurrence || 0);
        const end = Array.isArray(a.range) ? a.range[1] : idx + a.substring.length;
        if (idx < 0 || end <= idx || end > text.length) return;
        matched.push(Object.assign({}, norm, {
          start: idx,
          end: end,
          anchor_index: ai,
          substring: a.substring,
          occurrence: a.occurrence || 0,
          target: a.target,
          cell_id: a.cell_id,
          output_index: a.output_index,
          parent_note_id: a.parent_note_id,
          has_comment: !!((norm.header && String(norm.header).trim()) || (norm.comment && String(norm.comment).trim()))
        }));
      });
    });
    return matched;
  }

  function matchAnchorsOnText(text, noteList, predicate) {
    const matched = [];
    noteList.forEach(function (n) {
      const norm = normalizeNote(n, n.note_id);
      norm.anchors.forEach(function (a, ai) {
        if (predicate && !predicate(a, norm)) return;
        const idx = Array.isArray(a.range) ? a.range[0] : findNth(text, a.substring, a.occurrence || 0);
        const end = Array.isArray(a.range) ? a.range[1] : idx + a.substring.length;
        if (idx < 0 || end <= idx || end > text.length) return;
        matched.push(Object.assign({}, norm, {
          start: idx,
          end: end,
          anchor_index: ai,
          substring: a.substring,
          occurrence: a.occurrence || 0,
          target: a.target,
          cell_id: a.cell_id,
          output_index: a.output_index,
          parent_note_id: a.parent_note_id,
          has_comment: !!((norm.header && String(norm.header).trim()) || (norm.comment && String(norm.comment).trim()))
        }));
      });
    });
    return matched;
  }

  function isDiffDecoration(note) {
    return String(note && note.note_id != null ? note.note_id : "").indexOf("__diff_") === 0;
  }

  function decorationKey(note) {
    return note.note_id + ":" + (note.anchor_index != null ? note.anchor_index : 0);
  }

  function isPartialNoteDiffCrossing(a, b) {
    if (isDiffDecoration(a) === isDiffDecoration(b)) return false;
    const note = isDiffDecoration(a) ? b : a;
    const diff = isDiffDecoration(a) ? a : b;
    if (note.start >= diff.end || diff.start >= note.end) return false;
    const noteContains = note.start <= diff.start && note.end >= diff.end;
    const diffContains = diff.start <= note.start && diff.end >= note.end;
    return !noteContains && !diffContains;
  }

  function containmentContainerKeys(notes) {
    const containers = {};
    const userNotes = notes.filter(function (note) { return !isDiffDecoration(note); });
    const diffs = notes.filter(isDiffDecoration);
    function setContainer(container, contained, level) {
      const key = decorationKey(container);
      const containedKey = decorationKey(contained);
      const info = containers[key] || { level: 0, padLeft: false, padRight: false, children: {} };
      info.level = Math.max(info.level, level);
      if (container.start === contained.start) info.padLeft = true;
      if (container.end === contained.end) info.padRight = true;
      if (key !== containedKey) info.children[containedKey] = true;
      containers[key] = info;
    }
    function compareNoteOrder(a, b) {
      const la = a.end - a.start;
      const lb = b.end - b.start;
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
    userNotes.forEach(function (note) {
      diffs.forEach(function (diff) {
        if (note.start >= diff.end || diff.start >= note.end) return;
        const same = note.start === diff.start && note.end === diff.end;
        const noteContains = note.start <= diff.start && note.end >= diff.end;
        const diffContains = diff.start <= note.start && diff.end >= note.end;
        if (same || diffContains) setContainer(diff, note, 1);
        else if (noteContains || isPartialNoteDiffCrossing(note, diff)) {
          setContainer(note, diff, 1);
        }
      });
    });
    userNotes.forEach(function (a, ai) {
      userNotes.slice(ai + 1).forEach(function (b) {
        if (decorationKey(a) === decorationKey(b) || a.start >= b.end || b.start >= a.end) return;
        const aContains = a.start <= b.start && a.end >= b.end;
        const bContains = b.start <= a.start && b.end >= a.end;
        let outer;
        let inner;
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
      });
    });
    function resolveLevel(key, visiting) {
      const info = containers[key];
      if (!info) return 0;
      if (info.resolved) return info.level;
      if (visiting[key]) return info.level;
      visiting[key] = true;
      let level = Math.max(1, info.level);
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
    const exposedLeft = cover.length > 0 && cover.every(isFirst);
    const exposedRight = cover.length > 0 && cover.every(isLast);
    const classes = cover.map(function (note) {
      const info = containerKeys[decorationKey(note)];
      let className = info
        ? "note-diff-container" +
          (info.level > 1 ? " note-diff-outer-container" : "") +
          (info.padLeft && isFirst(note) ? " note-diff-pad-left" : "") +
          (info.padRight && isLast(note) ? " note-diff-pad-right" : "")
        : "";
      if (cover.length > 1) className += (className ? " " : "") + "note-overlap-intermediate";
      if (!isFirst(note) || !exposedLeft) className += (className ? " " : "") + "note-overlap-open-left";
      else if (info) className += (className ? " " : "") + "note-overlap-exposed-left";
      if (!isLast(note) || !exposedRight) className += (className ? " " : "") + "note-overlap-open-right";
      else if (info) className += (className ? " " : "") + "note-overlap-exposed-right";
      return className;
    });
    let noteIndex = -1;
    let diffIndex = -1;
    cover.forEach(function (note, index) {
      if (isDiffDecoration(note)) diffIndex = index;
      else noteIndex = index;
    });
    if (noteIndex < 0 || diffIndex < 0) return classes;
    cover.forEach(function (note, index) {
      if (index !== noteIndex && !isDiffDecoration(note)) {
        addOverlapClass(classes, index, "note-overlap-muted");
      }
    });
    const note = cover[noteIndex];
    const diff = cover[diffIndex];
    const same = note.start === diff.start && note.end === diff.end;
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
    const info = containerKeys[decorationKey(note)];
    if (!info) return "";
    const expand = (18 + (Math.max(1, info.level) - 1) * 16) / 100;
    return "--note-overlap-expand:" + expand.toFixed(2).replace(/^0/, "") + "em;";
  }

  function renderStyledPlain(source, styles, matched) {
    const intervals = [];
    const containerKeys = containmentContainerKeys(matched);
    matched.forEach(function (n) {
      lineSegments(n.start, n.end, source).forEach(function (pair) {
        intervals.push({ a: pair[0], b: pair[1], note: n });
      });
    });
    const boundSet = { 0: true };
    boundSet[source.length] = true;
    intervals.forEach(function (iv) {
      boundSet[iv.a] = true;
      boundSet[iv.b] = true;
    });
    const points = Object.keys(boundSet).map(Number).sort(function (a, b) { return a - b; });

    function covering(pos, end) {
      const hit = [];
      const seen = {};
      intervals.forEach(function (iv) {
        const key = iv.note.note_id + ":" + (iv.note.anchor_index != null ? iv.note.anchor_index : 0);
        if (iv.a < end && iv.b > pos && !seen[key]) {
          hit.push(iv.note);
          seen[key] = true;
        }
      });
      hit.sort(function (a, b) {
        const aLevel = containerKeys[decorationKey(a)] ? containerKeys[decorationKey(a)].level : 0;
        const bLevel = containerKeys[decorationKey(b)] ? containerKeys[decorationKey(b)].level : 0;
        if (aLevel !== bLevel) return bLevel - aLevel;
        if (isPartialNoteDiffCrossing(a, b)) {
          return isDiffDecoration(a) ? 1 : -1;
        }
        const la = a.end - a.start, lb = b.end - b.start;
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
        return (a.anchor_index || 0) - (b.anchor_index || 0);
      });
      return hit;
    }

    const segments = [];
    for (let pi = 0; pi < points.length - 1; pi++) {
      const a = points[pi], b = points[pi + 1];
      if (a >= b) continue;
      segments.push({ a: a, b: b, cover: covering(a, b) });
    }
    // Connector anchor = last segment per (note_id, anchor_index)
    const anchorSeg = {};
    segments.forEach(function (seg, si) {
      seg.cover.forEach(function (note) {
        if (note.has_comment) {
          const key = note.note_id + ":" + (note.anchor_index != null ? note.anchor_index : 0);
          anchorSeg[key] = si;
        }
      });
    });
    let html = "";
    segments.forEach(function (seg, si) {
      const a = seg.a, b = seg.b, cover = seg.cover;
      const overlapClasses = overlapPresentation(cover, containerKeys, a, b);
      let styled = "";
      let i = a;
      while (i < b) {
        const st = styles[i];
        let j = i + 1;
        while (j < b && styles[j] === st) j++;
        let piece = escapeHtml(source.slice(i, j));
        if (st) piece = '<span class="' + st + '">' + piece + "</span>";
        styled += piece;
        i = j;
      }
      if (
        cover.length &&
        containerKeys[decorationKey(cover[cover.length - 1])]
      ) {
        styled = '<span class="note-overlap-content">' + styled + "</span>";
      }
      const opens = [];
      const closes = [];
      cover.forEach(function (note, coverIndex) {
        const ai = note.anchor_index != null ? note.anchor_index : 0;
        const key = note.note_id + ":" + ai;
        const isAnchor = !!(note.has_comment && anchorSeg[key] === si);
        const diffDecoration = isDiffDecoration(note);
        const bg = highlightBg(note);
        opens.push(
          '<mark class="' + diffDecorationClass(note.note_id) +
          (overlapClasses[coverIndex] ? " " + overlapClasses[coverIndex] : "") +
          '" data-note="' + note.note_id + '" data-anchor="' + ai + '"' +
          (isAnchor ? ' data-note-anchor="1"' : "") +
          ' style="' + overlapPaintStyle(note, containerKeys) +
          (diffDecoration ? "--diff-highlight:" : "--note-highlight:") +
          escapeHtml(bg) + ";background-color:" + escapeHtml(bg) + '">'
        );
        closes.push("</mark>");
      });
      html += opens.join("") + styled + closes.reverse().join("");
    });
    return html;
  }

  function softVisibleNeedle(frag) {
    return String(frag).split(/\r\n|\r|\n/).map(function (line) {
      let s = line.trim();
      s = s.replace(/^#{1,6}\s+/, "");
      s = s.replace(/^[-*+]\s+/, "");
      s = s.replace(/^\d+\.\s+/, "");
      s = s.replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1");
      s = s.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
      s = s.replace(/`([^`]+)`/g, "$1");
      s = s.replace(/\*\*/g, "").replace(/__/g, "");
      s = s.replace(/(^|[^\w])\*([^*]+)\*(?!\w)/g, "$1$2");
      s = s.replace(/(^|[^\w])_([^_]+)_(?!\w)/g, "$1$2");
      return s;
    }).filter(Boolean).join("\n");
  }

  function splitFragByMath(frag) {
    const re = /(\$\$[\s\S]+?\$\$)|(\$[^\$\n]+?\$)|(\\\[[\s\S]+?\\\])|(\\\([\s\S]+?\\\))/g;
    const parts = [];
    let last = 0, m;
    while ((m = re.exec(frag)) !== null) {
      if (m.index > last) parts.push({ kind: "text", text: frag.slice(last, m.index) });
      parts.push({ kind: "tex", text: m[0] });
      last = m.index + m[0].length;
    }
    if (last < frag.length) parts.push({ kind: "text", text: frag.slice(last) });
    if (!parts.length) parts.push({ kind: "text", text: frag });
    return parts;
  }

  function findNthInHaystack(haystack, needle, occurrence) {
    if (!needle) return -1;
    let start = 0, found = 0;
    while (true) {
      const idx = haystack.indexOf(needle, start);
      if (idx < 0) return -1;
      if (found === occurrence) return idx;
      found++;
      start = idx + needle.length;
    }
  }

  function countNonOverlappingBefore(haystack, needle, beforeIndex) {
    if (!needle) return 0;
    let start = 0, found = 0;
    while (true) {
      const idx = haystack.indexOf(needle, start);
      if (idx < 0 || idx >= beforeIndex) return found;
      found++;
      start = idx + needle.length;
    }
  }

  // CommonMark drops a backslash that escapes ASCII punctuation (\{ \} \_ ...).
  function markdownUnescapePunct(text) {
    return String(text).replace(/\\([!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~])/g, "$1");
  }

  // Source needle after Markdown eats escape backslashes. Occurrence is counted
  // in the unescaped source so a later copy (two \right\} in one formula) wins.
  function rangeForMarkdownEscapes(textContent, source, noteStart, frag) {
    const visibleFrag = markdownUnescapePunct(frag);
    if (!visibleFrag || visibleFrag === frag) return null;
    const needles = [visibleFrag];
    const soft = softVisibleNeedle(visibleFrag);
    if (soft && soft !== visibleFrag && soft !== frag) needles.push(soft);
    const visibleSource = markdownUnescapePunct(source);
    const visibleStart = markdownUnescapePunct(source.slice(0, Math.max(0, noteStart))).length;
    for (let n = 0; n < needles.length; n++) {
      const needle = needles[n];
      const occ = countNonOverlappingBefore(visibleSource, needle, visibleStart);
      let at = findNthInHaystack(textContent, needle, occ);
      if (at < 0) at = textContent.indexOf(needle);
      if (at >= 0) return [at, at + needle.length];
    }
    return null;
  }

  function renderedNeedleCandidates(text) {
    const unescaped = markdownUnescapePunct(text);
    const list = [text, unescaped, softVisibleNeedle(unescaped), softVisibleNeedle(text), String(text).trim()];
    const out = [];
    const seen = {};
    for (let i = 0; i < list.length; i++) {
      const cand = list[i];
      if (!cand || seen[cand]) continue;
      seen[cand] = true;
      out.push(cand);
    }
    return out;
  }

  function findRenderedNeedle(textContent, source, noteStart, needle) {
    if (!needle) return -1;
    const srcAt = source.indexOf(needle, Math.max(0, noteStart));
    if (srcAt >= 0) {
      const occ = countNonOverlappingBefore(source, needle, srcAt);
      let at = findNthInHaystack(textContent, needle, occ);
      if (at < 0) at = textContent.indexOf(needle);
      return at;
    }
    const visibleSource = markdownUnescapePunct(source);
    const visibleStart = markdownUnescapePunct(source.slice(0, Math.max(0, noteStart))).length;
    const occ = countNonOverlappingBefore(visibleSource, needle, visibleStart);
    let at = findNthInHaystack(textContent, needle, occ);
    if (at < 0) at = textContent.indexOf(needle);
    return at;
  }

  function noteTextRangesInRendered(textContent, source, note) {
    const frag = source.slice(note.start, note.end);
    const fragOcc = countNonOverlappingBefore(source, frag, note.start);
    let idx = findNthInHaystack(textContent, frag, fragOcc);
    if (idx < 0) idx = textContent.indexOf(frag);
    if (idx >= 0) return [[idx, idx + frag.length]];

    const escaped = rangeForMarkdownEscapes(textContent, source, note.start, frag);
    if (escaped) return [escaped];

    // Math-inclusive: map prose segments only (tex highlighted via .tex-math separately)
    const pieces = splitFragByMath(frag);
    if (pieces.some(function (p) { return p.kind === "tex"; })) {
      const ranges = [];
      pieces.forEach(function (p) {
        if (p.kind !== "text") return;
        const t = p.text;
        if (!t || !t.trim()) return;
        const candidates = renderedNeedleCandidates(t);
        for (let c = 0; c < candidates.length; c++) {
          const cand = candidates[c];
          const at = findRenderedNeedle(textContent, source, note.start, cand);
          if (at >= 0) {
            ranges.push([at, at + cand.length]);
            break;
          }
        }
      });
      if (ranges.length) return ranges;
    }

    const soft = softVisibleNeedle(frag);
    if (soft) {
      idx = textContent.indexOf(soft);
      if (idx >= 0) return [[idx, idx + soft.length]];
      const softFlat = soft.replace(/\s+/g, " ").trim();
      idx = textContent.indexOf(softFlat);
      if (idx >= 0) return [[idx, idx + softFlat.length]];
    }
    const ranges = [];
    lineSegments(note.start, note.end, source).forEach(function (pair) {
      const lineFrag = source.slice(pair[0], pair[1]);
      const candidates = renderedNeedleCandidates(lineFrag);
      for (let c = 0; c < candidates.length; c++) {
        const cand = candidates[c];
        const at = findRenderedNeedle(textContent, source, pair[0], cand);
        if (at >= 0) {
          ranges.push([at, at + cand.length]);
          break;
        }
      }
    });
    return ranges;
  }

  function applyMarksToRenderedRoot(root, source, matched) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        let p = n.parentElement;
        while (p && p !== root) {
          if (p.classList && (
            p.classList.contains("markdown-diff-old") ||
            p.classList.contains("diff-inline-del") ||
            p.classList.contains("markdown-diff-list-item-old")
          )) {
            return NodeFilter.FILTER_REJECT;
          }
          if (p.classList && (p.classList.contains("tex-math") || p.classList.contains("katex"))) {
            return NodeFilter.FILTER_REJECT;
          }
          p = p.parentElement;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeValue && node.nodeValue.length) nodes.push(node);
    }
    // Also treat data-tex spans as atomic text for matching by temporarily using attribute
    // Matching uses soft needles against concatenated non-math text + we also try data-tex separately
    const textContent = nodes.map(function (n) { return n.nodeValue; }).join("");
    if (!matched.length) return;
    const containerKeys = containmentContainerKeys(matched);

    // Bind rendered formulas to their exact source instances before prose
    // matching so a fragment inside LaTeX cannot accidentally highlight the
    // same letters in surrounding prose.
    const texEls = Array.prototype.slice.call(root.querySelectorAll(".tex-math[data-tex]")).filter(function (el) {
      return !el.closest(".markdown-diff-old,.diff-inline-del,.markdown-diff-list-item-old");
    });
    const texBindings = [];
    let texSearchFrom = 0;
    texEls.forEach(function (el) {
      const tex = el.getAttribute("data-tex") || "";
      if (!tex) return;
      let idx = source.indexOf(tex, texSearchFrom);
      if (idx < 0) {
        idx = source.indexOf(tex);
        while (idx >= 0 && texBindings.some(function (b) { return b.start === idx; })) {
          idx = source.indexOf(tex, idx + tex.length);
        }
      }
      if (idx < 0) return;
      texBindings.push({ el: el, start: idx, end: idx + tex.length, tex: tex });
      texSearchFrom = idx + tex.length;
    });

    const cover = [];
    for (let i = 0; i < textContent.length; i++) cover[i] = [];
    matched.forEach(function (note) {
      const whollyInsideMath = texBindings.some(function (binding) {
        return note.start >= binding.start && note.end <= binding.end;
      });
      if (whollyInsideMath) return;
      noteTextRangesInRendered(textContent, source, note).forEach(function (pair) {
        const a = Math.max(0, Math.min(pair[0], textContent.length));
        const b = Math.max(0, Math.min(pair[1], textContent.length));
        for (let i = a; i < b; i++) cover[i].push(note);
      });
    });
    // Highlight .tex-math only when that instance's SOURCE range overlaps the note.
    // Walk DOM formulas in order; bind each to the next non-overlapping source match
    // of its data-tex (same sequencing as findNth) â never paint every identical formula.
    matched.forEach(function (note) {
      texBindings.forEach(function (b) {
        if (!(b.start < note.end && b.end > note.start)) return;
        if (markPartialLatexBinding(b, note)) return;
        const mark = document.createElement("mark");
        mark.className = b.el.querySelector(".katex-display")
          ? "note-hl note-hl-math-display"
          : "note-hl";
        mark.setAttribute("data-note", String(note.note_id));
        mark.setAttribute("data-anchor", String(note.anchor_index != null ? note.anchor_index : 0));
        mark.style.backgroundColor = highlightBg(note);
        while (b.el.firstChild) mark.appendChild(b.el.firstChild);
        b.el.appendChild(mark);
      });
    });

    for (let i = 0; i < cover.length; i++) {
      const seen = {};
      const uniq = [];
      cover[i].forEach(function (n) {
        const key = n.note_id + ":" + (n.anchor_index != null ? n.anchor_index : 0);
        if (!seen[key]) { uniq.push(n); seen[key] = true; }
      });
      uniq.sort(function (a, b) {
        const aLevel = containerKeys[decorationKey(a)] ? containerKeys[decorationKey(a)].level : 0;
        const bLevel = containerKeys[decorationKey(b)] ? containerKeys[decorationKey(b)].level : 0;
        if (aLevel !== bLevel) return bLevel - aLevel;
        const la = a.end - a.start, lb = b.end - b.start;
        if (a.start !== b.start) return a.start - b.start;
        if (la !== lb) return lb - la;
        if (a.note_id !== b.note_id) return a.note_id - b.note_id;
        return (a.anchor_index || 0) - (b.anchor_index || 0);
      });
      cover[i] = uniq;
    }

    const firstOffset = {};
    const lastOffset = {};
    cover.forEach(function (notesHere, offset) {
      notesHere.forEach(function (note) {
        const key = decorationKey(note);
        if (firstOffset[key] == null) firstOffset[key] = offset;
        lastOffset[key] = offset + 1;
      });
    });

    if (!textContent) {
      finalizeNoteAnchors(root, matched);
      return;
    }
    let globalOffset = textContent.length;
    for (let ni = nodes.length - 1; ni >= 0; ni--) {
      const tn = nodes[ni];
      const val = tn.nodeValue;
      const start = globalOffset - val.length;
      globalOffset = start;
      const parts = [];
      let i = 0;
      while (i < val.length) {
        const abs = start + i;
        const sig = (cover[abs] || []).map(function (n) {
          return n.note_id + ":" + (n.anchor_index != null ? n.anchor_index : 0);
        }).join(",");
        let j = i + 1;
        while (j < val.length) {
          const sigj = (cover[start + j] || []).map(function (n) {
            return n.note_id + ":" + (n.anchor_index != null ? n.anchor_index : 0);
          }).join(",");
          if (sigj !== sig) break;
          j++;
        }
        parts.push({ i: i, j: j, notes: cover[abs] || [] });
        i = j;
      }
      if (parts.length === 1 && parts[0].notes.length === 0) continue;
      const frag = document.createDocumentFragment();
      parts.forEach(function (p) {
        const partStart = start + p.i;
        const partEnd = start + p.j;
        const overlapClasses = overlapPresentationForEdges(
          p.notes,
          containerKeys,
          function (candidate) { return firstOffset[decorationKey(candidate)] === partStart; },
          function (candidate) { return lastOffset[decorationKey(candidate)] === partEnd; }
        );
        let nodeOut = document.createTextNode(val.slice(p.i, p.j));
        if (
          p.notes.length &&
          containerKeys[decorationKey(p.notes[p.notes.length - 1])]
        ) {
          const content = document.createElement("span");
          content.className = "note-overlap-content";
          content.appendChild(nodeOut);
          nodeOut = content;
        }
        for (let k = p.notes.length - 1; k >= 0; k--) {
          const note = p.notes[k];
          const mark = document.createElement("mark");
          const diffDecoration = isDiffDecoration(note);
          const bg = highlightBg(note);
          mark.className = diffDecorationClass(note.note_id) +
            (overlapClasses[k] ? " " + overlapClasses[k] : "");
          mark.setAttribute("data-note", String(note.note_id));
          mark.setAttribute("data-anchor", String(note.anchor_index != null ? note.anchor_index : 0));
          mark.style.cssText = overlapPaintStyle(note, containerKeys);
          mark.style.setProperty(diffDecoration ? "--diff-highlight" : "--note-highlight", bg);
          mark.style.backgroundColor = bg;
          mark.appendChild(nodeOut);
          nodeOut = mark;
        }
        frag.appendChild(nodeOut);
      });
      tn.parentNode.replaceChild(frag, tn);
    }
    // After all marks exist: anchor = last mark in document order for each note
    finalizeNoteAnchors(root, matched);
  }

  function finalizeNoteAnchors(root, matched) {
    const want = {};
    (matched || []).forEach(function (n) {
      if (n.has_comment) {
        const ai = n.anchor_index != null ? n.anchor_index : 0;
        want[n.note_id + ":" + ai] = true;
      }
    });
    const byKey = {};
    Array.prototype.forEach.call(root.querySelectorAll("mark.note-hl[data-note]"), function (mark) {
      const id = mark.getAttribute("data-note");
      const ai = mark.getAttribute("data-anchor") || "0";
      const key = id + ":" + ai;
      if (!byKey[key]) byKey[key] = [];
      byKey[key].push(mark);
    });
    Object.keys(byKey).forEach(function (key) {
      if (!want[key]) return;
      const marks = byKey[key];
      marks.forEach(function (m) { m.removeAttribute("data-note-anchor"); });
      marks[marks.length - 1].setAttribute("data-note-anchor", "1");
    });
  }

  function applyMarksToPlainTextContainer(el, text, matched) {
    // For note comment bodies: render escaped text with nested marks
    const styles = new Array(text.length).fill(null);
    el.innerHTML = renderStyledPlain(text, styles, matched);
  }

  function latexRenderParts(raw) {
    let tex = String(raw || "");
    let display = false;
    if (tex.slice(0, 2) === "$$" && tex.slice(-2) === "$$" && tex.length >= 4) {
      tex = tex.slice(2, -2);
      display = true;
    } else if (tex.slice(0, 3) === "\\\\[" && tex.slice(-3) === "\\\\]") {
      tex = tex.slice(3, -3);
      display = true;
    } else if (tex.slice(0, 3) === "\\\\(" && tex.slice(-3) === "\\\\)") {
      tex = tex.slice(3, -3);
    } else if (tex.slice(0, 2) === "\\[" && tex.slice(-2) === "\\]") {
      tex = tex.slice(2, -2);
      display = true;
    } else if (tex.slice(0, 2) === "\\(" && tex.slice(-2) === "\\)") {
      tex = tex.slice(2, -2);
    } else if (tex.charAt(0) === "$" && tex.charAt(tex.length - 1) === "$" && tex.length >= 3) {
      tex = tex.slice(1, -1);
    } else if (tex.slice(0, 6) === "\\begin") {
      display = true;
    }
    return { tex: tex, display: display };
  }

  function latexInnerBounds(raw) {
    raw = String(raw || "");
    if (raw.slice(0, 2) === "$$" && raw.slice(-2) === "$$" && raw.length >= 4) {
      return { start: 2, end: raw.length - 2 };
    }
    if ((raw.slice(0, 3) === "\\\\[" && raw.slice(-3) === "\\\\]") ||
        (raw.slice(0, 3) === "\\\\(" && raw.slice(-3) === "\\\\)")) {
      return { start: 3, end: raw.length - 3 };
    }
    if ((raw.slice(0, 2) === "\\[" && raw.slice(-2) === "\\]") ||
        (raw.slice(0, 2) === "\\(" && raw.slice(-2) === "\\)")) {
      return { start: 2, end: raw.length - 2 };
    }
    if (raw.charAt(0) === "$" && raw.charAt(raw.length - 1) === "$" && raw.length >= 2) {
      return { start: 1, end: raw.length - 1 };
    }
    return { start: 0, end: raw.length };
  }

  function katexTextNodes(root, omitDeleted) {
    const nodes = [];
    if (!root) return nodes;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        const parent = node.parentElement;
        if (!node.nodeValue || !parent) return NodeFilter.FILTER_REJECT;
        if (omitDeleted && parent.closest && parent.closest(".noted-latex-diff-del")) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let node;
    while ((node = walker.nextNode())) nodes.push(node);
    return nodes;
  }

  function latexFragmentVisibleText(fragment) {
    fragment = String(fragment || "");
    if (!fragment || typeof katex === "undefined" || !katex || typeof katex.render !== "function") return "";
    const holder = document.createElement("span");
    try {
      katex.render(fragment, holder, { throwOnError: true, displayMode: false, strict: "ignore" });
    } catch (_error) {
      return "";
    }
    const html = holder.querySelector(".katex-html");
    return html ? html.textContent : "";
  }

  function wrapKatexTextRange(root, start, end, note) {
    const nodes = katexTextNodes(root, true);
    let offset = 0;
    let wrapped = false;
    nodes.forEach(function (node) {
      const value = node.nodeValue || "";
      const nodeStart = offset;
      const nodeEnd = nodeStart + value.length;
      offset = nodeEnd;
      const localStart = Math.max(0, start - nodeStart);
      const localEnd = Math.min(value.length, end - nodeStart);
      if (localEnd <= localStart || !node.parentNode) return;
      const fragment = document.createDocumentFragment();
      if (localStart) fragment.appendChild(document.createTextNode(value.slice(0, localStart)));
      const mark = document.createElement("mark");
      mark.className = "note-hl note-hl-math-partial";
      mark.setAttribute("data-note", String(note.note_id));
      mark.setAttribute("data-anchor", String(note.anchor_index != null ? note.anchor_index : 0));
      mark.style.backgroundColor = highlightBg(note);
      mark.appendChild(document.createTextNode(value.slice(localStart, localEnd)));
      fragment.appendChild(mark);
      if (localEnd < value.length) fragment.appendChild(document.createTextNode(value.slice(localEnd)));
      node.parentNode.replaceChild(fragment, node);
      wrapped = true;
    });
    return wrapped;
  }

  function markPartialLatexBinding(binding, note) {
    const raw = binding.tex;
    const bounds = latexInnerBounds(raw);
    const relativeStart = Math.max(bounds.start, note.start - binding.start);
    const relativeEnd = Math.min(bounds.end, note.end - binding.start);
    if (!(relativeEnd > relativeStart)) return false;
    if (relativeStart === bounds.start && relativeEnd === bounds.end) return false;
    const sourceFragment = raw.slice(relativeStart, relativeEnd);
    const visibleFragment = latexFragmentVisibleText(sourceFragment);
    if (!visibleFragment) return false;
    const sourceOccurrence = countNonOverlappingBefore(
      raw.slice(bounds.start, bounds.end),
      sourceFragment,
      relativeStart - bounds.start
    );
    let marked = false;
    Array.prototype.forEach.call(binding.el.querySelectorAll(".katex-html"), function (htmlRoot) {
      const text = katexTextNodes(htmlRoot, true).map(function (node) { return node.nodeValue; }).join("");
      let at = findNthInHaystack(text, visibleFragment, sourceOccurrence);
      if (at < 0) at = text.indexOf(visibleFragment);
      if (at >= 0 && wrapKatexTextRange(htmlRoot, at, at + visibleFragment.length, note)) marked = true;
    });
    return marked;
  }

  function latexDiffTrust(context) {
    return context.command === "\\htmlClass" &&
      /^(?:noted-latex-diff-add|noted-latex-diff-del|noted-latex-diff-keep|(?:noted-latex-diff-add|noted-latex-diff-del) noted-latex-diff-container)$/.test(context.class || "");
  }

  function renderedKatexNode(parts, options, className) {
    const holder = document.createElement("span");
    katex.render(parts.tex, holder, options);
    const node = holder.firstElementChild;
    if (!node) throw new Error("KaTeX produced no rendered node");
    node.classList.add(className);
    return node;
  }

  function renderWholeLatexDiffFallback(el, baseRaw, headRaw) {
    if (!el.parentNode) return;
    const fragment = document.createDocumentFragment();
    [["del", baseRaw], ["add", headRaw]].forEach(function (entry) {
      const mark = document.createElement("mark");
      mark.className = "diff-inline diff-inline-" + entry[0] + " latex-diff-whole";
      const span = document.createElement("span");
      span.className = "tex-math";
      span.setAttribute("data-tex", entry[1]);
      span.textContent = entry[1];
      mark.appendChild(span);
      fragment.appendChild(mark);
      const parts = latexRenderParts(entry[1]);
      try { katex.render(parts.tex, span, { throwOnError: false, displayMode: parts.display }); } catch (_error) {}
    });
    el.parentNode.replaceChild(fragment, el);
  }

  function typesetMath(scope) {
    if (typeof katex === "undefined" || !katex || typeof katex.render !== "function") return;
    const container = scope || document;
    container.querySelectorAll(".md-rendered .tex-math, .note-card-body .tex-math, .note-card-header .tex-math, .tex-math").forEach(function (el) {
      if (el.querySelector(".katex")) return;
      const raw = el.getAttribute("data-tex") || "";
      if (!raw) return;
      const diffRaw = el.getAttribute("data-latex-diff-tex");
      const parts = latexRenderParts(diffRaw || raw);
      if (diffRaw != null) {
        try {
          const diffOptions = {
            throwOnError: true,
            displayMode: parts.display,
            strict: "ignore",
            trust: latexDiffTrust,
          };
          const additionsRaw = el.getAttribute("data-latex-diff-additions-tex");
          if (additionsRaw != null) {
            const decoratedNode = renderedKatexNode(parts, diffOptions, "latex-diff-decorated");
            const additionsParts = latexRenderParts(additionsRaw);
            const additionsNode = renderedKatexNode(additionsParts, {
              throwOnError: true,
              displayMode: additionsParts.display,
              strict: "ignore",
            }, "latex-diff-additions-head");
            el.textContent = "";
            el.appendChild(decoratedNode);
            el.appendChild(additionsNode);
          } else {
            katex.render(parts.tex, el, diffOptions);
          }
        } catch (_error) {
          renderWholeLatexDiffFallback(el, el.getAttribute("data-latex-diff-base") || "", raw);
        }
        return;
      }
      try { katex.render(parts.tex, el, { throwOnError: false, displayMode: parts.display }); } catch (_error) {}
    });
  }

  // Wrap raw $...$ / $$...$$ in note bodies so data-tex is available (like markdown cells).
  function wrapTexMathSpans(html) {
    const re = /(\$\$[\s\S]+?\$\$)|(\$[^\$\n]+?\$)|(\\\[[\s\S]+?\\\])|(\\\([\s\S]+?\\\))/g;
    return html.replace(re, function (raw) {
      // Skip if already inside an attribute or tag we accidentally matched
      if (raw.indexOf("data-tex") >= 0) return raw;
      return '<span class="tex-math" data-tex="' + escapeHtml(raw) + '">' + raw + "</span>";
    });
  }

  // Notebook cells and note comments. JupyterLab parses GFM with marked, then sanitizes.
  // Prefer the shared converter when this page loaded IpynbToHtml; generated pages use marked directly.
  function commentMarkdownToHtml(src) {
    if (window.IpynbToHtml && typeof window.IpynbToHtml.markdownToHtml === "function") {
      return window.IpynbToHtml.markdownToHtml(String(src || ""));
    }
    return localCommentMarkdownToHtml(String(src || ""));
  }

  function localCommentMarkdownToHtml(src) {
    const api = globalThis.JupyterRemoveMath;
    const extracted = api && typeof api.removeMath === "function"
      ? api.removeMath(String(src || ""))
      : { text: String(src || ""), math: [] };
    const text = extracted.text;
    const maths = extracted.math;
    let html = "";
    if (typeof marked !== "undefined" && marked && typeof marked.parse === "function") {
      const parsed = marked.parse(text, { async: false, gfm: true, breaks: false });
      if (parsed && typeof parsed.then === "function") throw new Error("marked.parse returned a promise");
      html = sanitizeNotebookHtml(parsed);
    } else {
      html = "<p>" + escapeHtml(text) + "</p>";
    }
    if (api && typeof api.restoreMathSpans === "function") return api.restoreMathSpans(html, maths, escapeHtml);
    return html;
  }

  function cardHtml(n, bodyInner, depth) {
    const norm = normalizeNote(n, n.note_id);
    const pA = primaryAnchor(norm);
    const nest = (pA.target === "note") ? " note-card-nested" : "";
    const d = depth != null ? depth : 0;
    const cellAttr = (norm.cell_id != null && norm.cell_id !== "")
      ? (' data-cell-id="' + escapeHtml(String(norm.cell_id)) + '"') : "";
    const parentAttr = (pA.target === "note" && pA.parent_note_id != null) ? String(pA.parent_note_id) : "";
    const hdr = (norm.header && String(norm.header).trim()) || "";
    const copyIcon = '<svg class="note-action-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<rect x="9" y="9" width="11" height="11" rx="2"></rect>' +
      '<path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3"></path></svg>';
    const anchorIcon = '<svg class="note-action-icon note-action-icon-anchor" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<circle cx="12" cy="5" r="2"></circle><path d="M12 7v13M7 10h10M5 15c0 3 3 5 7 5s7-2 7-5M5 15l-3 3M19 15l3 3"></path></svg>';
    const copyActionsHtml = !state.showNoteCopyButtons ? "" : '<div class="note-card-actions" aria-label="Copy note">' +
      '<button type="button" data-copy-note="fields" aria-label="Copy note" title="Copy note">' + copyIcon + '</button>' +
      '<button type="button" data-copy-note="anchors" aria-label="Copy note with anchors" title="Copy note with anchors">' + copyIcon + anchorIcon + '</button>' +
      "</div>";
    const headerHtml = hdr
      ? ('<div class="note-card-header md-note"><div class="note-card-title">' + commentMarkdownToHtml(hdr) + "</div>" + copyActionsHtml + "</div>")
      : (copyActionsHtml ? '<div class="note-card-title-row-empty">' + copyActionsHtml + "</div>" : "");
    return (
      '<div class="note-card' + nest + '" id="note-comment-' + norm.note_id + '" data-note="' + norm.note_id +
      '" data-parent-note="' + parentAttr +
      '" data-depth="' + d + '"' + cellAttr +
      ' style="border-left-color:' + escapeHtml(safeHexColor(norm.color)) + ';--note-color:' + escapeHtml(safeHexColor(norm.color)) + '">' +
      headerHtml +
      '<div class="note-card-body annotatable-note md-note" data-note-body="' + norm.note_id + '">' +
      bodyInner + "</div>" +
      "</div>"
    );
  }

  function noteDepth(n, byId) {
    let d = 0;
    let cur = normalizeNote(n, n.note_id);
    const seen = {};
    while (true) {
      const pA = primaryAnchor(cur);
      if (pA.target !== "note" || pA.parent_note_id == null) break;
      if (seen[cur.note_id]) break;
      seen[cur.note_id] = true;
      d += 1;
      const p = byId[pA.parent_note_id];
      if (!p) break;
      cur = normalizeNote(p, p.note_id);
    }
    return d;
  }

  function rootCellForNote(n, byId) {
    let cur = normalizeNote(n, n.note_id);
    const seen = {};
    while (true) {
      const pA = primaryAnchor(cur);
      if (pA.target !== "note" || pA.parent_note_id == null) break;
      if (seen[cur.note_id]) break;
      seen[cur.note_id] = true;
      const p = byId[pA.parent_note_id];
      if (!p) break;
      cur = normalizeNote(p, p.note_id);
    }
    const anchors = cur.anchors || [primaryAnchor(cur)];
    for (let i = 0; i < anchors.length; i++) {
      if (anchors[i].target === "cell_range") {
        const start = cellIndexById(anchors[i].start_cell_id);
        const end = cellIndexById(anchors[i].end_cell_id);
        if (start >= 0 && end >= 0) return start <= end ? anchors[i].start_cell_id : anchors[i].end_cell_id;
      }
      if (anchors[i].cell_id != null && anchors[i].cell_id !== "") return anchors[i].cell_id;
    }
    return n.cell_id != null ? n.cell_id : null;
  }

  const AUTO_COLOR_PALETTE = [
    "#0072B2", "#D55E00", "#009E73", "#CC79A7",
    "#E69F00", "#56B4E9", "#B79F00", "#7A7A7A"
  ];

  // Full-severity Machado matrices. They operate on linear RGB; taking the
  // minimum OKLab distance across these views keeps the ranking conservative.
  const AUTO_COLOR_CVD_MATRICES = [
    null,
    [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
    [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]]
  ];

  function autoColorLinearRgb(color) {
    let hex = safeHexColor(color).slice(1);
    if (hex.length === 3) hex = hex.split("").map(function (c) { return c + c; }).join("");
    hex = hex.slice(0, 6);
    return [0, 2, 4].map(function (offset) {
      const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
    });
  }

  function autoColorSimulate(rgb, matrix) {
    if (!matrix) return rgb;
    return matrix.map(function (row) {
      return Math.max(0, Math.min(1, row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2]));
    });
  }

  function autoColorOklab(rgb) {
    const l = Math.cbrt(0.4122214708 * rgb[0] + 0.5363325363 * rgb[1] + 0.0514459929 * rgb[2]);
    const m = Math.cbrt(0.2119034982 * rgb[0] + 0.6806995451 * rgb[1] + 0.1073969566 * rgb[2]);
    const s = Math.cbrt(0.0883024619 * rgb[0] + 0.2817188376 * rgb[1] + 0.6299787005 * rgb[2]);
    return [
      0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
    ];
  }

  function autoColorDistance(a, b) {
    const rgbA = autoColorLinearRgb(a);
    const rgbB = autoColorLinearRgb(b);
    let minimum = Infinity;
    AUTO_COLOR_CVD_MATRICES.forEach(function (matrix) {
      const labA = autoColorOklab(autoColorSimulate(rgbA, matrix));
      const labB = autoColorOklab(autoColorSimulate(rgbB, matrix));
      const distance = Math.hypot(labA[0] - labB[0], labA[1] - labB[1], labA[2] - labB[2]);
      minimum = Math.min(minimum, distance);
    });
    return minimum;
  }

  function autoColorSetIntersects(a, b) {
    for (const value of a) if (b.has(value)) return true;
    return false;
  }

  function autoColorAnchorSpan(anchor) {
    const target = anchor.target || "cell";
    if (target !== "cell" && target !== "output" && target !== "note") return null;
    const text = anchorTextForRange(anchor);
    let start = Array.isArray(anchor.range) ? Number(anchor.range[0]) : -1;
    let end = Array.isArray(anchor.range) ? Number(anchor.range[1]) : -1;
    if (!(start >= 0 && end > start) && anchor.substring) {
      start = findNth(text, anchor.substring, anchor.occurrence || 0);
      end = start < 0 ? -1 : start + anchor.substring.length;
    }
    if (!(start >= 0 && end > start)) return null;
    const context = target === "note"
      ? "note:" + String(anchor.parent_note_id)
      : target + ":" + String(anchor.cell_id) + (target === "output" ? ":" + String(anchor.output_index || 0) : "");
    return { context: context, start: start, end: end };
  }

  function autoColorDescriptor(note, byId) {
    const norm = normalizeNote(note, note.note_id);
    const rootCell = rootCellForNote(norm, byId);
    const depth = noteDepth(norm, byId);
    const layers = new Set();
    const strong = new Set();
    const spans = [];
    const ranges = [];
    if (rootCell != null && rootCell !== "") layers.add("rail:" + String(rootCell) + ":" + depth);

    (norm.anchors || []).forEach(function (anchor) {
      const target = anchor.target || "cell";
      if (target === "cell_range") {
        const start = cellIndexById(anchor.start_cell_id);
        const end = cellIndexById(anchor.end_cell_id);
        if (start < 0 || end < 0) return;
        const low = Math.min(start, end);
        const high = Math.max(start, end);
        ranges.push({ start: low, end: high });
        for (let index = low; index <= high; index++) layers.add("content:" + index + ":0");
        for (let gap = low + 1; gap <= high; gap++) strong.add("cell-gap:" + gap);
        return;
      }
      if (target === "note") {
        const parent = byId[anchor.parent_note_id];
        const parentRoot = parent ? rootCellForNote(parent, byId) : rootCell;
        const parentDepth = parent ? noteDepth(parent, byId) : Math.max(0, depth - 1);
        const rootIndex = cellIndexById(parentRoot);
        if (rootIndex >= 0) layers.add("content:" + rootIndex + ":0");
        layers.add("nested:" + String(parentRoot) + ":" + parentDepth + ":" + (parentDepth + 1));
        strong.add("parent:" + String(anchor.parent_note_id));
      } else {
        const cellIndex = cellIndexById(anchor.cell_id);
        if (cellIndex >= 0) layers.add("content:" + cellIndex + ":0");
        if (target === "between_cells" && cellIndex >= 0) {
          const gap = cellIndex + (anchor.side === "below" ? 1 : 0);
          strong.add("cell-gap:" + gap);
        } else if (target === "between_lines" && cellIndex >= 0) {
          strong.add("line-gap:" + cellIndex + ":" + String(anchor.after_line != null ? anchor.after_line : 0));
        }
      }
      const span = autoColorAnchorSpan(anchor);
      if (span) spans.push(span);
    });

    return { note: note, norm: norm, rootCell: rootCell, depth: depth, layers: layers, strong: strong, spans: spans, ranges: ranges };
  }

  function autoColorConflictWeight(a, b) {
    let weight = autoColorSetIntersects(a.layers, b.layers) ? 2 : 0;
    if (autoColorSetIntersects(a.strong, b.strong)) return 3;
    for (let i = 0; i < a.ranges.length; i++) {
      for (let j = 0; j < b.ranges.length; j++) {
        if (a.ranges[i].start <= b.ranges[j].end && b.ranges[j].start <= a.ranges[i].end) return 3;
      }
    }
    for (let i = 0; i < a.spans.length; i++) {
      for (let j = 0; j < b.spans.length; j++) {
        if (a.spans[i].context === b.spans[j].context && a.spans[i].start < b.spans[j].end && b.spans[j].start < a.spans[i].end) return 3;
      }
    }
    return weight;
  }

  function recolorAutoNotes() {
    if (!state.autoColorNotes) return false;
    const list = notes();
    if (!list.length) return false;
    const byId = Object.create(null);
    list.forEach(function (note) { byId[note.note_id] = note; });
    const descriptors = list.map(function (note) { return autoColorDescriptor(note, byId); });
    const edges = descriptors.map(function () { return []; });
    for (let i = 0; i < descriptors.length; i++) {
      for (let j = i + 1; j < descriptors.length; j++) {
        const weight = autoColorConflictWeight(descriptors[i], descriptors[j]);
        if (!weight) continue;
        edges[i].push({ index: j, weight: weight });
        edges[j].push({ index: i, weight: weight });
      }
    }

    const documentOrder = list.map(function (_, index) { return index; }).sort(function (a, b) {
      return cmpDocOrder(list[a], list[b], byId);
    });
    const orderRank = Object.create(null);
    documentOrder.forEach(function (index, rank) { orderRank[index] = rank; });
    const assigned = Object.create(null);
    const unassigned = new Set();
    descriptors.forEach(function (descriptor, index) {
      if (descriptor.norm.color_mode === "manual") assigned[index] = safeHexColor(descriptor.norm.color);
      else unassigned.add(index);
    });

    function nextVertex() {
      let best = null;
      unassigned.forEach(function (index) {
        const neighborColors = new Set();
        let weightedDegree = 0;
        edges[index].forEach(function (edge) {
          weightedDegree += edge.weight;
          if (assigned[edge.index]) neighborColors.add(assigned[edge.index].toLowerCase());
        });
        const score = { index: index, saturation: neighborColors.size, degree: weightedDegree, order: orderRank[index] };
        if (!best || score.saturation > best.saturation ||
            (score.saturation === best.saturation && score.degree > best.degree) ||
            (score.saturation === best.saturation && score.degree === best.degree && score.order < best.order) ||
            (score.saturation === best.saturation && score.degree === best.degree && score.order === best.order && String(list[index].note_id) < String(list[best.index].note_id))) {
          best = score;
        }
      });
      return best && best.index;
    }

    function paletteUsage(color) {
      const want = color.toLowerCase();
      return Object.keys(assigned).reduce(function (count, index) {
        return count + (assigned[index].toLowerCase() === want ? 1 : 0);
      }, 0);
    }

    function candidateScore(index, color, paletteIndex) {
      let collision = 0;
      let minimum = Infinity;
      let total = 0;
      let count = 0;
      edges[index].forEach(function (edge) {
        const neighbor = assigned[edge.index];
        if (!neighbor) return;
        const distance = autoColorDistance(color, neighbor);
        if (safeHexColor(color).toLowerCase() === safeHexColor(neighbor).toLowerCase()) collision += edge.weight;
        minimum = Math.min(minimum, distance);
        total += edge.weight * distance;
        count++;
      });
      return { color: color, collision: collision, minimum: count ? minimum : Infinity, total: total, usage: paletteUsage(color), paletteIndex: paletteIndex };
    }

    function betterCandidate(a, b) {
      if (!b) return true;
      const epsilon = 1e-12;
      if (a.collision !== b.collision) return a.collision < b.collision;
      if (Math.abs(a.minimum - b.minimum) > epsilon) return a.minimum > b.minimum;
      if (Math.abs(a.total - b.total) > epsilon) return a.total > b.total;
      if (a.usage !== b.usage) return a.usage < b.usage;
      return a.paletteIndex < b.paletteIndex;
    }

    while (unassigned.size) {
      const index = nextVertex();
      let best = null;
      AUTO_COLOR_PALETTE.forEach(function (color, paletteIndex) {
        const candidate = candidateScore(index, color, paletteIndex);
        if (betterCandidate(candidate, best)) best = candidate;
      });
      assigned[index] = best.color;
      unassigned.delete(index);
    }

    let changed = false;
    descriptors.forEach(function (descriptor, index) {
      if (descriptor.norm.color_mode === "manual") return;
      if (safeHexColor(descriptor.note.color).toLowerCase() !== assigned[index].toLowerCase()) changed = true;
      descriptor.note.color = assigned[index];
      descriptor.note.color_mode = "auto";
    });
    return changed;
  }

  function anchorSourceStart(a, byId) {
    const t = a.target || "cell";
    if (t === "cell_range") return 0;
    if (t === "between_cells") return 0;
    if (t === "between_lines") {
      const src = cellSource(a.cell_id);
      let off = 0;
      const want = a.after_line != null ? a.after_line : 0;
      for (let i = 0; i < want; i++) {
        const nl = src.indexOf("\n", off);
        if (nl < 0) return Number.MAX_SAFE_INTEGER;
        off = nl + 1;
      }
      const nl = src.indexOf("\n", off);
      return nl < 0 ? off : nl;
    }
    if (t === "cell") {
      const src = cellSource(a.cell_id);
      if (Array.isArray(a.range)) return a.range[0];
      if (Array.isArray(a.range)) return a.range[0];
      const idx = findNth(src, a.substring, a.occurrence || 0);
      return idx < 0 ? Number.MAX_SAFE_INTEGER : idx;
    }
    if (t === "output") {
      const src = outputText(a.cell_id, a.output_index);
      const idx = findNth(src, a.substring, a.occurrence || 0);
      return idx < 0 ? Number.MAX_SAFE_INTEGER : idx;
    }
    const parent = byId[a.parent_note_id];
    if (!parent || !parent.comment) return Number.MAX_SAFE_INTEGER;
    const idx = findNth(parent.comment, a.substring, a.occurrence || 0);
    return idx < 0 ? Number.MAX_SAFE_INTEGER : idx;
  }

  function anchorDocOrderKey(norm, a, byId, seen) {
    const t = a.target || "cell";
    if (t === "cell_range") {
      const start = cellIndexById(a.start_cell_id);
      const end = cellIndexById(a.end_cell_id);
      if (start < 0 || end < 0) return [999999, 9, 999999, 0];
      return [(start + end) / 2, 0, 0, 0];
    }
    const cellOrd = a.cell_id != null ? cellIndexById(a.cell_id) : 999999;
    const ord = cellOrd >= 0 ? cellOrd : 999999;
    if (t === "cell") {
      // A substring shares the between-lines axis. Line -1 put every
      // cell anchor above every gap marker in that cell.
      const start = anchorSourceStart(a, byId);
      const line = start === Number.MAX_SAFE_INTEGER
        ? Number.MAX_SAFE_INTEGER
        : selectionLineIndex(cellSource(a.cell_id), start);
      return [ord, 0, line, start];
    }
    if (t === "output") {
      const oi = a.output_index != null ? a.output_index : 999999;
      return [ord, 1, oi, anchorSourceStart(a, byId)];
    }
    if (t === "between_lines") {
      return [ord, 0, a.after_line != null ? a.after_line : 0, anchorSourceStart(a, byId)];
    }
    if (t === "between_cells") {
      const linePos = Number(a.line);
      const vertical = Number.isFinite(linePos) ? linePos : 0;
      const signed = a.side === "below" ? vertical : -vertical;
      return [ord, a.side === "above" ? -1 : 2, signed, 0];
    }
    const parent = byId[a.parent_note_id];
    if (!parent) {
      return [999999, 9, 999999, anchorSourceStart(a, byId)];
    }
    const parentKey = noteDocOrderKey(parent, byId, seen);
    return [parentKey[0], parentKey[1], parentKey[2], anchorSourceStart(a, byId)];
  }

  function noteDocOrderKey(n, byId, seen) {
    const norm = normalizeNote(n, n.note_id);
    const noteKey = String(norm.note_id);
    if (seen && seen[noteKey]) {
      return [999999, 9, 999999, 999999, norm.note_id];
    }
    const path = Object.assign({}, seen || {});
    path[noteKey] = true;
    const anchors = norm.anchors && norm.anchors.length
      ? norm.anchors
      : [primaryAnchor(norm)];
    const anchorKeys = anchors.map(function (a) {
      return anchorDocOrderKey(norm, a, byId, path);
    });
    // Use the centroid of every logical anchor position. Anchor attachment
    // order must not affect where a note sits in the document sequence.
    const midpoint = [0, 0, 0, 0];
    anchorKeys.forEach(function (key) {
      for (let i = 0; i < midpoint.length; i++) {
        const value = Number(key[i]);
        midpoint[i] += Number.isFinite(value) ? value : 999999;
      }
    });
    for (let i = 0; i < midpoint.length; i++) midpoint[i] /= anchorKeys.length;
    midpoint.push(norm.note_id);
    return midpoint;
  }

  function cmpDocOrder(a, b, byId) {
    const ka = noteDocOrderKey(a, byId);
    const kb = noteDocOrderKey(b, byId);
    for (let i = 0; i < ka.length; i++) {
      if (ka[i] !== kb[i]) return ka[i] < kb[i] ? -1 : 1;
    }
    return 0;
  }

  function rebuildCellNotesRails() {
    document.querySelectorAll(".notes-cascade").forEach(function (cascade) {
      cascade.innerHTML = "";
    });
    const byId = {};
    notes().forEach(function (n) { byId[n.note_id] = n; });

    const commentNotes = notes().filter(function (n) {
      const hdr = n.header && String(n.header).trim();
      const c = n.comment && String(n.comment).trim();
      return !!(hdr || c);
    });

    const byCell = {};
    commentNotes.forEach(function (n) {
      const cell = rootCellForNote(n, byId);
      if (cell == null || cell === "") return;
      if (!byCell[cell]) byCell[cell] = [];
      byCell[cell].push(n);
    });

    document.querySelectorAll(".notes-cascade").forEach(function (cascade) {
      const cellKey = cascade.getAttribute("data-cell-id") || cascade.getAttribute("data-cell");
      if (!byCell[cellKey]) byCell[cellKey] = [];
    });

    Object.keys(byCell).forEach(function (cellKey) {
      const cascade = document.getElementById("notes-cascade-" + cellKey);
      if (!cascade) return;
      const list = byCell[cellKey].slice().sort(function (a, b) {
        return cmpDocOrder(a, b, byId);
      });
      let maxDepth = 0;
      const depths = {};
      list.forEach(function (n) {
        const d = noteDepth(n, byId);
        depths[n.note_id] = d;
        if (d > maxDepth) maxDepth = d;
      });
      for (let d = 0; d <= maxDepth; d++) {
        const rail = document.createElement("aside");
        rail.className = "cell-notes-rail";
        rail.setAttribute("data-depth", String(d));
        rail.setAttribute("data-cell-id", cellKey);
        rail.id = "cell-notes-" + cellKey + "-d" + d;
        cascade.appendChild(rail);
      }
      list.forEach(function (n) {
        const d = depths[n.note_id];
        const rail = cascade.querySelector('.cell-notes-rail[data-depth="' + d + '"]');
        if (!rail) return;
        const matchedKids = matchAnchorsOnText(n.comment, notes(), function (a) {
          return a.target === "note" && a.parent_note_id === n.note_id;
        });
        const bodyInner = commentMarkdownToHtml(n.comment || "");
        rail.insertAdjacentHTML("beforeend", cardHtml(n, bodyInner, d));
        if (matchedKids.length) {
          const bodyEl = rail.querySelector('#note-comment-' + n.note_id + ' .note-card-body');
          if (bodyEl) {
            typesetMath(bodyEl);
            applyMarksToRenderedRoot(bodyEl, n.comment || "", matchedKids);
          }
        }
      });
    });
  }

  function medianSorted(values) {
    const s = values.slice().sort(function (a, b) { return a - b; });
    const n = s.length;
    if (!n) return 0;
    if (n % 2) return s[(n - 1) >> 1];
    return (s[n / 2 - 1] + s[n / 2]) / 2;
  }

  /** Isotonic L1 (PAVA + medians): nondecreasing z minimizing Σ|z_i − t_i|. */
  function isotonicL1(targets) {
    const blocks = [];
    for (let i = 0; i < targets.length; i++) {
      blocks.push({ values: [targets[i]] });
      while (blocks.length >= 2) {
        const a = blocks[blocks.length - 2];
        const b = blocks[blocks.length - 1];
        if (medianSorted(a.values) <= medianSorted(b.values)) break;
        a.values = a.values.concat(b.values);
        blocks.pop();
      }
    }
    const out = [];
    blocks.forEach(function (b) {
      const m = medianSorted(b.values);
      for (let k = 0; k < b.values.length; k++) out.push(m);
    });
    return out;
  }

  /**
   * Place tops to minimize Σ|top_i − targetTop_i| subject to
   * top_{i+1} ≥ top_i + height_i + gap and top_i ≥ 0 (doc order preserved).
   * Via shift transform + isotonic L1.
   */
  function packTopsMinL1(targetTops, heights, gap) {
    const n = targetTops.length;
    if (!n) return [];
    const S = new Array(n);
    S[0] = 0;
    for (let i = 1; i < n; i++) {
      S[i] = S[i - 1] + heights[i - 1] + gap;
    }
    const shifted = targetTops.map(function (t, i) { return t - S[i]; });
    const z = isotonicL1(shifted);
    const tops = z.map(function (zi, i) { return zi + S[i]; });
    // Floor at 0, then re-enforce separations (keeps feasibility).
    if (tops[0] < 0) tops[0] = 0;
    for (let i = 1; i < n; i++) {
      const minTop = tops[i - 1] + heights[i - 1] + gap;
      if (tops[i] < minTop) tops[i] = minTop;
      if (tops[i] < 0) tops[i] = 0;
    }
    return tops;
  }

  function markAnchorMidY(mark, originTop) {
    const a = mark.getBoundingClientRect();
    const mcs = getComputedStyle(mark);
    const isBetween = mark.classList && mark.classList.contains("between-lines-mark");
    let band = a.height;
    if (!band || band < 1) {
      band = isBetween ? 3 : (parseFloat(mcs.lineHeight) || (parseFloat(mcs.fontSize) || 14) * 1.2);
    } else if (!isBetween) {
      const lineH = parseFloat(mcs.lineHeight) || (parseFloat(mcs.fontSize) || 14) * 1.2;
      band = Math.min(lineH, a.height);
    }
    return a.top + band / 2 - originTop;
  }

  function textAnchorMarks(anchor) {
    const noteId = anchor.getAttribute("data-note");
    const anchorIndex = anchor.getAttribute("data-anchor") || "0";
    let marks = [];
    if (noteId != null) {
      marks = Array.prototype.slice.call(
        document.querySelectorAll(
          'mark.note-hl[data-note="' + noteId + '"][data-anchor="' + anchorIndex + '"]'
        )
      ).filter(function (mark) {
        return !(mark.classList && (
          mark.classList.contains("between-lines-mark") ||
          mark.classList.contains("between-cells-mark")
        ));
      });
    }
    if (!marks.length) marks = [anchor];
    return marks;
  }

  function selectionLineBoxes(anchor) {
    const rects = [];
    textAnchorMarks(anchor).forEach(function (mark) {
      const list = mark.getClientRects();
      for (let i = 0; i < list.length; i++) {
        const r = list[i];
        if (r.width < 0.5 && r.height < 0.5) continue;
        rects.push(r);
      }
    });
    if (!rects.length) rects.push(anchor.getBoundingClientRect());
    const lines = [];
    rects.forEach(function (r) {
      let line = null;
      for (let i = 0; i < lines.length; i++) {
        const overlap = Math.min(lines[i].bottom, r.bottom) - Math.max(lines[i].top, r.top);
        if (overlap > Math.min(lines[i].bottom - lines[i].top, r.height) * 0.5) {
          line = lines[i];
          break;
        }
      }
      if (!line) {
        lines.push({ top: r.top, bottom: r.bottom, right: r.right });
      } else {
        line.top = Math.min(line.top, r.top);
        line.bottom = Math.max(line.bottom, r.bottom);
        line.right = Math.max(line.right, r.right);
      }
    });
    return lines;
  }

  // Right edge of the text line that contains lineBox, inside the anchor's block.
  function textLineEndX(anchor, lineBox) {
    const root = anchor.closest(
      "[data-role='cell-source'], .md-rendered, .output-body, .annotatable-output, pre.source"
    ) || anchor.parentElement;
    let maxRight = lineBox.right;
    if (!root) return maxRight;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let node = walker.nextNode();
    while (node) {
      if (node.nodeValue && node.nodeValue.trim()) {
        const range = document.createRange();
        range.selectNodeContents(node);
        const list = range.getClientRects();
        for (let i = 0; i < list.length; i++) {
          const r = list[i];
          if (r.width < 0.5) continue;
          const overlap = Math.min(r.bottom, lineBox.bottom) - Math.max(r.top, lineBox.top);
          const band = Math.min(lineBox.bottom - lineBox.top, r.height);
          if (band > 0 && overlap > band * 0.5 && r.right > maxRight) maxRight = r.right;
        }
      }
      node = walker.nextNode();
    }
    return maxRight;
  }

  // When the note sits on the selection's line, leave from that line's upper-right
  // corner and run horizontally to the end of the text line. Otherwise return
  // null and the connector keeps the midpoint curve.
  function sameHeightConnectorRun(anchor, noteViewportY) {
    const lines = selectionLineBoxes(anchor);
    let line = null;
    const slack = 2;
    for (let i = 0; i < lines.length; i++) {
      const box = lines[i];
      if (noteViewportY >= box.top - slack && noteViewportY <= box.bottom + slack) {
        if (!line || Math.abs((box.top + box.bottom) / 2 - noteViewportY) <
            Math.abs((line.top + line.bottom) / 2 - noteViewportY)) {
          line = box;
        }
      }
    }
    if (!line) return null;
    return {
      x: line.right,
      y: line.top,
      xRun: textLineEndX(anchor, line)
    };
  }

  function collectAllAnchorMarks(noteId) {
    // Document-wide: anchors in other cells contribute to the mass center.
    let marks = Array.prototype.slice.call(
      document.querySelectorAll('mark.note-hl[data-note="' + noteId + '"][data-note-anchor="1"]')
    );
    if (!marks.length) {
      marks = Array.prototype.slice.call(
        document.querySelectorAll('mark.note-hl[data-note="' + noteId + '"]')
      );
    }
    return marks.filter(function (mark) {
      let node = mark;
      while (node && node.nodeType === 1) {
        const cs = getComputedStyle(node);
        if (cs.display === "none" || cs.visibility === "hidden") return false;
        node = node.parentElement;
      }
      return true;
    });
  }

  function collapsedOutputAnchorRanges(noteId, visibleMarks) {
    const visibleAnchors = Object.create(null);
    (visibleMarks || []).forEach(function (mark) {
      visibleAnchors[mark.getAttribute("data-anchor") || "0"] = true;
    });
    const ranges = [];
    Array.prototype.forEach.call(
      document.querySelectorAll('mark.note-hl[data-note="' + noteId + '"]'),
      function (mark) {
        const body = mark.closest && mark.closest(".output-collapse-body");
        const collapse = body && body.parentElement;
        if (!collapse || !collapse.classList.contains("is-tall") || collapse.classList.contains("is-open")) return;
        const anchorIndex = mark.getAttribute("data-anchor") || "0";
        if (visibleAnchors[anchorIndex]) return;
        const duplicate = ranges.some(function (range) {
          return range.collapse === collapse && range.anchorIndex === anchorIndex;
        });
        if (duplicate) return;
        const toggle = directChildWithClass(collapse, "output-collapse-toggle");
        if (toggle) ranges.push({ collapse: collapse, toggle: toggle, anchorIndex: anchorIndex });
      }
    );
    return ranges;
  }

  const CELL_RANGE_ROUTE_LANE_SPACING = 11;
  const CELL_RANGE_ROUTE_TRANSITION_HEIGHT = 8;

  function collectCellRangeRoutes() {
    const pairs = Object.create(null);
    const eventGroups = Object.create(null);
    const stacks = Array.prototype.slice.call(document.querySelectorAll(".cells-stack"));
    const marks = Array.prototype.slice.call(
      document.querySelectorAll(".cell-range-boundary[data-note][data-anchor][data-range-boundary]")
    );
    function eventKeyForMark(mark) {
      const row = mark.closest && mark.closest(".cell-row");
      const stack = row && row.closest && row.closest(".cells-stack");
      if (!row || !stack) return "mark:" + marks.indexOf(mark);
      // The multi-notebook grader wraps rows in task sections after the
      // notebook has initially rendered.  Keep route ordering based on the
      // document order of all rows, not only direct children of the stack.
      const rows = Array.prototype.slice.call(stack.querySelectorAll(".cell-row"));
      const rowIndex = rows.indexOf(row);
      const gapIndex = rowIndex + (mark.getAttribute("data-side") === "below" ? 1 : 0);
      return stacks.indexOf(stack) + ":" + gapIndex;
    }
    marks.forEach(function (mark) {
      const noteId = mark.getAttribute("data-note") || "";
      const anchorIndex = mark.getAttribute("data-anchor") || "0";
      const key = noteId + ":" + anchorIndex;
      const boundary = mark.getAttribute("data-range-boundary");
      const eventKey = eventKeyForMark(mark);
      const rect = mark.getBoundingClientRect();
      const centerY = rect.top + Math.max(rect.height, 1) / 2;
      if (!eventGroups[eventKey]) eventGroups[eventKey] = { total: 0, count: 0 };
      eventGroups[eventKey].total += centerY;
      eventGroups[eventKey].count += 1;
      if (!pairs[key]) pairs[key] = { key: key, noteId: noteId, anchorIndex: anchorIndex };
      if (boundary === "start" || boundary === "end") {
        pairs[key][boundary] = mark;
        pairs[key][boundary + "EventKey"] = eventKey;
      }
    });
    return Object.keys(pairs).map(function (key) {
      const pair = pairs[key];
      if (!pair.start || !pair.end) return null;
      const startGroup = eventGroups[pair.startEventKey];
      const endGroup = eventGroups[pair.endEventKey];
      const startY = startGroup.total / startGroup.count;
      const endY = endGroup.total / endGroup.count;
      return {
        key: key,
        noteId: pair.noteId,
        anchorIndex: pair.anchorIndex,
        topY: Math.min(startY, endY),
        bottomY: Math.max(startY, endY)
      };
    }).filter(Boolean).sort(function (a, b) {
      if (a.topY !== b.topY) return a.topY - b.topY;
      if (a.noteId !== b.noteId) return a.noteId < b.noteId ? -1 : 1;
      return Number(a.anchorIndex) - Number(b.anchorIndex);
    });
  }

  function cellRangeRouteLaneAt(routes, route, y) {
    const active = routes.filter(function (candidate) {
      return candidate.topY < y && y < candidate.bottomY;
    });
    const index = active.indexOf(route);
    return index < 0 ? 0 : active.length - 1 - index;
  }

  function cellRangeRoutedStem(routes, route, fromY, toY, svgTop, baseX) {
    if (!route || toY <= fromY) return "";
    const fromGlobal = svgTop + fromY;
    const toGlobal = svgTop + toY;
    const events = [];
    routes.forEach(function (candidate) {
      [candidate.topY, candidate.bottomY].forEach(function (eventY) {
        if (eventY > fromGlobal && eventY < toGlobal && events.indexOf(eventY) < 0) events.push(eventY);
      });
    });
    events.sort(function (a, b) { return a - b; });
    let d = "";
    events.forEach(function (eventGlobal, eventIndex) {
      const eventY = eventGlobal - svgTop;
      const beforeX = baseX + cellRangeRouteLaneAt(routes, route, eventGlobal - 0.01) * CELL_RANGE_ROUTE_LANE_SPACING;
      const afterX = baseX + cellRangeRouteLaneAt(routes, route, eventGlobal + 0.01) * CELL_RANGE_ROUTE_LANE_SPACING;
      if (beforeX === afterX) return;
      const previousGlobal = eventIndex > 0 ? events[eventIndex - 1] : fromGlobal;
      const nextGlobal = eventIndex + 1 < events.length ? events[eventIndex + 1] : toGlobal;
      const half = Math.min(
        CELL_RANGE_ROUTE_TRANSITION_HEIGHT,
        (eventGlobal - previousGlobal) / 2,
        (nextGlobal - eventGlobal) / 2
      );
      if (half <= 0) return;
      d += " L " + beforeX + " " + (eventY - half) +
        " C " + beforeX + " " + eventY + ", " + afterX + " " + eventY + ", " + afterX + " " + (eventY + half);
    });
    const endX = baseX + cellRangeRouteLaneAt(routes, route, toGlobal - 0.01) * CELL_RANGE_ROUTE_LANE_SPACING;
    return d + " L " + endX + " " + toY;
  }


  function layoutNoteCards() {
    const rows = Array.prototype.slice.call(document.querySelectorAll(".cell-row"));
    const isNarrow = window.matchMedia && window.matchMedia("(max-width: 900px)").matches;
    if (isNarrow) {
      rows.forEach(function (row) {
        row.querySelectorAll(".cell-notes-rail").forEach(function (rail) { rail.style.minHeight = "0px"; });
        row.querySelectorAll(".note-card").forEach(function (card) { card.style.top = ""; });
        const svg = row.querySelector("svg.cell-connectors");
        if (svg) while (svg.firstChild) svg.removeChild(svg.firstChild);
      });
      applySelectedNoteVisuals();
      if (typeof updateNoteNav === "function") updateNoteNav();
      return;
    }

    const stack = document.querySelector(".cells-stack") || document.body;
    const stackRect = stack.getBoundingClientRect();
    const GAP = 4;
    const byIdLayout = {};
    notes().forEach(function (n) { byIdLayout[n.note_id] = n; });
    const byDepth = {};

    rows.forEach(function (row) {
      row.querySelectorAll(".cell-notes-rail").forEach(function (rail) {
        rail.style.minHeight = "0px";
        const depth = rail.getAttribute("data-depth") || "0";
        if (!byDepth[depth]) byDepth[depth] = [];
        rail.querySelectorAll(":scope > .note-card").forEach(function (card) {
          byDepth[depth].push({ card: card, rail: rail, row: row });
        });
      });
    });

    Object.keys(byDepth).forEach(function (depth) {
      const group = byDepth[depth];
      const items = group.map(function (entry) {
        const id = entry.card.getAttribute("data-note");
        const marks = collectAllAnchorMarks(id);
        const collapsedOutputRanges = collapsedOutputAnchorRanges(id, marks);
        const bodyEl = entry.card.querySelector(".note-card-body");
        const headerEl = entry.card.querySelector(".note-card-header");
        let firstLineH = 0;
        if (bodyEl) {
          const csb = getComputedStyle(bodyEl);
          firstLineH = parseFloat(csb.lineHeight) || (parseFloat(csb.fontSize) || 13) * 1.4;
        }
        if (!firstLineH) {
          const cs = getComputedStyle(entry.card);
          firstLineH = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) || 13) * 1.4;
        }
        let headerBand = 0;
        if (headerEl) {
          const hs = getComputedStyle(headerEl);
          headerBand = headerEl.offsetHeight + (parseFloat(hs.marginBottom) || 0);
        }
        let targetTop = Math.max(0, entry.row.getBoundingClientRect().top - stackRect.top);
        const positionAnchors = marks.concat(collapsedOutputRanges.map(function (range) { return range.toggle; }));
        if (positionAnchors.length) {
          let sumMid = 0;
          positionAnchors.forEach(function (mark) { sumMid += markAnchorMidY(mark, stackRect.top); });
          const firstVisibleLineOffset = Math.min(entry.card.offsetHeight / 2, 14);
          targetTop = (sumMid / positionAnchors.length) - firstVisibleLineOffset;
        }
        return { entry: entry, targetTop: targetTop, height: Math.max(entry.card.offsetHeight, 40) };
      });
      // Rendered geometry is authoritative on wide layouts: order cards by
      // the same all-anchor centroid that determines their preferred top.
      items.sort(function (a, b) {
        if (a.targetTop !== b.targetTop) return a.targetTop - b.targetTop;
        const na = byIdLayout[parseInt(a.entry.card.getAttribute("data-note"), 10)];
        const nb = byIdLayout[parseInt(b.entry.card.getAttribute("data-note"), 10)];
        if (!na || !nb) return 0;
        return cmpDocOrder(na, nb, byIdLayout);
      });
      const tops = packTopsMinL1(
        items.map(function (it) { return it.targetTop; }),
        items.map(function (it) { return it.height; }),
        GAP
      );
      items.forEach(function (it, i) {
        const rowTop = it.entry.row.getBoundingClientRect().top - stackRect.top;
        it.entry.card.style.top = (tops[i] - rowTop) + "px";
      });
    });

    const cellRangeRoutes = collectCellRangeRoutes();
    const cellRangeRoutesByKey = Object.create(null);
    cellRangeRoutes.forEach(function (route) { cellRangeRoutesByKey[route.key] = route; });

    rows.forEach(function (row) {
      const svg = row.querySelector("svg.cell-connectors");
      if (!svg) return;
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      row.querySelectorAll(".cell-notes-rail").forEach(function (rail) {
        rail.style.minHeight = "0px";
      });
      const rowRect = row.getBoundingClientRect();
      const segments = [];
      let minY = 0;
      let maxY = Math.max(row.offsetHeight, 1);
      let maxX = Math.max(row.offsetWidth, 1);
      row.querySelectorAll(".note-card").forEach(function (card) {
        const id = card.getAttribute("data-note");
        const connectorOpacity = noteOpacity(byIdLayout[id]);
        let marks = collectAllAnchorMarks(id);
        const collapsedOutputRanges = collapsedOutputAnchorRanges(id, marks);
        if (!marks.length && !collapsedOutputRanges.length) {
          const fallback = document.querySelector('mark.note-hl[data-note="' + id + '"]');
          if (fallback) marks = [fallback];
        }
        const rangeBoundaryPairs = Object.create(null);
        function queueConnector(anchor) {
          if (!anchor) return;
          const a = anchor.getBoundingClientRect();
          const c = card.getBoundingClientRect();
          const isBetween = anchor.classList && anchor.classList.contains("between-lines-mark");
          const band = (a.height >= 1) ? a.height : (isBetween ? 3 : Math.max(a.height, 1));
          const x2 = c.left - rowRect.left;
          const y2 = c.top + Math.min(c.height / 2, 14) - rowRect.top;
          let x1 = a.right - rowRect.left;
          let y1 = a.top + Math.max(band, 1) / 2 - rowRect.top;
          let xRun = null;
          if (!isBetween) {
            const run = sameHeightConnectorRun(anchor, y2 + rowRect.top);
            if (run) {
              x1 = run.x - rowRect.left;
              y1 = run.y - rowRect.top;
              // A rendered formula can report an internal text line wider than
              // its fitted highlight. Never let that run pass the note card
              // and force the connector to bend backward behind the card.
              xRun = Math.min(run.xRun - rowRect.left, x2);
            }
          }
          minY = Math.min(minY, y1, y2);
          maxY = Math.max(maxY, y1, y2);
          maxX = Math.max(maxX, x1, x2);
          if (xRun != null) maxX = Math.max(maxX, xRun);
          segments.push({
            x1: x1, y1: y1, x2: x2, y2: y2, xRun: xRun, isBetween: isBetween, band: band,
            noteId: String(id),
            anchorIndex: anchor.getAttribute("data-anchor") || "0",
            opacity: connectorOpacity,
            color: getComputedStyle(card).getPropertyValue("--note-color").trim() || "#888"
          });
        }
        function queueCollapsedOutputRange(range) {
          const bounds = range.toggle.getBoundingClientRect();
          const cardBounds = card.getBoundingClientRect();
          if (!(bounds.width > 0) || !(bounds.height > 0)) return;
          const rootFontSize = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
          const strokeWidth = Math.max(3, state.noteConnectorThickness * rootFontSize);
          const computed = getComputedStyle(range.toggle);
          const radius = Math.max(0, Math.min(
            bounds.height / 2,
            parseFloat(computed.borderTopLeftRadius) || parseFloat(computed.borderRadius) || 0
          ));
          const topY = bounds.top - rowRect.top;
          const bottomY = bounds.bottom - rowRect.top;
          const x1 = bounds.right - rowRect.left;
          const x2 = cardBounds.left - rowRect.left;
          const y2 = cardBounds.top + Math.min(cardBounds.height / 2, 14) - rowRect.top;
          minY = Math.min(minY, topY, bottomY, y2);
          maxY = Math.max(maxY, topY, bottomY, y2);
          maxX = Math.max(maxX, x1, x2);
          segments.push({
            isRangeBrace: true,
            isCollapsedOutputRange: true,
            x1: x1,
            y1: topY,
            yBottom: bottomY,
            x2: x2,
            y2: y2,
            topLineX: bounds.left - rowRect.left + radius,
            bottomLineX: bounds.left - rowRect.left + radius,
            topCornerRadius: radius,
            bottomCornerRadius: radius,
            rangeStrokeWidth: strokeWidth,
            noteId: String(id),
            anchorIndex: range.anchorIndex,
            routeKey: "",
            opacity: connectorOpacity,
            color: getComputedStyle(card).getPropertyValue("--note-color").trim() || "#888"
          });
        }
        marks.forEach(function (anchor) {
          if (anchor && anchor.classList && anchor.classList.contains("cell-range-boundary")) {
            const anchorIndex = anchor.getAttribute("data-anchor") || "0";
            const boundary = anchor.getAttribute("data-range-boundary");
            if (!rangeBoundaryPairs[anchorIndex]) rangeBoundaryPairs[anchorIndex] = {};
            if (boundary === "start" || boundary === "end") {
              rangeBoundaryPairs[anchorIndex][boundary] = anchor;
              return;
            }
          }
          queueConnector(anchor);
        });
        collapsedOutputRanges.forEach(queueCollapsedOutputRange);
        Object.keys(rangeBoundaryPairs).forEach(function (anchorIndex) {
          const pair = rangeBoundaryPairs[anchorIndex];
          if (!pair.start || !pair.end) {
            queueConnector(pair.start || pair.end);
            return;
          }
          const startRect = pair.start.getBoundingClientRect();
          const endRect = pair.end.getBoundingClientRect();
          const cardRect = card.getBoundingClientRect();
          const startStrokeWidth = parseFloat(getComputedStyle(pair.start).getPropertyValue("--range-boundary-thickness")) || startRect.height;
          const endStrokeWidth = parseFloat(getComputedStyle(pair.end).getPropertyValue("--range-boundary-thickness")) || endRect.height;
          const startY = startRect.top + Math.max(startRect.height, 1) / 2 - rowRect.top;
          const endY = endRect.top + Math.max(endRect.height, 1) / 2 - rowRect.top;
          const startLeft = startRect.left - rowRect.left;
          const endLeft = endRect.left - rowRect.left;
          const startCornerRadius = Math.max(0, (parseFloat(getComputedStyle(pair.start).getPropertyValue("--radius")) || 0) - startStrokeWidth / 2);
          const endCornerRadius = Math.max(0, (parseFloat(getComputedStyle(pair.end).getPropertyValue("--radius")) || 0) - endStrokeWidth / 2);
          const startsOnTop = startY <= endY;
          const topY = startsOnTop ? startY : endY;
          const bottomY = startsOnTop ? endY : startY;
          const x1 = Math.max(startRect.right, endRect.right) - rowRect.left;
          const x2 = cardRect.left - rowRect.left;
          const y2 = cardRect.top + Math.min(cardRect.height / 2, 14) - rowRect.top;
          minY = Math.min(minY, topY, bottomY, y2);
          maxY = Math.max(maxY, topY, bottomY, y2);
          maxX = Math.max(maxX, x1, x2);
          segments.push({
            isRangeBrace: true,
            x1: x1,
            y1: Math.min(topY, bottomY),
            yBottom: Math.max(topY, bottomY),
            x2: x2,
            y2: y2,
            topLineX: startsOnTop ? startLeft : endLeft,
            bottomLineX: startsOnTop ? endLeft : startLeft,
            topCornerRadius: startsOnTop ? startCornerRadius : endCornerRadius,
            bottomCornerRadius: startsOnTop ? endCornerRadius : startCornerRadius,
            rangeStrokeWidth: Math.max(startStrokeWidth, endStrokeWidth, 1),
            noteId: String(id),
            anchorIndex: anchorIndex,
            rangeTopBoundary: startsOnTop ? "start" : "end",
            rangeBottomBoundary: startsOnTop ? "end" : "start",
            rangeTopY: topY,
            rangeBottomY: bottomY,
            routeKey: String(id) + ":" + anchorIndex,
            opacity: connectorOpacity,
            color: getComputedStyle(card).getPropertyValue("--note-color").trim() || "#888"
          });
        });
      });
      const top = minY;
      const height = Math.max(1, maxY - top);
      const width = Math.max(1, maxX);
      svg.removeAttribute("viewBox");
      svg.setAttribute("width", String(width));
      svg.setAttribute("height", String(height));
      svg.style.left = "0";
      svg.style.top = top + "px";
      svg.style.width = width + "px";
      svg.style.height = height + "px";
      svg.style.overflow = "visible";
      segments.forEach(function (seg) {
        const y1 = seg.y1 - top;
        const y2 = seg.y2 - top;
        let d;
        if (seg.isRangeBrace) {
          const yBottom = seg.yBottom - top;
          const yMid = (y1 + yBottom) / 2;
          const span = Math.max(1, yBottom - y1);
          const available = Math.max(1, seg.x2 - seg.x1);
          const depth = Math.max(4, Math.min(14, available * 0.48));
          const xCurve = seg.x1 + depth * 0.58;
          const radius = Math.max(3, Math.min(18, span * 0.16));
          const route = cellRangeRoutesByKey[seg.routeKey];
          const svgTop = rowRect.top + top;
          const upperY = yMid - radius;
          const lowerY = yMid + radius;
          const topX = xCurve + (route ? cellRangeRouteLaneAt(cellRangeRoutes, route, svgTop + y1 + radius + 0.01) : 0) * CELL_RANGE_ROUTE_LANE_SPACING;
          const upperX = xCurve + (route ? cellRangeRouteLaneAt(cellRangeRoutes, route, svgTop + upperY - 0.01) : 0) * CELL_RANGE_ROUTE_LANE_SPACING;
          const lowerX = xCurve + (route ? cellRangeRouteLaneAt(cellRangeRoutes, route, svgTop + lowerY + 0.01) : 0) * CELL_RANGE_ROUTE_LANE_SPACING;
          const bottomX = xCurve + (route ? cellRangeRouteLaneAt(cellRangeRoutes, route, svgTop + yBottom - radius - 0.01) : 0) * CELL_RANGE_ROUTE_LANE_SPACING;
          const middleLane = route ? cellRangeRouteLaneAt(cellRangeRoutes, route, svgTop + yMid) : 0;
          const xCusp = seg.x1 + depth + middleLane * CELL_RANGE_ROUTE_LANE_SPACING;
          const connectorMid = (xCusp + seg.x2) / 2;
          d = "M " + (seg.topLineX - seg.topCornerRadius) + " " + (y1 + seg.topCornerRadius) +
            " Q " + (seg.topLineX - seg.topCornerRadius) + " " + y1 + ", " + seg.topLineX + " " + y1 +
            " L " + seg.x1 + " " + y1 +
            " C " + topX + " " + y1 + ", " + topX + " " + (y1 + radius * 0.35) + ", " + topX + " " + (y1 + radius) +
            cellRangeRoutedStem(cellRangeRoutes, route, y1 + radius, upperY, svgTop, xCurve) +
            " C " + upperX + " " + upperY + ", " + upperX + " " + (yMid - radius * 0.35) + ", " + xCusp + " " + yMid +
            " C " + lowerX + " " + (yMid + radius * 0.35) + ", " + lowerX + " " + lowerY + ", " + lowerX + " " + lowerY +
            cellRangeRoutedStem(cellRangeRoutes, route, lowerY, yBottom - radius, svgTop, xCurve) +
            " C " + bottomX + " " + (yBottom - radius * 0.35) + ", " + bottomX + " " + yBottom + ", " + seg.x1 + " " + yBottom +
            " L " + seg.bottomLineX + " " + yBottom +
            " Q " + (seg.bottomLineX - seg.bottomCornerRadius) + " " + yBottom + ", " + (seg.bottomLineX - seg.bottomCornerRadius) + " " + (yBottom - seg.bottomCornerRadius) +
            " M " + xCusp + " " + yMid +
            " C " + connectorMid + " " + yMid + ", " + connectorMid + " " + y2 + ", " + seg.x2 + " " + y2;
        } else if (seg.xRun != null && seg.xRun > seg.x1 + 1) {
          const mid = (seg.xRun + seg.x2) / 2;
          d = "M " + seg.x1 + " " + y1 + " L " + seg.xRun + " " + y1 +
            " C " + mid + " " + y1 + ", " + mid + " " + y2 + ", " + seg.x2 + " " + y2;
        } else {
          const mid = (seg.x1 + seg.x2) / 2;
          d = "M " + seg.x1 + " " + y1 + " C " + mid + " " + y1 + ", " + mid + " " + y2 + ", " + seg.x2 + " " + y2;
        }
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("class", "note-connector-line");
        path.setAttribute("d", d);
        path.setAttribute("stroke", seg.color);
        path.setAttribute("stroke-opacity", String(seg.opacity));
        const hitPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
        hitPath.setAttribute("class", "note-connector-hit");
        hitPath.setAttribute("d", d);
        const lineGroup = document.createElementNS("http://www.w3.org/2000/svg", "g");
        lineGroup.setAttribute("class", "note-connector-group" +
          (seg.isRangeBrace ? " cell-range-brace" : "") +
          (seg.isCollapsedOutputRange ? " collapsed-output-brace" : ""));
        lineGroup.setAttribute("data-note", seg.noteId);
        lineGroup.setAttribute("data-anchor", seg.anchorIndex);
        lineGroup.setAttribute("role", "button");
        lineGroup.setAttribute("tabindex", "0");
        lineGroup.setAttribute("aria-label", "Go to note anchor " + (Number(seg.anchorIndex) + 1));
        lineGroup.setAttribute("aria-keyshortcuts", "Enter Space");
        lineGroup.setAttribute("title", "← Left click: go to anchor · Right click: go to note →");
        if (seg.isRangeBrace) {
          lineGroup.style.setProperty("--cell-range-brace-thickness", seg.rangeStrokeWidth + "px");
          lineGroup.style.setProperty("--cell-range-brace-selected-width", (seg.rangeStrokeWidth * 1.6) + "px");
          lineGroup.setAttribute("data-range-top-boundary", seg.rangeTopBoundary || "start");
          lineGroup.setAttribute("data-range-bottom-boundary", seg.rangeBottomBoundary || "end");
          // Keep the boundary positions in the SVG's own coordinate system.
          // Viewport coordinates become stale as soon as the notebook scrolls.
          lineGroup.setAttribute("data-range-top-y", String(seg.rangeTopY - top));
          lineGroup.setAttribute("data-range-bottom-y", String(seg.rangeBottomY - top));
        }
        lineGroup.appendChild(hitPath);
        lineGroup.appendChild(path);
        svg.appendChild(lineGroup);
      });
    });
    applySelectedNoteVisuals();
    if (typeof updateNoteNav === "function") updateNoteNav();
  }

  function betweenAnchorsForCell(cellId) {
    const out = [];
    notes().forEach(function (n) {
      const norm = normalizeNote(n, n.note_id);
      (norm.anchors || []).forEach(function (a, ai) {
        if (a.target !== "between_lines" || a.cell_id !== cellId) return;
        out.push({
          note_id: norm.note_id,
          anchor_index: ai,
          after_line: a.after_line != null ? a.after_line : 0,
          side: a.side,
          color: norm.color,
          opacity: noteOpacity(norm),
          has_comment: !!((norm.header && String(norm.header).trim()) || (norm.comment && String(norm.comment).trim())),
          note: Object.assign({}, norm, { side: a.side })
        });
      });
    });
    return out;
  }

  function sourceOffsetAfterLine(source, afterLine) {
    let off = 0;
    const want = afterLine != null ? afterLine : 0;
    if (want < 0) return 0;
    for (let i = 0; i < want; i++) {
      const nl = source.indexOf("\n", off);
      if (nl < 0) return source.length;
      off = nl + 1;
    }
    const nl = source.indexOf("\n", off);
    return nl < 0 ? source.length : nl;
  }

  function domPointForSourceOffset(root, sourceOffset) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let remaining = Math.max(0, sourceOffset);
    let node = walker.nextNode();
    while (node) {
      const len = node.nodeValue ? node.nodeValue.length : 0;
      if (remaining <= len) {
        const range = document.createRange();
        try {
          range.setStart(node, Math.min(remaining, len));
          range.setEnd(node, Math.min(remaining, len));
          const rects = range.getClientRects();
          const r = rects.length ? rects[0] : range.getBoundingClientRect();
          if (r && (r.height || r.width || r.top)) return r;
        } catch (e) { /* fall through */ }
        break;
      }
      remaining -= len;
      node = walker.nextNode();
    }
    return null;
  }

  function gapTopRelativeToRoot(root, source, afterLine) {
    const cs = getComputedStyle(root);
    const lineHeight = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) || 16) * 1.45;
    const padTop = parseFloat(cs.paddingTop) || 0;
    const lineCount = source.length ? source.split("\n").length : 1;
    let after = afterLine != null ? afterLine : 0;
    if (after < -1) after = -1;
    if (after > lineCount - 1) after = lineCount - 1;
    const rootRect = root.getBoundingClientRect();
    // before first line — pin to top of first line / padding
    if (after < 0) {
      const point0 = domPointForSourceOffset(root, 0);
      if (point0) return Math.max(0, point0.top - rootRect.top - 1.5);
      return Math.max(0, padTop - 1.5);
    }
    const off = sourceOffsetAfterLine(source, after);
    const point = domPointForSourceOffset(root, Math.min(off, Math.max(0, source.length - 1)));
    if (point) {
      // Place bar at the bottom of the line before the gap (top of the newline),
      // or at the bottom of the last line when after_line === lineCount - 1.
      return point.top + (point.height || 0) - rootRect.top - 1.5;
    }
    return padTop + (after + 1) * lineHeight - 1.5;
  }

  // Overlay markers — never inject into source HTML (avoids blank lines / spacing).
  function placeBetweenMarkersAbsolute(root, source, cellId) {
    if (!root) return;
    root.querySelectorAll(".between-lines-mark").forEach(function (el) { el.remove(); });
    const marks = betweenAnchorsForCell(cellId);
    if (!marks.length) return;
    const cs = getComputedStyle(root);
    if (cs.position === "static") root.style.position = "relative";
    marks.forEach(function (b) {
      const el = document.createElement("mark");
      el.className = "between-lines-mark note-hl";
      el.setAttribute("data-note", String(b.note_id));
      el.setAttribute("data-anchor", String(b.anchor_index));
      if (b.has_comment) el.setAttribute("data-note-anchor", "1");
      el.setAttribute("data-between", "1");
      if (b.note && (b.note.side === "above" || b.note.side === "below")) {
        el.setAttribute("data-side", b.note.side);
      }
      const bg = highlightBg(b);
      el.style.setProperty("--between-color", bg);
      el.style.backgroundColor = bg;
      el.style.left = "0";
      el.style.right = "auto";
      el.style.width = root.clientWidth + "px";
      var projectedAfter = b.after_line;
      if (typeof rightAfterLineToDisplay === "function") {
        var viewDiff = (typeof diffViewForRoot === "function") ? diffViewForRoot(cellId, root).diff : null;
        projectedAfter = rightAfterLineToDisplay(cellId, source, viewDiff, b.after_line);
      }
      el.style.top = gapTopRelativeToRoot(root, source, projectedAfter) + "px";
      root.appendChild(el);
    });
  }

  function normalizedCellRange(anchor) {
    if (!anchor || anchor.target !== "cell_range") return null;
    const start = cellIndexById(anchor.start_cell_id);
    const end = cellIndexById(anchor.end_cell_id);
    if (start < 0 || end < 0) return null;
    return start <= end
      ? { start: start, end: end, startCellId: String(anchor.start_cell_id), endCellId: String(anchor.end_cell_id) }
      : { start: end, end: start, startCellId: String(anchor.end_cell_id), endCellId: String(anchor.start_cell_id) };
  }

  function cellRangeOverlapDepth() {
    const events = [];
    notes().forEach(function (n) {
      const norm = normalizeNote(n, n.note_id);
      (norm.anchors || []).forEach(function (anchor) {
        const range = normalizedCellRange(anchor);
        if (!range) return;
        events.push({ at: range.start, delta: 1 });
        events.push({ at: range.end, delta: -1 });
      });
    });
    events.sort(function (a, b) {
      if (a.at !== b.at) return a.at - b.at;
      return b.delta - a.delta;
    });
    let active = 0;
    let maximum = 0;
    events.forEach(function (event) {
      active += event.delta;
      maximum = Math.max(maximum, active);
    });
    return maximum;
  }

  function betweenCellAnchors() {
    const out = [];
    notes().forEach(function (n) {
      const norm = normalizeNote(n, n.note_id);
      (norm.anchors || []).forEach(function (a, ai) {
        if (a.target === "cell_range") {
          const range = normalizedCellRange(a);
          if (!range) return;
          [
            { cell_id: range.startCellId, side: "above", range_boundary: "start" },
            { cell_id: range.endCellId, side: "below", range_boundary: "end" }
          ].forEach(function (boundary) {
            out.push({
              note_id: norm.note_id,
              anchor_index: ai,
              anchor_count: norm.anchors.length,
              cell_id: boundary.cell_id,
              side: boundary.side,
              line: 0,
              range_boundary: boundary.range_boundary,
              range_start: range.start,
              range_end: range.end,
              color: norm.color,
              opacity: noteOpacity(norm),
              has_comment: !!((norm.header && String(norm.header).trim()) || (norm.comment && String(norm.comment).trim()))
            });
          });
          return;
        }
        if (a.target !== "between_cells" || a.cell_id == null || a.cell_id === "") return;
        out.push({
          note_id: norm.note_id,
          anchor_index: ai,
          cell_id: String(a.cell_id),
          side: a.side === "above" ? "above" : "below",
          line: a.line != null && a.line !== "" && Number.isFinite(Number(a.line)) ? Math.max(0, Number(a.line) | 0) : 0,
          color: norm.color,
          opacity: noteOpacity(norm),
          has_comment: !!((norm.header && String(norm.header).trim()) || (norm.comment && String(norm.comment).trim()))
        });
      });
    });
    return out;
  }

  // Bar in the flex gap around a cell row. Same mark contract as between-lines
  // (mark.note-hl) so cards and connectors line up with it.
  function betweenCellLinePos(b) {
    const line = Number(b.line);
    return Number.isFinite(line) ? line : 0;
  }

  function compareBetweenCellAnchors(a, b) {
    // Lines above the gap come first, ordered by vertical position.
    // Lines below the gap follow, ordered by minus vertical position, so a
    // lower line ranks earlier in the list of anchors between the two cells.
    const groupA = a.side === "below" ? 0 : 1;
    const groupB = b.side === "below" ? 0 : 1;
    if (groupA !== groupB) return groupA - groupB;
    const lineA = betweenCellLinePos(a);
    const lineB = betweenCellLinePos(b);
    if (lineA !== lineB) return groupA === 0 ? lineA - lineB : lineB - lineA;
    if (a.range_boundary && b.range_boundary && a.range_boundary === b.range_boundary) {
      // Outer starts precede inner starts; inner ends precede outer ends.
      // For identical ranges, more-anchored notes take the outer position.
      const nestingDirection = a.range_boundary === "start" ? 1 : -1;
      const oppositeA = nestingDirection === 1 ? Number(a.range_end) : Number(a.range_start);
      const oppositeB = nestingDirection === 1 ? Number(b.range_end) : Number(b.range_start);
      if (oppositeA !== oppositeB) return oppositeB - oppositeA;
      const anchorCountA = Number(a.anchor_count) || 0;
      const anchorCountB = Number(b.anchor_count) || 0;
      if (anchorCountA !== anchorCountB) return nestingDirection * (anchorCountB - anchorCountA);
      if (a.note_id !== b.note_id) return nestingDirection * (a.note_id < b.note_id ? -1 : 1);
      return nestingDirection * ((a.anchor_index | 0) - (b.anchor_index | 0));
    }
    if (a.note_id !== b.note_id) return a.note_id < b.note_id ? -1 : 1;
    return (a.anchor_index | 0) - (b.anchor_index | 0);
  }

  function placeBetweenCellMarkers() {
    document.querySelectorAll(".between-cells-mark").forEach(function (el) { el.remove(); });
    document.querySelectorAll(".cell-row").forEach(function (row) {
      row.style.marginTop = "";
      row.style.marginBottom = "";
    });
    const overlapDepth = cellRangeOverlapDepth();
    const extraGap = Math.max(0, overlapDepth - 1) * CELL_RANGE_ROUTE_LANE_SPACING + "px";
    const rootStyle = document.documentElement.style;
    if (rootStyle && typeof rootStyle.setProperty === "function") rootStyle.setProperty("--range-brace-extra-gap", extraGap);
    else if (rootStyle) rootStyle["--range-brace-extra-gap"] = extraGap;
    const marks = betweenCellAnchors();
    const rootFontSize = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    if (!marks.length) return;
    const bar = Math.max(3, state.noteConnectorThickness * rootFontSize);
    document.querySelectorAll(".cells-stack").forEach(function (stack) {
      // A host page may group rows inside additional task wrappers.  The
      // between-cell markers still belong to the same ordered cell sequence.
      const rows = Array.prototype.slice.call(stack.querySelectorAll(".cell-row"));
      if (!rows.length) return;
      const idToIndex = Object.create(null);
      rows.forEach(function (row, i) {
        const id = row.getAttribute("data-cell-id") || "";
        if (id && idToIndex[id] == null) idToIndex[id] = i;
      });
      const gaps = [];
      for (let g = 0; g <= rows.length; g++) gaps.push([]);
      marks.forEach(function (b) {
        const idx = idToIndex[b.cell_id];
        if (idx == null) return;
        if (b.side === "above") gaps[idx].push(b);
        else gaps[idx + 1].push(b);
      });
      const baseGap = parseFloat(getComputedStyle(stack).rowGap || getComputedStyle(stack).gap) || 0;
      gaps.forEach(function (group, gapIndex) {
        if (!group.length) return;
        group.sort(compareBetweenCellAnchors);
        const pitch = bar * 2;
        const extra = group.length * pitch;
        const lead = gapIndex > 0 && gapIndex < rows.length ? baseGap : 0;
        const marginRow = gapIndex === 0 ? rows[0] : rows[gapIndex - 1];
        if (gapIndex === 0) marginRow.style.marginTop = extra + "px";
        else marginRow.style.marginBottom = extra + "px";
        group.forEach(function (b, slot) {
          const owner = b.side === "above" ? rows[gapIndex] : rows[gapIndex - 1];
          if (!owner) return;
          if (getComputedStyle(owner).position === "static") owner.style.position = "relative";
          const section = owner.querySelector("section.cell") || owner;
          const el = document.createElement("mark");
          el.className = "between-cells-mark between-lines-mark note-hl";
          if (b.range_boundary) el.classList.add("cell-range-boundary");
          el.setAttribute("data-note", String(b.note_id));
          el.setAttribute("data-anchor", String(b.anchor_index));
          if (b.has_comment) el.setAttribute("data-note-anchor", "1");
          el.setAttribute("data-between-cells", "1");
          el.setAttribute("data-side", b.side);
          if (b.range_boundary) el.setAttribute("data-range-boundary", b.range_boundary);
          const bg = b.range_boundary ? safeHexColor(b.color) : highlightBg(b);
          el.style.setProperty("--between-color", bg);
          el.style.backgroundColor = bg;
          if (b.range_boundary) {
            el.style.setProperty("--between-cell-opacity", String(0.85 * noteOpacity(b)));
            el.style.setProperty("--range-boundary-thickness", bar + "px");
          }
          el.style.position = "absolute";
          el.style.height = bar + "px";
          // The bar takes one thickness. The other thickness, and the
          // preexisting row gap, are split equally above and below it.
          const pad = (pitch - bar) / 2;
          const gapPad = lead / 2;
          const ownerHeight = owner.getBoundingClientRect().height;
          el.style.top = (b.side === "below"
            ? ownerHeight + gapPad + slot * pitch + pad
            : slot * pitch + pad + gapPad - extra - lead) + "px";
          el.style.left = section.offsetLeft + "px";
          el.style.right = "auto";
          el.style.width = Math.max(section.offsetWidth, 1) + "px";
          owner.appendChild(el);
        });
      });
    });
  }

  function diffMetadataForCell(cellId) {
    const idx = cellIndexById(cellId);
    if (idx < 0) return null;
    const cell = state.notebook.cells[idx];
    const root = cell && cell.metadata && cell.metadata.ipynb_to_html;
    return (root && root.diff) || null;
  }

  function readableMarkdownDiffView(cellId, source, diff) {
    const meta = diffMetadataForCell(cellId);
    const stored = diff && diff.readable_source;
    if (meta && meta.markdown && stored && stored.source != null) {
      return { source: String(stored.source), diff: stored };
    }
    return null;
  }

  function diffViewForRoot(cellId, root) {
    const diff = diffMetadataForCell(cellId);
    if (!diff) return { source: cellSource(cellId), diff: null };
    if (root && root.classList && (
      root.classList.contains("markdown-diff-rendered") ||
      (root.closest && root.closest(".markdown-diff-head-view"))
    )) {
      return { source: String(diff.right_source || ""), diff: null };
    }
    const view = root && root.closest ? root.closest(".diff-source-view") : null;
    if (view && view.classList.contains("diff-filtered-source") && diff.variants && diff.variants.filtered) {
      const filtered = diff.variants.filtered;
      return readableMarkdownDiffView(cellId, String(filtered.source || ""), filtered) ||
        { source: String(filtered.source || ""), diff: filtered };
    }
    if (view && view.classList.contains("diff-additions-source") && diff.variants && diff.variants.additions) {
      const filtered = diff.variants.filtered;
      const readable = filtered && readableMarkdownDiffView(
        cellId,
        String(filtered.source || ""),
        filtered
      );
      return readable ? additionsVariant(readable.source, readable.diff) :
        { source: String(diff.variants.additions.source || ""), diff: diff.variants.additions };
    }
    if (root && root.classList && root.classList.contains("diff-right-source")) {
      return { source: String(diff.right_source || ""), diff: null };
    }
    return readableMarkdownDiffView(cellId, cellSource(cellId), diff) ||
      { source: cellSource(cellId), diff: diff };
  }

  function activeDiffSourceForCell(cellId) {
    const diff = diffMetadataForCell(cellId);
    if (!diff) return cellSource(cellId);
    const mode = document.body.getAttribute("data-diff-mode") || "full";
    if (mode === "filtered" && diff.variants && diff.variants.filtered) {
      const filtered = diff.variants.filtered;
      const readable = readableMarkdownDiffView(cellId, String(filtered.source || ""), filtered);
      return readable ? readable.source : String(filtered.source || "");
    }
    if (mode === "additions" && diff.variants && diff.variants.additions) {
      const filtered = diff.variants.filtered;
      const readable = filtered && readableMarkdownDiffView(cellId, String(filtered.source || ""), filtered);
      const additions = readable && additionsVariant(readable.source, readable.diff);
      return additions ? additions.source : String(diff.variants.additions.source || "");
    }
    if (mode === "off") return String(diff.right_source || "");
    const readable = readableMarkdownDiffView(cellId, cellSource(cellId), diff);
    return readable ? readable.source : cellSource(cellId);
  }

  function studentSourceForCell(cellId) {
    const diff = diffMetadataForCell(cellId);
    if (diff && diff.right_source != null) return String(diff.right_source);
    const target = newNotebookTargetForCell(cellId);
    const targetCell = target && exportCellById(target.cellId);
    if (targetCell) return joinText(targetCell.source);
    return cellSource(cellId);
  }

  function diffProjectionToRight(displaySource, diff, rightSource) {
    displaySource = String(displaySource || "");
    rightSource = String(rightSource || "");
    if (!diff || !Array.isArray(diff.lines)) return null;
    const included = new Array(displaySource.length).fill(true);
    const lines = displaySource.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    let offset = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const status = diff.lines[i] || " ";
      if (status === "-") {
        for (let j = offset; j < offset + line.length; j++) included[j] = false;
      } else if (status === "~") {
        const runs = (diff.inline_runs && diff.inline_runs[i]) || [];
        for (let ri = 0; ri < runs.length; ri++) {
          const run = runs[ri];
          if (!run || run.status !== "-") continue;
          const a = Math.max(0, Math.min(line.length, Number(run.start) || 0));
          const b = Math.max(a, Math.min(line.length, Number(run.end) || 0));
          for (let j = offset + a; j < offset + b; j++) included[j] = false;
        }
      }
      const newline = offset + line.length;
      if (newline < displaySource.length && status === "-") included[newline] = false;
      offset = newline + 1;
    }
    let projected = "";
    const displayForProjected = [];
    for (let i = 0; i < displaySource.length; i++) {
      if (!included[i]) continue;
      displayForProjected.push(i);
      projected += displaySource[i];
    }
    if (projected === rightSource + "\n" && displayForProjected.length) {
      displayForProjected.pop();
      projected = projected.slice(0, -1);
    }
    const rightForDisplay = new Array(displaySource.length).fill(-1);
    const displayForRight = new Array(rightSource.length).fill(-1);
    let rightOffset = 0;
    for (let i = 0; i < projected.length; i++) {
      const found = rightSource.indexOf(projected.charAt(i), rightOffset);
      if (found < 0) {
        if (i === projected.length - 1 && projected.charAt(i) === "\n") break;
        return null;
      }
      const displayOffset = displayForProjected[i];
      rightForDisplay[displayOffset] = found;
      displayForRight[found] = displayOffset;
      rightOffset = found + 1;
    }
    return {
      rightForDisplay: rightForDisplay,
      displayForRight: displayForRight,
      displayRangeToRight: function (start, end) {
        let first = -1, last = -1;
        for (let i = Math.max(0, start); i < Math.min(end, rightForDisplay.length); i++) {
          const ri = rightForDisplay[i];
          if (ri < 0) continue;
          if (first < 0) first = ri;
          last = ri;
        }
        return first < 0 ? null : { start: first, end: last + 1 };
      },
      rightRangeToDisplay: function (start, end) {
        if (!(end > start) || start < 0 || end > displayForRight.length) return null;
        let first = -1, last = -1;
        for (let i = start; i < end; i++) {
          const di = displayForRight[i];
          if (di < 0) continue;
          if (first < 0) first = di;
          last = di;
        }
        return first < 0 ? null : { start: first, end: last + 1 };
      },
      rightOffsetToDisplay: function (offset) {
        if (!displayForRight.length) return -1;
        offset = Math.max(0, Math.min(offset | 0, displayForRight.length - 1));
        if (displayForRight[offset] >= 0) return displayForRight[offset];
        for (let distance = 1; distance < displayForRight.length; distance++) {
          const before = offset - distance;
          const after = offset + distance;
          if (before >= 0 && displayForRight[before] >= 0) return displayForRight[before];
          if (after < displayForRight.length && displayForRight[after] >= 0) return displayForRight[after];
        }
        return -1;
      }
    };
  }

  function occurrenceAtOffset(source, substring, offset) {
    if (!substring || source.slice(offset, offset + substring.length) !== substring) return 0;
    let count = 0, at = 0;
    while (true) {
      const found = source.indexOf(substring, at);
      if (found < 0 || found >= offset) return count;
      count++;
      at = found + substring.length;
    }
  }

  function projectDiffAnchorToRight(anchor, displaySource, diff, rightSource) {
    displaySource = String(displaySource || "");
    rightSource = String(rightSource || "");
    if (anchor && anchor._projectedRightSource === rightSource) return true;
    const substring = String(anchor && anchor.substring || "");
    const occurrence = Math.max(0, Number(anchor && anchor.occurrence) || 0);
    let start = -1;
    let end = -1;
    if (Array.isArray(anchor.range) && anchor.range.length >= 2) {
      start = anchor.range[0] | 0;
      end = anchor.range[1] | 0;
      if (start < 0 || end <= start || end > displaySource.length) { start = -1; end = -1; }
    }
    if (!(end > start)) {
      if (!substring) return false;
      start = findNth(displaySource, substring, occurrence);
      if (start < 0) return false;
      end = start + substring.length;
    }
    const projection = diffProjectionToRight(displaySource, diff, rightSource);
    if (!projection) return false;
    const range = projection.displayRangeToRight(start, end);
    if (!range || range.end <= range.start) return false;
    const projected = rightSource.slice(range.start, range.end);
    if (!projected) return false;
    anchor.substring = projected;
    anchor.range = [range.start, range.end];
    anchor.occurrence = occurrenceAtOffset(rightSource, projected, range.start);
    anchor._projectedRightSource = rightSource;
    return true;
  }

  function selectionAnchorInStudentSource(cellId, anchor, displaySource, displayDiff) {
    if (!anchor) return null;
    const target = newNotebookTargetForCell(cellId);
    if (!target) return null;
    const rightSource = studentSourceForCell(cellId);
    displaySource = String(displaySource || "");
    if (displaySource !== rightSource) {
      if (!projectDiffAnchorToRight(anchor, displaySource, displayDiff, rightSource)) return null;
    } else {
      const start = Array.isArray(anchor.range) ? Math.max(0, Number(anchor.range[0]) || 0) : -1;
      const end = Array.isArray(anchor.range) ? Math.min(rightSource.length, Number(anchor.range[1]) || 0) : -1;
      if (!(end > start)) return null;
      anchor.substring = rightSource.slice(start, end);
      if (!anchor.substring) return null;
      anchor.range = [start, end];
      anchor.occurrence = occurrenceAtOffset(rightSource, anchor.substring, start);
    }
    anchor.cell_id = target.cellId;
    return anchor;
  }

  function anchorRangeText(source, anchor) {
    if (!anchor || !Array.isArray(anchor.range) || anchor.range.length < 2) return "";
    const start = anchor.range[0] | 0;
    const end = anchor.range[1] | 0;
    if (start < 0 || end <= start || end > source.length) return "";
    return source.slice(start, end);
  }

  function rightAfterLineToDisplay(cellId, displaySource, diff, afterLine) {
    const meta = diffMetadataForCell(cellId);
    const rightSource = meta && meta.right_source != null ? String(meta.right_source) : "";
    displaySource = String(displaySource || "");
    if (!rightSource || !diff || displaySource === rightSource) return afterLine;
    const projection = diffProjectionToRight(displaySource, diff, rightSource);
    if (!projection || !projection.displayForRight.length) return afterLine;
    const rightLines = rightSource.split("\n");
    let rightOffset = 0;
    if (afterLine >= 0) {
      const line = Math.min(afterLine | 0, Math.max(0, rightLines.length - 1));
      for (let i = 0; i < line; i++) rightOffset += rightLines[i].length + 1;
      rightOffset += rightLines[line].length;
      rightOffset = Math.max(0, Math.min(rightOffset, Math.max(0, rightSource.length - 1)));
    }
    const displayOffset = projection.rightOffsetToDisplay(rightOffset);
    if (displayOffset == null || displayOffset < 0) return afterLine;
    if (afterLine < 0) {
      const lineNo = displaySource.slice(0, displayOffset).split("\n").length - 1;
      return displayOffset === 0 || displaySource.charAt(displayOffset - 1) === "\n" ? lineNo - 1 : lineNo;
    }
    const displayLines = displaySource.split("\n");
    let acc = 0;
    for (let i = 0; i < displayLines.length; i++) {
      const lineEnd = acc + displayLines[i].length;
      if (displayOffset <= lineEnd) return i;
      acc = lineEnd + 1;
    }
    return Math.max(0, displayLines.length - 1);
  }

  function matchDiffAnchorsOnText(cellId, displaySource, diff, noteList, predicate) {
    const meta = diffMetadataForCell(cellId);
    const rightSource = meta ? String(meta.right_source || "") : displaySource;
    if (!diff || displaySource === rightSource) {
      return matchAnchorsOnText(displaySource, noteList, predicate);
    }
    const projection = diffProjectionToRight(displaySource, diff, rightSource);
    if (!projection) return [];
    return matchAnchorsOnText(rightSource, noteList, predicate).map(function (matched) {
      const range = projection.rightRangeToDisplay(matched.start, matched.end);
      return range ? Object.assign({}, matched, { start: range.start, end: range.end }) : null;
    }).filter(Boolean);
  }

  function diffRootIsVisible(root) {
    if (!root || typeof window.getComputedStyle !== "function") return true;
    const view = root.closest && root.closest(".diff-source-view");
    return window.getComputedStyle(view || root).display !== "none";
  }

  function diffDecorationsForCell(cellId, source, diffOverride) {
    const diff = diffOverride === undefined ? diffMetadataForCell(cellId) : diffOverride;
    const rows = (diff && diff.inline_runs) || [];
    if (!rows.length) return [];
    const lines = String(source).replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    const spans = [];
    let offset = 0;
    let serial = 0;
    for (let i = 0; i < lines.length; i++) {
      const runs = rows[i] || [];
      for (let j = 0; j < runs.length; j++) {
        const run = runs[j];
        if (!run || run.end <= run.start) continue;
        const deleted = run.status === "-";
        spans.push({
          note_id: "__diff_" + (deleted ? "del" : "add") +
            "_line_" + (i + 1) + "_" + serial++,
          color: deleted ? "#ffcdd2" : "#c8e6c9",
          opacity: 1,
          comment: "",
          header: "",
          anchors: [],
          anchor_index: 0,
          start: offset + run.start,
          end: offset + run.end,
          has_comment: false
        });
      }
      offset += lines[i].length + 1;
    }
    return spans;
  }

  function joinDiffLines(lines) {
    return lines && lines.length ? lines.join("\n") + "\n" : "";
  }

  function inlineDiffSide(line, runs, wantedStatus) {
    let text = "";
    let cursor = 0;
    (runs || []).forEach(function (run) {
      const start = Math.max(cursor, Math.min(line.length, Number(run.start) || 0));
      const end = Math.max(start, Math.min(line.length, Number(run.end) || 0));
      text += line.slice(cursor, start);
      if (run.status === wantedStatus) text += line.slice(start, end);
      cursor = end;
    });
    return text + line.slice(cursor);
  }

  function originalDiffSides(source, diff) {
    const sourceLines = String(source || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    if (sourceLines.length && sourceLines[sourceLines.length - 1] === "") sourceLines.pop();
    const base = [];
    const head = [];
    sourceLines.forEach(function (line, index) {
      const status = (diff.lines || [])[index] || " ";
      if (status === "-") base.push(line);
      else if (status === "+") head.push(line);
      else if (status === "~") {
        const runs = (diff.inline_runs || [])[index] || [];
        base.push(inlineDiffSide(line, runs, "-"));
        head.push(inlineDiffSide(line, runs, "+"));
      } else {
        base.push(line);
        head.push(line);
      }
    });
    return { base: joinDiffLines(base), head: joinDiffLines(head) };
  }

  function diffStatusFromLines(lines) {
    if (!lines.length || lines.every(function (status) { return status === " "; })) return "equal";
    if (lines.every(function (status) { return status === "-"; })) return "del";
    if (lines.every(function (status) { return status === "+"; })) return "add";
    return "change";
  }

  function additionsVariant(source, diff) {
    const sourceLines = String(source || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    if (sourceLines.length && sourceLines[sourceLines.length - 1] === "") sourceLines.pop();
    const lines = [];
    const statuses = [];
    const inlineRuns = [];
    sourceLines.forEach(function (line, index) {
      const status = (diff.lines || [])[index] || " ";
      if (status === "-") return;
      if (status !== "~") {
        lines.push(line);
        statuses.push(status);
        inlineRuns.push(null);
        return;
      }
      const runs = (diff.inline_runs || [])[index] || [];
      const mapped = [];
      let text = "";
      let cursor = 0;
      runs.forEach(function (run) {
        text += line.slice(cursor, run.start);
        if (run.status === "+") {
          const start = text.length;
          text += line.slice(run.start, run.end);
          mapped.push({ status: "+", start: start, end: text.length });
        }
        cursor = run.end;
      });
      text += line.slice(cursor);
      lines.push(text);
      statuses.push(mapped.length ? "~" : " ");
      inlineRuns.push(mapped.length ? mapped : null);
    });
    return {
      source: joinDiffLines(lines),
      status: diffStatusFromLines(statuses),
      lines: statuses,
      inline_runs: inlineRuns
    };
  }

  function lineRuns(statuses) {
    const runs = [];
    let index = 0;
    while (index < statuses.length) {
      const kind = statuses[index] === "-" ? "del" : statuses[index] === "+" ? "add" : "pad";
      let end = index + 1;
      while (end < statuses.length) {
        const next = statuses[end] === "-" ? "del" : statuses[end] === "+" ? "add" : "pad";
        if (next !== kind) break;
        end++;
      }
      runs.push({ kind: kind, count: end - index });
      index = end;
    }
    return runs;
  }

  function ensureDynamicDiffView(section, className) {
    let view = section.querySelector("." + className);
    if (view) return view;
    const full = section.querySelector(".diff-full-source");
    if (!full) return null;
    view = document.createElement("div");
    view.className = "diff-source-view " + className;
    const wrap = document.createElement("div");
    wrap.className = "source-wrap";
    const pre = document.createElement("pre");
    pre.className = "source annotatable";
    pre.setAttribute("data-role", "cell-source");
    pre.appendChild(document.createElement("code"));
    wrap.appendChild(pre);
    view.appendChild(wrap);
    const right = section.querySelector(".diff-right-source");
    full.parentNode.insertBefore(view, right || full.nextSibling);
    return view;
  }

  function syncDynamicDiffChrome(view, variant) {
    if (!view || !variant || variant.hidden) return;
    let pre = view.querySelector("pre.source");
    if (!pre) return;
    let wrap = pre.parentElement;
    if (!wrap || !wrap.classList.contains("source-wrap")) {
      wrap = document.createElement("div");
      wrap.className = "source-wrap";
      pre.parentNode.insertBefore(wrap, pre);
      wrap.appendChild(pre);
    }
    wrap.querySelectorAll(".diff-stripe-rail").forEach(function (node) { node.remove(); });
    pre.querySelectorAll(".diff-line-tints").forEach(function (node) { node.remove(); });
    const statuses = variant.lines || [];
    const hasTint = statuses.some(function (status) { return status === "-" || status === "+"; });
    const runs = lineRuns(statuses);
    if (hasTint && variant.status !== "add" && variant.status !== "del") {
      const rail = document.createElement("div");
      rail.className = "diff-stripe-rail";
      rail.setAttribute("aria-hidden", "true");
      runs.forEach(function (run) {
        const stripe = document.createElement("span");
        stripe.className = "diff-stripe-run " + run.kind;
        stripe.style.flex = run.count + " 0 0";
        rail.appendChild(stripe);
      });
      wrap.insertBefore(rail, pre);
    }
    pre.classList.toggle("diff-lined", hasTint);
    if (hasTint) {
      const tints = document.createElement("span");
      tints.className = "diff-line-tints";
      tints.setAttribute("aria-hidden", "true");
      runs.forEach(function (run) {
        const tint = document.createElement("span");
        tint.className = "diff-line-tint " + run.kind;
        tint.style.flex = run.count + " 0 0";
        tints.appendChild(tint);
      });
      pre.insertBefore(tints, pre.firstChild);
    }
  }

  function applyDiffFilterPatterns(deletionPatterns, additionPatterns) {
    if (!window.NotebookDiff || typeof window.NotebookDiff.mergeLines !== "function") {
      throw new Error("The embedded diff engine is unavailable.");
    }
    deletionPatterns = Array.isArray(deletionPatterns) ? deletionPatterns.map(String) : [];
    additionPatterns = Array.isArray(additionPatterns) ? additionPatterns.map(String) : [];
    (state.notebook.cells || []).forEach(function (cell) {
      const root = cell && cell.metadata && cell.metadata.ipynb_to_html;
      const diff = root && root.diff;
      if (!diff || !Array.isArray(diff.lines)) return;
      const sides = originalDiffSides(cellSource(cell.id), diff);
      const merged = window.NotebookDiff.mergeLines(sides.base, sides.head, {
        ignoreDeletionPatterns: deletionPatterns,
        ignoreAdditionPatterns: additionPatterns
      });
      diff.variants = diff.variants || {};
      const filtered = merged.statuses.length ? {
        source: joinDiffLines(merged.lines),
        status: diffStatusFromLines(merged.statuses),
        lines: merged.statuses,
        inline_runs: merged.inlineRuns
      } : { hidden: true };
      diff.variants.filtered = filtered;
      diff.variants.additions = filtered.hidden
        ? { hidden: true }
        : additionsVariant(filtered.source, filtered);
      const section = document.querySelector('section.cell[data-cell-id="' + CSS.escape(String(cell.id)) + '"]');
      const row = section && section.closest(".cell-row");
      if (row) row.classList.toggle("diff-filtered-hidden", !!filtered.hidden);
      if (!section || filtered.hidden) return;
      const filteredView = ensureDynamicDiffView(section, "diff-filtered-source");
      const additionsView = ensureDynamicDiffView(section, "diff-additions-source");
      const readableFiltered = readableMarkdownDiffView(cell.id, filtered.source, filtered);
      const readableAdditions = readableFiltered && additionsVariant(
        readableFiltered.source,
        readableFiltered.diff
      );
      syncDynamicDiffChrome(filteredView, readableFiltered || filtered);
      syncDynamicDiffChrome(additionsView, readableAdditions || diff.variants.additions);
    });
    state.diffIgnoreDeletionPatterns = deletionPatterns.slice();
    state.diffIgnoreAdditionPatterns = additionPatterns.slice();
    state.diffHasFilteredVariant = true;
    applyClientHighlights({ diffVariantsOnly: true });
    if (state.refreshDiffMode) state.refreshDiffMode();
  }

  function diffDecorationClass(noteId) {
    const id = String(noteId || "");
    if (id.indexOf("__diff_del_") === 0) return "diff-inline diff-inline-del";
    if (id.indexOf("__diff_add_") === 0) return "diff-inline diff-inline-add";
    return "note-hl";
  }

  function notebookStorageIdentity() {
    return String(state.noteStorageKey || state.sourceName || "notebook");
  }

  function notebookStorageKey(kind) {
    return "ipynb_to_html_" + kind + "::" + notebookStorageIdentity();
  }

  function notebookForExport() {
    return state.exportNotebook || state.notebook;
  }

  function exportCellById(cellId) {
    const cells = (notebookForExport() && notebookForExport().cells) || [];
    const want = String(cellId == null ? "" : cellId);
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] && String(cells[i].id) === want) return cells[i];
    }
    return null;
  }

  function syntheticOutputForCell(cellId) {
    const idx = cellIndexById(cellId);
    const cell = idx >= 0 ? state.notebook.cells[idx] : null;
    const root = cell && cell.metadata && cell.metadata.ipynb_to_html;
    return root && root.synthetic === 'output' && root.output ? root.output : null;
  }

  function syntheticOutputText(cellId) {
    const output = syntheticOutputForCell(cellId);
    if (!output) return '';
    if (output.output_type === 'stream') return joinText(output.text);
    if (output.output_type === 'error') return (output.traceback || []).map(stripAnsi).join('\n') || ((output.ename || 'Error') + ': ' + (output.evalue || ''));
    const data = output.data || {};
    if (data['text/html'] != null) return htmlVisibleText(joinText(data['text/html']));
    if (data['text/plain'] != null) return joinText(data['text/plain']);
    return '';
  }

  function syntheticOutputRawHtml(cellId) {
    const output = syntheticOutputForCell(cellId);
    const data = (output && output.data) || {};
    return data['text/html'] != null ? joinText(data['text/html']) : '';
  }

  function newNotebookTargetForCell(cellId) {
    const diff = diffMetadataForCell(cellId);
    const targetId = diff && diff.note_target_cell_id;
    if (targetId != null && exportCellById(targetId)) {
      return { cellId: String(targetId), side: diff.note_target_side || "above" };
    }
    if (exportCellById(cellId)) return { cellId: String(cellId), side: null };
    return null;
  }

  function normalizeAnchorToNewNotebook(anchor) {
    if (!anchor || anchor.target === "note") return anchor;
    if (anchor.target === "cell_range") {
      const startTarget = newNotebookTargetForCell(anchor.start_cell_id);
      const endTarget = newNotebookTargetForCell(anchor.end_cell_id);
      if (startTarget) anchor.start_cell_id = startTarget.cellId;
      if (endTarget) anchor.end_cell_id = endTarget.cellId;
      return anchor;
    }
    const oldCellId = anchor.cell_id;
    const target = newNotebookTargetForCell(oldCellId);
    if (!target) return anchor;
    const targetCell = exportCellById(target.cellId);
    const targetSource = studentSourceForCell(target.cellId);
    const substring = String(anchor.substring || "");
    const occurrence = Math.max(0, Number(anchor.occurrence) || 0);
    if (anchor.target === "output" && targetCell) {
      const outputIndex = Math.max(0, Number(anchor.output_index) || 0);
      const output = (targetCell.outputs || [])[outputIndex];
      let outputSource = "";
      if (output) {
        if (output.output_type === "stream") outputSource = joinText(output.text);
        else if (output.output_type === "error") outputSource = (output.traceback || []).map(stripAnsi).join("\n") || ((output.ename || "Error") + ": " + (output.evalue || ""));
        else if (output.data && output.data["text/html"] != null) outputSource = htmlVisibleText(joinText(output.data["text/html"]));
        else if (output.data && output.data["text/plain"] != null) outputSource = joinText(output.data["text/plain"]);
      }
      if (output && (!substring || findNth(outputSource, substring, occurrence) >= 0)) {
        anchor.cell_id = target.cellId;
        anchor.output_index = outputIndex;
        return anchor;
      }
    }
    if (anchor.target === "cell") {
      const displaySource = cellSource(oldCellId);
      const diff = diffMetadataForCell(oldCellId);
      // Stored and freshly selected anchors use offsets in the submitted
      // notebook. Accept an exact right-source range before attempting to
      // project from the merged diff; projecting it again shifts repeated
      // selections to unrelated text.
      const rangeText = anchorRangeText(targetSource, anchor);
      if (rangeText && (!substring || rangeText === substring)) {
        anchor.cell_id = target.cellId;
        anchor.substring = rangeText;
        anchor.occurrence = occurrenceAtOffset(targetSource, rangeText, anchor.range[0] | 0);
        return anchor;
      }
      if (diff && displaySource !== targetSource && projectDiffAnchorToRight(anchor, displaySource, diff, targetSource)) {
        anchor.cell_id = target.cellId;
        return anchor;
      }
      if (substring && findNth(targetSource, substring, occurrence) >= 0 && !Array.isArray(anchor.range)) {
        const start = findNth(targetSource, substring, occurrence);
        anchor.cell_id = target.cellId;
        anchor.range = [start, start + substring.length];
        return anchor;
      }
      const candidates = [];
      if (diff) candidates.push({ source: displaySource, diff: diff });
      if (diff && diff.variants && diff.variants.filtered) {
        candidates.push({ source: String(diff.variants.filtered.source || ""), diff: diff.variants.filtered });
      }
      for (let i = 0; i < candidates.length; i++) {
        if (projectDiffAnchorToRight(anchor, candidates[i].source, candidates[i].diff, targetSource)) {
          anchor.cell_id = target.cellId;
          return anchor;
        }
      }
    }
    if (anchor.target === "between_cells") {
      anchor.cell_id = target.cellId;
      anchor.side = anchor.side === "above" ? "above" : "below";
      anchor.substring = "";
      anchor.occurrence = 0;
      delete anchor.output_index;
      delete anchor.range;
      delete anchor.line_range;
      if (anchor.line != null && anchor.line !== "") {
        var lineCountForCell = Math.max(1, targetSource.split("\n").length);
        var keptLine = Number(anchor.line);
        if (!Number.isFinite(keptLine) || keptLine < 0) keptLine = 0;
        if (keptLine > lineCountForCell - 1) keptLine = lineCountForCell - 1;
        anchor.line = keptLine | 0;
      }
      return anchor;
    }
    if (anchor.target === "between_lines" && String(oldCellId) === String(target.cellId)) {
      anchor.cell_id = target.cellId;
      const lineCount = Math.max(1, targetSource.split("\n").length);
      let after = Number(anchor.after_line);
      if (Array.isArray(anchor.line_range) && anchor.line_range.length >= 2) {
        after = anchor.side === "above" ? (anchor.line_range[0] | 0) - 1 : (anchor.line_range[1] | 0) - 1;
      }
      if (!Number.isFinite(after)) after = 0;
      if (after < -1) after = -1;
      if (after > lineCount - 1) after = lineCount - 1;
      anchor.after_line = after;
      return anchor;
    }
    let displayOffset = substring ? findNth(cellSource(oldCellId), substring, occurrence) : 0;
    if (displayOffset < 0) displayOffset = 0;
    const displayLine = cellSource(oldCellId).slice(0, displayOffset).split("\n").length - 1;
    const lineCount = Math.max(1, targetSource.split("\n").length);
    anchor.target = "between_lines";
    anchor.cell_id = target.cellId;
    anchor.substring = "";
    anchor.occurrence = 0;
    anchor.after_line = Math.max(0, Math.min(displayLine, lineCount - 1));
    anchor.side = target.side || "above";
    delete anchor.output_index;
    return anchor;
  }

  // A cell's outputs are tall when their combined height exceeds 80% of the
  // viewport. Line and character counts are not used; the page measures layout.
  const hideTallOutputs = state.hideTallOutputs !== false;

  function outputsAreTall(totalHeight, availableScreenHeight) {
    if (!(availableScreenHeight > 0) || !(totalHeight > 0)) return false;
    return totalHeight > availableScreenHeight * 0.8;
  }

  function availableScreenHeight() {
    return window.innerHeight || document.documentElement.clientHeight || 0;
  }

  function directChildWithClass(parent, className) {
    for (var i = 0; i < parent.children.length; i++) {
      if (parent.children[i].classList.contains(className)) return parent.children[i];
    }
    return null;
  }

  function outputCollapseGroups() {
    var groups = [];
    document.querySelectorAll("section.cell > .cell-body > .outputs").forEach(function (el) {
      groups.push(el);
    });
    document.querySelectorAll("section.cell-synthetic-output > .cell-body").forEach(function (el) {
      if (directChildWithClass(el, "output-row") || directChildWithClass(el, "output-collapse")) {
        groups.push(el);
      }
    });
    return groups;
  }

  function bindOutputCollapseToggle(collapse) {
    var toggle = directChildWithClass(collapse, "output-collapse-toggle");
    if (!toggle || toggle._tallOutputBound) return;
    toggle._tallOutputBound = true;
    toggle.addEventListener("click", function () {
      const lockedSlot = collapse.closest && collapse.closest('.deferred-output-slot[data-deferred-output-layout="locked"]');
      if (lockedSlot) unlockDeferredOutputDimensions(lockedSlot);
      collapse.classList.toggle("is-open");
      collapse.dataset.userToggled = "1";
      updateOutputCollapseToggle(collapse);
      refreshNoteGeometry();
    });
  }

  function updateOutputCollapseToggle(collapse) {
    var toggle = directChildWithClass(collapse, "output-collapse-toggle");
    if (!toggle) return;
    var open = collapse.classList.contains("is-open");
    var tall = collapse.classList.contains("is-tall");
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.textContent = open && tall ? "Hide tall output" : "Show tall output";
  }

  function ensureOutputCollapse(group) {
    var collapse = directChildWithClass(group, "output-collapse");
    if (!collapse) {
      var rows = [];
      for (var i = 0; i < group.children.length; i++) {
        if (group.children[i].classList.contains("output-row")) rows.push(group.children[i]);
      }
      if (!rows.length) return null;
      collapse = document.createElement("div");
      collapse.className = "output-collapse is-tall";
      var toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "output-collapse-toggle";
      toggle.setAttribute("aria-expanded", "false");
      toggle.textContent = "Show tall output";
      var body = document.createElement("div");
      body.className = "output-collapse-body";
      collapse.appendChild(toggle);
      collapse.appendChild(body);
      group.insertBefore(collapse, rows[0]);
      rows.forEach(function (row) { body.appendChild(row); });
    }
    bindOutputCollapseToggle(collapse);
    return collapse;
  }

  function totalOutputHeight(collapse) {
    var body = directChildWithClass(collapse, "output-collapse-body");
    if (!body) return 0;
    return body.scrollHeight;
  }

  function syncOutputCollapse(collapse) {
    if (!hideTallOutputs) {
      collapse.classList.remove("is-tall");
      collapse.classList.add("is-open");
      updateOutputCollapseToggle(collapse);
      return;
    }
    var available = availableScreenHeight();
    var total = totalOutputHeight(collapse);
    var tall = outputsAreTall(total, available);
    var userChose = collapse.dataset.userToggled === "1";
    // Stay collapsed until both the screen and the output have a real height.
    if (!userChose && (!(available > 0) || !(total > 0))) tall = true;
    collapse.classList.toggle("is-tall", tall);
    if (!userChose) {
      if (tall) collapse.classList.remove("is-open");
      else collapse.classList.add("is-open");
    }
    updateOutputCollapseToggle(collapse);
  }

  function bindOutputImageLoads() {
    document.querySelectorAll(".output-collapse-body img").forEach(function (img) {
      if (img._tallOutputLoad) return;
      img._tallOutputLoad = true;
      if (!img.complete) img.addEventListener("load", refreshNoteGeometry);
    });
  }

  function syncTallOutputs() {
    outputCollapseGroups().forEach(function (group) {
      var collapse = ensureOutputCollapse(group);
      if (collapse) syncOutputCollapse(collapse);
    });
    document.querySelectorAll(".deferred-output-slot > .output-collapse").forEach(function (collapse) {
      syncOutputCollapse(collapse);
    });
    bindOutputImageLoads();
  }

  function clearRenderedUserMarks(root) {
    if (!root) return;
    Array.prototype.slice.call(root.querySelectorAll("mark.note-hl:not(.diff-inline)")).forEach(function (mark) {
      const parent = mark.parentNode;
      if (!parent) return;
      while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
      parent.removeChild(mark);
      parent.normalize();
    });
    Array.prototype.slice.call(root.querySelectorAll("span.note-overlap-content")).reverse().forEach(function (content) {
      const parent = content.parentNode;
      if (!parent) return;
      while (content.firstChild) parent.insertBefore(content.firstChild, content);
      parent.removeChild(content);
      parent.normalize();
    });
  }

  function refreshMarkdownSourceDiff(section, cellId, ctype, diffModeOnly, diffVariantsOnly) {
    section.querySelectorAll("pre.source.annotatable").forEach(function (pre) {
      if (diffModeOnly && !diffRootIsVisible(pre)) return;
      if (diffVariantsOnly) {
        const variantView = pre.closest(".diff-filtered-source,.diff-additions-source");
        if (!variantView) return;
      }
      const view = diffViewForRoot(cellId, pre);
      const viewSource = view.source;
      const viewMatched = diffRootIsVisible(pre)
        ? matchDiffAnchorsOnText(cellId, viewSource, view.diff, notes(), function (a) {
            return a.target === "cell" && a.cell_id === cellId;
          })
        : [];
      const styles = ctype === "code"
        ? tokenStyleMap(viewSource)
        : new Array(viewSource.length).fill(null);
      const displayMatched = viewMatched.concat(diffDecorationsForCell(cellId, viewSource, view.diff));
      const code = pre.querySelector("code") || pre;
      code.innerHTML = renderStyledPlain(viewSource, styles, displayMatched);
      if (diffRootIsVisible(pre)) placeBetweenMarkersAbsolute(pre, viewSource, cellId);
    });
  }

  function wireMarkdownDiffToggles() {
    document.addEventListener("click", function (event) {
      const button = event.target && event.target.closest
        ? event.target.closest("[data-markdown-diff-toggle]")
        : null;
      if (!button) return;
      const section = button.closest("section.cell-md-diff");
      if (!section) return;
      const open = !section.classList.contains("markdown-source-open");
      section.classList.toggle("markdown-source-open", open);
      button.setAttribute("aria-pressed", open ? "true" : "false");
      button.textContent = open ? "Rendered diff" : "Source diff";
      applyClientHighlights();
      refreshNoteGeometry();
      updateDiffNav();
    });
  }

  function applyClientHighlights(options) {
    const diffModeOnly = !!(options && options.diffModeOnly);
    const diffVariantsOnly = !!(options && options.diffVariantsOnly);

    document.querySelectorAll("section.cell").forEach(function (section) {
      const cellId = section.getAttribute("data-cell-id") || section.getAttribute("data-cell");
      const targetCell = newNotebookTargetForCell(cellId);
      const anchorCellId = targetCell ? targetCell.cellId : cellId;
      const source = cellSource(cellId);
      const ctype = cellType(cellId);

      if (ctype === "markdown") {
        refreshMarkdownSourceDiff(section, cellId, ctype, diffModeOnly, diffVariantsOnly);
        if (diffModeOnly || diffVariantsOnly) return;
        const diff = diffMetadataForCell(cellId);
        const markdownSource = diff && diff.right_source != null
          ? String(diff.right_source)
          : source;
        const matched = matchAnchorsOnText(markdownSource, notes(), function (a) {
          return a.target === "cell" && a.cell_id === cellId;
        });
        section.querySelectorAll(".md-rendered.annotatable").forEach(function (root) {
          const semanticDiff = root.classList.contains("markdown-diff-rendered");
          if (semanticDiff) {
            clearRenderedUserMarks(root);
          } else {
            let clean = (state.cellMarkdownHtml && state.cellMarkdownHtml[String(cellId)]) || "";
            // Prefer live markdown render so heading/body emphasis always matches source
            // (covers stale embeds / client fallbacks). Keep precomputed HTML as fallback.
            try {
              const live = commentMarkdownToHtml(markdownSource);
              if (live && live.trim()) clean = live;
            } catch (e) { /* keep clean */ }
            root.innerHTML = clean || root.innerHTML;
          }
          typesetMath(root);
          applyMarksToRenderedRoot(root, markdownSource, matched);
          if (diffRootIsVisible(root)) {
            placeBetweenMarkersAbsolute(root, markdownSource, cellId);
          }
        });
      } else {
        refreshMarkdownSourceDiff(section, cellId, ctype, diffModeOnly, diffVariantsOnly);
      }

      if (!diffModeOnly && !diffVariantsOnly) section.querySelectorAll(".annotatable-output").forEach(function (el) {
        const oi = parseInt(el.getAttribute("data-output-index"), 10);
        const text = outputText(cellId, oi) || syntheticOutputText(cellId);
        const matchedOut = matchAnchorsOnText(text, notes(), function (a) {
          return a.target === "output" && a.cell_id === anchorCellId && a.output_index === oi;
        });
        if (el.classList.contains("html-out")) {
          const raw = outputRawHtml(cellId, oi) || syntheticOutputRawHtml(cellId);
          if (raw) el.innerHTML = sanitizeNotebookHtml(raw);
          if (matchedOut.length) {
            typesetMath(el);
            applyMarksToRenderedRoot(el, text, matchedOut);
          }
        } else {
          const styles = new Array(text.length).fill(null);
          el.innerHTML = renderStyledPlain(text, styles, matchedOut);
        }
      });
    });
    if (!diffModeOnly && !diffVariantsOnly) {
      rebuildCellNotesRails();
      typesetMath();
    }
    placeBetweenCellMarkers();
    if (!diffModeOnly && !diffVariantsOnly) syncTallOutputs();
    requestAnimationFrame(function () {
      placeBetweenCellMarkers();
      layoutNoteCards();
      if (!diffModeOnly && !diffVariantsOnly) syncTallOutputs();
      if (typeof updateNoteNav === "function") updateNoteNav();
    });
    const metaNotes = document.getElementById("meta-notes-count");
    if (metaNotes) metaNotes.textContent = String(notes().length);
    // updateNoteNav may not be hoisted yet on first parse of this function body
    // in some engines when called before wireNoteNav — safe no-op via typeof above / later call.
    setTimeout(function () {
      if (typeof updateNoteNav === "function") updateNoteNav();
    }, 0);
  }

  // ---- Selection â source mapping (never trust toString() across KaTeX) ----
  function closestTexMath(node, root) {
    let el = node && (node.nodeType === 1 ? node : node.parentElement);
    while (el && el !== root) {
      if (el.classList && el.classList.contains("tex-math") && el.getAttribute("data-tex")) {
        return el;
      }
      el = el.parentElement;
    }
    return null;
  }

  function collectDomProjection(root) {
    const parts = [];
    function walk(node) {
      if (node.nodeType === 3) {
        let p = node.parentElement;
        while (p && p !== root) {
          if (p.classList && (
            p.classList.contains("katex") ||
            p.classList.contains("katex-mathml") ||
            p.classList.contains("katex-html")
          )) return;
          p = p.parentElement;
        }
        parts.push({ text: node.nodeValue, node: node, kind: "text" });
        return;
      }
      if (node.nodeType !== 1) return;
      if (node.classList && (
        node.classList.contains("markdown-diff-old") ||
        node.classList.contains("diff-inline-del") ||
        node.classList.contains("markdown-diff-list-item-old")
      )) return;
      if (node.classList && node.classList.contains("tex-math") && node.getAttribute("data-tex")) {
        parts.push({ text: node.getAttribute("data-tex"), node: node, kind: "tex" });
        return;
      }
      if (node.classList && (
        node.classList.contains("katex") ||
        node.classList.contains("katex-mathml") ||
        node.classList.contains("katex-html")
      )) return;
      for (let i = 0; i < node.childNodes.length; i++) walk(node.childNodes[i]);
    }
    walk(root);
    let visible = "";
    const ranges = [];
    parts.forEach(function (p, idx) {
      const start = visible.length;
      visible += p.text;
      ranges.push({ start: start, end: visible.length, partIndex: idx });
    });
    return { visible: visible, parts: parts, ranges: ranges };
  }

  function selectionIntersectsMath(root, range) {
    if (closestTexMath(range.startContainer, root) || closestTexMath(range.endContainer, root)) {
      return true;
    }
    try {
      const frag = range.cloneContents();
      if (frag.querySelector && frag.querySelector(".tex-math, .katex, .katex-mathml, .katex-html")) {
        return true;
      }
    } catch (e) {}
    return false;
  }

  function boundaryToProjOffset(proj, root, container, offset, asEnd) {
    const tex = closestTexMath(container, root);
    if (tex) {
      for (let i = 0; i < proj.parts.length; i++) {
        if (proj.parts[i].node === tex) {
          return asEnd ? proj.ranges[i].end : proj.ranges[i].start;
        }
      }
    }
    if (container.nodeType === 3) {
      let total = 0;
      for (let i = 0; i < proj.parts.length; i++) {
        const p = proj.parts[i];
        if (p.kind === "text" && p.node === container) {
          return total + Math.min(Math.max(0, offset), p.text.length);
        }
        total += p.text.length;
      }
    }
    // Element container: offset is child index â place relative to parts via Range compare
    try {
      const boundary = document.createRange();
      boundary.setStart(container, offset);
      boundary.collapse(true);
      let total = 0;
      for (let i = 0; i < proj.parts.length; i++) {
        const p = proj.parts[i];
        const r = document.createRange();
        if (p.kind === "tex") {
          r.selectNode(p.node);
        } else {
          r.setStart(p.node, 0);
          r.setEnd(p.node, p.node.nodeValue ? p.node.nodeValue.length : 0);
        }
        const cmpToStart = boundary.compareBoundaryPoints(Range.START_TO_START, r);
        if (cmpToStart <= 0) return total;
        const cmpToEnd = boundary.compareBoundaryPoints(Range.START_TO_END, r);
        if (cmpToEnd <= 0) {
          if (p.kind === "tex") return asEnd ? total + p.text.length : total;
          // Inside a text node via element addressing â snap
          return asEnd ? total + p.text.length : total;
        }
        total += p.text.length;
      }
      return total;
    } catch (e) {
      return asEnd ? proj.visible.length : 0;
    }
  }

  function selectionOffsetsInProjection(root, range, proj) {
    const a = boundaryToProjOffset(proj, root, range.startContainer, range.startOffset, false);
    const b = boundaryToProjOffset(proj, root, range.endContainer, range.endOffset, true);
    let start = Math.min(a, b);
    let end = Math.max(a, b);
    // Expand to whole tex atoms when the range overlaps them partially
    proj.parts.forEach(function (p, i) {
      if (p.kind !== "tex") return;
      const r = proj.ranges[i];
      const overlaps = start < r.end && end > r.start;
      if (overlaps) {
        start = Math.min(start, r.start);
        end = Math.max(end, r.end);
      }
    });
    return { start: start, end: end };
  }

  function occurrenceNear(source, needle, guess) {
    if (!needle) return null;
    let idx = source.indexOf(needle);
    let best = -1;
    let occ = 0;
    let bestOcc = 0;
    while (idx >= 0) {
      if (best < 0 || Math.abs(idx - guess) < Math.abs(best - guess)) {
        best = idx;
        bestOcc = occ;
      }
      occ++;
      idx = source.indexOf(needle, idx + needle.length);
    }
    if (best < 0) return null;
    return { substring: needle, occurrence: bestOcc, start: best };
  }

  function occurrenceAtSourceStart(source, substring, startIndex) {
    // occurrence = # of non-overlapping earlier matches (same as findNth / find_nth_occurrence)
    if (!substring || startIndex < 0) return null;
    if (source.slice(startIndex, startIndex + substring.length) !== substring) return null;
    return {
      substring: substring,
      occurrence: countNonOverlappingBefore(source, substring, startIndex),
      start: startIndex
    };
  }

  function assignDomTexSourceStarts(source, proj) {
    // Each DOM tex part â unique source start, document order, non-overlapping advance
    const starts = new Array(proj.parts.length);
    for (let i = 0; i < starts.length; i++) starts[i] = null;
    let searchFrom = 0;
    for (let i = 0; i < proj.parts.length; i++) {
      const p = proj.parts[i];
      if (p.kind !== "tex") continue;
      let idx = source.indexOf(p.text, searchFrom);
      if (idx < 0) {
        idx = source.indexOf(p.text);
        while (idx >= 0) {
          let taken = false;
          for (let j = 0; j < i; j++) {
            if (starts[j] === idx) { taken = true; break; }
          }
          if (!taken) break;
          idx = source.indexOf(p.text, idx + p.text.length);
        }
      }
      starts[i] = idx;
      if (idx >= 0) searchFrom = idx + p.text.length;
    }
    return starts;
  }

  function mapProjSliceToSource(source, cellProj, proj, offs) {
    const needle = proj.visible.slice(offs.start, offs.end);
    if (!needle) return null;

    const texStarts = assignDomTexSourceStarts(source, proj);
    let srcStart = null;
    let srcEnd = null;

    for (let i = 0; i < proj.parts.length; i++) {
      const p = proj.parts[i];
      const r = proj.ranges[i];
      if (r.end <= offs.start || r.start >= offs.end) continue;

      if (p.kind === "tex") {
        const at = texStarts[i];
        if (at == null || at < 0) continue;
        if (srcStart == null) srcStart = at;
        srcEnd = at + p.text.length;
        continue;
      }

      const localA = Math.max(0, offs.start - r.start);
      const localB = Math.min(p.text.length, offs.end - r.start);
      const piece = p.text.slice(localA, localB);
      if (!piece) continue;

      let regionFrom = 0;
      let regionTo = source.length;
      for (let j = i - 1; j >= 0; j--) {
        if (proj.parts[j].kind === "tex" && texStarts[j] != null && texStarts[j] >= 0) {
          regionFrom = texStarts[j] + proj.parts[j].text.length;
          break;
        }
      }
      for (let j = i + 1; j < proj.parts.length; j++) {
        if (proj.parts[j].kind === "tex" && texStarts[j] != null && texStarts[j] >= 0) {
          regionTo = texStarts[j];
          break;
        }
      }
      if (srcEnd != null) regionFrom = Math.max(regionFrom, srcEnd);

      const region = source.slice(regionFrom, regionTo);
      let atRel = -1;
      let matchedLen = piece.length;
      // Repeated plain text (broken math that never became a tex atom) must bind
      // the copy under the selection. indexOf would always take the first one.
      // Only when the rendered text and the source contain the same copies, so
      // markdown escapes have not inserted or dropped this string.
      const pieceVisibleStart = r.start + localA;
      if (proj.visible.slice(pieceVisibleStart, pieceVisibleStart + piece.length) === piece) {
        const visCount = countNonOverlappingBefore(proj.visible, piece, proj.visible.length);
        const srcCount = countNonOverlappingBefore(source, piece, source.length);
        if (visCount > 0 && visCount === srcCount) {
          const visibleOcc = countNonOverlappingBefore(proj.visible, piece, pieceVisibleStart);
          const abs = findNth(source, piece, visibleOcc);
          if (abs >= regionFrom && abs + piece.length <= regionTo) atRel = abs - regionFrom;
        }
      }
      if (atRel < 0) atRel = region.indexOf(piece);
      if (atRel < 0) {
        const soft = softVisibleNeedle(piece) || piece.trim();
        if (soft) {
          atRel = region.indexOf(soft);
          matchedLen = soft.length;
        }
      }
      if (atRel < 0 && cellProj && cellProj.visible && (cellProj.v2s || cellProj.identity)) {
        const sourceIndex = function (visibleIndex) {
          return cellProj.v2s ? cellProj.v2s[visibleIndex] : visibleIndex;
        };
        let vIdx = cellProj.visible.indexOf(piece);
        let bestV = -1;
        while (vIdx >= 0) {
          const s0 = sourceIndex(vIdx);
          if (s0 >= regionFrom && s0 < regionTo) {
            if (bestV < 0 || Math.abs(s0 - regionFrom) < Math.abs(sourceIndex(bestV) - regionFrom)) {
              bestV = vIdx;
            }
          }
          vIdx = cellProj.visible.indexOf(piece, vIdx + piece.length);
        }
        if (bestV >= 0) {
          const s0 = sourceIndex(bestV);
          const lastVisible = Math.min(bestV + piece.length - 1, cellProj.visible.length - 1);
          const s1 = sourceIndex(lastVisible) + 1;
          if (srcStart == null) srcStart = s0;
          srcEnd = s1;
          continue;
        }
      }
      if (atRel < 0) continue;
      const abs = regionFrom + atRel;
      if (srcStart == null) srcStart = abs;
      srcEnd = abs + matchedLen;
    }

    if (srcStart != null && srcEnd != null && srcEnd > srcStart) {
      const sub = source.slice(srcStart, srcEnd);
      const hit = occurrenceAtSourceStart(source, sub, srcStart);
      if (hit) return hit;
    }

    let guess = 0;
    for (let i = 0; i < proj.parts.length; i++) {
      const p = proj.parts[i];
      const r = proj.ranges[i];
      if (p.kind === "tex" && r.start >= offs.start && r.end <= offs.end &&
          texStarts[i] != null && texStarts[i] >= 0) {
        guess = texStarts[i] - (r.start - offs.start);
        break;
      }
    }
    const exact = occurrenceNear(source, needle, guess);
    if (exact) {
      const fixed = occurrenceAtSourceStart(source, exact.substring, exact.start);
      return fixed || exact;
    }

    for (let i = 0; i < proj.parts.length; i++) {
      const p = proj.parts[i];
      const r = proj.ranges[i];
      if (p.kind === "tex" && offs.start < r.end && offs.end > r.start &&
          texStarts[i] != null && texStarts[i] >= 0) {
        const hit = occurrenceAtSourceStart(source, p.text, texStarts[i]);
        if (hit) return hit;
      }
    }
    return null;
  }

  function normalizedKatexSelectionText(value) {
    return String(value || "").replace(/[\u200b\ufeff]/g, "").replace(/\s+/g, "").trim();
  }

  function latexSourceFragmentForVisible(raw, selectedVisible, preferredRatio) {
    raw = String(raw || "");
    const bounds = latexInnerBounds(raw);
    const inner = raw.slice(bounds.start, bounds.end);
    const wanted = normalizedKatexSelectionText(selectedVisible);
    if (!wanted || !inner) return null;
    const candidates = [];
    function consider(start, end) {
      if (!(end > start)) return;
      const fragment = inner.slice(start, end);
      if (normalizedKatexSelectionText(latexFragmentVisibleText(fragment)) !== wanted) return;
      const ratio = ((start + end) / 2) / Math.max(1, inner.length);
      candidates.push({
        start: bounds.start + start,
        end: bounds.start + end,
        score: Math.abs(ratio - preferredRatio) + fragment.length / Math.max(1, inner.length) * 0.0001,
      });
    }

    let direct = inner.indexOf(selectedVisible);
    while (selectedVisible && direct >= 0) {
      consider(direct, direct + selectedVisible.length);
      direct = inner.indexOf(selectedVisible, direct + Math.max(1, selectedVisible.length));
    }

    const tokens = [];
    const tokenRe = /\\[A-Za-z]+|\\.|[A-Za-z0-9]+|[^\s]/g;
    let token;
    while ((token = tokenRe.exec(inner))) {
      tokens.push({ start: token.index, end: token.index + token[0].length });
    }
    const maxCandidates = 512;
    let tried = 0;
    for (let i = 0; i < tokens.length && tried < maxCandidates; i++) {
      for (let j = i; j < tokens.length && tried < maxCandidates; j++) {
        tried += 1;
        consider(tokens[i].start, tokens[j].end);
      }
    }
    if (!candidates.length) return null;
    candidates.sort(function (a, b) { return a.score - b.score; });
    return candidates[0];
  }

  function mapSelectedMathToSource(source, root, range, proj) {
    const texStarts = assignDomTexSourceStarts(source, proj);
    const startTex = closestTexMath(range.startContainer, root);
    const endTex = closestTexMath(range.endContainer, root);
    if (startTex && startTex === endTex) {
      const partIndex = proj.parts.findIndex(function (part) {
        return part.kind === "tex" && part.node === startTex;
      });
      const texStart = partIndex >= 0 ? texStarts[partIndex] : -1;
      const selected = range.toString();
      const startElement = range.startContainer && range.startContainer.nodeType === 1
        ? range.startContainer
        : range.startContainer && range.startContainer.parentElement;
      const htmlRoot = startElement && startElement.closest
        ? startElement.closest(".katex-html")
        : null;
      const fullVisible = htmlRoot
        ? katexTextNodes(htmlRoot, true).map(function (node) { return node.nodeValue; }).join("")
        : "";
      const selectedAt = fullVisible.indexOf(selected);
      const preferredRatio = selectedAt >= 0
        ? (selectedAt + selected.length / 2) / Math.max(1, fullVisible.length)
        : 0.5;
      const fragment = partIndex >= 0
        ? latexSourceFragmentForVisible(proj.parts[partIndex].text, selected, preferredRatio)
        : null;
      if (fragment && texStart >= 0) {
        const absoluteStart = texStart + fragment.start;
        const absoluteEnd = texStart + fragment.end;
        const hit = occurrenceAtSourceStart(
          source,
          source.slice(absoluteStart, absoluteEnd),
          absoluteStart
        );
        if (hit) return hit;
      }
    }
    let start = null;
    let end = null;
    for (let i = 0; i < proj.parts.length; i++) {
      const part = proj.parts[i];
      if (part.kind !== "tex" || texStarts[i] == null || texStarts[i] < 0) continue;
      let selected = closestTexMath(range.startContainer, root) === part.node ||
        closestTexMath(range.endContainer, root) === part.node;
      if (!selected && typeof range.intersectsNode === "function") {
        try { selected = range.intersectsNode(part.node); } catch (e) {}
      }
      if (!selected) continue;
      if (start == null) start = texStarts[i];
      end = texStarts[i] + part.text.length;
    }
    if (start == null || end == null || end <= start) return null;
    return occurrenceAtSourceStart(source, source.slice(start, end), start);
  }

  function selectionTextLength(node) {
    if (!node) return 0;
    if (node.nodeType === 3) return String(node.nodeValue || "").length;
    if (node.nodeType !== 1) return 0;
    if (node.getAttribute && node.getAttribute("aria-hidden") === "true") return 0;
    let length = 0;
    const children = node.childNodes || [];
    for (let i = 0; i < children.length; i++) length += selectionTextLength(children[i]);
    return length;
  }

  function selectionBoundaryOffset(root, container, offset) {
    if (!root || !container) return -1;
    let total = 0;
    let found = false;
    function walk(node) {
      if (!node || found) return;
      if (node === container) {
        if (node.nodeType === 3) {
          total += Math.max(0, Math.min(String(node.nodeValue || "").length, Number(offset) || 0));
        } else {
          const children = node.childNodes || [];
          const boundary = Math.max(0, Math.min(children.length, Number(offset) || 0));
          for (let i = 0; i < boundary; i++) total += selectionTextLength(children[i]);
        }
        found = true;
        return;
      }
      if (node.nodeType === 3) {
        total += String(node.nodeValue || "").length;
        return;
      }
      if (node.nodeType !== 1) return;
      if (node.getAttribute && node.getAttribute("aria-hidden") === "true") return;
      const children = node.childNodes || [];
      for (let i = 0; i < children.length; i++) walk(children[i]);
    }
    walk(root);
    return found ? total : -1;
  }

  function sourceSelectionOffsets(root, range, sourceLength) {
    const domLength = selectionTextLength(root);
    if (domLength !== sourceLength) return null;
    const start = selectionBoundaryOffset(root, range.startContainer, range.startOffset);
    const end = selectionBoundaryOffset(root, range.endContainer, range.endOffset);
    if (start < 0 || end <= start || end > sourceLength) return null;
    return { start: start, end: end };
  }

  function mapSelectionToSource(cellId, root, range) {
    const view = diffViewForRoot(cellId, root);
    const source = view.source;
    const ctype = cellType(cellId);

    // Source views are already a character-for-character rendering of the
    // merged source. Mapping by DOM projection can choose an earlier repeated
    // token after deleted spans are omitted, which then projects to no student
    // text. Preserve the exact Range offset before projecting it to the right.
    if (root.matches && root.matches("pre.source.annotatable")) {
      const exact = sourceSelectionOffsets(root, range, source.length);
      let start = exact ? exact.start : -1;
      let selected = exact ? source.slice(exact.start, exact.end) : "";
      if (!selected) {
        selected = range.toString().replace(/\r\n/g, "\n").replace(/\r/g, "\n");
        if (!selected) return null;
        try {
          const prefix = range.cloneRange();
          prefix.selectNodeContents(root);
          prefix.setEnd(range.startContainer, range.startOffset);
          start = prefix.toString().replace(/\r\n/g, "\n").replace(/\r/g, "\n").length;
        } catch (e) {}
      }
      let hit = start >= 0 ? occurrenceAtSourceStart(source, selected, start) : null;
      if (!hit) hit = occurrenceNear(source, selected, Math.max(0, start));
      if (!hit) return null;
      return selectionAnchorInStudentSource(cellId, {
        cell_id: cellId,
        substring: hit.substring,
        occurrence: hit.occurrence,
        range: [hit.start, hit.start + hit.substring.length],
        target: "cell"
      }, source, view.diff);
    }

    if (ctype === "code" || ctype === "raw") {
      // No KaTeX in code/raw â plain text selection is trustworthy
      const selected = range.toString().replace(/\r\n/g, "\n").replace(/\r/g, "\n");
      if (!selected) return null;
      const pre = root;
      let preOffset = 0;
      try {
        const r = range.cloneRange();
        r.selectNodeContents(pre);
        r.setEnd(range.startContainer, range.startOffset);
        preOffset = r.toString().length;
      } catch (e) {}
      const hit = occurrenceNear(source, selected, preOffset);
      if (hit) {
        return selectionAnchorInStudentSource(cellId, {
          cell_id: cellId,
          substring: hit.substring,
          occurrence: hit.occurrence,
          range: [hit.start, hit.start + hit.substring.length],
          target: "cell"
        }, source, view.diff);
      }
      return null;
    }

    // A selection wholly inside one rendered formula can retain the selected
    // LaTeX fragment. Cross-formula/prose selections still use atomic formulas.
    const proj = collectDomProjection(root);
    const startMath = closestTexMath(range.startContainer, root);
    const endMath = closestTexMath(range.endContainer, root);
    if (startMath && startMath === endMath) {
      const partialMath = mapSelectedMathToSource(source, root, range, proj);
      if (partialMath) {
        return selectionAnchorInStudentSource(cellId, {
          cell_id: cellId,
          substring: partialMath.substring,
          occurrence: partialMath.occurrence,
          range: [partialMath.start, partialMath.start + partialMath.substring.length],
          target: "cell"
        }, source, view.diff);
      }
    }

    // Markdown: map via DOM projection + data-tex (never toString for substring)
    const offs = selectionOffsetsInProjection(root, range, proj);
    if (offs.end <= offs.start) return null;

    const cellProj = (state.cellProjections && state.cellProjections[String(cellId)]) || null;
    const mapped = mapProjSliceToSource(source, cellProj, proj, offs);
    if (mapped) {
      return selectionAnchorInStudentSource(cellId, {
        cell_id: cellId,
        substring: mapped.substring,
        occurrence: mapped.occurrence,
        range: [mapped.start, mapped.start + mapped.substring.length],
        target: "cell"
      }, source, view.diff);
    }

    // Firefox can expose a Range wholly inside KaTeX's MathML subtree whose
    // element boundary cannot be converted back to a prose projection offset.
    // The enclosing data-tex atom is authoritative, so retain at least that
    // formula instead of silently declining to create the note.
    if (selectionIntersectsMath(root, range)) {
      const mathMapped = mapSelectedMathToSource(source, root, range, proj);
      if (mathMapped) {
        return selectionAnchorInStudentSource(cellId, {
          cell_id: cellId,
          substring: mathMapped.substring,
          occurrence: mathMapped.occurrence,
          range: [mathMapped.start, mathMapped.start + mathMapped.substring.length],
          target: "cell"
        }, source, view.diff);
      }
    }

    // Last resort for non-math: soft wrappers (still not from toString of KaTeX)
    if (!selectionIntersectsMath(root, range)) {
      // Build prose-only needle from projection
      const needle = proj.visible.slice(offs.start, offs.end);
      const cands = [needle, "`" + needle + "`", "**" + needle + "**", "*" + needle + "*"];
      for (let i = 0; i < cands.length; i++) {
        const hit = occurrenceNear(source, cands[i], 0);
        if (hit) {
          return selectionAnchorInStudentSource(cellId, {
            cell_id: cellId,
            substring: hit.substring,
            occurrence: hit.occurrence,
            range: [hit.start, hit.start + hit.substring.length],
            target: "cell"
          }, source, view.diff);
        }
      }
    }
    return null;
  }

  function mapSelectionToOutput(cellId, outputIndex, root, range) {
    const source = outputText(cellId, outputIndex) || syntheticOutputText(cellId);
    if (!source) return null;

    if (root.classList.contains("html-out")) {
      const proj = collectDomProjection(root);
      const offs = selectionOffsetsInProjection(root, range, proj);
      if (offs.end <= offs.start) return null;
      const commentProj = {
        visible: source,
        v2s: source.split("").map(function (_, i) { return i; })
      };
      const mapped = mapProjSliceToSource(source, commentProj, proj, offs);
      if (mapped) {
        return {
          target: "output",
          cell_id: cellId,
          output_index: outputIndex,
          substring: mapped.substring,
          occurrence: mapped.occurrence
        };
      }
      const needle = proj.visible.slice(offs.start, offs.end);
      if (needle) {
        const hit = occurrenceNear(source, needle, offs.start);
        if (hit) {
          return {
            target: "output",
            cell_id: cellId,
            output_index: outputIndex,
            substring: hit.substring,
            occurrence: hit.occurrence
          };
        }
      }
      return null;
    }

    const selected = range.toString().replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    if (!selected) return null;
    let preOffset = 0;
    try {
      const r = range.cloneRange();
      r.selectNodeContents(root);
      r.setEnd(range.startContainer, range.startOffset);
      preOffset = r.toString().length;
    } catch (e) {}
    const hit = occurrenceNear(source, selected, preOffset);
    if (hit) {
      return {
        target: "output",
        cell_id: cellId,
        output_index: outputIndex,
        substring: hit.substring,
        occurrence: hit.occurrence
      };
    }
    return {
      target: "output",
      cell_id: cellId,
      output_index: outputIndex,
      substring: selected,
      occurrence: 0
    };
  }

  function mapSelectionToNoteComment(parentNoteId, range) {
    const parent = notes().find(function (n) { return n.note_id === parentNoteId; });
    if (!parent || !parent.comment) return null;
    const body = document.querySelector('.annotatable-note[data-note-body="' + parentNoteId + '"]');
    if (!body) return null;

    const proj = collectDomProjection(body);
    const offs = selectionOffsetsInProjection(body, range, proj);
    if (offs.end <= offs.start) return null;

    const fakeSource = parent.comment;
    // Prefer identity projection for plain / TeX-only comments; fall back to soft markdown wrappers
    const commentProj = {
      visible: fakeSource,
      v2s: fakeSource.split("").map(function (_, i) { return i; })
    };
    const mapped = mapProjSliceToSource(fakeSource, commentProj, proj, offs);
    if (mapped) {
      return {
        target: "note",
        parent_note_id: parentNoteId,
        substring: mapped.substring,
        occurrence: mapped.occurrence,
        cell_id: parent.cell_id
      };
    }
    if (!selectionIntersectsMath(body, range)) {
      const needle = proj.visible.slice(offs.start, offs.end);
      const cands = [needle, "`" + needle + "`", "**" + needle + "**", "*" + needle + "*"];
      for (let i = 0; i < cands.length; i++) {
        const hit = occurrenceNear(fakeSource, cands[i], 0);
        if (hit) {
          return {
            target: "note",
            parent_note_id: parentNoteId,
            substring: hit.substring,
            occurrence: hit.occurrence,
            cell_id: parent.cell_id
          };
        }
      }
    }
    return null;
  }

  const DEFAULT_NOTE_COLOR = "#ffe566";
  const DEFAULT_NOTE_OPACITY = 0.7;

  const selBar = document.getElementById("sel-bar");
  let pending = null;
  let pendingSelections = [];
  let pendingSelectionRanges = [];
  let pendingQueueRange = null;
  let pendingContextEdit = null;
  let anchorReselectState = null;
  let fileContextActions = null;

  function fileContextButton(label, action, className) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.dataset.fileContextAction = action;
    if (className) button.className = className;
    return button;
  }

  function ensureFileContextActions() {
    if (fileContextActions || !selBar) return fileContextActions;
    const root = document.createElement("div");
    root.className = "file-context-actions";
    root.innerHTML =
      '<div class="file-context-separator"></div>' +
      '<button type="button" class="file-context-edit" data-file-context-action="edit-note" hidden>Edit note</button>' +
      '<div class="file-context-table">' +
        '<div class="file-context-row" data-file-context-row="download"><span class="file-context-kind">Download</span><div class="file-context-cell file-context-html" data-file-context-slot="html-download"></div><div class="file-context-cell" data-file-context-slot="notes-download"></div><div class="file-context-cell" data-file-context-slot="html-settings-download"></div><div class="file-context-cell" data-file-context-slot="ipynb-download"></div></div>' +
        '<div class="file-context-row" data-file-context-row="upload"><span class="file-context-kind">Upload</span><div class="file-context-cell file-context-html" data-file-context-slot="html-upload" aria-hidden="true"></div><div class="file-context-cell" data-file-context-slot="notes-upload"></div><div class="file-context-cell" data-file-context-slot="html-settings-upload"></div><div class="file-context-cell" data-file-context-slot="ipynb-upload"></div></div>' +
      '</div>';
    root.querySelector('[data-file-context-slot="html-download"]').appendChild(fileContextButton("HTML", "download-html", "primary"));
    root.querySelector('[data-file-context-slot="html-settings-download"]').appendChild(fileContextButton("HTML settings", "download-html-settings"));
    root.querySelector('[data-file-context-slot="html-settings-upload"]').appendChild(fileContextButton("HTML settings", "upload-html-settings"));
    root.querySelector('[data-file-context-slot="notes-download"]').appendChild(fileContextButton("Notes", "download-notes"));
    if (!notesLocked) {
      root.querySelector('[data-file-context-slot="notes-upload"]').appendChild(fileContextButton("Notes", "upload-notes"));
    }
    const notebookDownloads = root.querySelector('[data-file-context-slot="ipynb-download"]');
    if (state.baseNotebook) notebookDownloads.appendChild(fileContextButton("Base .ipynb", "download-base"));
    notebookDownloads.appendChild(fileContextButton(state.baseNotebook ? "New .ipynb" : ".ipynb", "download-new"));
    root.querySelector('[data-file-context-slot="ipynb-upload"]').appendChild(fileContextButton(".ipynb", "upload-notebook"));
    root.addEventListener("click", function (event) {
      const button = event.target.closest && event.target.closest("[data-file-context-action]");
      if (!button) return;
      const action = button.dataset.fileContextAction;
      if (selBar) selBar.classList.remove("open");
      if (action === "edit-note") {
        if (pendingContextEdit && pendingContextEdit.note) {
          openModal("edit", pendingContextEdit.note, { focusAnchor: pendingContextEdit.focusAnchor || 0 });
        }
      } else if (action === "download-base") downloadIpynb("base");
      else if (action === "download-new") downloadIpynb("new");
      else if (action === "download-html") downloadAsHtml();
      else if (action === "download-html-settings") downloadHtmlExportSettings();
      else if (action === "upload-html-settings") uploadHtmlExportSettings();
      else if (action === "download-notes") downloadNotesJson();
      else if (action === "upload-notes") {
        const input = document.getElementById("notes-file-input");
        if (input) { input.value = ""; input.click(); }
      } else if (action === "upload-notebook") {
        if (!requestHostFileAction("upload-notebook", { diff: !!state.baseNotebook })) {
          alert("Open this HTML in the notebook viewer to replace its notebook.");
        }
      } else if (action === "html-settings") openHtmlExportSettings();
      pendingContextEdit = null;
    });
    const htmlButton = root.querySelector('[data-file-context-action="download-html"]');
    htmlButton.addEventListener("contextmenu", function (event) {
      event.preventDefault();
      event.stopPropagation();
      if (selBar) selBar.classList.remove("open");
      openHtmlExportSettings();
    });
    selBar.appendChild(root);
    fileContextActions = root;
    return root;
  }

  function setFileContextEditTarget(target) {
    pendingContextEdit = target || null;
    const actions = ensureFileContextActions();
    const button = actions && actions.querySelector(".file-context-edit");
    if (button) button.hidden = !pendingContextEdit;
  }

  function refreshPendingSelectionHighlights() {
    if (typeof CSS === "undefined" || !CSS.highlights || typeof Highlight === "undefined") return;
    CSS.highlights.delete("pending-note-selections");
    if (pendingSelectionRanges.length) {
      CSS.highlights.set("pending-note-selections", new Highlight(...pendingSelectionRanges));
    }
  }

  function clearPendingSelectionHighlights() {
    pendingSelectionRanges = [];
    if (typeof CSS !== "undefined" && CSS.highlights) CSS.highlights.delete("pending-note-selections");
  }

  function getSelectionInfo() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const range = sel.getRangeAt(0);
    const startEl = range.startContainer.nodeType === 1
      ? range.startContainer
      : range.startContainer.parentElement;
    if (!startEl) return null;

    // Note-comment selection?
    const noteBody = startEl.closest(".annotatable-note[data-note-body]");
    if (noteBody) {
      if (!state.allowNoteAnchors) return null;
      const parentId = parseInt(noteBody.getAttribute("data-note-body"), 10);
      return mapSelectionToNoteComment(parentId, range);
    }

    // Cell output selection?
    const outEl = startEl.closest(".annotatable-output");
    if (outEl) {
      const cellId = outEl.getAttribute("data-cell-id") || outEl.getAttribute("data-cell");
      const outputIndex = parseInt(outEl.getAttribute("data-output-index"), 10) || 0;
      return mapSelectionToOutput(cellId, outputIndex, outEl, range);
    }

    const root = startEl.closest("pre.source.annotatable, .md-rendered.annotatable");
    if (!root) return null;
    const section = root.closest("section.cell");
    if (!section) return null;
    const cellId = section.getAttribute("data-cell-id") || section.getAttribute("data-cell");
    return mapSelectionToSource(cellId, root, range);
  }

  function caretRangeAtPoint(x, y) {
    if (document.caretPositionFromPoint) {
      const position = document.caretPositionFromPoint(x, y);
      if (position && position.offsetNode) {
        const range = document.createRange();
        range.setStart(position.offsetNode, position.offset);
        range.collapse(true);
        return range;
      }
    }
    if (document.caretRangeFromPoint) return document.caretRangeFromPoint(x, y);
    return null;
  }

  function sourceLineAtPoint(root, cellId, x, y) {
    const source = studentSourceForCell(cellId);
    const lines = source.length ? source.split("\n") : [""];
    const point = caretRangeAtPoint(x, y);
    if (point && root.contains(point.startContainer)) {
      if (root.matches("pre.source.annotatable")) {
        try {
          const prefix = document.createRange();
          prefix.selectNodeContents(root);
          prefix.setEnd(point.startContainer, point.startOffset);
          const displayOffset = prefix.toString().replace(/\r\n/g, "\n").replace(/\r/g, "\n").length;
          const displaySource = diffViewForRoot(cellId, root).source;
          return Math.min(lines.length - 1, selectionLineIndex(displaySource, displayOffset));
        } catch (e) { /* fall through to geometry */ }
      } else {
        const projection = collectDomProjection(root);
        const visibleOffset = boundaryToProjOffset(
          projection,
          root,
          point.startContainer,
          point.startOffset,
          false
        );
        const cellProjection = state.cellProjections && state.cellProjections[String(cellId)];
        if (cellProjection && cellProjection.v2s && cellProjection.v2s.length) {
          const projectionIndex = Math.max(0, Math.min(cellProjection.v2s.length - 1, visibleOffset));
          const sourceOffset = Math.max(0, Number(cellProjection.v2s[projectionIndex]) || 0);
          return Math.min(lines.length - 1, selectionLineIndex(source, sourceOffset));
        }
        if (cellProjection && cellProjection.identity) {
          return Math.min(lines.length - 1, selectionLineIndex(source, visibleOffset));
        }
      }
    }
    const rect = root.getBoundingClientRect();
    if (!(rect.height > 0)) return 0;
    const ratio = Math.max(0, Math.min(0.999999, (y - rect.top) / rect.height));
    return Math.min(lines.length - 1, Math.floor(ratio * lines.length));
  }

  function contextAnchorInfoFromEvent(ev) {
    const target = ev.target && ev.target.closest ? ev.target : null;
    if (!target) return null;
    if (!target.closest(".cells-stack, .cell-row")) return null;
    return {
      context_only: true,
      color: DEFAULT_NOTE_COLOR,
      opacity: DEFAULT_NOTE_OPACITY,
      comment: ""
    };
  }

  function positionSelBar(ev, fallbackWidth) {
    if (!selBar) return;
    const barWidth = selBar.offsetWidth || fallbackWidth || 360;
    const barHeight = selBar.offsetHeight || 56;
    const x = Math.max(8, Math.min(ev.clientX || 40, window.innerWidth - barWidth - 8));
    const y = Math.max(8, Math.min((ev.clientY || 40) + 8, window.innerHeight - barHeight - 40));
    selBar.style.left = x + "px";
    selBar.style.top = y + "px";
  }

  function showSelBar(ev) {
    if (notesLocked || !selBar) return false;
    hideMultiAnchorHint();
    if (attachPickActive || modalIsOpen() || placementModalIsOpen()) {
      selBar.classList.remove("open");
      return false;
    }
    const info = getSelectionInfo();
    if (!info) {
      selBar.classList.remove("open");
      pending = null;
      return false;
    }
    pending = Object.assign({ color: DEFAULT_NOTE_COLOR, opacity: DEFAULT_NOTE_OPACITY, comment: "" }, info);
    // A selection always owns this menu. Right-clicking selected text must show
    // only the note actions, never the notebook/file actions beneath them.
    selBar.classList.remove("context-anchor-menu", "file-context-menu");
    const noteActions = document.getElementById("sel-bar-actions");
    const reselectActions = document.getElementById("anchor-reselect-actions");
    const reselectSelect = document.getElementById("anchor-reselect-select");
    if (noteActions) noteActions.hidden = !!anchorReselectState;
    if (reselectActions) reselectActions.hidden = !anchorReselectState;
    if (reselectSelect && anchorReselectState) {
      reselectSelect.textContent = anchorReselectState.operation === "add" ? "Add anchor" : "Select";
    }
    setFileContextEditTarget(null);
    updateSelBarLabels();
    selBar.classList.add("open");
    positionSelBar(ev, 360);
    return true;
  }

  let selectionPointerActive = false;
  let selectionMenuTimer = null;
  let selectionMenuPoint = { clientX: 40, clientY: 40 };

  function selectionMenuPointFromRange() {
    const selection = window.getSelection && window.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) return selectionMenuPoint;
    const range = selection.getRangeAt(0);
    let rect = null;
    try {
      const rects = range.getClientRects();
      if (rects && rects.length) rect = rects[rects.length - 1];
      if (!rect || !(rect.width || rect.height)) rect = range.getBoundingClientRect();
    } catch (error) {}
    if (!rect) return selectionMenuPoint;
    return {
      clientX: Math.max(8, Math.min(rect.right || rect.left || 40, window.innerWidth - 8)),
      clientY: Math.max(8, Math.min(rect.bottom || rect.top || 40, window.innerHeight - 8))
    };
  }

  function scheduleSelectionMenu(ev, delay) {
    if (selectionMenuTimer) clearTimeout(selectionMenuTimer);
    if (ev && Number.isFinite(ev.clientX) && Number.isFinite(ev.clientY)) {
      selectionMenuPoint = { clientX: ev.clientX, clientY: ev.clientY };
    }
    selectionMenuTimer = setTimeout(function () {
      selectionMenuTimer = null;
      if (selectionPointerActive) return;
      const selection = window.getSelection && window.getSelection();
      if (!selection || selection.isCollapsed || !selection.rangeCount) {
        if (selBar && !selBar.classList.contains("file-context-menu")) {
          selBar.classList.remove("open");
          pending = null;
        }
        return;
      }
      showSelBar(selectionMenuPointFromRange());
    }, delay == null ? 80 : delay);
  }

  // Mouseup alone misses keyboard selection, touch/pen selection, and some
  // browser-native selection handles. Track pointer completion and also react
  // to selectionchange once the browser has finalized the Range.
  document.addEventListener("pointerdown", function (ev) {
    if (ev.button === 2) return;
    selectionPointerActive = true;
    if (ev && Number.isFinite(ev.clientX) && Number.isFinite(ev.clientY)) {
      selectionMenuPoint = { clientX: ev.clientX, clientY: ev.clientY };
    }
  }, true);

  document.addEventListener("pointerup", function (ev) {
    selectionPointerActive = false;
    if (ev.button === 2) return;
    if (ev.target.closest && (ev.target.closest(".sel-bar") || ev.target.closest(".modal-backdrop"))) return;
    scheduleSelectionMenu(ev, 10);
  }, true);

  document.addEventListener("mouseup", function (ev) {
    selectionPointerActive = false;
    if (ev.button === 2) return;
    if (ev.target.closest && (ev.target.closest(".sel-bar") || ev.target.closest(".modal-backdrop"))) return;
    scheduleSelectionMenu(ev, 10);
  });

  document.addEventListener("selectionchange", function () {
    if (!selectionPointerActive) scheduleSelectionMenu(null, 80);
  });

  document.addEventListener("pointercancel", function () { selectionPointerActive = false; }, true);
  window.addEventListener("blur", function () { selectionPointerActive = false; });

  document.addEventListener("pointerdown", function (event) {
    if (!selBar || !selBar.classList.contains("open")) return;
    if (event.target.closest && event.target.closest(".sel-bar")) return;
    selBar.classList.remove("open");
  }, true);

  function updateSelBarLabels() {
    const collecting = pendingSelections.length > 0;
    const contextMenu = !!(pending && pending.context_only);
    const count = document.getElementById("sel-bar-count");
    if (count) {
      count.hidden = !collecting;
      count.textContent = !collecting ? "" : (pendingSelections.length === 1 ? "1 anchor kept" : pendingSelections.length + " anchors kept");
    }
    if (btnMake) {
      btnMake.textContent = state.noteUiLocale === "ru"
        ? (collecting ? "Создать комментарий" : "Создать комментарий")
        : (contextMenu ? "Make a note" : (collecting ? "Create the note" : "Make a note"));
      btnMake.title = state.noteUiLocale === "ru"
        ? "Создать комментарий из выбранного текста"
        : (collecting ? "Use the selected text as the last anchor and create the note" : "Create a note from the selected text");
    }
    if (btnSelectAnother) {
      btnSelectAnother.textContent = collecting ? "Add another anchor" : "Select an anchor";
      btnSelectAnother.title = collecting ? "Keep the selected text as an anchor, then select another. This is not the last anchor." : "Keep the selected text as the first anchor, then select more";
    }
    if (btnAttachSel) {
      btnAttachSel.textContent = state.noteUiLocale === "ru"
        ? "Добавить к комментарию"
        : (contextMenu ? "Attach to existing note" : (collecting ? "Attach to a note" : "Attach to existing note"));
      btnAttachSel.title = state.noteUiLocale === "ru"
        ? "Добавить выбранный текст к существующему комментарию"
        : (collecting ? "Use the selected text as the last anchor and add them to an existing note" : "Add the selected text to an existing note");
    }
  }

  let multiAnchorHintTimer = null;

  function hideMultiAnchorHint() {
    if (multiAnchorHintTimer) {
      clearTimeout(multiAnchorHintTimer);
      multiAnchorHintTimer = null;
    }
    const hint = document.getElementById("sel-bar-multi-hint");
    const actions = document.getElementById("sel-bar-actions");
    const reselectActions = document.getElementById("anchor-reselect-actions");
    if (hint) hint.hidden = true;
    if (actions) actions.hidden = !!anchorReselectState;
    if (reselectActions) reselectActions.hidden = !anchorReselectState;
  }

  function showMultiAnchorHint() {
    const hint = document.getElementById("sel-bar-multi-hint");
    const actions = document.getElementById("sel-bar-actions");
    const count = document.getElementById("sel-bar-count");
    if (!selBar || !hint) return;
    if (actions) actions.hidden = true;
    if (count) count.hidden = true;
    hint.hidden = false;
    hint.textContent = "Select other anchors and finish/cancel";
    selBar.classList.add("open");
    if (multiAnchorHintTimer) clearTimeout(multiAnchorHintTimer);
    multiAnchorHintTimer = setTimeout(function () {
      multiAnchorHintTimer = null;
      hideMultiAnchorHint();
      selBar.classList.remove("open");
    }, 2000);
  }

  function rememberQueueRange() {
    const selection = window.getSelection && window.getSelection();
    pendingQueueRange = selection && selection.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
  }

  function useSelectedText(intent) {
    if (!pending) return;
    if (intent === "attach-pick" && !notes().length) {
      alert(noteUiText("No existing notes to attach to. Make a note first.", "Нет комментариев, к которым можно добавить привязку. Сначала создайте комментарий."));
      return;
    }
    if (pending.context_only) {
      openPlacementModal(Object.assign({}, pending, { intent: intent }), null);
      return;
    }
    if (intent === "queue") rememberQueueRange();
    const startingSeveral = intent === "queue" && pendingSelections.length === 0;
    if (placeOnlySelection) placeOnlySelection.checked = true;
    if (placeOnlyAbove) placeOnlyAbove.checked = false;
    if (placeOnlyBelow) placeOnlyBelow.checked = false;
    if (placeOnlyCellAbove) placeOnlyCellAbove.checked = false;
    if (placeOnlyCellBelow) placeOnlyCellBelow.checked = false;
    placementPending = Object.assign({}, pending, { intent: intent });
    placementTargetId = null;
    attachTargetId = null;
    if (selBar && !startingSeveral) selBar.classList.remove("open");
    confirmPlacementAttach();
  }

  function openFromSelection() {
    useSelectedText("create");
  }

  function selectAnotherFromSelection() {
    useSelectedText("queue");
  }

  function attachExistingFromSelection() {
    useSelectedText("attach-pick");
  }

  function openFromSelectionMore() {
    if (!pending) return;
    openPlacementModal(Object.assign({}, pending, { intent: "create" }), null);
  }

  function selectAnotherFromSelectionMore() {
    if (!pending) return;
    rememberQueueRange();
    openPlacementModal(Object.assign({}, pending, { intent: "queue" }), null);
  }

  function attachExistingFromSelectionMore() {
    if (!pending) return;
    if (!notes().length) {
      alert(noteUiText("No existing notes to attach to. Make a note first.", "Нет комментариев, к которым можно добавить привязку. Сначала создайте комментарий."));
      return;
    }
    openPlacementModal(Object.assign({}, pending, { intent: "attach-pick" }), null);
  }

  function selectionLineIndex(source, offset) {
    let lineIdx = String(source.slice(0, Math.max(0, offset))).split("\n").length - 1;
    // Caret at start of a line → that line is the selection line
    if (offset > 0 && source.charAt(offset - 1) === "\n") {
      // already correct (split counts the new empty segment)
    }
    return Math.max(0, lineIdx);
  }

  function betweenLinesFromOffset(cellId, source, offset, side) {
    side = side === "above" ? "above" : "below";
    const lineCount = source.length ? source.split("\n").length : 1;
    const lineIdx = selectionLineIndex(source, offset);
    let afterLine;
    if (side === "above") {
      // above first line → after_line = -1 (marker at cell top)
      afterLine = lineIdx - 1;
    } else {
      // below last line → after_line = lineCount - 1 (marker at cell bottom)
      afterLine = lineIdx;
    }
    if (afterLine < -1) afterLine = -1;
    if (afterLine > lineCount - 1) afterLine = lineCount - 1;
    return {
      target: "between_lines",
      cell_id: cellId,
      after_line: afterLine,
      line_range: [lineIdx, lineIdx + 1],
      side: side,
      substring: "",
      occurrence: 0,
      color: DEFAULT_NOTE_COLOR,
      opacity: DEFAULT_NOTE_OPACITY,
      comment: "",
      header: ""
    };
  }

  function pendingAsBetweenLines(side) {
    if (!pending) return { error: "Select text in a notebook cell first." };
    if (pending.target === "note" || pending.target === "output") {
      return { error: "Between-lines notes attach to cell source lines. Select text in a code or markdown cell." };
    }
    const cellId = pending.cell_id != null ? pending.cell_id : pending.cell;
    if (cellId == null || cellId === "" || cellId < 0) {
      return { error: "Select text in a notebook cell first." };
    }
    const source = studentSourceForCell(cellId);
    let offset = 0;
    if (pending.substring) {
      const idx = findNth(source, pending.substring, pending.occurrence || 0);
      offset = idx >= 0 ? idx : 0;
    }
    return betweenLinesFromOffset(cellId, source, offset, side);
  }

  const btnMake = document.getElementById("btn-make-note");
  const btnSelectAnother = document.getElementById("btn-select-another");
  const btnAttachSel = document.getElementById("btn-attach-note");
  // Legacy sel-bar between-lines buttons (removed from template; keep no-op wiring if present)
  const btnBetweenAbove = document.getElementById("btn-between-above");
  const btnBetweenBelow = document.getElementById("btn-between-below");
  const btnBetweenLegacy = document.getElementById("btn-between-lines");
  if (btnMake) {
    btnMake.addEventListener("click", openFromSelection);
    const btnMakeMore = document.getElementById("btn-make-note-more");
    if (btnMakeMore) btnMakeMore.addEventListener("click", openFromSelectionMore);
  }
  if (btnSelectAnother) {
    btnSelectAnother.addEventListener("click", selectAnotherFromSelection);
  }
  const btnSelectAnotherMore = document.getElementById("btn-select-another-more");
  if (btnSelectAnotherMore) btnSelectAnotherMore.addEventListener("click", selectAnotherFromSelectionMore);
  if (btnAttachSel) {
    btnAttachSel.addEventListener("click", attachExistingFromSelection);
  }
  const btnAttachMore = document.getElementById("btn-attach-note-more");
  if (btnAttachMore) btnAttachMore.addEventListener("click", attachExistingFromSelectionMore);
  const anchorReselectSelect = document.getElementById("anchor-reselect-select");
  const anchorReselectCancel = document.getElementById("anchor-reselect-cancel");
  if (anchorReselectSelect) anchorReselectSelect.addEventListener("click", selectAnchorReselectFromSelection);
  if (anchorReselectCancel) anchorReselectCancel.addEventListener("click", cancelAnchorReselect);
  updateSelBarLabels();
  if (btnBetweenAbove) btnBetweenAbove.style.display = "none";
  if (btnBetweenBelow) btnBetweenBelow.style.display = "none";
  if (btnBetweenLegacy) btnBetweenLegacy.style.display = "none";
  const btnAddLegacy = document.getElementById("btn-add-note");
  if (btnAddLegacy) {
    btnAddLegacy.addEventListener("click", function () { openFromSelection(false); });
  }

  const backdrop = document.getElementById("note-modal");
  const fieldColor = document.getElementById("note-color");
  const fieldColorAuto = document.getElementById("note-color-auto");
  const fieldColorMode = document.getElementById("note-color-mode");
  const fieldOpacity = document.getElementById("note-opacity");
  const fieldOpacityVal = document.getElementById("note-opacity-val");
  const fieldHeaderGroup = document.getElementById("note-header-group");
  const fieldHeaderField = document.getElementById("note-header-field");
  const fieldHeader = document.getElementById("note-header");
  const fieldIndividualFields = document.getElementById("note-individual-fields");
  const fieldIndividualGroupField = document.getElementById("note-individual-group-field");
  const fieldIndividualGroup = document.getElementById("note-individual-group");
  const fieldIndividualTitle = document.getElementById("note-individual-title");
  const fieldIndividualTitleLabel = document.getElementById("note-individual-title-label");
  const classificationTrigger = document.getElementById("note-classification-trigger");
  const classificationTriggerText = document.getElementById("note-classification-trigger-text");
  const classificationMenuStack = document.getElementById("note-classification-menu-stack");
  const classificationPrimaryMenu = document.getElementById("note-classification-primary-menu");
  const classificationSecondaryMenu = document.getElementById("note-classification-secondary-menu");
  const fieldComment = document.getElementById("note-comment");
  const noteEditor = document.getElementById("note-editor");
  const noteCommentPreview = document.getElementById("note-comment-preview");
  const noteEditorModeButtons = Array.prototype.slice.call(document.querySelectorAll("[data-note-editor-mode]"));
  const modalPasteNote = document.getElementById("modal-paste-note");
  let editId = null;
  let externalNoteEditorClose = null;
  let attachTargetId = null;
  let attachPickActive = false;
  let attachPickPending = null;
  let modalBaseData = null;
  let modalColorMode = null;
  const individualOptionValue = state.noteIndividualOptionValue || "__individual__";
  const individualNewModeValue = "__new_individual__";
  const individualNewValue = "__new__";

  function renderNoteCommentPreview() {
    if (!noteCommentPreview) return;
    const source = fieldComment ? fieldComment.value : "";
    if (!source.trim()) {
      noteCommentPreview.innerHTML = '<p class="note-comment-preview-empty">' +
        noteUiText("Nothing to preview yet.", "Пока нечего показывать.") + "</p>";
      return;
    }
    noteCommentPreview.innerHTML = commentMarkdownToHtml(source);
    typesetMath(noteCommentPreview);
  }

  function setNoteEditorMode(mode, focusSource) {
    const nextMode = mode === "source" || mode === "preview" ? mode : "side-by-side";
    if (noteEditor) noteEditor.dataset.mode = nextMode;
    noteEditorModeButtons.forEach(function (button) {
      button.setAttribute("aria-pressed", button.getAttribute("data-note-editor-mode") === nextMode ? "true" : "false");
    });
    const sourcePane = noteEditor && noteEditor.querySelector(".note-editor-source-pane");
    const previewPane = noteEditor && noteEditor.querySelector(".note-editor-preview-pane");
    if (sourcePane) sourcePane.hidden = nextMode === "preview";
    if (previewPane) previewPane.hidden = nextMode === "source";
    if (nextMode !== "source") renderNoteCommentPreview();
    if (focusSource && nextMode !== "preview" && fieldComment && !fieldComment.disabled) fieldComment.focus();
  }

  noteEditorModeButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      setNoteEditorMode(button.getAttribute("data-note-editor-mode"), true);
    });
  });
  if (fieldComment) fieldComment.addEventListener("input", renderNoteCommentPreview);

  function noteUiText(english, russian) {
    return state.noteUiLocale === "ru" ? russian : english;
  }

  function newIndividualCommentId() {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") return globalThis.crypto.randomUUID();
    return "individual-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
  }

  function availableIndividualComments() {
    const byId = Object.create(null);
    const result = [];
    notes().forEach(function (note) {
      if (!note || note.kind !== "individual" || note.individual_comment_id == null) return;
      const id = String(note.individual_comment_id).trim();
      if (!id) return;
      if (!byId[id]) {
        byId[id] = { id: id, title: String(note.header || "").trim() || noteUiText("Untitled", "Без названия"), count: 0 };
        result.push(byId[id]);
      }
      byId[id].count += 1;
    });
    return result;
  }

  function selectedIndividualCommentId() {
    if (!fieldIndividualGroup || (fieldHeaderGroup && fieldHeaderGroup.value !== individualOptionValue) ||
        fieldIndividualGroup.value === individualNewValue) return null;
    return fieldIndividualGroup.value || null;
  }

  function groupedHeaderOptions() {
    return Array.isArray(state.noteHeaderGroups) ? state.noteHeaderGroups : [];
  }

  function headerGroupForCriterion(header) {
    const text = String(header == null ? "" : header);
    return groupedHeaderOptions().find(function (group) {
      return Array.isArray(group.criteria) && group.criteria.some(function (criterion) {
        return String(criterion) === text;
      });
    }) || null;
  }

  function classificationMenuItem(label) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "note-classification-menu-item";
    button.setAttribute("role", "menuitem");
    const text = document.createElement("span");
    text.className = "note-classification-menu-item-text";
    text.textContent = String(label || "");
    button.appendChild(text);
    return button;
  }

  function classificationSelectionLabel() {
    if (!fieldHeaderGroup) return "";
    const mode = fieldHeaderGroup.value;
    if (mode === individualNewModeValue) {
      const title = String(fieldIndividualTitle && fieldIndividualTitle.value || "").trim();
      return title || noteUiText("New individual comment", "Новый индивидуальный комментарий");
    }
    if (mode === individualOptionValue) {
      const selectedId = selectedIndividualCommentId();
      const selected = availableIndividualComments().find(function (entry) { return entry.id === selectedId; });
      const title = String(fieldIndividualTitle && fieldIndividualTitle.value || "").trim() || (selected && selected.title) || "";
      return title
        ? noteUiText("Individual comment — ", "Индивидуальный комментарий — ") + title
        : noteUiText("Individual comment", "Индивидуальный комментарий");
    }
    const group = groupedHeaderOptions().find(function (entry) { return String(entry.id) === String(mode); });
    const criterion = String(fieldHeader && fieldHeader.value || "").trim();
    return (group ? String(group.name || group.id) : String(mode)) + (criterion ? " — " + criterion : "");
  }

  function syncClassificationTrigger() {
    if (!classificationTrigger || !classificationTriggerText) return;
    const text = classificationSelectionLabel();
    classificationTriggerText.textContent = text;
    classificationTrigger.title = text;
  }

  function setActiveClassificationPrimary(mode) {
    if (!classificationPrimaryMenu) return;
    Array.from(classificationPrimaryMenu.querySelectorAll(".note-classification-menu-item")).forEach(function (item) {
      const active = item.dataset.mode === String(mode);
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-expanded", item.classList.contains("has-submenu") ? String(active) : "false");
    });
  }

  function renderClassificationSecondaryMenu(mode, focusFirst) {
    if (!classificationSecondaryMenu) return;
    classificationSecondaryMenu.replaceChildren();
    const selectedMode = String(mode || "");
    let activeValue = "";
    if (selectedMode === individualOptionValue) {
      activeValue = String(selectedIndividualCommentId() || "");
      availableIndividualComments().forEach(function (entry) {
        const item = classificationMenuItem(entry.title + " (" + entry.count + ")");
        item.dataset.commentId = entry.id;
        item.classList.toggle("is-active", entry.id === activeValue);
        item.addEventListener("click", function () {
          showGroupedClassification(individualOptionValue, "", entry.id, entry.title);
          closeClassificationMenu(true);
        });
        classificationSecondaryMenu.appendChild(item);
      });
    } else {
      const group = groupedHeaderOptions().find(function (entry) { return String(entry.id) === selectedMode; });
      activeValue = String(fieldHeader && fieldHeaderGroup && fieldHeaderGroup.value === selectedMode ? fieldHeader.value : "");
      (group && Array.isArray(group.criteria) ? group.criteria : []).forEach(function (criterion) {
        const value = String(criterion);
        const item = classificationMenuItem(value);
        item.dataset.criterion = value;
        item.classList.toggle("is-active", value === activeValue);
        item.addEventListener("click", function () {
          showGroupedClassification(selectedMode, value, null, "");
          closeClassificationMenu(true);
        });
        classificationSecondaryMenu.appendChild(item);
      });
    }
    const items = Array.from(classificationSecondaryMenu.querySelectorAll(".note-classification-menu-item:not([disabled])"));
    classificationSecondaryMenu.hidden = items.length === 0;
    if (focusFirst && items.length) {
      (items.find(function (item) { return item.classList.contains("is-active"); }) || items[0]).focus();
    }
  }

  function previewClassificationMode(mode, focusSecondary) {
    const selectedMode = String(mode || "");
    setActiveClassificationPrimary(selectedMode);
    if (selectedMode === individualNewModeValue) {
      if (classificationSecondaryMenu) classificationSecondaryMenu.hidden = true;
      return;
    }
    renderClassificationSecondaryMenu(selectedMode, !!focusSecondary);
  }

  function renderClassificationPrimaryMenu() {
    if (!classificationPrimaryMenu) return;
    classificationPrimaryMenu.replaceChildren();
    const entries = groupedHeaderOptions().map(function (group) {
      return { mode: String(group.id), label: String(group.name || group.id), submenu: true, disabled: false };
    });
    entries.push({
      mode: individualNewModeValue,
      label: noteUiText("New individual comment", "Новый индивидуальный комментарий"),
      submenu: false,
      disabled: false,
    });
    entries.push({
      mode: individualOptionValue,
      label: noteUiText("Individual comment", "Индивидуальный комментарий"),
      submenu: true,
      disabled: availableIndividualComments().length === 0,
    });
    entries.forEach(function (entry) {
      const item = classificationMenuItem(entry.label);
      item.dataset.mode = entry.mode;
      item.disabled = entry.disabled;
      item.classList.toggle("has-submenu", entry.submenu);
      if (entry.submenu) item.setAttribute("aria-haspopup", "menu");
      item.addEventListener("pointerenter", function () {
        if (item.disabled) {
          setActiveClassificationPrimary(entry.mode);
          if (classificationSecondaryMenu) classificationSecondaryMenu.hidden = true;
        } else previewClassificationMode(entry.mode, false);
      });
      item.addEventListener("focus", function () {
        if (!item.disabled) previewClassificationMode(entry.mode, false);
      });
      item.addEventListener("click", function () {
        if (entry.mode === individualNewModeValue) {
          showGroupedClassification(individualNewModeValue, "", null, "");
          closeClassificationMenu(false);
          if (fieldIndividualTitle) fieldIndividualTitle.focus();
          return;
        }
        previewClassificationMode(entry.mode, true);
      });
      classificationPrimaryMenu.appendChild(item);
    });
    setActiveClassificationPrimary(fieldHeaderGroup ? fieldHeaderGroup.value : "");
  }

  function openClassificationMenu(focusPrimary) {
    if (!classificationTrigger || !classificationMenuStack) return;
    renderClassificationPrimaryMenu();
    classificationMenuStack.hidden = false;
    classificationTrigger.setAttribute("aria-expanded", "true");
    previewClassificationMode(fieldHeaderGroup ? fieldHeaderGroup.value : "", false);
    if (focusPrimary) {
      const items = Array.from(classificationPrimaryMenu.querySelectorAll(".note-classification-menu-item:not([disabled])"));
      const active = items.find(function (item) { return item.classList.contains("is-active"); });
      (active || items[0] || classificationTrigger).focus();
    }
  }

  function closeClassificationMenu(focusTrigger) {
    if (!classificationMenuStack || !classificationTrigger) return;
    classificationMenuStack.hidden = true;
    if (classificationSecondaryMenu) classificationSecondaryMenu.hidden = true;
    classificationTrigger.setAttribute("aria-expanded", "false");
    if (focusTrigger) classificationTrigger.focus();
  }

  function moveClassificationMenuFocus(menu, direction) {
    const items = Array.from(menu.querySelectorAll(".note-classification-menu-item:not([disabled])"));
    if (!items.length) return;
    const current = items.indexOf(document.activeElement);
    items[(current + direction + items.length) % items.length].focus();
  }

  function renderHeaderGroupOptions(selectedValue) {
    if (!fieldHeaderGroup) return;
    fieldHeaderGroup.replaceChildren();
    groupedHeaderOptions().forEach(function (group) {
      const option = document.createElement("option");
      option.value = String(group.id);
      option.textContent = String(group.name || group.id);
      fieldHeaderGroup.appendChild(option);
    });
    const fresh = document.createElement("option");
    fresh.value = individualNewModeValue;
    fresh.textContent = noteUiText("New individual comment", "Новый индивидуальный комментарий");
    fieldHeaderGroup.appendChild(fresh);
    const existing = document.createElement("option");
    existing.value = individualOptionValue;
    existing.textContent = noteUiText("Individual comment", "Индивидуальный комментарий");
    existing.disabled = availableIndividualComments().length === 0;
    fieldHeaderGroup.appendChild(existing);
    fieldHeaderGroup.value = Array.from(fieldHeaderGroup.options).some(function (option) {
      return option.value === String(selectedValue);
    }) ? String(selectedValue) : (fieldHeaderGroup.options[0] ? fieldHeaderGroup.options[0].value : individualNewModeValue);
  }

  function renderIndividualGroupOptions(selectedId) {
    const groups = availableIndividualComments();
    if (!fieldIndividualGroup) return groups;
    fieldIndividualGroup.replaceChildren();
    if (!fieldHeaderGroup) {
      const fresh = document.createElement("option");
      fresh.value = individualNewValue;
      fresh.textContent = noteUiText("New", "Новый");
      fieldIndividualGroup.appendChild(fresh);
    }
    groups.forEach(function (group) {
      const option = document.createElement("option");
      option.value = group.id;
      option.textContent = group.title + " (" + group.count + ")";
      fieldIndividualGroup.appendChild(option);
    });
    const fallback = fieldHeaderGroup
      ? (groups[0] ? groups[0].id : "")
      : individualNewValue;
    const requested = selectedId == null ? fallback : String(selectedId);
    fieldIndividualGroup.value = Array.from(fieldIndividualGroup.options).some(function (option) {
      return option.value === requested;
    }) ? requested : fallback;
    return groups;
  }

  function showGroupedClassification(mode, header, selectedId, title) {
    if (!fieldHeaderGroup) return;
    const groups = groupedHeaderOptions();
    let selectedMode = String(mode || "");
    if (selectedMode === individualOptionValue && !availableIndividualComments().length) {
      selectedMode = individualNewModeValue;
    }
    renderHeaderGroupOptions(selectedMode);
    const individual = selectedMode === individualOptionValue || selectedMode === individualNewModeValue;
    const existing = selectedMode === individualOptionValue;
    if (fieldHeaderField) fieldHeaderField.hidden = individual;
    if (fieldIndividualGroupField) fieldIndividualGroupField.hidden = !existing;
    if (fieldIndividualFields) fieldIndividualFields.hidden = !individual;
    if (fieldIndividualTitle) fieldIndividualTitle.required = individual;
    if (!individual) {
      const group = groups.find(function (entry) { return String(entry.id) === selectedMode; }) || groups[0];
      const criteria = group && Array.isArray(group.criteria) ? group.criteria.map(String) : [];
      fieldHeader.replaceChildren();
      criteria.forEach(function (criterion) {
        const option = document.createElement("option");
        option.value = criterion;
        option.textContent = criterion;
        fieldHeader.appendChild(option);
      });
      const requested = String(header == null ? "" : header);
      fieldHeader.value = criteria.indexOf(requested) >= 0
        ? requested
        : (criteria.indexOf(String(state.noteHeaderDefault || "")) >= 0
          ? String(state.noteHeaderDefault)
          : (criteria[0] || ""));
      fieldIndividualTitle.value = "";
      syncClassificationTrigger();
      return;
    }
    const comments = renderIndividualGroupOptions(selectedId);
    const selected = existing ? comments.find(function (entry) {
      return entry.id === selectedIndividualCommentId();
    }) : null;
    fieldIndividualTitle.value = title != null && String(title)
      ? String(title)
      : (selected ? selected.title : "");
    syncClassificationTrigger();
  }

  function setIndividualTitleMode(enabled, title, selectedId) {
    if (!fieldIndividualTitle) return;
    if (fieldHeaderGroup) {
      if (enabled) {
        showGroupedClassification(selectedId == null ? individualNewModeValue : individualOptionValue, "", selectedId, title);
      } else {
        fieldIndividualFields.hidden = true;
        fieldIndividualTitle.required = false;
        fieldIndividualTitle.value = "";
      }
      return;
    }
    if (fieldIndividualFields) fieldIndividualFields.hidden = !enabled;
    fieldIndividualTitle.required = !!enabled;
    if (fieldIndividualTitleLabel) fieldIndividualTitleLabel.hidden = false;
    const groups = enabled ? availableIndividualComments() : [];
    if (fieldIndividualFields) fieldIndividualFields.classList.toggle("has-groups", groups.length > 0);
    renderIndividualGroupOptions(selectedId);
    if (enabled && title != null) fieldIndividualTitle.value = String(title);
    if (!enabled) fieldIndividualTitle.value = "";
  }

  function individualModeSelected() {
    if (fieldHeaderGroup) {
      return fieldHeaderGroup.value === individualOptionValue || fieldHeaderGroup.value === individualNewModeValue;
    }
    return !!fieldHeader && fieldHeader.tagName === "SELECT" && fieldHeader.value === individualOptionValue;
  }

  function setHeaderValue(value) {
    if (!fieldHeader) return;
    const text = String(value == null ? "" : value);
    if (fieldHeaderGroup) {
      if (text === individualOptionValue || text === individualNewModeValue) {
        showGroupedClassification(text, "", null, "");
        return;
      }
      const group = headerGroupForCriterion(text) || groupedHeaderOptions()[0];
      showGroupedClassification(group ? String(group.id) : individualNewModeValue, text, null, "");
      return;
    }
    if (fieldHeader.tagName === "SELECT" && text && !Array.from(fieldHeader.options).some(function (option) {
      return option.value === text;
    })) {
      const option = document.createElement("option");
      option.value = text;
      option.textContent = text;
      fieldHeader.appendChild(option);
    }
    fieldHeader.value = text;
  }

  state.setNoteHeaderDefault = function (value) {
    state.noteHeaderDefault = String(value == null ? "" : value);
  };
  state.setNoteHeaderGroups = function (groups, defaultValue) {
    const selectedHeader = !individualModeSelected() && fieldHeader ? fieldHeader.value : "";
    state.noteHeaderGroups = (Array.isArray(groups) ? groups : []).map(function (group) {
      return {
        id: String(group.id),
        name: String(group.name == null ? group.id : group.name),
        criteria: Array.isArray(group.criteria) ? group.criteria.map(String) : [],
      };
    });
    state.noteHeaderDefault = String(defaultValue == null ? state.noteHeaderDefault || "" : defaultValue);
    setHeaderValue(selectedHeader || state.noteHeaderDefault);
  };
  state.setNoteHeaderOptions = function (values, defaultValue) {
    if (!fieldHeader || fieldHeader.tagName !== "SELECT") return;
    const selected = fieldHeader.value;
    const placeholder = fieldHeader.options[0];
    fieldHeader.replaceChildren(placeholder);
    (Array.isArray(values) ? values : []).forEach(function (value) {
      const text = String(value == null ? "" : value).trim();
      if (!text || Array.from(fieldHeader.options).some(function (option) { return option.value === text; })) return;
      const option = document.createElement("option");
      option.value = text;
      option.textContent = text;
      fieldHeader.appendChild(option);
    });
    if (state.noteIndividualOption) {
      const option = document.createElement("option");
      option.value = individualOptionValue;
      option.textContent = noteUiText("Individual comment…", "Индивидуальный комментарий…");
      fieldHeader.appendChild(option);
    }
    state.noteHeaderOptions = Array.isArray(values) ? values.map(String) : [];
    state.noteHeaderDefault = String(defaultValue == null ? state.noteHeaderDefault || "" : defaultValue);
    setHeaderValue(selected);
  };
  if (fieldHeaderGroup) fieldHeaderGroup.addEventListener("change", function () {
    const mode = fieldHeaderGroup.value;
    const currentHeader = fieldHeader ? fieldHeader.value : "";
    showGroupedClassification(mode, currentHeader, null, "");
    if (classificationTrigger) classificationTrigger.focus();
    else if (mode === individualNewModeValue) fieldIndividualTitle.focus();
    else if (mode === individualOptionValue) fieldIndividualGroup.focus();
    else fieldHeader.focus();
  });
  if (classificationTrigger) classificationTrigger.addEventListener("click", function () {
    if (classificationMenuStack && !classificationMenuStack.hidden) closeClassificationMenu(false);
    else openClassificationMenu(true);
  });
  if (classificationMenuStack) classificationMenuStack.addEventListener("keydown", function (event) {
    const menu = event.target && event.target.closest ? event.target.closest(".note-classification-menu") : null;
    const item = event.target && event.target.closest ? event.target.closest(".note-classification-menu-item") : null;
    if (!menu || !item) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      moveClassificationMenuFocus(menu, event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "ArrowRight" && menu === classificationPrimaryMenu && item.classList.contains("has-submenu")) {
      event.preventDefault();
      previewClassificationMode(item.dataset.mode, true);
    } else if (event.key === "ArrowLeft" && menu === classificationSecondaryMenu) {
      event.preventDefault();
      const active = classificationPrimaryMenu && classificationPrimaryMenu.querySelector(".note-classification-menu-item.is-active");
      if (active) active.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeClassificationMenu(true);
    } else if (event.key === "Tab") {
      closeClassificationMenu(false);
    }
  });
  document.addEventListener("pointerdown", function (event) {
    if (!classificationMenuStack || classificationMenuStack.hidden || !classificationTrigger) return;
    if (classificationMenuStack.contains(event.target) || classificationTrigger.contains(event.target)) return;
    closeClassificationMenu(false);
  });
  if (!fieldHeaderGroup && fieldHeader && fieldIndividualTitle) fieldHeader.addEventListener("change", function () {
    setIndividualTitleMode(individualModeSelected(), "", null);
    if (individualModeSelected()) {
      if (fieldIndividualGroup && availableIndividualComments().length) fieldIndividualGroup.focus();
      else fieldIndividualTitle.focus();
    }
  });
  if (fieldIndividualGroup) fieldIndividualGroup.addEventListener("change", function () {
    const id = selectedIndividualCommentId();
    const group = availableIndividualComments().find(function (entry) { return entry.id === id; });
    fieldIndividualTitle.value = group ? group.title : "";
    fieldIndividualTitle.focus();
  });
  if (fieldIndividualTitle) fieldIndividualTitle.addEventListener("input", syncClassificationTrigger);
  syncClassificationTrigger();

  let noteClipboardMessageTimer = null;
  function showNoteClipboardMessage(message, kind) {
    let status = document.getElementById("note-clipboard-status");
    if (!status) {
      status = document.createElement("div");
      status.id = "note-clipboard-status";
      status.className = "note-clipboard-status";
      status.setAttribute("role", "status");
      status.setAttribute("aria-live", "polite");
      document.body.appendChild(status);
    }
    status.textContent = message;
    status.dataset.kind = kind || "success";
    status.classList.add("open");
    if (noteClipboardMessageTimer) clearTimeout(noteClipboardMessageTimer);
    noteClipboardMessageTimer = setTimeout(function () { status.classList.remove("open"); }, 2400);
  }

  function writeClipboardText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try {
        if (!document.execCommand("copy")) throw new Error("copy command was rejected");
        resolve();
      } catch (error) { reject(error); }
      area.remove();
    });
  }

  function copyNoteToClipboard(note, includeAnchors) {
    return writeClipboardText(serializeNoteClipboard(note, includeAnchors)).then(function () {
      showNoteClipboardMessage(includeAnchors ? "Copied note with anchors" : "Copied note fields");
    }, function () {
      showNoteClipboardMessage("Could not access the clipboard", "error");
    });
  }

  function applyClipboardNoteToModal(parsed) {
    if (!parsed || !parsed.note) return false;
    const note = parsed.note;
    const individual = note.kind === "individual" && !!fieldIndividualTitle;
    setHeaderValue(individual ? individualOptionValue : (note.header || ""));
    setIndividualTitleMode(individual, individual ? (note.header || "") : "", null);
    if (fieldComment) fieldComment.value = note.comment || "";
    renderNoteCommentPreview();
    if (fieldColor && note.color) fieldColor.value = safeHexColor(note.color);
    if (note.color_mode === "manual" || note.color_mode === "auto") setModalColorMode(note.color_mode);
    else if (note.color) setModalColorMode("manual");
    if (fieldOpacity && note.opacity != null) {
      fieldOpacity.value = String(noteOpacity({ opacity: note.opacity }));
      syncOpacityLabel();
    }
    showNoteClipboardMessage(parsed.anchorsIncluded
      ? "Pasted note fields; current anchors kept"
      : "Pasted note fields");
    return true;
  }

  function pasteClipboardNoteOnNotebook(parsed) {
    if (notesLocked) {
      showNoteClipboardMessage("Notes are read-only", "error");
      return false;
    }
    if (!parsed || !parsed.note || !parsed.anchorsIncluded || !parsed.note.anchors.length) {
      showNoteClipboardMessage("This copy has no anchors; paste it into an open note editor", "error");
      return false;
    }
    const maxId = notes().reduce(function (m, n) { return Math.max(m, Number(n.note_id) || 0); }, -1);
    const restored = restoreClipboardAnchorLocations(parsed.note);
    const note = normalizeNote(Object.assign({}, restored, { note_id: maxId + 1 }), maxId + 1);
    if (note.kind === "individual") note.individual_comment_id = newIndividualCommentId();
    resolveNotesCellIds([note]);
    const unresolved = (note.anchors || []).filter(function (anchor) { return !clipboardAnchorIsPasteable(anchor); });
    if (unresolved.length) {
      showNoteClipboardMessage("Could not paste note: " + unresolved.length +
        (unresolved.length === 1 ? " anchor does" : " anchors do") + " not match this notebook", "error");
      return false;
    }
    notes().push(note);
    persistAndRefresh();
    showNoteClipboardMessage("Pasted note with anchors");
    return true;
  }

  function handleNoteClipboardText(text) {
    const parsed = parseNoteClipboardText(text);
    if (!parsed) return false;
    if (modalIsOpen()) return applyClipboardNoteToModal(parsed);
    return pasteClipboardNoteOnNotebook(parsed);
  }

  document.body.addEventListener("click", function (ev) {
    const button = ev.target.closest && ev.target.closest("button[data-copy-note]");
    if (!button) return;
    const card = button.closest(".note-card[data-note]");
    if (!card) return;
    const id = parseInt(card.getAttribute("data-note"), 10);
    const note = notes().find(function (item) { return item.note_id === id; });
    if (!note) return;
    ev.preventDefault();
    ev.stopPropagation();
    copyNoteToClipboard(note, button.getAttribute("data-copy-note") === "anchors");
  });

  document.addEventListener("paste", function (ev) {
    const text = ev.clipboardData && ev.clipboardData.getData("text/plain");
    if (!text || !parseNoteClipboardText(text)) return;
    if (!modalIsOpen()) {
      const target = ev.target;
      const tag = (target && target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || (target && target.isContentEditable)) return;
    }
    ev.preventDefault();
    handleNoteClipboardText(text);
  });

  if (modalPasteNote) modalPasteNote.addEventListener("click", function () {
    if (!navigator.clipboard || typeof navigator.clipboard.readText !== "function") {
      showNoteClipboardMessage("Use Ctrl/Cmd+V to paste a copied note", "error");
      return;
    }
    navigator.clipboard.readText().then(function (text) {
      if (!handleNoteClipboardText(text)) showNoteClipboardMessage("Clipboard does not contain a copied note", "error");
    }, function () {
      showNoteClipboardMessage("Use Ctrl/Cmd+V to paste a copied note", "error");
    });
  });

  function setModalColorMode(mode) {
    modalColorMode = mode === "manual" ? "manual" : (mode === "auto" ? "auto" : null);
    if (fieldColorMode) {
      fieldColorMode.textContent = modalColorMode === "manual"
        ? "Manual color"
        : (modalColorMode === "auto" ? "Automatic color" : "Stored color");
    }
    if (fieldColorAuto) {
      fieldColorAuto.hidden = !state.autoColorNotes;
      fieldColorAuto.disabled = !!fieldColor.disabled || modalColorMode === "auto";
    }
  }

  if (fieldColor) fieldColor.addEventListener("input", function () { setModalColorMode("manual"); });
  if (fieldColorAuto) fieldColorAuto.addEventListener("click", function () { setModalColorMode("auto"); });

  function syncOpacityLabel() {
    if (fieldOpacityVal && fieldOpacity) {
      const pct = Number(fieldOpacity.value) * 100;
      fieldOpacityVal.textContent = (Number.isFinite(pct) ? pct : 100).toFixed(1) + "%";
    }
  }
  if (fieldOpacity) {
    fieldOpacity.addEventListener("input", syncOpacityLabel);
  }

  const modeNew = document.getElementById("note-mode-new");
  const modeAttach = document.getElementById("note-mode-attach");
  const modeRow = document.getElementById("note-mode-row");
  const attachPicked = document.getElementById("note-attach-picked");
  const attachPickedLabel = document.getElementById("note-attach-picked-label");
  const placementRow = document.getElementById("note-placement-row");
  const placeSelection = document.getElementById("note-place-selection");
  const placeAbove = document.getElementById("note-place-above");
  const placeBelow = document.getElementById("note-place-below");
  const attachPickBanner = document.getElementById("attach-pick-banner");

  function captureAnchorReselectDraft() {
    return {
      color: fieldColor ? fieldColor.value : DEFAULT_NOTE_COLOR,
      colorMode: modalColorMode,
      opacity: fieldOpacity ? fieldOpacity.value : "1",
      header: fieldHeader ? fieldHeader.value : "",
      individualCommentId: selectedIndividualCommentId(),
      individualTitle: fieldIndividualTitle ? fieldIndividualTitle.value : "",
      comment: fieldComment ? fieldComment.value : ""
    };
  }

  function restoreAnchorReselectDraft(draft) {
    if (!draft) return;
    if (fieldColor) fieldColor.value = draft.color || DEFAULT_NOTE_COLOR;
    setModalColorMode(draft.colorMode);
    if (fieldOpacity) {
      fieldOpacity.value = draft.opacity != null ? String(draft.opacity) : "1";
      syncOpacityLabel();
    }
    setHeaderValue(draft.header || "");
    setIndividualTitleMode(draft.header === individualOptionValue, draft.individualTitle || "", draft.individualCommentId);
    if (fieldComment) fieldComment.value = draft.comment || "";
    renderNoteCommentPreview();
  }

  function showAnchorReselectPrompt() {
    if (!anchorReselectState) return;
    document.body.classList.add("anchor-reselect-mode");
    if (attachPickBanner) {
      attachPickBanner.textContent = anchorReselectState.operation === "add"
        ? "Select text to add an anchor · Right-click for anchor types · Esc to cancel"
        : "Select text to replace the anchor · Right-click for anchor types · Esc to cancel";
      attachPickBanner.hidden = false;
    }
  }

  function hideAnchorReselectPrompt() {
    if (attachPickBanner) attachPickBanner.hidden = true;
  }

  function clearAnchorReselectSelection() {
    pending = null;
    if (selBar) selBar.classList.remove("open");
    const selection = window.getSelection && window.getSelection();
    if (selection && selection.removeAllRanges) selection.removeAllRanges();
  }

  function reopenAnchorReselectEditor(active, focusAnchor) {
    if (!active) return;
    const note = notes().find(function (item) { return item.note_id === active.noteId; });
    if (!note) return;
    openModal("edit", note, {
      focusAnchor: focusAnchor != null ? focusAnchor : active.anchorIndex
    });
    restoreAnchorReselectDraft(active.draft);
  }

  function endAnchorReselect(reopenEditor) {
    const active = anchorReselectState;
    anchorReselectState = null;
    document.body.classList.remove("anchor-reselect-mode");
    hideAnchorReselectPrompt();
    clearAnchorReselectSelection();
    const actions = document.getElementById("sel-bar-actions");
    const reselectActions = document.getElementById("anchor-reselect-actions");
    if (actions) actions.hidden = false;
    if (reselectActions) reselectActions.hidden = true;
    if (reopenEditor) reopenAnchorReselectEditor(active, active.returnFocusAnchor);
  }

  function beginAnchorReselect(noteId, anchorIndex) {
    const note = notes().find(function (item) { return item.note_id === noteId; });
    const norm = note && normalizeNote(note, note.note_id);
    if (!norm || !norm.anchors || anchorIndex < 0 || anchorIndex >= norm.anchors.length) return;
    const draft = captureAnchorReselectDraft();
    closeModal();
    anchorReselectState = {
      operation: "reselect",
      noteId: noteId,
      anchorIndex: anchorIndex,
      returnFocusAnchor: focusAnchorIndex,
      draft: draft
    };
    clearAnchorReselectSelection();
    showAnchorReselectPrompt();
  }

  function beginAnchorAdd(noteId) {
    const note = notes().find(function (item) { return item.note_id === noteId; });
    const norm = note && normalizeNote(note, note.note_id);
    if (!norm || !norm.anchors) return;
    const draft = captureAnchorReselectDraft();
    const returnFocusAnchor = focusAnchorIndex;
    closeModal();
    anchorReselectState = {
      operation: "add",
      noteId: noteId,
      anchorIndex: norm.anchors.length,
      returnFocusAnchor: returnFocusAnchor,
      draft: draft
    };
    clearAnchorReselectSelection();
    showAnchorReselectPrompt();
  }

  function cancelAnchorReselect() {
    if (!anchorReselectState) return;
    endAnchorReselect(true);
  }

  function completeAnchorReselect(anchor) {
    if (!anchorReselectState || !anchor) return;
    const active = anchorReselectState;
    const note = notes().find(function (item) { return item.note_id === active.noteId; });
    if (!note) {
      endAnchorReselect(false);
      return;
    }
    const replacement = buildAnchorFromPlacement(anchor, anchor.placement || "selection");
    if (!replacement || replacement.error) {
      alert((replacement && replacement.error) || "Could not select this anchor.");
      return;
    }
    if (replacement.target === "note" && replacement.parent_note_id === active.noteId) {
      alert("A note cannot use its own comment as an anchor.");
      return;
    }
    const norm = normalizeNote(note, note.note_id);
    if (!norm.anchors) {
      endAnchorReselect(false);
      return;
    }
    let focusAnchor = active.anchorIndex;
    if (active.operation === "add") {
      focusAnchor = norm.anchors.length;
      norm.anchors.push(normalizeAnchorToNewNotebook(replacement));
    } else {
      if (active.anchorIndex < 0 || active.anchorIndex >= norm.anchors.length) {
        endAnchorReselect(false);
        return;
      }
      norm.anchors[active.anchorIndex] = normalizeAnchorToNewNotebook(replacement);
    }
    replaceNoteInPlace(note, norm);
    endAnchorReselect(false);
    persistAndRefresh();
    reopenAnchorReselectEditor(active, focusAnchor);
  }

  function selectAnchorReselectFromSelection() {
    if (!anchorReselectState || !pending) return;
    completeAnchorReselect(pending);
  }

  function setAttachModeUI(isAttach, isEdit) {
    if (modeRow) modeRow.style.display = isEdit ? "none" : "flex";
    if (attachPicked) attachPicked.hidden = !(!isEdit && isAttach && attachTargetId != null);
    const lockMeta = !isEdit && isAttach;
    if (fieldColor) fieldColor.disabled = lockMeta;
    if (fieldOpacity) fieldOpacity.disabled = lockMeta;
    if (fieldHeader) fieldHeader.disabled = lockMeta;
    if (fieldIndividualGroup) fieldIndividualGroup.disabled = lockMeta;
    if (fieldIndividualTitle) fieldIndividualTitle.disabled = lockMeta;
    if (fieldComment) fieldComment.disabled = lockMeta;
    if (fieldColorAuto) fieldColorAuto.disabled = lockMeta || modalColorMode === "auto";
  }

  function updateAttachPickedLabel() {
    if (!attachPicked || !attachPickedLabel) return;
    if (attachTargetId == null) {
      attachPicked.hidden = true;
      attachPickedLabel.textContent = "";
      return;
    }
    const n = notes().find(function (x) { return x.note_id === attachTargetId; });
    attachPickedLabel.textContent = n ? noteLabel(n) : ("#" + attachTargetId);
    attachPicked.hidden = false;
  }

  function fillMetaFromNote(n) {
    if (!n) return;
    fieldColor.value = n.color || DEFAULT_NOTE_COLOR;
    setModalColorMode(n.color_mode === "manual" ? "manual" : (state.autoColorNotes ? "auto" : n.color_mode));
    if (fieldOpacity) {
      fieldOpacity.value = String(noteOpacity(n));
      syncOpacityLabel();
    }
    const individual = n.kind === "individual";
    setHeaderValue(individual ? individualOptionValue : (n.header || ""));
    setIndividualTitleMode(individual, individual ? (n.header || "") : "", individual ? n.individual_comment_id : null);
    fieldComment.value = n.comment || "";
    renderNoteCommentPreview();
  }

  function selectedPlacement() {
    if (placeAbove && placeAbove.checked) return "above";
    if (placeBelow && placeBelow.checked) return "below";
    return "selection";
  }

  function setPlacementUI(value, opts) {
    opts = opts || {};
    const v = value === "above" || value === "below" ? value : "selection";
    if (placeSelection) placeSelection.checked = v === "selection";
    if (placeAbove) placeAbove.checked = v === "above";
    if (placeBelow) placeBelow.checked = v === "below";
    if (placementRow) {
      placementRow.style.display = opts.hide ? "none" : "";
    }
  }

  function applyPlacementToModal(placement) {
    if (!modalBaseData) return false;
    backdrop.dataset.startCellId = "";
    backdrop.dataset.endCellId = "";
    if (placement === "cell-above" || placement === "cell-below") {
      const srcPending = pending || attachPickPending || modalBaseData;
      const built = buildAnchorFromPlacement(srcPending, placement);
      if (built.error) {
        alert(built.error);
        setPlacementUI("selection");
        return false;
      }
      backdrop.dataset.cellId = String(built.cell_id != null ? built.cell_id : "");
      backdrop.dataset.substring = "";
      backdrop.dataset.target = "between_cells";
      backdrop.dataset.parent = "";
      backdrop.dataset.outputIndex = "";
      backdrop.dataset.afterLine = "";
      backdrop.dataset.side = built.side === "above" ? "above" : "below";
      backdrop.dataset.line = built.line != null ? String(built.line) : "";
      renderPendingAnchors(modalBaseData, placement);
      return true;
    }
    if (placement === "above" || placement === "below") {
      // Prefer deriving from live pending/selection; fall back to modalBaseData cell
      const srcPending = pending || attachPickPending || modalBaseData;
      if (srcPending.target === "note" || srcPending.target === "output") {
        alert("Between-lines notes attach to cell source lines. Select text in a code or markdown cell.");
        setPlacementUI("selection");
        return false;
      }
      const cellId = srcPending.cell_id != null ? srcPending.cell_id : srcPending.cell;
      if (cellId == null || cellId === "" || cellId < 0) {
        alert("Select text in a notebook cell first.");
        setPlacementUI("selection");
        return false;
      }
      const source = cellSource(cellId);
      let offset = 0;
      if (srcPending.substring) {
        const idx = findNth(source, srcPending.substring, srcPending.occurrence || 0);
        offset = idx >= 0 ? idx : 0;
      } else if (srcPending.target === "between_lines" && srcPending.after_line != null) {
        // Already a between-lines payload — keep after_line, just flip side if needed
        const info = {
          target: "between_lines",
          cell_id: cellId,
          after_line: srcPending.after_line,
          side: placement,
          substring: "",
          occurrence: 0
        };
        // Recompute after_line from side using selection line when possible
        const recomputed = betweenLinesFromOffset(cellId, source, offset, placement);
        const use = recomputed.error ? info : recomputed;
        backdrop.dataset.cellId = String(use.cell_id != null ? use.cell_id : "");
        backdrop.dataset.substring = "";
        backdrop.dataset.target = "between_lines";
        backdrop.dataset.parent = "";
        backdrop.dataset.outputIndex = "";
        backdrop.dataset.afterLine = use.after_line != null ? String(use.after_line) : "";
        backdrop.dataset.side = use.side === "above" || use.side === "below" ? use.side : "";
        renderPendingAnchors(modalBaseData, placement);
        return true;
      }
      const info = betweenLinesFromOffset(cellId, source, offset, placement);
      if (info.error) {
        alert(info.error);
        setPlacementUI("selection");
        return false;
      }
      backdrop.dataset.cellId = String(info.cell_id != null ? info.cell_id : "");
      backdrop.dataset.substring = "";
      backdrop.dataset.target = "between_lines";
      backdrop.dataset.parent = "";
      backdrop.dataset.outputIndex = "";
      backdrop.dataset.afterLine = info.after_line != null ? String(info.after_line) : "";
      backdrop.dataset.side = info.side === "above" || info.side === "below" ? info.side : "";
      renderPendingAnchors(modalBaseData, placement);
      return true;
    }
    // selection (highlight / nested / output)
    const data = modalBaseData;
    backdrop.dataset.cellId = String(data.cell_id != null ? data.cell_id : "");
    backdrop.dataset.substring = data.substring || "";
    backdrop.dataset.target = data.target || "cell";
    backdrop.dataset.parent = data.parent_note_id != null ? String(data.parent_note_id) : "";
    backdrop.dataset.outputIndex = data.output_index != null ? String(data.output_index) : "";
    backdrop.dataset.afterLine = "";
    backdrop.dataset.side = "";
    backdrop.dataset.startCellId = data.start_cell_id != null ? String(data.start_cell_id) : "";
    backdrop.dataset.endCellId = data.end_cell_id != null ? String(data.end_cell_id) : "";
    renderPendingAnchors(modalBaseData, placement);
    return true;
  }

  function onPlacementChange() {
    applyPlacementToModal(selectedPlacement());
  }
  if (placeSelection) placeSelection.addEventListener("change", onPlacementChange);
  if (placeAbove) placeAbove.addEventListener("change", onPlacementChange);
  if (placeBelow) placeBelow.addEventListener("change", onPlacementChange);

  function endAttachPickMode() {
    attachPickActive = false;
    attachPickPending = null;
    document.body.classList.remove("attach-pick-mode");
    if (attachPickBanner) attachPickBanner.hidden = true;
  }

  function beginAttachPickMode(info) {
    if (!info) return;
    if (!notes().length) {
      alert(noteUiText("No existing notes to attach to. Make a note first.", "Нет комментариев, к которым можно добавить привязку. Сначала создайте комментарий."));
      return;
    }
    attachPickActive = true;
    attachPickPending = Object.assign({}, info);
    pending = attachPickPending;
    document.body.classList.add("attach-pick-mode");
    if (attachPickBanner) {
      const kept = info.selection_batch && info.selection_batch.length > 1 ? info.selection_batch.length : 1;
      attachPickBanner.textContent = state.noteUiLocale === "ru"
        ? (kept > 1 ? "Выберите карточку комментария, чтобы добавить " + kept + " привязки · Esc — отмена" : "Выберите карточку комментария · Esc — отмена")
        : (kept > 1 ? "Click a note card to attach " + kept + " anchors · Esc to cancel" : "Click a note card to attach the selection · Esc to cancel");
      attachPickBanner.hidden = false;
    }
    selBar.classList.remove("open");
  }

  function completeAttachPick(noteId) {
    if (!attachPickActive) return;
    const n = notes().find(function (x) { return x.note_id === noteId; });
    if (!n) return;
    const info = attachPickPending || pending;
    endAttachPickMode();
    if (!info) return;
    attachTargetId = n.note_id;
    if (info.placement) {
      placementPending = Object.assign({}, info, { intent: "attach" });
      placementTargetId = n.note_id;
      confirmPlacementAttach();
      return;
    }
    openPlacementModal(info, n);
  }

  const placementBackdrop = document.getElementById("placement-modal");
  const placeOnlySelection = document.getElementById("place-only-selection");
  const placeOnlyAbove = document.getElementById("place-only-above");
  const placeOnlyBelow = document.getElementById("place-only-below");
  const placeOnlyCellAbove = document.getElementById("place-only-cell-above");
  const placeOnlyCellBelow = document.getElementById("place-only-cell-below");
  let placeOnlyBetweenLines = document.getElementById("place-only-between-lines");
  let placeOnlyBetweenCells = document.getElementById("place-only-between-cells");
  const placeOnlyCellRange = document.getElementById("place-only-cell-range");
  const cellRangePickBanner = document.getElementById("cell-range-pick-banner");
  const placementPreview = document.getElementById("placement-preview");
  const placementAttachLabel = document.getElementById("placement-attach-label");
  let placementPending = null;
  let placementTargetId = null;
  let cellRangePickActive = false;
  let cellRangePickStartId = null;
  let cellRangePickContext = null;
  let gapPickActive = false;
  let gapPickKind = null;
  let gapPickContext = null;
  let gapPickPreview = null;
  let gapPickTargetRefreshFrame = null;

  function ensureContextPlacementChoices() {
    const grid = document.getElementById("placement-only-row");
    if (!grid) return;
    [placeOnlyAbove, placeOnlyBelow, placeOnlyCellAbove, placeOnlyCellBelow].forEach(function (input) {
      const label = input && input.closest ? input.closest("label") : null;
      if (label) label.classList.add("placement-direction-option");
    });
    function ensureChoice(input, id, value, text) {
      if (input) {
        const existingLabel = input.closest && input.closest("label");
        if (existingLabel) existingLabel.classList.add("placement-context-option");
        return input;
      }
      const label = document.createElement("label");
      label.className = "placement-context-option";
      const created = document.createElement("input");
      created.type = "radio";
      created.name = "placement-only";
      created.id = id;
      created.value = value;
      label.appendChild(created);
      label.appendChild(document.createTextNode(" " + text));
      const rangeLabel = placeOnlyCellRange && placeOnlyCellRange.closest
        ? placeOnlyCellRange.closest("label")
        : null;
      grid.insertBefore(label, rangeLabel || null);
      return created;
    }
    placeOnlyBetweenLines = ensureChoice(placeOnlyBetweenLines, "place-only-between-lines", "between-lines", "In-between-lines");
    placeOnlyBetweenCells = ensureChoice(placeOnlyBetweenCells, "place-only-between-cells", "between-cells", "In-between-cells");
    const rangeLabel = placeOnlyCellRange && placeOnlyCellRange.closest ? placeOnlyCellRange.closest("label") : null;
    if (rangeLabel) {
      const textNode = Array.prototype.slice.call(rangeLabel.childNodes).find(function (node) { return node.nodeType === 3; });
      if (textNode) textNode.nodeValue = " Cells range";
    }
  }

  ensureContextPlacementChoices();

  function setContextPlacementChoiceVisibility(fromContextMenu) {
    [placeOnlyAbove, placeOnlyBelow, placeOnlyCellAbove, placeOnlyCellBelow].forEach(function (input) {
      const label = input && input.closest ? input.closest("label") : null;
      if (label) label.style.display = fromContextMenu ? "none" : "";
    });
    [placeOnlyBetweenLines, placeOnlyBetweenCells].forEach(function (input) {
      const label = input && input.closest ? input.closest("label") : null;
      if (label) label.style.display = fromContextMenu ? "inline-flex" : "none";
    });
  }

  function placementOnlyValue() {
    if (placeOnlyBetweenLines && placeOnlyBetweenLines.checked) return "between-lines";
    if (placeOnlyBetweenCells && placeOnlyBetweenCells.checked) return "between-cells";
    if (placeOnlyCellRange && placeOnlyCellRange.checked) return "cell-range";
    if (placeOnlyCellAbove && placeOnlyCellAbove.checked) return "cell-above";
    if (placeOnlyCellBelow && placeOnlyCellBelow.checked) return "cell-below";
    if (placeOnlyAbove && placeOnlyAbove.checked) return "above";
    if (placeOnlyBelow && placeOnlyBelow.checked) return "below";
    return "selection";
  }

  function selectionLineForInfo(info) {
    if (!info) return 0;
    const cellId = info.cell_id != null ? info.cell_id : info.cell;
    const source = studentSourceForCell(cellId);
    let offset = null;
    if (Array.isArray(info.range) && info.range.length) {
      offset = Math.max(0, Number(info.range[0]) || 0);
    } else if (info.substring) {
      const idx = findNth(source, info.substring, info.occurrence || 0);
      offset = idx >= 0 ? idx : 0;
    } else if (info.line != null && info.line !== "") {
      const kept = Number(info.line);
      if (Number.isFinite(kept)) return Math.max(0, kept | 0);
    }
    if (offset == null) return 0;
    return selectionLineIndex(source, offset);
  }

  function buildAnchorFromPlacement(info, placement) {
    if (info && info.picked_direct && info.target === "between_lines") {
      return {
        target: "between_lines", cell_id: info.cell_id, after_line: info.after_line,
        line_range: Array.isArray(info.line_range) ? info.line_range.slice(0, 2) : null,
        side: info.side === "above" ? "above" : "below", substring: "", occurrence: 0
      };
    }
    if (info && info.picked_direct && info.target === "between_cells") {
      return {
        target: "between_cells", cell_id: info.cell_id,
        side: info.side === "above" ? "above" : "below", substring: "", occurrence: 0
      };
    }
    if (info && info.target === "cell_range") {
      return {
        target: "cell_range",
        start_cell_id: String(info.start_cell_id || ""),
        end_cell_id: String(info.end_cell_id || "")
      };
    }
    if (placement === "cell-above" || placement === "cell-below") {
      if (!info || info.target === "note" || info.target === "output") {
        return { error: "Between-cells anchors attach to a notebook cell. Select text in a code or markdown cell." };
      }
      const cellId = info.cell_id != null ? info.cell_id : info.cell;
      if (cellId == null || cellId === "") {
        return { error: "Select text in a notebook cell first." };
      }
      return {
        target: "between_cells",
        cell_id: cellId,
        side: placement === "cell-above" ? "above" : "below",
        substring: "",
        occurrence: 0,
        line: selectionLineForInfo(info)
      };
    }
    if (placement === "above" || placement === "below") {
      if (info.target === "note" || info.target === "output") {
        return { error: "Between-lines notes attach to cell source lines. Select text in a code or markdown cell." };
      }
      const cellId = info.cell_id != null ? info.cell_id : info.cell;
      if (cellId == null || cellId === "") {
        return { error: "Select text in a notebook cell first." };
      }
      const source = studentSourceForCell(cellId);
      let offset = Array.isArray(info.range) ? Math.max(0, Number(info.range[0]) || 0) : 0;
      if (!Array.isArray(info.range) && info.substring) {
        const idx = findNth(source, info.substring, info.occurrence || 0);
        offset = idx >= 0 ? idx : 0;
      }
      const built = betweenLinesFromOffset(cellId, source, offset, placement);
      if (built.error) return built;
      return {
        target: "between_lines",
        cell_id: built.cell_id,
        after_line: built.after_line,
        line_range: built.line_range,
        side: built.side,
        substring: "",
        occurrence: 0
      };
    }
    const a = {
      target: info.target || "cell",
      substring: info.substring || "",
      occurrence: info.occurrence || 0,
      range: Array.isArray(info.range) ? info.range.slice(0, 2) : null
    };
    if (a.target === "note") a.parent_note_id = info.parent_note_id;
    else if (a.target === "output") {
      a.cell_id = info.cell_id != null ? info.cell_id : info.cell;
      a.output_index = info.output_index || 0;
    } else {
      a.cell_id = info.cell_id != null ? info.cell_id : info.cell;
    }
    return a;
  }

  function syncPlacementPreview() {
    if (!placementPending || !placementPreview) return;
    const placement = placementOnlyValue();
    if (placement === "between-lines") {
      placementPreview.textContent = "Continue, then click the gap between two lines. The top and bottom edges of a cell are also available.";
      return;
    }
    if (placement === "between-cells") {
      placementPreview.textContent = "Continue, then click the gap between two cells. The top and bottom edges of the notebook are also available.";
      return;
    }
    if (placement === "cell-range") {
      placementPreview.textContent = "Choose the first and last included cells after continuing.";
      return;
    }
    const a = buildAnchorFromPlacement(placementPending, placement);
    if (a.error) {
      placementPreview.textContent = a.error;
      return;
    }
    if (a.target === "between_cells") {
      placementPreview.textContent = a.side === "above"
        ? "Between cells, in the gap above this cell"
        : "Between cells, in the gap below this cell";
    } else if (a.target === "between_lines") {
      renderBetweenLinesPlacementPreview(a);
    } else {
      placementPreview.textContent = a.substring
        ? ('"' + truncatePreview(a.substring, 80) + '"')
        : "(selection)";
    }
  }

  function renderBetweenLinesPlacementPreview(anchor) {
    if (!placementPreview) return;
    const source = studentSourceForCell(anchor.cell_id);
    const lines = source.length ? source.split("\n") : [""];
    const afterLine = Math.max(-1, Math.min(lines.length - 1, Number(anchor.after_line) || 0));
    let first = Math.max(0, afterLine - 1);
    if (afterLine < 0) first = 0;
    if (afterLine >= lines.length - 1) first = Math.max(0, lines.length - 3);
    const last = Math.min(lines.length - 1, first + 2);
    placementPreview.textContent = "";

    const codePreview = document.createElement("div");
    codePreview.className = "between-lines-preview";
    function appendGap() {
      const gap = document.createElement("div");
      gap.className = "between-lines-preview-gap";
      const label = document.createElement("span");
      label.textContent = noteUiText("Note anchor", "Привязка комментария");
      gap.appendChild(label);
      codePreview.appendChild(gap);
    }
    for (let i = first; i <= last; i++) {
      if (afterLine === i - 1) appendGap();
      const row = document.createElement("div");
      row.className = "between-lines-preview-line";
      const number = document.createElement("span");
      number.className = "between-lines-preview-number";
      number.textContent = String(i + 1);
      const code = document.createElement("code");
      code.className = "between-lines-preview-code";
      code.textContent = lines[i] || " ";
      row.appendChild(number);
      row.appendChild(code);
      codePreview.appendChild(row);
    }
    if (afterLine === last && last === lines.length - 1) appendGap();
    placementPreview.appendChild(codePreview);

    const summary = document.createElement("p");
    summary.className = "between-lines-preview-summary";
    summary.textContent = afterLine < 0
      ? "The anchor will sit before line 1, at the top of the cell."
      : (afterLine >= lines.length - 1
        ? "The anchor will sit after line " + lines.length + ", at the bottom of the cell."
        : "The anchor will sit between lines " + (afterLine + 1) + " and " + (afterLine + 2) + ".");
    placementPreview.appendChild(summary);
  }

  function openPlacementModal(info, note) {
    placementPending = Object.assign({}, info || {});
    if (!placementPending.intent) placementPending.intent = note ? "attach" : "create";
    placementTargetId = note ? note.note_id : null;
    attachTargetId = note ? note.note_id : null;
    const title = document.getElementById("placement-modal-title");
    const attachLine = document.getElementById("placement-attach-line");
    const scope = document.getElementById("placement-scope");
    const confirmBtn = document.getElementById("placement-confirm");
    const fromContextMenu = !!(placementPending && placementPending.context_only);
    setContextPlacementChoiceVisibility(fromContextMenu);
    if (title) {
      if (!fromContextMenu) title.textContent = "Other anchor types";
      else if (placementPending.intent === "reselect") {
        title.textContent = anchorReselectState && anchorReselectState.operation === "add"
          ? "Add anchor"
          : "Reselect anchor";
      }
      else if (placementPending.intent === "queue") title.textContent = "Select an anchor";
      else if (placementPending.intent === "attach-pick") title.textContent = noteUiText("Attach to existing note", "Добавить к комментарию");
      else title.textContent = noteUiText("Make a note", "Создать комментарий");
    }
    if (placementAttachLabel) placementAttachLabel.textContent = note ? noteLabel(note) : "";
    if (attachLine) attachLine.hidden = !note;
    const allowBetween = fromContextMenu || !(info && (info.target === "note" || info.target === "output"));
    if (scope) {
      scope.hidden = false;
      scope.textContent = allowBetween
        ? (fromContextMenu
          ? "Choose the anchor type. You will place it in the notebook in the next step."
          : "Above this line and below this line sit in the gap around that line. Above this cell and below this cell sit in the gap between cells.")
        : "These anchor types need a selection inside a code or markdown cell.";
    }
    if (confirmBtn) {
      confirmBtn.textContent = note ? "Attach"
        : (placementPending.intent === "queue" ? "Keep anchor" : "Continue");
      confirmBtn.disabled = !allowBetween;
    }
    if (placeOnlySelection) placeOnlySelection.checked = !allowBetween;
    if (placeOnlyBetweenLines) {
      placeOnlyBetweenLines.disabled = !fromContextMenu;
      placeOnlyBetweenLines.checked = fromContextMenu;
    }
    if (placeOnlyBetweenCells) {
      placeOnlyBetweenCells.disabled = !fromContextMenu;
      placeOnlyBetweenCells.checked = false;
    }
    if (placeOnlyAbove) {
      placeOnlyAbove.disabled = !allowBetween;
      placeOnlyAbove.checked = allowBetween && !fromContextMenu;
    }
    if (placeOnlyBelow) {
      placeOnlyBelow.disabled = !allowBetween;
      placeOnlyBelow.checked = false;
    }
    if (placeOnlyCellAbove) {
      placeOnlyCellAbove.disabled = !allowBetween;
      placeOnlyCellAbove.checked = false;
    }
    if (placeOnlyCellBelow) {
      placeOnlyCellBelow.disabled = !allowBetween;
      placeOnlyCellBelow.checked = false;
    }
    if (placeOnlyCellRange) {
      placeOnlyCellRange.disabled = false;
      placeOnlyCellRange.checked = false;
    }
    syncPlacementPreview();
    if (placementBackdrop) placementBackdrop.classList.add("open");
    if (placementBackdrop) placementBackdrop.classList.toggle("context-anchor-types", fromContextMenu);
    if (placementPending.intent === "reselect") hideAnchorReselectPrompt();
    selBar.classList.remove("open");
  }

  function closePlacementModal() {
    if (placementBackdrop) placementBackdrop.classList.remove("open");
    if (placementBackdrop) placementBackdrop.classList.remove("context-anchor-types");
    placementPending = null;
    placementTargetId = null;
    pendingQueueRange = null;
    if (anchorReselectState) showAnchorReselectPrompt();
  }

  function placementModalIsOpen() {
    return !!(placementBackdrop && placementBackdrop.classList.contains("open"));
  }

  function endGapPickMode() {
    gapPickActive = false;
    gapPickKind = null;
    gapPickContext = null;
    document.body.classList.remove("anchor-gap-pick-mode");
    document.querySelectorAll(".anchor-line-gap-target").forEach(function (target) {
      target.remove();
    });
    if (gapPickTargetRefreshFrame != null) {
      window.cancelAnimationFrame(gapPickTargetRefreshFrame);
      gapPickTargetRefreshFrame = null;
    }
    if (gapPickPreview) gapPickPreview.remove();
    gapPickPreview = null;
    if (cellRangePickBanner) cellRangePickBanner.hidden = true;
    if (anchorReselectState) showAnchorReselectPrompt();
  }

  function buildLineGapPickTargets() {
    document.querySelectorAll(".anchor-line-gap-target").forEach(function (target) {
      target.remove();
    });
    if (!gapPickActive || gapPickKind !== "between-lines") return;
    document.querySelectorAll("pre.source.annotatable, .md-rendered.annotatable").forEach(function (root) {
      if (!diffRootIsVisible(root)) return;
      const rootRect = root.getBoundingClientRect();
      if (!rootRect.width || !rootRect.height) return;
      const section = root.closest("section.cell");
      if (!section) return;
      const cellId = section.getAttribute("data-cell-id") || section.getAttribute("data-cell");
      const targetCell = newNotebookTargetForCell(cellId);
      const anchorCellId = targetCell ? targetCell.cellId : cellId;
      const source = studentSourceForCell(cellId);
      const lineCount = source.length ? source.split("\n").length : 1;
      const view = diffViewForRoot(cellId, root);
      const displaySource = view.source;
      for (let afterLine = -1; afterLine < lineCount; afterLine++) {
        const displayAfterLine = view.diff
          ? rightAfterLineToDisplay(cellId, displaySource, view.diff, afterLine)
          : afterLine;
        const top = rootRect.top + gapTopRelativeToRoot(root, displaySource, displayAfterLine);
        const target = document.createElement("div");
        target.className = "anchor-line-gap-target";
        target.setAttribute("data-cell-id", String(anchorCellId));
        target.setAttribute("data-after-line", String(afterLine));
        target.setAttribute("data-line-count", String(lineCount));
        target.setAttribute("aria-label", afterLine < 0
          ? "Place note before the first line"
          : (afterLine === lineCount - 1 ? "Place note after the last line" : "Place note between lines"));
        target.style.left = rootRect.left + "px";
        target.style.width = rootRect.width + "px";
        target.style.top = top + "px";
        document.body.appendChild(target);
      }
    });
  }

  function scheduleLineGapPickTargets() {
    if (!gapPickActive || gapPickKind !== "between-lines" || gapPickTargetRefreshFrame != null) return;
    gapPickTargetRefreshFrame = window.requestAnimationFrame(function () {
      gapPickTargetRefreshFrame = null;
      buildLineGapPickTargets();
    });
  }

  function beginGapPickMode(kind, context) {
    endGapPickMode();
    gapPickActive = true;
    gapPickKind = kind;
    gapPickContext = context;
    if (context && context.intent === "reselect") hideAnchorReselectPrompt();
    document.body.classList.add("anchor-gap-pick-mode");
    gapPickPreview = document.createElement("div");
    gapPickPreview.className = "anchor-gap-pick-preview";
    gapPickPreview.hidden = true;
    document.body.appendChild(gapPickPreview);
    if (kind === "between-lines") buildLineGapPickTargets();
    if (cellRangePickBanner) {
      cellRangePickBanner.textContent = kind === "between-lines"
        ? "Click a gap between lines · Cell top and bottom are selectable · Esc to cancel"
        : "Click near a cell edge to choose the gap · Notebook top and bottom are selectable · Esc to cancel";
      cellRangePickBanner.hidden = false;
    }
    if (selBar) selBar.classList.remove("open");
  }

  function gapAnchorAtEvent(ev) {
    if (gapPickKind === "between-lines") {
      const target = ev.target && ev.target.closest ? ev.target : null;
      const gapTarget = target && target.closest(".anchor-line-gap-target");
      if (!gapTarget) return null;
      const afterLine = parseInt(gapTarget.getAttribute("data-after-line"), 10);
      const lineCount = parseInt(gapTarget.getAttribute("data-line-count"), 10) || 1;
      const anchorCellId = gapTarget.getAttribute("data-cell-id");
      const targetRect = gapTarget.getBoundingClientRect();
      return {
        anchor: {
          target: "between_lines", cell_id: anchorCellId, after_line: afterLine,
          line_range: [Math.max(0, afterLine), Math.min(lineCount, Math.max(0, afterLine) + 1)],
          side: afterLine < 0 ? "above" : "below", substring: "", occurrence: 0,
          picked_direct: true, context_only: true
        },
        rect: { left: targetRect.left, width: targetRect.width, top: targetRect.top + targetRect.height / 2 }
      };
    }
    const target = ev.target && ev.target.closest ? ev.target : null;
    let row = target && target.closest(".cell-row[data-cell-id]");
    let forcedSide = null;
    if (!row) {
      const stack = target && target.closest(".cells-stack");
      const rows = stack ? Array.prototype.slice.call(stack.querySelectorAll(".cell-row[data-cell-id]")) : [];
      let bestDistance = Infinity;
      rows.forEach(function (candidate) {
        if (getComputedStyle(candidate).display === "none") return;
        const rect = candidate.getBoundingClientRect();
        const topDistance = Math.abs(ev.clientY - rect.top);
        const bottomDistance = Math.abs(ev.clientY - rect.bottom);
        if (topDistance < bestDistance) {
          bestDistance = topDistance;
          row = candidate;
          forcedSide = "above";
        }
        if (bottomDistance < bestDistance) {
          bestDistance = bottomDistance;
          row = candidate;
          forcedSide = "below";
        }
      });
    }
    if (!row) return null;
    const rowRect = row.getBoundingClientRect();
    const section = row.querySelector("section.cell") || row;
    const sectionRect = section.getBoundingClientRect();
    const above = forcedSide ? forcedSide === "above" : Math.abs(ev.clientY - rowRect.top) <= Math.abs(ev.clientY - rowRect.bottom);
    const rowCellId = row.getAttribute("data-cell-id");
    const targetCell = newNotebookTargetForCell(rowCellId);
    return {
      anchor: {
        target: "between_cells", cell_id: targetCell ? targetCell.cellId : rowCellId,
        side: above ? "above" : "below", substring: "", occurrence: 0,
        picked_direct: true, context_only: true
      },
      rect: { left: sectionRect.left, width: sectionRect.width, top: above ? rowRect.top : rowRect.bottom }
    };
  }

  function updateGapPickPreview(ev) {
    if (!gapPickActive || !gapPickPreview) return;
    const candidate = gapAnchorAtEvent(ev);
    gapPickPreview.hidden = !candidate;
    if (!candidate) return;
    gapPickPreview.style.left = candidate.rect.left + "px";
    gapPickPreview.style.width = candidate.rect.width + "px";
    gapPickPreview.style.top = candidate.rect.top + "px";
  }

  function finishPickedAnchor(anchor, context) {
    context = context || { intent: "create", pendingSelections: [] };
    const intent = context.intent || "create";
    if (context.contextOnly) anchor.context_only = true;
    if (intent === "reselect") {
      completeAnchorReselect(anchor);
      return;
    }
    if (intent === "queue") {
      const startingSeveral = pendingSelections.length === 0;
      pendingSelections.push(anchor);
      pending = null;
      updateSelBarLabels();
      if (startingSeveral) showMultiAnchorHint();
      return;
    }
    const batch = (context.pendingSelections || []).map(function (item) { return Object.assign({}, item); });
    batch.push(anchor);
    const data = Object.assign({}, anchor, { selection_batch: batch, context_only: !!context.contextOnly });
    if (intent === "attach-pick") {
      if (placeOnlySelection) placeOnlySelection.checked = true;
      if (placeOnlyBetweenLines) placeOnlyBetweenLines.checked = false;
      if (placeOnlyBetweenCells) placeOnlyBetweenCells.checked = false;
      if (placeOnlyCellRange) placeOnlyCellRange.checked = false;
      beginAttachPickMode(Object.assign({}, data, { placement: "selection" }));
      return;
    }
    if (intent === "attach" && context.targetId != null) {
      const note = notes().find(function (item) { return item.note_id === context.targetId; });
      if (!note) { alert(noteUiText("Note no longer exists.", "Комментарий больше не существует.")); return; }
      const norm = normalizeNote(note, note.note_id);
      norm.anchors = norm.anchors.concat([normalizeAnchorToNewNotebook(buildAnchorFromPlacement(anchor, "selection"))]);
      replaceNoteInPlace(note, norm);
      persistAndRefresh();
      return;
    }
    pendingSelections = [];
    pending = null;
    clearPendingSelectionHighlights();
    updateSelBarLabels();
    openModal("add", data, { attachMode: false, lockMode: false });
    setPlacementUI("selection", { hide: true });
    applyPlacementToModal("selection");
  }

  document.body.addEventListener("pointermove", updateGapPickPreview, true);
  window.addEventListener("scroll", scheduleLineGapPickTargets, true);
  window.addEventListener("resize", scheduleLineGapPickTargets);
  document.body.addEventListener("click", function (ev) {
    if (!gapPickActive) return;
    const candidate = gapAnchorAtEvent(ev);
    if (!candidate) return;
    ev.preventDefault();
    ev.stopPropagation();
    const context = gapPickContext;
    const anchor = candidate.anchor;
    endGapPickMode();
    finishPickedAnchor(anchor, context);
  }, true);

  function endCellRangePickMode() {
    cellRangePickActive = false;
    cellRangePickStartId = null;
    cellRangePickContext = null;
    document.body.classList.remove("cell-range-pick-mode");
    document.querySelectorAll(".cell-row.range-pick-start").forEach(function (row) {
      row.classList.remove("range-pick-start");
    });
    if (cellRangePickBanner) cellRangePickBanner.hidden = true;
    if (anchorReselectState) showAnchorReselectPrompt();
  }

  function beginCellRangePickMode(context) {
    endCellRangePickMode();
    cellRangePickActive = true;
    cellRangePickContext = context;
    if (context && context.intent === "reselect") hideAnchorReselectPrompt();
    document.body.classList.add("cell-range-pick-mode");
    if (cellRangePickBanner) {
      cellRangePickBanner.textContent = "Click the first cell in the range · Esc to cancel";
      cellRangePickBanner.hidden = false;
    }
    if (selBar) selBar.classList.remove("open");
    const selection = window.getSelection && window.getSelection();
    if (selection && selection.removeAllRanges) selection.removeAllRanges();
  }

  function finishCellRangePick(startCellId, endCellId) {
    const startIndex = cellIndexById(startCellId);
    const endIndex = cellIndexById(endCellId);
    if (startIndex < 0 || endIndex < 0) return;
    const anchor = {
      target: "cell_range",
      start_cell_id: startIndex <= endIndex ? String(startCellId) : String(endCellId),
      end_cell_id: startIndex <= endIndex ? String(endCellId) : String(startCellId)
    };
    const context = cellRangePickContext || { intent: "create", pendingSelections: [] };
    endCellRangePickMode();
    anchor.picked_direct = true;
    finishPickedAnchor(anchor, context);
  }

  document.body.addEventListener("click", function (ev) {
    if (!cellRangePickActive) return;
    const row = ev.target.closest && ev.target.closest(".cell-row[data-cell-id]");
    if (!row) return;
    ev.preventDefault();
    ev.stopPropagation();
    const cellId = row.getAttribute("data-cell-id");
    if (!cellRangePickStartId) {
      cellRangePickStartId = cellId;
      row.classList.add("range-pick-start");
      if (cellRangePickBanner) cellRangePickBanner.textContent = "Click the last cell in the range · Esc to cancel";
      return;
    }
    finishCellRangePick(cellRangePickStartId, cellId);
  }, true);

  function confirmPlacementAttach() {
    if (!placementPending) return;
    const intent = placementPending.intent || "attach";
    let placement = placementOnlyValue();
    if (placementPending.context_only) {
      if (placement === "above" || placement === "below") placement = "between-lines";
      if (placement === "cell-above" || placement === "cell-below") placement = "between-cells";
    }
    if (placement === "between-lines" || placement === "between-cells") {
      const context = {
        intent: intent,
        targetId: placementTargetId,
        contextOnly: !!placementPending.context_only,
        pendingSelections: pendingSelections.map(function (item) { return Object.assign({}, item); })
      };
      closePlacementModal();
      beginGapPickMode(placement, context);
      return;
    }
    if (placement === "cell-range") {
      const context = {
        intent: intent,
        targetId: placementTargetId,
        contextOnly: !!placementPending.context_only,
        pendingSelections: pendingSelections.map(function (item) { return Object.assign({}, item); })
      };
      closePlacementModal();
      beginCellRangePickMode(context);
      return;
    }
    if (intent === "reselect") {
      const replacement = Object.assign({}, placementPending, { placement: placement });
      closePlacementModal();
      if (placement === "selection" && replacement.substring) {
        completeAnchorReselect(replacement);
      }
      return;
    }
    function takePlacedSelection() {
      const current = Object.assign({}, placementPending, { placement: placement });
      delete current.intent;
      delete current.selection_batch;
      const batch = pendingSelections.map(function (item) { return Object.assign({}, item); });
      batch.push(current);
      return { current: current, batch: batch };
    }
    if (intent === "queue") {
      const startingSeveral = pendingSelections.length === 0;
      const kept = takePlacedSelection().current;
      const range = pendingQueueRange;
      pendingQueueRange = null;
      closePlacementModal();
      pendingSelections.push(kept);
      if (range) pendingSelectionRanges.push(range);
      pending = null;
      refreshPendingSelectionHighlights();
      const selection = window.getSelection && window.getSelection();
      if (selection && selection.removeAllRanges) selection.removeAllRanges();
      updateSelBarLabels();
      if (startingSeveral) showMultiAnchorHint();
      return;
    }
    if (intent === "create") {
      const placed = takePlacedSelection();
      const data = Object.assign({}, placed.current, { selection_batch: placed.batch });
      closePlacementModal();
      pendingSelections = [];
      pending = null;
      clearPendingSelectionHighlights();
      updateSelBarLabels();
      openModal("add", data, { attachMode: false, lockMode: false });
      setPlacementUI(placement, { hide: true });
      applyPlacementToModal(placement);
      return;
    }
    if (intent === "attach-pick") {
      const placed = takePlacedSelection();
      const data = Object.assign({}, placed.current, { selection_batch: placed.batch, placement: placement });
      closePlacementModal();
      beginAttachPickMode(data);
      if (!attachPickActive) return;
      pendingSelections = [];
      pending = null;
      clearPendingSelectionHighlights();
      updateSelBarLabels();
      return;
    }
    if (placementTargetId == null) return;
    const built = anchorsFromSelectionBatch(placementPending, placementPending.placement || placement);
    if (built.error || !built.anchors.length) {
      alert(built.error || "Select text before attaching.");
      return;
    }
    const n = notes().find(function (x) { return x.note_id === placementTargetId; });
    if (!n) {
      alert(noteUiText("Note no longer exists.", "Комментарий больше не существует."));
      closePlacementModal();
      return;
    }
    const norm = normalizeNote(n, n.note_id);
    norm.anchors = norm.anchors.concat(built.anchors);
    replaceNoteInPlace(n, norm);
    closePlacementModal();
    persistAndRefresh();
  }

  if (placeOnlySelection) placeOnlySelection.addEventListener("change", syncPlacementPreview);
  if (placeOnlyBetweenLines) placeOnlyBetweenLines.addEventListener("change", syncPlacementPreview);
  if (placeOnlyBetweenCells) placeOnlyBetweenCells.addEventListener("change", syncPlacementPreview);
  if (placeOnlyAbove) placeOnlyAbove.addEventListener("change", syncPlacementPreview);
  if (placeOnlyBelow) placeOnlyBelow.addEventListener("change", syncPlacementPreview);
  if (placeOnlyCellAbove) placeOnlyCellAbove.addEventListener("change", syncPlacementPreview);
  if (placeOnlyCellBelow) placeOnlyCellBelow.addEventListener("change", syncPlacementPreview);
  if (placeOnlyCellRange) placeOnlyCellRange.addEventListener("change", syncPlacementPreview);
  const placementCancel = document.getElementById("placement-cancel");
  const placementConfirm = document.getElementById("placement-confirm");
  if (placementCancel) placementCancel.addEventListener("click", closePlacementModal);
  if (placementConfirm) placementConfirm.addEventListener("click", confirmPlacementAttach);
  if (placementBackdrop) {
    placementBackdrop.addEventListener("click", function (ev) {
      if (ev.target === placementBackdrop) closePlacementModal();
    });
  }


  if (modeNew) {
    modeNew.addEventListener("change", function () {
      if (modeNew.checked) {
        attachTargetId = null;
        setAttachModeUI(false, false);
        updateAttachPickedLabel();
      }
    });
  }
  if (modeAttach) {
    modeAttach.addEventListener("change", function () {
      if (!modeAttach.checked) return;
      // Switch into click-to-pick mode from the open modal
      const data = modalBaseData || selectionAnchorFromDataset();
      closeModal();
      beginAttachPickMode(Object.assign({
        color: DEFAULT_NOTE_COLOR,
        opacity: DEFAULT_NOTE_OPACITY,
        comment: "",
        header: ""
      }, data));
    });
  }

  function anchorsFromSelectionBatch(info, placement) {
    const batch = info && Array.isArray(info.selection_batch) && info.selection_batch.length
      ? info.selection_batch
      : [info];
    const anchors = [];
    for (let i = 0; i < batch.length; i++) {
      const item = Object.assign({}, batch[i] || {});
      const anchor = buildAnchorFromPlacement(item, item.placement || placement || "selection");
      if (anchor && anchor.error) return { error: anchor.error, anchors: [] };
      anchors.push(normalizeAnchorToNewNotebook(anchor));
    }
    return { anchors: anchors };
  }

  function selectionAnchorFromDataset() {
    const target = backdrop.dataset.target || "cell";
    const a = {
      target: target,
      substring: backdrop.dataset.substring || "",
      occurrence: 0
    };
    if (target === "note") a.parent_note_id = parseInt(backdrop.dataset.parent, 10);
    else if (target === "output") {
      a.cell_id = backdrop.dataset.cellId || backdrop.dataset.cell || null;
      a.output_index = parseInt(backdrop.dataset.outputIndex, 10) || 0;
    } else if (target === "between_lines") {
      a.cell_id = backdrop.dataset.cellId || backdrop.dataset.cell || null;
      a.after_line = parseInt(backdrop.dataset.afterLine, 10) || 0;
      if (backdrop.dataset.side === "above" || backdrop.dataset.side === "below") {
        a.side = backdrop.dataset.side;
      }
      a.substring = "";
    } else if (target === "between_cells") {
      a.cell_id = backdrop.dataset.cellId || backdrop.dataset.cell || null;
      a.substring = "";
      if (backdrop.dataset.side === "above" || backdrop.dataset.side === "below") a.side = backdrop.dataset.side;
      else a.side = "below";
      if (backdrop.dataset.line != null && backdrop.dataset.line !== "") {
        a.line = Math.max(0, parseInt(backdrop.dataset.line, 10) || 0);
      }
    } else if (target === "cell_range") {
      a.start_cell_id = backdrop.dataset.startCellId || "";
      a.end_cell_id = backdrop.dataset.endCellId || "";
    } else {
      a.cell_id = backdrop.dataset.cellId || backdrop.dataset.cell || null;
    }
    return normalizeAnchorToNewNotebook(a);
  }

  const anchorsPanel = document.getElementById("note-anchors-panel");
  const anchorsList = document.getElementById("note-anchors-list");
  const addAnchorButton = document.getElementById("note-add-anchor");

  function renderAnchorsEditor(note) {
    if (!anchorsPanel || !anchorsList) return;
    const norm = normalizeNote(note, note.note_id);
    const anchors = norm.anchors || [];
    if (focusAnchorIndex < 0 || focusAnchorIndex >= anchors.length) focusAnchorIndex = 0;
    anchorsPanel.hidden = false;
    if (addAnchorButton) addAnchorButton.hidden = false;
    anchorsList.innerHTML = "";
    anchors.forEach(function (a, ai) {
      const li = document.createElement("li");
      if (ai === focusAnchorIndex) li.classList.add("focus-anchor");
      const meta = document.createElement("div");
      meta.className = "anchor-meta";
      meta.innerHTML = "";
      const kind = document.createElement("span");
      kind.className = "anchor-kind";
      kind.textContent = "#" + (ai + 1) + " · " + anchorKindLabel(a) + " · occ " + (a.occurrence || 0);
      meta.appendChild(kind);
      if (a.substring) meta.appendChild(document.createTextNode("“" + truncatePreview(a.substring, 80) + "”"));
      li.appendChild(meta);
      const actions = document.createElement("div");
      actions.className = "anchor-actions";
      const reselectBtn = document.createElement("button");
      reselectBtn.type = "button";
      reselectBtn.textContent = "Reselect";
      reselectBtn.title = "Replace this anchor with a new selection";
      reselectBtn.addEventListener("click", function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        beginAnchorReselect(note.note_id, ai);
      });
      actions.appendChild(reselectBtn);
      const unattachBtn = document.createElement("button");
      unattachBtn.type = "button";
      unattachBtn.textContent = state.noteUiLocale === "ru"
        ? (anchors.length <= 1 ? "Удалить привязку и комментарий" : "Удалить привязку")
        : (anchors.length <= 1 ? "Unattach (delete note)" : "Unattach");
      unattachBtn.addEventListener("click", function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        unattachAnchor(note.note_id, ai);
      });
      actions.appendChild(unattachBtn);
      li.appendChild(actions);
      li.addEventListener("click", function (ev) {
        if (ev.target.closest && ev.target.closest("button")) return;
        focusAnchorIndex = ai;
        renderAnchorsEditor(note);
      });
      anchorsList.appendChild(li);
    });
  }

  function renderPendingAnchors(info, placement) {
    if (!anchorsPanel || !anchorsList) return;
    const built = anchorsFromSelectionBatch(info, placement);
    anchorsPanel.hidden = false;
    if (addAnchorButton) addAnchorButton.hidden = true;
    anchorsList.innerHTML = "";
    if (built.error) return;
    built.anchors.forEach(function (a, ai) {
      const li = document.createElement("li");
      const meta = document.createElement("div");
      meta.className = "anchor-meta";
      const kind = document.createElement("span");
      kind.className = "anchor-kind";
      kind.textContent = "#" + (ai + 1) + " · " + anchorKindLabel(a) + " · occ " + (a.occurrence || 0);
      meta.appendChild(kind);
      if (a.substring) meta.appendChild(document.createTextNode("“" + truncatePreview(a.substring, 80) + "”"));
      li.appendChild(meta);
      anchorsList.appendChild(li);
    });
  }

  function hideAnchorsEditor() {
    if (anchorsPanel) anchorsPanel.hidden = true;
    if (anchorsList) anchorsList.innerHTML = "";
    if (addAnchorButton) addAnchorButton.hidden = false;
  }

  if (addAnchorButton) {
    addAnchorButton.addEventListener("click", function () {
      if (editId != null) beginAnchorAdd(editId);
    });
  }

  function openModal(mode, data, opts) {
    if (notesLocked) return;
    opts = opts || {};
    editId = mode === "edit" ? data.note_id : null;
    const isEdit = mode === "edit";
    const attachMode = !!opts.attachMode;
    const lockMode = !!opts.lockMode;
    setNoteEditorMode("side-by-side");
    focusAnchorIndex = opts.focusAnchor != null ? opts.focusAnchor : 0;
    if (attachMode && opts.attachNoteId != null) {
      attachTargetId = opts.attachNoteId;
    } else if (!attachMode) {
      attachTargetId = null;
    }
    fieldColor.value = data.color || DEFAULT_NOTE_COLOR;
    setModalColorMode(isEdit
      ? (data.color_mode === "manual" ? "manual" : (state.autoColorNotes ? "auto" : data.color_mode))
      : (state.autoColorNotes ? "auto" : null));
    if (fieldOpacity) {
      if (isEdit) {
        fieldOpacity.value = String(noteOpacity(data));
      } else if (data.opacity != null || data.alpha != null) {
        fieldOpacity.value = String(noteOpacity(data));
      } else {
        fieldOpacity.value = String(DEFAULT_NOTE_OPACITY);
      }
      syncOpacityLabel();
    }
    const editingIndividual = isEdit && data.kind === "individual";
    setHeaderValue(editingIndividual ? individualOptionValue : (isEdit ? (data.header || "") : (data.header || state.noteHeaderDefault || "")));
    setIndividualTitleMode(
      editingIndividual,
      editingIndividual ? (data.header || "") : "",
      editingIndividual ? data.individual_comment_id : null
    );
    fieldComment.value = data.comment || "";
    backdrop.dataset.mode = mode;
    if (isEdit) {
      modalBaseData = null;
      const norm = normalizeNote(data, data.note_id);
      const a = (norm.anchors && norm.anchors[focusAnchorIndex]) || primaryAnchor(norm);
      backdrop.dataset.cellId = String(a.cell_id != null ? a.cell_id : "");
      backdrop.dataset.substring = a.substring || "";
      backdrop.dataset.target = a.target || "cell";
      backdrop.dataset.parent = a.parent_note_id != null ? String(a.parent_note_id) : "";
      backdrop.dataset.outputIndex = a.output_index != null ? String(a.output_index) : "";
      backdrop.dataset.afterLine = a.after_line != null ? String(a.after_line) : "";
      backdrop.dataset.side = a.side === "above" || a.side === "below" ? a.side : "";
      backdrop.dataset.line = a.line != null ? String(a.line) : "";
      backdrop.dataset.startCellId = a.start_cell_id != null ? String(a.start_cell_id) : "";
      backdrop.dataset.endCellId = a.end_cell_id != null ? String(a.end_cell_id) : "";
      renderAnchorsEditor(data);
      setPlacementUI("selection", { hide: true });
    } else {
      // Keep original selection payload so placement can switch back from between-lines
      modalBaseData = Object.assign({}, data);
      if (data.target === "between_lines") {
        setPlacementUI(data.side === "above" ? "above" : "below");
      } else {
        setPlacementUI("selection");
      }
      applyPlacementToModal(selectedPlacement());
      if (attachMode && attachTargetId != null) {
        const existing = notes().find(function (x) { return x.note_id === attachTargetId; });
        if (existing) fillMetaFromNote(existing);
      }
    }
    renderNoteCommentPreview();
    if (modeNew) modeNew.checked = !attachMode;
    if (modeAttach) modeAttach.checked = attachMode;
    setAttachModeUI(attachMode, isEdit);
    updateAttachPickedLabel();
    if (modeRow) {
      if (isEdit || lockMode) modeRow.style.display = "none";
      else modeRow.style.display = "flex";
    }
    document.getElementById("modal-title").textContent = state.noteUiLocale === "ru"
      ? (isEdit ? "Редактировать комментарий" : (attachMode ? "Добавить к комментарию" : "Создать комментарий"))
      : (isEdit ? "Edit note"
        : (attachMode ? "Attach to existing note"
          : (data.context_only ? "Create a note"
            : (selectedPlacement() !== "selection" || data.target === "between_lines" ? "Add between-lines note"
            : (data.target === "note" ? "Add nested note"
              : (data.target === "output" ? "Add output note"
                : (data.target === "cell_range" ? "Add cell-range note" : "Make a note")))))));
    const delBtn = document.getElementById("modal-delete");
    if (delBtn) delBtn.style.display = isEdit ? "" : "none";
    backdrop.classList.add("open");
    selBar.classList.remove("open");
    setTimeout(function () {
      if (fieldHeaderGroup && fieldHeaderGroup.value === individualNewModeValue && fieldIndividualTitle) {
        fieldIndividualTitle.focus();
        if (typeof fieldIndividualTitle.select === "function") fieldIndividualTitle.select();
      } else if (classificationTrigger) {
        classificationTrigger.focus();
      } else if (fieldHeader && !fieldHeader.disabled) {
        fieldHeader.focus();
        if (typeof fieldHeader.select === "function") fieldHeader.select();
      }
    }, 0);
  }

  function closeModal() {
    const wasOpen = backdrop.classList.contains("open");
    const onExternalClose = externalNoteEditorClose;
    externalNoteEditorClose = null;
    closeClassificationMenu(false);
    backdrop.classList.remove("open");
    editId = null;
    focusAnchorIndex = 0;
    attachTargetId = null;
    modalBaseData = null;
    modalColorMode = null;
    hideAnchorsEditor();
    setAttachModeUI(false, false);
    updateAttachPickedLabel();
    setPlacementUI("selection", { hide: false });
    if (wasOpen && onExternalClose) setTimeout(onExternalClose, 0);
  }

  function openNoteEditor(runtimeId, onClose) {
    if (notesLocked || modalIsOpen() || placementModalIsOpen()) return false;
    const note = notes().find(function (item) {
      return String(item.runtime_note_id) === String(runtimeId);
    });
    if (!note) return false;
    externalNoteEditorClose = typeof onClose === "function" ? onClose : null;
    openModal("edit", note, { focusAnchor: 0 });
    return true;
  }

  document.getElementById("modal-cancel").addEventListener("click", closeModal);
  backdrop.addEventListener("click", function (ev) {
    if (ev.target === backdrop) closeModal();
  });

  document.body.addEventListener("pointerover", function (ev) {
    if (!state.noteFocusHighlighting || attachPickActive || cellRangePickActive) return;
    const card = ev.target.closest && ev.target.closest(".note-card[data-note]");
    if (!card || (ev.relatedTarget && card.contains(ev.relatedTarget))) return;
    hoveredNoteId = String(card.getAttribute("data-note"));
    applySelectedNoteVisuals();
  });

  document.body.addEventListener("pointerout", function (ev) {
    const card = ev.target.closest && ev.target.closest(".note-card[data-note]");
    if (!card || (ev.relatedTarget && card.contains(ev.relatedTarget))) return;
    if (hoveredNoteId === String(card.getAttribute("data-note"))) {
      hoveredNoteId = null;
      applySelectedNoteVisuals();
    }
  });

  function modalIsOpen() {
    return !!(backdrop && backdrop.classList.contains("open"));
  }

  function isMultilineField(el) {
    if (!el) return false;
    const tag = (el.tagName || "").toLowerCase();
    if (tag === "textarea") return true;
    return !!el.isContentEditable;
  }

  function saveModalFromUi() {
    const btn = document.getElementById("modal-save");
    if (btn) btn.click();
  }

  function deleteModalFromUi() {
    const btn = document.getElementById("modal-delete");
    if (!btn || btn.style.display === "none") return;
    btn.click();
  }

  document.addEventListener("keydown", function (ev) {
    const key = ev.key;
    if (key === "Escape" && gapPickActive) {
      ev.preventDefault();
      endGapPickMode();
      return;
    }
    if (key === "Escape" && cellRangePickActive) {
      ev.preventDefault();
      endCellRangePickMode();
      return;
    }
    if (key === "Escape" && attachPickActive) {
      ev.preventDefault();
      endAttachPickMode();
      return;
    }
    if (key === "Escape" && pendingSelections.length && !modalIsOpen() && !placementModalIsOpen()) {
      ev.preventDefault();
      pendingSelections = [];
      clearPendingSelectionHighlights();
      hideMultiAnchorHint();
      if (selBar) selBar.classList.remove("open");
      updateSelBarLabels();
      return;
    }
    if (key === "Escape" && placementModalIsOpen()) {
      ev.preventDefault();
      closePlacementModal();
      return;
    }
    if (placementModalIsOpen()) {
      if (key === "Enter" && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey) {
        ev.preventDefault();
        confirmPlacementAttach();
      }
      return;
    }
    if (key === "Escape" && anchorReselectState) {
      ev.preventDefault();
      cancelAnchorReselect();
      return;
    }
    if (!modalIsOpen()) {
      if (key === "Escape" && selectedNoteId != null) {
        ev.preventDefault();
        selectNote(null);
      }
      return;
    }
    const mod = ev.ctrlKey || ev.metaKey;
    if (key === "Escape") {
      ev.preventDefault();
      closeModal();
      return;
    }
    // Delete note: plain Delete key (edit mode only; never without modal).
    // Not Ctrl/Cmd+Backspace (that deletes words while typing). In text fields,
    // Delete still edits text; elsewhere in the open edit modal it deletes the note.
    if (key === "Delete" && !mod && !ev.altKey && editId != null) {
      const tag = (ev.target && ev.target.tagName || "").toLowerCase();
      if (tag === "textarea" || tag === "input" || (ev.target && ev.target.isContentEditable)) {
        return;
      }
      ev.preventDefault();
      deleteModalFromUi();
      return;
    }
    // Save: Ctrl/Cmd+Enter always; bare Enter only when not in the comment textarea
    if (key === "Enter" && mod) {
      ev.preventDefault();
      saveModalFromUi();
      return;
    }
    if (key === "Enter" && !mod && !ev.shiftKey) {
      if (isMultilineField(ev.target)) return;
      const tag = (ev.target && ev.target.tagName || "").toLowerCase();
      if (tag === "button" || tag === "a") return;
      ev.preventDefault();
      saveModalFromUi();
    }
  });

  function persistAndRefresh() {
    state.notes = notes().map(function (n, i) {
      return normalizeNote(n, n.note_id != null ? n.note_id : i);
    });
    recolorAutoNotes();
    applyClientHighlights();
    if (typeof state.onNotesChanged === "function") {
      try { state.onNotesChanged(getNotesWithRuntimeIds()); }
      catch (error) { setTimeout(function () { throw error; }, 0); }
    }
  }

  document.getElementById("modal-save").addEventListener("click", function () {
    if (!individualModeSelected() && fieldHeader && state.noteHeaderRequired && !String(fieldHeader.value || "").trim()) {
      alert(noteUiText("Select a criterion.", "Выберите критерий или индивидуальный комментарий."));
      if (classificationTrigger) {
        openClassificationMenu(true);
      } else fieldHeader.focus();
      return;
    }
    if (fieldHeaderGroup && fieldHeaderGroup.value === individualOptionValue && !selectedIndividualCommentId()) {
      alert(noteUiText("Select an individual comment.", "Выберите индивидуальный комментарий."));
      if (classificationTrigger) {
        openClassificationMenu(true);
        previewClassificationMode(individualOptionValue, true);
      } else fieldIndividualGroup.focus();
      return;
    }
    if (individualModeSelected() && !String(fieldIndividualTitle && fieldIndividualTitle.value || "").trim()) {
      alert(noteUiText("Enter a comment title.", "Введите название комментария."));
      fieldIndividualTitle.focus();
      return;
    }
    const individual = individualModeSelected();
    const selectedCommentId = individual ? selectedIndividualCommentId() : null;
    const chosenHeader = individual
      ? String(fieldIndividualTitle.value || "").trim()
      : (fieldHeader ? (fieldHeader.value || "") : "");
    if (editId != null) {
      const color = fieldColor.value || DEFAULT_NOTE_COLOR;
      const opacity = fieldOpacity ? noteOpacity({ opacity: fieldOpacity.value }) : 1;
      const header = chosenHeader;
      const comment = fieldComment.value || "";
      const n = notes().find(function (x) { return x.note_id === editId; });
      if (n) {
        const norm = normalizeNote(n, n.note_id);
        norm.color = color;
        norm.color_mode = modalColorMode;
        norm.opacity = opacity;
        norm.header = header;
        norm.comment = comment;
        norm.kind = individual ? "individual" : null;
        norm.individual_comment_id = individual
          ? (selectedCommentId || newIndividualCommentId())
          : null;
        if (!individual) norm.confidence = null;
        replaceNoteInPlace(n, norm);
        if (individual) {
          notes().forEach(function (item) {
            if (item.kind === "individual" && String(item.individual_comment_id || "") === norm.individual_comment_id) {
              item.header = header;
            }
          });
        }
      }
    } else {
      const builtAnchors = anchorsFromSelectionBatch(modalBaseData, selectedPlacement());
      if (builtAnchors.error || !builtAnchors.anchors.length) {
        alert(builtAnchors.error || "Select text before making a note.");
        return;
      }
      const newAnchors = builtAnchors.anchors;
      const attaching = modeAttach && modeAttach.checked;
      if (attaching) {
        const id = attachTargetId != null ? attachTargetId : null;
        const n = notes().find(function (x) { return x.note_id === id; });
        if (!n) {
          alert("Click an existing note card to attach to (Esc cancels).");
          closeModal();
          beginAttachPickMode(modalBaseData || pending);
          return;
        }
        const norm = normalizeNote(n, n.note_id);
        norm.anchors = norm.anchors.concat(newAnchors);
        replaceNoteInPlace(n, norm);
      } else {
        const color = fieldColor.value || DEFAULT_NOTE_COLOR;
        const opacity = fieldOpacity ? noteOpacity({ opacity: fieldOpacity.value }) : 1;
        const header = chosenHeader;
        const comment = fieldComment.value || "";
        const maxId = notes().reduce(function (m, n) { return Math.max(m, n.note_id); }, -1);
        const note = normalizeNote({
          note_id: maxId + 1,
          kind: individual ? "individual" : null,
          individual_comment_id: individual ? (selectedCommentId || newIndividualCommentId()) : null,
          confidence: null,
          color: color,
          color_mode: modalColorMode,
          opacity: opacity,
          header: header,
          comment: comment,
          anchors: newAnchors
        }, maxId + 1);
        notes().push(note);
        if (individual && selectedCommentId) {
          notes().forEach(function (item) {
            if (item.kind === "individual" && String(item.individual_comment_id || "") === selectedCommentId) {
              item.header = header;
            }
          });
        }
      }
    }
    closeModal();
    persistAndRefresh();
  });

  document.querySelectorAll(".js-download-notes, #btn-download-notes").forEach(function (btn) {
    btn.addEventListener("click", downloadNotesJson);
  });
  document.querySelectorAll("#btn-download-ipynb").forEach(function (btn) {
    btn.addEventListener("click", downloadIpynb);
  });
  document.querySelectorAll(".js-download-html, #btn-download-html").forEach(function (btn) {
    btn.addEventListener("click", downloadAsHtml);
    btn.addEventListener("contextmenu", function (event) {
      event.preventDefault();
      event.stopPropagation();
      openHtmlExportSettings();
    });
  });
  if (notesLocked) {
    const loadBtn = document.getElementById("btn-load-notes");
    const notesFile = document.getElementById("notes-file-input");
    if (loadBtn) loadBtn.hidden = true;
    if (notesFile) notesFile.hidden = true;
  } else {
    wireLoadNotesButton();
  }

  function removeNoteById(id) {
    if (selectedNoteId != null && String(selectedNoteId) === String(id)) selectedNoteId = null;
    state.notes = notes().filter(function (x) {
      if (x.note_id === id) return false;
      const norm = normalizeNote(x, x.note_id);
      // Drop this note if its only/primary role was nesting under deleted id
      const pA = primaryAnchor(norm);
      if (pA.target === "note" && pA.parent_note_id === id) return false;
      // Strip any anchors that pointed at the deleted note
      norm.anchors = (norm.anchors || []).filter(function (a) {
        return !(a.target === "note" && a.parent_note_id === id);
      });
      if (!norm.anchors.length) return false;
      replaceNoteInPlace(x, norm);
      return true;
    });
    persistAndRefresh();
  }

  function deleteNoteById(id) {
    if (!confirm(noteUiText("Delete this note?", "Удалить этот комментарий?"))) return false;
    removeNoteById(id);
    return true;
  }

  function unattachAnchor(noteId, anchorIndex) {
    const n = notes().find(function (x) { return x.note_id === noteId; });
    if (!n) return;
    const norm = normalizeNote(n, n.note_id);
    const anchors = norm.anchors || [];
    if (anchorIndex < 0 || anchorIndex >= anchors.length) return;
    if (anchors.length <= 1) {
      if (!confirm(noteUiText("Unattaching the last substring deletes this note. Continue?", "Удаление последней привязки удалит комментарий. Продолжить?"))) return;
      closeModal();
      removeNoteById(noteId);
      return;
    }
    if (!confirm(noteUiText("Unattach this substring from the note?", "Удалить эту привязку из комментария?"))) return;
    anchors.splice(anchorIndex, 1);
    norm.anchors = anchors;
    replaceNoteInPlace(n, normalizeNote(norm, noteId));
    if (focusAnchorIndex >= anchors.length) focusAnchorIndex = anchors.length - 1;
    else if (focusAnchorIndex > anchorIndex) focusAnchorIndex -= 1;
    persistAndRefresh();
    if (editId === noteId) renderAnchorsEditor(n);
  }

  document.getElementById("modal-delete").addEventListener("click", function () {
    if (editId == null) return;
    const id = editId;
    closeModal();
    deleteNoteById(id);
  });

  function editTargetFromEvent(ev) {
    const mark = ev.target.closest("mark.note-hl");
    if (mark) {
      const id = parseInt(mark.getAttribute("data-note"), 10);
      const ai = parseInt(mark.getAttribute("data-anchor") || "0", 10) || 0;
      const n = notes().find(function (x) { return x.note_id === id; });
      return n ? { note: n, focusAnchor: ai } : null;
    }
    const card = ev.target.closest(".note-card");
    if (card) {
      const inBody = ev.target.closest(".annotatable-note");
      const sel = window.getSelection();
      if (inBody && sel && !sel.isCollapsed) return null;
      const id = parseInt(card.getAttribute("data-note"), 10);
      const n = notes().find(function (x) { return x.note_id === id; });
      return n ? { note: n, focusAnchor: 0 } : null;
    }
    return null;
  }

  function openEditFromTarget(ev) {
    const target = editTargetFromEvent(ev);
    if (!target) return false;
    openModal("edit", target.note, { focusAnchor: target.focusAnchor });
    return true;
  }

  // Attach-pick mode: left-click a note card to choose the target
  document.body.addEventListener("click", function (ev) {
    if (!attachPickActive) return;
    const card = ev.target.closest && ev.target.closest(".note-card[data-note]");
    if (!card) return;
    ev.preventDefault();
    ev.stopPropagation();
    const id = parseInt(card.getAttribute("data-note"), 10);
    if (!Number.isFinite(id)) return;
    completeAttachPick(id);
  }, true);

  document.body.addEventListener("click", function (ev) {
    if (attachPickActive || cellRangePickActive || gapPickActive) return;
    if (activateNoteConnector(ev)) return;
    const card = ev.target.closest && ev.target.closest(".note-card[data-note]");
    if (card) {
      selectNote(card.getAttribute("data-note"));
      return;
    }
    if (ev.target.closest && ev.target.closest(".modal, .toolbar, .sel-bar, .viewport-nav, button, input, textarea, select, a")) {
      return;
    }
    if (ev.target === document.body ||
        (ev.target.classList && ev.target.classList.contains("page")) ||
        (ev.target.closest && ev.target.closest(".cell, .cell-row, .cells-stack, .notes-cascade"))) {
      selectNote(null);
    }
  });

  document.body.addEventListener("keydown", function (ev) {
    if (ev.key !== "Enter" && ev.key !== " ") return;
    if (attachPickActive || cellRangePickActive || gapPickActive) return;
    activateNoteConnector(ev);
  });

  function activateNoteConnector(ev) {
    const connector = ev.target.closest &&
      ev.target.closest(".note-connector-group[data-note][data-anchor]");
    if (!connector) return false;
    ev.preventDefault();
    ev.stopPropagation();
    const noteId = connector.getAttribute("data-note");
    let boundary = null;
    if (connector.classList.contains("cell-range-brace") && Number.isFinite(ev.clientY)) {
      const svg = connector.ownerSVGElement;
      const svgRect = svg && svg.getBoundingClientRect ? svg.getBoundingClientRect() : null;
      const topOffset = svgRect ? svgRect.top : 0;
      const topY = topOffset + Number(connector.getAttribute("data-range-top-y"));
      const bottomY = topOffset + Number(connector.getAttribute("data-range-bottom-y"));
      if (Number.isFinite(topY) && Number.isFinite(bottomY)) {
        boundary = ev.clientY <= (topY + bottomY) / 2
          ? connector.getAttribute("data-range-top-boundary")
          : connector.getAttribute("data-range-bottom-boundary");
      }
    }
    selectNote(noteId);
    jumpToConnectorAnchor(noteId, connector.getAttribute("data-anchor") || "0", boundary);
    return true;
  }

  function activateNoteConnectorNote(ev) {
    const connector = ev.target.closest &&
      ev.target.closest(".note-connector-group[data-note][data-anchor]");
    if (!connector) return false;
    ev.preventDefault();
    ev.stopPropagation();
    const noteId = connector.getAttribute("data-note");
    selectNote(noteId);
    jumpToConnectorNote(noteId);
    return true;
  }

  function selectionIncludesContextPoint(selection, ev) {
    if (!selection || selection.isCollapsed || !selection.rangeCount) return false;
    const point = caretRangeAtPoint(ev.clientX, ev.clientY);
    if (point) {
      try {
        if (selection.getRangeAt(0).isPointInRange(point.startContainer, point.startOffset)) return true;
      } catch (error) {}
    }
    // Firefox can fail to resolve a caret position over nested diff marks.
    // The event target is still a reliable fallback for a partial selection.
    try {
      return !!(ev.target && selection.containsNode(ev.target, true));
    } catch (error) {
      return false;
    }
  }

  function showContextAnchorMenu(ev, contextInfo, editTarget) {
    pending = contextInfo || { context_only: true };
    hideMultiAnchorHint();
    updateSelBarLabels();
    if (!selBar) return;
    const noteActions = document.getElementById("sel-bar-actions");
    if (noteActions) noteActions.hidden = !!(notesLocked || editTarget || !contextInfo);
    setFileContextEditTarget(editTarget);
    selBar.classList.add("context-anchor-menu", "file-context-menu", "open");
    positionSelBar(ev, 620);
  }

  // Selected text gets note actions, an existing note opens its editor
  // directly, and unannotated notebook space gets the file-action menu.
  function handleNotebookContextMenu(ev) {
    if (ev.target && ev.target.closest && ev.target.closest(".js-download-html, #btn-download-html")) {
      ev.preventDefault();
      ev.stopPropagation();
      openHtmlExportSettings();
      return;
    }
    if (attachPickActive || cellRangePickActive || gapPickActive) {
      ev.preventDefault();
      ev.stopPropagation();
      return;
    }
    if (modalIsOpen() || placementModalIsOpen()) return;
    if (activateNoteConnectorNote(ev)) return;
    const contextInfo = contextAnchorInfoFromEvent(ev);
    const insideNotebook = ev.target && ev.target.closest && ev.target.closest(".page");
    if (!contextInfo && !insideNotebook) return;
    // Once the click is inside notebook content, one of the note menus owns it.
    // Cancel the browser menu before inspecting the selection so stale or
    // unmappable selections cannot make right-click intermittently fall through.
    ev.preventDefault();
    ev.stopPropagation();
    const selection = window.getSelection && window.getSelection();
    if (anchorReselectState) {
      let reselectInfo = contextInfo;
      if (selectionIncludesContextPoint(selection, ev)) {
        reselectInfo = getSelectionInfo() || contextInfo;
      }
      if (reselectInfo) {
        openPlacementModal(Object.assign({}, reselectInfo, {
          context_only: true,
          intent: "reselect"
        }), null);
      }
      return;
    }
    // An existing highlight owns its context action even when the browser still
    // has that same text selected (commonly after creating the note). Otherwise
    // the stale selection reopens note creation instead of editing this note.
    const editTarget = notesLocked ? null : editTargetFromEvent(ev);
    if (editTarget) {
      if (selBar) selBar.classList.remove("open");
      openModal("edit", editTarget.note, { focusAnchor: editTarget.focusAnchor });
      return;
    }
    if (selectionIncludesContextPoint(selection, ev)) {
      if (!notesLocked) showSelBar(ev);
      else if (selBar) selBar.classList.remove("open");
      return;
    }
    showContextAnchorMenu(ev, contextInfo, null);
  }

  document.body.addEventListener("contextmenu", handleNotebookContextMenu, true);

  const memoryStore = Object.create(null);
  function storageGet(key) {
    try {
      const persistent = localStorage.getItem(key);
      if (persistent != null) return persistent;
    } catch (e) {}
    try {
      return sessionStorage.getItem(key);
    } catch (e) {
      return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
    }
  }
  function storageSet(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
    try {
      sessionStorage.setItem(key, value);
    } catch (e) {
      memoryStore[key] = value;
    }
  }

  function forgetStoredNotes() {
    function wipe(store) {
      try {
        const keys = [];
        for (let i = 0; i < store.length; i++) {
          const key = store.key(i);
          if (!key) continue;
          if (key === "ipynb_to_html_notes" || key === "ipynb_to_html_src" || key.indexOf("ipynb_to_html_notes::") === 0) {
            keys.push(key);
          }
        }
        keys.forEach(function (key) { store.removeItem(key); });
      } catch (e) {}
    }
    try { wipe(localStorage); } catch (e) {}
    try { wipe(sessionStorage); } catch (e) {}
  }

  forgetStoredNotes();

  ensureNotebookCellIds();
  state.notes = notes().map(function (n, i) {
    return normalizeNote(n, n.note_id != null ? n.note_id : i);
  });
  resolveNotesCellIds(state.notes);
  recolorAutoNotes();

  // ---- Shared viewport jump/count helper (notes nav + diff nav) ----
  function classifyViewportTargets(targets) {
    const vh = window.innerHeight || document.documentElement.clientHeight || 0;
    const middle = vh / 2;
    const above = [];
    const below = [];
    targets.forEach(function (t) {
      const r = t.el.getBoundingClientRect();
      if (r.bottom < middle) {
        above.push({ id: t.id, el: t.el, edge: r.bottom, top: r.top });
        return;
      }
      if (r.top > middle) {
        below.push({ id: t.id, el: t.el, edge: r.top, top: r.top });
      }
    });
    above.sort(function (a, b) { return b.edge - a.edge; });
    below.sort(function (a, b) { return a.edge - b.edge; });
    return { above: above, below: below };
  }

  function scrollViewportToRect(r) {
    if (!r) return;
    const vh = window.innerHeight || document.documentElement.clientHeight || 0;
    const y = (window.pageYOffset || document.documentElement.scrollTop || 0) +
      r.top - (vh / 2) + (r.height / 2);
    const top = Math.max(0, y);
    try {
      window.scrollTo({ top: top, left: window.pageXOffset || 0, behavior: "smooth" });
    } catch (e) {
      window.scrollTo(window.pageXOffset || 0, top);
    }
  }

  function scrollViewportToElement(el) {
    if (!el) return;
    scrollViewportToRect(el.getBoundingClientRect());
  }

  function connectorAnchorMarks(noteId, anchorIndex, boundary) {
    const marks = Array.prototype.slice.call(document.querySelectorAll(
      'mark.note-hl[data-note="' + CSS.escape(String(noteId)) + '"][data-anchor="' +
      CSS.escape(String(anchorIndex)) + '"]'
    ));
    return boundary === "start" || boundary === "end"
      ? marks.filter(function (mark) { return mark.getAttribute("data-range-boundary") === boundary; })
      : marks;
  }

  function renderedAnchorMark(mark) {
    let node = mark;
    while (node && node.nodeType === 1) {
      const cs = getComputedStyle(node);
      if (cs.display === "none" || cs.visibility === "hidden") return false;
      node = node.parentElement;
    }
    const rect = mark.getBoundingClientRect();
    return rect.width > 0 || rect.height > 0;
  }

  function anchorMarksRect(marks) {
    let top = Infinity;
    let bottom = -Infinity;
    (marks || []).forEach(function (mark) {
      const rects = Array.prototype.slice.call(mark.getClientRects());
      (rects.length ? rects : [mark.getBoundingClientRect()]).forEach(function (rect) {
        top = Math.min(top, rect.top);
        bottom = Math.max(bottom, rect.bottom);
      });
    });
    if (!Number.isFinite(top) || !Number.isFinite(bottom)) return null;
    return { top: top, bottom: bottom, height: Math.max(0, bottom - top) };
  }

  function flashConnectorAnchor(marks) {
    document.querySelectorAll(".note-anchor-nav-flash").forEach(function (mark) {
      mark.classList.remove("note-anchor-nav-flash");
    });
    marks.forEach(function (mark) { mark.classList.add("note-anchor-nav-flash"); });
    if (viewportFlashTimers["note-anchor-nav-flash"]) {
      clearTimeout(viewportFlashTimers["note-anchor-nav-flash"]);
    }
    viewportFlashTimers["note-anchor-nav-flash"] = setTimeout(function () {
      marks.forEach(function (mark) { mark.classList.remove("note-anchor-nav-flash"); });
    }, 1200);
  }

  function jumpToConnectorAnchor(noteId, anchorIndex, boundary) {
    const marks = connectorAnchorMarks(noteId, anchorIndex, boundary);
    if (!marks.length) return false;
    let expandedOutput = false;
    marks.forEach(function (mark) {
      const body = mark.closest && mark.closest(".output-collapse-body");
      const collapse = body && body.parentElement;
      if (!collapse || !collapse.classList.contains("is-tall") || collapse.classList.contains("is-open")) return;
      collapse.classList.add("is-open");
      collapse.dataset.userToggled = "1";
      updateOutputCollapseToggle(collapse);
      expandedOutput = true;
    });
    function finishJump() {
      const visibleMarks = connectorAnchorMarks(noteId, anchorIndex, boundary).filter(renderedAnchorMark);
      if (!visibleMarks.length) return;
      scrollViewportToRect(anchorMarksRect(visibleMarks));
      flashConnectorAnchor(visibleMarks);
      if (typeof updateNoteNav === "function") {
        setTimeout(updateNoteNav, 350);
        setTimeout(updateNoteNav, 700);
      }
    }
    if (expandedOutput) {
      refreshNoteGeometry();
      requestAnimationFrame(function () { requestAnimationFrame(finishJump); });
    } else {
      finishJump();
    }
    return true;
  }

  function jumpToConnectorNote(noteId) {
    const card = document.getElementById("note-comment-" + noteId);
    if (!card) return false;
    refreshNoteGeometry();
    readinessFrame(function () {
      readinessFrame(function () {
        const settledCard = document.getElementById("note-comment-" + noteId);
        if (!settledCard) return;
        scrollViewportToElement(settledCard);
        flashViewportTarget(settledCard, "note-nav-flash");
        setTimeout(updateNoteNav, 350);
        setTimeout(updateNoteNav, 700);
      });
    });
    return true;
  }

  const viewportFlashTimers = Object.create(null);
  function flashViewportTarget(el, flashClass) {
    if (!el || !flashClass) return;
    document.querySelectorAll("." + flashClass).forEach(function (n) {
      n.classList.remove(flashClass);
    });
    const card = el.classList && el.classList.contains("note-card")
      ? el
      : (el.closest && el.closest(".note-card")) || el;
    card.classList.add(flashClass);
    if (viewportFlashTimers[flashClass]) clearTimeout(viewportFlashTimers[flashClass]);
    viewportFlashTimers[flashClass] = setTimeout(function () {
      card.classList.remove(flashClass);
    }, 1200);
  }

  function updateViewportNavPair(opts) {
    const btnAbove = document.getElementById(opts.aboveId);
    const btnBelow = document.getElementById(opts.belowId);
    const countAbove = document.getElementById(opts.aboveCountId);
    const countBelow = document.getElementById(opts.belowCountId);
    if (!btnAbove || !btnBelow) return null;
    const classified = classifyViewportTargets(opts.targets());
    const nAbove = classified.above.length;
    const nBelow = classified.below.length;
    if (countAbove) countAbove.textContent = String(nAbove);
    if (countBelow) countBelow.textContent = String(nBelow);
    btnAbove.disabled = nAbove === 0;
    btnBelow.disabled = nBelow === 0;
    btnAbove.setAttribute("aria-label", nAbove + " " + opts.unit + " above — jump to nearest");
    btnBelow.setAttribute("aria-label", nBelow + " " + opts.unit + " below — jump to nearest");
    btnAbove.setAttribute(opts.dataAttr, nAbove ? String(classified.above[0].id) : "");
    btnBelow.setAttribute(opts.dataAttr, nBelow ? String(classified.below[0].id) : "");
    return classified;
  }

  function jumpViewportNav(opts, direction) {
    const btn = document.getElementById(
      direction === "above" ? opts.aboveId : opts.belowId
    );
    if (!btn || btn.disabled) return;
    const classified = classifyViewportTargets(opts.targets());
    const hit = direction === "above" ? classified.above[0] : classified.below[0];
    if (!hit) return;
    const el = (opts.resolve && opts.resolve(hit.id)) || hit.el;
    if (!el) return;
    refreshNoteGeometry();
    readinessFrame(function () {
      readinessFrame(function () {
        if (!el.isConnected) return;
        scrollViewportToElement(el);
        flashViewportTarget(el, opts.flashClass);
        setTimeout(opts.update, 350);
        setTimeout(opts.update, 700);
      });
    });
  }

  function wireViewportNavPair(opts) {
    const root = document.getElementById(opts.rootId);
    const btnAbove = document.getElementById(opts.aboveId);
    const btnBelow = document.getElementById(opts.belowId);
    if (!btnAbove || !btnBelow) return;
    if (root) {
      root.addEventListener("click", function (ev) {
        const btn = ev.target && ev.target.closest ? ev.target.closest("button") : null;
        if (!btn || btn.disabled) return;
        if (btn.id === opts.aboveId) jumpViewportNav(opts, "above");
        else if (btn.id === opts.belowId) jumpViewportNav(opts, "below");
      });
    } else {
      btnAbove.addEventListener("click", function () { jumpViewportNav(opts, "above"); });
      btnBelow.addEventListener("click", function () { jumpViewportNav(opts, "below"); });
    }
  }

  // Notes nav: comment/header cards only — tint-only (empty header+comment) marks excluded.
  function noteNavTargets() {
    const seen = {};
    const out = [];
    document.querySelectorAll(".note-card[data-note]").forEach(function (card) {
      const id = parseInt(card.getAttribute("data-note"), 10);
      if (!Number.isFinite(id) || seen[id]) return;
      seen[id] = true;
      out.push({ id: id, el: card });
    });
    document.querySelectorAll("mark.note-hl[data-note]").forEach(function (mark) {
      const id = parseInt(mark.getAttribute("data-note"), 10);
      if (!Number.isFinite(id) || seen[id]) return;
      const note = notes().find(function (n) { return n.note_id === id; });
      // Diff tint notes are highlight-only (no card) — keep them out of notes nav.
      if (!note || !note.has_comment) return;
      seen[id] = true;
      out.push({ id: id, el: mark });
    });
    return out;
  }

  function findNoteNavElement(noteId) {
    if (noteId == null || noteId === "") return null;
    const card = document.getElementById("note-comment-" + noteId);
    if (card) return card;
    return document.querySelector('mark.note-hl[data-note="' + noteId + '"]');
  }

  const noteNavOpts = {
    rootId: "note-nav",
    aboveId: "note-nav-above",
    belowId: "note-nav-below",
    aboveCountId: "note-nav-above-count",
    belowCountId: "note-nav-below-count",
    dataAttr: "data-nav-note",
    unit: "notes",
    flashClass: "note-nav-flash",
    targets: noteNavTargets,
    resolve: findNoteNavElement,
    update: function () { updateNoteNav(); }
  };

  function updateNoteNav() {
    updateViewportNavPair(noteNavOpts);
  }

  function jumpNoteNav(direction) {
    jumpViewportNav(noteNavOpts, direction);
  }

  // Diff nav walks each changed region. One cell can hold several, and the
  // next one may be below the viewport, so a cell-sized jump would skip it.
  let activeDiffIndex = 0;
  let diffNavJumping = false;

  function elementViewportRect(el) {
    const rects = el.getClientRects ? el.getClientRects() : [];
    let top = Infinity;
    let bottom = -Infinity;
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (!r.width && !r.height) continue;
      if (r.top < top) top = r.top;
      if (r.bottom > bottom) bottom = r.bottom;
    }
    if (top === Infinity) return null;
    return { top: top, bottom: bottom, height: bottom - top };
  }

  function hunkViewportRect(target) {
    const els = target.elements || [target.el];
    let top = Infinity;
    let bottom = -Infinity;
    for (let i = 0; i < els.length; i++) {
      const r = elementViewportRect(els[i]);
      if (!r) continue;
      if (r.top < top) top = r.top;
      if (r.bottom > bottom) bottom = r.bottom;
    }
    if (top === Infinity) return null;
    return { top: top, bottom: bottom, height: bottom - top };
  }

  function diffElementsAreAdjacent(a, b) {
    if (!a || !b) return false;
    try {
      const range = document.createRange();
      range.setStartAfter(a);
      range.setEndBefore(b);
      return !/\S/.test(range.cloneContents().textContent || "");
    } catch (_error) {
      return a.nextElementSibling === b;
    }
  }

  function diffElementDocumentOrder(a, b) {
    if (a === b) return 0;
    const pos = a.compareDocumentPosition(b);
    if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
    if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
    return 0;
  }

  function markdownDiffBlockKind(el) {
    if (el.classList.contains("markdown-diff-old") ||
        el.classList.contains("markdown-diff-list-item-old")) return "old";
    if (el.classList.contains("markdown-diff-new") ||
        el.classList.contains("markdown-diff-list-item-new")) return "new";
    return "";
  }

  function sourceDiffPosition(el) {
    if (!el || !el.matches("mark.diff-inline")) return null;
    const match = /^__diff_(?:del|add)_line_(\d+)_/.exec(el.getAttribute("data-note") || "");
    const view = match && el.closest(".diff-source-view");
    return view ? { view: view, line: Number(match[1]) } : null;
  }

  function diffRegionsInCell(cell) {
    const stripes = [];
    const blocks = [];
    const inline = [];
    cell.querySelectorAll(".diff-stripe-run.add, .diff-stripe-run.del").forEach(function (el) {
      if (elementViewportRect(el)) stripes.push(el);
    });
    cell.querySelectorAll(
      ".markdown-diff-side, .markdown-diff-list-item-old, .markdown-diff-list-item-new"
    ).forEach(function (el) {
      if (elementViewportRect(el)) blocks.push(el);
    });
    blocks.sort(diffElementDocumentOrder);
    const blockGroups = [];
    blocks.forEach(function (el) {
      const previous = blockGroups[blockGroups.length - 1];
      const previousEl = previous && previous.elements[previous.elements.length - 1];
      if (previousEl && markdownDiffBlockKind(previousEl) === "old" &&
          markdownDiffBlockKind(el) === "new" && diffElementsAreAdjacent(previousEl, el)) {
        previous.elements.push(el);
        return;
      }
      blockGroups.push({ elements: [el] });
    });

    cell.querySelectorAll("mark.diff-inline, .tex-math-diff").forEach(function (el) {
      if (!elementViewportRect(el)) return;
      if (el.matches("mark.diff-inline") && el.closest(".tex-math-diff")) return;
      if (blocks.some(function (block) { return block.contains(el); })) return;
      inline.push(el);
    });
    inline.sort(diffElementDocumentOrder);
    const inlineGroups = [];
    inline.forEach(function (el) {
      const previous = inlineGroups[inlineGroups.length - 1];
      const previousEl = previous && previous.elements[previous.elements.length - 1];
      const sourcePosition = sourceDiffPosition(el);
      const previousPosition = previous && previous.sourcePosition;
      if (previousPosition && sourcePosition && previousPosition.view === sourcePosition.view &&
          sourcePosition.line >= previousPosition.line &&
          sourcePosition.line <= previousPosition.line + 1) {
        previous.elements.push(el);
        previous.sourcePosition = sourcePosition;
        return;
      }
      // A deletion immediately followed by its addition is one replacement.
      // Common text, even on the same visual line, starts another diff hunk.
      if (!previousPosition && !sourcePosition && previousEl && diffElementsAreAdjacent(previousEl, el)) {
        previous.elements.push(el);
        return;
      }
      inlineGroups.push({ elements: [el], sourcePosition: sourcePosition });
    });
    const stripeRects = stripes.map(function (el) {
      return { el: el, rect: elementViewportRect(el) };
    });
    const regions = stripeRects.map(function (item) {
      return { elements: [item.el], top: item.rect.top };
    });
    blockGroups.concat(inlineGroups).forEach(function (group) {
      const rects = group.elements.map(elementViewportRect).filter(Boolean);
      if (!rects.length) return;
      const top = Math.min.apply(null, rects.map(function (rect) { return rect.top; }));
      const bottom = Math.max.apply(null, rects.map(function (rect) { return rect.bottom; }));
      const insideStripe = stripeRects.some(function (item) {
        return top < item.rect.bottom && item.rect.top < bottom;
      });
      if (insideStripe) return;
      regions.push({ elements: group.elements, top: top });
    });
    regions.sort(function (a, b) {
      return a.top - b.top || diffElementDocumentOrder(a.elements[0], b.elements[0]);
    });
    return regions;
  }

  function diffNavTargets() {
    const out = [];
    document.querySelectorAll(".cell[data-diff-status]").forEach(function (cell) {
      if (!cell.getClientRects().length) return;
      const id = cell.getAttribute("data-cell-id") || cell.id || "";
      if (!id) return;
      const diff = diffMetadataForCell(id) || {};
      const cellNumber = diff.cell_number || (cellIndexById(id) + 1);
      const regions = diffRegionsInCell(cell);
      if (!regions.length) {
        out.push({ id: id, el: cell, elements: [cell], cellNumber: cellNumber });
        return;
      }
      regions.forEach(function (region) {
        out.push({
          id: id,
          el: region.elements[0],
          elements: region.elements,
          cellNumber: cellNumber
        });
      });
    });
    return out;
  }

  function nearestDiffIndex(targets) {
    const vh = window.innerHeight || document.documentElement.clientHeight || 0;
    const middle = vh / 2;
    const scrollTop = window.pageYOffset || document.documentElement.scrollTop || 0;
    const maxScroll = Math.max(0, (document.documentElement.scrollHeight || 0) - vh);
    if (scrollTop >= maxScroll - 2) {
      for (let i = targets.length - 1; i >= 0; i--) {
        const rect = hunkViewportRect(targets[i]);
        if (rect && rect.bottom > 0 && rect.top < vh) return i;
      }
    }
    let best = 0;
    let distance = Infinity;
    targets.forEach(function (target, index) {
      const rect = hunkViewportRect(target);
      if (!rect) return;
      let nextDistance;
      if (rect.top <= middle && rect.bottom >= middle) nextDistance = 0;
      else if (rect.bottom < middle) nextDistance = middle - rect.bottom;
      else nextDistance = rect.top - middle;
      if (nextDistance < distance) {
        distance = nextDistance;
        best = index;
      }
    });
    return best;
  }

  function scrollDiffHunk(target) {
    const rect = hunkViewportRect(target);
    if (!rect) return;
    const vh = window.innerHeight || document.documentElement.clientHeight || 0;
    const scrollTop = window.pageYOffset || document.documentElement.scrollTop || 0;
    const tall = rect.height >= vh - 24;
    const viewAnchor = tall ? 12 : vh / 2;
    const elementAnchor = tall ? 0 : rect.height / 2;
    const y = scrollTop + rect.top - viewAnchor + elementAnchor;
    const top = Math.max(0, y);
    try {
      window.scrollTo({ top: top, left: window.pageXOffset || 0, behavior: "smooth" });
    } catch (e) {
      window.scrollTo(window.pageXOffset || 0, top);
    }
  }

  function flashDiffHunk(target) {
    document.querySelectorAll(".diff-nav-flash").forEach(function (n) {
      n.classList.remove("diff-nav-flash");
    });
    const els = target.elements || [target.el];
    const flashEls = [];
    els.forEach(function (el) {
      flashEls.push(el);
      if (el.matches && el.matches(".tex-math-diff")) {
        el.querySelectorAll(".noted-latex-diff-add, .noted-latex-diff-del").forEach(function (part) {
          flashEls.push(part);
        });
      }
    });
    flashEls.forEach(function (el) { el.classList.add("diff-nav-flash"); });
    if (viewportFlashTimers["diff-nav-flash"]) clearTimeout(viewportFlashTimers["diff-nav-flash"]);
    viewportFlashTimers["diff-nav-flash"] = setTimeout(function () {
      flashEls.forEach(function (el) { el.classList.remove("diff-nav-flash"); });
    }, 1200);
  }

  function updateDiffNav() {
    const nav = document.getElementById("diff-nav");
    const prev = document.getElementById("diff-nav-prev");
    const next = document.getElementById("diff-nav-next");
    const position = document.getElementById("diff-nav-position");
    const targets = diffNavTargets();
    if (nav) targets.length ? nav.removeAttribute("hidden") : nav.setAttribute("hidden", "");
    if (!targets.length) return;
    if (!diffNavJumping) activeDiffIndex = nearestDiffIndex(targets);
    activeDiffIndex = Math.max(0, Math.min(activeDiffIndex, targets.length - 1));
    const current = targets[activeDiffIndex];
    const coversCenter = hunkCoversCenter(current);
    if (position) position.textContent = "Cell " + current.cellNumber + " · diff " + (activeDiffIndex + 1) + "/" + targets.length;
    if (prev) prev.disabled = activeDiffIndex <= 0;
    // A diff that is only the nearest one because it sits below the screen
    // is not current yet, so Next must stay available to bring it up.
    if (next) next.disabled = activeDiffIndex >= targets.length - 1 && coversCenter;
  }

  function hunkCoversCenter(target) {
    const rect = target && hunkViewportRect(target);
    if (!rect) return false;
    const middle = (window.innerHeight || document.documentElement.clientHeight || 0) / 2;
    return rect.top <= middle && rect.bottom >= middle;
  }

  function jumpSequentialDiff(delta) {
    const targets = diffNavTargets();
    if (!targets.length) return;
    if (!diffNavJumping) activeDiffIndex = nearestDiffIndex(targets);
    activeDiffIndex = Math.max(0, Math.min(activeDiffIndex, targets.length - 1));
    const rect = hunkViewportRect(targets[activeDiffIndex]);
    const middle = (window.innerHeight || document.documentElement.clientHeight || 0) / 2;
    const coversCenter = rect && rect.top <= middle && rect.bottom >= middle;
    if (delta > 0) {
      // The nearest diff can still be below the screen. The first Next
      // press lands on that one instead of stepping past it.
      const stillBelow = rect && rect.top > middle && !coversCenter;
      if (!stillBelow || diffNavJumping) {
        activeDiffIndex = Math.min(activeDiffIndex + 1, targets.length - 1);
      }
    } else if (delta < 0) {
      const stillAbove = rect && rect.bottom < middle && !coversCenter;
      if (!stillAbove || diffNavJumping) {
        activeDiffIndex = Math.max(activeDiffIndex - 1, 0);
      }
    }
    diffNavJumping = true;
    const target = targets[activeDiffIndex];
    scrollDiffHunk(target);
    flashDiffHunk(target);
    updateDiffNav();
    setTimeout(function () { diffNavJumping = false; updateDiffNav(); }, 700);
  }

  function viewportNavigationShortcutBlocked(target) {
    const element = target && target.nodeType === 1 ? target : target && target.parentElement;
    if (element && (element.isContentEditable || (element.closest && element.closest(
      'input, textarea, select, [contenteditable="true"], [contenteditable=""]'
    )))) return true;
    return !!document.querySelector(".modal-backdrop.open, dialog[open]");
  }

  function handleViewportNavigationKey(event) {
    if (event.defaultPrevented || !event.ctrlKey || event.metaKey || event.altKey) return false;
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return false;
    if (viewportNavigationShortcutBlocked(event.target)) return false;
    const direction = event.key === "ArrowUp" ? -1 : 1;
    if (event.shiftKey) {
      if (!diffNavTargets().length) return false;
    } else {
      const classified = classifyViewportTargets(noteNavTargets());
      if (!(direction < 0 ? classified.above : classified.below).length) return false;
    }
    event.preventDefault();
    if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
    else event.stopPropagation();
    if (event.shiftKey) jumpSequentialDiff(direction);
    else {
      updateNoteNav();
      jumpNoteNav(direction < 0 ? "above" : "below");
    }
    return true;
  }

  function wireNoteNav() {
    wireViewportNavPair(noteNavOpts);
    const prev = document.getElementById("diff-nav-prev");
    const next = document.getElementById("diff-nav-next");
    if (prev) prev.addEventListener("click", function () { jumpSequentialDiff(-1); });
    if (next) next.addEventListener("click", function () { jumpSequentialDiff(1); });
    document.addEventListener("keydown", handleViewportNavigationKey, true);
    let scrollRaf = 0;
    function onScrollOrResize() {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(function () { scrollRaf = 0; updateNoteNav(); updateDiffNav(); });
    }
    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize);
    updateNoteNav();
    updateDiffNav();
  }

  function replaceNotes(nextNotes) {
    if (!Array.isArray(nextNotes)) throw new TypeError("replaceNotes expects an array");
    const suppliedRuntimeIds = arguments.length > 1 ? arguments[1] : null;
    if (suppliedRuntimeIds != null &&
        (!Array.isArray(suppliedRuntimeIds) || suppliedRuntimeIds.length !== nextNotes.length)) {
      throw new TypeError("replaceNotes runtime IDs must match the notes array");
    }
    const runtimeIds = Object.create(null);
    state.notes = nextNotes.map(function (note, index) {
      const source = Object.assign({}, note || {});
      if (suppliedRuntimeIds) source.runtime_note_id = suppliedRuntimeIds[index];
      const normalized = normalizeNote(source, note && note.note_id != null ? note.note_id : index);
      if (runtimeIds[normalized.runtime_note_id]) throw new Error("runtime note IDs must be unique");
      runtimeIds[normalized.runtime_note_id] = true;
      return normalized;
    });
    resolveNotesCellIds(state.notes);
    recolorAutoNotes();
    function noteStillExists(noteId) {
      if (noteId == null) return false;
      return state.notes.some(function (note) { return String(note.note_id) === String(noteId); });
    }
    if (!noteStillExists(selectedNoteId)) selectedNoteId = null;
    if (!noteStillExists(hoveredNoteId)) hoveredNoteId = null;
    applyClientHighlights();
    applySelectedNoteVisuals();
    updateNoteNav();
    return state.notes.length;
  }

  function getNoteRuntimeIds() {
    return notes().map(function (note) { return note.runtime_note_id; });
  }

  function getNotesWithRuntimeIds() {
    return notes().map(function (note) {
      const exported = noteToExportObj(note);
      exported.runtime_note_id = note.runtime_note_id;
      return exported;
    });
  }

  function editNote(runtimeId, patch) {
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
      throw new TypeError("editNote expects a note patch object");
    }
    const note = notes().find(function (item) {
      return String(item.runtime_note_id) === String(runtimeId);
    });
    if (!note) return false;
    const next = Object.assign({}, note, patch, {
      note_id: note.note_id,
      runtime_note_id: note.runtime_note_id,
    });
    replaceNoteInPlace(note, normalizeNote(next, note.note_id));
    persistAndRefresh();
    return true;
  }

  function removeNote(runtimeId) {
    const note = notes().find(function (item) {
      return String(item.runtime_note_id) === String(runtimeId);
    });
    if (!note) return false;
    removeNoteById(note.note_id);
    return true;
  }

  function replaceNotebookWindow(entries) {
    entries = Array.isArray(entries) ? entries : [];
    const cells = [];
    const exportCells = [];
    const markdown = {};
    const projections = {};
    let metadata = {};
    let exportMetadata = {};
    entries.forEach(function (entry) {
      const payload = entry && entry.payload ? entry.payload : entry;
      if (!payload) return;
      const notebook = payload.notebook || {};
      const exportNotebook = payload.exportNotebook || {};
      if (notebook.metadata) metadata = notebook.metadata;
      if (exportNotebook.metadata) exportMetadata = exportNotebook.metadata;
      (notebook.cells || []).forEach(function (cell) { cells.push(cell); });
      (exportNotebook.cells || []).forEach(function (cell) { exportCells.push(cell); });
      Object.assign(markdown, payload.cellMarkdownHtml || {});
      Object.assign(projections, payload.cellProjections || {});
    });
    state.notebook = {
      nbformat: state.notebook && state.notebook.nbformat || 4,
      nbformat_minor: state.notebook && state.notebook.nbformat_minor || 5,
      metadata: metadata,
      cells: cells
    };
    state.exportNotebook = {
      nbformat: state.exportNotebook && state.exportNotebook.nbformat || 4,
      nbformat_minor: state.exportNotebook && state.exportNotebook.nbformat_minor || 5,
      metadata: exportMetadata,
      cells: exportCells.length ? exportCells : cells
    };
    state.cellMarkdownHtml = markdown;
    state.cellProjections = projections;
    ensureNotebookCellIds();
    applyClientHighlights();
    observeNoteGeometry();
    syncTallOutputs();
    if (typeof state.refreshDiffMode === "function") state.refreshDiffMode();
    updateNoteNav();
    updateDiffNav();
    window.dispatchEvent(new CustomEvent("noted:virtual-window-changed", {
      detail: { cellCount: cells.length, chunkCount: entries.length }
    }));
  }

  function deferredOutputSlot(outputId) {
    const value = String(outputId == null ? "" : outputId);
    const escaped = window.CSS && typeof window.CSS.escape === "function"
      ? window.CSS.escape(value)
      : value.replace(/["\\]/g, "\\$&");
    return document.querySelector('[data-deferred-output-id="' + escaped + '"]');
  }

  function setDeferredNotebookOutput(descriptor, output) {
    if (!descriptor) return;
    const index = cellIndexById(descriptor.cellId);
    const cell = index >= 0 && state.notebook && state.notebook.cells
      ? state.notebook.cells[index]
      : null;
    if (!cell) return;
    const synthetic = cell.metadata && cell.metadata.ipynb_to_html && cell.metadata.ipynb_to_html.synthetic === "output";
    if (synthetic) {
      cell.metadata.ipynb_to_html.output = output || null;
      return;
    }
    cell.outputs = Array.isArray(cell.outputs) ? cell.outputs : [];
    cell.outputs[Math.max(0, Number(descriptor.outputIndex) || 0)] = output || null;
  }

  function deferredImagesReady(root) {
    const images = Array.from(root.querySelectorAll("img"));
    return Promise.all(images.map(function (image) {
      // This output has already been scheduled. Its offscreen measurement host never enters the viewport.
      image.loading = "eager";
      if (image.complete) return Promise.resolve();
      return new Promise(function (resolve) {
        var settled = false;
        var timeout = setTimeout(finish, 10000);
        function finish() {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          resolve();
        }
        image.addEventListener("load", finish, { once: true });
        image.addEventListener("error", finish, { once: true });
      });
    }));
  }

  function twoLayoutFrames() {
    return new Promise(function (resolve) {
      requestAnimationFrame(function () { requestAnimationFrame(resolve); });
    });
  }

  const deferredOutputPreparations = new Map();

  function discardDeferredOutputPreparation(outputId) {
    const key = String(outputId == null ? "" : outputId);
    const preparation = deferredOutputPreparations.get(key);
    if (!preparation) return;
    deferredOutputPreparations.delete(key);
    preparation.promise.then(function (prepared) {
      if (prepared && prepared.host) prepared.host.remove();
    }, function () {});
  }

  function prepareDeferredOutput(descriptor, payload, requestedWidth) {
    const slot = deferredOutputSlot(descriptor && descriptor.id);
    const width = Math.max(1, Number(requestedWidth) || (slot && slot.getBoundingClientRect().width) || 1);
    const key = String(descriptor && descriptor.id != null ? descriptor.id : "");
    const existing = deferredOutputPreparations.get(key);
    if (existing && Math.abs(existing.width - width) <= 2) return existing.promise;
    if (existing) discardDeferredOutputPreparation(key);
    const host = document.createElement("div");
    host.className = "outputs deferred-output-measure-host";
    host.style.cssText = "position:fixed;left:-100000px;top:0;width:" + width +
      "px;height:auto;max-height:none;margin:0;display:flow-root;overflow:visible;visibility:hidden;pointer-events:none;contain:none;z-index:-1";
    host.innerHTML = String(payload && payload.html || "");
    document.body.appendChild(host);
    const fonts = document.fonts && document.fonts.ready
      ? Promise.resolve(document.fonts.ready).catch(function () {})
      : Promise.resolve();
    const preparation = { width: width, promise: null };
    preparation.promise = Promise.all([deferredImagesReady(host), fonts]).then(twoLayoutFrames).then(function () {
      const rect = host.getBoundingClientRect();
      const height = Math.max(host.scrollHeight || 0, rect.height || 0);
      return {
        host: host,
        owner: preparation,
        width: width,
        naturalHeight: Math.max(1, Math.ceil(height))
      };
    }).catch(function (error) {
      if (deferredOutputPreparations.get(key) === preparation) deferredOutputPreparations.delete(key);
      host.remove();
      throw error;
    });
    deferredOutputPreparations.set(key, preparation);
    return preparation.promise;
  }

  function measureDeferredOutput(descriptor, payload, requestedWidth, options) {
    options = options || {};
    return prepareDeferredOutput(descriptor, payload, requestedWidth).then(function (prepared) {
      if (!options.displayed) {
        return { width: prepared.width, naturalHeight: prepared.naturalHeight };
      }
      applyDeferredTallPresentation(prepared.host);
      return twoLayoutFrames().then(function () {
        const rect = prepared.host.getBoundingClientRect();
        return {
          width: prepared.width,
          naturalHeight: prepared.naturalHeight,
          displayedHeight: Math.max(1, Math.ceil(rect.height || prepared.host.offsetHeight || prepared.naturalHeight))
        };
      });
    }).then(function (measurement) {
      if (options.retainPrepared === false) discardDeferredOutputPreparation(descriptor && descriptor.id);
      return measurement;
    }, function (error) {
      if (options.retainPrepared === false) discardDeferredOutputPreparation(descriptor && descriptor.id);
      throw error;
    });
  }

  function deferredOutputDimensionsLocked(slot) {
    return !!(slot && slot.dataset.deferredOutputLayout === "locked");
  }

  function lockDeferredOutputDimensions(descriptor, dimensions) {
    const slot = deferredOutputSlot(descriptor && descriptor.id);
    const width = Math.max(1, Math.ceil(Number(dimensions && dimensions.width) || 0));
    const height = Math.max(1, Math.ceil(Number(dimensions && dimensions.height) || 0));
    if (!slot || !(width > 0) || !(height > 0)) return null;
    const collapsed = directChildWithClass(slot, "output-collapse");
    if (collapsed && collapsed.classList.contains("is-tall") && !collapsed.classList.contains("is-open")) {
      unlockDeferredOutputDimensions(slot);
      return { width: width, height: height };
    }
    slot.dataset.deferredOutputLayout = "locked";
    slot.style.boxSizing = "border-box";
    slot.style.width = width + "px";
    slot.style.minWidth = width + "px";
    slot.style.maxWidth = width + "px";
    slot.style.height = height + "px";
    slot.style.minHeight = height + "px";
    slot.style.maxHeight = height + "px";
    slot.style.overflow = "visible";
    return { width: width, height: height };
  }

  function unlockDeferredOutputDimensions(descriptorOrSlot) {
    const slot = descriptorOrSlot && descriptorOrSlot.nodeType === 1
      ? descriptorOrSlot
      : deferredOutputSlot(descriptorOrSlot && descriptorOrSlot.id);
    if (!slot) return null;
    delete slot.dataset.deferredOutputLayout;
    ["width", "minWidth", "maxWidth", "height", "minHeight", "maxHeight"].forEach(function (property) {
      slot.style[property] = "";
    });
    slot.style.overflow = "";
    return slot;
  }

  function applyDeferredTallPresentation(slot) {
    const rows = Array.from(slot.childNodes);
    const collapse = document.createElement("div");
    collapse.className = "output-collapse";
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "output-collapse-toggle";
    toggle.setAttribute("aria-expanded", "false");
    toggle.textContent = "Show tall output";
    const body = document.createElement("div");
    body.className = "output-collapse-body";
    rows.forEach(function (row) { body.appendChild(row); });
    collapse.appendChild(toggle);
    collapse.appendChild(body);
    slot.replaceChildren(collapse);
    if (!deferredOutputDimensionsLocked(slot)) {
      slot.style.height = "auto";
      slot.style.overflow = "visible";
    }
    bindOutputCollapseToggle(collapse);
    syncOutputCollapse(collapse);
    toggle.addEventListener("click", function () {
      requestAnimationFrame(function () {
        placeBetweenCellMarkers();
        layoutNoteCards();
        updateNoteNav();
      });
    });
  }

  function hydrateDeferredOutput(descriptor, payload, reservedHeight) {
    const slot = deferredOutputSlot(descriptor && descriptor.id);
    if (!slot || slot.dataset.deferredOutputState === "hydrated") return Promise.resolve(null);
    const height = Math.max(1, Number(reservedHeight) || Number(descriptor.height) || slot.getBoundingClientRect().height || 240);
    slot.style.height = height + "px";
    slot.style.overflow = "hidden";
    const width = Math.max(1, slot.clientWidth || slot.getBoundingClientRect().width || 1);
    return prepareDeferredOutput(descriptor, payload, width).then(function (prepared) {
      if (!slot.isConnected || slot.dataset.deferredOutputState === "hydrated") {
        discardDeferredOutputPreparation(descriptor && descriptor.id);
        return null;
      }
      const previousVisibility = slot.style.visibility;
      slot.style.visibility = "hidden";
      try {
        slot.replaceChildren.apply(slot, Array.from(prepared.host.childNodes));
        prepared.host.remove();
        const key = String(descriptor && descriptor.id != null ? descriptor.id : "");
        if (deferredOutputPreparations.get(key) === prepared.owner) {
          deferredOutputPreparations.delete(key);
        }
        slot.dataset.deferredOutputState = "hydrated";
        setDeferredNotebookOutput(descriptor, payload && payload.output);
        if (state.notes && state.notes.length) applyClientHighlights();
        applyDeferredTallPresentation(slot);
        if (deferredOutputDimensionsLocked(slot)) {
          lockDeferredOutputDimensions(descriptor, {
            width: parseFloat(slot.style.width),
            height: parseFloat(slot.style.height)
          });
        }
        syncTallOutputs();
        placeBetweenCellMarkers();
        layoutNoteCards();
        updateNoteNav();
        updateDiffNav();
      } finally {
        slot.style.visibility = previousVisibility;
      }
      return {
        height: height,
        width: prepared.width,
        naturalHeight: prepared.naturalHeight
      };
    });
  }

  function dehydrateDeferredOutput(descriptor, reservedHeight) {
    const slot = deferredOutputSlot(descriptor && descriptor.id);
    if (!slot) return null;
    discardDeferredOutputPreparation(descriptor && descriptor.id);
    const height = Math.max(1, Number(reservedHeight) || slot.getBoundingClientRect().height || Number(descriptor.height) || 240);
    setDeferredNotebookOutput(descriptor, null);
    slot.replaceChildren();
    const placeholder = document.createElement("div");
    placeholder.className = "deferred-output-placeholder";
    const spinner = document.createElement("span");
    spinner.className = "deferred-output-spinner";
    spinner.setAttribute("aria-hidden", "true");
    const label = document.createElement("span");
    label.textContent = "Output loads when it is near the viewport";
    placeholder.appendChild(spinner);
    placeholder.appendChild(label);
    slot.appendChild(placeholder);
    slot.style.height = height + "px";
    slot.style.overflow = "hidden";
    slot.dataset.deferredOutputState = "placeholder";
    return { height: height };
  }

  wireMarkdownDiffToggles();
  applyClientHighlights();
  observeNoteGeometry();
  scrollToInitialCell();
  readinessFrame(function () {
    scrollToInitialCell();
    startInitialViewReadiness();
  });
  startDocumentCompletion();
  window.addEventListener("resize", refreshNoteGeometry);
  window.addEventListener("load", refreshNoteGeometry);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refreshNoteGeometry);
  wireNoteNav();

  state.downloadNotesJson = downloadNotesJson;
  state.openNoteEditor = openNoteEditor;
  state.getNoteRuntimeIds = getNoteRuntimeIds;
  state.getNotesWithRuntimeIds = getNotesWithRuntimeIds;
  state.editNote = editNote;
  state.removeNote = removeNote;
  state.downloadIpynb = downloadIpynb;
  state.downloadAsHtml = downloadAsHtml;
  state.openHtmlExportSettings = openHtmlExportSettings;
  state.getHtmlExportSettings = readHtmlExportSettings;
  state.applyClientHighlights = applyClientHighlights;
  state.refreshNoteGeometry = refreshNoteGeometry;
  state.releaseInitialLayoutPin = releaseInitialLayoutPin;
  state.jumpToNote = jumpToConnectorNote;
  state.applyDiffFilterPatterns = applyDiffFilterPatterns;
  state.updateNoteNav = updateNoteNav;
  state.updateDiffNav = updateDiffNav;
  state.replaceNotes = replaceNotes;
  state.replaceNotebookWindow = replaceNotebookWindow;
  state.measureDeferredOutput = measureDeferredOutput;
  state.lockDeferredOutputDimensions = lockDeferredOutputDimensions;
  state.unlockDeferredOutputDimensions = unlockDeferredOutputDimensions;
  state.hydrateDeferredOutput = hydrateDeferredOutput;
  state.dehydrateDeferredOutput = dehydrateDeferredOutput;
  // Test/verify hooks for math-aware selection mapping
  state.__test = {
    collectDomProjection: collectDomProjection,
    selectionOffsetsInProjection: selectionOffsetsInProjection,
    mapSelectionToSource: mapSelectionToSource,
    selectionAnchorInStudentSource: selectionAnchorInStudentSource,
    studentSourceForCell: studentSourceForCell,
    mapProjSliceToSource: mapProjSliceToSource,
    selectionIntersectsMath: selectionIntersectsMath,
    wrapTexMathSpans: wrapTexMathSpans,
    assignDomTexSourceStarts: assignDomTexSourceStarts,
    occurrenceAtSourceStart: occurrenceAtSourceStart,
    countNonOverlappingBefore: countNonOverlappingBefore,
    findNth: findNth,
    highlightBg: highlightBg,
    noteOpacity: noteOpacity,
    autoColorDistance: autoColorDistance,
    autoColorDescriptor: autoColorDescriptor,
    autoColorConflictWeight: autoColorConflictWeight,
    recolorAutoNotes: recolorAutoNotes,
    autoColorPalette: AUTO_COLOR_PALETTE.slice()
  };
});
