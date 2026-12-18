import { useState } from "react";
import { DemoEntry } from "./site-header";

export type AuthPanel =
  "register" | "employer" | "registered" | "login" | "sms";
type Props = {
  panel: AuthPanel;
  demo?: boolean;
  sms?: boolean;
  sendSms: (fields: object) => Promise<string | undefined>;
  activateSms: (fields: object) => void;
  busy: boolean;
  signIn: (fields: object) => void;
  register: (fields: object) => void;
  open: (panel: AuthPanel) => void;
};

export function Auth({
  panel,
  demo,
  sms,
  sendSms,
  activateSms,
  busy,
  signIn,
  register,
  open,
}: Props) {
  const [username, setUsername] = useState("");
  const [message, setMessage] = useState("");

  if (demo)
    return (
      <>
        <h2 id="modal-heading">Explore JobBoard</h2>
        <DemoEntry />
      </>
    );
  if (panel === "registered")
    return (
      <>
        <h2 id="modal-heading">Check your inbox</h2>
        <p>Follow the verification link in your email, then sign in.</p>
        <button className="button" onClick={() => open("login")}>
          Sign in
        </button>
      </>
    );
  if (panel === "sms")
    return (
      <>
        <h2 id="modal-heading">Simulated SMS verification</h2>
        <p>This development workflow uses a local test code.</p>
        <form
          className="login"
          onSubmit={(event) => {
            event.preventDefault();
            activateSms(Object.fromEntries(new FormData(event.currentTarget)));
          }}
        >
          <label>
            Username
            <input
              name="username"
              autoComplete="username"
              value={username}
              required
              onChange={(event) => setUsername(event.target.value)}
            />
          </label>
          <button
            type="button"
            disabled={busy || !username.trim()}
            onClick={async () => {
              setMessage("");
              const result = await sendSms({ username });
              if (result) setMessage(result);
            }}
          >
            Send code
          </button>
          {message && <p role="status">{message}</p>}
          <label>
            Verification code
            <input
              name="code"
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              required
            />
          </label>
          <button className="button" disabled={busy}>
            Verify and sign in
          </button>
          <button type="button" onClick={() => open("login")}>
            Back to sign in
          </button>
        </form>
      </>
    );
  if (panel === "register" || panel === "employer")
    return (
      <>
        <h2 id="modal-heading">
          {panel === "employer"
            ? "Create an employer account"
            : "Create a candidate account"}
        </h2>
        <form
          className="login"
          onSubmit={(event) => {
            event.preventDefault();
            register({
              ...Object.fromEntries(new FormData(event.currentTarget)),
              role: panel === "employer" ? "employer" : "jobseeker",
            });
          }}
        >
          <label>
            {panel === "employer" ? "Company name" : "Full name"}
            <input name="name" required maxLength={100} />
          </label>
          <label>
            Email
            <input type="email" name="email" autoComplete="email" required />
          </label>
          <label>
            Username
            <input
              name="username"
              autoComplete="username"
              maxLength={150}
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              autoComplete="new-password"
              maxLength={128}
              required
            />
          </label>
          <button className="button" disabled={busy}>
            {busy ? "Creating account…" : "Create account"}
          </button>
          <button type="button" onClick={() => open("login")}>
            Already registered? Sign in
          </button>
        </form>
      </>
    );
  return (
    <>
      <h2 id="modal-heading">Sign in</h2>
      <form
        className="login"
        onSubmit={(event) => {
          event.preventDefault();
          signIn(Object.fromEntries(new FormData(event.currentTarget)));
        }}
      >
        <label>
          Username
          <input name="username" autoComplete="username" required />
        </label>
        <label>
          Password
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            required
          />
        </label>
        <button className="button" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
        {sms && (
          <button type="button" className="link" onClick={() => open("sms")}>
            Verify using simulated SMS
          </button>
        )}
        <button type="button" className="link" onClick={() => open("register")}>
          Create a candidate account
        </button>
        <button type="button" className="link" onClick={() => open("employer")}>
          Hiring? Create an employer account
        </button>
      </form>
    </>
  );
}
