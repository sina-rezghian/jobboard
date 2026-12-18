"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeftRight, Menu, Plus } from "lucide-react";
import { api, type Session } from "./api";
import { Modal } from "./components";

type Role = "jobseeker" | "employer";
type Props = {
  session?: Session | null;
  onSession?: (session: Session) => void;
  onSignIn?: () => void;
  onRegisterEmployer?: () => void;
  onFind?: () => void;
  onSaved?: () => void;
  saved?: boolean;
};

export function SiteHeader({
  session,
  onSession,
  onSignIn,
  onRegisterEmployer,
  onFind,
  onSaved,
  saved,
}: Props) {
  const [dialog, setDialog] = useState<"menu" | "reset" | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const role = session?.user?.role === "employer" ? "employer" : "jobseeker";
  const user = session?.user;
  const demo = session?.demo_mode;
  const workspace = role === "employer" ? "/employer" : "/candidate";

  useEffect(() => {
    document.documentElement.dir =
      localStorage.getItem("jobboard-direction") === "rtl" ? "rtl" : "ltr";
  }, []);

  function toggleDirection() {
    const direction = document.documentElement.dir === "rtl" ? "ltr" : "rtl";
    document.documentElement.dir = direction;
    localStorage.setItem("jobboard-direction", direction);
  }

  async function changeSession(endpoint: string, nextRole?: Role) {
    if (pending) return;
    setError("");
    setPending(true);
    try {
      const current = await api<Session>("auth/session");
      const next = await api<Session>(
        endpoint,
        current.csrf_token,
        nextRole ? { role: nextRole } : {},
      );
      if (nextRole)
        window.location.assign(
          nextRole === "employer" ? "/employer" : "/candidate",
        );
      else if (onSession) {
        setDialog(null);
        onSession({ ...current, ...next, user: null });
      } else window.location.reload();
    } catch (issue) {
      setError(
        issue instanceof Error
          ? issue.message
          : "Could not update your session.",
      );
    } finally {
      setPending(false);
    }
  }

  const links = (
    <>
      {onFind ? (
        <button
          className={saved ? undefined : "active"}
          onClick={() => {
            setDialog(null);
            onFind();
          }}
        >
          Find jobs
        </button>
      ) : (
        <Link href="/">Find jobs</Link>
      )}
      {role !== "employer" &&
        (!demo || user) &&
        (onSaved ? (
          <button
            className={saved ? "active" : undefined}
            onClick={() => {
              setDialog(null);
              onSaved();
            }}
          >
            Saved jobs
          </button>
        ) : (
          user && <Link href="/candidate?view=saved">Saved jobs</Link>
        ))}
      {user && <Link href={workspace}>Dashboard</Link>}
    </>
  );
  const actions = demo ? (
    user ? (
      <>
        <button
          disabled={pending}
          onClick={() =>
            changeSession(
              "auth/demo",
              role === "jobseeker" ? "employer" : "jobseeker",
            )
          }
        >
          <ArrowLeftRight size={17} />
          {role === "jobseeker" ? "Switch to Employer" : "Switch to Candidate"}
        </button>
        <button
          disabled={pending}
          onClick={() => {
            setError("");
            setDialog("reset");
          }}
        >
          Reset demo
        </button>
        <button disabled={pending} onClick={() => changeSession("auth/logout")}>
          Sign out
        </button>
      </>
    ) : null
  ) : (
    <>
      {user ? (
        <button disabled={pending} onClick={() => changeSession("auth/logout")}>
          Sign out
        </button>
      ) : onSignIn ? (
        <button
          onClick={() => {
            setDialog(null);
            onSignIn();
          }}
        >
          Sign in
        </button>
      ) : (
        <Link href="/?signin=1">Sign in</Link>
      )}
      {session &&
        (!user || role === "employer") &&
        (user ? (
          <Link
            className="button dark"
            href="/employer?view=vacancies&create=1"
          >
            <Plus size={17} />
            Post a job
          </Link>
        ) : (
          onRegisterEmployer && (
            <button
              className="button dark"
              onClick={() => {
                setDialog(null);
                onRegisterEmployer();
              }}
            >
              <Plus size={17} />
              Post a job
            </button>
          )
        ))}
    </>
  );
  const direction = (
    <button
      className="link direction-control"
      title="Toggle text direction"
      onClick={toggleDirection}
    >
      Text direction
    </button>
  );
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="site-header">
        <div className="wrap">
          <Link href="/" className="brand">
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
          </Link>
          <nav aria-label="Main navigation">{links}</nav>
          <div className="actions">
            {actions}
            {direction}
          </div>
          <button
            className="mobile"
            aria-label="Menu"
            onClick={() => {
              setDialog("menu");
              setError("");
            }}
          >
            <Menu />
          </button>
        </div>
      </header>
      {error && !dialog && (
        <p className="wrap" role="alert">
          {error}
        </p>
      )}
      {dialog && (
        <Modal key={dialog} close={() => setDialog(null)}>
          {dialog === "menu" ? (
            <div className="menu">
              <h2 id="modal-heading">Menu</h2>
              {links}
              {actions}
              {direction}
            </div>
          ) : (
            <>
              <h2 id="modal-heading">Reset demo?</h2>
              <p>
                This clears your fictional listings, saved jobs and applications
                and opens a fresh demo.
              </p>
              <button
                className="button"
                disabled={pending}
                onClick={() => changeSession("auth/reset-demo", role)}
              >
                {pending ? "Resetting…" : "Reset demo"}
              </button>
              <button disabled={pending} onClick={() => setDialog(null)}>
                Cancel
              </button>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </Modal>
      )}
    </>
  );
}

export function DemoEntry() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function enter(role: Role) {
    if (pending) return;
    setError("");
    setPending(true);
    try {
      const { csrf_token } = await api<Session>("auth/session");
      await api<Session>("auth/demo", csrf_token, { role });
      window.location.assign(role === "employer" ? "/employer" : "/candidate");
    } catch (issue) {
      setError(
        issue instanceof Error ? issue.message : "Could not start the demo.",
      );
      setPending(false);
    }
  }

  return (
    <section className="demo-entry" aria-label="Interactive demo">
      <p>
        Explore a private demo with fictional listings and sample resumes. Use
        fictional details in forms.
      </p>
      <div>
        <button
          className="button"
          disabled={pending}
          onClick={() => enter("jobseeker")}
        >
          Explore as Candidate
        </button>
        <button
          className="button dark"
          disabled={pending}
          onClick={() => enter("employer")}
        >
          Explore as Employer
        </button>
      </div>
      {pending && <p role="status">Starting your demo…</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
