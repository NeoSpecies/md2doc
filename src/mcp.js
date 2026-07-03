#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { convertMarkdownToDocx } from "./converter.js";

const VERSION = "0.2.0";
const DEFAULT_OUTPUT_DIR = process.env.MD2DOC_OUTPUT_DIR || path.resolve(process.cwd(), "md2doc-output");

const server = new McpServer({
  name: "md2doc",
  version: VERSION
});

server.resource(
  "md2doc-capabilities",
  "md2doc://capabilities",
  {
    title: "md2doc MCP capabilities",
    description: "Markdown to Word capabilities exposed for agents.",
    mimeType: "application/json"
  },
  async (uri) => ({
    contents: [
      {
        uri: uri.href,
        mimeType: "application/json",
        text: JSON.stringify(buildCapabilities(), null, 2)
      }
    ]
  })
);

server.resource(
  "md2doc-sample",
  new ResourceTemplate("md2doc://sample/{name}", { list: undefined }),
  {
    title: "md2doc sample Markdown",
    description: "Reusable Markdown samples that agents can convert into DOCX.",
    mimeType: "text/markdown"
  },
  async (uri, variables) => {
    const name = String(variables.name || "basic");
    return {
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: sampleMarkdown(name)
        }
      ]
    };
  }
);

server.prompt(
  "convert_report_to_docx",
  "Guide an agent to convert a Markdown report to a Word document with md2doc.",
  {
    outputPath: z.string().optional().describe("Target .docx output path. If omitted, use md2doc-output/report.docx."),
    includeValidation: z.boolean().optional().describe("Whether to validate the generated DOCX after conversion. Default true.")
  },
  ({ outputPath, includeValidation = true }) => ({
    messages: [
      {
        role: "user",
        content: {
          type: "text",
          text: [
            "Use the md2doc MCP server to convert the final Markdown report into a Word .docx file.",
            `Preferred output path: ${outputPath || path.join(DEFAULT_OUTPUT_DIR, "report.docx")}`,
            includeValidation ? "After conversion, call validate_docx to verify package structure, TOC, tables, footnotes, math and Mermaid media." : "Validation is optional for this run.",
            "Return the absolute DOCX path and a short summary."
          ].join("\n")
        }
      }
    ]
  })
);

server.tool(
  "convert_markdown_to_docx",
  "Convert Markdown text into a Word .docx file. Agent-friendly: outputPath is optional and a structured JSON result is returned.",
  {
    markdown: z.string().describe("Markdown source content."),
    outputPath: z.string().optional().describe("Where to write the .docx file. If omitted, md2doc writes to MD2DOC_OUTPUT_DIR or ./md2doc-output."),
    filename: z.string().optional().describe("Output filename used when outputPath is omitted. Default document.docx."),
    title: z.string().optional().describe("Optional document title metadata."),
    pageNumbers: z.boolean().optional().describe("Whether to add footer page numbers. Default true."),
    validate: z.boolean().optional().describe("Whether to validate the generated DOCX before returning. Default true.")
  },
  async ({ markdown, outputPath, filename, title, pageNumbers, validate = true }) => {
    const target = resolveOutputPath(outputPath, filename || "document.docx");
    const buffer = await convertMarkdownToDocx(markdown, { title, pageNumbers, baseDir: process.cwd() });
    await writeDocx(target, buffer);
    return toolJsonResult(await buildConversionResult({ target, buffer, validate, sourceType: "markdown" }));
  }
);

