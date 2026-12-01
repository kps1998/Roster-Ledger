import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdtemp, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {once} from "node:events";
import {createInterface} from "node:readline";

const dir = await mkdtemp(join(tmpdir(), "portfolio-test-"));
const server = spawn("dotnet", ["bin/Debug/net10.0/RosterLedger.dll", "--urls", "http://127.0.0.1:0"], {
  env: {
    ...process.env,
    ROSTER_DATA: dir
  },
  stdio: ["ignore", "pipe", "inherit"]
});
const closed = once(server, "close");
const lines = createInterface({
  input: server.stdout
});
const timeout = setTimeout( () => server.kill(), 30000);
try {
  let base;
  for await(const line of lines) {
    const match = line.match(/Now listening on: (http:\/\/127\.0\.0\.1:\d+)/);
    if (match) {
      base = match[1];
      break;
    }
  }
  assert.ok(base, "Server did not report a listening port");
  assert.equal((await fetch(base + "/")).status, 200);
  const send = (path, method, body) => fetch(base + "/api/employees" + path, {
    method,
    headers: {
      "Content-Type": "application/json"
    },
    body: body && JSON.stringify(body)
  });
  assert.equal((await send("", "POST", {
    name: " ",
    role: "Analyst",
    department: "Studio"
  })).status, 400);
  const created = await send("", "POST", {
    name: "Rowan Gray",
    role: "Analyst",
    department: "Research"
  });
  assert.equal(created.status, 201);
  const first = await created.json();
  const updates = await Promise.all(["Lead", "Principal"].map(role => send("/" + first.id, "PUT", {
    ...first,
    role
  })));
  assert.deepEqual(updates.map(r => r.status).sort(), [200, 409]);
  const latest = await (await send("/" + first.id, "GET")).json();
  assert.equal(latest.revision, 2);
  const log = await (await send("/" + first.id + "/history", "GET")).json();
  assert.deepEqual(log.map(row => row.revision), [2, 1]);
  assert.equal(log[0].role, latest.role);
  const results = await (await send("?search=research", "GET")).json();
  assert.equal(results[0].id, first.id);
  assert.equal((await send("/99999", "GET")).status, 404);
  assert.equal((await send("/99999/history", "GET")).status, 404);
  const stale = await send("/" + first.id, "PUT", {...first, role: "Stale edit"});
  assert.equal(stale.status, 409);
  const afterConflict = await (await send("/" + first.id + "/history", "GET")).json();
  assert.deepEqual(afterConflict, log, "Rejected updates must never append snapshots");
  console.log("Directory creation, simultaneous edits, history and search passed.");
} finally {
  clearTimeout(timeout);
  server.kill();
  await closed;
  await rm(dir, {
    recursive: true,
    force: true,
    maxRetries: 3,
    retryDelay: 200
  });
}
