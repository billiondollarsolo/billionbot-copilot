---
name: write-a-prd
version: 1.0.0
description: |
  Conduct a structured user interview, explore the codebase, design major modules, then produce a full Product Requirements Document as a GitHub issue (or formatted text if gh is not available). Use when user wants to write a PRD, create product requirements, spec out a feature, or turn an idea into a structured document.
allowed-tools:
  - Bash
  - Read
  - Glob
  - Grep
---

# Write a PRD

Produces a complete Product Requirements Document via interview, codebase exploration, and module design.

## Steps

### 1. Interview the user

Ask thorough questions to understand the feature or product:

- What problem does this solve? For whom?
- What does success look like? How will you measure it?
- What are the must-haves vs nice-to-haves?
- What are the known constraints (time, tech, team)?
- Are there any non-goals — things explicitly out of scope?
- Who are the stakeholders? Who needs to approve this?

Don't rush. Ask follow-up questions until you have a full picture.

### 2. Explore the codebase

Use Read, Glob, and Grep to understand:

- The existing data models relevant to this feature
- The API surface that will be affected
- Current test patterns and coverage in this area
- Any existing partial implementations or TODOs related to this

Verify or challenge the user's assertions about the current state.

### 3. Design the major modules

Sketch the high-level modules this feature requires:

- What new modules need to be created?
- What existing modules need to be extended?
- What are the interfaces between modules?
- What are the data flows?

Apply deep module thinking: prefer wide interfaces with simple implementations over shallow modules with complex signatures.

### 4. Write the PRD

Produce a structured PRD using this template:

```markdown
## Overview

One paragraph. What this is, why it matters, who it's for.

## Problem Statement

What problem does this solve? Include user pain points and business context.

## Goals

- [Measurable goal 1]
- [Measurable goal 2]

## Non-Goals

- [Explicitly out of scope]

## User Stories

- As a [persona], I want to [action] so that [outcome].

## Technical Design

### Major Modules

[List modules, their responsibilities, and interfaces]

### Data Model Changes

[Schema additions or modifications]

### API Changes

[New endpoints or modified signatures]

## Acceptance Criteria

- [ ] [Specific, testable criterion]
- [ ] [Specific, testable criterion]

## Open Questions

- [Unresolved decision or unknown]

## Out of Scope

[Things explicitly not included in this iteration]
```

### 5. Output the PRD

**If `gh` is available** (`gh auth status` succeeds):
- Create a GitHub issue with the PRD as the body
- Use label `prd` if it exists, otherwise no label
- Report the issue URL to the user

**If `gh` is not available**:
- Output the complete PRD as formatted text to the chat
- Tell the user they can copy this into a GitHub issue, Notion, or any doc system
