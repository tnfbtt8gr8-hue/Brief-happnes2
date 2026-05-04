# Architecture

## Object hierarchy

```text
User
-> Organization
-> Workspace
-> Team, max 4
-> Project / Case
-> Core Question / Need / Tasking
-> Active Information Requirements Model
-> Collection Plan
-> Incoming Information
-> Evidence Links
-> Assessment / Warning
-> Report / Dissemination later
-> Retask / Refine
```

## Shared vs personal data

Shared team data:

- workspace
- team
- project / case
- core question
- model objects
- model links
- collection plan
- incoming information
- evidence links
- assessment
- audit log

Personal user data:

- saved views
- current tab/layout state
- filters later
- panel layout later

## Model object types

The platform is domain-agnostic. The military labels are supported, but the same structure can serve civil risk, corporate risk, threat warning, crisis monitoring or information collection.

- CCIR / Critical Information Requirement
- PIR / Priority Information Requirement
- Indicator
- SIR / Specific Information Requirement
- NAI / Area of Interest

## Intended production tables

```text
users
organizations
workspaces
teams
team_members
projects
model_objects
model_links
collection_plan_items
incoming_items
evidence_links
assessments
saved_views
audit_log
reports
```

## v6.1 storage

The prototype uses localStorage. This makes the ZIP deployable immediately without a database, but it is not real multi-user persistence. Supabase/Postgres should be the next step.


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
