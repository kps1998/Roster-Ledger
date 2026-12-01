# Roster Ledger

A local employee directory with an inspectable change history. A revision check prevents one editor from silently overwriting a colleague's newer change.

![Directory editor with fictional fixture data and revision history](docs/preview.png)

## Run

With the .NET 10 SDK, run `dotnet run -- --urls http://127.0.0.1:5081` from the repository root. Open http://127.0.0.1:5081. Add a fictional employee, then edit the same record in two browser tabs. Save a role change in the first tab. The second tab will report a conflict if it tries to save its stale revision. Reselect the employee to see the current assignment and history.

## How a change is recorded

The client submits the revision it read. SQLite updates only a row that still has that revision. A trigger appends the corresponding snapshot in the same statement transaction, so the employee and its history advance together. Competing edits produce one new revision and one HTTP 409. The server persists records across restarts in `data/roster.sqlite`. Set `ROSTER_DATA` to choose another directory.

| Endpoint | Behavior |
|---|---|
| GET /api/employees?search=Studio | Search names, roles and departments |
| POST /api/employees | Create a record and its first history entry |
| GET /api/employees/{id} | Read the current revision |
| PUT /api/employees/{id} | Update using the revision in the JSON body |
| GET /api/employees/{id}/history | Read snapshots, newest first |

Create with `{"name":"Rowan Gray","role":"Analyst","department":"Research","revision":0}`. Departments are Studio, Operations and Research. This is a single-operator loopback demo. The API has no user accounts or access-control layer and is intended for fictional personnel data.

## Verify

With .NET 10 and Node 22, run `dotnet build`, then `node tests/http.mjs`. The test starts a real server with a temporary database and checks invalid input, two competing writes, append-only history, search and missing records.

## Origin

AI-assisted reimplementation of an earlier employee CRUD exercise. The revision protocol, audit history, SQLite schema and interface are new.
