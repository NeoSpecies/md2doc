<div align="center">

<img src="docs/assets/hero.png" alt="md2doc hero" width="920" />

# md2doc / markdown-to-word-agent

**English** · Turn Markdown into production-ready Word documents — from CLI, HTTP API, or MCP.  
**中文** · 将 Markdown 转换为可交付的 Word `.docx` 文档，并同时提供 CLI、HTTP API 与 MCP 三种入口。

<p>
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-18%2B-339933?style=for-the-badge&logo=node.js&logoColor=white" />
  <img alt="CLI" src="https://img.shields.io/badge/CLI-ready-2563eb?style=for-the-badge" />
  <img alt="HTTP API" src="https://img.shields.io/badge/API-ready-16a34a?style=for-the-badge" />
  <img alt="MCP" src="https://img.shields.io/badge/MCP-ready-7c3aed?style=for-the-badge" />
  <img alt="License" src="https://img.shields.io/badge/License-MIT-f97316?style=for-the-badge" />
</p>

</div>

---

## Demo / 演示

<p align="center">
  <img src="docs/assets/demo.gif" alt="Markdown to Word demo" width="920" />
</p>

**English** · One Markdown input can be converted through CLI, HTTP API, or MCP into a Word document with headings, TOC, tables, formulas, footnotes, Mermaid diagrams, images, and HTML text.  
**中文** · 同一份 Markdown 输入，可以通过 CLI、HTTP API 或 MCP 被转换为 Word 文档，支持标题、目录、表格、公式、脚注、Mermaid 图、图片与 HTML 文本。

---

## Why this project / 为什么做这个项目

**English**

Most Markdown-to-Word tools solve only basic text conversion. Real report-generation workflows are harder:

- Agent outputs often contain complex tables that become ugly or misaligned in Word.
- Technical documents need footnotes, formulas, TOC, code blocks, Mermaid diagrams, and HTML fragments.
- Automation systems need more than a web UI: they need CLI, HTTP API, and MCP.
- “Generated successfully” is not enough; DOCX internals should be testable and Markdown residue should be detectable.

**中文**

很多 Markdown 转 Word 工具只解决“文本搬运”。真实的报告生成场景更复杂：

- Agent 输出经常包含复杂表格，进入 Word 后容易错列、挤压、不美观。
- 技术文档会包含脚注、公式、目录、代码块、Mermaid 图和 HTML 片段。
- 自动化系统不只需要网页，还需要 CLI、HTTP API 与 MCP。
- 只看“生成成功”不够，还需要能检查 DOCX 内部结构，并扫描 Markdown 残留。

`md2doc` aims to be an **Agent-native Markdown-to-Word converter**.  
`md2doc` 的目标是成为一个 **面向 Agent 工作流的 Markdown 转 Word 转换器**。

---

## Features / 功能亮点

<table>
<tr>
<td width="33%">

### Agent-ready / 面向 Agent

- CLI file / stdin input  
  CLI 文件 / 标准输入
- HTTP JSON / text / multipart  
  HTTP JSON / 文本 / 文件上传
- MCP Server tools  
  MCP 工具暴露
- One shared converter core  
  统一转换内核

</td>
<td width="33%">

### Rich Markdown / 丰富语法

- Headings / lists / quotes / code  
  标题 / 列表 / 引用 / 代码
- Enhanced table layout  
  增强表格布局
- Footnotes / TOC  
  脚注 / 目录
- Basic Office Math  
  基础 Office 公式
- Mermaid SVG + PNG fallback  
  Mermaid SVG + PNG 兜底
- HTML inline / block text  
  HTML 行内 / 块级文本

</td>
<td width="33%">

### Trustable output / 可信输出

- Full integration tests  
  完整集成测试
- DOCX ZIP structure checks  
  DOCX 包结构检查
- Word XML assertions  
  Word XML 断言
- Markdown residue scanning  
  Markdown 残留扫描
- All-tags sample document  
  全量标签样例文档

</td>
</tr>
</table>

---

## Architecture / 架构

<p align="center">
  <img src="docs/assets/architecture.svg" alt="md2doc architecture" width="920" />
