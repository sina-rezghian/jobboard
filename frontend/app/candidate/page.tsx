"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import {
  ArrowRight,
  Bell,
  Bookmark,
  BriefcaseBusiness,
  FileText,
  Inbox,
  LayoutDashboard,
  Sparkles,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { SiteHeader, DemoEntry } from "../site-header";
import type { Job, Session } from "../api";
import {
  type CandidateSession,
  type Dashboard as DashboardData,
  type Page,
  type Recommendations,
  candidateAction,
  useCandidateData,
} from "./data";
import {
  ApplicationRows,
  Empty,
  JobRow,
  LoadState,
  Loading,
  Notice,
  Pagination,
  Section,
  useCandidateAction,
} from "./ui";
import { Profile } from "./profile";
import { ResumeManager } from "./resumes";
import { Apply, ApplicationDetail, Applications } from "./applications";
import { Alerts, Matches, Notifications } from "./activity";
import "./candidate.css";

const navigation: { name: string; key: string; icon: LucideIcon }[] = [
  { key: "dashboard", name: "Overview", icon: LayoutDashboard },
  { key: "applications", name: "Applications", icon: BriefcaseBusiness },
  { key: "saved", name: "Saved jobs", icon: Bookmark },
  { key: "recommended", name: "Recommendations", icon: Sparkles },
  { key: "resumes", name: "Resumes", icon: FileText },
  { key: "alerts", name: "Job alerts", icon: Bell },
  { key: "matches", name: "Alert inbox", icon: Inbox },
  { key: "notifications", name: "Notifications", icon: Bell },
  { key: "profile", name: "Profile and account", icon: UserRound },
];
const candidateLink = (key: string) =>
  key === "dashboard" ? "/candidate" : `/candidate?view=${key}`;
const validId = (value: string | null) =>
  value && /^[1-9]\d{0,14}$/.test(value) ? value : null;

export default function CandidatePage() {
  return (
    <Suspense
      fallback={
        <main className="candidate-shell" id="main-content">
          <Loading subject="candidate workspace" />
        </main>
      }
    >
      <CandidateWorkspace />
    </Suspense>
  );
}

function CandidateWorkspace() {
  const params = useSearchParams();
  const result = useCandidateData<CandidateSession>("auth/session");
  const [sessionUpdate, setSessionUpdate] = useState<
    Session | CandidateSession
  >();
  const session = (sessionUpdate || result.data) as
    CandidateSession | undefined;
  const applicationId = validId(params.get("application"));
  const applyId = validId(params.get("apply"));
  const resumeFor = validId(params.get("resumeFor"));
  const active =
    navigation.find((section) => section.key === params.get("view")) ||
    navigation[0];
  const heading = applyId
    ? "Job application"
    : applicationId
      ? "Application details"
      : active.key === "dashboard"
        ? "Candidate dashboard"
        : active.name;

  return (
    <>
      <SiteHeader session={session} onSession={setSessionUpdate} />
      <main id="main-content" tabIndex={-1} className="candidate-shell">
        {!session ? (
          <LoadState result={result} subject="candidate workspace">
            {() => null}
          </LoadState>
        ) : !session.user ? (
          <Section title="Candidate workspace">
            <p>
              Sign in as a candidate to manage your job search and applications.
            </p>
            {session.demo_mode ? (
              <DemoEntry />
            ) : (
              <Link className="button" href="/?signin=1">
                Sign in
              </Link>
            )}
          </Section>
        ) : session.user.role !== "jobseeker" ? (
          <Section title="Candidate workspace">
            <p>This workspace is available to candidates.</p>
            <Link className="button" href="/employer">
              Open employer dashboard
            </Link>
          </Section>
        ) : (
          <>
            <div className="candidate-intro">
              <h1>{heading}</h1>
              {active.key === "dashboard" && !applyId && !applicationId && (
                <p>Manage your applications, saved jobs and alerts.</p>
              )}
            </div>
            <div className="candidate-layout">
              <nav className="candidate-nav" aria-label="Candidate navigation">
                {navigation.map(({ key, name, icon: Icon }) => {
                  const current =
                    applicationId || applyId
                      ? key === "applications"
                      : key === active.key;
                  return (
                    <Link
                      key={key}
                      href={candidateLink(key)}
                      aria-current={current ? "page" : undefined}
                    >
                      <Icon aria-hidden size={18} /> {name}
                    </Link>
                  );
                })}
              </nav>
              <div
                className="candidate-content"
                key={
                  applyId
                    ? `apply-${applyId}`
                    : applicationId
                      ? `application-${applicationId}`
                      : active.key
                }
              >
                {applyId ? (
                  <Apply jobId={applyId} demo={session.demo_mode} />
                ) : applicationId ? (
                  <ApplicationDetail applicationId={applicationId} />
                ) : active.key === "dashboard" ? (
                  <Dashboard />
                ) : active.key === "applications" ? (
                  <Applications />
                ) : active.key === "saved" ? (
                  <SavedJobs />
                ) : active.key === "recommended" ? (
                  <Recommended />
                ) : active.key === "resumes" ? (
                  <ResumeManager
                    demo={session.demo_mode}
                    returnTo={
                      resumeFor ? `/candidate?apply=${resumeFor}` : undefined
                    }
                  />
                ) : active.key === "alerts" ? (
                  <Alerts />
                ) : active.key === "matches" ? (
                  <Matches />
                ) : active.key === "notifications" ? (
                  <Notifications />
                ) : (
                  <Profile session={session} onSession={setSessionUpdate} />
                )}
              </div>
            </div>
          </>
        )}
      </main>
    </>
  );
}

