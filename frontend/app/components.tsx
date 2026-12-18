import { useEffect, useRef } from "react";
import {
  MapPin,
  BriefcaseBusiness,
  ChartNoAxesColumn,
  X,
  Layers,
  Triangle,
  Waves,
  AudioLines,
  Orbit,
  Asterisk,
} from "lucide-react";
import type { Job } from "./api";

export const types: Record<string, string> = {
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  intern: "Internship",
  remote: "Remote",
};
export const levels: Record<string, string> = {
  entry: "Entry level",
  mid: "Mid level",
  senior: "Senior",
  lead: "Lead",
};
export function salary(j: Job) {
  const money = (n: number) => "£" + n.toLocaleString("en-GB");
  const { min_salary: a, max_salary: b } = j;
  if (a != null && b != null) return money(a) + " – " + money(b);
  return a != null
    ? "From " + money(a)
    : b != null
      ? "Up to " + money(b)
      : "Salary undisclosed";
}
export function age(date: string) {
  const hours = Math.floor((Date.now() - Date.parse(date)) / 3600000);
  return hours < 1
    ? "Just posted"
    : hours < 24
      ? hours + "h ago"
      : Math.floor(hours / 24) + "d ago";
}
const marks = [
  ["NorthBridge Labs", Layers, "#202331"],
  ["Harbor Metrics", Waves, "#3268ed"],
  ["BluePeak Systems", Triangle, "#6744cb"],
  ["CedarStone Digital", Asterisk, "#de592d"],
  ["OrbitGrid Tech", Orbit, "#26244b"],
  ["Crownline Health", AudioLines, "#af3279"],
] as const;
export function Mark({ name }: { name: string }) {
  const entry = marks.find(([company]) => name === company);
  const Icon = entry?.[1];
  return (
    <span aria-hidden className="mark" style={{ background: entry?.[2] }}>
      {Icon ? <Icon size={28} strokeWidth={2.5} /> : name[0]}
    </span>
  );
}
export function Meta({ job }: { job: Job }) {
  return (
    <div className="meta">
      <span>
        <MapPin />
        {job.location}
      </span>
      <span>
        <BriefcaseBusiness />
        {types[job.job_type]}
      </span>
      <span>
        <ChartNoAxesColumn />
        {levels[job.experience_level]}
      </span>
    </div>
  );
}
export function Modal({
  close,
  children,
}: {
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="modal-heading"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="pane">
        <button className="close" aria-label="Close" onClick={close}>
          <X size={20} />
        </button>
        {children}
      </div>
    </dialog>
  );
}
