"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Bell, BriefcaseBusiness, Building2, ChevronRight, LayoutGrid, MessageSquareText, Plus, Users } from "lucide-react";
import { api, type Session } from "../api";
import { SiteHeader } from "../site-header";
import { Account, Notifications, SmsOutbox } from "./account";
import { Applicants, ApplicationDetail, ApplicationRows } from "./applicants";
import { VacancyEditor, VacancyList } from "./vacancies";
import { ActionMessage, DataState, Empty, useAction } from "./ui";
import { employerHref, useResource, type Dashboard, type EmployerSession } from "./data";

const tabs = [
  ["overview", "Overview", LayoutGrid],
  ["vacancies", "Vacancies", BriefcaseBusiness],
  ["applicants", "Applicants", Users],
  ["notifications", "Notifications", Bell],
  ["account", "Account", Building2],
  ["sms", "SMS outbox", MessageSquareText],
] as const;

export function Workspace() {
  const search = useSearchParams();
  const current = useResource<EmployerSession>("auth/session");
  const [sessionUpdate, setSessionUpdate] = useState<EmployerSession>();
  const session = sessionUpdate ?? current.data;
  const tab = tabs.find(([view]) => view === search.get("view")) ?? tabs[0];
  const view = tab[0] === "sms" && !session?.sms_simulation ? "overview" : tab[0];
  const creating = search.get("create") === "1";
  const vacancy = search.get("vacancy");
  const application = search.get("application");
  const employer = session?.user?.role === "employer";
  const action = useAction();
  const onSession = (updated: Session) => setSessionUpdate(updated as EmployerSession);

  return <>
    <SiteHeader session={session} onSession={onSession} />
    <main id="main-content" className="em-workspace">
      <div className="em-wrap">
        {!session ? <DataState error={current.error} retry={current.retry} /> : !employer ? (
          <Empty title="Employer workspace">
            <p>{session.demo_mode ? "Explore hiring with fictional jobs and applicants." : "Sign in with an employer account to manage your vacancies and applicants."}</p>
            {session.demo_mode ? <button className="button" disabled={action.pending} onClick={() => action.run(async () => {
              onSession(await api<Session>("auth/demo", session.csrf_token, { role: "employer" }));
            })}>{action.pending ? "Opening workspace…" : "Explore as Employer"}</button> :
              <Link className="button" href="/?signin=1">Sign in</Link>}
            <ActionMessage action={action} />
          </Empty>
        ) : <>
          <div className="em-title">
            <div>
              <p>{session.profile?.company_name || session.user?.username}</p>
              <h1>Employer workspace</h1>
            </div>
            {!(view === "vacancies" && (creating || vacancy)) && (
              <Link className="button" href={employerHref("vacancies", { create: 1 })}>
                <Plus size={18} aria-hidden /> Post a job
              </Link>
            )}
          </div>
          <nav aria-label="Employer workspace" className="em-nav">
            {tabs.filter(([key]) => key !== "sms" || session.sms_simulation).map(([key, label, Icon]) =>
              <Link key={key} href={employerHref(key)} aria-current={key === view ? "page" : undefined}>
                <Icon size={17} aria-hidden /> {label}
              </Link>,
            )}
          </nav>
          <div className="em-content" key={session.user?.username}>
            {view === "overview" && <Overview />}
            {view === "vacancies" && (creating || vacancy ?
              <VacancyEditor key={creating ? "create" : vacancy} session={session} vacancy={creating ? null : vacancy} /> :
              <VacancyList search={search} />)}
            {view === "applicants" && (application ?
              <ApplicationDetail key={application} session={session} application={application} search={search} /> :
              <Applicants search={search} />)}
            {view === "account" && <Account session={session} onSession={onSession} />}
            {view === "notifications" && <Notifications session={session} search={search} />}
            {view === "sms" && <SmsOutbox search={search} />}
          </div>
        </>}
      </div>
    </main>
  </>;
}

function Overview() {
  const { data, error, retry } = useResource<Dashboard>("dashboard");
  if (!data) return <DataState error={error} retry={retry} label="Loading overview" />;
  const { metrics, weekly, recent } = data;
  const stats = [
    ["Published vacancies", metrics.jobs, "vacancies", {}],
    ["Applications", metrics.applications, "applicants", {}],
    ["Interviews", metrics.interview, "applicants", { status: "interview" }],
    ["Unread notifications", metrics.unread, "notifications", {}],
  ] as const;
  const maximum = Math.max(1, ...weekly.values);
  return <>
    <div className="em-stats">
      {stats.map(([label, count, view, query]) => (
        <Link key={label} className="em-card em-stat" href={employerHref(view, query)}>
          <div><p>{label}</p><strong>{count}</strong></div><ChevronRight size={18} aria-hidden />
        </Link>
      ))}
    </div>
    <div className="em-dashboard">
      <section className="em-card">
        <h2>Recent applications</h2>
        {recent.length ? <ApplicationRows items={recent} /> : <p className="em-muted">New applications will appear here.</p>}
        {!!recent.length && <Link href={employerHref("applicants")} className="em-link">View all applicants <ChevronRight size={16} aria-hidden /></Link>}
      </section>
      <section className="em-card">
        <h2>Application activity</h2>
        <p className="em-muted">Last seven days</p>
        <ol className="em-chart" aria-label="Applications per day">
          {weekly.labels.map((label, index) => (
            <li key={index}><span className="em-bar-slot"><span className="em-bar" aria-hidden style={{ height: Math.max(3, weekly.values[index] / maximum * 100) + "%" }} /></span><span className="em-chart-number">{weekly.values[index]}</span><span>{label}</span></li>
          ))}
        </ol>
      </section>
    </div>
  </>;
}
