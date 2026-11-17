(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MultiNotebookCache = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var DEFAULT_VERSION = "decoded-neighbors-6";

  function fileIdentity(file) {
    if (!file) return "missing";
    return [
      String(file.name || "notebook.ipynb"),
      Number(file.size) || 0,
      Number(file.lastModified) || 0,
    ].join(":");
  }

  function cacheKey(parts) {
    return (parts || []).map(function (part) {
      return encodeURIComponent(String(part == null ? "" : part));
    }).join("|");
  }

  function valueBytes(value) {
    if (value && typeof value === "object" && Number(value.cacheBytes) > 0) {
      return Number(value.cacheBytes);
    }
    if (value && typeof value === "object" && typeof value.html === "string") {
      var payloadBytes = 0;
      try { payloadBytes = JSON.stringify(value.heavyOutputs || []).length * 2; }
      catch (error) { payloadBytes = 0; }
      return value.html.length * 2 + payloadBytes + (Number(value.totalCells) || 0) * 240;
    }
    try { return JSON.stringify(value).length * 2; }
    catch (error) { return 0; }
  }

  function createMemoryStore(maxBytes) {
    var entries = new Map();
    var totalBytes = 0;
    maxBytes = Number(maxBytes) || 64 * 1024 * 1024;

    function touch(key, entry) {
      entries.delete(key);
      entry.accessedAt = Date.now();
      entries.set(key, entry);
    }

    function trim() {
      while (totalBytes > maxBytes && entries.size) {
        var oldestKey = entries.keys().next().value;
        var oldest = entries.get(oldestKey);
        entries.delete(oldestKey);
        totalBytes -= oldest.bytes;
      }
    }

    return {
      get: function (key) {
        var entry = entries.get(key);
        if (!entry) return Promise.resolve(null);
        touch(key, entry);
        return Promise.resolve(entry.value);
      },
      put: function (key, value) {
        var previous = entries.get(key);
        if (previous) totalBytes -= previous.bytes;
        var entry = { value: value, bytes: valueBytes(value), accessedAt: Date.now() };
        entries.set(key, entry);
        totalBytes += entry.bytes;
        trim();
        return Promise.resolve(value);
      },
      delete: function (key) {
        var previous = entries.get(key);
        if (previous) totalBytes -= previous.bytes;
        entries.delete(key);
        return Promise.resolve();
      },
      deletePrefix: function (prefix) {
        Array.from(entries.keys()).forEach(function (key) {
          if (String(key).indexOf(prefix) !== 0) return;
          var entry = entries.get(key);
          totalBytes -= entry.bytes;
          entries.delete(key);
        });
        return Promise.resolve();
      },
      stats: function () {
        return { entries: entries.size, bytes: totalBytes, maxBytes: maxBytes };
      },
    };
  }

  function openDatabase(name, version) {
    if (typeof indexedDB === "undefined") return Promise.resolve(null);
    return new Promise(function (resolve) {
      var request;
      try { request = indexedDB.open(name, 2); }
      catch (error) { resolve(null); return; }
      request.onupgradeneeded = function () {
        var database = request.result;
        if (!database.objectStoreNames.contains("entries")) {
          var store = database.createObjectStore("entries", { keyPath: "key" });
          store.createIndex("accessedAt", "accessedAt");
        }
        if (!database.objectStoreNames.contains("metadata")) {
          database.createObjectStore("metadata", { keyPath: "key" });
        }
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { resolve(null); };
      request.onblocked = function () { resolve(null); };
    });
  }

  function create(options) {
    options = options || {};
    var version = String(options.version || DEFAULT_VERSION);
    var namespace = String(options.namespace || "multi-notebook-cache");
    var memory = createMemoryStore(options.maxMemoryBytes);
    var maxPersistentBytes = Number(options.maxPersistentBytes) || 768 * 1024 * 1024;
    var databasePromise = options.persistent === false
      ? Promise.resolve(null)
      : openDatabase(namespace + "::" + version, version);

    function transaction(mode, action, storeName) {
      return databasePromise.then(function (database) {
        if (!database) return null;
        return new Promise(function (resolve) {
          var tx;
          storeName = storeName || "entries";
          try { tx = database.transaction(storeName, mode); }
          catch (error) { resolve(null); return; }
          var store = tx.objectStore(storeName);
          var request;
          try { request = action(store); }
          catch (error) { resolve(null); return; }
          if (!request) { tx.oncomplete = function () { resolve(true); }; }
          else {
            request.onsuccess = function () { resolve(request.result == null ? null : request.result); };
            request.onerror = function () { resolve(null); };
          }
          tx.onerror = function () { resolve(null); };
          tx.onabort = function () { resolve(null); };
        });
      });
    }

    function trimPersistent() {
      return databasePromise.then(function (database) {
        if (!database) return null;
        return new Promise(function (resolve) {
          var tx;
          try { tx = database.transaction(["entries", "metadata"], "readwrite"); }
          catch (error) { resolve(null); return; }
          var store = tx.objectStore("entries");
          var metadata = tx.objectStore("metadata");
          var request = metadata.getAll();
          request.onsuccess = function () {
            var entries = request.result || [];
            var total = entries.reduce(function (sum, entry) { return sum + (Number(entry.bytes) || 0); }, 0);
            entries.sort(function (a, b) { return (Number(a.accessedAt) || 0) - (Number(b.accessedAt) || 0); });
            for (var i = 0; total > maxPersistentBytes && i < entries.length; i++) {
              total -= Number(entries[i].bytes) || 0;
              store.delete(entries[i].key);
              metadata.delete(entries[i].key);
            }
          };
          request.onerror = function () { resolve(null); };
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(null); };
          tx.onabort = function () { resolve(null); };
        });
      });
    }

    function deletePersistentPrefix(prefix) {
      return databasePromise.then(function (database) {
        if (!database) return null;
        return new Promise(function (resolve) {
          var tx;
          try { tx = database.transaction(["entries", "metadata"], "readwrite"); }
          catch (error) { resolve(null); return; }
          var entries = tx.objectStore("entries");
          var metadata = tx.objectStore("metadata");
          var request = metadata.openCursor();
          request.onsuccess = function () {
            var cursor = request.result;
            if (!cursor) return;
            if (String(cursor.key).indexOf(prefix) === 0) {
              entries.delete(cursor.key);
              cursor.delete();
            }
            cursor.continue();
          };
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(null); };
          tx.onabort = function () { resolve(null); };
        });
      });
    }

    return {
      version: version,
      fileIdentity: fileIdentity,
      key: cacheKey,
      get: function (key) {
        return memory.get(key).then(function (value) {
          if (value != null) return value;
          return transaction("readonly", function (store) { return store.get(key); }).then(function (entry) {
            if (!entry || entry.version !== version) return null;
            return memory.put(key, entry.value).then(function () {
              return transaction("readwrite", function (store) {
                return store.put({ key: key, bytes: entry.bytes || valueBytes(entry.value), accessedAt: Date.now() });
              }, "metadata");
            }).then(function () { return entry.value; });
          });
        });
      },
      put: function (key, value, meta) {
        return memory.put(key, value).then(function () {
          return transaction("readwrite", function (store) {
            return store.put({
              key: key,
              value: value,
              meta: meta || {},
              version: version,
              bytes: valueBytes(value),
              accessedAt: Date.now(),
            });
          }).then(function () {
            return transaction("readwrite", function (store) {
              return store.put({ key: key, bytes: valueBytes(value), accessedAt: Date.now() });
            }, "metadata");
          }).then(function () { return trimPersistent(); }).then(function () { return value; });
        });
      },
      delete: function (key) {
        return memory.delete(key).then(function () {
          return Promise.all([
            transaction("readwrite", function (store) { return store.delete(key); }),
            transaction("readwrite", function (store) { return store.delete(key); }, "metadata"),
          ]);
        });
      },
      deletePrefix: function (prefix) {
        return memory.deletePrefix(prefix).then(function () {
          return deletePersistentPrefix(prefix);
        });
      },
      stats: function () {
        var stats = memory.stats();
        stats.maxPersistentBytes = maxPersistentBytes;
        return stats;
      },
    };
  }

  return {
    VERSION: DEFAULT_VERSION,
    create: create,
    createMemoryStore: createMemoryStore,
    fileIdentity: fileIdentity,
    cacheKey: cacheKey,
  };
});
