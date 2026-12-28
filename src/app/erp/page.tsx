import { redirect } from "next/navigation";
export default function LegacyErpRedirect() {
  redirect("/admin");
}
