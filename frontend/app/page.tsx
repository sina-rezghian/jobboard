"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { DemoEntry, SiteHeader } from "./site-header";
import {
  Search,
  MapPin,
  Bookmark,
  SlidersHorizontal,
  ChevronDown,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  SearchX,
  Check,
} from "lucide-react";
import { api, type Job, type Results, type Session } from "./api";
import { Modal, Meta, Mark, salary, age, types, levels } from "./components";

const initial = {
  q: "",
  location: "",
  job_type: [] as string[],
  experience_level: [] as string[],
  min_salary: "",
  max_salary: "",
  company: "",
  skills: "",
  cover_letter_required: "",
  sort: "newest",
  page: "1",
};
const groups = [
  ["job_type", "Job type", types],
  ["experience_level", "Experience level", levels],
  [
    "min_salary",
    "Minimum salary",
    {
      "30000": "£30,000",
      "50000": "£50,000",
      "70000": "£70,000",
      "90000": "£90,000",
    },
  ],
] as const;
import { Auth, type AuthPanel } from "./auth";
type Panel = AuthPanel | "filters" | Job | null;
const message = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
export default function BoardPage() {
  return (
    <Suspense
      fallback={
        <main className="wrap">
          <p role="status">Loading JobBoard…</p>
        </main>
      }
    >
      <Board />
    </Suspense>
  );
}

