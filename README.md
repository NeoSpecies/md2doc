# markdown-to-word-agent

一个面向 Agent 工作流的 Markdown 转 Word `.docx` 工具。项目基于公开可观察产品行为做 clean-room 复刻，不复制任何私有代码；核心能力是把 `.md/.markdown` 文件或 Markdown 文本转换为 Word 文档，并同时暴露三种入口：

- CLI 命令行
- HTTP API
- MCP Server

适合在 WorkBuddy、Claude Desktop、自建 Agent、自动化脚本、内容生产流水线中调用。

## 功能亮点

- Markdown 文件 / 文本转 `.docx`
- CLI、HTTP API、MCP 三入口统一走同一转换内核
- 支持标题、段落、列表、引用、代码块、表格、图片、脚注、基础数学公式、基础 Mermaid 流程图、HTML 文本渲染、Word 目录 TOC
- 表格支持固定布局、列宽估算、边框、表头底色、斑马纹、左/中/右对齐
- Mermaid 支持常见 `graph/flowchart TD/LR` 节点箭头图，并提供 SVG + PNG fallback
- TOC 使用 Word 原生复杂域并开启 `updateFields`
- 集成测试覆盖 CLI / API / MCP / DOCX 内部结构检查 / Markdown 残留扫描

## 核心原理

本项目采用「Markdown token → WordprocessingML 对象 → DOCX Zip 包」的转换路线：

1. 使用 `markdown-it` 解析 Markdown token 流。
2. 将 token 分派到 Word 结构：
   - heading → Word Heading 样式
   - paragraph → Word 段落
   - strong / em / code / link → TextRun / 超链接
   - bullet / ordered list → Word 编号系统
   - table → Word 表格
   - blockquote / code fence → 特定样式段落
   - image → Word 图片对象
   - footnote → Word footnotes.xml
   - TOC → Word 原生目录复杂域
   - math → Office Math 基础结构
   - mermaid → 可见流程图 SVG + PNG fallback
3. 使用 `docx` 生成 `.docx` 文件。
4. 上层封装为 CLI、HTTP API 和 MCP 工具。

## 环境要求

- Node.js 18+
- npm

## 安装

```bash
npm install
```

## CLI 使用

文件输入：

```bash
node src/cli.js test/sample.md -o test/sample.docx
```

标准输入：

```bash
node src/cli.js --stdin -o output.docx < test/sample.md
```

如果作为包安装，也可以使用：

```bash
md2word-agent input.md -o output.docx
```

## HTTP API 使用

启动服务：

```bash
npm run api
```

默认端口为 `8787`。

健康检查：

```bash
curl http://localhost:8787/health
```

JSON 转换：

```bash
curl -X POST http://localhost:8787/convert \
  -H "Content-Type: application/json" \
  -d '{"markdown":"# Hello\n\n**World**","filename":"hello.docx"}' \
  --output hello.docx
```

Markdown 文本转换：

```bash
curl -X POST http://localhost:8787/convert \
  -H "Content-Type: text/markdown" \
  --data-binary @test/sample.md \
  --output sample.docx
```

文件上传转换：

```bash
curl -X POST http://localhost:8787/convert \
  -F "file=@test/sample.md" \
  -F "filename=sample.docx" \
  --output sample.docx
```

## MCP 使用

启动 MCP Server：

```bash
npm run mcp
```

WorkBuddy / Claude Desktop 等 MCP 客户端配置示例：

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

暴露工具：

- `convert_markdown_to_docx(markdown, outputPath, title?, pageNumbers?)`
- `convert_markdown_file_to_docx(inputPath, outputPath?, title?, pageNumbers?)`

## Markdown 支持矩阵

