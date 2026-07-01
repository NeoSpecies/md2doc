# Markdown 支持矩阵样例

## 1. 标题

# H1 标题
## H2 标题
### H3 标题
#### H4 标题
##### H5 标题
###### H6 标题

## 2. 段落与行内样式

普通段落，包含 **加粗**、*斜体*、~~删除线~~、`行内代码`、[链接](https://example.com) 和自动链接 https://example.com/path。

第一行  
硬换行后的第二行。

## 3. 列表

- 无序列表 A
- 无序列表 B
  - 嵌套列表 B1
  - 嵌套列表 B2

1. 有序列表一
2. 有序列表二
   1. 嵌套有序列表

- [x] 任务项：当前会按普通列表文本渲染
- [ ] 未完成任务项：当前不会生成 Word 复选框

## 4. 引用

> 一级引用
> 
> - 引用里的列表
> - 第二项

## 5. 代码块

```javascript
function add(a, b) {
  return a + b;
}
```

    缩进代码块也会渲染为代码样式段落

## 6. 表格

| 模块 | 状态 | 完成率 | 备注 |
| :--- | :--: | ---: | --- |
| CLI | 已完成 | 100% | 文件输入和 stdin 输入 |
| HTTP API | 已完成 | 95% | JSON、text、multipart |
| MCP | 已完成 | 90% | 工具列表和工具调用 |

## 7. 水平线

---

## 8. 图片

![本地图片缺失时的提示](./missing-image.png)

## 9. 增强语法

[TOC]

脚注已经映射为 Word 脚注对象[^1]，数学公式支持基础 Office Math：$E=mc^2$、$a_i$、$\frac{1}{2}$。

```mermaid
graph TD
  A[Markdown] --> B[Parser]
  B --> C[Word DOCX]
```

<p><strong>HTML 加粗</strong>、<em>HTML 斜体</em>、<a href="https://example.com">HTML 链接</a></p>

[^1]: 这是 Word footnote definition，包含 **加粗** 和 `行内代码`。

## 10. 仍待增强

任务列表复选框控件、完整 Mermaid 布局、完整 LaTeX、远程图片下载、定义列表、mark 高亮仍是后续增强项。
