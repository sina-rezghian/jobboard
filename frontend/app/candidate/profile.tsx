"use client";

import { type CandidateSession, candidateAction } from "./data";
import { Notice, Section, useCandidateAction } from "./ui";

export function Profile({
  session,
  onSession,
}: {
  session: CandidateSession;
  onSession: (session: CandidateSession) => void;
}) {
  const profile = session.profile;
  const save = useCandidateAction();
  const password = useCandidateAction();

  return (
    <>
      <Section title="Candidate profile">
        {session.demo_mode && <p>Use fictional information in this sandbox.</p>}
        <Notice {...save.notice} />
        <form
          className="candidate-form"
          onSubmit={(event) => {
            event.preventDefault();
            const fields = Object.fromEntries(
              new FormData(event.currentTarget).entries(),
            );
            void save.run(async () => {
              const details = await candidateAction<
                Omit<CandidateSession, "csrf_token">
              >("auth/profile", "PATCH", fields);
              onSession({ ...session, ...details });
            }, "Profile updated.");
          }}
        >
          <label>
            Full name{" "}
            <input
              name="full_name"
              required
              defaultValue={profile?.full_name}
              maxLength={100}
            />
          </label>
          <label>
            Education{" "}
            <textarea
              name="education"
              rows={3}
              defaultValue={profile?.education || ""}
            />
          </label>
          <label>
            Skills{" "}
            <textarea
              name="skills"
              rows={3}
              defaultValue={profile?.skills || ""}
              placeholder="Separate skills with commas"
            />
          </label>
          {!session.demo_mode && (
            <label>
              Phone{" "}
              <input
                name="phone"
                type="tel"
                autoComplete="tel"
                defaultValue={profile?.phone || ""}
                maxLength={20}
              />
            </label>
          )}
          <button type="submit" className="button" disabled={save.busy}>
            {save.busy ? "Saving…" : "Save profile"}
          </button>
        </form>
      </Section>
      <Section title="Account">
        {session.demo_mode ? (
          <p>
            This sample account is verified and has no password. Use the header
            to switch roles or reset the sandbox.
          </p>
        ) : (
          <>
            <dl className="candidate-account">
              <div>
                <dt>Username</dt>
                <dd>{session.user?.username}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{session.user?.email}</dd>
              </div>
              <div>
                <dt>Verification</dt>
                <dd>
                  {session.user?.is_email_verified ? "Verified" : "Unverified"}
                </dd>
              </div>
            </dl>
            <h3>Change password</h3>
            <Notice {...password.notice} />
            <form
              className="candidate-form"
              onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget;
                const fields = Object.fromEntries(new FormData(form).entries());
                void password.run(async () => {
                  await candidateAction("auth/password", "POST", fields);
                  form.reset();
                }, "Password updated.");
              }}
            >
              <label>
                Current password{" "}
                <input
                  type="password"
                  autoComplete="current-password"
                  name="current_password"
                  required
                  maxLength={128}
                />
              </label>
              <label>
                New password{" "}
                <input
                  type="password"
                  autoComplete="new-password"
                  name="new_password"
                  required
                  maxLength={128}
                />
              </label>
              <button type="submit" className="button" disabled={password.busy}>
                {password.busy ? "Updating…" : "Update password"}
              </button>
            </form>
          </>
        )}
      </Section>
    </>
  );
}
