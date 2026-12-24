import type { Metadata } from "next";
import { Matches } from "../../components/matches";
export const metadata: Metadata = { title: "Matches" };
export default function Page() { return <Matches />; }
