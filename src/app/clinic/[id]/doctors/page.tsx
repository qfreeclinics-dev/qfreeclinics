import Doctors from "@/components/Doctors";
export default async function DoctorsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Doctors id={id} />;
}
