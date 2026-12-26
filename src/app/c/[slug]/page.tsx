import { clinicMetadata } from "@/lib/clinicMeta";
import PatientClinic from "@/components/PatientClinic";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  return clinicMetadata((await params).slug);
}

export default async function ClinicPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <PatientClinic slug={slug} />;
}
