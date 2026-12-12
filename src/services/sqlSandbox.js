import { PGlite } from "@electric-sql/pglite";

const MAX_SQL_LENGTH = 4000;
const MAX_DISPLAY_ROWS = 100;

// In-memory sandbox store completely isolated from main disk PGlite instance (src/db/index.js).
const store = (globalThis.__mentiqSqlSandbox ??= { instances: new Map() });

const FORBIDDEN_SQL = /\b(?:COPY\b.*\bPROGRAM|PG_READ_FILE|PG_READ_BINARY_FILE|PG_LS_DIR|CREATE\s+EXTENSION|LO_IMPORT|LO_EXPORT|DBLINK)\b/i;

const SEED_SQL = `
CREATE TABLE departments (
  dept_code VARCHAR(10) PRIMARY KEY,
  dept_name VARCHAR(80) NOT NULL,
  building VARCHAR(40) NOT NULL
);

CREATE TABLE students (
  student_id INTEGER PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  dept_code VARCHAR(10) REFERENCES departments(dept_code),
  semester INTEGER NOT NULL,
  gpa NUMERIC(3,2)
);

CREATE TABLE courses (
  course_id VARCHAR(12) PRIMARY KEY,
  title VARCHAR(80) NOT NULL,
  credits INTEGER NOT NULL,
  dept_code VARCHAR(10) REFERENCES departments(dept_code)
);

CREATE TABLE enrolments (
  student_id INTEGER REFERENCES students(student_id),
  course_id VARCHAR(12) REFERENCES courses(course_id),
  grade VARCHAR(2),
  score INTEGER,
  PRIMARY KEY (student_id, course_id)
);

INSERT INTO departments VALUES
  ('CSE', 'Computer Science & Engineering', 'Turing Block'),
  ('ECE', 'Electronics & Communication', 'Maxwell Block'),
  ('ME', 'Mechanical Engineering', 'Watt Block');

INSERT INTO students VALUES
  (101, 'Aarav Verma', 'CSE', 4, 8.95),
  (102, 'Diya Nair', 'CSE', 4, 9.40),
  (103, 'Kabir Sen', 'ECE', 4, 8.10),
  (104, 'Meera Joshi', 'CSE', 6, 7.65),
  (105, 'Rohan Kulkarni', 'ECE', 2, NULL),
  (106, 'Sana Ali', 'ME', 4, 8.50);

INSERT INTO courses VALUES
  ('CS201', 'Data Structures', 4, 'CSE'),
  ('CS202', 'Database Systems', 4, 'CSE'),
  ('CS203', 'Operating Systems', 4, 'CSE'),
  ('EC201', 'Digital Logic Design', 3, 'ECE'),
  ('ME201', 'Thermodynamics', 3, 'ME');

INSERT INTO enrolments VALUES
  (101, 'CS201', 'A', 89),
  (101, 'CS202', 'A', 92),
  (102, 'CS201', 'A+', 97),
  (102, 'CS202', 'A+', 95),
  (102, 'CS203', 'A', 90),
  (103, 'EC201', 'B+', 82),
  (103, 'CS201', 'B', 76),
  (104, 'CS202', 'B', 74),
  (106, 'ME201', 'A', 88);
`;

export const SQL_SCHEMA_SUMMARY = [
  { table: "departments", columns: ["dept_code (PK)", "dept_name", "building"] },
  { table: "students", columns: ["student_id (PK)", "name", "dept_code (FK)", "semester", "gpa (nullable)"] },
  { table: "courses", columns: ["course_id (PK)", "title", "credits", "dept_code (FK)"] },
  { table: "enrolments", columns: ["student_id (FK)", "course_id (FK)", "grade", "score"] },
];

