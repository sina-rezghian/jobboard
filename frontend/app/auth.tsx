export type AuthPanel = "register" | "employer" | "registered" | "login";
type Props = {
  panel: AuthPanel;
  demo?: boolean;
  busy: boolean;
  signIn: (fields: object) => void;
  register: (fields: object) => void;
  open: (panel: AuthPanel) => void;
};
export function Auth({ panel, demo, busy, signIn, register, open }: Props) {
  return panel === "registered" ? (
    <>
      <h2 id="modal-heading">Check your inbox</h2>
      <p>Follow the verification link in your email, then sign in.</p>
      <button className="button" onClick={() => open("login")}>
        Sign in
      </button>
    </>
  ) : panel === "register" || panel === "employer" ? (
    <>
      <h2 id="modal-heading">
        {panel === "employer"
          ? "Create an employer account"
          : "Create a candidate account"}
      </h2>
      <form
        className="login"
        onSubmit={(e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(e.currentTarget));
          register({
            ...values,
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
  ) : (
    <>
      <h2 id="modal-heading">Sign in</h2>
      {demo ? (
        <>
          <p>Explore a read-only demo.</p>
          {["jobseeker", "employer"].map((role) => (
            <button
              key={role}
              className="button"
              disabled={busy}
              onClick={() => signIn({ role })}
            >
              Continue as {role}
            </button>
          ))}
        </>
      ) : (
        <form
          className="login"
          onSubmit={(e) => {
            e.preventDefault();
            signIn(Object.fromEntries(new FormData(e.currentTarget)));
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
          <button
            type="button"
            className="link"
            onClick={() => open("register")}
          >
            Create a candidate account
          </button>
          <button
            type="button"
            className="link"
            onClick={() => open("employer")}
          >
            Hiring? Create an employer account
          </button>
        </form>
      )}
    </>
  );
}
