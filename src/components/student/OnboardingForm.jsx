"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Badge, Button, Card, Notice } from "@/components/ui/primitives";
import { api } from "@/lib/client";
import { cn } from "@/lib/format";
import { audienceFit, audienceLabel } from "@/packs/audience";

const GOALS = ["Do well in my exams", "Fix my weak topics", "Understand concepts deeply", "Finish the syllabus on time", "Improve exam speed", "Stop making careless mistakes"];
const PACES = [["relaxed", "Relaxed", "Fewer, calmer sessions"], ["steady", "Steady", "A balanced daily routine"], ["intensive", "Intensive", "Fast, exam-focused"]];
const CONFIDENCE = ["Very low", "Low", "Okay", "Good", "Very high"];
const LEVELS = [["school", "School"], ["college", "College or university"], ["other", "Something else"]];
const field = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200";

const pill = (on) => cn("rounded-xl border px-4 py-2 text-sm font-medium transition", on ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50");

export function OnboardingForm({ name, packs }) {
  const router = useRouter();
  const [level, setLevel] = useState("college");
  const [board, setBoard] = useState("CBSE");
  const [grade, setGrade] = useState("10");
  const [course, setCourse] = useState("B.Tech");
  const [branch, setBranch] = useState("CSE");
  const [year, setYear] = useState("2");
  const [picked, setPicked] = useState(null); // null until they touch a pack: then we stop pre-ticking
  const [goals, setGoals] = useState(["Do well in my exams"]);
  const [pace, setPace] = useState("steady");
  const [confidence, setConfidence] = useState(3);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const study = useMemo(() => ({ studyLevel: level, board, grade: Number(grade) || null, course, branch, year: Number(year) || null }), [level, board, grade, course, branch, year]);
  const ranked = useMemo(() => packs.map((p) => ({ ...p, fit: audienceFit(p.audience, study), label: audienceLabel(p.audience) })).sort((a, b) => b.fit - a.fit || a.name.localeCompare(b.name)), [packs, study]);
  const suggested = useMemo(() => {
    const best = ranked[0]?.fit ?? 0;
    return best > 0 ? ranked.filter((p) => p.fit === best).map((p) => p.id) : [];
  }, [ranked]);
  const chosen = picked ?? suggested;

  const togglePack = (id) => setPicked((current) => {
    const list = current ?? suggested;
    return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  });
  const toggleGoal = (goal) => setGoals((g) => (g.includes(goal) ? g.filter((x) => x !== goal) : [...g, goal]));

  const submit = async (event) => {
    event.preventDefault();
    if (!chosen.length) {
      setError("Pick at least one study pack. You can add more later from the Library.");
      return;
    }
    setBusy(true);
    setError("");
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const where = level === "school" ? { board, grade } : level === "college" ? { course, branch, year } : {};
    try {
      const { redirect } = await api("/api/onboarding", { method: "POST", body: { ...form, studyLevel: level, ...where, packs: chosen, goals, pace, confidence } });
      router.push(redirect);
      router.refresh();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <Card>
        <h2 className="font-display text-xl font-semibold">What are you studying?</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">What should Mentiq call you?<input name="name" className={field} defaultValue={name === "Learner" ? "" : name} placeholder="Your first name" maxLength={80} required /></label>
        </div>
        <fieldset className="mt-5">
          <legend className="text-sm font-medium text-slate-700">Where are you studying?</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {LEVELS.map(([value, label]) => <button key={value} type="button" aria-pressed={level === value} onClick={() => setLevel(value)} className={pill(level === value)}>{label}</button>)}
          </div>
        </fieldset>
        {level === "school" && (
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <label className="text-sm font-medium text-slate-700">Board
              <input className={field} list="boards" value={board} onChange={(e) => setBoard(e.target.value)} maxLength={60} />
              <datalist id="boards"><option value="CBSE" /><option value="ICSE" /><option value="State board" /></datalist>
            </label>
            <label className="text-sm font-medium text-slate-700">Class
              <select className={field} value={grade} onChange={(e) => setGrade(e.target.value)}>{Array.from({ length: 12 }, (_, i) => i + 1).map((g) => <option key={g} value={g}>Class {g}</option>)}</select>
            </label>
          </div>
        )}
        {level === "college" && (
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <label className="text-sm font-medium text-slate-700">Course
              <input className={field} list="courses" value={course} onChange={(e) => setCourse(e.target.value)} maxLength={60} />
              <datalist id="courses"><option value="B.Tech" /><option value="B.E." /><option value="BCA" /><option value="B.Sc" /><option value="Diploma" /></datalist>
            </label>
            <label className="text-sm font-medium text-slate-700">Branch
              <input className={field} list="branches" value={branch} onChange={(e) => setBranch(e.target.value)} maxLength={60} />
              <datalist id="branches"><option value="CSE" /><option value="IT" /><option value="ECE" /><option value="EE" /><option value="ME" /><option value="CE" /></datalist>
            </label>
            <label className="text-sm font-medium text-slate-700">Year
              <select className={field} value={year} onChange={(e) => setYear(e.target.value)}>{[1, 2, 3, 4, 5].map((y) => <option key={y} value={y}>Year {y}</option>)}</select>
            </label>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="font-display text-xl font-semibold">Pick your study packs</h2>
        <p className="mt-1 text-sm text-slate-600">Each pack is one subject with topics, practice questions, notes and a mock exam. The ones that fit what you study are ticked. You can add or remove packs later in the Library.</p>
        {ranked.length === 0 ? <div className="mt-4"><Notice tone="rose">No study packs came with this copy of Mentiq. Check the packs folder.</Notice></div> : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {ranked.map((p) => {
              const on = chosen.includes(p.id);
              return (
                <button key={p.id} type="button" aria-pressed={on} onClick={() => togglePack(p.id)} className={cn("rounded-xl border p-4 text-left transition", on ? "border-indigo-600 bg-indigo-50" : "border-slate-300 bg-white hover:bg-slate-50")}>
                  <span className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">{on ? "✓ " : ""}{p.name}{p.fit > 0 && <Badge tone="indigo">Fits you</Badge>}</span>
                  <span className="mt-1 block text-sm text-slate-600">{[p.label, `${p.counts.concepts} topics`, `${p.counts.questions} questions`].filter(Boolean).join(" · ")}</span>
                </button>
              );
            })}
          </div>
        )}
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">Exam you&apos;re preparing for (optional)
            <input name="exam" className={field} list="exams" placeholder={level === "school" ? "e.g. CBSE Class 10 board exam" : "e.g. end-semester exam"} maxLength={80} />
            <datalist id="exams"><option value="End-semester exam" /><option value="Sessional / mid-term" /><option value="GATE" /><option value="Board exam" /><option value="School term exam" /></datalist>
          </label>
          <label className="text-sm font-medium text-slate-700">Target score (optional)
            <input name="targetScore" type="number" min="1" max="100" placeholder="e.g. 85" className={field} />
          </label>
        </div>
        <fieldset className="mt-5">
          <legend className="text-sm font-medium text-slate-700">How confident do you feel about these subjects right now?</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {CONFIDENCE.map((label, i) => <button key={label} type="button" aria-pressed={confidence === i + 1} onClick={() => setConfidence(i + 1)} className={pill(confidence === i + 1)}>{label}</button>)}
          </div>
        </fieldset>
      </Card>

      <Card>
        <h2 className="font-display text-xl font-semibold">Your goals</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {GOALS.map((goal) => (
            <button key={goal} type="button" aria-pressed={goals.includes(goal)} onClick={() => toggleGoal(goal)} className={cn("rounded-full border px-4 py-2 text-sm font-medium transition", goals.includes(goal) ? "border-indigo-600 bg-indigo-50 text-indigo-700" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50")}>{goals.includes(goal) ? "✓ " : ""}{goal}</button>
          ))}
        </div>
        <fieldset className="mt-6">
          <legend className="text-sm font-medium text-slate-700">Preferred learning pace</legend>
          <div className="mt-2 grid gap-3 sm:grid-cols-3">
            {PACES.map(([value, label, body]) => (
              <button key={value} type="button" aria-pressed={pace === value} onClick={() => setPace(value)} className={cn("rounded-xl border p-4 text-left transition", pace === value ? "border-indigo-600 bg-indigo-50" : "border-slate-300 bg-white hover:bg-slate-50")}>
                <span className="block font-semibold text-slate-900">{label}</span><span className="block text-sm text-slate-600">{body}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <label className="text-sm font-medium text-slate-700">Study time per day
            <select name="dailyMinutes" className={field} defaultValue="45">{[20, 30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select>
          </label>
          <label className="text-sm font-medium text-slate-700">Weekly goal (questions)
            <select name="weeklyGoal" className={field} defaultValue="30">{[15, 30, 50, 80].map((m) => <option key={m} value={m}>{m} questions</option>)}</select>
          </label>
          <label className="text-sm font-medium text-slate-700">Sample class code (optional)
            <input name="joinCode" className={field} placeholder="10A-PHY joins the sample class" maxLength={24} />
          </label>
        </div>
      </Card>

      {error && <Notice tone="rose">{error}</Notice>}
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-slate-500">Next: a short check-up on your first pack, so practice starts at the right level.</p>
        <Button type="submit" disabled={busy} className="px-6">{busy ? "Setting up…" : "Continue"}</Button>
      </div>
    </form>
  );
}
