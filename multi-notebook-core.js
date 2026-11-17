(function (root, factory) {
  var api = typeof module === "object" && module.exports
    ? factory(require("./notebook-diff.js"))
    : factory(root.NotebookDiff);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MultiNotebookCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (NotebookDiff) {
  "use strict";

  function sourceText(cell) {
    if (!cell) return "";
    return Array.isArray(cell.source)
      ? cell.source.join("")
      : String(cell.source == null ? "" : cell.source);
  }

  function taskHeading(cell) {
    if (!cell || cell.cell_type !== "markdown") return null;
    var firstLine = sourceText(cell).split(/\r?\n/, 1)[0];
    var match = /^\s*(?:#{1,6}\s*)?(\d+(?:\.\d+)*)(?:\s*[.)])?\s+(.+?)\s*$/.exec(firstLine);
    if (!match) return null;
    return {
      number: match[1],
      title: match[1] + " " + match[2].replace(/[_*`]+/g, "").trim(),
    };
  }

  function splitTasks(baseNotebook) {
    var cells = (baseNotebook && baseNotebook.cells) || [];
    var starts = [];
    cells.forEach(function (cell, index) {
      var heading = taskHeading(cell);
      if (!heading) return;
      starts.push({
        id: "task-" + heading.number.replace(/\./g, "-") + "-" + index,
        number: heading.number,
        title: heading.title,
        startCell: index,
        headingCellId: cell.id == null ? null : String(cell.id),
      });
    });
    return starts.map(function (task, index) {
      return Object.assign({}, task, {
        index: index,
        endCell: index + 1 < starts.length ? starts[index + 1].startCell - 1 : cells.length - 1,
      });
    });
  }

  // Explicit rubric boundaries take precedence over heading-based demo splitting.
  function splitTasksByCellIds(baseNotebook, definitions) {
    var cells = (baseNotebook && baseNotebook.cells) || [];
    var indexById = Object.create(null);
    cells.forEach(function (cell, index) {
      if (cell && cell.id != null) indexById[String(cell.id)] = index;
    });
    var starts = (definitions || []).map(function (definition, index) {
      var cellId = String(definition.start_cell_id || definition.cell_id || "");
      var startCell = indexById[cellId];
      if (startCell == null) throw new Error("Task start cell was not found: " + cellId);
      var endBeforeCellId = definition.end_before_cell_id;
      var inclusiveEndCellId = definition.end_cell_id;
      var endBoundaryCell = null;
      if (endBeforeCellId != null) {
        endBoundaryCell = indexById[String(endBeforeCellId)];
        if (endBoundaryCell == null) {
          throw new Error("Task end boundary cell was not found: " + endBeforeCellId);
        }
      } else if (inclusiveEndCellId != null) {
        var inclusiveEndCell = indexById[String(inclusiveEndCellId)];
        if (inclusiveEndCell == null) {
          throw new Error("Task end cell was not found: " + inclusiveEndCellId);
        }
        endBoundaryCell = inclusiveEndCell + 1;
      }
      var heading = taskHeading(cells[startCell]);
      var rawTitle = sourceText(cells[startCell]).split(/\r?\n/, 1)[0]
        .replace(/^\s*#{1,6}\s*/, "")
        .replace(/[_*`]+/g, "")
        .trim();
      return {
        id: "task-cell-" + cellId,
        number: heading ? heading.number : String(index + 1),
        title: heading ? heading.title : (rawTitle || "Task " + (index + 1)),
        points: Number(definition.points),
        startCell: startCell,
        explicitEndBoundaryCell: endBoundaryCell,
        headingCellId: cellId,
      };
    });
    for (var i = 1; i < starts.length; i++) {
      if (starts[i].startCell <= starts[i - 1].startCell) {
        throw new Error("Task start cells must follow notebook order");
      }
    }
    return starts.map(function (task, index) {
      var nextStart = index + 1 < starts.length ? starts[index + 1].startCell : cells.length;
      var endBoundary = task.explicitEndBoundaryCell == null
        ? nextStart
        : task.explicitEndBoundaryCell;
      if (endBoundary <= task.startCell) {
        throw new Error("Task end boundary must follow its start: " + task.headingCellId);
      }
      if (endBoundary > nextStart) {
        throw new Error("Task ranges must not overlap: " + task.headingCellId);
      }
      var result = Object.assign({}, task, {
        index: index,
        endCell: endBoundary - 1,
        endBoundaryCell: endBoundary,
        endBoundaryCellId: endBoundary < cells.length && cells[endBoundary].id != null
          ? String(cells[endBoundary].id)
          : null,
      });
      delete result.explicitEndBoundaryCell;
      return result;
    });
  }

  function taskIndexByBaseCell(baseNotebook, tasks) {
    var count = ((baseNotebook && baseNotebook.cells) || []).length;
    var result = new Array(count).fill(-1);
    (tasks || []).forEach(function (task, taskIndex) {
      for (var i = task.startCell; i <= task.endCell && i < count; i++) result[i] = taskIndex;
    });
    return result;
  }

  function orderedContentAnchors(baseCells, submissionCells) {
    if (!NotebookDiff || typeof NotebookDiff.diffSequences !== "function" ||
        typeof NotebookDiff.sourceText !== "function") {
      throw new Error("NotebookDiff content alignment is required");
    }
    return NotebookDiff.diffSequences(baseCells, submissionCells, function (baseCell, submissionCell) {
      return ((baseCell && baseCell.cell_type) || "") ===
          ((submissionCell && submissionCell.cell_type) || "") &&
        NotebookDiff.sourceText(baseCell) === NotebookDiff.sourceText(submissionCell);
    }).filter(function (op) {
      return op.type === "equal";
    }).map(function (op) {
      return { baseIndex: op.ai, submissionIndex: op.bi };
    });
  }

  function mapSubmission(baseNotebook, submissionNotebook) {
    var baseCells = (baseNotebook && baseNotebook.cells) || [];
    var submissionCells = (submissionNotebook && submissionNotebook.cells) || [];
    var baseToSubmission = baseCells.map(function () { return []; });
    var submissionToBase = new Array(submissionCells.length).fill(-1);
    // Exact cell content provides stable landmarks even when every Jupyter
    // cell ID was regenerated or removed. Cells between landmarks are mapped
    // proportionally, preserving the original notebook order.
    var anchors = orderedContentAnchors(baseCells, submissionCells);
    var withEnd = anchors.concat([{ baseIndex: baseCells.length, submissionIndex: submissionCells.length }]);
    var previousBase = -1;
    var previousSubmission = -1;

    function assign(submissionIndex, baseIndex) {
      if (!(baseIndex >= 0 && baseIndex < baseCells.length)) return;
      submissionToBase[submissionIndex] = baseIndex;
      baseToSubmission[baseIndex].push(submissionIndex);
    }

    withEnd.forEach(function (anchor) {
      var baseStart = previousBase + 1;
      var submissionStart = previousSubmission + 1;
      var baseCount = anchor.baseIndex - baseStart;
      var submissionCount = anchor.submissionIndex - submissionStart;

      if (submissionCount > 0 && baseCount === 0) {
        var neighbor = previousBase >= 0 ? previousBase : anchor.baseIndex;
        for (var extra = 0; extra < submissionCount; extra++) {
          assign(submissionStart + extra, neighbor);
        }
      } else if (submissionCount > 0 && baseCount > 0) {
        for (var offset = 0; offset < submissionCount; offset++) {
          var relativeBase = Math.min(
            baseCount - 1,
            Math.floor((offset * baseCount) / submissionCount)
          );
          assign(submissionStart + offset, baseStart + relativeBase);
        }
      }

      if (anchor.baseIndex < baseCells.length && anchor.submissionIndex < submissionCells.length) {
        assign(anchor.submissionIndex, anchor.baseIndex);
      }
      previousBase = anchor.baseIndex;
      previousSubmission = anchor.submissionIndex;
    });

    return {
      anchors: anchors,
      baseToSubmission: baseToSubmission,
      submissionToBase: submissionToBase,
    };
  }

  function logicalMapForMergedNotebook(baseNotebook, submissionNotebook, mergedNotebook, tasks) {
    var mapping = mapSubmission(baseNotebook, submissionNotebook);
    var taskByBase = taskIndexByBaseCell(baseNotebook, tasks);
    var byMergedCellId = Object.create(null);
    var lastBaseIndex = 0;
    ((mergedNotebook && mergedNotebook.cells) || []).forEach(function (cell) {
      if (!cell || cell.id == null) return;
      var mergedId = String(cell.id);
      var meta = cell.metadata && cell.metadata.ipynb_to_html || {};
      var baseIndex = meta.base_cell_index;
      if (baseIndex == null && meta.head_cell_index != null) {
        baseIndex = mapping.submissionToBase[meta.head_cell_index];
      }
      if (baseIndex == null) baseIndex = lastBaseIndex;
      if (!(baseIndex >= 0)) baseIndex = 0;
      lastBaseIndex = baseIndex;
      byMergedCellId[mergedId] = {
        baseIndex: baseIndex,
        taskIndex: taskByBase[baseIndex] == null ? -1 : taskByBase[baseIndex],
      };
    });
    return {
      mapping: mapping,
      taskByBase: taskByBase,
      byMergedCellId: byMergedCellId,
    };
  }

  function approximateCellBytes(cell) {
    if (!cell) return 0;
    try { return JSON.stringify(cell).length; }
    catch (error) { return sourceText(cell).length; }
  }

  function estimatedCellHeight(cell, bytes) {
    var sourceLines = Math.max(1, sourceText(cell).split(/\r?\n/).length);
    var outputLines = 0;
    ((cell && cell.outputs) || []).forEach(function (output) {
      var value = output && (output.text != null
        ? output.text
        : output.traceback != null
          ? output.traceback
          : output.data && (output.data["text/plain"] || output.data["text/html"]));
      var text = Array.isArray(value) ? value.join("") : String(value == null ? "" : value);
      outputLines += Math.min(80, Math.max(1, text.split(/\r?\n/).length));
    });
    return Math.max(72, 48 + sourceLines * 20 + outputLines * 18 + Math.min(800, Math.floor((bytes || 0) / 4000)));
  }

  /**
   * Partition the already globally-merged notebook. Diffing must happen before
   * this function so alignment cannot change at chunk boundaries.
   */
  function buildChunkManifest(mergedNotebook, logical, options) {
    options = options || {};
    var targetBytes = Number(options.targetBytes) || 1024 * 1024;
    var maxCells = Number(options.maxCells) || 24;
    var cells = (mergedNotebook && mergedNotebook.cells) || [];
    var chunks = [];
    var current = null;

    function logicalInfo(cell) {
      if (!cell || cell.id == null || !logical || !logical.byMergedCellId) return null;
      return logical.byMergedCellId[String(cell.id)] || null;
    }

    function finish() {
      if (!current) return;
      current.endIndex = current.startIndex + current.cellCount;
      current.chunkId = "chunk-" + current.index + "-" + current.startIndex + "-" + current.endIndex;
      chunks.push(current);
      current = null;
    }

    cells.forEach(function (cell, cellIndex) {
      var info = logicalInfo(cell) || { baseIndex: cellIndex, taskIndex: -1 };
      var bytes = approximateCellBytes(cell);
      var taskChanged = current && current.taskIndex !== info.taskIndex;
      var overBudget = current && (
        current.cellCount >= maxCells ||
        (current.bytes >= targetBytes && current.cellCount > 0) ||
        (current.bytes + bytes > targetBytes * 1.5 && current.cellCount > 0)
      );
      if (taskChanged || overBudget) finish();
      if (!current) {
        current = {
          index: chunks.length,
          startIndex: cellIndex,
          cellCount: 0,
          bytes: 0,
          estimatedHeight: 0,
          measuredHeight: null,
          firstCellId: cell && cell.id != null ? String(cell.id) : String(cellIndex),
          lastCellId: null,
          logicalStart: info.baseIndex,
          logicalEnd: info.baseIndex,
          taskIndex: info.taskIndex,
        };
      }
      current.cellCount += 1;
      current.bytes += bytes;
      current.estimatedHeight += estimatedCellHeight(cell, bytes);
      current.lastCellId = cell && cell.id != null ? String(cell.id) : String(cellIndex);
      current.logicalEnd = info.baseIndex;
    });
    finish();

    var chunkByCellId = Object.create(null);
    var chunkByLogicalIndex = Object.create(null);
    var cellIdByLogicalIndex = Object.create(null);
    var logicalByCellId = Object.create(null);
    chunks.forEach(function (chunk) {
      for (var i = chunk.startIndex; i < chunk.endIndex; i++) {
        var cell = cells[i];
        if (cell && cell.id != null) {
          var id = String(cell.id);
          chunkByCellId[id] = chunk.index;
          var info = logicalInfo(cell);
          if (info) {
            logicalByCellId[id] = { baseIndex: info.baseIndex, taskIndex: info.taskIndex };
            if (cellIdByLogicalIndex[info.baseIndex] == null) cellIdByLogicalIndex[info.baseIndex] = id;
          }
        }
      }
      for (var logicalIndex = chunk.logicalStart; logicalIndex <= chunk.logicalEnd; logicalIndex++) {
        if (chunkByLogicalIndex[logicalIndex] == null) chunkByLogicalIndex[logicalIndex] = chunk.index;
      }
    });
    return {
      version: 1,
      totalCells: cells.length,
      totalBytes: chunks.reduce(function (sum, chunk) { return sum + chunk.bytes; }, 0),
      estimatedHeight: chunks.reduce(function (sum, chunk) { return sum + chunk.estimatedHeight; }, 0),
      chunks: chunks,
      chunkByCellId: chunkByCellId,
      chunkByLogicalIndex: chunkByLogicalIndex,
      cellIdByLogicalIndex: cellIdByLogicalIndex,
      logicalByCellId: logicalByCellId,
    };
  }

  function chunksByDistance(centerIndex, chunkCount, direction) {
    if (!(chunkCount > 0)) return [];
    centerIndex = Math.max(0, Math.min(chunkCount - 1, Number(centerIndex) || 0));
    direction = direction < 0 ? -1 : direction > 0 ? 1 : 0;
    var result = [centerIndex];
    for (var distance = 1; result.length < chunkCount; distance++) {
      var first = direction < 0 ? centerIndex - distance : centerIndex + distance;
      var second = direction < 0 ? centerIndex + distance : centerIndex - distance;
      if (direction === 0) {
        first = centerIndex - distance;
        second = centerIndex + distance;
      }
      if (first >= 0 && first < chunkCount) result.push(first);
      if (second >= 0 && second < chunkCount) result.push(second);
    }
    return result;
  }

  function warmNotebookIndexes(activeIndex, notebookCount, radius) {
    radius = radius == null ? 2 : Math.max(0, Number(radius) || 0);
    var result = [];
    for (var distance = 0; distance <= radius; distance++) {
      if (distance === 0) {
        if (activeIndex >= 0 && activeIndex < notebookCount) result.push(activeIndex);
        continue;
      }
      var previous = activeIndex - distance;
      var next = activeIndex + distance;
      if (previous >= 0) result.push(previous);
      if (next < notebookCount) result.push(next);
    }
    return result;
  }

  return {
    sourceText: sourceText,
    taskHeading: taskHeading,
    splitTasks: splitTasks,
    splitTasksByCellIds: splitTasksByCellIds,
    taskIndexByBaseCell: taskIndexByBaseCell,
    orderedContentAnchors: orderedContentAnchors,
    mapSubmission: mapSubmission,
    logicalMapForMergedNotebook: logicalMapForMergedNotebook,
    approximateCellBytes: approximateCellBytes,
    buildChunkManifest: buildChunkManifest,
    chunksByDistance: chunksByDistance,
    warmNotebookIndexes: warmNotebookIndexes,
  };
});
