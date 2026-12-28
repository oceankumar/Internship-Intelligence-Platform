import type { Metadata } from "next";
import { AtsReport } from "../../components/resume";
export const metadata: Metadata = { title: "Free ATS score", description: "Score your resume out of 100 and fix it in a click." };
export default function Page() { return <AtsReport />; }
