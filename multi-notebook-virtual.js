(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MultiNotebookVirtual = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function sumHeights(chunks, from, to) {
    var total = 0;
    for (var i = Math.max(0, from); i < Math.min(chunks.length, to); i++) {
      total += chunks[i].measuredHeight || chunks[i].estimatedHeight || 1;
    }
    return total;
  }

  function nearestChunkIndex(elements, viewportHeight) {
    var anchor = viewportHeight * 0.28;
    var best = null;
    elements.forEach(function (entry) {
      var rect = entry.element.getBoundingClientRect();
      var distance = anchor < rect.top ? rect.top - anchor : anchor > rect.bottom ? anchor - rect.bottom : 0;
      if (!best || distance < best.distance) best = { index: entry.index, distance: distance };
    });
    return best ? best.index : null;
  }

  function createController(options) {
    options = options || {};
    var manifest = options.manifest;
    var chunks = manifest && manifest.chunks;
    if (!Array.isArray(chunks)) throw new Error("A chunk manifest is required");
    if (typeof options.loadChunk !== "function") throw new Error("loadChunk is required");
    var frameWindow = options.window;
    var document = options.document;
    var stack = options.stack;
    if (!frameWindow || !document || !stack) throw new Error("A notebook document is required");

    var mountRadius = options.mountRadius == null ? 2 : Math.max(0, Number(options.mountRadius) || 0);
    var maxMounted = options.maxMounted == null ? 7 : Math.max(3, Number(options.maxMounted) || 7);
    var mounted = new Map();
    var prepared = new Map();
    var preparing = new Map();
    var destroyed = false;
    var generation = 0;
    var visibleIndex = 0;
    var scrollDirection = 0;
    var previousScrollTop = 0;
    var scrollFrame = 0;
    var backgroundOrder = [];
    var backgroundPosition = 0;
    var windowGeneration = 0;

    var topSpacer = document.createElement("div");
    topSpacer.className = "virtual-notebook-spacer virtual-notebook-spacer-top";
    topSpacer.setAttribute("aria-hidden", "true");
    var bottomSpacer = document.createElement("div");
    bottomSpacer.className = "virtual-notebook-spacer virtual-notebook-spacer-bottom";
    bottomSpacer.setAttribute("aria-hidden", "true");
    stack.innerHTML = "";
    stack.classList.add("virtual-notebook-stack");
    stack.appendChild(topSpacer);
    stack.appendChild(bottomSpacer);

    function mountedIndexes() {
      return Array.from(mounted.keys()).sort(function (a, b) { return a - b; });
    }

    function refreshSpacers() {
      var indexes = mountedIndexes();
      var first = indexes.length ? indexes[0] : chunks.length;
      var last = indexes.length ? indexes[indexes.length - 1] : -1;
      topSpacer.style.height = Math.max(0, sumHeights(chunks, 0, first)) + "px";
      bottomSpacer.style.height = Math.max(0, sumHeights(chunks, last + 1, chunks.length)) + "px";
    }

    function orderedMountedEntries() {
      return mountedIndexes().map(function (index) {
        return { index: index, element: mounted.get(index).element, payload: mounted.get(index).payload };
      });
    }

    function anchorSnapshot() {
      var anchorY = (frameWindow.innerHeight || 0) * 0.28;
      var candidate = null;
      stack.querySelectorAll("section.cell[data-cell-id]").forEach(function (cell) {
        var rect = cell.getBoundingClientRect();
        var distance = Math.abs(rect.top - anchorY);
        if (!candidate || distance < candidate.distance) {
          candidate = { id: cell.getAttribute("data-cell-id"), top: rect.top, distance: distance };
        }
      });
      return candidate;
    }

    function restoreAnchor(anchor) {
      if (!anchor || !anchor.id) return;
      var cssApi = frameWindow.CSS;
      var escaped = cssApi && cssApi.escape
        ? cssApi.escape(anchor.id)
        : anchor.id.replace(/["\\]/g, "\\$&");
      var cell = stack.querySelector('section.cell[data-cell-id="' + escaped + '"]');
      if (!cell) return;
      var delta = cell.getBoundingClientRect().top - anchor.top;
      if (Math.abs(delta) > 0.5) frameWindow.scrollBy(0, delta);
    }

    function notifyWindowChanged() {
      if (typeof options.onWindowChanged === "function") {
        options.onWindowChanged(orderedMountedEntries());
      }
    }

    function prepare(index) {
      if (index < 0 || index >= chunks.length) return Promise.resolve(null);
      if (prepared.has(index)) return Promise.resolve(prepared.get(index));
      if (preparing.has(index)) return preparing.get(index);
      var promise = Promise.resolve(options.loadChunk(index)).then(function (payload) {
        prepared.set(index, payload);
        preparing.delete(index);
        return payload;
      }, function (error) {
        preparing.delete(index);
        throw error;
      });
      preparing.set(index, promise);
      return promise;
    }

    function insertionPoint(index) {
      var indexes = mountedIndexes();
      for (var i = 0; i < indexes.length; i++) {
        if (indexes[i] > index) return mounted.get(indexes[i]).element;
      }
      return bottomSpacer;
    }

    function measure(index) {
      var entry = mounted.get(index);
      if (!entry) return;
      var height = Math.max(1, Math.ceil(entry.element.getBoundingClientRect().height));
      if (Math.abs((chunks[index].measuredHeight || 0) - height) < 1) return;
      chunks[index].measuredHeight = height;
      if (typeof options.onChunkMeasured === "function") options.onChunkMeasured(index, height);
      refreshSpacers();
    }

    function mount(index, expectedWindowToken) {
      if (destroyed || index < 0 || index >= chunks.length) return Promise.resolve(null);
      if (mounted.has(index)) return Promise.resolve(mounted.get(index));
      var anchor = anchorSnapshot();
      return prepare(index).then(function (payload) {
        if (destroyed || (expectedWindowToken != null && expectedWindowToken !== windowGeneration)) return null;
        if (mounted.has(index)) return mounted.get(index);
        var element = document.createElement("div");
        element.className = "virtual-notebook-chunk";
        element.dataset.chunkIndex = String(index);
        element.innerHTML = payload.html;
        stack.insertBefore(element, insertionPoint(index));
        var entry = { element: element, payload: payload };
        mounted.set(index, entry);
        if (typeof options.onMountChunk === "function") options.onMountChunk(element, payload, index);
        refreshSpacers();
        notifyWindowChanged();
        restoreAnchor(anchor);
        return new Promise(function (resolve) {
          var finish = function () {
            measure(index);
            restoreAnchor(anchor);
            resolve(entry);
          };
          if (typeof frameWindow.requestAnimationFrame === "function") frameWindow.requestAnimationFrame(finish);
          else setTimeout(finish, 0);
        });
      });
    }

    function unmount(index) {
      var entry = mounted.get(index);
      if (!entry) return;
      var anchor = anchorSnapshot();
      measure(index);
      entry.element.remove();
      mounted.delete(index);
      refreshSpacers();
      notifyWindowChanged();
      restoreAnchor(anchor);
    }

    function desiredWindow(center) {
      var radius = Math.max(mountRadius, Math.floor((maxMounted - 1) / 2));
      var start = Math.max(0, center - radius);
      var end = Math.min(chunks.length - 1, center + radius);
      while (end - start + 1 > maxMounted) {
        if (scrollDirection < 0) end--;
        else start++;
      }
      while (end - start + 1 < Math.min(maxMounted, chunks.length)) {
        if (scrollDirection >= 0 && end + 1 < chunks.length) end++;
        else if (start > 0) start--;
        else if (end + 1 < chunks.length) end++;
        else break;
      }
      var indexes = [];
      for (var i = start; i <= end; i++) indexes.push(i);
      return indexes;
    }

    function mountWindow(center, deferNeighbors) {
      center = Math.max(0, Math.min(chunks.length - 1, center));
      var windowToken = ++windowGeneration;
      visibleIndex = center;
      var wanted = desiredWindow(center);
      var wantedSet = new Set(wanted);
      mountedIndexes().forEach(function (index) {
        if (!wantedSet.has(index)) unmount(index);
      });
      var order = [center].concat(wanted.filter(function (index) { return index !== center; }).sort(function (a, b) {
        return Math.abs(a - center) - Math.abs(b - center);
      }));
      var centerPromise = mount(center, windowToken);
      var neighbors = order.slice(1);
      var finishNeighbors = function () {
        return neighbors.reduce(function (promise, index) {
          return promise.then(function () {
            if (destroyed || windowToken !== windowGeneration) return null;
            return mount(index, windowToken);
          });
        }, Promise.resolve()).then(function () {
          refreshSpacers();
          return center;
        });
      };
      if (deferNeighbors) {
        centerPromise.then(finishNeighbors).catch(function (error) {
          if (typeof options.onError === "function") options.onError(error);
        });
        return centerPromise.then(function () {
          refreshSpacers();
          return center;
        });
      }
      return centerPromise.then(finishNeighbors).then(function () {
        refreshSpacers();
        return center;
      });
    }

    function updateVisibleChunk() {
      if (!mounted.size) return;
      var next = nearestChunkIndex(orderedMountedEntries(), frameWindow.innerHeight || 0);
      if (next == null || next === visibleIndex) return;
      visibleIndex = next;
      if (typeof options.onVisibleChunk === "function") options.onVisibleChunk(next);
      var indexes = mountedIndexes();
      var first = indexes[0];
      var last = indexes[indexes.length - 1];
      if (next - first <= 1 || last - next <= 1) mountWindow(next);
    }

    function onScroll() {
      var scrollTop = frameWindow.pageYOffset || document.documentElement.scrollTop || 0;
      if (Math.abs(scrollTop - previousScrollTop) > 2) scrollDirection = scrollTop > previousScrollTop ? 1 : -1;
      previousScrollTop = scrollTop;
      if (scrollFrame) return;
      scrollFrame = frameWindow.requestAnimationFrame(function () {
        scrollFrame = 0;
        updateVisibleChunk();
      });
    }

    function scheduleBackground(center) {
      if (options.background === false) return;
      var token = ++generation;
      backgroundOrder = typeof options.chunkOrder === "function"
        ? options.chunkOrder(center, chunks.length, scrollDirection)
        : chunks.map(function (_, index) { return index; }).sort(function (a, b) {
            return Math.abs(a - center) - Math.abs(b - center);
          });
      backgroundPosition = 0;
      function step(deadline) {
        if (destroyed || token !== generation) return;
        var remaining = function () { return deadline && typeof deadline.timeRemaining === "function" ? deadline.timeRemaining() : 10; };
        function next() {
          if (destroyed || token !== generation || backgroundPosition >= backgroundOrder.length) return;
          var index = backgroundOrder[backgroundPosition++];
          prepare(index).then(function () {
            if (remaining() > 4) next();
            else schedule();
          }, schedule);
        }
        next();
      }
      function schedule() {
        if (destroyed || token !== generation || backgroundPosition >= backgroundOrder.length) return;
        if (typeof frameWindow.requestIdleCallback === "function") frameWindow.requestIdleCallback(step, { timeout: 250 });
        else setTimeout(function () { step(null); }, 25);
      }
      schedule();
    }

    function scrollToCell(cellId, alignTop) {
      var index = manifest.chunkByCellId && manifest.chunkByCellId[String(cellId)];
      if (index == null) return Promise.reject(new Error("Cell was not found: " + cellId));
      return mountWindow(index, true).then(function () {
        var cssApi = frameWindow.CSS;
        var escaped = cssApi && cssApi.escape
          ? cssApi.escape(String(cellId))
          : String(cellId).replace(/["\\]/g, "\\$&");
        var cell = stack.querySelector('section.cell[data-cell-id="' + escaped + '"]');
        if (!cell) throw new Error("Rendered cell was not found: " + cellId);
        var top = cell.getBoundingClientRect().top + (frameWindow.pageYOffset || 0) - (alignTop == null ? 12 : alignTop);
        frameWindow.scrollTo(0, Math.max(0, top));
        visibleIndex = index;
        scheduleBackground(index);
        return cell;
      });
    }

    frameWindow.addEventListener("scroll", onScroll, { passive: true });
    refreshSpacers();

    return {
      open: function (initialChunkIndex) {
        initialChunkIndex = Math.max(0, Math.min(chunks.length - 1, Number(initialChunkIndex) || 0));
        return mountWindow(initialChunkIndex, true).then(function () {
          scheduleBackground(initialChunkIndex);
          return initialChunkIndex;
        });
      },
      prepare: prepare,
      mountWindow: mountWindow,
      scrollToCell: scrollToCell,
      setDirection: function (direction) { scrollDirection = direction < 0 ? -1 : direction > 0 ? 1 : 0; },
      setMaxMounted: function (value) {
        maxMounted = Math.max(3, Number(value) || maxMounted);
        return Promise.resolve(maxMounted);
      },
      getVisibleChunk: function () { return visibleIndex; },
      getMountedIndexes: mountedIndexes,
      getPreparedIndexes: function () { return Array.from(prepared.keys()).sort(function (a, b) { return a - b; }); },
      startBackground: function () { options.background = true; scheduleBackground(visibleIndex); },
      pauseBackground: function () { options.background = false; generation += 1; },
      destroy: function () {
        destroyed = true;
        generation += 1;
        if (scrollFrame) frameWindow.cancelAnimationFrame(scrollFrame);
        frameWindow.removeEventListener("scroll", onScroll);
        mounted.clear();
        prepared.clear();
        preparing.clear();
      },
    };
  }

  return {
    createController: createController,
    sumHeights: sumHeights,
    nearestChunkIndex: nearestChunkIndex,
  };
});
