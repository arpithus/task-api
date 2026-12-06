# task-api

Task CRUD API in TypeScript + Express — Days 1–10 project of my [100 Days of GitHub](https://github.com/arpithus/100-days-of-code) backend track.

## Run

```bash
npm install
npm run dev   # http://localhost:3000
```

## Endpoints

- `GET /health` — server status
- `GET /tasks` — list tasks
- `GET /tasks/:id` — one task
- `POST /tasks` — create (`{ "title": "...", "done": false }`)
- `DELETE /tasks/:id` — delete

Day 1: scaffold + server + in-memory CRUD with Zod validation.
