import type { Metadata } from "next";
import { Builder } from "../../components/builder";
export const metadata: Metadata = { title: "Free resume builder", description: "Answer five questions and get a clean first resume." };
export default function Page() { return <Builder />; }