</p>

**English** · One converter core serves three Agent-ready surfaces: CLI, HTTP API, and MCP.  
**中文** · 一个转换核心，同时服务 CLI、HTTP API 与 MCP 三种 Agent 可调用入口。

```text
Markdown file / text        Markdown 文件 / 文本
        ↓
markdown-it token stream    markdown-it token 流
        ↓
WordprocessingML mapping    WordprocessingML 映射
        ↓
DOCX zip package            DOCX 文档包
        ↓
CLI / HTTP API / MCP        CLI / HTTP API / MCP
```

---

## Quick Start / 快速开始

### 1. Install / 安装

```bash
npm install
```

### 2. Convert a Markdown file / 转换 Markdown 文件

```bash
node src/cli.js test/sample.md -o test/sample.docx
```

### 3. Convert from stdin / 从标准输入转换

```bash
node src/cli.js --stdin -o output.docx < test/sample.md
```

### 4. Run the all-tags demo / 运行全量标签演示

```bash
node src/cli.js test/all-tags.md -o test/all-tags.docx
```

---

## HTTP API / HTTP 接口

### Start server / 启动服务

```bash
npm run api
```

### Health check / 健康检查

```bash
curl http://localhost:8787/health
```

### Convert JSON payload / 转换 JSON 请求

```bash
curl -X POST http://localhost:8787/convert \
  -H "Content-Type: application/json" \
  -d '{"markdown":"# Hello\n\n**World**","filename":"hello.docx"}' \
  --output hello.docx
```

### Convert Markdown body / 转换 Markdown 请求体

```bash
curl -X POST http://localhost:8787/convert \
  -H "Content-Type: text/markdown" \
  --data-binary @test/sample.md \
  --output sample.docx
```

### Upload Markdown file / 上传 Markdown 文件

```bash
curl -X POST http://localhost:8787/convert \
  -F "file=@test/sample.md" \
  -F "filename=sample.docx" \
  --output sample.docx
```

---

## MCP Server / MCP 服务

**English** · The MCP server is designed for direct Agent usage: agents can discover capabilities, convert Markdown text or files, batch convert reports, and validate generated DOCX files.  
**中文** · MCP 服务专门面向 Agent 直接调用：Agent 可以发现能力、转换 Markdown 文本或文件、批量转换报告，并校验生成的 DOCX。

### Start MCP server / 启动 MCP 服务

```bash
npm run mcp
```

If installed as a package, you can also use the MCP binary:  
如果作为 npm 包安装，也可以直接使用 MCP 二进制入口：

```bash
md2doc-mcp
```

### MCP client config / MCP 客户端配置

Local source checkout / 本地源码目录：

```json
{
  "mcpServers": {
    "md2doc": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/markdown-to-word-agent/src/mcp.js"],
      "env": {
        "MD2DOC_OUTPUT_DIR": "/ABSOLUTE/PATH/md2doc-output"
      }
    }
  }
}
```

Package-style command / 包命令方式：

```json
{
  "mcpServers": {
    "md2doc": {
      "command": "md2doc-mcp",
      "env": {
        "MD2DOC_OUTPUT_DIR": "/ABSOLUTE/PATH/md2doc-output"
      }
    }
  }
}
```

### Agent-facing tools / 面向 Agent 的工具

| Tool / 工具 | Description / 说明 |
| --- | --- |
| `convert_markdown_to_docx(markdown, outputPath?, filename?, title?, pageNumbers?, validate?)` | Convert Markdown text to DOCX; `outputPath` is optional and the result includes validation JSON / 将 Markdown 文本转换为 DOCX；`outputPath` 可选，返回结构化校验结果 |
| `convert_markdown_file_to_docx(inputPath, outputPath?, title?, pageNumbers?, validate?)` | Convert a local Markdown file to DOCX and resolve relative images from the file directory / 转换本地 Markdown 文件，并从文件目录解析相对图片 |
| `convert_batch_markdown_files_to_docx(inputPaths, outputDir?, pageNumbers?, validate?)` | Batch convert multiple Markdown files for Agent report pipelines / 批量转换多份 Markdown，适合 Agent 报告流水线 |
| `validate_docx(docxPath, requireNoMarkdownResidue?)` | Validate DOCX package structure, Word XML, media, TOC, footnotes, math, Mermaid and Markdown residue / 校验 DOCX 包结构、Word XML、媒体、目录、脚注、公式、Mermaid 与 Markdown 残留 |

