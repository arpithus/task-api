import express from "express";
import { z } from "zod";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
app.use(express.json());
// --- Day 3: request logger (method, path, status, ms) ---
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    console.log(
      `${req.method} ${req.path} ${res.statusCode} ${Date.now() - start}ms`,
    );
  });
  next();
});

// Day 8: priority — a closed set of values, validated with a Zod enum
const priorities = ["low", "medium", "high"] as const;
type Priority = (typeof priorities)[number];

// Day 7: createdAt/updatedAt timestamps (ISO strings)
type Task = {
  id: number;
  title: string;
  done: boolean;
  priority: Priority;
  createdAt: string;
  updatedAt: string;
};

// --- Day 2: JSON file persistence (data/tasks.json) ---
const dataDir = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
const dataFile = join(dataDir, "tasks.json");

function loadTasks(): { tasks: Task[]; nextId: number } {
  try {
    if (!existsSync(dataFile)) return { tasks: [], nextId: 1 };
    // Older files may miss fields added later, so tasks load as partials.
    const raw = JSON.parse(readFileSync(dataFile, "utf-8")) as {
      tasks: Array<Partial<Task> & Pick<Task, "id" | "title" | "done">>;
      nextId: number;
    };
    // Backfill timestamps (pre-Day 7) and priority (pre-Day 8) on old tasks.
    const loadedAt = new Date().toISOString();
    return {
      tasks: (raw.tasks ?? []).map((task) => ({
        createdAt: loadedAt,
        updatedAt: loadedAt,
        priority: "medium" as Priority,
        ...task,
      })),
      nextId: raw.nextId ?? 1,
    };
  } catch {
    return { tasks: [], nextId: 1 };
  }
}

function saveTasks() {
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(dataFile, JSON.stringify({ tasks, nextId }, null, 2));
}

const { tasks, nextId: loadedNextId } = loadTasks();
const taskList: Task[] = tasks;
let nextId = loadedNextId;

const taskInput = z.object({
  title: z.string().trim().min(1, "title is required"),
  done: z.boolean().optional().default(false),
  priority: z.enum(priorities).optional().default("medium"),
});

// Day 4: partial schema for PATCH — every field optional.
// Day 8: spelled out instead of taskInput.partial() so the create-time
// defaults (done/priority) don't leak into a PATCH that omits them.
const taskPatchInput = z.object({
  title: z.string().trim().min(1, "title is required").optional(),
  done: z.boolean().optional(),
  priority: z.enum(priorities).optional(),
});

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

// Day 3: optional ?done=true|false filter
// Day 5: pagination — ?limit= & ?offset=, both non-negative integers.
// limit=0 returns [] (not everything), negative/non-integer values are a 400.
app.get("/tasks", (req, res) => {
  const done = req.query.done;
  let list = taskList;
  if (done === "true") list = list.filter((t) => t.done);
  else if (done === "false") list = list.filter((t) => !t.done);

  // Day 8: ?priority=low|medium|high filter; anything else is a 400.
  const priority = req.query.priority;
  if (priority !== undefined) {
    if (!priorities.includes(priority as Priority)) {
      return res
        .status(400)
        .json({ error: "priority must be 'low', 'medium' or 'high'" });
    }
    list = list.filter((t) => t.priority === priority);
  }

  // Day 6: ?q= title search (case-insensitive substring),
  // ?sort=id|title with ?order=asc|desc — applied before pagination.
  const q = req.query.q;
  if (q !== undefined) {
    if (typeof q !== "string") {
      return res.status(400).json({ error: "q must be a string" });
    }
    const needle = q.trim().toLowerCase();
    if (needle) list = list.filter((t) => t.title.toLowerCase().includes(needle));
  }

  const sort = req.query.sort ?? "id";
  const order = req.query.order ?? "asc";
  if (sort !== "id" && sort !== "title") {
    return res.status(400).json({ error: "sort must be 'id' or 'title'" });
  }
  if (order !== "asc" && order !== "desc") {
    return res.status(400).json({ error: "order must be 'asc' or 'desc'" });
  }
  const dir = order === "desc" ? -1 : 1;
  list = [...list].sort((a, b) =>
    sort === "title" ? dir * a.title.localeCompare(b.title) : dir * (a.id - b.id),
  );

  const limitRaw = req.query.limit;
  const offsetRaw = req.query.offset;
  const limit = limitRaw === undefined ? undefined : Number(limitRaw);
  const offset = offsetRaw === undefined ? 0 : Number(offsetRaw);
  const badLimit =
    limitRaw !== undefined &&
    (typeof limitRaw !== "string" ||
      limitRaw.trim() === "" ||
      !Number.isInteger(limit) ||
      (limit as number) < 0);
  const badOffset =
    offsetRaw !== undefined &&
    (typeof offsetRaw !== "string" ||
      offsetRaw.trim() === "" ||
      !Number.isInteger(offset) ||
      offset < 0);
  if (badLimit || badOffset) {
    return res
      .status(400)
      .json({ error: "limit and offset must be non-negative integers" });
  }
  res.json(list.slice(offset, limit === undefined ? undefined : offset + limit));
});

