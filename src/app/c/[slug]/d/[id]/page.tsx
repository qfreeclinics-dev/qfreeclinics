import DoctorProfile from "@/components/DoctorProfile";
export default async function DoctorProfilePage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  return <DoctorProfile slug={slug} doctorId={Number(id)} />;
}
