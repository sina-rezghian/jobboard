"use client";

import Link from "next/link";
import { useRouter, type ReadonlyURLSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowUpRight, Check } from "lucide-react";
import { api, type Session } from "../api";
import {
  employerHref, pageNumber, useResource,
  type Company, type EmployerSession, type Notification, type PageData,
} from "./data";
import { ActionMessage, Badge, DataState, Empty, Pagination, Timestamp, useAction } from "./ui";

export function Account({ session, onSession }: { session: EmployerSession; onSession: (session: Session) => void }) {
  const profileAction = useAction();
  const passwordAction = useAction();
  const profile = session.profile;

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    profileAction.run(async () => {
      const updated = await api<{ profile: Company }>("auth/profile", session.csrf_token, form, { method: "PATCH" });
      onSession({ ...session, profile: updated.profile } as EmployerSession);
    }, "Company profile saved.");
  }

  function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const values = Object.fromEntries(new FormData(element));
    passwordAction.run(async () => {
      if (values.new_password !== values.confirm_password) throw new Error("The new passwords do not match.");
      await api("auth/password", session.csrf_token, {
        current_password: values.current_password,
        new_password: values.new_password,
      });
      element.reset();
    }, "Password changed.");
  }

  return <>
    <div className="em-section-title"><h2>Account</h2></div>
    <div className="em-account-grid">
      <section className="em-card">
        <h2>Company profile</h2>
        {session.demo_mode && <p className="em-muted">Use a fictional company name and description in this demo.</p>}
        <form className="em-form em-form-inline" onSubmit={saveProfile}>
          <label>Company name<input name="company_name" defaultValue={profile?.company_name ?? ""} maxLength={100} required /></label>
          <label>Company description<textarea name="company_description" defaultValue={profile?.company_description ?? ""} rows={5} /></label>
          {!session.demo_mode && <>
            <label>Company website<input name="website" type="url" defaultValue={profile?.website ?? ""} /></label>
            <label>Company phone<input name="phone" type="tel" defaultValue={profile?.phone ?? ""} /></label>
          </>}
          <ActionMessage action={profileAction} />
          <button className="button" disabled={profileAction.pending}>{profileAction.pending ? "Saving…" : "Save company profile"}</button>
        </form>
      </section>
      <section className="em-card">
        <h2>{session.demo_mode ? "Demo account" : "Sign-in details"}</h2>
        <dl className="em-profile">
          <dt>Username</dt><dd>{session.user?.username}</dd>
          {!session.demo_mode && session.user?.email && <><dt>Email</dt><dd>{session.user.email} {session.user.is_email_verified && <Badge status="published">Verified</Badge>}</dd></>}
        </dl>
        {session.demo_mode ? <p className="em-muted">Demo accounts use a fictional identity. You can switch roles or reset your demo from the site header.</p> :
          <form className="em-form em-form-inline" onSubmit={changePassword}>
            <label>Current password<input name="current_password" type="password" autoComplete="current-password" required /></label>
            <label>New password<input name="new_password" type="password" autoComplete="new-password" maxLength={128} required /></label>
            <label>Confirm new password<input name="confirm_password" type="password" autoComplete="new-password" maxLength={128} required /></label>
            <ActionMessage action={passwordAction} />
            <button className="em-secondary" disabled={passwordAction.pending}>{passwordAction.pending ? "Changing…" : "Change password"}</button>
          </form>}
      </section>
    </div>
  </>;
}

function notificationHref(value: string) {
  if (typeof value !== "string") return null;
  const legacyApplication = /^\/(?:dashboard\/applications|jobs\/application)\/(\d+)\/?$/.exec(value);
  if (legacyApplication) return employerHref("applicants", { application: legacyApplication[1] });
  if (!value.startsWith("/employer?")) return null;
  const params = new URLSearchParams(value.slice("/employer?".length));
  const application = params.get("application");
  const vacancy = params.get("vacancy");
  if (application && /^\d+$/.test(application)) return employerHref("applicants", { application });
  if (vacancy && /^\d+$/.test(vacancy)) return employerHref("vacancies", { vacancy });
  return null;
}

