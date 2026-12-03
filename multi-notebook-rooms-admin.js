(function () {
  "use strict";
  var roomInput = document.getElementById("room-id");
  var tokenInput = document.getElementById("admin-token");
  var actorInput = document.getElementById("admin-actor");
  var status = document.getElementById("status");
  var actions = document.getElementById("room-actions");
  var details = document.getElementById("room-details");
  var audit = document.getElementById("audit-details");
  var params = new URLSearchParams(location.search);
  roomInput.value = params.get("room") || "";
  actorInput.value = localStorage.getItem("multi-notebook-admin-actor") || "";
  if (roomInput.value) tokenInput.value = sessionStorage.getItem("multi-notebook-room-admin::" + roomInput.value) || "";

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (character) {
      return { "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[character];
    });
  }
  function auth() { return { "Authorization":"Bearer " + tokenInput.value.trim(), "Content-Type":"application/json" }; }
  async function api(path, options) {
    var response = await fetch(path, Object.assign({ credentials:"same-origin", headers:auth() }, options || {}));
    var value = await response.json().catch(function () { return {}; });
    if (!response.ok) throw new Error(value.message || "Request failed.");
    return value;
  }
  function actor() {
    var value = actorInput.value.trim();
    if (!value) throw new Error("Enter the administrator name.");
    localStorage.setItem("multi-notebook-admin-actor", value);
    return value;
  }
  function roomId() {
    var value = roomInput.value.trim().toLowerCase();
    if (!/^[0-9a-f-]{36}$/.test(value)) throw new Error("Enter a room ID.");
    return value;
  }
  function showError(error) { status.className = "error"; status.textContent = error.message; }
  function notebookCard(notebook) {
    var title = notebook.role === "base" ? "Base notebook" : notebook.student_name;
    return '<article><h3>' + escapeHtml(title) + '</h3><p><strong>File:</strong> ' + escapeHtml(notebook.notebook_name) +
      '<br><strong>SHA-256:</strong> <code>' + escapeHtml(notebook.sha256) + '</code>' +
      (notebook.submission_handle ? '<br><strong>Opaque handle:</strong> <code>' + escapeHtml(notebook.submission_handle) + '</code>' : "") +
      '</p><details><summary>Stored code and Markdown source (' + notebook.cells.length + ' cells)</summary>' +
      notebook.cells.map(function (cell) {
        return '<h4>' + escapeHtml(cell.cell_type) + ' · ' + escapeHtml(cell.cell_id) + '</h4><pre>' + escapeHtml(cell.source) + '</pre>';
      }).join("") + '</details></article>';
  }
  function renderManifest(manifest) {
    details.hidden = false;
    details.innerHTML = '<h2>' + escapeHtml(manifest.room.name) + '</h2><p>Status: <strong>' +
      escapeHtml(manifest.room.status) + '</strong> · sequence ' + manifest.room.sequence + '</p>' +
      '<h3>Notebooks and students</h3>' + manifest.notebooks.map(notebookCard).join("") +
      '<h3>Tasks</h3><table><thead><tr><th>Task</th><th>Points</th><th>Cell range</th></tr></thead><tbody>' +
      manifest.tasks.map(function (task) { return '<tr><td>' + escapeHtml(task.title) + '</td><td>' + task.points +
        '</td><td><code>' + escapeHtml(task.start_cell_id) + '</code> → <code>' + escapeHtml(task.end_cell_id) + '</code></td></tr>'; }).join("") +
      '</tbody></table>';
  }
  function renderEvents(value) {
    audit.hidden = false;
    audit.innerHTML = '<h2>Append-only audit history</h2><table><thead><tr><th>Sequence</th><th>Time</th><th>Actor</th><th>Change</th></tr></thead><tbody>' +
      value.events.map(function (event) { return '<tr><td>' + event.sequence + '</td><td>' + escapeHtml(event.created_at) +
        '</td><td>' + escapeHtml(event.actor) + ' (' + escapeHtml(event.actor_kind) + ')</td><td>' +
        escapeHtml(event.entity + " · " + event.action) + '</td></tr>'; }).join("") + '</tbody></table>';
  }
  function renderActions(manifest) {
    actions.hidden = false;
    actions.innerHTML = '<h2>Room controls</h2>' +
      '<button data-action="' + (manifest.room.status === "archived" ? "restore" : "archive") + '">' +
      (manifest.room.status === "archived" ? "Restore room" : "Archive room") + '</button>' +
      '<button data-action="rotate-invitation">Rotate invitation</button>' +
      '<button data-action="rotate-admin-credential">Rotate room administrator credential</button>' +
      '<button class="danger" data-action="delete">Permanently delete (deployment admins)</button><div id="action-result"></div>';
  }
  async function openRoom() {
    status.className = "muted"; status.textContent = "Loading private room data…";
    try {
      var id = roomId(); actor();
      var values = await Promise.all([
        api("/api/v1/rooms/" + id + "/admin/manifest"),
        api("/api/v1/rooms/" + id + "/admin/events"),
      ]);
      renderManifest(values[0]); renderActions(values[0]); renderEvents(values[1]);
      status.textContent = "Private room data loaded.";
    } catch (error) { showError(error); }
  }
  document.getElementById("open-room").addEventListener("click", openRoom);
  document.getElementById("list-rooms").addEventListener("click", async function () {
    try {
      var value = await api("/api/v1/admin/rooms", { headers:Object.assign(auth(), { "X-Actor-Name":actor() }) });
      details.hidden = false;
      details.innerHTML = '<h2>All rooms</h2><table><thead><tr><th>Name</th><th>Status</th><th>Room ID</th></tr></thead><tbody>' +
        value.rooms.map(function (room) { return '<tr><td>' + escapeHtml(room.name) + '</td><td>' + escapeHtml(room.status) +
          '</td><td><button data-room="' + room.id + '"><code>' + room.id + '</code></button></td></tr>'; }).join("") + '</tbody></table>';
    } catch (error) { showError(error); }
  });
  details.addEventListener("click", function (event) {
    var button = event.target.closest("button[data-room]");
    if (!button) return;
    roomInput.value = button.dataset.room;
    openRoom();
  });
  actions.addEventListener("click", async function (event) {
    var button = event.target.closest("button[data-action]");
    if (!button) return;
    var action = button.dataset.action;
    var id;
    try { id = roomId(); actor(); }
    catch (error) { showError(error); return; }
    if (action === "delete" && !confirm("Permanently delete this room and all grading data? This cannot be undone.")) return;
    button.disabled = true;
    try {
      var result = action === "delete"
        ? await api("/api/v1/admin/rooms/" + id, { method:"DELETE", headers:Object.assign(auth(), { "X-Actor-Name":actor() }) })
        : await api("/api/v1/rooms/" + id + "/admin/" + action, {
            method:"POST", body:JSON.stringify({ actor:actor() }),
          });
      var output = document.getElementById("action-result");
      if (result.invitation) output.innerHTML = '<p class="secret"><strong>New invitation — copy it now:</strong><br><code>' + escapeHtml(result.invitation) + '</code></p>';
      else if (result.admin_token) {
        sessionStorage.setItem("multi-notebook-room-admin::" + id, result.admin_token);
        tokenInput.value = result.admin_token;
        output.innerHTML = '<p class="secret"><strong>New room administrator credential — copy it now:</strong><br><code>' + escapeHtml(result.admin_token) + '</code></p>';
      } else output.textContent = action === "delete" ? "Room permanently deleted." : "Room updated.";
      if (action !== "delete" && action.indexOf("rotate-") !== 0) await openRoom();
    } catch (error) { showError(error); }
    finally { button.disabled = false; }
  });
  if (roomInput.value && tokenInput.value) openRoom();
})();
