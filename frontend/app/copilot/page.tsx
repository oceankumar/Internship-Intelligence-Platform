import type { Metadata } from "next";
import { Copilot } from "../../components/copilot";
export const metadata: Metadata = { title: "Auto-apply copilot", description: "Fill any job application from your resume." };
export default function Page() { return <Copilot />; }
