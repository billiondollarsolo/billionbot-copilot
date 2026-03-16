---
name: request-refactor-plan
version: 1.0.0
description: |
  Interview the user about a planned refactor, explore the codebase to verify assertions, then produce a detailed RFC with tiny commits where each step leaves the codebase working. Output as a GitHub issue or formatted text. Use when user wants to plan a refactor, create a refactoring RFC, break a refactor into safe incremental commits, or document an architectural change.
allowed-tools:
  - Bash
  - Read
  - Glob
  - Grep
---

# Request a Refactor Plan

Produces a detailed refactor RFC via user interview and codebase exploration. Follows Martin Fowler's discipline: every commit leaves the codebase in a working state.

## Steps

### 1. Deep interview

Ask the user for a thorough description of the problem and their ideas for solving it:

- What is the current state of the code that needs changing?
- What specific pain point does this refactor address?
- What would the ideal end state look like?
- Are there any constraints (cannot break API, must ship incrementally, etc.)?

### 2. Explore the codebase

Use Read, Glob, and Grep to:
- Verify the user's description of the current state
- Find all files and modules that will be affected
- Check existing test coverage in this area
- Look for similar patterns elsewhere in the codebase to understand conventions

### 3. Challenge alternatives

Present the user with at least one alternative approach they may not have considered. Ask:
- Have you considered [alternative]?
- What are the trade-offs between your approach and [alternative]?

Make sure they're choosing this approach deliberately, not by default.

### 4. Nail the scope

Work out precisely:
- What will change
- What will NOT change
- The exact boundary of the refactor

A refactor with unclear scope becomes a rewrite. Be specific.

### 5. Check test coverage

Look at the area to be refactored:
- Is there sufficient test coverage to refactor safely?
- If not, what tests need to be written first?
- Ask the user what their testing plan is if coverage is thin

### 6. Break into tiny commits

Plan the implementation as a sequence of commits where **each commit**:
- Leaves the test suite passing
- Leaves the application in a working state
- Is as small as possible while still being a coherent change

Follow Fowler: "Make each refactoring step as small as possible, so that you can always see the program working."

### 7. Write the RFC

Use this template:

```markdown
## Problem Statement

[The problem, from the developer's perspective]

## Solution

[The chosen solution and why it was selected over alternatives]

## Commits

[Detailed implementation plan broken into the smallest possible commits. Each commit should be 1–3 sentences describing what changes and why.]

1. `refactor: [description]` — [What changes, what stays the same]
2. `refactor: [description]` — ...
3. `test: [description]` — [If tests need to be written first]

## Decision Document

Key decisions made during planning:

- **Modules modified**: [list]
- **Interfaces changed**: [list any signature changes]
- **Architectural decisions**: [key choices and why]
- **Schema changes**: [if any]
- **Out of scope**: [what was deliberately excluded]

## Testing Decisions

- What makes a good test for this area: [only test external behavior, not implementation details]
- Modules that will be tested: [list]
- Existing test patterns to follow: [file references]

## Further Notes

[Any additional context, gotchas, or future work to consider]
```

### 8. Output the RFC

**If `gh` is available** (`gh auth status` succeeds):
- Create a GitHub issue with the RFC as the body
- Use label `refactor` or `rfc` if they exist
- Report the issue URL to the user

**If `gh` is not available**:
- Output the complete RFC as formatted text to the chat
- Tell the user they can paste this into a GitHub issue, Notion, or any doc system
