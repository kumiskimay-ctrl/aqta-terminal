import { redirect } from "next/navigation";

/** Sinyal & Trade Plan kripto sudah digabung ke AI Analyst (Analisis koin dan Papan sinyal). */
export default function PlanPage() {
  redirect("/analyst?tab=board");
}
