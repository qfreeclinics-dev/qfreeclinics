"use client";
import { useRouter } from "next/navigation";
import { logoutHome } from "./home";
import { useApp } from "./AppProvider";

/** Small logout button for the app bar of a clinic's screens. */
export default function LogoutButton({ slug }: { slug: string }) {
  const { t } = useApp();
  const router = useRouter();
  async function logout() {
    router.replace(await logoutHome(slug));
  }
  return (
    <button className="ib t" style={{ padding: "0 10px" }} onClick={logout}>
      {t("logout")}
    </button>
  );
}
