"use client";

import Link from "next/link";
import { useState } from "react";
import {
  type Page,
  type Resume,
  candidateAction,
  formatDate,
  useCandidateData,
} from "./data";
import {
  Download,
  Empty,
  LoadState,
  Notice,
  ResumeName,
  Section,
  useCandidateAction,
} from "./ui";

export function ResumeManager({
  demo,
  returnTo,
}: {
  demo: boolean;
  returnTo?: string;
}) {
  const result = useCandidateData<Page<Resume>>("resumes");
  const mutation = useCandidateAction();
  const [edit, setEdit] = useState<number>();
  const [confirm, setConfirm] = useState<number>();

  return (
    <>
      {returnTo && (
        <Link className="candidate-inline-link" href={returnTo}>
          Back to application
        </Link>
      )}
      <Notice {...mutation.notice} />
      <Section title="Your resumes">
        <LoadState result={result} subject="resumes">
          {({ results }) =>
            results.length ? (
              <ul className="candidate-list">
                {results.map((resume) => (
                  <li className="candidate-resume-entry" key={resume.id}>
                    <div className="candidate-item">
                      <div className="candidate-item-main">
                        <ResumeName title={resume.title} />
                        <p>Added {formatDate(resume.created_at)}</p>
                      </div>
                      <Download
                        href={`/api/v1/resumes/${resume.id}/download/`}
                        label="Download resume"
                      />
                      <button
                        className="candidate-secondary"
                        type="button"
                        onClick={() => {
                          mutation.clearNotice();
                          setEdit(edit === resume.id ? undefined : resume.id);
                        }}
                      >
                        {edit === resume.id ? "Cancel edit" : "Edit details"}
                      </button>
                      <button
                        className="candidate-text-button"
                        type="button"
                        onClick={() => {
                          mutation.clearNotice();
                          setConfirm(resume.id);
                        }}
                      >
                        Delete
                      </button>
                    </div>
                    {confirm === resume.id && (
                      <div className="candidate-confirm">
                        <p>
                          Delete this resume from your profile? Submitted
                          applications retain their copy.
                        </p>
                        <button
                          className="candidate-secondary candidate-danger"
                          type="button"
                          disabled={mutation.busy}
                          onClick={() =>
                            mutation.run(async () => {
                              await candidateAction(
                                `resumes/${resume.id}`,
                                "DELETE",
                              );
                              setConfirm(undefined);
                              setEdit(undefined);
                              result.reload();
                            }, "Resume deleted.")
                          }
                        >
                          Delete resume
                        </button>
                        <button
                          className="candidate-secondary"
                          type="button"
                          onClick={() => setConfirm(undefined)}
                        >
                          Keep resume
                        </button>
                      </div>
                    )}
                    {edit === resume.id && (
                      <form
                        className="candidate-form candidate-inline-form"
                        onSubmit={(event) => {
                          event.preventDefault();
                          const fields = Object.fromEntries(
                            new FormData(event.currentTarget).entries(),
                          );
                          void mutation.run(async () => {
                            await candidateAction(
                              `resumes/${resume.id}`,
                              "PATCH",
                              fields,
                            );
                            setEdit(undefined);
                            result.reload();
                          }, "Resume details saved.");
                        }}
                      >
                        <ResumeFields resume={resume} />
                        <button
                          className="button"
                          type="submit"
                          disabled={mutation.busy}
                        >
                          {mutation.busy ? "Saving…" : "Save resume details"}
                        </button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="No resume on file">
                <p>Add a resume before applying for a job.</p>
              </Empty>
            )
          }
        </LoadState>
      </Section>
      <Section title={demo ? "Sample resume" : "Upload a PDF resume"}>
        {demo ? (
          <>
            <p>
              Use a fictional resume in this sandbox. Creating a sample replaces
              your current resume.
            </p>
            <button
              className="button"
              type="button"
              disabled={mutation.busy}
              onClick={() =>
                mutation.run(async () => {
                  await candidateAction("resumes/sample", "POST", {});
                  result.reload();
                }, "Sample resume created.")
              }
            >
              {mutation.busy ? "Working…" : "Create sample resume"}
            </button>
          </>
        ) : (
          <>
            <p>
              Choose a PDF up to 4 MB. Uploading it replaces your current
              resume.
            </p>
            <form
              className="candidate-form"
              onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget;
                const fields = new FormData(form);
                const file = fields.get("file");
                void mutation.run(async () => {
                  if (
                    !(file instanceof File) ||
                    file.size === 0 ||
                    file.size > 4 * 1024 * 1024
                  )
                    throw new Error("Choose a PDF between 1 byte and 4 MB.");
                  await candidateAction("resumes", "POST", fields);
                  form.reset();
                  result.reload();
                }, "Resume uploaded.");
              }}
            >
              <label>
                Resume file{" "}
                <input
                  name="file"
                  type="file"
                  accept=".pdf,application/pdf"
                  required
                />
              </label>
              <ResumeFields />
              <button className="button" type="submit" disabled={mutation.busy}>
                {mutation.busy ? "Uploading…" : "Upload resume"}
              </button>
            </form>
          </>
        )}
      </Section>
    </>
  );
}

function ResumeFields({ resume }: { resume?: Resume }) {
  return (
    <>
      <label>
        Resume title{" "}
        <input name="title" defaultValue={resume?.title} maxLength={200} />
      </label>
      <label>
        Education{" "}
        <textarea
          name="education"
          rows={2}
          defaultValue={resume?.education || ""}
        />
      </label>
      <label>
        Skills{" "}
        <textarea name="skills" rows={2} defaultValue={resume?.skills || ""} />
      </label>
    </>
  );
}
