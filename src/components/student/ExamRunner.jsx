"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { QuestionCard } from "@/components/student/QuestionCard";
import { Button, Card, Notice } from "@/components/ui/primitives";
import { api } from "@/lib/client";
import { cn } from "@/lib/format";

const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export function ExamRunner({
  attemptId,
  examTitle = "Examination",
  questions,
  endsAt,
  initialAnswers,
  initialMarked,
  initialTimeSpent = {},
}) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState(initialAnswers);
  const [marked, setMarked] = useState(initialMarked);
  const [remaining, setRemaining] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [printMode, setPrintMode] = useState(false);

  const timeSpentRef = useRef({ ...initialTimeSpent });
  const qStartedAtRef = useRef(0);
  const latestRef = useRef({ answers: initialAnswers, marked: initialMarked });
  const submittedOnceRef = useRef(false);

  const currentQuestion = questions[index];

  // Record elapsed seconds for the current question safely in handlers/effects (never in render)
  const flushCurrentTime = useCallback((qId) => {
    if (!qId || !qStartedAtRef.current) return;
    const elapsed = Math.max(0, Math.round((Date.now() - qStartedAtRef.current) / 1000));
    timeSpentRef.current[String(qId)] = (Number(timeSpentRef.current[String(qId)]) || 0) + elapsed;
    qStartedAtRef.current = Date.now();
  }, []);

  const submit = useCallback(async () => {
    if (submittedOnceRef.current) return;
    submittedOnceRef.current = true;
    flushCurrentTime(questions[index]?.id);
    setSubmitting(true);
    setError("");
    try {
      const { redirect } = await api(`/api/exam/${attemptId}/submit`, {
        method: "POST",
        body: {
          answers: latestRef.current.answers,
          marked: latestRef.current.marked,
          timeSpentByQuestion: timeSpentRef.current,
        },
      });
      router.push(redirect);
      router.refresh();
    } catch (e) {
      submittedOnceRef.current = false;
      setError(e.message);
      setSubmitting(false);
    }
  }, [attemptId, flushCurrentTime, index, questions, router]);

  useEffect(() => {
    qStartedAtRef.current = Date.now();
    const tick = () => {
      const sec = Math.max(0, Math.floor((endsAt - Date.now()) / 1000));
      setRemaining(sec);
      if (sec === 0) submit();
    };
    const startTimer = setTimeout(tick, 0);
    const interval = setInterval(tick, 1000);
    return () => {
      clearTimeout(startTimer);
      clearInterval(interval);
    };
  }, [endsAt, submit]);

  const persistProgress = useCallback(() => {
    flushCurrentTime(currentQuestion?.id);
    api(`/api/exam/${attemptId}`, {
      method: "PATCH",
      body: {
        answers: latestRef.current.answers,
        marked: latestRef.current.marked,
        timeSpentByQuestion: timeSpentRef.current,
      },
    })
      .then(() => setSaveError(""))
      .catch((e) => setSaveError(`Progress autosave warning: ${e.message}`));
  }, [attemptId, currentQuestion?.id, flushCurrentTime]);

  const go = useCallback((nextIdx) => {
    persistProgress();
    qStartedAtRef.current = Date.now();
    setIndex(nextIdx);
  }, [persistProgress]);

  useEffect(() => {
    if (submitting) return undefined;
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) return;
      if (e.key === "ArrowLeft" && index > 0) {
        e.preventDefault();
        go(index - 1);
      } else if (e.key === "ArrowRight" && index < questions.length - 1) {
        e.preventDefault();
        go(index + 1);
      } else if (e.key === "Escape" && confirming) {
        setConfirming(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [submitting, index, questions.length, confirming, go]);

  const updateAnswer = (qId, value) => {
    setAnswers((prev) => {
      const next = { ...prev, [qId]: value };
      latestRef.current = { answers: next, marked: latestRef.current.marked };
      return next;
    });
  };

  const toggleMark = () => {
    setMarked((prev) => {
      const next = prev.includes(currentQuestion.id)
        ? prev.filter((x) => x !== currentQuestion.id)
        : [...prev, currentQuestion.id];
      latestRef.current = { answers: latestRef.current.answers, marked: next };
      return next;
    });
  };

  const answeredCount = questions.filter((q) => (answers[q.id] ?? "").trim()).length;
  const low = remaining !== null && remaining < 300;

  if (submitting) {
    return (
      <Card className="mx-auto max-w-lg py-12 text-center" role="status">
        <div className="mx-auto mb-4 h-9 w-9 animate-spin rounded-full border-4 border-[var(--border-subtle)] border-t-[var(--accent-forest)]" />
        <h2 className="font-serif text-2xl font-semibold text-[var(--text-primary)]">Scoring examination…</h2>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">Updating unit breakdown, mastery estimates, and mistake notebook.</p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {printMode && (
        <Card className="space-y-4 bg-white text-black print:border-none print:shadow-none">
          <div className="flex items-center justify-between border-b pb-3 print:hidden">
            <h2 className="font-serif text-lg font-semibold">Printable Question Paper: {examTitle}</h2>
            <div className="flex gap-2">
              <Button type="button" onClick={() => window.print()}>
                Print paper
              </Button>
              <Button type="button" variant="secondary" onClick={() => setPrintMode(false)}>
                Close paper view
              </Button>
            </div>
          </div>
          <ol className="space-y-4 pl-5 text-sm list-decimal">
            {questions.map((q) => (
              <li key={q.id} className="space-y-1.5">
                <p className="font-medium whitespace-pre-line">
                  {q.prompt} <span className="text-xs text-neutral-500">[{q.marks ?? 1} mark{(q.marks ?? 1) === 1 ? "" : "s"}]</span>
                </p>
                {q.options?.length > 0 && (
                  <ul className="grid gap-1 pl-4 sm:grid-cols-2">
                    {q.options.map((o) => (
                      <li key={o.id}>
                        <strong>{o.id}.</strong> {o.text}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </Card>
      )}

      <div className={cn("grid gap-6 lg:grid-cols-4", printMode && "print:hidden")}>
        <div className="lg:col-span-3">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-[var(--text-secondary)]">
              Question {index + 1} of {questions.length}
              {currentQuestion.chapterName ? ` · ${currentQuestion.chapterName}` : ""}
            </p>
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={() => setPrintMode((v) => !v)} className="text-xs">
                {printMode ? "Hide paper" : "Printable paper"}
              </Button>
              <p
                className={cn(
                  "rounded-lg px-3 py-1 font-mono text-base font-semibold tabular-nums",
                  low
                    ? "bg-[var(--accent-crimson-soft)] text-[var(--accent-crimson)]"
                    : "bg-[var(--accent-forest)] text-[var(--text-on-accent)]",
                )}
                role="timer"
                aria-label="Time remaining"
              >
                {remaining === null ? "--:--" : clock(remaining)}
              </p>
            </div>
          </div>

          <Card key={currentQuestion.id} className="p-6 sm:p-8">
            <QuestionCard
              question={currentQuestion}
              answer={answers[currentQuestion.id] ?? ""}
              onAnswer={(a) => updateAnswer(currentQuestion.id, a)}
              showReasoning={false}
              showConfidence={false}
              showMeta={false}
            />
          </Card>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <Button variant="secondary" disabled={index === 0} onClick={() => go(index - 1)}>
                ← Previous
              </Button>
              <Button variant="secondary" disabled={index === questions.length - 1} onClick={() => go(index + 1)}>
                Next →
              </Button>
            </div>
            <Button
              variant={marked.includes(currentQuestion.id) ? "primary" : "secondary"}
              onClick={toggleMark}
              aria-pressed={marked.includes(currentQuestion.id)}
            >
              {marked.includes(currentQuestion.id) ? "⚑ Marked for review" : "⚐ Mark for review"}
            </Button>
          </div>
        </div>

        <aside className="space-y-4" aria-label="Question navigation">
          <Card>
            <p className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
              {answeredCount} / {questions.length} answered
            </p>
            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, i) => {
                const done = (answers[q.id] ?? "").trim();
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => go(i)}
                    aria-label={`Question ${i + 1}${done ? ", answered" : ""}${marked.includes(q.id) ? ", marked" : ""}`}
                    aria-current={i === index}
                    className={cn(
                      "relative h-9 rounded-lg border text-sm font-semibold transition",
                      i === index ? "border-[var(--accent-forest)] ring-2 ring-[var(--accent-sage)]" : "border-[var(--border-subtle)]",
                      done
                        ? "bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                        : "bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]",
                    )}
                  >
                    {i + 1}
                    {marked.includes(q.id) && (
                      <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-[var(--accent-ochre)]" />
                    )}
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-[var(--text-muted)]">Filled = answered · ochre dot = marked for review</p>
          </Card>

          {error && <Notice tone="crimson">{error}</Notice>}
          {saveError && <Notice tone="ochre">{saveError}</Notice>}

          {!confirming ? (
            <Button variant="primary" className="w-full" onClick={() => setConfirming(true)}>
              Submit exam
            </Button>
          ) : (
            <Card className="border-[var(--accent-ochre)] bg-[var(--accent-ochre-soft)]">
              <p className="text-sm font-semibold text-[var(--text-primary)]">Confirm exam submission?</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {questions.length - answeredCount} unanswered{marked.length ? `, ${marked.length} marked` : ""}. Answers lock once submitted.
              </p>
              <div className="mt-3 flex gap-2">
                <Button variant="secondary" className="flex-1" onClick={() => setConfirming(false)}>
                  Keep working
                </Button>
                <Button className="flex-1" onClick={submit}>
                  Submit now
                </Button>
              </div>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
