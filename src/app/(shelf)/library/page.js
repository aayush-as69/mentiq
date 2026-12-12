import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import Link from "next/link";
import { ImportPackForm, InstallButton, InstalledPackActions, OnlineCatalog, TrustedKeyManager } from "@/components/library/PackControls";
import { Badge, Card, Notice, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { isOfflineMode } from "@/lib/settings";
import { catalogUrl } from "@/packs/install";
import { TRUSTED_OFFICIAL_KEYS, loadTrustedKeys } from "@/packs/signing";
import { verifyReleaseLog } from "@/packs/transparency";
import { getLibrary } from "@/services/packs";
import { getSyllabus } from "@/services/syllabus";

export const metadata = { title: "Study Pack Library" };

const REVIEW_TONE = { official: "emerald", reviewed: "sky", community: "amber", personal: "slate" };
const one = (v) => (Array.isArray(v) ? v[0] : v);

export default async function LibraryPage({ searchParams }) {
  const sp = await searchParams;
  const q = String(one(sp.q) ?? "").trim().toLowerCase();
  const levelFilter = String(one(sp.level) ?? "").trim().toLowerCase();
  const statusFilter = String(one(sp.status) ?? "").trim().toLowerCase();
  const institutionFilter = String(one(sp.institution) ?? "").trim().toLowerCase();
  const branchFilter = String(one(sp.branch) ?? "").trim().toLowerCase();
  const languageFilter = String(one(sp.language) ?? "").trim().toLowerCase();

  const user = await getLocalUser();
  const [library, syllabus] = await Promise.all([getLibrary(user.id), getSyllabus()]);
  const trustedKeysMap = loadTrustedKeys();
  const releaseStatus = (() => {
    try {
      const logPath = path.join(/*turbopackIgnore: true*/ process.cwd(), "packs", "release-log.json");
      if (!existsSync(/*turbopackIgnore: true*/ logPath)) return null;
      return verifyReleaseLog(JSON.parse(readFileSync(/*turbopackIgnore: true*/ logPath, "utf8")));
    } catch {
      return null;
    }
  })();
  const trustedKeyList = Object.entries(trustedKeysMap).map(([keyId, publicKey]) => ({
    keyId,
    publicKey,
    builtin: Boolean(TRUSTED_OFFICIAL_KEYS[keyId]),
  }));

  const counts = (subjectId) => {
    const concepts = syllabus.concepts.filter((c) => c.subjectId === subjectId).length;
    const questions = syllabus.questions.filter((qItem) => qItem.subjectId === subjectId).length;
    return `${concepts} concepts · ${questions} questions`;
  };

  const allPacks = [...library.installed, ...library.bundled, ...library.cached];
  const distinctInstitutions = [...new Set(allPacks.map((p) => p.audience?.university || p.audience?.board || p.audience?.course).filter(Boolean))].sort();
  const distinctBranches = [...new Set(allPacks.map((p) => p.audience?.branch).filter(Boolean))].sort();
  const distinctLanguages = [...new Set(allPacks.map((p) => p.audience?.language || "English").filter(Boolean))].sort();

  const offline = isOfflineMode();
  const onlineEnabled = Boolean(catalogUrl()) && !offline;

  const filterPack = (p) => {
    const aud = p.audience ?? {};
    if (q) {
      const hay = `${p.name} ${p.description ?? ""} ${p.label ?? ""} ${p.author ?? ""} ${aud.university ?? ""} ${aud.board ?? ""} ${aud.course ?? ""} ${aud.programme ?? ""} ${aud.branch ?? ""} ${aud.semester ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (levelFilter && String(aud.level ?? "").toLowerCase() !== levelFilter) return false;
    if (statusFilter && String(p.reviewStatus ?? "official").toLowerCase() !== statusFilter) return false;
    if (institutionFilter) {
      const inst = String(aud.university || aud.board || aud.course || "").toLowerCase();
      if (inst !== institutionFilter) return false;
    }
    if (branchFilter && String(aud.branch ?? "").toLowerCase() !== branchFilter) return false;
    if (languageFilter && String(aud.language || "English").toLowerCase() !== languageFilter) return false;
    return true;
  };

  const installed = library.installed.filter(filterPack);
  const bundled = library.bundled.filter(filterPack);

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Library"
        title="Study pack catalogue"
        description="Discover, verify, install, update, and export standalone study packs (.mentiqpack and .json). All installed packs work 100% offline."
      />

      {!library.installed.length && (
        <Notice title="Add a pack to begin">
          Install a bundled study pack below, import a <code>.mentiqpack</code> or <code>.json</code> file, or create your own in Pack Studio.
        </Notice>
      )}

      {library.updatesAvailable?.length > 0 && (
        <Notice tone="amber" title="Bundled updates available">
          Newer versions are bundled for:{" "}
          {library.updatesAvailable.map((u) => `${u.name} (v${u.installedVersion} → v${u.version})`).join(", ")}. Review pack details or import updates while keeping mastery progress.
        </Notice>
      )}

      {/* Multi-facet Search & Filter bar */}
      <form action="/library" className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <input
          type="search"
          name="q"
          defaultValue={one(sp.q) ?? ""}
          placeholder="Search subject, topic, syllabus…"
          className="min-w-[200px] flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm"
        />
        <select name="level" defaultValue={levelFilter} aria-label="Filter by academic level" className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs">
          <option value="">All levels</option>
          <option value="school">School</option>
          <option value="college">College / B.Tech</option>
          <option value="university">University</option>
          <option value="competitive">Competitive</option>
          <option value="independent">Independent</option>
        </select>
        <select name="institution" defaultValue={institutionFilter} aria-label="Filter by board, university or programme" className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs">
          <option value="">All boards / programmes</option>
          {distinctInstitutions.map((inst) => (
            <option key={inst} value={inst.toLowerCase()}>
              {inst}
            </option>
          ))}
        </select>
        <select name="branch" defaultValue={branchFilter} aria-label="Filter by branch" className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs">
          <option value="">All branches</option>
          {distinctBranches.map((br) => (
            <option key={br} value={br.toLowerCase()}>
              {br}
            </option>
          ))}
        </select>
        <select name="status" defaultValue={statusFilter} aria-label="Filter by review status" className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs">
          <option value="">All tiers</option>
          <option value="official">Official</option>
          <option value="reviewed">Reviewed</option>
          <option value="community">Community</option>
          <option value="personal">Personal</option>
        </select>
        {distinctLanguages.length > 1 && (
          <select name="language" defaultValue={languageFilter} aria-label="Filter by language" className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs">
            <option value="">All langs</option>
            {distinctLanguages.map((lang) => (
              <option key={lang} value={lang.toLowerCase()}>
                {lang}
              </option>
            ))}
          </select>
        )}
        <button className="rounded-lg bg-[var(--accent-forest)] px-4 py-1.5 text-xs font-medium text-[var(--text-on-accent)]">
          Filter
        </button>
      </form>

      {/* Installed Packs */}
      <section>
        <SectionTitle>Installed packs ({installed.length})</SectionTitle>
        {installed.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No matching packs installed.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {installed.map((p) => (
              <Card key={p.packId} className={p.active ? "border-[var(--accent-forest)]" : undefined}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/library/${p.packId}`} className="font-display text-lg font-semibold text-[var(--text-primary)] hover:underline">
                      {p.name}
                    </Link>
                    <Badge tone={REVIEW_TONE[p.reviewStatus] ?? "slate"}>{p.reviewStatus || "official"}</Badge>
                  </div>
                  <span className="text-xs text-[var(--text-muted)]">v{p.version} · {p.source}</span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {[p.label || p.curriculum, counts(p.subjectId)].filter(Boolean).join(" · ")}
                </p>
                {p.description && <p className="mt-2 text-sm text-[var(--text-secondary)]">{p.description}</p>}
                <p className="mt-2 text-xs text-[var(--text-muted)]">By {p.author} · {p.licence} licence</p>
                <div className="mt-4">
                  <InstalledPackActions
                    packId={p.packId}
                    subjectId={p.subjectId}
                    name={p.name}
                    active={p.active}
                    canRollback={p.canRollback}
                  />
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Bundled / Recommended Packs */}
      {bundled.length > 0 && (
        <section>
          <SectionTitle hint="Shipped locally with mentiq — installs immediately offline">Recommended & bundled packs</SectionTitle>
          <div className="grid gap-4 md:grid-cols-2">
            {bundled.map((p) => (
              <Card key={p.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/library/${p.id}`} className="font-display text-lg font-semibold text-[var(--text-primary)] hover:underline">
                      {p.name}
                    </Link>
                    <Badge tone={REVIEW_TONE[p.reviewStatus] ?? "emerald"}>{p.reviewStatus || "official"}</Badge>
                    {p.fit > 0 && <Badge tone="amber">Matches profile</Badge>}
                  </div>
                  <span className="text-xs text-[var(--text-muted)]">v{p.version}</span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {[p.label, `${p.counts.concepts} concepts`, `${p.counts.questions} questions`, p.counts.notes ? `${p.counts.notes} notes` : null].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-2 text-sm text-[var(--text-secondary)]">{p.description}</p>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <InstallButton packId={p.id} />
                  <Link href={`/library/${p.id}`} className="text-xs font-medium text-[var(--accent-forest)] hover:underline">
                    Preview syllabus →
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <SectionTitle>Import or update from file</SectionTitle>
          <p className="mb-3 text-xs text-[var(--text-secondary)]">
            Install or update from a shared <code>.mentiqpack</code> archive or <code>.json</code> pack. Every archive is verified in an isolated staging area against schemas, cyclic graphs, Ed25519 signatures (if present), and checksums before installation.
          </p>
          <ImportPackForm installedPacks={library.installed} />
        </Card>

        <Card>
          <SectionTitle>Public catalogue</SectionTitle>
          {onlineEnabled || offline ? (
            <OnlineCatalog offlineMode={offline} cachedPacks={library.cached} />
          ) : (
            <p className="text-sm text-[var(--text-muted)]">
              Online catalogue is disabled via <code>MENTIQ_CATALOG_URL=off</code>. Local file imports still work.
            </p>
          )}
        </Card>
      </div>

      <Card>
        <SectionTitle hint="Optional cryptographic trust anchors for signed community or university releases">
          Publisher Signature Keys (Ed25519)
        </SectionTitle>
        {releaseStatus && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-2 text-xs">
            <Badge tone={releaseStatus.valid ? "emerald" : "rose"}>
              {releaseStatus.valid ? "Transparency Log Verified" : "Transparency Log Tampered"}
            </Badge>
            <span className="font-mono text-[var(--text-secondary)]">
              {releaseStatus.totalEntries} entries · head {releaseStatus.headHash.slice(0, 16)}…
            </span>
          </div>
        )}
        <TrustedKeyManager initialKeys={trustedKeyList} />
      </Card>
    </div>
  );
}
