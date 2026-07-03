import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { convertMarkdownFile, convertMarkdownToDocx } from "../src/converter.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "test", "out");
const nodeBin = process.execPath;
const samplePath = path.join(root, "test", "sample.md");

const markdown = `# Full Test

段落 with **bold**, *italic*, ~~strike~~, \`code\`, and [link](https://example.com).

## Lists

- item A
- item B
  - nested B1

1. one
2. two

## Quote

> quoted text

## Table

| Name | Score |
| --- | ---: |
| Alice | 98 |
| Bob | 95 |

## Code

\`\`\`js
console.log("ok");
\`\`\`
`;

await fs.rm(outDir, { recursive: true, force: true });
await fs.mkdir(outDir, { recursive: true });

await testCoreBuffer();
await testFileConversion();
await testCliFile();
await testCliStdin();
await testApiJson();
await testApiText();
await testApiMultipart();
await testMcpTools();
await testTableXmlFormatting();
await testEnhancedMarkdownFeatures();

console.log("Full integration test passed.");

async function testCoreBuffer() {
  const buffer = await convertMarkdownToDocx(markdown, { title: "Full Test" });
  await assertDocxBuffer(buffer, "core-buffer");
}

async function testFileConversion() {
  const target = path.join(outDir, "file-convert.docx");
  const result = await convertMarkdownFile(samplePath, target, { title: "File Convert" });
  assert.equal(result, target);
  await assertDocxFile(target, "file-convert");
}

async function testCliFile() {
  const target = path.join(outDir, "cli-file.docx");
  const result = await run(nodeBin, [path.join(root, "src", "cli.js"), samplePath, "-o", target], { cwd: root });
  assert.match(result.stdout, /DOCX written:/);
  await assertDocxFile(target, "cli-file");
}

async function testCliStdin() {
  const target = path.join(outDir, "cli-stdin.docx");
  const result = await run(nodeBin, [path.join(root, "src", "cli.js"), "--stdin", "-o", target], { cwd: root, input: markdown });
  assert.match(result.stdout, /DOCX written:/);
  await assertDocxFile(target, "cli-stdin");
}

async function testApiJson() {
  await withApiServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/convert`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markdown, filename: "api-json.docx", title: "API JSON" })
    });
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") ?? "", /wordprocessingml\.document/);
    const target = path.join(outDir, "api-json.docx");
    await fs.writeFile(target, Buffer.from(await res.arrayBuffer()));
    await assertDocxFile(target, "api-json");
  });
}

async function testApiText() {
  await withApiServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/convert`, {
      method: "POST",
      headers: { "Content-Type": "text/markdown" },
      body: markdown
    });
    assert.equal(res.status, 200);
    const target = path.join(outDir, "api-text.docx");
    await fs.writeFile(target, Buffer.from(await res.arrayBuffer()));
    await assertDocxFile(target, "api-text");
  });
}

async function testApiMultipart() {
  await withApiServer(async (baseUrl) => {
    const form = new FormData();
    const blob = new Blob([markdown], { type: "text/markdown" });
    form.append("file", blob, "multipart.md");
    form.append("filename", "multipart-result.docx");
    const res = await fetch(`${baseUrl}/convert`, { method: "POST", body: form });
    assert.equal(res.status, 200);
    const target = path.join(outDir, "api-multipart.docx");
    await fs.writeFile(target, Buffer.from(await res.arrayBuffer()));
    await assertDocxFile(target, "api-multipart");
  });
}

