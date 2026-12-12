import Link from "next/link";
import { notFound } from "next/navigation";
import { Markdown } from "@/components/library/Markdown";
import { ImageOcrPanel } from "@/components/library/ImageOcrPanel";
import { NoteEditor } from "@/components/library/NoteForm";
import { NoteFlashcardWidget } from "@/components/library/NoteFlashcardWidget";
import { PrintButton } from "@/components/library/PrintButton";
import { PdfViewer } from "@/components/library/PdfViewer";
import { Badge, Card, Notice, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { formatBytes, subjectsWithTopics } from "@/lib/shelf";
import { getItem, getNoteGraph, listAnnotations, listNoteVersions } from "@/services/notes";

export const metadata = { title: "Knowledge Item" };

export default async function NotePage({ params }) {
  const { id: raw } = await params;
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  const user = await getLocalUser();
  const item = await getItem(user.id, id).catch((e) => (e?.status === 404 ? null : Promise.reject(e)));
  if (!item) notFound();

  const [subjects, graph, versions, annotations] = await Promise.all([
    subjectsWithTopics(),
    getNoteGraph(user.id, item),
    item.kind === "note" ? listNoteVersions(user.id, item.id) : Promise.resolve([]),
    item.isPdf ? listAnnotations(user.id, item.id) : Promise.resolve([]),
  ]);
  const where = [item.subjectName, item.conceptName, item.collection].filter(Boolean).join(" · ");

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Link href="/notes" className="hover:underline">Knowledge Workspace</Link>}
        title={item.title}
        description={where || "Not filed under a subject yet."}
        actions={
          <div className="flex items-center gap-2">
            {item.isBookmarked && <Badge tone="amber">Bookmarked</Badge>}
            {item.kind === "note" && <PrintButton />}
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          {item.kind === "note" && (
            <Card>
              {item.body?.trim() ? (
                <Markdown source={item.body} noteTargets={graph.titleMap} />
              ) : (
                <p className="text-sm text-[var(--text-muted)]">This note is empty. Write content using the editor on the right.</p>
              )}
            </Card>
          )}

          {item.kind === "file" && item.isPdf && (
            <>
              {item.ocrRequired && (
                <Notice tone="amber" title="OCR required for text search">
                  This PDF has no extractable text layer (scanned images). Read/annotate below or click <strong>Run offline OCR</strong> in the viewer bar to extract text locally with zero internet calls.
                </Notice>
              )}
              <PdfViewer
                itemId={item.id}
                fileName={item.fileName}
                initialPage={Number(item.readingPosition?.page) || 1}
                initialAnnotations={annotations}
                ocrRequired={Boolean(item.ocrRequired)}
              />
            </>
          )}

          {item.kind === "file" && !item.isPdf && (
            <Card>
              <p className="text-sm text-[var(--text-primary)]">
                {item.fileName} · {formatBytes(item.size)}
              </p>
              {item.body && <p className="mt-2 text-sm text-[var(--text-secondary)]">{item.body}</p>}
              <div className="mt-3 flex gap-4 text-sm">
                {item.viewable && (
                  <a className="font-medium text-[var(--accent-forest)] hover:underline" href={`/api/notes/${item.id}/file`} target="_blank" rel="noopener">
                    Open raw file
                  </a>
                )}
                <a className="font-medium text-[var(--accent-forest)] hover:underline" href={`/api/notes/${item.id}/file?download=1`}>
                  Download
                </a>
              </div>
              {item.mime?.startsWith("image/") && item.viewable && (
                <div className="mt-4 space-y-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/notes/${item.id}/file`} alt={item.title} className="max-h-[70vh] rounded-lg border border-[var(--border-subtle)]" />
                  <ImageOcrPanel itemId={item.id} ocrRequired={Boolean(item.ocrRequired)} hasText={Boolean(item.extractedText)} />
                </div>
              )}
              {item.extractedText && (
                <pre className="mt-4 max-h-96 overflow-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3 font-mono text-xs text-[var(--text-secondary)]">
                  {item.extractedText}
                </pre>
              )}
            </Card>
          )}

          {item.kind === "link" && (
            <Card>
              <a className="break-all font-medium text-[var(--accent-forest)] hover:underline" href={item.url} target="_blank" rel="noopener noreferrer">
                {item.url} ↗
              </a>
              {item.body && <p className="mt-2 text-sm text-[var(--text-secondary)]">{item.body}</p>}
            </Card>
          )}

          {/* Internal Note Links & Backlinks */}
          {(graph.backlinks.length > 0 || graph.outgoing.length > 0 || item.conceptSlug) && (
            <Card>
              <SectionTitle>Connections & backlinks</SectionTitle>
              <div className="space-y-3 text-sm">
                {item.conceptSlug && (
                  <p className="text-[var(--text-secondary)]">
                    Linked concept:{" "}
                    <Link className="font-medium text-[var(--accent-forest)] hover:underline" href={`/topics/${item.conceptSlug}`}>
                      {item.conceptName}
                    </Link>
                  </p>
                )}
                {graph.outgoing.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-[var(--text-muted)]">Links to:</p>
                    <div className="mt-1 flex flex-wrap gap-2">
                      {graph.outgoing.map((o) => (
                        <Link
                          key={o.title}
                          href={o.id ? `/notes/${o.id}` : `/notes?q=${encodeURIComponent(o.title)}`}
                          className="rounded bg-[var(--accent-sage-soft)] px-2 py-0.5 text-xs font-medium text-[var(--accent-forest)] hover:underline"
                        >
                          [[{o.title}]]
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
                {graph.backlinks.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-[var(--text-muted)]">Referenced by (backlinks):</p>
                    <ul className="mt-1 space-y-1">
                      {graph.backlinks.map((b) => (
                        <li key={b.id}>
                          <Link href={`/notes/${b.id}`} className="text-xs font-medium text-[var(--accent-forest)] hover:underline">
                            ← {b.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </Card>
          )}
        </div>

        <aside className="space-y-4 print:hidden">
          <Card className="space-y-4">
            <SectionTitle>Edit &amp; Metadata</SectionTitle>
            <NoteEditor item={item} subjects={subjects} versions={versions} />
            <NoteFlashcardWidget
              noteId={item.id}
              noteTitle={item.title}
              subjectId={item.subjectId}
              conceptSlug={item.conceptSlug}
              defaultBack={item.body || item.extractedText || ""}
            />
          </Card>
        </aside>
      </div>
    </div>
  );
}
