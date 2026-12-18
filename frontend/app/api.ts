export type Job = {
  id: number;
  title: string;
  description: string;
  company: string;
  location: string;
  created_at: string;
  min_salary: number | null;
  max_salary: number | null;
  is_saved: boolean;
  job_type: string;
  experience_level: string;
  required_skills: string;
  benefits: string;
  cover_letter_required: boolean;
};
export type Results = {
  count: number;
  results: Job[];
  next: string | null;
  previous: string | null;
};
export type Session = {
  user: { role: string; username: string } | null;
  demo_mode: boolean;
  csrf_token: string;
};

export async function api<T>(
  path: string,
  csrf?: string,
  body?: object,
): Promise<T> {
  const [endpoint, query] = path.split("?");
  const response = await fetch(
    "/api/v1/" + endpoint + "/" + (query ? "?" + query : ""),
    {
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
      ...(csrf
        ? {
            method: body ? "POST" : "DELETE",
            headers: {
              "Content-Type": "application/json",
              "X-CSRFToken": csrf,
            },
            body: JSON.stringify(body),
          }
        : {}),
    },
  );
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const validation =
      response.status === 400 && data
        ? Object.entries(data)
            .map(([field, text]) => field + ": " + text)
            .join(" ")
        : null;
    throw Error(
      data?.detail ||
        validation ||
        "Unable to reach JobBoard. Please try again.",
    );
  }
  return data;
}
