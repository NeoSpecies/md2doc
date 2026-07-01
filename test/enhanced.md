# 增强语法测试

[TOC]

## 脚注

这里有一个脚注引用[^note]，后面还有第二个脚注[^second]。

[^note]: 这是 **脚注内容**，包含加粗。
[^second]: 第二个脚注，包含 `inline code`。

## 数学公式

行内公式：$E=mc^2$，下标公式：$a_i$，分数公式：$\frac{1}{2}$。

## Mermaid 图

```mermaid
graph TD
  A[Markdown] --> B[Parser]
  B --> C[Word DOCX]
  C --> D[CLI/API/MCP]
```

## HTML 原样渲染

<p><strong>HTML 加粗</strong> 与 <em>HTML 斜体</em>，以及 <a href="https://example.com">HTML 链接</a>。</p>
<ul><li>HTML 列表项一</li><li>HTML 列表项二</li></ul>
