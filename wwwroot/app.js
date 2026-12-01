"use strict";
const el = id => document.getElementById(id);
let rows = []
  , selected = null
  , historyRequest = 0;
async function api(path, options) {
  const r = await fetch("/api/employees" + path, options);
  if (!r.ok)
    throw Error(r.status === 409 ? "Another editor saved a change. Select the record again to reload." : "Request failed (" + r.status + ").");
  return r.json();
}
function list() {
  const needle = el("search").value.trim().toLowerCase();
  const host = el("list");
  host.replaceChildren();
  for (const r of rows.filter(r => [r.name, r.role, r.department].join(" ").toLowerCase().includes(needle))) {
    const b = document.createElement("button");
    b.className = "row";
    b.textContent = r.name + " · " + r.role + " / " + r.department;
    b.setAttribute("aria-pressed", String(selected?.id === r.id));
    b.onclick = () => load(r.id).catch(report);
    host.append(b);
  }
  if (!host.children.length)
    host.textContent = rows.length ? "No matching records." : "Your directory is empty. Add the first employee.";
}
function report(e) {
  el("status").textContent = e.message;
}
async function load(id) {
  const ticket = ++historyRequest;
  const [r,changes] = id ? await Promise.all([api("/" + id), api("/" + id + "/history")]) : [null, []];
  if (ticket !== historyRequest)
    return;
  selected = r;
  el("name").value = r?.name || "";
  el("role").value = r?.role || "";
  el("department").value = r?.department || "Studio";
  el("heading").textContent = r ? "Edit " + r.name : "New employee";
  el("status").textContent = "";
  el("history").replaceChildren();
  for (const v of changes) {
    const li = document.createElement("li");
    li.textContent = "v" + v.revision + " · " + v.name + " · " + v.role + " / " + v.department + " · " + new Date(v.occurred).toLocaleString();
    el("history").append(li);
  }
  list();
}
el("new").onclick = () => load(null);
el("search").oninput = list;
el("edit").onsubmit = async e => {
  e.preventDefault();
  const button = e.target.querySelector("button");
  button.disabled = true;
  try {
    const body = {
      name: el("name").value,
      role: el("role").value,
      department: el("department").value,
      revision: selected?.revision || 0
    };
    const r = await api(selected ? "/" + selected.id : "", {
      method: selected ? "PUT" : "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    });
    rows = await api("");
    await load(r.id);
    el("status").textContent = "Saved revision " + r.revision + ".";
  } catch (err) {
    report(err);
  } finally {
    button.disabled = false;
  }
}
;
api("").then(data => {
  rows = data;
  list();
}
).catch(report);
