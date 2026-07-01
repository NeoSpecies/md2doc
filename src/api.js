import express from "express";
import multer from "multer";
import path from "node:path";
import { convertMarkdownToDocx } from "./converter.js";

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }
});

app.use(express.json({ limit: "10mb" }));
app.use(express.text({ type: ["text/markdown", "text/plain"], limit: "10mb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "markdown-to-word-agent" });
});

app.post("/convert", upload.single("file"), async (req, res, next) => {
  try {
    const markdown = getMarkdown(req);
    if (!markdown.trim()) {
      res.status(400).json({ error: "Markdown content is required. Use JSON { markdown }, text body, or multipart field/file." });
      return;
    }

    const filename = safeDocxName(req.body?.filename || req.file?.originalname || "document.docx");
    const buffer = await convertMarkdownToDocx(markdown, {
      title: req.body?.title,
      pageNumbers: req.body?.pageNumbers !== "false",
      baseDir: process.cwd()
    });

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    res.setHeader("Content-Disposition", `attachment; filename=\"${filename}\"`);
    res.send(buffer);
  } catch (error) {
    next(error);
  }
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: error?.message || "Conversion failed" });
});

function getMarkdown(req) {
  if (req.file?.buffer) return req.file.buffer.toString("utf8");
  if (typeof req.body === "string") return req.body;
  if (req.body?.markdown) return String(req.body.markdown);
  if (req.body?.content) return String(req.body.content);
  return "";
}

function safeDocxName(name) {
  const base = path.basename(String(name)).replace(/\.(md|markdown|txt|docx)$/i, "") || "document";
  return `${base.replace(/[^a-zA-Z0-9._-]+/g, "_")}.docx`;
}

const port = Number(process.env.PORT || 8787);
app.listen(port, () => {
  console.log(`markdown-to-word-agent API listening on http://localhost:${port}`);
});
