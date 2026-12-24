import { ImageResponse } from "next/og";

export const alt = "InternAI: your resume, read against every open role";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  const mark = { background: "#e5fd4f", padding: "0 14px", borderRadius: 8 };
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#f3f4f2", color: "#15171a", padding: 76 }}>
      <div style={{ display: "flex", fontSize: 40, fontWeight: 700 }}>Intern<span style={{ ...mark, padding: "0 6px" }}>AI</span></div>
      <div style={{ display: "flex", flexDirection: "column", fontSize: 88, fontWeight: 700, lineHeight: 1.12, letterSpacing: "-0.035em" }}><span>Your resume, read</span><span style={{ display: "flex" }}>against<span style={{ ...mark, marginLeft: 20 }}>every open role</span></span></div>
      <div style={{ fontSize: 32, color: "#4c5157" }}>Internships and jobs, ranked by fit, with the reasons shown</div>
    </div>, size);
}
