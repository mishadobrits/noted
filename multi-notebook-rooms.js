(function () {
  "use strict";

  var Grader = window.MultiNotebookGrader;
  var path = window.location.pathname.replace(/\/+$/, "") || "/";
  var roomMatch = /^\/rooms\/([0-9a-f-]{36})$/i.exec(path);
  var isRoomsLanding = path === "/rooms";
  if (!Grader || (!roomMatch && !isRoomsLanding)) return;

  document.body.classList.add("room-mode");
  var panel = document.getElementById("room-panel");
  var fileGrid = document.querySelector(".file-grid");
  var openButton = document.getElementById("open-selected");
  var settingsButton = document.getElementById("btn-settings");
  var taskBox = document.getElementById("task-file-box");
  var notesBox = document.getElementById("notes-file-box");
  var gradesBox = document.getElementById("grades-file-box");
  var conflict = document.getElementById("room-conflict-warning");
  var changeFiles = document.getElementById("change-files");
  var studentNames = new WeakMap();
  var roomId = roomMatch && roomMatch[1].toLowerCase();
  var adminKey = roomId ? "multi-notebook-room-admin::" + roomId : "";
  var invitationKey = roomId ? "multi-notebook-room-invitation::" + roomId : "";

  function fragmentParameters(hash) {
    var value = String(hash || "").replace(/^#\??/, "");
    return value.indexOf("=") >= 0 ? new URLSearchParams(value) : null;
  }

  function roomLinkParameters(search, hash) {
    var query = new URLSearchParams(String(search || "").replace(/^\?/, ""));
    var fragment = fragmentParameters(hash);
    var name = query.get("name") || "";
    var invitation = query.get("invitation") || "";
    if (fragment) {
      if (fragment.has("name")) name = fragment.get("name") || "";
      if (fragment.has("invitation")) invitation = fragment.get("invitation") || "";
    }
    return { name: name.trim(), invitation: invitation.trim() };
  }

  function removeInvitationFromAddress() {
    var current = new URL(window.location.href);
    var changed = current.searchParams.has("invitation");
    current.searchParams.delete("invitation");
    var fragment = fragmentParameters(current.hash);
    if (fragment && fragment.has("invitation")) {
      changed = true;
      fragment.delete("invitation");
      current.hash = fragment.toString() ? "#" + fragment.toString() : "";
    }
    if (changed) {
      window.history.replaceState(window.history.state, "", current.pathname + current.search + current.hash);
    }
  }

  var linkedAccess = roomId
    ? roomLinkParameters(window.location.search, window.location.hash)
    : { name: "", invitation: "" };
  if (roomId && linkedAccess.invitation) {
    sessionStorage.setItem(invitationKey, linkedAccess.invitation);
    removeInvitationFromAddress();
  }

  function finishRoomBoot() {
    document.documentElement.classList.remove("room-booting");
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character];
    });
  }

  async function api(endpoint, options) {
    var response = await fetch(endpoint, Object.assign({
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
    }, options || {}));
    var value = null;
    try { value = await response.json(); }
    catch (error) { value = { message: "The server returned an unreadable response." }; }
    if (!response.ok) {
      var apiError = new Error(value && value.message || "The request failed.");
      apiError.status = response.status;
      apiError.code = value && value.error;
      apiError.current = value && value.current;
      throw apiError;
    }
    return value;
  }

  function authorization(token) {
    return { "Content-Type": "application/json", "Authorization": "Bearer " + token };
  }

  function secretBlock(label, value, detail) {
    return '<div class="room-secret"><strong>' + escapeHtml(label) + '</strong><br>' +
      '<code>' + escapeHtml(value) + '</code>' + (detail ? '<br><span>' + escapeHtml(detail) + '</span>' : "") + '</div>';
  }

  function invitationBlock(invitation) {
    if (invitation) {
      return secretBlock(
        "Room invitation — copy and store it now", invitation,
        "Share it only with graders. They also need the exact complete set of notebooks."
      );
    }
    return '<div class="room-secret room-secret-pending"><strong>Room invitation</strong><br>' +
      '<span>Created after you finalize the room. It will appear here, directly beneath the administrator credential.</span></div>';
  }

  function credentialPair(adminToken, invitation) {
    return '<div class="room-credential-pair" id="room-credential-pair">' +
      '<div class="room-admin-secret">' + secretBlock(
        "One-time room administrator credential — copy and store it now", adminToken,
        "It cannot be recovered from the server."
      ) + '</div>' +
      '<div class="room-invitation-secret" id="room-invitation-secret">' + invitationBlock(invitation) + '</div>' +
      '</div>';
  }

  function fileStem(file) {
    return String(file && file.name || "Student").replace(/\.ipynb$/i, "").replace(/[._-]+/g, " ").trim();
  }

  function adapterStudentName(file) {
    if (!studentNames.has(file)) studentNames.set(file, fileStem(file));
    return studentNames.get(file);
  }

  function setBoxesForSetup(setup) {
    taskBox.hidden = !setup;
    notesBox.hidden = !setup;
    gradesBox.hidden = !setup;
    openButton.textContent = setup ? "Create and open grading room" : "Verify notebooks and open room";
  }

  async function rawBytes(file) {
    return new Uint8Array(await file.arrayBuffer());
  }

  function bytesToBase64(bytes) {
    var binary = "";
    for (var offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode.apply(null, bytes.subarray(offset, Math.min(bytes.length, offset + 0x8000)));
    }
    return btoa(binary);
  }

  async function sha256(bytes) {
    var digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest)).map(function (value) {
      return value.toString(16).padStart(2, "0");
    }).join("");
  }

  function cellHash(value) {
    var result = 0x811c9dc5;
    value = String(value == null ? "" : value);
    for (var index = 0; index < value.length; index += 1) {
      result ^= value.charCodeAt(index);
      result = Math.imul(result, 0x01000193);
    }
    return ("00000000" + (result >>> 0).toString(16)).slice(-8);
  }

  function ensureCellIds(notebook) {
    var cells = notebook && notebook.cells;
    if (!Array.isArray(cells)) throw new Error("A selected file is not a notebook.");
    var reserved = Object.create(null);
    var seen = Object.create(null);
    cells.forEach(function (cell) {
      var existing = cell && typeof cell.id === "string" ? cell.id.trim() : "";
      if (existing) reserved[existing] = true;
    });
    cells.forEach(function (cell, index) {
      var id = cell && typeof cell.id === "string" ? cell.id.trim() : "";
      if (!id || seen[id]) {
        var source = Array.isArray(cell && cell.source) ? cell.source.join("") : String(cell && cell.source || "");
        var salt = 0;
        do {
          id = cellHash(String(cell && cell.cell_type || "") + "\0" + source + "\0" + index + "\0" + salt++);
        } while (seen[id] || reserved[id]);
        cell.id = id;
      }
      seen[id] = true;
    });
    return notebook;
  }

  function canonical(value) {
    if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
    if (value && typeof value === "object") {
      return "{" + Object.keys(value).sort().map(function (key) {
        return JSON.stringify(key) + ":" + canonical(value[key]);
      }).join(",") + "}";
    }
    return JSON.stringify(value);
  }

  function RoomAdapter(id) {
    this.roomId = id;
    this.workspace = null;
    this.handles = [];
    this.noteTimers = Object.create(null);
    this.pendingNotes = Object.create(null);
    this.gradeTimer = 0;
    this.pendingGrades = null;
    this.pollTimer = 0;
    this.busy = 0;
    this.deferred = false;
    this.adminSetup = false;
    this.viewpointKey = null;
  }

  RoomAdapter.prototype.studentName = adapterStudentName;
  RoomAdapter.prototype.setStudentName = function (file, value) { studentNames.set(file, value); };

  RoomAdapter.prototype.warn = function (message) {
    var self = this;
    conflict.innerHTML = '<strong>Synchronization needs attention.</strong> ' + escapeHtml(message) +
      '<button type="button">Reload server version</button>';
    conflict.hidden = false;
    conflict.querySelector("button").addEventListener("click", function () {
      self.refresh(true).then(function () { conflict.hidden = true; }).catch(function (error) {
        conflict.firstChild.textContent = error.message;
      });
    }, { once: true });
  };

  RoomAdapter.prototype.apply = function (workspace, force) {
    var self = this;
    this.workspace = workspace;
    var result = Grader.applyRoomWorkspace(workspace, force);
    this.deferred = !!(result && result.deferred);
    if (result && result.deferred) {
      this.warn("Another grader changed a note while this note editor is open. Close it, then reload the server version or save your edit to resolve the conflict.");
    }
    var viewpoint = workspace && workspace.viewpoint;
    var viewpointKey = viewpoint ? canonical(viewpoint) : null;
    if (viewpointKey !== this.viewpointKey) {
      this.viewpointKey = viewpointKey;
      if (viewpoint && typeof Grader.openRoomViewpoint === "function") {
        Grader.openRoomViewpoint(viewpoint).catch(function (error) {
          self.warn("The shared grader viewpoint could not be opened: " + error.message);
        });
      }
    }
  };

  RoomAdapter.prototype.refresh = async function (force) {
    if (!this.workspace || force) {
      this.apply(await api("/api/v1/rooms/" + this.roomId + "/workspace"), !!force);
      return;
    }
    var sequence = this.workspace.room && this.workspace.room.sequence || 0;
    var changes = await api("/api/v1/rooms/" + this.roomId + "/changes?after=" + sequence);
    if (changes.sequence !== sequence) {
      this.apply(await api("/api/v1/rooms/" + this.roomId + "/workspace"), false);
    }
  };

  RoomAdapter.prototype.start = function (workspace, handles) {
    var self = this;
    this.handles = handles.slice();
    this.apply(workspace, true);
    clearInterval(this.pollTimer);
    this.pollTimer = setInterval(function () {
      if (self.busy) return;
      var update = self.deferred
        ? api("/api/v1/rooms/" + self.roomId + "/workspace").then(function (latest) { self.apply(latest, false); })
        : self.refresh(false);
      update.catch(function (error) { self.warn(error.message); });
    }, 3000);
  };

  RoomAdapter.prototype.syncNotes = function (studentIndex, notes) {
    var self = this;
    var handle = this.handles[studentIndex];
    if (!handle || !this.workspace) return;
    this.pendingNotes[handle] = notes;
    clearTimeout(this.noteTimers[handle]);
    this.noteTimers[handle] = setTimeout(function () { self.flushNotes(handle); }, 80);
  };

  RoomAdapter.prototype.flushNotes = async function (handle) {
    var desired = this.pendingNotes[handle];
    delete this.pendingNotes[handle];
    if (!desired || !this.workspace) return;
    var current = (this.workspace.notes || []).filter(function (item) { return item.submission_handle === handle; });
    var currentById = Object.create(null);
    current.forEach(function (item) { currentById[item.id] = item; });
    var desiredById = Object.create(null);
    desired.forEach(function (note) { if (note.runtime_note_id) desiredById[note.runtime_note_id] = note; });
    var operations = [];
    var base = "/api/v1/rooms/" + this.roomId + "/submissions/" + encodeURIComponent(handle) + "/notes/";
    Object.keys(desiredById).forEach(function (id) {
      var existing = currentById[id];
      if (existing && canonical(existing.note) === canonical(desiredById[id])) return;
      operations.push(api(base + encodeURIComponent(id), {
        method: "PUT",
        headers: Object.assign({ "Content-Type": "application/json" }, existing
          ? { "If-Match": '"' + existing.version + '"' }
          : { "If-None-Match": "*" }),
        body: JSON.stringify({ note: desiredById[id] }),
      }));
    });
    Object.keys(currentById).forEach(function (id) {
      if (desiredById[id]) return;
      operations.push(api(base + encodeURIComponent(id), {
        method: "DELETE", headers: { "If-Match": '"' + currentById[id].version + '"' },
      }));
    });
    if (!operations.length) return;
    this.busy += 1;
    try {
      await Promise.all(operations);
      await this.refresh(true);
    } catch (error) {
      this.warn(error.status === 409
        ? "This note was changed by another grader before your change reached the server."
        : error.message);
    } finally { this.busy -= 1; }
  };

  RoomAdapter.prototype.syncGrades = function (snapshot) {
    var self = this;
    this.pendingGrades = snapshot;
    clearTimeout(this.gradeTimer);
    this.gradeTimer = setTimeout(function () { self.flushGrades(); }, 80);
  };

  RoomAdapter.prototype.flushGrades = async function () {
    var desired = this.pendingGrades;
    this.pendingGrades = null;
    if (!desired || !this.workspace) return;
    var currentTasks = Object.create(null);
    var currentWhole = Object.create(null);
    (this.workspace.task_grades || []).forEach(function (item) {
      currentTasks[item.submission_handle + "::" + item.task_id] = item;
    });
    (this.workspace.notebook_grades || []).forEach(function (item) { currentWhole[item.submission_handle] = item; });
    var desiredTasks = Object.create(null);
    var desiredWhole = Object.create(null);
    (desired.task_grades || []).forEach(function (item) { desiredTasks[item.submission_handle + "::" + item.task_id] = item; });
    (desired.notebook_grades || []).forEach(function (item) { desiredWhole[item.submission_handle] = item; });
    var operations = [];
    var roomBase = "/api/v1/rooms/" + this.roomId + "/submissions/";
    Object.keys(desiredWhole).forEach(function (handle) {
      var wanted = desiredWhole[handle];
      var existing = currentWhole[handle];
      if (existing && canonical(existing.grade) === canonical(wanted.grade)) return;
      operations.push(api(roomBase + encodeURIComponent(handle) + "/notebook-grade", {
        method: "PUT",
        headers: Object.assign({ "Content-Type": "application/json" }, existing
          ? { "If-Match": '"' + existing.version + '"' }
          : { "If-None-Match": "*" }),
        body: JSON.stringify(Object.assign({ replace_task_grades: true }, wanted.grade)),
      }));
    });
    Object.keys(desiredTasks).forEach(function (key) {
      var wanted = desiredTasks[key];
      var existing = currentTasks[key];
      if (existing && canonical(existing.grade) === canonical(wanted.grade)) return;
      operations.push(api(roomBase + encodeURIComponent(wanted.submission_handle) + "/task-grades/" + encodeURIComponent(wanted.task_id), {
        method: "PUT",
        headers: Object.assign({ "Content-Type": "application/json" }, existing
          ? { "If-Match": '"' + existing.version + '"' }
          : { "If-None-Match": "*" }),
        body: JSON.stringify(Object.assign({ replace_notebook_grade: true }, wanted.grade)),
      }));
    });
    Object.keys(currentTasks).forEach(function (key) {
      if (desiredTasks[key] || desiredWhole[currentTasks[key].submission_handle]) return;
      var item = currentTasks[key];
      operations.push(api(roomBase + encodeURIComponent(item.submission_handle) + "/task-grades/" + encodeURIComponent(item.task_id), {
        method: "DELETE", headers: { "If-Match": '"' + item.version + '"' },
      }));
    });
    Object.keys(currentWhole).forEach(function (handle) {
      if (desiredWhole[handle] || Object.keys(desiredTasks).some(function (key) {
        return desiredTasks[key].submission_handle === handle;
      })) return;
      operations.push(api(roomBase + encodeURIComponent(handle) + "/notebook-grade", {
        method: "DELETE", headers: { "If-Match": '"' + currentWhole[handle].version + '"' },
      }));
    });
    if (!operations.length) return;
    this.busy += 1;
    try {
      await Promise.all(operations);
      await this.refresh(true);
    } catch (error) {
      this.warn(error.status === 409
        ? "A grade changed on the server before your change arrived. The authoritative server value is available to reload."
        : error.message);
    } finally { this.busy -= 1; }
  };

  if (isRoomsLanding) {
    document.body.classList.add("room-landing");
    panel.hidden = false;
    panel.innerHTML = '<h2>Create a grading room</h2>' +
      '<p>Rooms are persistent. You will receive a one-time administrator credential after creation; the room invitation will appear directly beneath it after finalization.</p>' +
      '<div class="room-fields"><label>Room name<input id="new-room-name" maxlength="200" autocomplete="off"></label></div>' +
      '<div class="loader-actions"><button type="button" class="primary" id="create-room">Create room</button>' +
      '<a href="/rooms/admin">Deployment administration</a></div><div id="create-room-result"></div>';
    fileGrid.hidden = true;
    openButton.hidden = true;
    settingsButton.hidden = true;
    document.getElementById("create-room").addEventListener("click", async function () {
      var button = this;
      var result = document.getElementById("create-room-result");
      button.disabled = true;
      try {
        var created = await api("/api/v1/rooms", {
          method: "POST", body: JSON.stringify({ name: document.getElementById("new-room-name").value }),
        });
        sessionStorage.setItem("multi-notebook-room-admin::" + created.id, created.admin_token);
        result.innerHTML = credentialPair(created.admin_token, "") +
          '<div class="loader-actions"><a class="file-picker-button" href="/rooms/' + created.id + '?setup=1">Continue to room setup</a></div>';
      } catch (error) { result.textContent = error.message; }
      finally { button.disabled = false; }
    });
    finishRoomBoot();
    return;
  }

  var adapter = new RoomAdapter(roomId);
  window.MultiNotebookRoom = adapter;
  Grader.setRoomAdapter(adapter);
  panel.hidden = false;
  if (changeFiles) changeFiles.hidden = true;

  function renderRoomPanel(setup, manifest) {
    adapter.adminSetup = setup;
    setBoxesForSetup(setup);
    var storedInvitation = sessionStorage.getItem(invitationKey) || "";
    var storedAdminToken = sessionStorage.getItem(adminKey) || "";
    var roomName = manifest && manifest.room && manifest.room.name || "Grading room";
    panel.innerHTML = '<h2>' + escapeHtml(roomName) + '</h2>' +
      (setup
        ? '<p>Select the exact base and student notebooks, enter each student name, and choose the task ranges. Finalizing freezes this manifest.</p>'
        : '<p>Select every notebook in this room. The files are verified locally by their exact SHA-256 hashes before grading opens.</p>') +
      '<div class="room-fields"><label>Your display name<input id="room-actor" maxlength="200" autocomplete="name"></label>' +
      (setup ? "" : '<label>Room invitation<input id="room-invitation" type="password" autocomplete="off" value="' + escapeHtml(storedInvitation) + '"></label>') +
      '</div>' +
      (storedAdminToken
        ? credentialPair(storedAdminToken, storedInvitation) +
          '<div class="loader-actions"><a href="/rooms/admin?room=' + roomId + '">Open private room administration</a></div>'
        : "");
    var remembered = localStorage.getItem("multi-notebook-room-actor") || "";
    document.getElementById("room-actor").value = linkedAccess.name || remembered;
    document.querySelector("h1").textContent = setup ? "Configure multi-notebook grading room" : "Open multi-notebook grading room";
    Grader.setRoomAdapter(adapter);
    finishRoomBoot();
  }

  async function roomFiles() {
    var selected = Grader.selectedFiles();
    if (!selected.base || !selected.students.length) throw new Error("Choose one base notebook and at least one student notebook.");
    var files = [selected.base].concat(selected.students);
    // The setup page must retain every byte for the admin manifest.  A
    // finalized-room browser only needs hashes for access verification and
    // the base notebook immediately; student notebooks are intentionally left
    // as File objects so the grader can parse one column at a time.  Reading
    // and JSON-parsing all large submissions in Promise.all used to duplicate
    // tens of megabytes per notebook and could kill Chromium's renderer.
    var retainContent = !!adapter.adminSetup;
    var records = [];
    for (var index = 0; index < files.length; index += 1) {
      var file = files[index];
      var bytes = await rawBytes(file);
      var record = {
        clientId: crypto.randomUUID(), file: file,
        bytes: retainContent ? bytes : null,
        notebook: null,
        sha256: await sha256(bytes),
      };
      if (retainContent || index === 0) {
        record.notebook = ensureCellIds(JSON.parse(new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, "")));
      }
      records.push(record);
      // Do not keep a second raw ArrayBuffer alive in the finalized-room
      // path. The File remains available for lazy parsing by the grader.
      bytes = null;
    }
    return { selected: selected, records: records };
  }

  async function enterRoom(invitation, actor, prepared) {
    var access = await api("/api/v1/rooms/" + roomId + "/access", {
      method: "POST", headers: authorization(invitation),
      body: JSON.stringify({
        actor: actor, session_type: "browser",
        notebooks: prepared.records.map(function (record) {
          return { client_id: record.clientId, name: record.file.name, sha256: record.sha256 };
        }),
      }),
    });
    var byClient = Object.create(null);
    prepared.records.forEach(function (record) { byClient[record.clientId] = record; });
    var baseRecord = null;
    var submissions = [];
    var handles = [];
    access.mappings.forEach(function (mapping) {
      var record = byClient[mapping.client_id];
      if (mapping.role === "base") baseRecord = record;
      else {
        var setupIndex = prepared.selected.students.indexOf(record.file);
        var displayName = adapter.adminSetup && setupIndex >= 0 ? adapterStudentName(record.file) : record.file.name;
        submissions.push({
          name: displayName, file: record.file, notebook: record.notebook,
          notes: [], roomHandle: mapping.submission_handle,
        });
        handles.push(mapping.submission_handle);
      }
    });
    if (!baseRecord) throw new Error("The verified notebook set has no base notebook.");
    var workspace = await api("/api/v1/rooms/" + roomId + "/workspace");
    adapter.workspace = workspace;
    adapter.handles = handles.slice();
    await Grader.openNotebooks(
      baseRecord.notebook, baseRecord.file.name, submissions, access.tasks,
      Grader.cacheIdentity(baseRecord.file)
    );
    adapter.start(workspace, handles);
    sessionStorage.setItem(invitationKey, invitation);
    Grader.showToast("Room connected. Changes are synchronized every three seconds.");
  }

  async function configureAndEnter(actor) {
    var prepared = await roomFiles();
    var selected = prepared.selected;
    if (!selected.tasks) throw new Error("Choose a task ranges JSON file.");
    var tasks = await Grader.readFile(selected.tasks);
    var notesByStudent = Grader.pairNotesByName(selected.students, selected.notes);
    var notes = await Promise.all(notesByStudent.map(function (file) {
      return file ? Grader.readFile(file).then(function (value) {
        return Grader.notesFromLoadedFile(value, file.name);
      }) : [];
    }));
    var gradesData = selected.grades ? await Grader.readFile(selected.grades) : null;
    var taskGradeRecords = gradesData && (gradesData.taskGrades === undefined ? gradesData.grades : gradesData.taskGrades) || [];
    var notebookGradeRecords = gradesData && (gradesData.notebookGrades === undefined ? [] : gradesData.notebookGrades) || [];
    if (!Array.isArray(taskGradeRecords) || !Array.isArray(notebookGradeRecords)) {
      throw new Error("The grades file must contain taskGrades and notebookGrades arrays.");
    }
    var baseRecord = prepared.records[0];
    var studentRecords = prepared.records.slice(1);
    taskGradeRecords.concat(notebookGradeRecords).forEach(function (grade) {
      var known = studentRecords.some(function (record) {
        return grade && (grade.student === record.file.name || grade.student === adapterStudentName(record.file).trim());
      });
      if (!known) throw new Error("The grades file references an unknown student notebook.");
    });
    var adminToken = sessionStorage.getItem(adminKey);
    if (!adminToken) throw new Error("This browser tab does not have the room administrator credential.");
    await api("/api/v1/rooms/" + roomId + "/admin/manifest", {
      method: "PUT", headers: authorization(adminToken),
      body: JSON.stringify({
        actor: actor,
        base: { notebook_name: baseRecord.file.name, content_base64: bytesToBase64(baseRecord.bytes) },
        students: studentRecords.map(function (record, index) {
          var studentName = adapterStudentName(record.file).trim();
          if (!studentName) throw new Error("Enter a name for every student notebook.");
          var matchesStudent = function (grade) {
            return grade && (grade.student === record.file.name || grade.student === studentName);
          };
          return {
            student_name: studentName, notebook_name: record.file.name,
            content_base64: bytesToBase64(record.bytes), notes: notes[index],
            task_grades: taskGradeRecords.filter(matchesStudent).map(function (grade) {
              return Object.assign({}, grade, { task_id: grade.task_id || grade.taskId });
            }),
            notebook_grade: notebookGradeRecords.find(matchesStudent) || null,
          };
        }),
        tasks: tasks,
      }),
    });
    var finalized = await api("/api/v1/rooms/" + roomId + "/finalize", {
      method: "POST", headers: authorization(adminToken), body: JSON.stringify({ actor: actor }),
    });
    sessionStorage.setItem(invitationKey, finalized.invitation);
    var invitationSecret = document.getElementById("room-invitation-secret");
    invitationSecret.innerHTML = invitationBlock(finalized.invitation) +
      '<div class="loader-actions"><button type="button" class="primary" id="confirm-room-credentials">' +
      'I saved both credentials — open grading room</button></div>';
    var confirmCredentials = document.getElementById("confirm-room-credentials");
    invitationSecret.scrollIntoView({ block: "nearest" });
    confirmCredentials.focus();
    Grader.setStatus("Room finalized. Save both credentials before opening the grading room.", false);
    await new Promise(function (resolve) {
      confirmCredentials.addEventListener("click", resolve, { once: true });
    });
    Grader.setStatus("Opening the finalized grading room…", false);
    await enterRoom(finalized.invitation, actor, prepared);
  }

  openButton.addEventListener("click", function (event) {
    event.preventDefault();
    event.stopImmediatePropagation();
    var actorInput = document.getElementById("room-actor");
    var actor = String(actorInput && actorInput.value || "").trim();
    if (!actor) { Grader.setStatus("Enter your display name.", true); return; }
    localStorage.setItem("multi-notebook-room-actor", actor);
    openButton.disabled = true;
    Grader.setStatus(adapter.adminSetup ? "Uploading source cells and finalizing the room…" : "Computing exact notebook hashes…", false);
    var action = adapter.adminSetup
      ? configureAndEnter(actor)
      : roomFiles().then(function (prepared) {
          var invitation = String(document.getElementById("room-invitation").value || "").trim();
          if (!invitation) throw new Error("Enter the room invitation.");
          return enterRoom(invitation, actor, prepared);
        });
    action.catch(function (error) { Grader.setStatus(error.message, true); })
      .finally(function () { openButton.disabled = false; });
  }, true);

  (async function initializeRoom() {
    var adminToken = sessionStorage.getItem(adminKey);
    if (!adminToken) { renderRoomPanel(false, null); return; }
    try {
      var manifest = await api("/api/v1/rooms/" + roomId + "/admin/manifest", {
        headers: authorization(adminToken),
      });
      renderRoomPanel(manifest.room.status === "draft", manifest);
    } catch (error) {
      sessionStorage.removeItem(adminKey);
      renderRoomPanel(false, null);
    }
  })();
})();
