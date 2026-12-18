export type Job = {
  id: number;
  title: string;
  description: string;
  company: string;
  company_description?: string;
  company_website?: string;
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
  user: {
    role: string;
    username: string;
    id?: number;
    email?: string;
    is_email_verified?: boolean;
  } | null;
  profile?: Record<string, unknown> | null;
  demo_mode: boolean;
  demo_expires_at?: string | null;
  sms_simulation?: boolean;
  csrf_token: string;
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  csrf?: string,
  body?: object,
  options?: { method?: string; signal?: AbortSignal },
): Promise<T> {
  const [endpoint, query] = path.split("?");
  const isForm = body instanceof FormData;
  const response = await fetch(
    "/api/v1/" + endpoint.replace(/\/$/, "") + "/" + (query ? "?" + query : ""),
    {
      cache: "no-store",
      signal: options?.signal
        ? AbortSignal.any([options.signal, AbortSignal.timeout(15000)])
        : AbortSignal.timeout(15000),
      method: options?.method ?? (csrf ? (body ? "POST" : "DELETE") : "GET"),
      headers: {
        ...(csrf ? { "X-CSRFToken": csrf } : {}),
        ...(body && !isForm ? { "Content-Type": "application/json" } : {}),
      },
      body: isForm ? body : body ? JSON.stringify(body) : undefined,
    },
  );
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    const validation =
      response.status === 400 && data
        ? Object.entries(data)
            .map(([field, detail]) => {
              const label = field.replaceAll("_", " ");
              return label + " — " + String(detail);
            })
            .join(" ")
        : null;
    throw new ApiError(
      response.status,
      data?.detail ||
        validation ||
        "Unable to reach JobBoard. Please try again.",
    );
  }
  return data;
}
