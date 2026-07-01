#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { convertMarkdownToDocx } from "./converter.js";

const server = new McpServer({
  name: "markdown-to-word-agent",
  version: "0.1.0"
});

server.tool(
  "convert_markdown_to_docx",
  "Convert Markdown text into a Word .docx file and return the output path.",
  {
    markdown: z.string().describe("Markdown source content."),
    outputPath: z.string().describe("Where to write the .docx file."),
    title: z.string().optional().describe("Optional document title metadata."),
    pageNumbers: z.boolean().optional().describe("Whether to add footer page numbers. Default true.")
  },
  async ({ markdown, outputPath, title, pageNumbers }) => {
    const target = path.resolve(outputPath);
    const buffer = await convertMarkdownToDocx(markdown, { title, pageNumbers });
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, buffer);
    return {
      content: [
        {
          type: "text",
          text: `DOCX written: ${target}`
        }
      ]
    };
  }
);

server.tool(
  "convert_markdown_file_to_docx",
  "Convert a local Markdown file into a Word .docx file.",
  {
    inputPath: z.string().describe("Path to .md or .markdown file."),
    outputPath: z.string().optional().describe("Optional .docx output path."),
    title: z.string().optional().describe("Optional document title metadata."),
    pageNumbers: z.boolean().optional().describe("Whether to add footer page numbers. Default true.")
  },
  async ({ inputPath, outputPath, title, pageNumbers }) => {
    const source = path.resolve(inputPath);
    const markdown = await fs.readFile(source, "utf8");
    const target = path.resolve(outputPath ?? source.replace(/\.[^.]+$/, ".docx"));
    const buffer = await convertMarkdownToDocx(markdown, { title, pageNumbers, baseDir: path.dirname(source) });
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, buffer);
    return {
      content: [
        {
          type: "text",
          text: `DOCX written: ${target}`
        }
      ]
    };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
