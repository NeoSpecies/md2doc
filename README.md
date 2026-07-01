<div align="center">

<img src="docs/assets/hero.png" alt="markdown-to-word-agent hero" width="920" />

# md2doc / markdown-to-word-agent

**Turn Markdown into production-ready Word documents — from CLI, HTTP API, or MCP.**

把 Markdown、技术报告、Agent 输出、知识库内容，一键转换成结构化 `.docx`。  
不仅是“能转”，而是把表格、目录、脚注、公式、Mermaid、HTML、图片都纳入可测试的 Word 输出链路。

<p>
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-18%2B-339933?style=for-the-badge&logo=node.js&logoColor=white" />
  <img alt="CLI" src="https://img.shields.io/badge/CLI-ready-2563eb?style=for-the-badge" />
  <img alt="HTTP API" src="https://img.shields.io/badge/API-ready-16a34a?style=for-the-badge" />
  <img alt="MCP" src="https://img.shields.io/badge/MCP-ready-7c3aed?style=for-the-badge" />
  <img alt="License" src="https://img.shields.io/badge/License-MIT-f97316?style=for-the-badge" />
</p>

</div>

---

## Demo

<p align="center">
  <img src="docs/assets/demo.gif" alt="Markdown to Word demo" width="920" />
</p>

> 一份 Markdown 输入，可以通过 CLI、HTTP API 或 MCP 被 Agent 调用，最终生成 Word 文档：标题、目录、表格、公式、脚注、Mermaid 图和 HTML 文本都走同一套转换内核。

---

## Why this project

很多 Markdown → Word 工具只解决“文本搬运”，但真实的报告生产会遇到更麻烦的问题：

- Agent 输出里有复杂表格，Word 里容易错列、挤压、不美观。
- 技术文档里有脚注、公式、目录、代码块、Mermaid 图。
- 自动化系统既需要 CLI，也需要 API，还需要 MCP 直接给 Agent 调用。
- 只看“生成成功”不够，还要解包 `.docx` 检查 Word 内部结构和 Markdown 残留。

`md2doc` 的目标是：**做一个 Agent-native 的 Markdown to Word 转换器**。

---

## Features

<table>
<tr>
<td width="33%">

### Agent-ready

- CLI 文件 / stdin 输入
- HTTP JSON / text / multipart
- MCP Server 工具暴露
- 统一转换核心

</td>
<td width="33%">

### Rich Markdown

- Heading / list / quote / code
- Enhanced table layout
- Footnotes / TOC
- Basic Office Math
- Mermaid SVG + PNG fallback
- HTML inline / block text

</td>
<td width="33%">

### Trustable output

- Full integration tests
- DOCX ZIP structure checks
- Word XML assertions
- Markdown residue scanning
- All-tags sample document

</td>
</tr>
</table>

---

## Architecture

<p align="center">
  <img src="docs/assets/architecture.svg" alt="md2doc architecture" width="920" />
</p>

The conversion pipeline is:

```text
Markdown file / text
        ↓
markdown-it token stream
        ↓
WordprocessingML mapping
        ↓
DOCX zip package
        ↓
CLI / HTTP API / MCP
```

---

## Quick Start

### 1. Install

```bash
npm install
```

### 2. Convert a Markdown file

```bash
node src/cli.js test/sample.md -o test/sample.docx
```

### 3. Convert from stdin

```bash
node src/cli.js --stdin -o output.docx < test/sample.md
```

### 4. Run the full all-tags demo

```bash
node src/cli.js test/all-tags.md -o test/all-tags.docx
```

---

## HTTP API

Start server:

```bash
npm run api
```

Health check:

```bash
curl http://localhost:8787/health
```

Convert JSON payload:

```bash
curl -X POST http://localhost:8787/convert \
  -H "Content-Type: application/json" \
  -d '{"markdown":"# Hello\n\n**World**","filename":"hello.docx"}' \
  --output hello.docx
```

Convert Markdown body:

```bash
curl -X POST http://localhost:8787/convert \
  -H "Content-Type: text/markdown" \
  --data-binary @test/sample.md \
  --output sample.docx
```

Upload Markdown file:

```bash
curl -X POST http://localhost:8787/convert \
  -F "file=@test/sample.md" \
  -F "filename=sample.docx" \
  --output sample.docx
```

---

## MCP Server

Start MCP server:

```bash
npm run mcp
```

MCP client config example:

