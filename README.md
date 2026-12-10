# task-api

Task CRUD API in TypeScript + Express — Days 1–10 project of my [100 Days of GitHub](https://github.com/arpithus/100-days-of-code) backend track.

## Run

```bash
npm install
npm run dev   # http://localhost:3000
```

## Endpoints

- `GET /health` — server status
- `GET /tasks` — list tasks. Query params: `?done=true|false` to filter, `?limit=N&offset=M` to paginate (`limit`/`offset` must be non-negative integers; `limit=0` returns `[]`)
- `GET /tasks/:id` — one task
- `POST /tasks` — create (`{ "title": "...", "done": false }`)
- `PUT /tasks/:id` — replace a task (full body, Zod-validated)
- `PATCH /tasks/:id` — partial update (only the fields sent change)
- `DELETE /tasks/:id` — delete

Tasks persist to `data/tasks.json`. Unknown routes return JSON 404s; bad JSON bodies return 400.

Day 1: scaffold + server + in-memory CRUD with Zod validation.
Day 2: JSON file persistence + central error handler.
Day 3: request logger + `?done=` filter + JSON 404.
Day 4: `PATCH /tasks/:id` partial updates + title trimming.
Day 5: `?limit=` / `?offset=` pagination with validation (`limit=0` → `[]`, negatives → 400).
