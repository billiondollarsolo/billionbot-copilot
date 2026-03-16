---
name: edit-article
version: 1.0.0
description: |
  Edit and improve any written document by restructuring sections for logical flow, improving clarity, and tightening prose. Treats information as a directed acyclic graph to ensure dependencies are respected. Use when user wants to edit, revise, improve, or polish an article, blog post, README, or any written document.
allowed-tools:
  - Read
  - Write
  - Edit
---

# Edit Article

Edits and improves written documents by restructuring for logical flow and tightening prose.

## Steps

### 1. Read the document

Ask the user to share the document. They can:
- Paste it directly into the chat
- Provide a file path to read

### 2. Divide into sections

Break the document into logical sections based on headings or major topic shifts.

For each section, identify:
- The main point being made
- What information it depends on (must be explained before this section)
- What information depends on it (must come after)

Treat the information structure as a **directed acyclic graph**: each piece of information may depend on others. The order of sections and their contents must respect these dependencies — never reference a concept before introducing it.

Confirm the proposed section structure with the user before proceeding.

### 3. Edit each section

For each section in order:

1. **Rewrite for clarity** — eliminate ambiguous language, passive voice, and unnecessarily complex sentences
2. **Tighten prose** — remove redundant words, filler phrases, and repetition
3. **Improve structure** — ensure each paragraph makes one clear point
4. **Paragraph length** — maximum 240 characters per paragraph; break longer ones apart
5. **Check dependencies** — ensure any concept referenced was introduced earlier

### 4. Review the whole

After editing all sections:
- Check the opening paragraph — does it immediately convey what the document is about and why the reader should care?
- Check the closing — does it land with a clear takeaway or call to action?
- Check for consistency in tone, terminology, and voice throughout

### 5. Output the result

- If the user gave a file path and it's writable, update the file in place
- Otherwise, output the full edited document as text in the chat
- Briefly summarize the major changes made
