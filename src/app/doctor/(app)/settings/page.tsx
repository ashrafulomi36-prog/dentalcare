import { SettingsForm } from "@/components/doctor/settings-form";
import { PageHeader } from "@/components/ui/misc";
import { getSettings, portraitUrl } from "@/lib/settings";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const s = await getSettings();
  return (
    <>
      <PageHeader title="Settings" description="Edit the public website and booking rules — no code required." />
      <SettingsForm initial={s} portraitUrl={portraitUrl(s.portrait_path)} />
    </>
  );
}
