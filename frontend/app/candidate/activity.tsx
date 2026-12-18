"use client";

import Link from "next/link";
import { useState } from "react";
import {
  type Alert,
  type Match,
  type Notification,
  type Page,
  candidateAction,
  formatDate,
  useCandidateData,
} from "./data";
import {
  Empty,
  JobRow,
  LoadState,
  Notice,
  Pagination,
  Section,
  useCandidateAction,
} from "./ui";

export function Alerts() {
  const [page, setPage] = useState(1);
  const items = useCandidateData<Page<Alert>>(`alerts?page=${page}`);
  const mutation = useCandidateAction();
  const [editing, setEditing] = useState<Alert>();
  const [removing, setRemoving] = useState<number>();
  return (
    <>
      <Notice {...mutation.notice} />
      <Section
        title={editing ? "Edit alert" : "Create a job alert"}
        action={
          <Link
            className="candidate-inline-link"
            href="/candidate?view=matches"
          >
            Alert inbox
          </Link>
        }
      >
        <form
          className="candidate-form"
          key={editing?.id || "create"}
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const fields = new FormData(form);
            void mutation.run(
              async () => {
                const values = {
                  keywords: fields.get("keywords"),
                  location: fields.get("location"),
                  skills: fields.get("skills"),
                  min_salary: fields.get("min_salary") || null,
                  max_salary: fields.get("max_salary") || null,
                  is_enabled: fields.has("enabled"),
                };
                if (editing)
                  await candidateAction(
                    `alerts/${editing.id}`,
                    "PATCH",
                    values,
                  );
                else await candidateAction("alerts", "POST", values);
                setEditing(undefined);
                form.reset();
                if (!editing) setPage(1);
                items.reload();
              },
              editing
                ? "Alert updated."
                : "Alert created. Check your inbox for matching jobs.",
            );
          }}
        >
          <label>
            Keywords{" "}
            <input
              name="keywords"
              defaultValue={editing?.keywords}
              maxLength={255}
              placeholder="Job title or keyword"
            />
          </label>
          <label>
            Location{" "}
            <input
              name="location"
              defaultValue={editing?.location}
              maxLength={255}
              placeholder="City or remote"
            />
          </label>
          <label>
            Skills{" "}
            <input
              name="skills"
              defaultValue={editing?.skills}
              placeholder="Python, Figma"
            />
          </label>
          <div className="candidate-form-grid">
            <label>
              Minimum salary (£)
              <input
                name="min_salary"
                type="number"
                min={0}
                defaultValue={editing?.min_salary ?? undefined}
              />
            </label>
            <label>
              Maximum salary (£)
              <input
                name="max_salary"
                type="number"
                min={0}
                defaultValue={editing?.max_salary ?? undefined}
              />
            </label>
          </div>
          <label className="candidate-checkbox">
            <input
              type="checkbox"
              name="enabled"
              defaultChecked={editing?.is_enabled ?? true}
            />{" "}
            Active alert
          </label>
          <div className="candidate-buttons">
            <button type="submit" className="button" disabled={mutation.busy}>
              {mutation.busy
                ? "Saving…"
                : editing
                  ? "Save alert"
                  : "Create alert"}
            </button>
            {editing && (
              <button
                type="button"
                className="candidate-secondary"
                onClick={() => setEditing(undefined)}
              >
                Cancel edit
              </button>
            )}
          </div>
        </form>
      </Section>
      <Section title="Your alerts">
        <LoadState result={items} subject="job alerts">
          {(data) => (
            <>
              {data.results.length ? (
                <ul className="candidate-list">
                  {data.results.map((alert) => (
                    <li
                      className="candidate-item candidate-alert-row"
                      key={alert.id}
                    >
                      <div className="candidate-item-main">
                        <strong>
                          {alert.keywords || alert.location || "All jobs"}
                        </strong>
                        <p>
                          {[
                            alert.location,
                            alert.skills,
                            alert.is_enabled ? "Active" : "Paused",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                        {(alert.min_salary !== null ||
                          alert.max_salary !== null) && (
                          <p>
                            Salary range{" "}
                            {alert.min_salary !== null
                              ? `from £${alert.min_salary.toLocaleString("en-GB")}`
                              : ""}{" "}
                            {alert.max_salary !== null
                              ? `up to £${alert.max_salary.toLocaleString("en-GB")}`
                              : ""}
                          </p>
                        )}
                      </div>
                      {removing === alert.id ? (
                        <>
                          <button
                            type="button"
                            className="candidate-secondary candidate-danger"
                            disabled={mutation.busy}
                            onClick={() =>
                              mutation.run(async () => {
                                await candidateAction(
                                  `alerts/${alert.id}`,
                                  "DELETE",
                                );
                                setRemoving(undefined);
                                if (editing?.id === alert.id)
                                  setEditing(undefined);
                                if (data.results.length === 1 && page > 1)
                                  setPage(page - 1);
                                items.reload();
                              }, "Alert deleted.")
                            }
                          >
                            Confirm deletion
                          </button>
                          <button
                            type="button"
                            className="candidate-secondary"
                            onClick={() => setRemoving(undefined)}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="candidate-secondary"
                            onClick={() => {
                              setEditing(alert);
                              mutation.clearNotice();
                              document
                                .querySelector(".candidate-content h2")
                                ?.scrollIntoView();
                            }}
                          >
                            Edit alert
                          </button>
                          <button
                            type="button"
                            className="candidate-text-button"
                            onClick={() => setRemoving(alert.id)}
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty title="No job alerts yet">
                  <p>
                    Set an alert to find out when a job matches your criteria.
                  </p>
                </Empty>
              )}
              <Pagination page={page} items={data} onPage={setPage} />
            </>
          )}
        </LoadState>
      </Section>
    </>
  );
}

export function Matches() {
  const [page, setPage] = useState(1);
  const items = useCandidateData<Page<Match>>(`alerts/matches?page=${page}`);
  const mutation = useCandidateAction();
  return (
    <Section
      title="Matching jobs"
      action={
        items.data?.count ? (
          <button
            className="candidate-secondary"
            disabled={mutation.busy}
            onClick={() =>
              mutation.run(async () => {
                await candidateAction("alerts/read-matches", "POST", {});
                items.reload();
              }, "Matches marked as read.")
            }
          >
            Mark matches as read
          </button>
        ) : undefined
      }
    >
      <Notice {...mutation.notice} />
      <LoadState result={items} subject="matches">
        {(data) => (
          <>
            {data.results.length ? (
              <ul className="candidate-list">
                {data.results.map((match) => (
                  <JobRow
                    key={match.id}
                    job={match.job}
                    action={
                      !match.is_seen ? (
                        <span className="candidate-status">New match</span>
                      ) : undefined
                    }
                  />
                ))}
              </ul>
            ) : (
              <Empty title="No alert matches yet">
                <Link
                  className="candidate-inline-link"
                  href="/candidate?view=alerts"
                >
                  Manage job alerts
                </Link>
              </Empty>
            )}
            <Pagination page={page} items={data} onPage={setPage} />
          </>
        )}
      </LoadState>
    </Section>
  );
}

function notificationHref(url: string | null) {
  if (!url) return;
  if (
    /^\/candidate(?:\?(?:application=\d+|view=(?:applications|matches|alerts|recommended|saved|resumes)))?$/.test(
      url,
    )
  )
    return url;
  if (/^\/\?job=\d+$/.test(url)) return url;
  const legacyApplication = url.match(
    /^\/(?:jobs\/application|dashboard\/applications)\/(\d+)\/?$/,
  );
  if (legacyApplication)
    return `/candidate?application=${legacyApplication[1]}`;
  if (url === "/jobs/alerts/inbox/") return "/candidate?view=matches";
  if (url === "/jobs/dashboard/") return "/candidate";
  const legacyJob = url.match(/^\/jobs\/(\d+)\/$/);
  if (legacyJob) return `/?job=${legacyJob[1]}`;
}

export function Notifications() {
  const [page, setPage] = useState(1);
  const items = useCandidateData<Page<Notification>>(
    `notifications?page=${page}`,
  );
  const mutation = useCandidateAction();
  return (
    <Section
      title="Notifications"
      action={
        items.data?.count ? (
          <button
            className="candidate-secondary"
            disabled={mutation.busy}
            onClick={() =>
              mutation.run(async () => {
                await candidateAction("notifications/read-all", "POST", {});
                items.reload();
              }, "Notifications marked as read.")
            }
          >
            Mark all as read
          </button>
        ) : undefined
      }
    >
      <Notice {...mutation.notice} />
      <LoadState result={items} subject="notifications">
        {(data) => (
          <>
            {data.results.length ? (
              <ul className="candidate-list">
                {data.results.map((item) => {
                  const href = notificationHref(item.url);
                  return (
                    <li
                      className="candidate-item candidate-alert-row"
                      key={item.id}
                    >
                      <div className="candidate-item-main">
                        {href ? (
                          <Link className="candidate-inline-link" href={href}>
                            {item.title}
                          </Link>
                        ) : (
                          <strong>{item.title}</strong>
                        )}
                        {item.message && <p>{item.message}</p>}
                        <time dateTime={item.created_at}>
                          {formatDate(item.created_at)}
                        </time>
                      </div>
                      {!item.is_read && (
                        <button
                          className="candidate-secondary"
                          disabled={mutation.busy}
                          aria-label={`Mark as read: ${item.title}`}
                          onClick={() =>
                            mutation.run(async () => {
                              await candidateAction(
                                `notifications/${item.id}/read`,
                                "POST",
                                {},
                              );
                              items.reload();
                            }, "Notification marked as read.")
                          }
                        >
                          Mark as read
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <Empty title="No notifications yet">
                <p>Application and alert updates appear here.</p>
              </Empty>
            )}
            <Pagination page={page} items={data} onPage={setPage} />
          </>
        )}
      </LoadState>
    </Section>
  );
}
