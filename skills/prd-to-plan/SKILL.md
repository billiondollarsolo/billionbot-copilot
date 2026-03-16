---
name: prd-to-plan
version: 1.0.0
description: |
  Convert a Product Requirements Document into a phased, tracer-bullet implementation plan saved as a Markdown file in ./plans/. Each phase is a thin vertical slice delivering end-to-end value. Use when user wants to turn a PRD into a development plan, create a phased implementation plan, or break a feature spec into vertical slices.
allowed-tools:
  - Bash
  - Read
  - Write
  - Glob
  - Grep
---

# PRD to Plan

Converts a PRD into a phased vertical-slice implementation plan.

## Input

Ask the user for the PRD. They can provide it as:
- Pasted text directly in chat
- A file path to read
- A GitHub issue number (`gh issue view <number>` — only if `gh auth status` succeeds)

## Principles

**Vertical slices, not horizontal layers.**

A horizontal layer plan looks like:
1. Build all data models
2. Build all API endpoints
3. Build all UI components

A vertical slice plan looks like:
1. User can log in with email (schema + endpoint + UI + tests)
2. User can view their profile (schema addition + endpoint + UI + tests)
3. User can edit their profile

Each slice is deployable, demonstrable, and leaves the codebase working.

**Tracer bullet first.**

The first phase should be the thinnest possible end-to-end path — the "tracer bullet" — that proves the core architecture works. No polish, no edge cases. Just the critical path.

## Steps

### 1. Read and understand the PRD

Extract:
- The core user stories
- The technical design (modules, data model, APIs)
- Acceptance criteria
- Non-goals

### 2. Explore the codebase

Use Glob, Grep, and Read to understand:
- What already exists that this builds on
- What needs to be created from scratch
- Existing test patterns to follow

### 3. Design the phases

Break the implementation into 3–6 phases. Each phase should:
- Deliver something a user can actually use or a developer can demo
- Include schema + logic + API + UI (if applicable) + tests
- Leave the codebase in a fully working, shippable state
- Build on the previous phase without breaking it

Phase 1 is always the tracer bullet.

### 4. Write the plan file

Save the plan to `./plans/<feature-name>.md`.

Use this template:

```markdown
# <Feature Name> — Implementation Plan

*Generated from PRD: [source]*

## Overview

One paragraph. What we're building and the overall approach.

## Phase 1: Tracer Bullet — <name>

**Goal**: [What thin end-to-end slice this delivers]

**Deliverables**:
- [ ] [Schema/data model change]
- [ ] [Core logic/service]
- [ ] [API endpoint or integration]
- [ ] [Minimal UI if applicable]
- [ ] [Tests: unit + integration]

**Done when**: [Specific observable outcome]

---

## Phase 2: <name>

**Goal**: [What this phase adds]

**Deliverables**:
- [ ] ...

**Done when**: ...

---

[Repeat for each phase]

---

## Out of Scope

[What we're explicitly not building in this iteration]

## Open Questions

- [Any unresolved decisions]
```

### 5. Report back

Tell the user:
- The file path where the plan was saved
- A brief summary of the phases
- Any open questions that need decisions before starting
