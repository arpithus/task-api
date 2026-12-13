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

function saveTasks() {
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(dataFile, JSON.stringify({ tasks, nextId }, null, 2));
}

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

const { tasks, nextId: loadedNextId } = loadTasks();
let nextId = loadedNextId;

// --- Day 4: Zod validation schemas ---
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

app.get("/", (_req, res) => {
  res.json({ message: "task-api is running" });
});

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/tasks", (req, res) => {
  let taskList = tasks;

  // Day 5: ?done=true|false filter
  const done = req.query.done;
  if (done === "true") taskList = taskList.filter((t) => t.done);
  else if (done === "false") taskList = taskList.filter((t) => !t.done);

  // Day 8: ?priority=low|medium|high filter; anything else is a 400.
  const priority = req.query.priority;
  if (priority !== undefined) {
    if (!priorities.includes(priority as Priority)) {
      return res
        .status(400)
        .json({ error: "priority must be 'low', 'medium' or 'high'" });
    }
    taskList = taskList.filter((t) => t.priority === priority);
  }

  // Day 6: ?q=text — case-insensitive search on title
  const q = req.query.q;
  if (typeof q === "string" && q.length > 0) {
    const needle = q.toLowerCase();
    taskList = taskList.filter((t) => t.title.toLowerCase().includes(needle));
  }

  // Day 6: ?sort=title|id & ?order=asc|desc
  const sort = req.query.sort;
  const order = req.query.order;
  if (sort === "title" || sort === "id") {
    const direction = order === "desc" ? -1 : 1;
    taskList = [...taskList].sort((a, b) => {
      if (sort === "title") return a.title.localeCompare(b.title) * direction;
      return (a.id - b.id) * direction;
    });
  }

  // Day 6: ?limit & ?offset pagination (total = count before paging)
  const total = taskList.length;
  const parsedLimit = Number(req.query.limit);
  const parsedOffset = Number(req.query.offset);
  const limit =
    Number.isInteger(parsedLimit) && parsedLimit > 0 ? parsedLimit : total;
  const offset =
    Number.isInteger(parsedOffset) && parsedOffset > 0 ? parsedOffset : 0;
  const page = taskList.slice(offset, offset + limit);

  res.json({ tasks: page, total, limit, offset });
});

app.get("/tasks/:id", (req, res) => {
  const task = tasks.find((t) => t.id === Number(req.params.id));
  if (!task) {
    res.status(404).json({ error: "task not found" });
    return;
  }
  res.json(task);
});

app.post("/tasks", (req, res) => {
  const parsed = taskInput.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0].message });
    return;
  }
  const now = new Date().toISOString();
  const task: Task = {
    id: nextId++,
    title: parsed.data.title,
    done: parsed.data.done,
    priority: parsed.data.priority,
    createdAt: now,
    updatedAt: now,
  };
  tasks.push(task);
  saveTasks();
  res.status(201).json(task);
});

// Day 5: PUT /tasks/:id — full replacement
app.put("/tasks/:id", (req, res) => {
  const task = tasks.find((t) => t.id === Number(req.params.id));
  if (!task) {
    res.status(404).json({ error: "task not found" });
    return;
  }
  const parsed = taskInput.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0].message });
    return;
  }
  task.title = parsed.data.title;
  task.done = parsed.data.done;
  task.priority = parsed.data.priority;
  task.updatedAt = new Date().toISOString();
  saveTasks();
  res.json(task);
});

// Day 4: PATCH /tasks/:id — partial update, validated by Zod
app.patch("/tasks/:id", (req, res) => {
  const task = tasks.find((t) => t.id === Number(req.params.id));
  if (!task) {
    res.status(404).json({ error: "task not found" });
    return;
  }
  const parsed = taskPatchInput.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0].message });
    return;
  }
  if (parsed.data.title !== undefined) task.title = parsed.data.title;
  if (parsed.data.done !== undefined) task.done = parsed.data.done;
  if (parsed.data.priority !== undefined) task.priority = parsed.data.priority;
  task.updatedAt = new Date().toISOString();
  saveTasks();
  res.json(task);
});

app.delete("/tasks/:id", (req, res) => {
  const index = tasks.findIndex((t) => t.id === Number(req.params.id));
  if (index === -1) {
    res.status(404).json({ error: "task not found" });
    return;
  }
  tasks.splice(index, 1);
  saveTasks();
  res.status(204).send();
});

// Day 3: unknown routes -> 404 JSON
app.use((_req, res) => {
  res.status(404).json({ error: "not found" });
});

// Day 3: global error handler (e.g. malformed JSON body)
app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    console.error(err);
    res.status(500).json({ error: "internal server error" });
  },
);

const PORT = process.env.PORT ?? 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
