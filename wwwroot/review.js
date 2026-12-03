"use strict";

const $review = id => document.getElementById(id);
const example = [
  "id,name,department,role\nA17,Rowan Lee,Operations,Coordinator\nB04,Jamie Price,Research,Analyst\nC12,Harper Diaz,Support,Associate\n",
  "id,name,department,role\nA17,Rowan Lee,Research,Research Coordinator\nB04,Jamie Price,Research,Lead Analyst\nD21,Alex Park,Support,Associate\n"
];
let review;
function addText(parent,tag,text) {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.append(el);
  return el;
}

function updateImpact() {
  const {before,changes,accepted} = review;
  const revised = RosterReview.apply(before, changes, accepted);
  $review("progress").textContent = accepted.size + " of " + changes.length + " approved";
  const table = $review("impact").tBodies[0];
  table.replaceChildren();
  for (const row of RosterReview.headcounts(before,revised)) {
    const line = table.insertRow();
    const label = addText(line,"th",row.team);
    label.scope = "row";
    [row.before,row.after,row.delta > 0 ? "+" + row.delta : row.delta].forEach(value => addText(line,"td",value));
  }
}

function compare(beforeText,afterText) {
  const before = RosterReview.parse(beforeText,"Current roster");
  const after = RosterReview.parse(afterText,"Proposed roster");
  const changes = RosterReview.compare(before,after);
  review = {before,changes,accepted:new Set()};
  $review("include-names").checked = false;
  $review("search").value = "";
  $review("kind").value = "";
  page = 0;
  showChanges();
  updateImpact();
  $review("report").hidden = false;
}

const pageSize = 25;
let page = 0;
function showChanges() {
  const query = $review("search").value.trim().toLowerCase();
  const kind = $review("kind").value;
  const changes = review.changes.filter(change =>
    (!kind || change.kind === kind) &&
    (!query || [change.id,change.from?.name,change.to?.name].some(value => value?.toLowerCase().includes(query))));
  const start = page * pageSize;
  $review("changes").replaceChildren();
  $review("page-info").textContent = changes.length ? (start+1) + "–" + Math.min(start+pageSize,changes.length) + " of " + changes.length : "0 changes";
  $review("previous").disabled = page === 0;
  $review("next").disabled = start + pageSize >= changes.length;
  if (changes.length === 0) addText($review("changes"),"p",review.changes.length ? "No matching changes." : "No differences found.");
  for (const change of changes.slice(start,start+pageSize)) {
    const article = document.createElement("article");
    article.className = "change";
    const label = document.createElement("label");
    label.className = "check";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = review.accepted.has(change.id);
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) review.accepted.add(change.id);
      else review.accepted.delete(change.id);
      updateImpact();
    });
    label.append(checkbox,change.kind + " · " + (change.to ?? change.from).name + " · " + change.id);
    article.append(label);
    const fieldList = document.createElement("ul");
    for (const field of change.fields) {
      const from = change.from?.[field] ?? "—";
      const to = change.to?.[field] ?? "—";
      addText(fieldList,"li",field + " · " + from + " → " + to);
    }
    article.append(fieldList);
    $review("changes").append(article);
  }
}
$review("search").addEventListener("input",() => { page=0; showChanges(); });
$review("kind").addEventListener("change",() => { page=0; showChanges(); });
$review("previous").addEventListener("click",() => { page--; showChanges(); });
$review("next").addEventListener("click",() => { page++; showChanges(); });

function load(action) {
  $review("report").hidden = true;
  $review("error").textContent = "";
  try { action(); }
  catch (error) { $review("error").textContent = error.message; }
}

let request = 0;
$review("compare").addEventListener("change", event => {
  if (event.target.type === "file") { request++; $review("report").hidden = true; $review("error").textContent = ""; }
});
$review("compare").addEventListener("submit", async event => {
  event.preventDefault();
  const version = ++request;
  $review("report").hidden = true;
  const files = ["before","after"].map(id => $review(id).files[0]);
  try {
    if (files.some(file => !file)) throw new Error("Choose both roster files.");
    if (files.some(file => file.size > 8_000_000)) throw new Error("Each file must be under 8 MB.");
    const inputs = await Promise.all(files.map(file => file.text()));
    if (version === request) load(() => compare(...inputs));
  } catch (error) {
    if (version === request) $review("error").textContent = error.message;
  }
});
$review("sample").addEventListener("click", () => { request++; load(() => compare(...example)); });

function download(name,content,type) {
  const url = URL.createObjectURL(new Blob([content],{type}));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}
$review("csv").addEventListener("click", () => {
  const {before,changes,accepted} = review;
  download("approved-roster.csv",RosterReview.csv(RosterReview.apply(before,changes,accepted)),"text/csv");
});
$review("json").addEventListener("click", () => {
  const {before,changes,accepted} = review;
  const report = RosterReview.handoff(before,changes,accepted,$review("include-names").checked);
  download("roster-decisions.json",JSON.stringify(report,null,2),"application/json");
});