server.tool(
  "convert_markdown_file_to_docx",
  "Convert a local Markdown file into a Word .docx file. Relative images are resolved from the Markdown file directory.",
  {
    inputPath: z.string().describe("Path to .md or .markdown file."),
    outputPath: z.string().optional().describe("Optional .docx output path. If omitted, use the same basename as inputPath."),
    title: z.string().optional().describe("Optional document title metadata."),
    pageNumbers: z.boolean().optional().describe("Whether to add footer page numbers. Default true."),
    validate: z.boolean().optional().describe("Whether to validate the generated DOCX before returning. Default true.")
  },
  async ({ inputPath, outputPath, title, pageNumbers, validate = true }) => {
    const source = path.resolve(inputPath);
    const markdown = await fs.readFile(source, "utf8");
    const target = path.resolve(outputPath ?? source.replace(/\.[^.]+$/, ".docx"));
    const buffer = await convertMarkdownToDocx(markdown, { title, pageNumbers, baseDir: path.dirname(source) });
    await writeDocx(target, buffer);
    return toolJsonResult(await buildConversionResult({ target, buffer, validate, sourceType: "file", source }));
  }
);

server.tool(
  "convert_batch_markdown_files_to_docx",
  "Batch convert multiple local Markdown files into Word .docx files.",
  {
    inputPaths: z.array(z.string()).min(1).describe("Markdown file paths to convert."),
    outputDir: z.string().optional().describe("Directory for generated .docx files. Defaults to MD2DOC_OUTPUT_DIR or ./md2doc-output."),
    pageNumbers: z.boolean().optional().describe("Whether to add footer page numbers. Default true."),
    validate: z.boolean().optional().describe("Whether to validate each generated DOCX. Default true.")
  },
  async ({ inputPaths, outputDir, pageNumbers, validate = true }) => {
    const results = [];
    for (const inputPath of inputPaths) {
      const source = path.resolve(inputPath);
      const markdown = await fs.readFile(source, "utf8");
      const target = path.join(path.resolve(outputDir || DEFAULT_OUTPUT_DIR), `${path.basename(source, path.extname(source))}.docx`);
      const buffer = await convertMarkdownToDocx(markdown, { title: path.basename(source, path.extname(source)), pageNumbers, baseDir: path.dirname(source) });
      await writeDocx(target, buffer);
      results.push(await buildConversionResult({ target, buffer, validate, sourceType: "file", source }));
    }
    return toolJsonResult({ ok: results.every((result) => result.ok), count: results.length, results });
  }
);

server.tool(
  "validate_docx",
  "Validate a generated DOCX package and report important Word structures for agent workflows.",
  {
    docxPath: z.string().describe("Path to the .docx file to validate."),
    requireNoMarkdownResidue: z.boolean().optional().describe("Whether to fail when visible text still looks like Markdown syntax. Default true.")
  },
  async ({ docxPath, requireNoMarkdownResidue = true }) => {
    const target = path.resolve(docxPath);
    const buffer = await fs.readFile(target);
    const validation = await validateDocxBuffer(buffer, { requireNoMarkdownResidue });
    return toolJsonResult({ ok: validation.ok, path: target, validation });
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);

function resolveOutputPath(outputPath, filename) {
  if (outputPath) return path.resolve(outputPath);
  const safeFilename = ensureDocxExtension(path.basename(filename || "document.docx"));
  return path.join(DEFAULT_OUTPUT_DIR, safeFilename);
}

function ensureDocxExtension(filename) {
  return filename.toLowerCase().endsWith(".docx") ? filename : `${filename}.docx`;
}

async function writeDocx(target, buffer) {
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, buffer);
}

async function buildConversionResult({ target, buffer, validate, sourceType, source }) {
  const validation = validate ? await validateDocxBuffer(buffer) : undefined;
  return {
    ok: validation ? validation.ok : true,
    path: target,
    filename: path.basename(target),
    bytes: buffer.length,
    sourceType,
    source,
    validation
  };
}

