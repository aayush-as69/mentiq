"use client";

import { useEffect, useState } from "react";
import { Badge, Button, Card, Notice } from "@/components/ui/primitives";
import { api } from "@/lib/client";

export function SqlSandbox() {
  const [schema, setSchema] = useState([]);
  const [challenges, setChallenges] = useState([]);
  const [sql, setSql] = useState("SELECT s.student_id, s.name, s.dept_code, s.gpa\nFROM students s\nORDER BY s.gpa DESC NULLS LAST;");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [output, setOutput] = useState(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    api("/api/toolkit/sql")
      .then((res) => {
        setSchema(res.schema ?? []);
        setChallenges(res.challenges ?? []);
      })
      .catch(() => {});
  }, []);

  const execute = async (action = "run") => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await api("/api/toolkit/sql", {
        method: "POST",
        body: { action, sql },
      });
      if (action === "reset") {
        setOutput(null);
        setNotice("Isolated in-memory database reset cleanly to initial academic tables.");
      } else {
        setOutput(res);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const onKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      execute("run");
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
                Isolated PostgreSQL Query Sandbox
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Runs inside a volatile in-memory PGlite database — safe to experiment with JOINs, DDL, DML, and EXPLAIN without affecting your study data.
              </p>
            </div>
            <Badge tone="emerald">In-Memory Isolated</Badge>
          </div>

          <textarea
            value={sql}
            onChange={(e) => setSql(e.target.value)}
            onKeyDown={onKeyDown}
            rows={7}
            spellCheck={false}
            aria-label="SQL query editor"
            className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-paper)] p-3 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-forest)] focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={busy} onClick={() => execute("run")} className="text-xs">
                {busy ? "Running…" : "Run query (Ctrl+Enter)"}
              </Button>
              <Button type="button" variant="secondary" disabled={busy} onClick={() => execute("explain")} className="text-xs">
                EXPLAIN plan
              </Button>
              <Button type="button" variant="ghost" disabled={busy} onClick={() => execute("reset")} className="text-xs">
                Reset sandbox
              </Button>
            </div>
            {output?.elapsedMs !== undefined && (
              <span className="font-mono text-xs text-[var(--text-muted)]">Executed in {output.elapsedMs} ms</span>
            )}
          </div>

          {error && <Notice tone="rose">{error}</Notice>}
          {notice && <Notice tone="emerald">{notice}</Notice>}

          {output?.results?.map((res, idx) => (
            <div key={idx} className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>
                  Statement {idx + 1}: {res.rows.length > 0 ? `${res.totalRows} row${res.totalRows === 1 ? "" : "s"}` : `${res.affectedRows} row(s) affected`}
                </span>
                {res.truncated && <span>Showing first 100 rows</span>}
              </div>
              {res.fields.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[var(--border-strong)] font-mono text-[var(--text-muted)]">
                      <tr>
                        {res.fields.map((col) => (
                          <th key={col} className="px-2.5 py-1.5">{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)] font-mono">
                      {res.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-[var(--bg-subtle)]">
                          {res.fields.map((col) => (
                            <td key={col} className="px-2.5 py-1.5 text-[var(--text-primary)]">
                              {row[col] === null ? <span className="italic text-[var(--text-muted)]">NULL</span> : String(row[col])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </Card>

        <aside className="space-y-4">
          <Card className="space-y-2.5">
            <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">Practice Challenges</h3>
            <div className="space-y-2">
              {challenges.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    setSql(ch.starterSql);
                    setError("");
                  }}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-2.5 text-left transition hover:border-[var(--accent-forest)]"
                >
                  <p className="text-xs font-semibold text-[var(--text-primary)]">{ch.title}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{ch.prompt}</p>
                </button>
              ))}
            </div>
          </Card>

          <Card className="space-y-2">
            <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">Sandbox Schema</h3>
            {schema.map((tbl) => (
              <div key={tbl.table} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-2 text-xs">
                <p className="font-mono font-semibold text-[var(--accent-forest)]">{tbl.table}</p>
                <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">{tbl.columns.join(", ")}</p>
              </div>
            ))}
          </Card>
        </aside>
      </div>
    </div>
  );
}
