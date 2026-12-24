import Settings from "@/components/Settings";
export default async function SettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Settings id={id} />;
}
