#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { convertMarkdownFile, convertMarkdownToDocx } from "./converter.js";

const args = parseArgs(process.argv.slice(2));

async function main() {
  if (args.help || args._.length === 0 && !args.stdin) {
    printHelp();
    return;
  }

  const options = {
    title: args.title,
    pageNumbers: args["page-numbers"] !== "false"
  };

  if (args.stdin) {
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    const markdown = Buffer.concat(chunks).toString("utf8");
    const output = args.output || args.o || "output.docx";
    const buffer = await convertMarkdownToDocx(markdown, options);
    await fs.mkdir(path.dirname(path.resolve(output)), { recursive: true });
    await fs.writeFile(output, buffer);
    console.log(`DOCX written: ${path.resolve(output)}`);
    return;
  }

  const input = args._[0];
  const output = args.output || args.o || input.replace(/\.[^.]+$/, ".docx");
  const result = await convertMarkdownFile(input, output, options);
  console.log(`DOCX written: ${result}`);
}

function parseArgs(argv) {
  const result = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("-")) {
      result._.push(arg);
      continue;
    }
    const key = arg.replace(/^--?/, "");
    if (["help", "stdin"].includes(key)) {
      result[key] = true;
      continue;
    }
    result[key] = argv[i + 1];
    i += 1;
  }
  return result;
}

function printHelp() {
  console.log(`md2word-agent - Convert Markdown to Word DOCX

Usage:
  md2word-agent input.md -o output.docx
  md2word-agent --stdin -o output.docx < input.md

Options:
  -o, --output <file>         Output .docx path
  --title <title>             Document title metadata
  --page-numbers <true|false> Add footer page numbers, default true
  --stdin                     Read Markdown from stdin
  --help                      Show this help
`);
}

main().catch((error) => {
  console.error(error?.stack || error?.message || String(error));
  process.exit(1);
});
