"use client";

import Link from "next/link";
import {
  ArrowDownToLine,
  ArrowRight,
  BriefcaseBusiness,
  FileText,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { Mark, Meta, salary } from "../components";
import type { Job } from "../api";
import {
  type Application,
  type Page,
  errorMessage,
  formatDate,
  statusLabel,
} from "./data";

export function Loading({ subject }: { subject: string }) {
  return (
    <div className="candidate-card candidate-loading" role="status">
      Loading {subject}…
    </div>
  );
}
export function Notice({
  error,
  success,
}: {
  error?: string;
  success?: string;
}) {
  return (
    <>
      {error && (
        <p className="candidate-error" role="alert">
          {error}
        </p>
      )}
      {success && (
        <p className="candidate-success" role="status">
          {success}
        </p>
      )}
    </>
  );
}
export function LoadState<T>({
  result,
  subject,
  children,
}: {
  result: { data?: T; error?: string; reload: () => void };
  subject: string;
  children: (data: T) => ReactNode;
}) {
  if (result.error)
    return (
      <div className="candidate-card">
        <Notice error={result.error} />
        <button
          className="candidate-secondary"
          type="button"
          onClick={result.reload}
        >
          Try again
        </button>
      </div>
    );
  if (result.data === undefined) return <Loading subject={subject} />;
  return children(result.data);
}

export function Empty({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="candidate-empty">
      <h3>{title}</h3>
      {children}
    </div>
  );
}

export function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="candidate-card">
      <div className="candidate-section-heading">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Pagination<T>({
  page,
  items,
  onPage,
}: {
  page: number;
  items: Page<T>;
  onPage: (page: number) => void;
}) {
  if (!items.previous && !items.next) return null;
  return (
    <div className="candidate-page-controls" aria-label="Pagination">
      <button
        className="candidate-secondary"
        disabled={!items.previous}
        onClick={() => onPage(page - 1)}
      >
        Previous
      </button>
      <span>Page {page}</span>
      <button
        className="candidate-secondary"
        disabled={!items.next}
        onClick={() => onPage(page + 1)}
      >
        Next
      </button>
    </div>
  );
}

export function Status({ status }: { status: Application["status"] }) {
  return (
    <span className={`candidate-status status-${status}`}>
      {statusLabel[status] || status}
    </span>
  );
}
export function ApplicationRows({ items }: { items: Application[] }) {
  return items.length ? (
    <ul className="candidate-list">
      {items.map((application) => (
        <li key={application.id} className="candidate-item">
          <BriefcaseBusiness aria-hidden size={21} />
          <div className="candidate-item-main">
            <Link
              className="candidate-inline-link"
              href={`/candidate?application=${application.id}`}
            >
              {application.job.title}
            </Link>
            <p>
              {application.job.company} · {formatDate(application.submitted_at)}
            </p>
          </div>
          <Status status={application.status} />
        </li>
      ))}
    </ul>
  ) : (
    <Empty title="No applications yet">
      <p>Applications appear here after you apply for a role.</p>
      <Link className="candidate-inline-link" href="/">
        Find jobs <ArrowRight size={16} aria-hidden />
      </Link>
    </Empty>
  );
}

export function JobRow({
  job,
  action,
  matches,
}: {
  job: Job;
  action?: ReactNode;
  matches?: string[];
}) {
  return (
    <li className="candidate-job">
      <Mark name={job.company} />
      <div className="candidate-item-main">
        <Link className="candidate-inline-link" href={`/?job=${job.id}`}>
          {job.title}
        </Link>
        <p>
          {job.company} · {salary(job)}
        </p>
        <Meta job={job} />
        {!!matches?.length && <p>Matching skills: {matches.join(", ")}</p>}
      </div>
      {action}
    </li>
  );
}

export function Download({ href, label }: { href: string; label: string }) {
  return (
    <a className="candidate-secondary" href={href} download>
      <ArrowDownToLine aria-hidden size={16} /> {label}
    </a>
  );
}

export function ResumeName({ title }: { title: string }) {
  return (
    <span className="candidate-file">
      <FileText size={20} aria-hidden />
      <strong>{title || "Untitled resume"}</strong>
    </span>
  );
}

export function useCandidateAction() {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ success?: string; error?: string }>(
    {},
  );
  async function run<T>(task: () => Promise<T>, success?: string) {
    if (busy) return;
    setBusy(true);
    setNotice({});
    try {
      const result = await task();
      if (success) setNotice({ success });
      return result;
    } catch (error) {
      setNotice({ error: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }
  return { busy, notice, run, clearNotice: () => setNotice({}) };
}
