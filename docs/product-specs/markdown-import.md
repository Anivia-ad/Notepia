# Markdown Import

## Purpose
Define the expected Markdown import experience and the default implementation boundary.

## When to read
Read this before implementing note publishing/editing flows or any file import behavior.

## Source of truth
Project constraints plus archived project overview and API notes.

## Last updated with
`/docs` agent-first restructure on 2026-03-26.

## Default Flow
1. User selects or drags a local `.md` or `.markdown` file.
2. Frontend uses `FileReader` to read plain text.
3. The text is inserted into the Markdown editor.
4. User continues editing title, course, and content.
5. Submission goes through the normal note publish or update API.

## Required Validation
- extension validation for `.md` and `.markdown`
- empty file handling
- size-limit handling when the UI supports it
- read failure handling

## Product Boundary
- Import is content ingestion into the editor, not attachment upload.
- Do not add object storage, attachment tables, or file-center features by default.
- Do not bypass normal form validation after import.

## Optional Extension
Only if the user explicitly requests server-side parsing, a `POST /api/note/import` endpoint may be introduced with extension, size, empty-file, and read-failure validation.