const metrics: { key: string; label: string; link: string }[] = [
  { key: "applications", label: "Applications", link: "applications" },
  { key: "submitted", label: "Submitted", link: "applications" },
  { key: "interview", label: "Interviews", link: "applications" },
  { key: "rejected", label: "Rejected", link: "applications" },
  { key: "saved", label: "Saved jobs", link: "saved" },
  { key: "matches", label: "New alert matches", link: "matches" },
  { key: "unread", label: "Unread notifications", link: "notifications" },
];

function Dashboard() {
  const result = useCandidateData<DashboardData>("dashboard");
  return (
    <LoadState result={result} subject="dashboard">
      {(data) => (
        <>
          <div className="candidate-metrics" aria-label="Job search summary">
            {metrics.map((metric) => (
              <Link
                className="candidate-metric"
                key={metric.key}
                href={
                  candidateLink(metric.link) +
                  (["submitted", "interview", "rejected"].includes(metric.key)
                    ? `&status=${metric.key}`
                    : "")
                }
              >
                <span>{metric.label}</span>
                <strong>{data.metrics[metric.key] ?? 0}</strong>
              </Link>
            ))}
          </div>
          <Section
            title="Recent applications"
            action={
              <Link
                className="candidate-inline-link"
                href="/candidate?view=applications"
              >
                View all <ArrowRight size={16} aria-hidden />
              </Link>
            }
          >
            <ApplicationRows items={data.recent} />
          </Section>
          <Section
            title="Recommended jobs"
            action={
              <Link
                className="candidate-inline-link"
                href="/candidate?view=recommended"
              >
                View recommendations <ArrowRight size={16} aria-hidden />
              </Link>
            }
          >
            {data.recommended.length ? (
              <ul className="candidate-list">
                {data.recommended.map((job) => (
                  <JobRow job={job} key={job.id} />
                ))}
              </ul>
            ) : (
              <Empty title="No jobs to recommend yet" />
            )}
          </Section>
        </>
      )}
    </LoadState>
  );
}

function SavedJobs() {
  const [page, setPage] = useState(1);
  const items = useCandidateData<Page<Job>>(`saved?page=${page}`);
  const mutation = useCandidateAction();
  return (
    <Section title="Bookmarked roles">
      <Notice {...mutation.notice} />
      <LoadState result={items} subject="saved jobs">
        {(data) => (
          <>
            {data.results.length ? (
              <ul className="candidate-list">
                {data.results.map((job) => (
                  <JobRow
                    key={job.id}
                    job={job}
                    action={
                      <button
                        type="button"
                        className="candidate-secondary"
                        disabled={mutation.busy}
                        aria-label={`Remove saved job: ${job.title}`}
                        onClick={() =>
                          mutation.run(async () => {
                            await candidateAction(`saved/${job.id}`, "DELETE");
                            if (data.results.length === 1 && page > 1)
                              setPage(page - 1);
                            else items.reload();
                          }, "Job removed from saved jobs.")
                        }
                      >
                        Remove
                      </button>
                    }
                  />
                ))}
              </ul>
            ) : (
              <Empty title="No saved jobs yet">
                <Link className="candidate-inline-link" href="/">
                  Find jobs <ArrowRight size={16} aria-hidden />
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

function Recommended() {
  const items = useCandidateData<Recommendations>("jobs/recommended");
  return (
    <Section title="Roles for you">
      <LoadState result={items} subject="recommendations">
        {(data) => (
          <>
            <p>
              {data.fallback
                ? "Showing recent jobs until we find a match for your profile."
                : "These roles match skills or education from your profile and resume."}
            </p>
            {data.results.length ? (
              <ul className="candidate-list">
                {data.results.map((job) => (
                  <JobRow
                    key={job.id}
                    job={job}
                    matches={data.matches?.[job.id]}
                  />
                ))}
              </ul>
            ) : (
              <Empty title="No jobs to recommend yet" />
            )}
            <Link
              className="candidate-inline-link"
              href="/candidate?view=profile"
            >
              Update profile
            </Link>
          </>
        )}
      </LoadState>
    </Section>
  );
}
