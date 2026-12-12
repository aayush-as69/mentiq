"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Badge, Button, Card, Notice } from "@/components/ui/primitives";
import { api } from "@/lib/client";
import { cn } from "@/lib/format";
import { audienceFit, audienceLabel } from "@/packs/audience";

const LEVELS = [
  ["school", "School"],
  ["university", "University / College"],
  ["competitive", "Competitive Exam"],
  ["independent", "Independent Learning"],
];
const PACES = [
  ["relaxed", "Relaxed", "Light daily rhythm"],
  ["steady", "Steady", "Balanced daily pace"],
  ["intensive", "Intensive", "Exam-focused schedule"],
];
const field =
  "mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none";
const pill = (on) =>
  cn(
    "rounded-lg border px-3.5 py-2 text-sm font-medium transition",
    on
      ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--accent-forest-fg)]"
      : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]",
  );

export function OnboardingForm({ name, packs }) {
  const router = useRouter();
  const [studentName, setStudentName] = useState(name === "Learner" ? "" : name);
  const [level, setLevel] = useState("university");
  const [board, setBoard] = useState("CBSE");
  const [grade, setGrade] = useState("10");
  const [university, setUniversity] = useState("");
  const [programme, setProgramme] = useState("B.Tech");
  const [branch, setBranch] = useState("CSE");
  const [year, setYear] = useState("2");
  const [semester, setSemester] = useState("Semester 3");
  const [examTitle, setExamTitle] = useState("");
  const [examDate, setExamDate] = useState("");
  const [dailyMinutes, setDailyMinutes] = useState("45");
  const [pace, setPace] = useState("steady");
  const [joinCode, setJoinCode] = useState("");
  const [picked, setPicked] = useState(null);
  const [importedFile, setImportedFile] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const study = useMemo(
    () => ({
      studyLevel: level,
      board,
      university,
      grade: Number(grade) || null,
      course: programme,
      programme,
      branch,
      year: Number(year) || null,
      semester,
    }),
    [level, board, university, grade, programme, branch, year, semester],
  );

  const ranked = useMemo(
    () =>
      packs
        .map((p) => ({ ...p, fit: audienceFit(p.audience, study), label: audienceLabel(p.audience) }))
        .sort((a, b) => b.fit - a.fit || a.name.localeCompare(b.name)),
    [packs, study],
  );

  const suggested = useMemo(() => {
    const best = ranked[0]?.fit ?? 0;
    return best > 0 ? ranked.filter((p) => p.fit === best).map((p) => p.id) : [];
  }, [ranked]);

  const chosen = picked ?? suggested;

  const togglePack = (id) =>
    setPicked((cur) => {
      const list = cur ?? suggested;
      return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
    });

  const submitOnboarding = async ({ allowEmpty = false, skip = false } = {}) => {
    setBusy(true);
    setError("");
    try {
      if (!allowEmpty && !skip && chosen.length === 0 && !importedFile) {
        setError("Pick at least one study pack, upload a pack file, or choose 'Start with empty workspace'.");
        setBusy(false);
        return;
      }

      const upcomingExams = examTitle.trim() && examDate ? [{ title: examTitle.trim(), date: examDate }] : [];
      const payload = {
        name: studentName.trim() || "Learner",
        studyLevel: level,
        board: level === "school" ? board : undefined,
        grade: level === "school" ? Number(grade) || undefined : undefined,
        university: level === "university" ? university : undefined,
        programme: level === "university" ? programme : undefined,
        course: level === "university" ? programme : undefined,
        branch: level === "university" ? branch : undefined,
        year: level === "university" ? Number(year) || undefined : undefined,
        semester: level === "university" ? semester : undefined,
        exam: examTitle.trim() || undefined,
        upcomingExams,
        packs: allowEmpty || skip ? [] : chosen,
        allowEmpty: allowEmpty || Boolean(importedFile),
        skip,
        pace,
        dailyMinutes: Number(dailyMinutes) || 45,
        joinCode: joinCode.trim() || undefined,
      };

      const res = await api("/api/onboarding", { method: "POST", body: payload });

      if (importedFile && !allowEmpty && !skip) {
        const fd = new FormData();
        fd.append("file", importedFile);
        const uploadRes = await fetch("/api/packs/import", { method: "POST", body: fd });
        const uploadJson = await uploadRes.json().catch(() => ({}));
        if (!uploadRes.ok) throw new Error(uploadJson.error || "Could not import pack file.");
      }

      router.push(importedFile ? "/dashboard" : res.redirect || "/dashboard");
      router.refresh();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submitOnboarding();
      }}
      className="space-y-6"
    >
      <Card>
        <h2 className="font-display text-xl font-semibold">1. Academic Profile</h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">All fields are optional and can be edited anytime in Settings.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-[var(--text-secondary)]">
            Your name
            <input
              name="name"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              className={field}
              placeholder="e.g. Ananya (optional)"
              maxLength={80}
            />
          </label>
          <label className="text-sm font-medium text-[var(--text-secondary)]">
            Preferred daily study duration
            <select className={field} value={dailyMinutes} onChange={(e) => setDailyMinutes(e.target.value)}>
              {[20, 30, 45, 60, 90, 120, 180].map((m) => (
                <option key={m} value={m}>
                  {m} minutes / day
                </option>
              ))}
            </select>
          </label>
        </div>

        <fieldset className="mt-5">
          <legend className="text-sm font-medium text-[var(--text-secondary)]">What are you studying?</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {LEVELS.map(([val, label]) => (
              <button key={val} type="button" aria-pressed={level === val} onClick={() => setLevel(val)} className={pill(level === val)}>
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        {level === "school" && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-[var(--text-secondary)]">
              Board (custom allowed)
              <input className={field} list="boards" value={board} onChange={(e) => setBoard(e.target.value)} maxLength={120} />
              <datalist id="boards">
                <option value="CBSE" />
                <option value="ICSE" />
                <option value="ISC" />
                <option value="State Board" />
              </datalist>
            </label>
            <label className="text-sm font-medium text-[var(--text-secondary)]">
              Class / Grade
              <select className={field} value={grade} onChange={(e) => setGrade(e.target.value)}>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
                  <option key={g} value={g}>
                    Class {g}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {level === "university" && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm font-medium text-[var(--text-secondary)]">
              University (optional / custom)
              <input
                className={field}
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
                placeholder="e.g. AKTU, VTU, Delhi University"
                maxLength={120}
              />
            </label>
            <label className="text-sm font-medium text-[var(--text-secondary)]">
              Programme
              <input className={field} list="courses" value={programme} onChange={(e) => setProgramme(e.target.value)} maxLength={80} />
              <datalist id="courses">
                <option value="B.Tech" />
                <option value="B.E." />
                <option value="B.Sc" />
                <option value="BCA" />
                <option value="M.Tech" />
              </datalist>
            </label>
            <label className="text-sm font-medium text-[var(--text-secondary)]">
              Branch / Major
              <input className={field} list="branches" value={branch} onChange={(e) => setBranch(e.target.value)} maxLength={80} />
              <datalist id="branches">
                <option value="CSE" />
                <option value="IT" />
                <option value="ECE" />
                <option value="EE" />
                <option value="ME" />
              </datalist>
            </label>
            <label className="text-sm font-medium text-[var(--text-secondary)]">
              Academic year
              <select className={field} value={year} onChange={(e) => setYear(e.target.value)}>
                {[1, 2, 3, 4, 5].map((y) => (
                  <option key={y} value={y}>
                    Year {y}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium text-[var(--text-secondary)]">
              Semester
              <input className={field} value={semester} onChange={(e) => setSemester(e.target.value)} placeholder="e.g. Semester 3" maxLength={40} />
            </label>
          </div>
        )}

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-[var(--text-secondary)]">
            Upcoming exam name (optional)
            <input
              className={field}
              value={examTitle}
              onChange={(e) => setExamTitle(e.target.value)}
              placeholder="e.g. End-Semester Exam / Board Exam"
              maxLength={80}
            />
          </label>
          <label className="text-sm font-medium text-[var(--text-secondary)]">
            Exam date (if known)
            <input type="date" className={field} value={examDate} onChange={(e) => setExamDate(e.target.value)} />
          </label>
        </div>
      </Card>

      <Card>
        <h2 className="font-display text-xl font-semibold">2. Subjects & Study Packs</h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Install bundled packs, import a <code>.mentiqpack</code> or <code>.json</code> file, or start with an empty workspace.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {ranked.map((p) => {
            const on = chosen.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                onClick={() => togglePack(p.id)}
                className={cn(
                  "rounded-xl border p-4 text-left transition",
                  on
                    ? "border-[var(--accent-forest)] bg-[var(--accent-sage-soft)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]",
                )}
              >
                <span className="flex flex-wrap items-center gap-2 font-semibold text-[var(--text-primary)]">
                  {on ? "✓ " : ""}
                  {p.name}
                  {p.fit > 0 && <Badge tone="emerald">Recommended</Badge>}
                </span>
                <span className="mt-1 block text-xs text-[var(--text-muted)]">
                  {[p.label, `${p.counts.concepts} concepts`, `${p.counts.questions} questions`].filter(Boolean).join(" · ")}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3">
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Or import a study pack file (.mentiqpack / .json)
            <input
              type="file"
              accept=".json,.mentiqpack,application/json,application/zip"
              onChange={(e) => setImportedFile(e.target.files?.[0] ?? null)}
              className="mt-1.5 block w-full text-xs text-[var(--text-muted)]"
            />
          </label>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-sm font-medium text-[var(--text-secondary)]">Study pace</p>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {PACES.map(([v, label]) => (
                <button key={v} type="button" aria-pressed={pace === v} onClick={() => setPace(v)} className={pill(pace === v)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <label className="text-sm font-medium text-[var(--text-secondary)]">
            Sample class code (optional)
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="10A-PHY for sample class demo"
              className={field}
              maxLength={24}
            />
          </label>
        </div>
      </Card>

      {error && <Notice tone="rose">{error}</Notice>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="ghost" disabled={busy} onClick={() => submitOnboarding({ allowEmpty: true })}>
            Start with empty workspace
          </Button>
          <Button type="button" variant="secondary" disabled={busy} onClick={() => submitOnboarding({ skip: true })}>
            Skip optional setup
          </Button>
        </div>
        <Button type="submit" disabled={busy} className="px-6">
          {busy ? "Setting up workspace…" : "Open workspace"}
        </Button>
      </div>
    </form>
  );
}
