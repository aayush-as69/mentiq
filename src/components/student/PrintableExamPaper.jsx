"use client";

import { useState } from "react";
import { Button, Card } from "@/components/ui/primitives";

export function PrintableExamPaper({ title, responses = [], marksObtained, maxMarks }) {
  const [open, setOpen] = useState(false);

  if (!responses.length) return null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 print:hidden">
        <Button type="button" variant="secondary" onClick={() => setOpen((v) => !v)}>
          {open ? "Hide printable paper & key" : "Printable paper & answer sheet"}
        </Button>
        {open && (
          <Button type="button" onClick={() => window.print()}>
            Print / Save PDF
          </Button>
        )}
      </div>

      {open && (
        <Card className="space-y-6 bg-white p-6 text-black print:border-none print:p-0 print:shadow-none">
          <div className="border-b border-neutral-300 pb-3">
            <h2 className="font-serif text-xl font-bold">{title}</h2>
            <p className="text-xs text-neutral-600">
              Marks obtained: {marksObtained ?? "—"} / {maxMarks ?? "—"} · Total items: {responses.length}
            </p>
          </div>
          <ol className="list-decimal space-y-4 pl-5 text-sm">
            {responses.map((r) => (
              <li key={r.questionId} className="space-y-1">
                <p className="font-medium whitespace-pre-line">
                  {r.prompt} <span className="text-xs text-neutral-500">[{r.concept} · {r.maxMarks}m]</span>
                </p>
                <p className="text-xs">
                  <strong>Your response:</strong> {r.yourAnswer} · <strong>Expected:</strong> {r.correctAnswer} (
                  {r.isCorrect ? "Correct" : "Incorrect"} · {r.timeSeconds}s)
                </p>
                {r.explanation && <p className="text-xs text-neutral-600">{r.explanation}</p>}
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
  );
}
