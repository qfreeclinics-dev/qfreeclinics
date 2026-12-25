"use client";
import { useRouter } from "next/navigation";
import { logoutHome } from "./home";
import { useApp } from "./AppProvider";

/** Small logout button for the app bar. */
export default function LogoutButton() {
  const { t } = useApp();
  const router = useRouter();
  async function logout() {
    router.replace(await logoutHome());
  }
  return (
    <button className="ib t" style={{ padding: "0 10px" }} onClick={logout}>
      {t("logout")}
    </button>
  );
}
