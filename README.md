# task-api

Task CRUD API in TypeScript + Express — Days 1–10 project of my [100 Days of GitHub](https://github.com/arpithus/100-days-of-code) backend track. Phase 1 complete (Day 10).

## Stack

- **Express** — HTTP server and routing
- **TypeScript** — typed handlers, compiled with `tsc`
- **Zod** — request body and query validation
- **JSON file persistence** — tasks persist to `data/tasks.json` (no database in phase 1)

## Run

```bash
npm install
npm run dev   # http://localhost:3000 (tsx watch src/index.ts)
```

Production build:

```bash
npm run build   # tsc -> dist/
npm start       # node dist/index.js
```

## Endpoints

| Method | Path | Description |
| ------ | ---- | ----------- |
| `GET` | `/health` | Server status |
| `GET` | `/tasks` | List tasks (query params below) |
| `GET` | `/tasks/stats` | Task statistics |
| `GET` | `/tasks/:id` | One task |
| `POST` | `/tasks` | Create a task (`{ "title": "...", "done": false }`) |
| `PUT` | `/tasks/:id` | Replace a task (full body, Zod-validated) |
| `PATCH` | `/tasks/:id` | Partial update (only the fields sent change) |
| `DELETE` | `/tasks/:id` | Delete a task |

### `GET /tasks` query params

- `done=true|false` — filter by completion
- `priority` — filter by priority
- `q` — search text
- `sort` / `order` — sorting field and direction
- `limit=N&offset=M` — paginate (`limit`/`offset` must be non-negative integers; `limit=0` returns `[]`, negatives → 400)

Unknown routes return JSON 404s; bad JSON bodies return 400.

## Task shape

```json
{
  "id": "...",
  "title": "...",
  "done": false,
  "priority": "...",
  "createdAt": "...",
  "updatedAt": "..."
}
```

| Field | Description |
| ----- | ----------- |
| `id` | Unique task id |
| `title` | Task title (trimmed on write) |
| `done` | Completion flag |
| `priority` | Task priority |
| `createdAt` | Creation timestamp |
| `updatedAt` | Last-update timestamp |

## Phase 1 complete

Phase 1 complete — next: notes-api with PostgreSQL + Drizzle + JWT.

## Day notes

Day 1: scaffold + server + in-memory CRUD with Zod validation.
Day 2: JSON file persistence + central error handler.
Day 3: request logger + `?done=` filter + JSON 404.
Day 4: `PATCH /tasks/:id` partial updates + title trimming.
Day 5: `?limit=` / `?offset=` pagination with validation (`limit=0` → `[]`, negatives → 400).
Days 6–10: priority, search (`?q=`), sorting (`?sort=`/`?order=`), `/tasks/stats`, timestamps, and this API reference wrap-up.