async function validateDocxBuffer(buffer, { requireNoMarkdownResidue = true } = {}) {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(buffer);
  const files = Object.keys(zip.files);
  const documentXml = await zip.file("word/document.xml")?.async("string");
  const settingsXml = await zip.file("word/settings.xml")?.async("string");
  const footnotesXml = await zip.file("word/footnotes.xml")?.async("string");
  const media = files.filter((name) => name.startsWith("word/media/") && !name.endsWith("/"));
  const text = documentXml ? extractWordText(documentXml) : "";
  const markdownResidue = detectMarkdownResidue(text);
  const checks = {
    zipPackage: buffer.subarray(0, 2).toString() === "PK",
    hasDocumentXml: Boolean(documentXml),
    hasSettingsXml: Boolean(settingsXml),
    hasHeadings: Boolean(documentXml && /w:pStyle w:val="Heading[1-6]"/.test(documentXml)),
    hasTable: Boolean(documentXml && /<w:tbl>/.test(documentXml)),
    hasToc: Boolean(documentXml && /<w:sdt>/.test(documentXml) && /TOC[^<]*\\o/.test(documentXml)),
    updateFields: Boolean(settingsXml && /<w:updateFields(?: w:val="true")?\/>/.test(settingsXml)),
    hasFootnotes: Boolean(documentXml && /w:footnoteReference/.test(documentXml) && footnotesXml),
    hasOfficeMath: Boolean(documentXml && /<m:oMath/.test(documentXml)),
    hasMermaidSvg: media.some((name) => name.endsWith(".svg")),
    hasPngMedia: media.some((name) => name.endsWith(".png")),
    noMarkdownResidue: markdownResidue.length === 0
  };
  const required = [checks.zipPackage, checks.hasDocumentXml, checks.hasSettingsXml];
  if (requireNoMarkdownResidue) required.push(checks.noMarkdownResidue);
  return {
    ok: required.every(Boolean),
    bytes: buffer.length,
    fileCount: files.length,
    media,
    checks,
    markdownResidue,
    textPreview: text.slice(0, 1200)
  };
}

function extractWordText(documentXml) {
  return [...documentXml.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)]
    .map((match) => decodeXml(match[1]))
    .join("\n");
}

function decodeXml(value) {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function detectMarkdownResidue(text) {
  return text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => /(^|\s)(#{1,6}\s|```|`[^`]+`|\*\*|__|~~|\[[^\]]+\]\([^)]+\)|\|.*\|)/.test(line));
}

function toolJsonResult(result) {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(result, null, 2)
      }
    ]
  };
}

function buildCapabilities() {
  return {
    name: "md2doc",
    version: VERSION,
    defaultOutputDir: DEFAULT_OUTPUT_DIR,
    tools: [
      "convert_markdown_to_docx",
      "convert_markdown_file_to_docx",
      "convert_batch_markdown_files_to_docx",
      "validate_docx"
    ],
    resources: ["md2doc://capabilities", "md2doc://sample/{name}"],
    prompts: ["convert_report_to_docx"],
    supportedMarkdown: [
      "headings",
      "paragraphs",
      "bold/italic/strikethrough",
      "inline code",
      "links",
      "lists",
      "blockquotes",
      "horizontal rules",
      "code blocks",
      "GFM tables",
      "local images",
      "footnotes",
      "TOC",
      "basic Office Math",
      "basic Mermaid flowcharts",
      "HTML inline/block text"
    ]
  };
}

function sampleMarkdown(name) {
  if (name === "agent-report") {
    return `# Agent Report\n\n[TOC]\n\n## Summary\n\nThis report was generated by an Agent and converted through MCP.\n\n## Table\n\n| Item | Status | Score |\n| :--- | :--: | ---: |\n| CLI | OK | 100 |\n| API | OK | 100 |\n| MCP | OK | 100 |\n\n## Mermaid\n\n\`\`\`mermaid\ngraph TD\n  A[Agent] --> B[Markdown]\n  B --> C[md2doc MCP]\n  C --> D[Word DOCX]\n\`\`\`\n\n## Formula\n\nInline math $E=mc^2$ and fraction $\\frac{1}{2}$.\n\n## Footnote\n\nAgent-native conversion needs validation[^validate].\n\n[^validate]: md2doc can validate DOCX package structure and Markdown residue.\n`;
  }
  return `# md2doc Sample\n\nHello from **md2doc MCP**.\n\n- Convert Markdown text\n- Convert Markdown files\n- Validate generated DOCX\n`;
}
