# Markdown 全量标签转换大测试

[TOC]

## 1. 标题层级

# H1 一级标题

## H2 二级标题

### H3 三级标题

#### H4 四级标题

##### H5 五级标题

###### H6 六级标题

## 2. 普通段落与换行

这是一段普通中文段落，用来观察 Word 中的默认字体、字号、行距和段后距。这里包含中文、English words、数字 123456，以及常见标点。

这是第二段。下面测试软换行和硬换行：
第一行后面有两个空格  
第二行应该在 Word 中换行。  
第三行继续显示。

## 3. 行内样式

这是 **加粗文本**，这是 __另一种加粗__。

这是 *斜体文本*，这是 _另一种斜体_。

这是 ~~删除线文本~~。

这是 `inline_code()` 行内代码。

组合样式：**加粗中带 *斜体* 和 `代码`**，以及 *斜体中带 **加粗***。

自动链接：https://example.com/path?q=markdown

标准链接：[Example 官网](https://example.com)。

## 4. 列表

### 4.1 无序列表

- 第一项
- 第二项，文本稍微长一点，用来观察列表缩进和换行表现是否自然
  - 第二项的二级子项 A
  - 第二项的二级子项 B
    - 三级子项，检查 9 级编号系统中的嵌套缩进
- 第三项

### 4.2 有序列表

1. 第一步：读取 Markdown
2. 第二步：解析 token
   1. 子步骤：处理行内元素
   2. 子步骤：处理块级元素
3. 第三步：生成 DOCX

### 4.3 任务列表

- [x] 已完成事项：基础标签转换
- [ ] 未完成事项：完整浏览器级 Mermaid 布局引擎
- [x] 已完成事项：目录、脚注、表格增强

## 5. 引用块

> 这是一段引用文本。
> 它应该在 Word 中表现为左边框和浅色背景。
>
> - 引用里的列表项 A
> - 引用里的列表项 B

## 6. 水平线

下面是一条水平线。

---

水平线之后的段落。

## 7. 代码块

### 7.1 JavaScript 围栏代码块

```js
function convertMarkdownToWord(markdown) {
  const tokens = parse(markdown);
  return renderDocx(tokens);
}
console.log(convertMarkdownToWord("# Hello"));
```

### 7.2 Python 围栏代码块

```python
def score(items):
    return sum(item["value"] for item in items)
```

### 7.3 缩进代码块

    const indented = true;
    console.log("Indented code block");

## 8. 表格

### 8.1 基础表格与对齐

| 功能模块 | 状态 | 覆盖率 | 备注 |
| :--- | :---: | ---: | --- |
| CLI 文件输入 | 已完成 | 100% | 左对齐文本列，右侧是数字列 |
| HTTP API JSON | 已完成 | 95% | 中间列居中，覆盖率右对齐 |
| MCP 调用 | 已完成 | 90% | 检查固定布局、边框和斑马纹 |

### 8.2 长文本表格

| 标签类型 | 示例 | 期望输出 |
| --- | --- | --- |
| 行内样式 | **加粗**、*斜体*、`代码` | 单元格内应保留对应 Word 样式 |
| 长文本 | 这是一段非常长的表格内容，用来观察列宽估算、自动换行、单元格内边距以及行高是否比较自然 | 不应出现严重错列或挤压 |
| 数字 | 123456789 | 可读且不贴边 |

## 9. 图片

下面是一张本地 PNG 测试图片，应该被嵌入到 Word 文档里。

![本地测试图片](assets/local-test.png)

下面是一张远程图片 URL，目前应输出远程图片提示文本而不是下载。

![远程图片](https://example.com/remote-image.png)

## 10. 脚注

这里引用第一个脚注[^first]，这里引用第二个脚注[^second]。

[^first]: 第一个脚注内容，包含 **加粗** 和 `代码`。
[^second]: 第二个脚注内容，用来确认 `word/footnotes.xml` 是否写入成功。

## 11. 数学公式

行内公式：质能方程 $E=mc^2$，下标 $a_i$，上下标 $x_i^2$，希腊字母 $\alpha+\beta=\gamma$。

独立公式：

$$\frac{1}{2}$$

## 12. Mermaid 图

### 12.1 TD 流程图

```mermaid
graph TD
  A[Markdown 输入] --> B[markdown-it 解析]
  B --> C[WordprocessingML 映射]
  C --> D[DOCX 输出]
```

### 12.2 LR 流程图

```mermaid
flowchart LR
  User[用户] --> CLI[CLI]
  User --> API[HTTP API]
  User --> MCP[MCP]
  CLI --> DOCX[Word 文档]
  API --> DOCX
  MCP --> DOCX
```

## 13. HTML 行内与块级

这是一段包含 HTML 行内标签的文本：<strong>HTML 加粗</strong>、<em>HTML 斜体</em>、<code>HTML code</code>、<del>HTML 删除线</del>、<a href="https://example.com/html">HTML 链接</a>。

<p><strong>HTML block 段落</strong>：这个段落来自 p 标签。</p>
<div>HTML div 块：这里应该被转为 Word 普通段落。</div>
<ul><li>HTML 列表项 A</li><li>HTML 列表项 B</li></ul>

## 14. 转义字符与实体

Markdown 转义：\*不应该是斜体\*，\[不应该是链接\]。

HTML 实体：AT&amp;T、5 &lt; 10、10 &gt; 5。

## 15. 综合混排压力测试

> **引用中的加粗**、`代码`、链接 [inside quote](https://example.com/quote)。
>
> 1. 引用里的有序项
> 2. 第二项

| 混排对象 | 内容 |
| --- | --- |
| 样式 | **bold** + *italic* + `code` + ~~strike~~ |
| 公式 | $E=mc^2$ 和 $\frac{1}{2}$ |
| 链接 | [表格内链接](https://example.com/table) |

## 16. 结论段

如果这个文档打开后，标题、目录、脚注、公式、Mermaid 图、表格、图片、HTML、列表、引用、代码块都可读且没有 Markdown 原始标签残留，说明当前转换器的主路径已经比较完整。
