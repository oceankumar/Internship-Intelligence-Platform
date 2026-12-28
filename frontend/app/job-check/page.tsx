import type { Metadata } from "next";
import { JobCheck } from "../../components/jobcheck";
export const metadata: Metadata = { title: "Is this job real?", description: "Check a job link or message for scam signs." };
export default function Page() { return <JobCheck />; }
