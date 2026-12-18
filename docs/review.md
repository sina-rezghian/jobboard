# Interaction and security review

## Interaction

The shared header, search results and workspaces use the existing typography and palette. Native controls provide keyboard interaction in filters and forms. A reachable skip link points to the main content on workspace and search pages. Dialogs use the browser's focus handling and Escape behavior. Loading, error and empty states have distinct copy and actions.

| Previous behavior | Current behavior | Design rationale |
| --- | --- | --- |
| Core actions moved between unrelated page layouts | Both workspaces use the same header and status patterns | Role switching and return to search stay predictable. |
| Routine job updates could shift focus or scroll position | Forms keep local feedback near the action, with navigation only when a new record opens | Frequent actions stay immediate. |
| Result cards and pages could draw attention to layout movement | Search and filtering update directly. Dialogs and confirmations use brief transform and opacity transitions. | Motion supports context changes without slowing repeated actions. |
| Phone users had to use desktop-shaped navigation | Both dashboards fit narrow screens and the shared menu contains role controls | The same tasks remain reachable at 320 px. |

The browser suite checks desktop, tablet and phone layouts, Escape behavior, the skip link and reduced-motion behavior. No animation delays the sandbox, form or navigation actions.

## Security

| Area | Verification |
| --- | --- |
| Authentication and roles | Django sessions retain role and ownership enforcement. Demo switches authenticate the paired persona and bind the session to its sandbox. Middleware excludes normal accounts in demo mode and demo accounts in normal mode. |
| Object access and isolation | PostgreSQL integration tests cover independent visitor contexts, job search visibility, application and vacancy ownership, bookmarks, recommendations and resume download permissions. |
| CSRF and browser protections | Unsafe API requests use Django CSRF protection. Production-shaped smoke checks verify secure cookies and HTTPS headers. Private endpoints use no-store responses. |
| Input and query handling | DRF serializers validate writes. Lookups use the Django ORM. Application content renders as React text. Notification links map to known internal routes. |
| Uploads and private media | Production real-user settings require private object storage. Normal uploads validate PDF type and size. The demo accepts generated sample files and denies external uploads. Application snapshots remain accessible only to the involved candidate or employer. |
| Abuse controls and cleanup | The sandbox expires after two hours by default. Write transactions serialize per sandbox, and creation enforces capacity with a PostgreSQL lock. Request, job, alert and note limits bound per-visitor usage. Tests verify expiry and record cleanup. |
| Deployment secrets and artifacts | Settings read secrets from the environment. The branch removes a tracked database dump and old test resume artifacts. Their historical copies remain in Git. |

The review covers the application and its local production-shaped configuration. Deployed behavior must also pass the live demo workflow.