// Day 9: aggregate counts — total, done/pending, and a breakdown by priority.
// Registered before /tasks/:id so "stats" is not read as an id.
app.get("/tasks/stats", (_req, res) => {
  const byPriority: Record<Priority, number> = { low: 0, medium: 0, high: 0 };
  let done = 0;
  for (const task of taskList) {
    byPriority[task.priority]++;
    if (task.done) done++;
  }
  res.json({ total: taskList.length, done, pending: taskList.length - done, byPriority });
});

app.get("/tasks/:id", (req, res) => {
  const task = taskList.find((t) => t.id === Number(req.params.id));
  if (!task) return res.status(404).json({ error: "task not found" });
  res.json(task);
});

app.post("/tasks", (req, res) => {
  const parsed = taskInput.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues });
  }
  const now = new Date().toISOString();
  const task: Task = {
    id: nextId++,
    ...parsed.data,
    createdAt: now,
    updatedAt: now,
  };
  taskList.push(task);
  saveTasks();
  res.status(201).json(task);
});

// Day 2: update a task
app.put("/tasks/:id", (req, res) => {
  const parsed = taskInput.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues });
  }
  const task = taskList.find((t) => t.id === Number(req.params.id));
  if (!task) return res.status(404).json({ error: "task not found" });
  task.title = parsed.data.title;
  task.done = parsed.data.done;
  task.priority = parsed.data.priority;
  task.updatedAt = new Date().toISOString();
  saveTasks();
  res.json(task);
});

// Day 4: partial update — only the fields sent are changed
app.patch("/tasks/:id", (req, res) => {
  const parsed = taskPatchInput.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues });
  }
  const task = taskList.find((t) => t.id === Number(req.params.id));
  if (!task) return res.status(404).json({ error: "task not found" });
  if (parsed.data.title !== undefined) task.title = parsed.data.title;
  if (parsed.data.done !== undefined) task.done = parsed.data.done;
  if (parsed.data.priority !== undefined) task.priority = parsed.data.priority;
  task.updatedAt = new Date().toISOString();
  saveTasks();
  res.json(task);
});

app.delete("/tasks/:id", (req, res) => {
  const index = taskList.findIndex((t) => t.id === Number(req.params.id));
  if (index === -1) return res.status(404).json({ error: "task not found" });
  taskList.splice(index, 1);
  saveTasks();
  res.status(204).send();
});

// Day 3: JSON 404 for unknown routes (before the error handler)
app.use((_req, res) => {
  res.status(404).json({ error: "route not found" });
});

// Day 2: central error handler (bad JSON body -> 400, everything else -> 500)
app.use(
  (
    err: Error & { type?: string },
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    if (err.type === "entity.parse.failed") {
      return res.status(400).json({ error: "invalid JSON body" });
    }
    console.error(err);
    res.status(500).json({ error: "internal server error" });
  },
);

const PORT = Number(process.env.PORT ?? 3000);
app.listen(PORT, () => {
  console.log(`task-api listening on http://localhost:${PORT}`);
});
