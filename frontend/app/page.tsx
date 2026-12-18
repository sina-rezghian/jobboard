"use client";
import { useEffect, useState } from "react";
import {
  Search,
  MapPin,
  Bookmark,
  SlidersHorizontal,
  ChevronDown,
  ArrowRight,
  Plus,
  Menu,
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
type Panel = AuthPanel | "menu" | "filters" | Job | null;
const message = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
export default function Board() {
  const [session, setSession] = useState<Session>();
  const [issue, setIssue] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [panel, setPanel] = useState<Panel>(null);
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
  const demo = session?.demo_mode || process.env.NEXT_PUBLIC_PORTFOLIO_DEMO === "1";
  const params = new URLSearchParams();
  for (const [field, value] of Object.entries(filters)) {
    for (const option of [value].flat())
      if (option) params.append(field, option);
  }
  const path = saved ? "saved?page=" + filters.page : "jobs?" + params;
  const key = path + ":" + attempt;
  const result = response?.key === key ? response : null;
  const data = result?.data;
  const selected = groups.filter(([field]) => filters[field].length).length;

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
  async function mutate(task: (csrf: string) => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setIssue("");
    try {
      const current = await api<Session>("auth/session");
      await task(current.csrf_token);
    } catch (e) {
      setIssue(message(e));
    } finally {
      setBusy(false);
    }
  }
  function signIn(fields: object) {
    mutate(async (csrf) => {
      const s = await api<Session>(
        demo ? "auth/demo" : "auth/login",
        csrf,
        fields,
      );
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
  const links = (
    <>
      <button
        className={!saved ? "active" : ""}
        onClick={() => navigate(false)}
      >
        Find jobs
      </button>
      {!employer && (
        <button
          className={saved ? "active" : ""}
          onClick={() => navigate(true)}
        >
          Saved jobs
        </button>
      )}
      {user && !demo && <a href="/jobs/dashboard/">Dashboard</a>}
    </>
  );
  const account = user ? (
    <button
      disabled={busy}
      onClick={() =>
        mutate(async (csrf) => {
          await api("auth/logout", csrf, {});
          setSession(undefined);
          navigate(false);
          reload((n) => n + 1);
          setNotice("Signed out");
        })
      }
    >
      Sign out
    </button>
  ) : (
    <button onClick={() => open("login")}>Sign in</button>
  );
  const postLabel = (
    <>
      <Plus size={17} />
      Post a job
    </>
  );
  const post =
    session &&
    !demo &&
    (!user || employer) &&
    (user ? (
      <a className="button dark" href="/jobs/create/">
        {postLabel}
      </a>
    ) : (
      <button className="button dark" onClick={() => open("employer")}>
        {postLabel}
      </button>
    ));
  const controls = (
    <div className="controls">
      <div className="row">
        <h2 id={panel === "filters" ? "modal-heading" : undefined}>
          <SlidersHorizontal size={19} />
          Filters
        </h2>
        <button
          className="link"
          onClick={() =>
            change({
              job_type: [] as string[],
              experience_level: [] as string[],
              min_salary: "",
            })
          }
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
    </div>
  );
  const error = issue && <p role="alert">{issue}</p>;
  return (
    <>
      <header>
        <div className="wrap">
          <button onClick={() => navigate(false)} className="brand">
            <svg
              width="30"
              height="30"
              viewBox="0 0 36 36"
              aria-hidden
              fill="currentColor"
            >
              <path d="M1 33V20l9-5v18zm12 0V13l9-5v25zm12 0V6l9-5v32z" />
            </svg>
            JobBoard
          </button>
          <nav>{links}</nav>
          <div className="actions">
            {account}
            {post}
          </div>
          <button
            className="mobile"
            aria-label="Menu"
            onClick={() => open("menu")}
          >
            <Menu />
          </button>
        </div>
      </header>
      <main>
        {demo && <p role="note" style={{ padding: "12px 20px", background: "#edf1f7", color: "#24364d", borderRadius: 8, marginBottom: 16 }}>Portfolio demo — fictional vacancies and sample accounts; no real applications or uploads.</p>}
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
                    {session && !employer && !demo && (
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
          {panel === "menu" ? (
            <div className="menu">
              <h2 id="modal-heading">Menu</h2>
              {links}
              {account}
              {post}
            </div>
          ) : panel === "filters" ? (
            <>
              {controls}
              <button className="button" onClick={() => open(null)}>
                Show jobs
              </button>
            </>
          ) : typeof panel === "string" ? (
            <Auth
              panel={panel}
              demo={demo}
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
              {!demo && !employer && user && (
                <button
                  className="link"
                  disabled={busy}
                  onClick={() => {
                    toggle(panel);
                    open(null);
                  }}
                >
                  {panel.is_saved ? "Remove from saved jobs" : "Save job"}
                </button>
              )}
              {demo ? (
                <p>Applications are disabled in this read-only demo.</p>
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
                  <a className="button" href={"/jobs/apply/" + panel.id + "/"}>
                    Apply now
                    <ArrowRight size={18} />
                  </a>
                )
              )}
            </>
          )}
          {error}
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