### Resources and prompts / 资源与提示词

| Type / 类型 | Name / 名称 | Purpose / 用途 |
| --- | --- | --- |
| Resource / 资源 | `md2doc://capabilities` | Machine-readable capability list for agents / 面向 Agent 的机器可读能力清单 |
| Resource template / 资源模板 | `md2doc://sample/{name}` | Built-in Markdown samples, e.g. `basic`, `agent-report` / 内置 Markdown 样例，如 `basic`、`agent-report` |
| Prompt / 提示词 | `convert_report_to_docx` | Reusable instruction for converting final Agent reports / 可复用的 Agent 报告转 Word 指令 |

### Example tool result / 工具返回示例

```json
{
  "ok": true,
  "path": "/ABSOLUTE/PATH/report.docx",
  "filename": "report.docx",
  "bytes": 42811,
  "validation": {
    "ok": true,
    "checks": {
      "zipPackage": true,
      "hasDocumentXml": true,
      "noMarkdownResidue": true
    }
  }
}
```

---

## Markdown Support Matrix / Markdown 支持矩阵

| Syntax / 语法 | Status / 状态 | Word output / Word 输出 |
| --- | --- | --- |
| H1-H6 headings / H1-H6 标题 | Full / 完整支持 | Word Heading 1-6 styles / Word 标题样式 |
| Paragraphs / 段落 | Full / 完整支持 | Standard Word paragraphs / 标准 Word 段落 |
| Bold / italic / strikethrough / 加粗、斜体、删除线 | Full / 完整支持 | Word text runs / Word 文本样式 |
| Inline code / 行内代码 | Full / 完整支持 | Monospace text run / 等宽字体 |
| Links / auto links / 链接、自动链接 | Full / 完整支持 | External hyperlinks / 外部超链接 |
| Soft / hard breaks / 软换行、硬换行 | Supported / 支持 | Word line breaks / Word 换行 |
| Unordered / ordered lists / 无序、有序列表 | Supported / 支持 | Word numbering system / Word 编号系统 |
| Nested lists / 嵌套列表 | Supported / 支持 | Up to 9 levels / 最多 9 级 |
| Task lists / 任务列表 | Partial / 部分支持 | Normal list text, not native checkboxes / 普通列表文本，非原生复选框 |
| Blockquote / 引用 | Supported / 支持 | Left border + light background / 左边框 + 浅色背景 |
| Horizontal rule / 水平线 | Supported / 支持 | Paragraph bottom border / 段落底边框 |
| Code block / 代码块 | Supported / 支持 | Monospace code paragraphs / 等宽代码段落 |
| GFM tables / GFM 表格 | Enhanced / 增强支持 | Fixed layout, column widths, borders, header shading, zebra rows / 固定布局、列宽、边框、表头底色、斑马纹 |
| Table alignment / 表格对齐 | Enhanced / 增强支持 | Left / center / right alignment / 左、中、右对齐 |
| Local images / 本地图片 | Supported / 支持 | Embedded into DOCX media / 嵌入 DOCX 媒体资源 |
| Remote images / 远程图片 | Partial / 部分支持 | Hint text only; no downloading yet / 输出提示文本，暂不下载 |
| Footnotes / 脚注 | Supported / 支持 | Word footnote references + `word/footnotes.xml` / Word 脚注引用与定义 |
| TOC / 目录 | Supported / 支持 | Native Word complex TOC field with cached entries and `updateFields` / Word 原生复杂目录域，带缓存项并开启自动更新 |
| Basic math / 基础公式 | Basic / 基础支持 | `$E=mc^2$`, `$a_i$`, `$\\frac{1}{2}$` to Office Math / 基础公式转 Office Math |
| Mermaid diagrams / Mermaid 图 | Basic / 基础支持 | Common `graph/flowchart TD/LR` diagrams to SVG + PNG fallback / 常见流程图转 SVG + PNG 兜底 |
| HTML inline / HTML 行内 | Supported / 支持 | Common inline semantic tags / 常见行内语义标签 |
| HTML block / HTML 块级 | Basic / 基础支持 | `p/div/br/ul/li` to Word text / 基础块级标签转 Word 文本 |
| Definition list / mark highlight / 定义列表、mark 高亮 | Not yet / 暂不支持 | Future plugin + Word mapping / 后续通过插件和 Word 映射增强 |

