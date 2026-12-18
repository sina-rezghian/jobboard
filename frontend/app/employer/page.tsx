import { Suspense } from "react";
import type { Metadata } from "next";
import { Workspace } from "./workspace";
import { Loading } from "./ui";
import "./workspace.css";

export const metadata: Metadata = { title: "Employer workspace | JobBoard" };

export default function EmployerPage() {
  return <Suspense fallback={<main className="em-wrap"><Loading /></main>}><Workspace /></Suspense>;
}
