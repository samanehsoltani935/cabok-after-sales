import { redirect } from "next/navigation";

export default function Page() {
  redirect("/customer/devices?add=1");
}
