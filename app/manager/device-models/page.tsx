import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { catalog } from "@/lib/services/device.service";
import { Catalog } from "@/components/devices/Catalog";

export default async function ModelsPage() {
  const actor = await getSession();
  if (actor?.role !== "MANAGER") redirect("/login");
  return <Catalog models={await catalog(true)} />;
}
