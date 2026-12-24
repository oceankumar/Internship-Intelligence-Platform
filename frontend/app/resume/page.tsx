import type { Metadata } from "next";
import { ResumeReport } from "../../components/resume";
export const metadata: Metadata = { title: "Resume" };
export default function Page() { return <ResumeReport />; }
