import ClinicSkeleton from "@/components/ClinicSkeleton";
import { Page } from "@/components/ui";

export default function Loading() {
  return (
    <Page title="QFree Clinics">
      <ClinicSkeleton />
    </Page>
  );
}
