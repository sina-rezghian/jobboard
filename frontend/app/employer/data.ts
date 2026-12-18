"use client";

import { useEffect, useState } from "react";
import { api, type Job, type Session } from "../api";

export type Company = {
  company_name: string;
  company_description: string | null;
  phone: string | null;
  website: string | null;
};

export type EmployerSession = Session & {
  user: (NonNullable<Session["user"]> & { email?: string; is_email_verified?: boolean }) | null;
  profile?: Company | null;
  sms_simulation?: boolean;
};

export type PageData<T> = {
  results: T[];
  previous: string | null;
  next: string | null;
  count: number;
};

export type Vacancy = Job & { is_published: boolean; application_count: number };

export const statuses = {
  submitted: "Submitted",
  interview: "Interview",
  rejected: "Rejected",
};
export type Status = keyof typeof statuses;

export type Note = { id: number; content: string; created_at: string };
export type Application = {
  id: number;
  job: Vacancy;
  candidate: string;
  candidate_email?: string | null;
  candidate_phone?: string | null;
  candidate_education: string | null;
  candidate_skills: string | null;
  status: Status;
  cover_letter: string | null;
  note: string | null;
  has_resume: boolean;
  submitted_at: string;
  interview_date: string | null;
  interview_time: string | null;
  events: { id: number; status: Status; note: string; created_at: string }[];
  notes: Note[];
};

export type Dashboard = {
  metrics: Record<Status | "jobs" | "applications" | "unread", number>;
  weekly: { labels: string[]; values: number[]; from: string; to: string };
  recent: Application[];
};

export type Notification = {
  id: number;
  title: string;
  message: string;
  url: string;
  is_read: boolean;
  created_at: string;
};

export function describeError(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

export function useResource<T>(endpoint: string | null) {
  const [attempt, setAttempt] = useState(0);
  const key = endpoint ? endpoint + ":" + attempt : null;
  const [response, setResponse] = useState<{ key: string; data?: T; error?: string }>();

  useEffect(() => {
    if (!endpoint || !key) return;
    let active = true;
    api<T>(endpoint)
      .then(data => { if (active) setResponse({ key, data }); })
      .catch(error => { if (active) setResponse({ key, error: describeError(error) }); });
    return () => { active = false; };
  }, [endpoint, key]);

  return {
    data: response?.key === key ? response?.data : undefined,
    error: response?.key === key ? response?.error : undefined,
    retry: () => setAttempt(value => value + 1),
  };
}

export function displayDate(value: string) {
  const options = { dateStyle: "medium" } as const;
  if (value.length === 10) {
    return new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(new Date(value));
  }
  return new Intl.DateTimeFormat("en-GB", options).format(new Date(value));
}

export function employerHref(view: string, search: Record<string, string | number> = {}) {
  const query = new URLSearchParams({ view });
  Object.entries(search).forEach(([name, value]) => {
    if (value !== "") query.set(name, String(value));
  });
  return "/employer?" + query;
}

export function pageNumber(value: string | null) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}
