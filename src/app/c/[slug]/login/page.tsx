import ClinicLogin from "@/components/ClinicLogin";
export default async function ClinicLoginPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <ClinicLogin slug={slug} />;
}