export function Notifications({ session, search }: { session: EmployerSession; search: ReadonlyURLSearchParams }) {
  const page = pageNumber(search.get("page"));
  const { data, error, retry } = useResource<PageData<Notification>>("notifications?page=" + page);
  const action = useAction();
  const [readAll, setReadAll] = useState(false);
  const [readIds, setReadIds] = useState<number[]>([]);
  const pendingItems = data?.results.some(item => !item.is_read && !readIds.includes(item.id));

  function mark(id?: number) {
    action.run(async () => {
      if (id) {
        await api("notifications/" + id + "/read", session.csrf_token, {});
        setReadIds(ids => [...ids, id]);
      } else {
        await api("notifications/read-all", session.csrf_token, {});
        setReadAll(true);
      }
    }, id ? "Notification marked as read." : "All notifications marked as read.");
  }

  return <>
    <div className="em-section-title">
      <h2>Notifications</h2>
      {!readAll && (pendingItems || data?.next || data?.previous) && <button className="em-secondary" disabled={action.pending} onClick={() => mark()}><Check size={17} aria-hidden /> Mark all as read</button>}
    </div>
    <ActionMessage action={action} />
    {!data ? <DataState label="Loading notifications" error={error} retry={retry} /> : !data.results.length ?
      <Empty title="You’re all caught up"><p>New hiring activity will appear here.</p></Empty> :
      <ul className="em-notifications">
        {data.results.map(item => {
          const href = notificationHref(item.url);
          const isRead = readAll || item.is_read || readIds.includes(item.id);
          return <li key={item.id} className="em-card">
            <div className="em-vacancy-title"><h3>{item.title}</h3>{!isRead && <Badge status="interview">Unread</Badge>}</div>
            <p className="em-preserve">{item.message}</p>
            <div className="em-notification-footer">
              <Timestamp value={item.created_at} />
              <div className="em-actions">
                {href && <Link className="em-link" href={href}>View details <ArrowUpRight size={16} aria-hidden /></Link>}
                {!isRead && <button aria-label={"Mark as read: " + item.title} className="em-secondary" disabled={action.pending} onClick={() => mark(item.id)}>Mark as read</button>}
              </div>
            </div>
          </li>;
        })}
      </ul>}
    {data && <Pagination result={data} page={page} makeHref={next => employerHref("notifications", { page: next })} />}
  </>;
}

type SmsMessage = { ts: string; tag: string; phone: string; message: string; kind: string; application_id?: number };

export function SmsOutbox({ search }: { search: ReadonlyURLSearchParams }) {
  const router = useRouter();
  const kind = search.get("kind") ?? "";
  const { data, error, retry } = useResource<{ results: SmsMessage[] }>("dashboard/sms-log?kind=" + encodeURIComponent(kind));

  return <>
    <div className="em-section-title"><h2>SMS outbox</h2></div>
    <p className="em-muted">Simulated messages recorded in this development environment.</p>
    <div className="em-filter">
      <label>Message type<select value={kind} onChange={event => router.push(employerHref("sms", { kind: event.target.value }))}>
        <option value="">All messages</option><option value="interview">Interview</option><option value="rejected">Rejection</option>
      </select></label>
    </div>
    {!data ? <DataState label="Loading simulated messages" error={error} retry={retry} /> : !data.results.length ? <Empty title="No simulated messages" /> :
      <ul className="em-notifications">{data.results.map((message, index) => <li className="em-card" key={message.ts + ":" + index}>
        <h3>{message.kind === "interview" ? "Interview" : message.kind === "rejected" ? "Rejection" : message.tag || "Message"}</h3>
        <p className="em-preserve">{message.message}</p>
        <div className="em-notification-footer">
          <span>{message.ts && <Timestamp value={message.ts} />} {message.phone}</span>
          {message.application_id && <Link className="em-link" href={employerHref("applicants", { application: message.application_id })}>Review application</Link>}
        </div>
      </li>)}</ul>}
  </>;
}
