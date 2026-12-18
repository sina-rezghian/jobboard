"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { useState } from "react";
import type { Job } from "../api";
import {
  type Application,
  type Page,
  type Resume,
  candidateAction,
  formatDate,
  statusLabel,
  useCandidateData,
} from "./data";
import {
  ApplicationRows,
  Download,
  Empty,
  LoadState,
  Notice,
  Pagination,
  Section,
  Status,
  useCandidateAction,
} from "./ui";

export function Applications() {
  const [page, setPage] = useState(1);
  const paramsIn = useSearchParams();
  const requestedStatus = paramsIn.get("status");
  const [status, setStatus] = useState(
    requestedStatus && Object.hasOwn(statusLabel, requestedStatus)
      ? requestedStatus
      : "",
  );
  const [query, setQuery] = useState("");
  const params = new URLSearchParams({ page: String(page), q: query });
  if (status) params.set("status", status);
  const result = useCandidateData<Page<Application>>(`applications?${params}`);
  return (
    <Section title="Application history">
      <form
        className="candidate-inline-controls"
        onSubmit={(event) => {
          event.preventDefault();
          const text = new FormData(event.currentTarget).get("query");
          setQuery(String(text || "").trim());
          setPage(1);
        }}
      >
        <label>
          Find an application{" "}
          <input name="query" maxLength={200} placeholder="Job title" />
        </label>
        <label>
          Status{" "}
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            {Object.entries(statusLabel).map(([key, label]) => (
              <option value={key} key={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button className="candidate-secondary" type="submit">
          Search
        </button>
      </form>
      <LoadState result={result} subject="applications">
        {(items) => (
          <>
            {items.results.length || !(status || query) ? (
              <ApplicationRows items={items.results} />
            ) : (
              <Empty title="No matching applications">
                <p>Try a different title or status.</p>
              </Empty>
            )}
            <Pagination page={page} items={items} onPage={setPage} />
          </>
        )}
      </LoadState>
    </Section>
  );
}

export function ApplicationDetail({
  applicationId,
}: {
  applicationId: string;
}) {
  const result = useCandidateData<Application>(`applications/${applicationId}`);
  return (
    <>
      <Link
        href="/candidate?view=applications"
        className="candidate-inline-link"
      >
        Back to applications
      </Link>
      <LoadState result={result} subject="application">
        {(application) => (
          <>
            <Section
              title={application.job.title}
              action={<Status status={application.status} />}
            >
              <p>
                {application.job.company} · {application.job.location}
              </p>
              <p>Applied {formatDate(application.submitted_at)}</p>
              {application.has_resume && (
                <Download
                  href={`/api/v1/applications/${application.id}/resume/`}
                  label="Download submitted resume"
                />
              )}
            </Section>
            {application.interview_date && (
              <Section title="Interview details">
                <p className="candidate-file">
                  <CalendarDays size={20} aria-hidden />
                  {formatDate(application.interview_date)}{" "}
                  {application.interview_time &&
                    `at ${application.interview_time.slice(0, 5)}`}
                </p>
              </Section>
            )}
            <Section title="Application timeline">
              {application.events.length ? (
                <ol className="candidate-timeline">
                  {[...application.events]
                    .sort(
                      (a, b) =>
                        Date.parse(a.created_at) - Date.parse(b.created_at),
                    )
                    .map((item) => (
                      <li key={item.id}>
                        <span
                          className="candidate-timeline-marker"
                          aria-hidden
                        />
                        <strong>
                          {statusLabel[item.status] || item.status}
                        </strong>
                        <time dateTime={item.created_at}>
                          {formatDate(item.created_at)}
                        </time>
                        {item.note && <p>{item.note}</p>}
                      </li>
                    ))}
                </ol>
              ) : (
                <p>No timeline events have been recorded.</p>
              )}
            </Section>
            {application.cover_letter && (
              <Section title="Cover letter">
                <p className="candidate-prewrap">{application.cover_letter}</p>
              </Section>
            )}
            {application.note && (
              <Section title="Note to employer">
                <p className="candidate-prewrap">{application.note}</p>
              </Section>
            )}
          </>
        )}
      </LoadState>
    </>
  );
}

export function Apply({ jobId, demo }: { jobId: string; demo: boolean }) {
  const job = useCandidateData<Job>(`jobs/${jobId}`);
  const resumes = useCandidateData<Page<Resume>>("resumes");
  const [applied, setApplied] = useState<Application>();
  const mutation = useCandidateAction();
  return (
    <LoadState result={job} subject="job">
      {(listing) =>
        applied ? (
          <Section title="Application submitted">
            <p>
              Your application for {listing.title} at {listing.company} is in
              your history.
            </p>
            <Link
              className="button"
              href={`/candidate?application=${applied.id}`}
            >
              View application
            </Link>
          </Section>
        ) : (
          <Section title={`Apply for ${listing.title}`}>
            <p>
              {listing.company} · {listing.location}
            </p>
            <Notice {...mutation.notice} />
            <LoadState result={resumes} subject="resumes">
              {({ results }) =>
                results.length ? (
                  <ApplyForm
                    listing={listing}
                    resumes={results}
                    busy={mutation.busy}
                    demo={demo}
                    submit={(fields) =>
                      mutation.run(async () => {
                        const application = await candidateAction<Application>(
                          "applications",
                          "POST",
                          {
                            ...fields,
                            job_id: listing.id,
                            resume_id: Number(fields.resume_id),
                          },
                        );
                        setApplied(application);
                      })
                    }
                  />
                ) : (
                  <Empty title="Add a resume first">
                    {demo ? (
                      <>
                        <p>Use a fictional PDF in your application.</p>
                        <button
                          type="button"
                          className="button"
                          disabled={mutation.busy}
                          onClick={() =>
                            mutation.run(async () => {
                              await candidateAction(
                                "resumes/sample",
                                "POST",
                                {},
                              );
                              resumes.reload();
                            }, "Sample resume created.")
                          }
                        >
                          {mutation.busy ? "Creating…" : "Create sample resume"}
                        </button>
                      </>
                    ) : (
                      <Link
                        className="button"
                        href={`/candidate?view=resumes&resumeFor=${jobId}`}
                      >
                        Upload a resume
                      </Link>
                    )}
                  </Empty>
                )
              }
            </LoadState>
            <Link className="candidate-inline-link" href={`/?job=${jobId}`}>
              Back to job
            </Link>
          </Section>
        )
      }
    </LoadState>
  );
}

function ApplyForm({
  listing,
  resumes,
  demo,
  busy,
  submit,
}: {
  listing: Job;
  resumes: Resume[];
  demo: boolean;
  busy: boolean;
  submit: (fields: Record<string, FormDataEntryValue>) => void;
}) {
  const [resumeId, setResumeId] = useState(resumes[0].id);
  const [letter, setLetter] = useState("");
  const suggestions = useCandidateData<{ results: string[] }>(
    `jobs/${listing.id}/application-skills?resume_id=${resumeId}`,
  );
  return (
    <form
      className="candidate-form"
      onSubmit={(event) => {
        event.preventDefault();
        submit(Object.fromEntries(new FormData(event.currentTarget).entries()));
      }}
    >
      <label>
        Resume{" "}
        <select
          name="resume_id"
          value={resumeId}
          onChange={(event) => setResumeId(Number(event.target.value))}
        >
          {resumes.map((resume) => (
            <option key={resume.id} value={resume.id}>
              {resume.title || `Resume added ${formatDate(resume.created_at)}`}
            </option>
          ))}
        </select>
      </label>
      <label>
        Cover letter{" "}
        {listing.cover_letter_required ? "(required)" : "(optional)"}
        <textarea
          name="cover_letter"
          rows={6}
          value={letter}
          onChange={(event) => setLetter(event.target.value)}
          required={listing.cover_letter_required}
          maxLength={10000}
        />
      </label>
      {!!suggestions.data?.results.length && (
        <fieldset className="candidate-suggestions">
          <legend>Skills to consider mentioning</legend>
          {suggestions.data.results.map((skill) => (
            <button
              key={skill}
              className="candidate-secondary"
              type="button"
              onClick={() => {
                setLetter((text) =>
                  [text.trimEnd(), skill]
                    .filter(Boolean)
                    .join(" ")
                    .slice(0, 10000),
                );
              }}
            >
              {skill}
            </button>
          ))}
        </fieldset>
      )}
      {suggestions.error && (
        <div className="candidate-file">
          <p>Skill suggestions are unavailable.</p>
          <button
            className="candidate-text-button"
            type="button"
            onClick={suggestions.reload}
          >
            Retry suggestions
          </button>
        </div>
      )}
      <label>
        Note to employer (optional)
        <textarea name="note" rows={3} maxLength={4000} />
      </label>
      {demo && <p>Use fictional details in your cover letter and note.</p>}
      <button className="button" type="submit" disabled={busy}>
        {busy ? "Submitting…" : "Submit application"}
      </button>
    </form>
  );
}
