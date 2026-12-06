import express from "express";
import { z } from "zod";

const app = express();
app.use(express.json());

type Task = { id: number; title: string; done: boolean };

const tasks: Task[] = [];
let nextId = 1;

const taskInput = z.object({
  title: z.string().min(1, "title is required"),
  done: z.boolean().optional().default(false),
});

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/tasks", (_req, res) => {
  res.json(tasks);
});

app.get("/tasks/:id", (req, res) => {
  const task = tasks.find((t) => t.id === Number(req.params.id));
  if (!task) return res.status(404).json({ error: "task not found" });
  res.json(task);
});

app.post("/tasks", (req, res) => {
  const parsed = taskInput.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues });
  }
  const task: Task = { id: nextId++, ...parsed.data };
  tasks.push(task);
  res.status(201).json(task);
});

app.delete("/tasks/:id", (req, res) => {
  const index = tasks.findIndex((t) => t.id === Number(req.params.id));
  if (index === -1) return res.status(404).json({ error: "task not found" });
  tasks.splice(index, 1);
  res.status(204).send();
});

const PORT = Number(process.env.PORT ?? 3000);
app.listen(PORT, () => {
  console.log(`task-api listening on http://localhost:${PORT}`);
});
