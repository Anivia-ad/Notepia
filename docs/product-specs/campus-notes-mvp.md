# Campus Notes MVP

## Purpose
Define the target user value, in-scope capabilities, and acceptance boundaries for the core product.

## When to read
Read this when deciding what the project must deliver versus what should remain out of scope.

## Source of truth
Adapted from the original project overview and current repository constraints.

## Last updated with
`/docs` agent-first restructure on 2026-03-26.

## Product Goal
Deliver a course-project system where students can organize, browse, discuss, and reuse course-scoped Markdown notes and final review materials, and use AI to study from those notes.

## Core User Value
- Reduce fragmented study materials.
- Let notes accumulate by course rather than getting lost in chat logs or local folders.
- Support real Markdown study habits for technical subjects.
- Let users ask questions directly against note content.
- Let users derive compact mind-map summaries from long Markdown notes.

## P0 MVP Loop
- login and JWT issuance
- course list
- note list with pagination
- note detail
- publish note
- edit own note
- delete own note
- comment list and publish comment
- Markdown file import into the editor
- AI chat based on note content
- mind-map summary generation based on note content
- admin entry control
- admin stats dashboard
- admin delete note/comment

## P1 Enhancements
- ECharts-based charts
- course CRUD in admin
- global exception handling
- README and demo material polish
- drag-and-drop Markdown import
- stronger prompt grounding and answer UX for note chat

## Out Of Scope By Default
- heavy permission systems
- standalone admin frontend
- object storage or attachment center
- generic file-management features
- office/pdf/zip upload expansion
- generic ungrounded chatbot behavior unrelated to note content
