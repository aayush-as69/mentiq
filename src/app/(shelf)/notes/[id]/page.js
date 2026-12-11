import Link from "next/link";
import { notFound } from "next/navigation";
import { Markdown } from "@/components/library/Markdown";
import { NoteEditor } from "@/components/library/NoteForm";
import { PrintButton } from "@/components/library/PrintButton";
import { Card, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { formatBytes, subjectsWithTopics } from "@/lib/shelf";
import { getItem } from "@/services/notes";

export const metadata = { title: "Note" };

export default async function NotePage({ params }) {
  const { id: raw } = await params;
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  const user = await getLocalUser();
  const item = await getItem(user.id, id).catch((e) => (e?.status === 404 ? null : Promise.reject(e)));
  if (!item) notFound();
  const subjects = await subjectsWithTopics();
  const where = [item.subjectName, item.conceptName].filter(Boolean).join(" · ");

  return (
    <>
      <PageHeader eyebrow={<Link href="/notes" className="hover:underline">My notes</Link>} title={item.title}
        description={where || "Not filed under a subject yet."}
        actions={item.kind === "note" ? <PrintButton /> : null} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          {item.kind === "note" && <Card>{item.body?.trim() ? <Markdown source={item.body} /> : <p className="text-sm text-slate-500">This note is empty. Write it in the form on this page.</p>}</Card>}
          {item.kind === "file" && (
            <Card>
              <p className="text-sm text-slate-700">{item.fileName} · {formatBytes(item.size)}</p>
              {item.body && <p className="mt-2 text-sm text-slate-600">{item.body}</p>}
              <div className="mt-3 flex gap-4 text-sm">
                {item.viewable && <a className="font-medium text-indigo-700 hover:underline" href={`/api/notes/${item.id}/file`} target="_blank" rel="noopener">Open</a>}
                <a className="font-medium text-indigo-700 hover:underline" href={`/api/notes/${item.id}/file?download=1`}>Download</a>
              </div>
              {item.mime?.startsWith("image/") && item.viewable && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/notes/${item.id}/file`} alt={item.title} className="mt-4 max-h-[70vh] rounded-xl border border-slate-200" />
              )}
            </Card>
          )}
          {item.kind === "link" && (
            <Card>
              <a className="break-all font-medium text-indigo-700 hover:underline" href={item.url} target="_blank" rel="noopener noreferrer">{item.url}</a>
              {item.body && <p className="mt-2 text-sm text-slate-600">{item.body}</p>}
            </Card>
          )}
          {item.conceptSlug && <p className="text-sm text-slate-600">This is filed under <Link className="font-medium text-indigo-700 hover:underline" href={`/topics/${item.conceptSlug}`}>{item.conceptName}</Link>, where the pack&apos;s notes and practice for that topic are.</p>}
        </div>
        <aside className="print:hidden">
          <Card>
            <SectionTitle>Edit</SectionTitle>
            <NoteEditor item={item} subjects={subjects} />
          </Card>
        </aside>
      </div>
    </>
  );
}
