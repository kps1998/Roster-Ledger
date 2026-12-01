CREATE TABLE IF NOT EXISTS employees (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 80),
    department TEXT NOT NULL CHECK(department IN ('Studio','Operations','Research')),
    role TEXT NOT NULL CHECK(length(role) BETWEEN 1 AND 80),
    revision INTEGER NOT NULL DEFAULT 1 CHECK(revision > 0)
);
CREATE TABLE IF NOT EXISTS changes (
    id INTEGER PRIMARY KEY,
    employee_id INTEGER NOT NULL REFERENCES employees(id),
    revision INTEGER NOT NULL,
    occurred TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    name TEXT NOT NULL, department TEXT NOT NULL, role TEXT NOT NULL,
    UNIQUE(employee_id,revision)
);
CREATE TRIGGER IF NOT EXISTS log_join AFTER INSERT ON employees
BEGIN
    INSERT INTO changes(employee_id,revision,name,department,role)
    VALUES(NEW.id,NEW.revision,NEW.name,NEW.department,NEW.role);
END;
CREATE TRIGGER IF NOT EXISTS log_edit AFTER UPDATE ON employees
BEGIN
    INSERT INTO changes(employee_id,revision,name,department,role)
    VALUES(NEW.id,NEW.revision,NEW.name,NEW.department,NEW.role);
END;
