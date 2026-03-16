---
name: prd-to-issues
version: 1.0.0
description: |
  Convert a Product Requirements Document into independently-grabbable GitHub issues with HITL (human-in-the-loop) and AFK (autonomous) classification, acceptance criteria, and dependency ordering. Use when user wants to break a PRD into issues, create a GitHub issue breakdown, or generate a sprint backlog from a feature spec.
allowed-tools:
  - Bash
  - Read
  - Glob
  - Grep
---

# PRD to Issues

Converts a PRD into independently-grabbable GitHub issues with HITL/AFK classification and dependency ordering.

## Input

Ask the user for the PRD. They can provide it as:
- Pasted text directly in chat
- A file path to read
- A GitHub issue number (`gh issue view <number>` — only if `gh auth status` succeeds)

## HITL vs AFK Classification

Every issue should be classified:

- **HITL (Human-In-The-Loop)**: Requires human decisions or review at key points. Use when: design decisions are uncertain, the task touches user-facing behavior, or the implementation approach isn't obvious.
- **AFK (Away From Keyboard)**: Can be executed autonomously end-to-end without intervention. Use when: the task is mechanical, well-defined, and has clear acceptance criteria.

## Steps

### 1. Read and understand the PRD

Extract:
- All user stories and acceptance criteria
- Technical design decisions already made
- Dependencies between features
- What's explicitly out of scope

### 2. Explore the codebase (if available)

Use Glob, Grep, and Read to understand what already exists, so issues reference real file paths and existing patterns.

### 3. Design the issue breakdown

Break the PRD into issues that are:
- **Independently grabbable**: A developer can pick up any issue without needing to implement another first (except declared dependencies)
- **Right-sized**: 1–3 days of work maximum
- **Complete**: Each issue includes enough context to implement without referring back to the PRD

Order issues by dependency. An issue should only depend on a small number of others.

### 4. Write the issues

Use this template for each issue:

```markdown
## <Issue Title>

**Type**: HITL | AFK
**Depends on**: #<issue> (if applicable)

### Context

[Why this issue exists. What problem it solves. Reference to PRD section.]

### Implementation Notes

[Specific technical guidance. File paths, existing patterns to follow, gotchas.]

### Acceptance Criteria

- [ ] [Specific, testable criterion]
- [ ] [Specific, testable criterion]
- [ ] Tests written and passing

### Out of Scope

[What is explicitly NOT part of this issue]
```

### 5. Output the issues

**If `gh` is available** (`gh auth status` succeeds):
- Create each issue with `gh issue create`
- Use labels `hitl` or `afk` if they exist
- After creating all issues, output a dependency summary showing the order to tackle them

**If `gh` is not available**:
- Output all issue bodies as formatted text to the chat
- Clearly separate each issue with a header
- Include a dependency order summary at the end
- Tell the user they can paste these into GitHub Issues, Linear, or Jira
