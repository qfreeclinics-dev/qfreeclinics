import PatientClinic from "@/components/PatientClinic";
export default async function ClinicPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <PatientClinic slug={slug} />;
}
