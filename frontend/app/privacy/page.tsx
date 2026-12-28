import type { Metadata } from "next";
import { Privacy } from "../../components/privacy";
export const metadata: Metadata = { title: "Privacy", description: "What InternAI keeps, and where." };
export default function Page() { return <Privacy />; }
