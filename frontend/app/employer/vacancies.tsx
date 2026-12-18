"use client";

import Link from "next/link";
import { useRouter, type ReadonlyURLSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { MapPin, Pencil, Users } from "lucide-react";
import { api } from "../api";
import { levels, salary, types } from "../components";
import { employerHref, pageNumber, useResource, type EmployerSession, type PageData, type Vacancy } from "./data";
import { ActionMessage, BackLink, Badge, DataState, Empty, Pagination, Timestamp, useAction } from "./ui";

export function VacancyList({ search }: { search: ReadonlyURLSearchParams }) {
  const page = pageNumber(search.get("page"));
  const { data, error, retry } = useResource<PageData<Vacancy>>("vacancies?page=" + page);

  if (!data) return <DataState label="Loading vacancies" error={error} retry={retry} />;
  return <>
    <div className="em-section-title"><h2>Vacancies</h2><p>{data.count} total</p></div>
    {!data.results.length ? (
      <Empty title="No vacancies yet"><p>Post a vacancy to start receiving applications.</p>
        <Link className="button" href={employerHref("vacancies", { create: 1 })}>Post a job</Link>
      </Empty>
    ) : <ul className="em-vacancies">
      {data.results.map(vacancy => (
        <li key={vacancy.id} className="em-card em-vacancy">
          <div className="em-vacancy-info">
            <div className="em-vacancy-title">
              <h3>{vacancy.title}</h3>
              <Badge status={vacancy.is_published ? "published" : "draft"}>{vacancy.is_published ? "Published" : "Draft"}</Badge>
            </div>
            <div className="em-metadata"><span><MapPin size={15} aria-hidden /> {vacancy.location}</span><span>{types[vacancy.job_type]}</span><span>{salary(vacancy)}</span></div>
            <p className="em-muted">Created <Timestamp value={vacancy.created_at} /></p>
          </div>
          <div className="em-actions">
            <Link className="em-secondary" href={employerHref("applicants", { job: vacancy.id })}><Users size={16} aria-hidden /> Applicants ({vacancy.application_count})</Link>
            <Link className="em-secondary" href={employerHref("vacancies", { vacancy: vacancy.id })} aria-label={"Edit " + vacancy.title}><Pencil size={15} aria-hidden /> Edit</Link>
          </div>
        </li>
      ))}
    </ul>}
    <Pagination result={data} page={page} makeHref={next => employerHref("vacancies", { page: next })} />
  </>;
}

export function VacancyEditor({ session, vacancy }: { session: EmployerSession; vacancy: string | null }) {
  const options = useResource<{ locations: string[] }>("vacancies/options");
  const existing = useResource<Vacancy>(vacancy ? "vacancies/" + encodeURIComponent(vacancy) : null);

  return <>
    <BackLink href={employerHref("vacancies")}>Back to vacancies</BackLink>
    <div className="em-section-title"><h2>{vacancy ? "Edit vacancy" : "Post a vacancy"}</h2></div>
    {!options.data ? <DataState error={options.error} retry={options.retry} label="Loading vacancy options" /> :
      vacancy && !existing.data ? <DataState error={existing.error} retry={existing.retry} label="Loading vacancy" /> :
      <VacancyForm session={session} existing={existing.data} locations={options.data.locations} />}
  </>;
}

function VacancyForm({ session, existing, locations }: { session: EmployerSession; existing?: Vacancy; locations: string[] }) {
  const router = useRouter();
  const action = useAction();
  const [skills, setSkills] = useState(existing?.required_skills ?? "");
  const [skillQuery, setSkillQuery] = useState("");
  const [published, setPublished] = useState(existing?.is_published ?? true);
  const city = existing?.location;
  const choices = city && !locations.includes(city) ? [city, ...locations] : locations;
  const suggestions = useResource<{ results: string[] }>(skillQuery ? "jobs/skills?q=" + encodeURIComponent(skillQuery) : null);
  const matchingSkills = suggestions.data?.results.filter(skill => !skills.split(",").slice(0, -1).some(existingSkill =>
    existingSkill.trim().toLowerCase() === skill.toLowerCase(),
  ));

  useEffect(() => {
    const prefix = skills.split(",").pop()?.trim() ?? "";
    const timer = setTimeout(() => setSkillQuery(prefix.length >= 2 ? prefix : ""), 240);
    return () => clearTimeout(timer);
  }, [skills]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const min = form.get("min_salary");
    const max = form.get("max_salary");
    const location = form.get("location");
    const listing = {
      title: form.get("title"),
      description: form.get("description"),
      ...(location !== existing?.location ? { location } : {}),
      job_type: form.get("job_type"),
      experience_level: form.get("experience_level"),
      min_salary: min === "" ? null : Number(min),
      max_salary: max === "" ? null : Number(max),
      benefits: form.get("benefits"),
      required_skills: skills.trim().replace(/,\s*$/, ""),
      cover_letter_required: form.has("cover_letter_required"),
      is_published: existing ? published : submitter?.value !== "draft",
    };

    action.run(async () => {
      if (existing) {
        const updated = await api<Vacancy>("vacancies/" + existing.id, session.csrf_token, listing, { method: "PATCH" });
        setPublished(updated.is_published);
      } else {
        const created = await api<Vacancy>("vacancies", session.csrf_token, listing);
        router.replace(employerHref("vacancies", { vacancy: created.id, created: 1 }));
      }
    }, "Vacancy updated.");
  }

  return <form className="em-card em-form" onSubmit={submit}>
    {existing && <Badge status={published ? "published" : "draft"}>{published ? "Published" : "Draft"}</Badge>}
    <label>Job title<input name="title" defaultValue={existing?.title} maxLength={255} required /></label>
    <div className="em-field-row">
      <label>Location<select name="location" defaultValue={city ?? ""} required>
        <option value="" disabled>Choose a city or remote</option>
        {choices.map(location => <option key={location}>{location}</option>)}
      </select></label>
      <label>Job type<select name="job_type" defaultValue={existing?.job_type ?? "full_time"}>
        {Object.entries(types).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
      </select></label>
      <label>Experience level<select name="experience_level" defaultValue={existing?.experience_level ?? "entry"}>
        {Object.entries(levels).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
      </select></label>
    </div>
    <label>Description<textarea name="description" rows={6} defaultValue={existing?.description} required /></label>
    <div className="em-field-row">
      <label>Minimum salary (£)<input type="number" min={0} step={1} name="min_salary" defaultValue={existing?.min_salary ?? ""} /></label>
      <label>Maximum salary (£)<input type="number" min={0} step={1} name="max_salary" defaultValue={existing?.max_salary ?? ""} /></label>
    </div>
    <label>Required skills<input name="required_skills" value={skills} onChange={event => setSkills(event.target.value)} aria-describedby="em-skills-help" /></label>
    <p id="em-skills-help" className="em-muted">Separate skills with commas.</p>
    {!!matchingSkills?.length && <div className="em-suggestions" aria-label="Skill suggestions">
      {matchingSkills.map(skill => <button key={skill} type="button" className="em-secondary" onClick={() => {
        setSkillQuery("");
        setSkills(value => [...value.split(",").slice(0, -1).map(part => part.trim()).filter(Boolean), skill].join(", ") + ", ");
      }}>{skill}</button>)}
    </div>}
    <label>Benefits<textarea name="benefits" rows={3} defaultValue={existing?.benefits ?? ""} /></label>
    <label className="em-checkbox"><input type="checkbox" name="cover_letter_required" defaultChecked={existing?.cover_letter_required} />Require a cover letter</label>
    {existing && <label className="em-checkbox"><input type="checkbox" checked={published} onChange={event => setPublished(event.target.checked)} />Publish on the job board</label>}
    <ActionMessage action={action} />
    <div className="em-actions">
      <button className="button" disabled={action.pending}>{action.pending ? "Saving…" : existing ? "Save changes" : "Publish vacancy"}</button>
      {!existing && <button className="em-secondary" value="draft" disabled={action.pending}>Save as draft</button>}
    </div>
  </form>;
}
