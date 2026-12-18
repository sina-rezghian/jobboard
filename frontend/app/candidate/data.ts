"use client";

import { useEffect, useState } from "react";
import { api, type Job, type Session } from "../api";

export type CandidateProfile = {
  full_name: string;
  education: string | null;
  skills: string | null;
  phone: string | null;
};
export type CandidateSession = Session & {
  user:
    | (NonNullable<Session["user"]> & {
        email: string;
        is_email_verified: boolean;
      })
    | null;
  profile: CandidateProfile | null;
};
export type Page<T> = {
  results: T[];
  count: number;
  previous: string | null;
  next: string | null;
};
export type Resume = {
  id: number;
  title: string;
  education: string | null;
  skills: string | null;
  created_at: string;
};
export type ApplicationStatus = "submitted" | "interview" | "rejected";
export type Application = {
  id: number;
  job: Job;
  status: ApplicationStatus;
  submitted_at: string;
  cover_letter: string | null;
  note: string | null;
  interview_date: string | null;
  interview_time: string | null;
  has_resume?: boolean;
  events: {
    id: number;
    status: ApplicationStatus;
    note: string;
    created_at: string;
  }[];
};
export type Alert = {
  id: number;
  keywords: string;
  location: string;
  skills: string;
  min_salary: number | null;
  max_salary: number | null;
  is_enabled: boolean;
};
export type Match = {
  id: number;
  job: Job;
  is_seen: boolean;
  created_at: string;
};
export type Notification = {
  id: number;
  title: string;
  message: string | null;
  url: string | null;
  is_read: boolean;
  created_at: string;
};
export type Dashboard = {
  metrics: Record<string, number>;
  recent: Application[];
  saved: Job[];
  recommended: Job[];
};
export type Recommendations = {
  results: Job[];
  fallback: boolean;
  matches?: Record<string, string[]>;
};

type LoadResult<T> = { data?: T; error?: string; reload: () => void };
type Response<T> = { key: string; data?: T; error?: string };

export function errorMessage(error: unknown) {
  if (error instanceof Error && error.name === "TimeoutError")
    return "The server took too long to respond. Try again.";
  if (error instanceof TypeError)
    return "Could not reach JobBoard. Check your connection and try again.";
  return error instanceof Error
    ? error.message
    : "Something went wrong. Try again.";
}

export function useCandidateData<T>(path: string | null): LoadResult<T> {
  const [version, setVersion] = useState(0);
  const [response, setResponse] = useState<Response<T>>();
  const key = `${path}:${version}`;
  useEffect(() => {
    if (!path) return;
    const request = new AbortController();
    api<T>(path, undefined, undefined, { signal: request.signal }).then(
      (data) => !request.signal.aborted && setResponse({ key, data }),
      (error: unknown) =>
        !request.signal.aborted &&
        setResponse({ key, error: errorMessage(error) }),
    );
    return () => request.abort();
  }, [path, key]);

  return {
    ...(response?.key === key ? response : {}),
    reload: () => setVersion((previous) => previous + 1),
  };
}

export async function candidateAction<T>(
  path: string,
  method: "POST" | "PATCH" | "DELETE",
  body?: object,
) {
  const { csrf_token } = await api<Session>("auth/session");
  return api<T>(path, csrf_token, body, { method });
}

export const statusLabel: Record<ApplicationStatus, string> = {
  submitted: "Submitted",
  interview: "Interview",
  rejected: "Rejected",
};
const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });
export function formatDate(date: string) {
  return dateFormat.format(
    new Date(date.length === 10 ? `${date}T12:00:00` : date),
  );
}