async function testMcpTools() {
  const transport = new StdioClientTransport({
    command: nodeBin,
    args: [path.join(root, "src", "mcp.js")],
    cwd: root,
    stderr: "pipe"
  });
  const client = new Client({ name: "markdown-to-word-agent-test", version: "0.1.0" });
  await client.connect(transport);
  try {
    const tools = await client.listTools();
    const names = tools.tools.map((tool) => tool.name).sort();
    assert.deepEqual(names, [
      "convert_batch_markdown_files_to_docx",
      "convert_markdown_file_to_docx",
      "convert_markdown_to_docx",
      "validate_docx"
    ]);

    const resources = await client.listResources();
    assert.ok(resources.resources.some((resource) => resource.uri === "md2doc://capabilities"), "MCP capabilities resource should exist");
    const capabilities = await client.readResource({ uri: "md2doc://capabilities" });
    assert.match(capabilities.contents?.[0]?.text ?? "", /convert_batch_markdown_files_to_docx/);

    const prompts = await client.listPrompts();
    assert.ok(prompts.prompts.some((prompt) => prompt.name === "convert_report_to_docx"), "MCP conversion prompt should exist");
    const prompt = await client.getPrompt({ name: "convert_report_to_docx", arguments: { outputPath: path.join(outDir, "prompt.docx") } });
    assert.match(prompt.messages?.[0]?.content?.text ?? "", /validate_docx/);

    const directTarget = path.join(outDir, "mcp-direct.docx");
    const directResult = await client.callTool({
      name: "convert_markdown_to_docx",
      arguments: { markdown, outputPath: directTarget, title: "MCP Direct" }
    });
    const directPayload = JSON.parse(directResult.content?.[0]?.text ?? "{}");
    assert.equal(directPayload.ok, true);
    assert.equal(directPayload.path, directTarget);
    assert.equal(directPayload.validation.checks.zipPackage, true);
    await assertDocxFile(directTarget, "mcp-direct");

    const fileTarget = path.join(outDir, "mcp-file.docx");
    const fileResult = await client.callTool({
      name: "convert_markdown_file_to_docx",
      arguments: { inputPath: samplePath, outputPath: fileTarget, title: "MCP File" }
    });
    const filePayload = JSON.parse(fileResult.content?.[0]?.text ?? "{}");
    assert.equal(filePayload.ok, true);
    assert.equal(filePayload.path, fileTarget);
    await assertDocxFile(fileTarget, "mcp-file");

    const batchDir = path.join(outDir, "mcp-batch");
    const batchResult = await client.callTool({
      name: "convert_batch_markdown_files_to_docx",
      arguments: { inputPaths: [samplePath], outputDir: batchDir }
    });
    const batchPayload = JSON.parse(batchResult.content?.[0]?.text ?? "{}");
    assert.equal(batchPayload.ok, true);
    assert.equal(batchPayload.count, 1);
    await assertDocxFile(path.join(batchDir, "sample.docx"), "mcp-batch");

    const validationResult = await client.callTool({
      name: "validate_docx",
      arguments: { docxPath: directTarget }
    });
    const validationPayload = JSON.parse(validationResult.content?.[0]?.text ?? "{}");
    assert.equal(validationPayload.ok, true);
    assert.equal(validationPayload.validation.checks.zipPackage, true);
  } finally {
    await client.close();
  }
}

async function testTableXmlFormatting() {
  const target = path.join(outDir, "table-format.docx");
  const tableMarkdown = `# Table Formatting

| 功能模块 | 状态 | 覆盖率 | 备注 |
| :--- | :--: | ---: | --- |
| CLI 文件输入 | 已完成 | 100% | 长文本自动分配较宽列 |
| HTTP API JSON | 已完成 | 95% | 右对齐数字列 |
| MCP 调用 | 已完成 | 90% | 表头固定布局 |
`;
  const buffer = await convertMarkdownToDocx(tableMarkdown, { title: "Table Formatting" });
  await fs.writeFile(target, buffer);
  await assertDocxFile(target, "table-format");
  const zip = await JSZip.loadAsync(buffer);
  const documentXml = await zip.file("word/document.xml").async("string");
  assert.match(documentXml, /<w:tblLayout w:type="fixed"\/>/, "table-format: table layout should be fixed");
  assert.match(documentXml, /<w:tblBorders>/, "table-format: table borders should exist");
  assert.match(documentXml, /<w:tblGrid>/, "table-format: table grid should exist");
  assert.match(documentXml, /<w:shd w:fill="EAF2F8"/, "table-format: header shading should exist");
  assert.match(documentXml, /<w:vAlign w:val="center"\/>/, "table-format: vertical alignment should exist");
  assert.match(documentXml, /<w:jc w:val="center"\/>/, "table-format: centered Markdown column should be centered");
  assert.match(documentXml, /<w:jc w:val="right"\/>/, "table-format: right Markdown column should be right aligned");
}

