import { PackStudioEditor } from "@/components/studio/PackStudioEditor";
import { PageHeader } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { readBundledCatalog } from "@/packs/install";
import { PRESET_OVERLAYS } from "@/packs/overlays";
import { listStudioPacks, getPublicAuthorSigningInfo } from "@/services/studio";

export const metadata = { title: "Pack Studio" };

export default async function StudioPage() {
  const user = await getLocalUser();
  const [projects, catalog] = await Promise.all([listStudioPacks(user.id), Promise.resolve(readBundledCatalog())]);
  const signingInfo = getPublicAuthorSigningInfo();

  const serialized = projects.map((p) => ({
    ...p,
    createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
    updatedAt: p.updatedAt instanceof Date ? p.updatedAt.toISOString() : p.updatedAt,
  }));

  return (
    <>
      <PageHeader
        eyebrow="Pack Studio"
        title="Visual study pack authoring"
        description="Build personal packs from scratch, fork installed packs without overwriting originals, apply university curriculum overlays, validate, and export .mentiqpack archives."
      />
      <PackStudioEditor
        initialProjects={serialized}
        sourceCatalog={(catalog.packs ?? []).map((p) => ({ id: p.id, name: p.name }))}
        overlays={PRESET_OVERLAYS}
        initialSigningInfo={signingInfo}
      />
    </>
  );
}
