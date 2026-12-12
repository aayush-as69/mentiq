import { SettingsWorkspace } from "@/components/settings/SettingsWorkspace";
import { PageHeader } from "@/components/ui/primitives";
import { getSecretProtectionSummary } from "@/lib/keychain";
import { getLocalUser } from "@/lib/localUser";
import { hasCloudApiKey, readSettings } from "@/lib/settings";
import { getStorageUsage } from "@/lib/storage";
import { listBackups } from "@/services/backup";
import { getStudentProfile } from "@/services/students";

export const metadata = { title: "Settings & Privacy" };

export default async function SettingsPage() {
  const user = await getLocalUser();
  const [profile, backups] = await Promise.all([getStudentProfile(user.id), listBackups()]);
  const settings = readSettings();
  const storage = getStorageUsage();

  return (
    <>
      <PageHeader
        eyebrow="Settings, Privacy & Local Data"
        title="Your local workspace & backups"
        description="Manage strict Offline Mode, Ed25519 signature enforcement, sealed local secrets, appearance, optional AI providers, and verified workspace backups."
      />
      <SettingsWorkspace
        initialSettings={settings}
        hasCloudApiKey={hasCloudApiKey()}
        secretProtection={getSecretProtectionSummary()}
        storage={storage}
        profile={profile}
        userName={user.name}
        initialBackups={backups}
      />
    </>
  );
}