async function testEnhancedMarkdownFeatures() {
  const target = path.join(outDir, "enhanced.docx");
  const enhancedMarkdown = `# Enhanced Features

[TOC]

## Footnotes

Text with footnote[^note] and second footnote[^second].

[^note]: Footnote **content**.
[^second]: Second footnote with \`code\`.

## Math

Inline math $E=mc^2$, subscript $a_i$, and fraction $\\frac{1}{2}$.

## Mermaid

\`\`\`mermaid
graph TD
  A[Markdown] --> B[DOCX]
\`\`\`

## HTML

<p><strong>HTML bold</strong> and <em>HTML italic</em> with <a href="https://example.com">HTML link</a>.</p>
`;
  const buffer = await convertMarkdownToDocx(enhancedMarkdown, { title: "Enhanced Features" });
  await fs.writeFile(target, buffer);
  await assertDocxFile(target, "enhanced");
  const zip = await JSZip.loadAsync(buffer);
  const documentXml = await zip.file("word/document.xml").async("string");
  const settingsXml = await zip.file("word/settings.xml").async("string");
  const footnotesXml = await zip.file("word/footnotes.xml").async("string");
  const mediaFiles = Object.keys(zip.files).filter((name) => name.startsWith("word/media/") && (name.endsWith(".png") || name.endsWith(".svg")));
  assert.match(documentXml, /<w:sdt>/, "enhanced: native TOC structured document tag should exist");
  assert.match(documentXml, /<w:fldChar[^>]+w:fldCharType="begin"/, "enhanced: complex TOC field begin should exist");
  assert.match(documentXml, /TOC[^<]*\\o/, "enhanced: TOC instruction should include heading range");
  assert.match(settingsXml, /<w:updateFields(?: w:val="true")?\/>/, "enhanced: updateFields setting should be enabled");
  assert.match(documentXml, /<m:oMath/, "enhanced: Office Math should exist");
  assert.match(documentXml, /w:footnoteReference/, "enhanced: footnote references should exist");
  assert.match(footnotesXml, /Footnote/, "enhanced: footnote definitions should exist");
  assert.ok(mediaFiles.some((name) => name.endsWith(".svg")), "enhanced: Mermaid SVG media should exist");
  assert.ok(mediaFiles.some((name) => name.endsWith(".png")), "enhanced: Mermaid PNG fallback should exist");
  const svgMedia = await zip.file(mediaFiles.find((name) => name.endsWith(".svg"))).async("nodebuffer");
  const png = await zip.file(mediaFiles.find((name) => name.endsWith(".png"))).async("nodebuffer");
  assert.ok(svgMedia.includes(Buffer.from("<svg")), "enhanced: Mermaid SVG should contain visible SVG markup");
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", "enhanced: Mermaid fallback should be a PNG image");
  assert.ok(png.length > 500, "enhanced: Mermaid PNG fallback should not be an empty placeholder");
  assert.match(documentXml, /HTML bold/, "enhanced: HTML text should be preserved");
}

async function withApiServer(fn) {
  const port = await freePort();
  const child = spawn(nodeBin, [path.join(root, "src", "api.js")], {
    cwd: root,
    env: { ...process.env, PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"]
  });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => { stdout += chunk.toString(); });
  child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
  try {
    await waitForHealth(`http://127.0.0.1:${port}`, child);
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    child.kill("SIGTERM");
    await onceExit(child).catch(() => undefined);
    if (child.exitCode && child.exitCode !== 0 && child.exitCode !== null) {
      throw new Error(`API server exited with ${child.exitCode}\nstdout=${stdout}\nstderr=${stderr}`);
    }
  }
}

async function waitForHealth(baseUrl, child) {
  const deadline = Date.now() + 8000;
  let lastError;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`API server exited early with ${child.exitCode}`);
    try {
      const res = await fetch(`${baseUrl}/health`);
      if (res.ok) return;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw lastError ?? new Error("API server did not become healthy");
}

async function freePort() {
  const { createServer } = await import("node:net");
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

async function assertDocxBuffer(buffer, label) {
  assert.ok(Buffer.isBuffer(buffer), `${label}: result must be a Buffer`);
  assert.ok(buffer.length > 5000, `${label}: DOCX too small: ${buffer.length}`);
  assert.equal(buffer.subarray(0, 2).toString(), "PK", `${label}: DOCX must be a zip package`);
}

async function assertDocxFile(file, label) {
  const buffer = await fs.readFile(file);
  await assertDocxBuffer(buffer, label);
  const text = await extractDocxText(buffer);
  assertNoMarkdownResidue(text, label);
}

async function extractDocxText(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const documentXml = await zip.file("word/document.xml").async("string");
  return [...documentXml.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)]
    .map((match) => decodeXml(match[1]))
    .join("\n");
}

function assertNoMarkdownResidue(text, label) {
  const suspicious = text
    .split(/\n+/)
    .filter((line) => /(^|\s)(#{1,6}\s|[-*+]\s|\d+\.\s|>\s|```|`[^`]+`|\*\*|__|~~|\[[^\]]+\]\([^)]+\)|\|.*\|)/.test(line));
  assert.deepEqual(suspicious, [], `${label}: possible Markdown residue found: ${suspicious.join(" | ")}`);
}

function decodeXml(value) {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: { ...process.env, ...(options.env ?? {}) },
      stdio: ["pipe", "pipe", "pipe"]
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk.toString(); });
    child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(`${command} ${args.join(" ")} exited ${code}\nstdout=${stdout}\nstderr=${stderr}`));
    });
    if (options.input) child.stdin.end(options.input);
    else child.stdin.end();
  });
}

function onceExit(child) {
  return new Promise((resolve) => child.once("exit", resolve));
}
