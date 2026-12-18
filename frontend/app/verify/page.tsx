"use client";
import { useState } from "react";
import Link from "next/link";
import { api, type Session } from "../api";

export default function Verify() {
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  async function confirm() {
    setPending(true);
    setError("");
    try {
      const query = new URLSearchParams(location.search);
      const { csrf_token } = await api<Session>("auth/session");
      await api("auth/verify", csrf_token, {
        uid: query.get("uid"),
        token: query.get("token"),
      });
      setDone(true);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Verification failed. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <main className="wrap board saved">
      <div className="state">
        <h1>{done ? "Email verified" : "Verify your email"}</h1>
        {done ? (
          <p>You can now sign in to JobBoard.</p>
        ) : (
          <>
            <p>Confirm this address to activate your JobBoard account.</p>
            <button disabled={pending} className="button" onClick={confirm}>
              {pending ? "Verifying…" : "Verify email"}
            </button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <Link href="/" className="link">
          Return to JobBoard
        </Link>
      </div>
    </main>
  );
}
