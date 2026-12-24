import type { Metadata } from "next";
import { Tracker } from "../../components/tracker";
export const metadata: Metadata = { title: "Tracker" };
export default function Page() { return <Tracker />; }
