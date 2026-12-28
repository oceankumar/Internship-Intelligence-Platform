import type { Metadata } from "next";
import { Tailor } from "../../components/tailor";
export const metadata: Metadata = { title: "Tailor your resume", description: "Reword your own resume for any job, one edit at a time." };
export default function Page() { return <Tailor />; }
