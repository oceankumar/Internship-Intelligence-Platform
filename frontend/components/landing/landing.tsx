"use client";
import { useRef } from "react";
import { Hero } from "./hero";
import { MarkLayer } from "./mark";
import { AtsScene, Band, Closing, CopilotScene, FaqScene, FILL, JobsScene, PrivacyScene, StartScene, TAILOR, TailorScene, TrackerScene, WordsScene } from "./sections";

export function Landing() {
  const root = useRef<HTMLDivElement>(null), hero = useRef<HTMLElement>(null);
  return (
    <div ref={root} className="relative overflow-x-clip pb-10">
      <MarkLayer root={root} hero={hero} />
      <Hero ref={hero} /><CopilotScene />
      <Band perch="fill-time" value={FILL.seconds} digits={1} unit="s">to fill {FILL.fields} fields<br />on our practice form</Band>
      <StartScene /><TailorScene />
      <Band perch="tailor-time" value={TAILOR.seconds} digits={1} unit="s">to reword your resume<br />for one job</Band>
      <JobsScene /><AtsScene /><TrackerScene /><PrivacyScene /><WordsScene /><FaqScene /><Closing />
    </div>
  );
}