```json
{
  "mcpServers": {
    "markdown-to-word-agent": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/markdown-to-word-agent/src/mcp.js"]
    }
  }
}
```

Exposed tools:

| Tool | Description |
| --- | --- |
| `convert_markdown_to_docx(markdown, outputPath, title?, pageNumbers?)` | Convert Markdown text to DOCX |
| `convert_markdown_file_to_docx(inputPath, outputPath?, title?, pageNumbers?)` | Convert local Markdown file to DOCX |

---

## Markdown Support Matrix

| Syntax | Status | Word output |
| --- | --- | --- |
| H1-H6 headings | Full | Word Heading 1-6 styles |
| Paragraphs | Full | Standard Word paragraphs |
| Bold / italic / strikethrough | Full | Word text runs |
| Inline code | Full | Monospace text run |
| Links / auto links | Full | External hyperlinks |
| Soft / hard breaks | Supported | Word line breaks |
| Unordered / ordered lists | Supported | Word numbering system |
| Nested lists | Supported | Up to 9 levels |
| Task lists | Partial | Rendered as normal list text, not native checkbox controls |
| Blockquote | Supported | Left border + light background |
| Horizontal rule | Supported | Word paragraph bottom border |
| Fenced / indented code block | Supported | Monospace code paragraphs |
| GFM tables | Enhanced | Fixed layout, estimated column widths, borders, header shading, zebra rows |
| Table alignment | Enhanced | Left / center / right alignment from Markdown table syntax |
| Local images | Supported | Embedded into DOCX media |
| Remote images | Partial | Rendered as hint text; no downloading yet |
| Footnotes | Supported | Word footnote references + `word/footnotes.xml` |
| TOC | Supported | Native Word complex TOC field with cached entries and `updateFields` |
| Basic math | Basic | `$E=mc^2$`, `$a_i$`, `$\\frac{1}{2}$` to Office Math |
| Mermaid diagrams | Basic | Common `graph/flowchart TD/LR` node-arrow diagrams to SVG + PNG fallback |
| HTML inline | Supported | `strong/b`, `em/i`, `del/s/strike`, `code/kbd`, `a href` semantics |
| HTML block | Basic | `p/div/br/ul/li` to Word paragraphs / text |
| Definition list / mark highlight | Not yet | Future plugin + Word mapping |

---

## Testing

Smoke test:

```bash
npm test
```

Full integration test:

```bash
npm run test:full
```

All-tags conversion sample:

```bash
node src/cli.js test/all-tags.md -o test/all-tags.docx
```

The full test suite covers:

- Core Markdown → DOCX Buffer conversion
- Markdown file conversion
- CLI file input
- CLI stdin input
- HTTP API JSON request
- HTTP API `text/markdown` request
- HTTP API multipart upload
- MCP tool listing and tool calls
- DOCX file header and size checks
- `word/document.xml` Markdown residue scanning
- Table layout XML checks
- Footnotes, TOC, `updateFields`, Office Math, Mermaid SVG + PNG fallback and HTML text checks

---

## Samples

| File | Purpose |
| --- | --- |
| `test/sample.md` | Basic smoke sample |
| `test/markdown-support.md` | Markdown support matrix sample |
| `test/enhanced.md` | Enhanced syntax sample |
| `test/all-tags.md` | Full all-tags stress sample |

Generated `.docx` files are ignored by default to keep the repository clean.

---

## Project Structure

```text
.
├── src
│   ├── api.js          # HTTP API server
│   ├── cli.js          # CLI entry
│   ├── converter.js    # Markdown → DOCX core
│   └── mcp.js          # MCP server
├── test
│   ├── all-tags.md
│   ├── enhanced.md
│   ├── integration.js
│   ├── markdown-support.md
│   ├── sample.md
│   └── smoke.js
└── docs
    └── assets
        ├── demo.gif
        ├── hero.png
        └── architecture.svg
```

---

## Known Limits

- Mermaid support is not the official Mermaid layout engine yet. It currently renders common flowchart node-arrow diagrams visibly.
- Math support is a practical subset, not a full LaTeX parser.
- Remote images are not downloaded yet.
- HTML support focuses on text semantics, not CSS layout recreation.
- Task lists do not create native Word checkbox controls yet.

---

## Roadmap

- Official Mermaid rendering via browser / mermaid-cli pipeline
- Full LaTeX parser to Office MathML
- Remote image downloading with cache and dimension detection
- Word template support: cover, header, footer, theme
- Native task checkbox controls
- Browser preview UI

---

## License

MIT
