import { LegalPage } from "@/components/shared/legal";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Privacy policy" };

export default async function Privacy() {
  const s = await getSettings();
  return (
    <LegalPage clinicName={s.clinic_name} title="Privacy policy">
      <p><strong>Template — have this reviewed by a qualified professional before publishing, and adapt it to the data-protection law that applies to your clinic.</strong></p>
      <h2>What we collect</h2>
      <p>When you book or register we collect your name, age or date of birth and mobile number, and optionally your email, address and emergency contact. If you upload them, we also store your prescriptions, X-rays and medical reports.</p>
      <h2>How we use it</h2>
      <p>Only to manage your appointments, contact you about them and provide dental care. We do not sell your data or use it for advertising.</p>
      <h2>Who can see it</h2>
      <p>Your records are visible to you (if you have an account) and to the treating doctor. Documents are stored in private storage and are only opened through short-lived secure links.</p>
      <h2>Your choices</h2>
      <p>You can ask the clinic to correct or delete your information, subject to medical-record retention obligations. Contact us at {s.contact_phone ?? "the clinic"}{s.contact_email ? ` or ${s.contact_email}` : ""}.</p>
    </LegalPage>
  );
}
