import type { Metadata } from "next";
import { CheckJob } from "../../components/check";
export const metadata: Metadata = { title: "Check a job" };
export default function Page() { return <CheckJob />; }
