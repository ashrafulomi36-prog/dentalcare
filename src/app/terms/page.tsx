import { LegalPage } from "@/components/shared/legal";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Terms" };

export default async function Terms() {
  const s = await getSettings();
  return (
    <LegalPage clinicName={s.clinic_name} title="Terms of use">
      <p><strong>Template — have this reviewed by a qualified professional before publishing.</strong></p>
      <h2>Appointments</h2>
      <p>An online booking is a request until the clinic confirms it. Queue numbers follow the order in which bookings are received. The clinic may reschedule if the doctor is unavailable.</p>
      <h2>Accuracy</h2>
      <p>Please give correct details and upload only your own documents. This website does not provide emergency or diagnostic services; in an emergency, contact local emergency services.</p>
      <h2>Accounts</h2>
      <p>Accounts are optional. Keep your password private; you are responsible for activity on your account.</p>
    </LegalPage>
  );
}
