## Mandatory Graphify-First Workflow

Whenever the user asks questions about this codebase, requests code changes, debugging, refactoring, or architecture analysis, follow this workflow:

### 1. Graph First
- Always consult the existing Graphify knowledge graph before exploring source files.
- Use Graphify MCP tools if available.
- Otherwise use the installed Graphify CLI and skill.
- Never start by recursively scanning or searching the entire repository.

### 2. Trace Dependencies
Before modifying code:
- Identify the relevant classes, functions, modules and files.
- Trace callers, callees, imports and dependencies.
- Identify related models, APIs, services and socket events.
- Trace upstream and downstream dependencies when relevant.

### 3. Read Source Selectively
- After graph traversal, open only the source files necessary to verify implementation details.
- Use exact file paths and line locations from Graphify when available.
- Do not assume graph relationships always reflect current source code.

### 4. Change Impact Analysis
Before editing:
- List the files likely to be affected.
- Identify potential side effects and dependent modules.
- Preserve existing architecture and conventions.
- Avoid unnecessary redesign or unrelated changes.

### 5. Keep Context Efficient
- Reuse graph knowledge instead of rediscovering dependencies.
- Do not read the entire repository unless explicitly requested.
- Do not rebuild the graph unless it is missing, outdated, or the user requests it.
- Prefer targeted queries over broad exploration.

### 6. Report Evidence
When explaining or changing code:
- Mention the relevant files, classes and functions.
- Distinguish verified source facts from graph-derived relationships.
- If Graphify cannot answer something, explicitly state that and perform targeted source inspection.
- Never claim to have queried Graphify without actually doing so.

This workflow is mandatory for all future codebase-related tasks in this project.