function Board() {
  const search = useSearchParams();
  const deepLink = search.get("job");
  const signInRequested = search.get("signin") === "1";
  const registration = search.get("register");
  const [advanced, setAdvanced] = useState(initial);
  const [skillSuggestions, setSkillSuggestions] = useState<string[]>([]);
  const [session, setSession] = useState<Session>();
  const [issue, setIssue] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [panel, setPanel] = useState<Panel>(
    registration === "employer"
      ? "employer"
      : registration === "candidate"
        ? "register"
        : signInRequested
          ? "login"
          : null,
  );
  const [intent, setIntent] = useState<Job | "saved" | null>(null);
  const [saved, setSaved] = useState(false);
  const [filters, setFilters] = useState(initial);
  const [form, setForm] = useState({ q: "", location: "" });
  const [attempt, reload] = useState(0);
  const [response, setResponse] = useState<{
    key: string;
    data?: Results;
    error?: string;
  }>();
  const user = session?.user;
  const employer = user?.role === "employer";
  const demo = session?.demo_mode;
  const params = new URLSearchParams();
  for (const [field, value] of Object.entries(filters)) {
    for (const option of [value].flat())
      if (option) params.append(field, option);
  }
  const path = saved ? "saved?page=" + filters.page : "jobs?" + params;
  const key = path + ":" + attempt;
  const result = response?.key === key ? response : null;
  const data = result?.data;
  const selected =
    groups.filter(([field]) => filters[field].length).length +
    [
      filters.max_salary,
      filters.company,
      filters.skills,
      filters.cover_letter_required,
    ].filter(Boolean).length;

  useEffect(() => {
    if (!deepLink || !/^\d+$/.test(deepLink)) return;
    const controller = new AbortController();
    api<Job>("jobs/" + deepLink, undefined, undefined, {
      signal: controller.signal,
    })
      .then(setPanel)
      .catch(() => {
        if (!controller.signal.aborted)
          setIssue("This job is no longer available.");
      });
    return () => controller.abort();
  }, [deepLink]);

  useEffect(() => {
    const prefix = advanced.skills.split(",").at(-1)?.trim() ?? "";
    if (!prefix) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api<{ results: string[] }>(
        "jobs/skills?q=" + encodeURIComponent(prefix),
        undefined,
        undefined,
        { signal: controller.signal },
      )
        .then((data) => setSkillSuggestions(data.results))
        .catch(() => {
          if (!controller.signal.aborted) setSkillSuggestions([]);
        });
    }, 140);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [advanced.skills]);

  useEffect(() => {
    let active = true;
    api<Session>("auth/session")
      .then((s) => {
        if (active) setSession(s);
      })
      .catch(() => {
        if (active) setIssue("Could not load your account. Refresh to retry.");
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  useEffect(() => {
    let active = true;
    api<Results>(path)
      .then((data) => {
        if (active) setResponse({ key, data });
      })
      .catch((e) => {
        if (active) setResponse({ key, error: message(e) });
      });
    return () => {
      active = false;
    };
  }, [key, path]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3200);
    return () => clearTimeout(timer);
  }, [notice]);
  function open(next: Panel) {
    if (!next) setIntent(null);
    setIssue("");
    setPanel(next);
  }
  function change(delta: Partial<typeof filters>) {
    setFilters({ ...filters, page: "1", ...delta });
  }
  function reset() {
    setForm({ q: "", location: "" });
    setFilters(initial);
    setAdvanced(initial);
  }
  function navigate(toSaved: boolean) {
    if (toSaved && !user) {
      setIntent("saved");
      open("login");
      return;
    }
    setSaved(toSaved);
    reset();
    open(null);
    window.scrollTo(0, 0);
  }
  async function mutate<T>(task: (csrf: string) => Promise<T>) {
    if (busy) return;
    setBusy(true);
    setIssue("");
    try {
      const current = await api<Session>("auth/session");
      return await task(current.csrf_token);
    } catch (e) {
      setIssue(message(e));
    } finally {
      setBusy(false);
    }
  }
  function signIn(fields: object) {
    mutate(async (csrf) => {
      const s = await api<Session>("auth/login", csrf, fields);
      setSession(s);
      if (intent === "saved" && s.user?.role === "jobseeker") {
        setSaved(true);
        reset();
      }
      open(intent && intent !== "saved" ? intent : null);
      setIntent(null);
      reload((n) => n + 1);
      if (!intent || intent === "saved")
        setNotice("Signed in as " + s.user?.username);
    });
  }
  function toggle(j: Job) {
    if (!user) {
      setIntent(j);
      open("login");
      return;
    }
    mutate(async (csrf) => {
      if (j.is_saved) await api("saved/" + j.id, csrf);
      else await api("saved", csrf, { job_id: j.id });
      setNotice(j.is_saved ? "Removed from saved jobs" : "Job saved");
      setPanel((current) =>
        typeof current === "object" && current?.id === j.id
          ? { ...current, is_saved: !j.is_saved }
          : current,
      );
      if (saved) {
        if (data?.results.length === 1 && filters.page !== "1")
          change({ page: String(+filters.page - 1) });
        else reload((n) => n + 1);
      } else
        setResponse((prev) =>
          prev?.data
            ? {
                ...prev,
                data: {
                  ...prev.data,
                  results: prev.data.results.map((item) =>
                    item.id === j.id
                      ? { ...item, is_saved: !j.is_saved }
                      : item,
                  ),
                },
              }
            : prev,
        );
    });
  }
  const controls = (
    <div className="controls">
      <div className="row">
        <h2 id={panel === "filters" ? "modal-heading" : undefined}>
          <SlidersHorizontal size={19} />
          Filters
        </h2>
        <button
          className="link"
          onClick={() => {
            const values = { ...initial, ...form };
            setFilters(values);
            setAdvanced(values);
          }}
        >
          Reset
        </button>
      </div>
      {groups.map(([field, label, values]) => (
        <fieldset key={field}>
          <legend>{label}</legend>
          {Object.entries(values).map(([v, text]) => (
            <label key={v}>
              <input
                type={field === "min_salary" ? "radio" : "checkbox"}
                name={field}
                checked={
                  field === "min_salary"
                    ? filters[field] === v
                    : filters[field].includes(v)
                }
                onChange={(e) => {
                  if (field === "min_salary") change({ min_salary: v });
                  else
                    change({
                      [field]: e.target.checked
                        ? [...filters[field], v]
                        : filters[field].filter((option) => option !== v),
                    });
                }}
              />
              {text}
            </label>
          ))}
        </fieldset>
      ))}
      <fieldset className="advanced">
        <legend>More filters</legend>
        <label>
          Company
          <input
            value={advanced.company}
            maxLength={100}
            onChange={(e) =>
              setAdvanced({ ...advanced, company: e.target.value })
            }
          />
        </label>
        <label>
          Skills
          <input
            value={advanced.skills}
            maxLength={200}
            onChange={(e) =>
              setAdvanced({ ...advanced, skills: e.target.value })
            }
          />
        </label>
        {advanced.skills.trim() && skillSuggestions.length > 0 && (
          <div className="skill-suggestions" aria-label="Skill suggestions">
            {skillSuggestions.slice(0, 5).map((skill) => (
              <button
                key={skill}
                className="link"
                onClick={() =>
                  setAdvanced({
                    ...advanced,
                    skills: [
                      ...advanced.skills
                        .split(",")
                        .slice(0, -1)
                        .map((s) => s.trim()),
                      skill,
                      "",
                    ].join(", "),
                  })
                }
              >
                {skill}
              </button>
            ))}
          </div>
        )}
        <label>
          Maximum salary
          <input
            type="number"
            min={0}
            step={1000}
            value={advanced.max_salary}
            onChange={(e) =>
              setAdvanced({ ...advanced, max_salary: e.target.value })
            }
          />
        </label>
        <label>
          Cover letter
          <select
            value={advanced.cover_letter_required}
            onChange={(e) =>
              setAdvanced({
                ...advanced,
                cover_letter_required: e.target.value,
              })
            }
          >
            <option value="">Any</option>
            <option value="true">Required</option>
            <option value="false">Optional</option>
          </select>
        </label>
        <button className="link" onClick={applyAdvanced}>
          Apply filters
        </button>
      </fieldset>
    </div>
  );
  function applyAdvanced() {
    change({
      company: advanced.company,
      skills: advanced.skills,
      max_salary: advanced.max_salary,
      cover_letter_required: advanced.cover_letter_required,
    });
    if (panel === "filters") open(null);
  }
  const error = issue && <p role="alert">{issue}</p>;
  return (
    <>
      <SiteHeader
        session={session}
        onSession={(next) => {
          setSession(next);
          navigate(false);
          reload((n) => n + 1);
          setNotice("Signed out");
        }}
        onSignIn={() => open("login")}
        onRegisterEmployer={() => open("employer")}
        onFind={() => navigate(false)}
        onSaved={() => navigate(true)}
        saved={saved}
      />
      {demo && user && (
        <div className="demo-message">
          <p className="wrap">
            Your private demo is active. Only enter fictional details.
          </p>
        </div>
      )}
      <main id="main-content">
        {!saved && (
          <section className="hero">
            <div className="wrap">
              <h1>
                Find your next role<span>.</span>
              </h1>
              <p>
                Discover opportunities across the UK, from startups to industry
                leaders.
              </p>
              <form
                className="search"
                role="search"
                onSubmit={(e) => {
                  e.preventDefault();
                  change(form);
                }}
              >
                <label>
                  <Search />
                  <input
                    aria-label="Keywords"
                    value={form.q}
                    placeholder="Job title, company, or keyword"
                    maxLength={200}
                    onChange={(e) => setForm({ ...form, q: e.target.value })}
                  />
                </label>
                <label>
                  <MapPin />
                  <input
                    aria-label="Location"
                    value={form.location}
                    placeholder="City or remote"
                    maxLength={100}
                    onChange={(e) =>
                      setForm({ ...form, location: e.target.value })
                    }
                  />
                </label>
                <button className="button">Search jobs</button>
              </form>
              {demo && !user && <DemoEntry />}
            </div>
          </section>
        )}
        <div className={"wrap board" + (saved ? " saved" : "")}>
          {!saved && <aside>{panel !== "filters" && controls}</aside>}
          <section className="results">
            <div className="row heading">
              {saved ? (
                <h1>Saved jobs</h1>
              ) : (
                <h2>
                  {filters.q || filters.location || selected
                    ? "Search results"
                    : "Latest jobs"}{" "}
                  {data && <small>{data.count}</small>}
                </h2>
              )}
              {!saved && (
                <>
                  <button
                    className="mobile refine"
                    onClick={() => open("filters")}
                  >
                    <SlidersHorizontal size={16} />
                    Filters {selected || ""}
                  </button>
                  <label className="sort">
                    <span>Sort by</span>
                    <select
                      aria-label="Sort by"
                      value={filters.sort}
                      onChange={(e) => change({ sort: e.target.value })}
                    >
                      <option value="newest">Most recent</option>
                      <option value="salary_high">Highest salary</option>
                      <option value="salary_low">Lowest salary</option>
                    </select>
                    <ChevronDown size={16} />
                  </label>
                </>
              )}
            </div>
            {!saved && (filters.q || filters.location) && (
              <button className="link clear" onClick={reset}>
                Clear search for{" "}
                {[filters.q, filters.location].filter(Boolean).join(" · ")} ×
              </button>
            )}
            {!panel && error}
            <div aria-live="polite" aria-busy={!result}>
              {!result ? (
                <div className="state">Loading jobs…</div>
              ) : !data ? (
                <div className="state">
                  <p role="alert">{result.error}</p>
                  <button
                    className="button"
                    onClick={() => {
                      setIssue("");
                      reload((n) => n + 1);
                    }}
                  >
                    Try again
                  </button>
                </div>
              ) : !data.count ? (
                <div className="state">
                  <SearchX />
                  <h3>{saved ? "No saved jobs yet" : "No matching jobs"}</h3>
                  <p>
                    {saved
                      ? "Use the bookmark on a listing to save it here."
                      : "Try a different title, location or filter."}
                  </p>
                  <button className="button" onClick={() => navigate(false)}>
                    Browse all jobs
                  </button>
                </div>
              ) : (
                data.results.map((j) => (
                  <article key={j.id}>
                    <Mark name={j.company} />
                    <div className="info">
                      <h3>
                        <button onClick={() => open(j)}>{j.title}</button>
                      </h3>
                      <div className="company">{j.company}</div>
                    </div>
                    {session && !employer && (!demo || user) && (
                      <button
                        className="bookmark"
                        disabled={busy}
                        aria-label={
                          (j.is_saved ? "Unsave " : "Save ") + j.title
                        }
                        aria-pressed={j.is_saved}
                        onClick={() => toggle(j)}
                      >
                        <Bookmark
                          size={21}
                          fill={j.is_saved ? "currentColor" : "none"}
                        />
                      </button>
                    )}
                    <div className="details">
                      <Meta job={j} />
                      <strong>{salary(j)}</strong>
                    </div>
                    <time dateTime={j.created_at}>{age(j.created_at)}</time>
                  </article>
                ))
              )}
            </div>
            {data && (data.next || data.previous) && (
              <div className="pages">
                {[-1, 1].map((step) => (
                  <button
                    key={step}
                    disabled={step === 1 ? !data.next : !data.previous}
                    onClick={() => {
                      change({ page: String(+filters.page + step) });
                      document.querySelector(".board")?.scrollIntoView();
                    }}
                  >
                    {step === 1 ? (
                      <>
                        Next
                        <ChevronRight />
                      </>
                    ) : (
                      <>
                        <ChevronLeft />
                        Previous
                      </>
                    )}
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
      {panel && (
        <Modal
          key={typeof panel === "string" ? panel : panel.id}
          close={() => open(null)}
        >
          {panel === "filters" ? (
            <>
              {controls}
              <button className="button" onClick={applyAdvanced}>
                Show jobs
              </button>
            </>
          ) : typeof panel === "string" ? (
            <Auth
              panel={panel}
              demo={demo}
              sms={session?.sms_simulation}
              sendSms={(values) =>
                mutate(async (csrf) => {
                  const result = await api<{ detail: string }>(
                    "auth/sms-send",
                    csrf,
                    values,
                  );
                  return result.detail;
                })
              }
              activateSms={(values) =>
                mutate(async (csrf) => {
                  const next = await api<Session>(
                    "auth/sms-activate",
                    csrf,
                    values,
                  );
                  setSession(next);
                  open(null);
                  reload((n) => n + 1);
                })
              }
              busy={busy}
              signIn={signIn}
              open={open}
              register={(values) =>
                mutate(async (csrf) => {
                  await api("auth/register", csrf, values);
                  open("registered");
                })
              }
            />
          ) : (
            <>
              <Mark name={panel.company} />
              <h2 id="modal-heading">{panel.title}</h2>
              <p>{panel.company}</p>
              <Meta job={panel} />
              <p>
                <strong>{salary(panel)}</strong>
              </p>
              <h3>About the role</h3>
              <p>{panel.description}</p>
              {panel.required_skills && (
                <>
                  <h3>Skills</h3>
                  <p>{panel.required_skills}</p>
                </>
              )}
              {panel.benefits && (
                <>
                  <h3>Benefits</h3>
                  <p>{panel.benefits}</p>
                </>
              )}
              {panel.cover_letter_required && <p>Cover letter required</p>}
              {!employer && user && (
                <button
                  className="link"
                  disabled={busy}
                  onClick={() => toggle(panel)}
                >
                  {panel.is_saved ? "Remove from saved jobs" : "Save job"}
                </button>
              )}
              {demo && !user ? (
                <DemoEntry />
              ) : !user ? (
                <button
                  className="button"
                  onClick={() => {
                    setIntent(panel);
                    open("login");
                  }}
                >
                  Sign in to apply
                </button>
              ) : (
                !employer && (
                  <Link
                    className="button"
                    href={"/candidate?apply=" + panel.id}
                  >
                    Apply now
                    <ArrowRight size={18} />
                  </Link>
                )
              )}
            </>
          )}
          {error}
          {notice && <p role="status">{notice}</p>}
        </Modal>
      )}
      {notice && !panel && (
        <div role="status" className="toast">
          <Check size={18} />
          {notice}
        </div>
      )}
    </>
  );
}
