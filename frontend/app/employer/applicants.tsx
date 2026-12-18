"use client";

import Link from "next/link";
import { useRouter, type ReadonlyURLSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowUpRight, CalendarDays, Download } from "lucide-react";
import { api } from "../api";
import {
  employerHref, pageNumber, statuses, useResource,
  type Application, type EmployerSession, type Note, type PageData, type Vacancy,
} from "./data";
import { ActionMessage, BackLink, DataState, Empty, Pagination, StatusBadge, Timestamp, useAction } from "./ui";

export function ApplicationRows({ items, context = {} }: { items: Application[]; context?: Record<string, string | number> }) {
  return <ul className="em-applications">
    {items.map(item => (
      <li key={item.id}>
        <div className="em-applicant-id">
          <span className="em-initial" aria-hidden>{item.candidate.trim().slice(0, 1).toUpperCase() || "?"}</span>
          <div><h3>{item.candidate || "Candidate"}</h3><p className="em-muted">{item.job.title}</p></div>
        </div>
        <div className="em-applicant-status"><StatusBadge status={item.status} /><Timestamp value={item.submitted_at} /></div>
        <Link className="em-link" href={employerHref("applicants", { ...context, application: item.id })}>
          Review application <ArrowUpRight size={16} aria-hidden />
        </Link>
      </li>
    ))}
  </ul>;
}

function applicationQuery(search: ReadonlyURLSearchParams) {
  return {
    job: search.get("job") ?? "",
    q: search.get("q") ?? "",
    status: search.get("status") ?? "",
    page: pageNumber(search.get("page")),
  };
}

