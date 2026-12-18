"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api, type Session } from "../api";

function WorkspaceRedirect() {
  const router = useRouter();
  const search = useSearchParams();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api<Session>("auth/session", undefined, undefined, {
      signal: controller.signal,
    })
      .then((session) => {
        if (!session.user) {
          router.replace("/?signin=1");
          return;
        }
        const employer = session.user.role === "employer";
        const query = new URLSearchParams(search);
        if (employer && query.has("application"))
          query.set("view", "applicants");
        router.replace(
          (employer ? "/employer" : "/candidate") +
            (query.size ? "?" + query : ""),
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [router, search]);
  return (
    <main className="wrap board saved">
      <div className="state">
        {failed ? (
          <>
            <p role="alert">Your workspace could not be opened.</p>
            <Link href="/">Return to JobBoard</Link>
          </>
        ) : (
          <p role="status">Opening your workspace…</p>
        )}
      </div>
    </main>
  );
}

export default function WorkspacePage() {
  return (
    <Suspense fallback={<p role="status">Opening your workspace…</p>}>
      <WorkspaceRedirect />
    </Suspense>
  );
}
