import type { Metadata } from "next";
import { DemoForm } from "../../components/demoform";
export const metadata: Metadata = { title: "Practice application", robots: { index: false } };
export default function Page() { return <DemoForm />; }
