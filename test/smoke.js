import fs from "node:fs/promises";
import path from "node:path";
import { convertMarkdownFile } from "../src/converter.js";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const input = path.join(root, "test", "sample.md");
const output = path.join(root, "test", "sample.docx");

const result = await convertMarkdownFile(input, output, { title: "Markdown 转 Word 样例" });
const stat = await fs.stat(result);

if (!stat.size || stat.size < 1024) {
  throw new Error(`Generated file is too small: ${stat.size}`);
}

console.log(`Smoke test passed: ${result} (${stat.size} bytes)`);
