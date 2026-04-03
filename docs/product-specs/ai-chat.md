# AI Chat

## Purpose
Define the product expectations for note-grounded AI chat, note-based questioning, and mind-map summarization.

## When to read
Read this before implementing AI endpoints, note-chat UI, prompt orchestration, or Markmap-based visual summaries.

## Source of truth
Based on the updated project goal for the course-project system on 2026-03-26.

## Last updated with
AI chat scope added to the project target on 2026-03-26.

## Product Goal
Add an AI study assistant to the note-sharing community so users can interact with note content instead of only reading it statically.

## In-Scope Capabilities
- Read Markdown note content already shown or stored in the project
- Let users ask questions grounded in note content
- Generate a concise study summary from note content
- Render mind-map summaries with Markmap.js

## Required Grounding Rule
- AI chat must be based on the current note content.
- The project goal is note-grounded assistance, not a generic open-domain chatbot.
- If a question cannot be answered from the current note content, the system should prefer saying so rather than hallucinating unsupported detail.

## Expected User Flows
1. User opens a note detail page.
2. User opens an AI chat panel or note chat view.
3. The system reads the current note Markdown content.
4. User asks a question about the note.
5. The system returns a grounded answer based on that note.

Additional summary flow:
1. User requests a summary or mind map.
2. The system produces a structured Markdown outline or markmap-compatible content.
3. The frontend renders the result with Markmap.js.

## Technical Direction
- Backend AI orchestration: Spring AI
- Mind-map rendering: Markmap.js
- Frontend stack target remains Vue + TypeScript + Element Plus

## Acceptance Expectations
- A user can ask at least one question against a note and receive an answer based on note content.
- A user can request a mind-map style summary from a note.
- The mind map is rendered in the frontend, not just returned as raw text.
- AI features do not replace the normal note reading and publishing workflow.