---

## Testing / 测试

### Smoke test / 冒烟测试

```bash
npm test
```

### Full integration test / 完整集成测试

```bash
npm run test:full
```

### All-tags conversion sample / 全量标签样例转换

```bash
node src/cli.js test/all-tags.md -o test/all-tags.docx
```

### Test coverage / 测试覆盖

- Core Markdown → DOCX Buffer conversion / 核心 Markdown 到 DOCX Buffer 转换
- Markdown file conversion / Markdown 文件转换
- CLI file input / CLI 文件输入
- CLI stdin input / CLI 标准输入
- HTTP API JSON request / HTTP API JSON 请求
- HTTP API `text/markdown` request / HTTP API Markdown 文本请求
- HTTP API multipart upload / HTTP API 文件上传
- MCP tool listing and tool calls / MCP 工具列表与调用
- DOCX file header and size checks / DOCX 文件头与体积检查
- `word/document.xml` Markdown residue scanning / `word/document.xml` Markdown 残留扫描
- Table layout XML checks / 表格布局 XML 检查
- Footnotes, TOC, `updateFields`, Office Math, Mermaid SVG + PNG fallback, HTML text checks / 脚注、目录、自动更新域、公式、Mermaid、HTML 检查

---

## Samples / 样例

| File / 文件 | Purpose / 用途 |
| --- | --- |
| `test/sample.md` | Basic smoke sample / 基础冒烟样例 |
| `test/markdown-support.md` | Markdown support matrix sample / Markdown 支持矩阵样例 |
| `test/enhanced.md` | Enhanced syntax sample / 增强语法样例 |
| `test/all-tags.md` | Full all-tags stress sample / 全量标签压力测试样例 |

Generated `.docx` files are ignored by default to keep the repository clean.  
生成的 `.docx` 默认被 `.gitignore` 忽略，避免仓库堆积二进制产物。

---

## Project Structure / 项目结构

```text
.
├── src
│   ├── api.js          # HTTP API server / HTTP 服务
│   ├── cli.js          # CLI entry / CLI 入口
│   ├── converter.js    # Markdown → DOCX core / 转换核心
│   └── mcp.js          # Agent-friendly MCP server / 面向 Agent 的 MCP 服务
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

## Known Limits / 已知限制

- Mermaid support is not the official Mermaid layout engine yet; it currently renders common flowchart node-arrow diagrams visibly.  
  Mermaid 当前不是官方完整布局引擎；目前支持常见流程图节点箭头的可见渲染。

- Math support is a practical subset, not a full LaTeX parser.  
  数学公式是实用子集，不是完整 LaTeX parser。

- Remote images are not downloaded yet.  
  远程图片暂不下载。

- HTML support focuses on text semantics, not CSS layout recreation.  
  HTML 支持偏文本语义，不还原复杂 CSS 布局。

- Task lists do not create native Word checkbox controls yet.  
  任务列表暂不生成 Word 原生复选框控件。

---

## Roadmap / 路线图

- Official Mermaid rendering via browser / mermaid-cli pipeline  
  接入浏览器或 mermaid-cli，实现官方 Mermaid 渲染链路

- Full LaTeX parser to Office MathML  
  完整 LaTeX parser 到 Office MathML

- Remote image downloading with cache and dimension detection  
  远程图片下载、缓存与尺寸识别

- Word template support: cover, header, footer, theme  
  Word 模板支持：封面、页眉、页脚、主题

- Native task checkbox controls  
  Word 原生任务复选框控件

- Browser preview UI  
  浏览器实时预览界面

---

## License / 许可证

MIT