| Markdown 语法 | 当前适配情况 | Word 输出行为 |
| --- | --- | --- |
| H1-H6 标题 | 完整支持 | 映射为 Word Heading 1-6 样式 |
| 普通段落 | 完整支持 | 标准 Word 段落 |
| 加粗 `**text**` / `__text__` | 完整支持 | Word 加粗 TextRun |
| 斜体 `*text*` / `_text_` | 完整支持 | Word 斜体 TextRun |
| 删除线 `~~text~~` | 完整支持 | Word 删除线 TextRun |
| 行内代码 `` `code` `` | 完整支持 | 等宽字体 TextRun |
| 链接 `[text](url)` | 完整支持 | Word 外部超链接 |
| 自动链接 URL | 支持 | `markdown-it` linkify 识别后映射为超链接 |
| 软换行 / 硬换行 | 支持 | Word 换行 |
| 无序列表 | 支持 | Word 项目符号编号系统 |
| 有序列表 | 支持 | Word 数字编号系统 |
| 嵌套列表 | 支持 | 最多 9 级编号层级 |
| 任务列表 `- [x]` | 部分支持 | 当前按普通列表 / 文本处理，不生成 Word 复选框控件 |
| 引用 `>` | 支持 | 左边框 + 浅底色引用块 |
| 水平线 `---` | 支持 | Word 段落底边框 |
| 围栏代码块 | 支持 | 等宽字体 + 代码底色段落 |
| 缩进代码块 | 支持 | 等宽字体 + 代码底色段落 |
| GFM 表格 | 已增强支持 | 固定布局、估算列宽、边框、表头底色、斑马纹、垂直居中 |
| 表格左/中/右对齐 | 已增强支持 | `:---` 左对齐、`:---:` 居中、`---:` 右对齐 |
| 本地图片 `![alt](./x.png)` | 支持 | 读取本地图片并嵌入 Word |
| 远程图片 URL | 部分支持 | 当前不下载，输出远程图片提示文本 |
| 脚注 | 已支持 | Markdown 脚注引用映射为 Word footnote reference，定义写入 `word/footnotes.xml` |
| LaTeX 数学公式 | 基础支持 | `$E=mc^2$`、`$a_i$`、`$\\frac{1}{2}$` 等基础公式转为 Office Math |
| Mermaid 图表 | 基础支持 | 常见 `graph/flowchart TD/LR` 节点箭头图转 SVG + PNG fallback |
| 目录 TOC | 已支持 | `[TOC]` / `[[TOC]]` / `{{TOC}}` 转为 Word 原生目录复杂域，带缓存目录项并开启 `updateFields` |
| HTML inline | 支持 | 映射 `strong/b`、`em/i`、`del/s/strike`、`code/kbd`、`a href` 等常见语义 |
| HTML block | 基础支持 | 将 `p/div/br/ul/li` 等块级 HTML 转为 Word 段落 / 文本 |
| 定义列表、mark 高亮 | 暂不支持 | 需要插件和 Word 映射后增强 |

## 测试

基础冒烟测试：

```bash
npm test
```

完整集成测试：

```bash
npm run test:full
```

全量标签样例转换：

```bash
node src/cli.js test/all-tags.md -o test/all-tags.docx
```

完整测试覆盖：

- 核心转换函数生成 DOCX Buffer
- Markdown 文件转 DOCX
- CLI 文件输入
- CLI stdin 输入
- HTTP API JSON 请求
- HTTP API `text/markdown` 请求
- HTTP API multipart 文件上传
- MCP 工具列表与两个转换工具调用
- DOCX 文件头与文件体积基础完整性检查
- 解包 `word/document.xml` 扫描常见 Markdown 标记残留
- 表格固定布局、列宽、边框、表头底色、垂直居中、居中 / 右对齐列的 Word XML 结构检查
- 脚注、Word 原生 TOC 复杂域、`updateFields`、Office Math、Mermaid SVG + PNG fallback、HTML 文本保留等增强语法结构检查

## 测试样例

- `test/sample.md`：基础样例
- `test/markdown-support.md`：Markdown 支持矩阵样例
- `test/enhanced.md`：增强语法样例
- `test/all-tags.md`：全量标签大测试样例

生成的 `.docx` 默认被 `.gitignore` 忽略，避免仓库里堆积二进制测试产物。

## 已知限制

- Mermaid 当前不是完整 Mermaid 官方布局引擎，只支持常见流程图节点和箭头结构的可见渲染。
- 数学公式是基础 Office Math 映射，不是完整 LaTeX parser。
- 远程图片当前不下载，仅输出提示文本。
- HTML 支持偏文本语义映射，不还原复杂 CSS 布局。
- 任务列表当前不生成 Word 原生复选框控件。

## 许可证

MIT
