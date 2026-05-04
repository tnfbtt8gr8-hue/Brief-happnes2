# Analyst Team Workspace v6.1

A blank, domain-agnostic workspace for a team of up to four analysts: one Owner and up to three contributors. The platform starts from zero: no Baltic demo data, no predefined CCIRs, no PIRs, no SIRs, no NAIs, no threat levels, and no seeded sources.

## North star definition

A workspace for up to four analysts where a question or tasking becomes a structured information-requirements model, incoming information is linked to that model, the team produces an assessment or warning, and the model is refined as new information arrives.

## Core workflow

```text
Question / Tasking
-> Structured information requirements model
-> Incoming information
-> Evidence linking
-> Team assessment / warning
-> Dissemination / report later
-> Refine / retask
-> repeat
```

## What is included in v6.1

- Empty workspace startup
- Local demo login
- Optional Supabase OAuth-ready config for Google and LinkedIn OIDC
- Organization/workspace placeholder
- Team logic: Owner + up to 3 users
- Project/case creation
- Core question / need / tasking creation
- Model Builder for:
  - CCIR / Critical Information Requirement
  - PIR / Priority Information Requirement
  - Indicator
  - SIR / Specific Information Requirement
  - NAI / Area of Interest
- Active model tree
- Collection Plan / requirements-to-evidence board
- Incoming information manual intake
- Lightweight auto-linking against model titles and keywords
- Evidence link accept/reject workflow
- Assessment / Warning Board
- Personal saved views
- Export JSON
- Audit log

## Auth

The app works immediately with local demo login.

For real Google / LinkedIn login, configure Supabase Auth and set these Vercel environment variables:

```text
SUPABASE_URL=
SUPABASE_ANON_KEY=
```

Then configure providers in the Supabase dashboard:

- Google provider
- LinkedIn OIDC provider

Redirect URLs:

```text
https://YOUR_DOMAIN/dashboard
http://localhost:3000/dashboard
```

## Development

```bash
npm run check
npm run serve
```

Open:

```text
http://localhost:3000/dashboard.html
```

## Production note

v6.1 is intentionally local-first. It uses browser localStorage for the working prototype. For multi-user production, the same data model should be moved to Postgres/Supabase tables with Row Level Security.


## AI teammates / Bobs

Version 6.1 treats Bobs as normal team members. A workspace team has a hard limit of 4 slots total, and each slot can be either a human member or a Bob. The UI presents this simply as `Add email` or `Add Bob`.

Available Bobs:

- **BuilderBob(b)** — helps turn a core question or tasking into a structured requirements model by suggesting CCIRs, PIRs, indicators, SIRs and NAIs.
- **EvidenceBob(b)** — looks for unanswered SIRs, unlinked incoming information, pending evidence links and collection-plan gaps.
- **ChallengeBob(b)** — challenges assessment confidence, warning levels, unsupported conclusions and missing change drivers.

Permission modes:

- **Conservative** — suggests only; a human creates, edits, links or approves.
- **Balanced** — prepares drafts and suggested links, but a human applies them.
- **Autonomous draft** — may create autonomous draft recommendations for human review; final approval remains human/team-controlled.

All Bob suggestions are auditable. Bobs do not approve final assessments, delete human work or disseminate reports by default.
