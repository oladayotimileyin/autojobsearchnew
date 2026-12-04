export type Job = {
  id: string; source: string; title: string; company: string; location: string;
  url: string; posted: string; tags: string[]; salary?: string; description: string;
};
export type Match = { score: number; verdict: string; strengths: string[]; gaps: string[]; keywords: string[] };
export type Tailor = { summary: string; bullets: string[]; keywords: string[] };
export type Status = "saved" | "applied" | "interview" | "offer" | "rejected";
export type Tracked = {
  job: Job; status: Status; notes: string; updated: number;
  cover?: string; tailor?: Tailor; outreach?: string;
};
export type Profile = { name: string; resume: string; roles: string };
export const STATUSES: { key: Status; label: string }[] = [
  { key: "saved", label: "Saved" }, { key: "applied", label: "Applied" },
  { key: "interview", label: "Interview" }, { key: "offer", label: "Offer" }, { key: "rejected", label: "Closed" },
];
