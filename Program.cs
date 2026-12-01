using Microsoft.Data.Sqlite;

var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();
var directory = Environment.GetEnvironmentVariable("ROSTER_DATA") ??
    Path.Combine(builder.Environment.ContentRootPath, "data");
Directory.CreateDirectory(directory);
var store = new RosterStore(Path.Combine(directory, "roster.sqlite"));
store.Initialize(File.ReadAllText(Path.Combine(builder.Environment.ContentRootPath, "schema.sql")));
app.UseDefaultFiles();
app.UseStaticFiles();
app.MapGet("/api/employees", (string? search) => store.List(search ?? ""));
app.MapGet("/api/employees/{id:int}/history", (int id) => {
    var history = store.History(id);
    if (history.Count == 0 && store.Get(id) is null) return Results.NotFound();
    return Results.Ok(history);
});
app.MapPost("/api/employees", (EmployeeInput edit) => {
    if (!RosterStore.Valid(edit)) return Results.BadRequest(new { error = "Enter a name, role and listed department." });
    var row = store.Create(edit);
    return Results.Created("/api/employees/" + row.Id, row);
});
app.MapGet("/api/employees/{id:int}", (int id) =>
    store.Get(id) is Employee row ? Results.Ok(row) : Results.NotFound());
app.MapPut("/api/employees/{id:int}", (int id, EmployeeInput edit) => {
    if (!RosterStore.Valid(edit) || edit.Revision < 1) return Results.BadRequest();
    var updated = store.Update(id, edit);
    if (updated != null) return Results.Ok(updated);
    return store.Get(id) == null ? Results.NotFound() : Results.Conflict(new { error = "This record changed. Reload before editing." });
});
app.Run();

record EmployeeInput(string Name, string Role, string Department, int Revision);
record Employee(long Id, string Name, string Role, string Department, long Revision);
record Snapshot(long Revision, string Occurred, string Name, string Role, string Department);

class RosterStore(string path) {
    SqliteConnection Open() {
        var options = new SqliteConnectionStringBuilder { DataSource = path, ForeignKeys = true };
        var connection = new SqliteConnection(options.ToString());
        connection.Open();
        return connection;
    }
    public static bool Valid(EmployeeInput input) =>
        input.Name?.Trim().Length is > 0 and <= 80 && input.Role?.Trim().Length is > 0 and <= 80 &&
        input.Department is "Studio" or "Operations" or "Research";
    public void Initialize(string schema) {
        using var db = Open();
        using var command = db.CreateCommand();
        command.CommandText = schema;
        command.ExecuteNonQuery();
    }
    static Employee Read(SqliteDataReader r) => new(r.GetInt64(0),r.GetString(1),r.GetString(2),r.GetString(3),r.GetInt64(4));
    public List<Employee> List(string search) {
        using var db = Open();
        using var cmd = db.CreateCommand();
        cmd.CommandText = "SELECT id,name,role,department,revision FROM employees WHERE instr(lower(name || ' ' || role || ' ' || department),lower($term))>0 ORDER BY name COLLATE NOCASE,id";
        cmd.Parameters.AddWithValue("$term", search.Trim());
        using var rows = cmd.ExecuteReader();
        var results = new List<Employee>();
        while (rows.Read()) results.Add(Read(rows));
        return results;
    }
    public Employee? Get(int id) {
        using var db = Open();
        using var cmd = db.CreateCommand();
        cmd.CommandText = "SELECT id,name,role,department,revision FROM employees WHERE id=$id";
        cmd.Parameters.AddWithValue("$id", id);
        using var rows = cmd.ExecuteReader();
        return rows.Read() ? Read(rows) : null;
    }
    public Employee Create(EmployeeInput input) => Write(null,input)!;
    public Employee? Update(int id, EmployeeInput input) => Write(id,input);
    Employee? Write(int? id,EmployeeInput input) {
        using var db = Open();
        using var cmd = db.CreateCommand();
        cmd.CommandText = id.HasValue ?
            "UPDATE employees SET name=$name,role=$role,department=$department,revision=revision+1 WHERE id=$id AND revision=$revision" :
            "INSERT INTO employees(name,role,department) VALUES($name,$role,$department)";
        cmd.CommandText += " RETURNING id,name,role,department,revision";
        if (id.HasValue) {
            cmd.Parameters.AddWithValue("$id",id.Value);
            cmd.Parameters.AddWithValue("$revision",input.Revision);
        }
        cmd.Parameters.AddWithValue("$name",input.Name.Trim());
        cmd.Parameters.AddWithValue("$role",input.Role.Trim());
        cmd.Parameters.AddWithValue("$department",input.Department);
        using var rows = cmd.ExecuteReader();
        return rows.Read() ? Read(rows) : null;
    }
    public List<Snapshot> History(int id) {
        using var db = Open();
        using var cmd = db.CreateCommand();
        cmd.CommandText = "SELECT revision,occurred,name,role,department FROM changes WHERE employee_id=$id ORDER BY revision DESC";
        cmd.Parameters.AddWithValue("$id",id);
        using var rows = cmd.ExecuteReader();
        var results = new List<Snapshot>();
        while (rows.Read()) results.Add(new(rows.GetInt64(0),rows.GetString(1),rows.GetString(2),rows.GetString(3),rows.GetString(4)));
        return results;
    }
}
