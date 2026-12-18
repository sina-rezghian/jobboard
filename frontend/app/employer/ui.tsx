"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { describeError, displayDate, statuses, type PageData, type Status } from "./data";

export function Loading({ label = "Loading employer workspace" }: { label?: string }) {
  return (
    <div className="em-card em-loader" role="status" aria-busy="true">
      <span>{label}…</span>
      <span className="em-skeleton" aria-hidden="true" />
      <span className="em-skeleton" aria-hidden="true" />
      <span className="em-skeleton" aria-hidden="true" />
    </div>
  );
}

export function DataState({ error, retry, label }: { error?: string; retry: () => void; label?: string }) {
  return error ? (
    <div className="em-card em-empty">
      <p role="alert">{error}</p>
      <button className="em-secondary" onClick={retry}>Try again</button>
    </div>
  ) : <Loading label={label} />;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="em-card em-empty"><h2>{title}</h2>{children}</div>;
}

export function Badge({ children, status }: { children: ReactNode; status: string }) {
  return <span className="em-badge" data-status={status}>{children}</span>;
}

export function StatusBadge({ status }: { status: Status }) {
  return <Badge status={status}>{statuses[status]}</Badge>;
}

export function Timestamp({ value }: { value: string }) {
  return <time dateTime={value}>{displayDate(value)}</time>;
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="em-back"><ArrowLeft size={16} aria-hidden />{children}</Link>;
}

export function Pagination<T>({ result, page, makeHref }: {
  result: PageData<T>;
  page: number;
  makeHref: (nextPage: number) => string;
}) {
  if (!result.next && !result.previous) return null;
  return (
    <nav aria-label="Pagination" className="em-pagination">
      {result.previous && <Link className="em-secondary" href={makeHref(page - 1)}><ChevronLeft size={16} aria-hidden /> Previous</Link>}
      <span>Page {page}</span>
      {result.next && <Link className="em-secondary" href={makeHref(page + 1)}>Next <ChevronRight size={16} aria-hidden /></Link>}
    </nav>
  );
}

export function useAction() {
  const active = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  async function run(task: () => Promise<void>, success?: string) {
    if (active.current) return;
    active.current = true;
    setPending(true);
    setError("");
    setFeedback("");
    try {
      await task();
      if (success) setFeedback(success);
    } catch (reason) {
      setError(describeError(reason));
    } finally {
      active.current = false;
      setPending(false);
    }
  }

  return { pending, error, feedback, run };
}

export function ActionMessage({ action }: { action: ReturnType<typeof useAction> }) {
  if (action.error) return <p className="em-message em-error" role="alert">{action.error}</p>;
  if (action.feedback) return <p className="em-message" role="status">{action.feedback}</p>;
  return null;
}