export function Applicants({ search }: { search: ReadonlyURLSearchParams }) {
  const router = useRouter();
  const context = applicationQuery(search);
  const { page, job, q, status } = context;
  const query = new URLSearchParams(Object.entries(context).filter(([, value]) => value !== "").map(([name, value]) => [name, String(value)]));
  const { data, error, retry } = useResource<PageData<Application>>("applications?" + query);
  const vacancy = useResource<Vacancy>(job ? "vacancies/" + encodeURIComponent(job) : null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    router.push(employerHref("applicants", { job, q: String(form.get("q") ?? "").trim(), status: String(form.get("status") ?? "") }));
  }

  return <>
    <div className="em-section-title"><h2>Applicants</h2>{data && <p>{data.count} total</p>}</div>
    {job && <div className="em-filter-note">
      <p>Vacancy: <strong>{vacancy.data?.title || job}</strong></p><Link className="em-link" href={employerHref("applicants", { q, status })}>View all vacancies</Link>
    </div>}
    <form className="em-filter" key={q + ":" + status} onSubmit={submit} role="search" aria-label="Filter applicants">
      <label>Candidate or job<input name="q" maxLength={200} defaultValue={q} type="search" /></label>
      <label>Status<select name="status" defaultValue={status}>
        <option value="">All statuses</option>
        {Object.entries(statuses).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
      </select></label>
      <button className="em-secondary" type="submit">Filter</button>
    </form>
    {!data ? <DataState error={error} retry={retry} label="Loading applicants" /> : !data.results.length ?
      <Empty title="No applications found"><p>{q || status ? "Try a different search or status." : "Applications will appear here as candidates submit them."}</p></Empty> :
      <div className="em-card"><ApplicationRows items={data.results} context={context} /></div>}
    {data && <Pagination result={data} page={page} makeHref={next => employerHref("applicants", { ...context, page: next })} />}
  </>;
}

export function ApplicationDetail({ session, application, search }: {
  session: EmployerSession;
  application: string;
  search: ReadonlyURLSearchParams;
}) {
  const { data, error, retry } = useResource<Application>("applications/" + encodeURIComponent(application));
  return <>
    <BackLink href={employerHref("applicants", applicationQuery(search))}>Back to applicants</BackLink>
    {data ? <ApplicationRecord original={data} session={session} /> :
      <DataState error={error} retry={retry} label="Loading application" />}
  </>;
}

function ApplicationRecord({ original, session }: { original: Application; session: EmployerSession }) {
  const [record, setRecord] = useState(original);
  const [status, setStatus] = useState(record.status);
  const statusAction = useAction();
  const noteAction = useAction();
  const { candidate, candidate_email, candidate_education, candidate_phone, candidate_skills } = record;

  function saveStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const schedule = status === "interview" ? { interview_date: form.get("interview_date"), interview_time: form.get("interview_time") } : {};
    statusAction.run(async () => {
      const updated = await api<Application>("applications/" + record.id + "/status", session.csrf_token, { status, ...schedule }, { method: "PATCH" });
      setRecord(current => ({ ...updated, notes: current.notes }));
    }, status === "interview" ? "Interview scheduled." : "Application status updated.");
  }

  function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    noteAction.run(async () => {
      const note = await api<Note>("applications/" + record.id + "/notes", session.csrf_token, { content: form.get("note") });
      setRecord(current => ({ ...current, notes: [note, ...current.notes] }));
      element.reset();
    }, "Note saved.");
  }

  return <>
    <div className="em-section-title em-application-title">
      <div><h2>{candidate || "Application"}</h2><p>{record.job.title} · Applied <Timestamp value={record.submitted_at} /></p></div>
      <StatusBadge status={record.status} />
    </div>
    <div className="em-record">
      <div>
        <section className="em-card">
          <h2>Application</h2>
          {record.has_resume && <a className="em-secondary" href={`/api/v1/applications/${record.id}/resume/`}><Download size={17} aria-hidden /> Download resume</a>}
          <h3>Cover letter</h3>
          <p className="em-preserve">{record.cover_letter || "No cover letter attached."}</p>
          {record.note && <><h3>Candidate note</h3><p className="em-preserve">{record.note}</p></>}
        </section>
        <section className="em-card">
          <h2>Timeline</h2>
          {record.events.length ? <ol className="em-timeline">
            {record.events.map(event => <li key={event.id}>
              <StatusBadge status={event.status} /><p>{event.note}</p><Timestamp value={event.created_at} />
            </li>)}
          </ol> : <p className="em-muted">No timeline events yet.</p>}
        </section>
        <section className="em-card">
          <h2>Internal notes</h2>
          <p className="em-muted">Only your employer account can see these notes.</p>
          <form className="em-form em-form-inline" onSubmit={addNote}>
            <label>Add a note<textarea name="note" maxLength={4000} rows={3} required /></label>
            <ActionMessage action={noteAction} />
            <button type="submit" className="em-secondary" disabled={noteAction.pending}>{noteAction.pending ? "Saving…" : "Save note"}</button>
          </form>
          {record.notes.length ? <ul className="em-notes">
            {record.notes.map(note => <li key={note.id}><p className="em-preserve">{note.content}</p><Timestamp value={note.created_at} /></li>)}
          </ul> : <p className="em-muted">No internal notes yet.</p>}
        </section>
      </div>
      <div>
        <section className="em-card">
          <h2>Application status</h2>
          {record.status === "interview" && record.interview_date && <p className="em-interview">
            <CalendarDays size={18} aria-hidden /> <Timestamp value={record.interview_date} />{record.interview_time && " at " + record.interview_time.slice(0, 5)}
          </p>}
          <form className="em-form em-form-inline" onSubmit={saveStatus}>
            <label>Application status<select name="status" value={status} onChange={event => setStatus(event.target.value as Application["status"])}>
              {Object.entries(statuses).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
            </select></label>
            {status === "interview" && <>
              <label>Interview date<input type="date" name="interview_date" defaultValue={record.interview_date ?? ""} required /></label>
              <label>Interview time<input type="time" name="interview_time" defaultValue={record.interview_time?.slice(0, 5) ?? ""} required /></label>
            </>}
            <ActionMessage action={statusAction} />
            <button className="button" disabled={statusAction.pending}>{statusAction.pending ? "Saving…" : "Save status"}</button>
          </form>
        </section>
        <section className="em-card">
          <h2>Candidate profile</h2>
          <dl className="em-profile">
            <dt>Name</dt><dd>{candidate || "Not provided"}</dd>
            {candidate_email && <><dt>Email</dt><dd><a href={"mailto:" + candidate_email}>{candidate_email}</a></dd></>}
            {candidate_phone && <><dt>Phone</dt><dd>{candidate_phone}</dd></>}
            {candidate_education && <><dt>Education</dt><dd className="em-preserve">{candidate_education}</dd></>}
            {candidate_skills && <><dt>Skills</dt><dd className="em-preserve">{candidate_skills}</dd></>}
          </dl>
        </section>
      </div>
    </div>
  </>;
}