export const SQL_CHALLENGES = [
  {
    id: "avg-gpa-dept",
    title: "Department average GPA (GROUP BY + HAVING)",
    prompt: "Find each department with at least 2 graded students and compute its rounded average GPA.",
    starterSql: "SELECT dept_code, COUNT(gpa) AS graded_count, ROUND(AVG(gpa), 2) AS avg_gpa\nFROM students\nGROUP BY dept_code\nHAVING COUNT(gpa) >= 2\nORDER BY avg_gpa DESC;",
  },
  {
    id: "null-trap-not-exists",
    title: "Avoid the NOT IN NULL trap (NOT EXISTS)",
    prompt: "List students who are NOT enrolled in Database Systems (CS202) safely.",
    starterSql: "SELECT s.student_id, s.name, s.dept_code\nFROM students s\nWHERE NOT EXISTS (\n  SELECT 1 FROM enrolments e\n  WHERE e.student_id = s.student_id AND e.course_id = 'CS202'\n)\nORDER BY s.student_id;",
  },
  {
    id: "course-credits-join",
    title: "Completed credits per student (MULTI-JOIN)",
    prompt: "Show every student (even those with 0 enrolments via LEFT JOIN) and total enrolled course credits.",
    starterSql: "SELECT s.name, COALESCE(SUM(c.credits), 0) AS total_credits, COUNT(e.course_id) AS courses_taken\nFROM students s\nLEFT JOIN enrolments e ON e.student_id = s.student_id\nLEFT JOIN courses c ON c.course_id = e.course_id\nGROUP BY s.student_id, s.name\nORDER BY total_credits DESC, s.name;",
  },
  {
    id: "window-rank",
    title: "Top scorer per course (DENSE_RANK window)",
    prompt: "Rank students within each course by numeric score using a SQL window function.",
    starterSql: "SELECT e.course_id, s.name, e.score,\n  DENSE_RANK() OVER (PARTITION BY e.course_id ORDER BY e.score DESC) AS rnk\nFROM enrolments e\nJOIN students s ON s.student_id = e.student_id\nORDER BY e.course_id, rnk;",
  },
  {
    id: "relational-division",
    title: "All CSE courses check (Division in SQL)",
    prompt: "Find students enrolled in EVERY course offered by the CSE department.",
    starterSql: "SELECT s.student_id, s.name\nFROM students s\nWHERE NOT EXISTS (\n  SELECT c.course_id FROM courses c WHERE c.dept_code = 'CSE'\n  EXCEPT\n  SELECT e.course_id FROM enrolments e WHERE e.student_id = s.student_id\n);",
  },
];

async function createIsolatedInstance() {
  const client = new PGlite();
  await client.waitReady;
  await client.exec(SEED_SQL);
  return client;
}

async function getInstance(sandboxKey = "default") {
  const key = String(sandboxKey || "default");
  if (!store.instances.has(key)) {
    if (store.instances.size >= 8) {
      const oldest = store.instances.keys().next().value;
      const oldClient = store.instances.get(oldest);
      store.instances.delete(oldest);
      await oldClient?.close?.().catch(() => {});
    }
    store.instances.set(key, await createIsolatedInstance());
  }
  return store.instances.get(key);
}

export async function resetSqlSandbox(sandboxKey = "default") {
  const key = String(sandboxKey || "default");
  const prev = store.instances.get(key);
  store.instances.delete(key);
  if (prev) await prev.close?.().catch(() => {});
  await getInstance(key);
  return { ok: true, reset: true };
}

export async function executeSqlSandbox(sqlInput, { sandboxKey = "default", explain = false } = {}) {
  const raw = String(sqlInput ?? "").trim();
  if (!raw) throw new Error("Enter a SQL statement to execute.");
  if (raw.length > MAX_SQL_LENGTH) {
    throw new Error(`SQL query exceeds sandbox limit (${MAX_SQL_LENGTH} characters).`);
  }
  if (FORBIDDEN_SQL.test(raw)) {
    throw new Error("Filesystem, COPY PROGRAM, and extension commands are disabled inside the SQL sandbox.");
  }

  const client = await getInstance(sandboxKey);
  const start = performance.now();
  const stmtToRun = explain ? `EXPLAIN ${raw.replace(/;+$/, "")}` : raw;
  const results = await client.exec(stmtToRun);
  const elapsedMs = Math.round((performance.now() - start) * 100) / 100;

  const formatted = results.map((r) => {
    const totalRows = r.rows?.length ?? 0;
    const rows = (r.rows ?? []).slice(0, MAX_DISPLAY_ROWS);
    const fields = (r.fields ?? []).map((f) => f.name);
    return {
      fields,
      rows,
      totalRows,
      truncated: totalRows > MAX_DISPLAY_ROWS,
      affectedRows: r.affectedRows ?? 0,
    };
  });

  return {
    ok: true,
    elapsedMs,
    results: formatted,
  };
}
