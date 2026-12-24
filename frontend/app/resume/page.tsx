import type { Metadata } from "next";
import { ResumeReport } from "../../components/resume";
export const metadata: Metadata = { title: "Résumé" };
export default function Page() { return <ResumeReport />; }
