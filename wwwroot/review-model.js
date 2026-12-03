"use strict";

const RosterReview = (() => {
  const columns = ["id", "name", "department", "role"];

  function parse(csv, label) {
    if (csv.length > 2_000_000) throw new Error(label + " exceeds 2 MB of text.");
    const text = csv.replace(/^\uFEFF/,"");
    const rows = [];
    let row = [];
    let value = "";
    let mode = "start";

    function field() { row.push(value); value = ""; mode = "start"; }
    function record() {
      field();
      rows.push(row);
      row = [];
      if (rows.length > 5001) throw new Error(label + " supports at most 5,000 records.");
    }

    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (mode === "quoted") {
        if (c !== '"') value += c;
        else if (text[i+1] === '"') { value += '"'; i++; }
        else mode = "closed";
      } else if (c === ",") field();
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i+1] === "\n") i++;
        record();
      } else if (c === '"' && mode === "start") mode = "quoted";
      else if (mode === "closed" || c === '"') {
        throw new Error(label + " record " + (rows.length+1) + " has invalid quoting.");
      } else { value += c; mode = "plain"; }
    }
    if (mode === "quoted") throw new Error(label + " has an unterminated quote.");
    if (row.length || mode !== "start") record();
    const header = rows.shift();
    if (!header || header.length !== columns.length || columns.some(column => header.filter(h => h.trim() === column).length !== 1)) {
      throw new Error(label + " must contain exactly id, name, department, role headers in any order.");
    }
    const order = columns.map(c => header.findIndex(h => h.trim() === c));
    const roster = new Map();
    rows.forEach((row,i) => {
      if (row.length !== columns.length) throw new Error(label + " record " + (i+2) + " must have four fields.");
      const person = Object.fromEntries(columns.map((field,j) => [field,row[order[j]].trim()]));
      if (columns.some(c => !person[c] || person[c].length > 160)) throw new Error(label + " record " + (i+2) + " needs nonempty fields of at most 160 characters.");
      if (roster.has(person.id)) throw new Error(label + " has a duplicate ID at record " + (i+2) + ".");
      roster.set(person.id,person);
    });
    return roster;
  }

  function compare(before, after) {
    const changes = [];
    for (const id of new Set([...before.keys(), ...after.keys()])) {
      const from = before.get(id) ?? null;
      const to = after.get(id) ?? null;
      const fields = columns.slice(1).filter(c => from?.[c] !== to?.[c]);
      if (!fields.length) continue;
      const kind = !from ? "Join" : !to ? "Leave" : fields.includes("department") ? "Transfer" : "Edit";
      changes.push({id,kind,fields,from,to});
    }
    return changes;
  }

  function apply(before, changes, accepted) {
    const after = new Map(before);
    for (const change of changes) {
      if (!accepted.has(change.id)) continue;
      if (change.to) after.set(change.id, change.to);
      else after.delete(change.id);
    }
    return after;
  }

  function headcounts(before, after) {
    const teams = new Map();
    [before,after].forEach((roster,i) => {
      for (const {department} of roster.values()) {
        if (!teams.has(department)) teams.set(department,[0,0]);
        teams.get(department)[i]++;
      }
    });
    return [...teams].sort(([a],[b]) => a.localeCompare(b))
      .map(([team,[before,after]]) => ({team,before,after,delta:after-before}));
  }

  function handoff(before, changes, accepted, includeNames) {
    const after = apply(before,changes,accepted);
    const redact = row => {
      if (!row || includeNames) return row;
      const {id,department,role} = row;
      return {id,department,role};
    };
    return {
      version: 1,
      approvals: changes.filter(c => accepted.has(c.id)).map(c => ({
        id:c.id, kind:c.kind,
        fields:c.fields.filter(field => includeNames || field !== "name"),
        before:redact(c.from), after:redact(c.to)
      })),
      headcounts:headcounts(before,after)
    };
  }

  function csv(roster) {
    // Prevent spreadsheet formula interpretation. JSON is the lossless handoff for such values.
    const escape = value => '"' + (/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(value) ? "'" + value : value).replace(/"/g,'""') + '"';
    return columns.join(",") + "\r\n" +
      [...roster.values()].map(row => columns.map(c => escape(row[c])).join(",")).join("\r\n") +
      (roster.size ? "\r\n" : "");
  }

  return {parse,compare,apply,headcounts,handoff,csv};
})();

if (typeof module !== "undefined") module.exports = RosterReview;
