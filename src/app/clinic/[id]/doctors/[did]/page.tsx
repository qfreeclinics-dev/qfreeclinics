import DoctorEditor from "@/components/DoctorEditor";
export default async function DoctorPage({ params }: { params: Promise<{ id: string; did: string }> }) {
  const { id, did } = await params;
  return <DoctorEditor id={id} did={did} />;
}
