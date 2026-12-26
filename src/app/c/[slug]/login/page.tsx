import { clinicMetadata } from "@/lib/clinicMeta";
import ClinicLogin from "@/components/ClinicLogin";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  return clinicMetadata((await params).slug);
}

export default async function ClinicLoginPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <ClinicLogin slug={slug} />;
}
