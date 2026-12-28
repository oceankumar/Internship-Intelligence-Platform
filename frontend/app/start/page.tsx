import type { Metadata } from "next";
import { Start } from "../../components/start";
export const metadata: Metadata = { title: "Get started", description: "Upload your resume to begin." };
export default function Page() { return <Start />; }
