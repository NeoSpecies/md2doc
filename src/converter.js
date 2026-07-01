import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import MarkdownIt from "markdown-it";
import markdownItFootnote from "markdown-it-footnote";
import markdownItTaskLists from "markdown-it-task-lists";
import markdownItAnchor from "markdown-it-anchor";
import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  Footer,
  HeadingLevel,
  FootnoteReferenceRun,
  ImageRun,
  ImportedXmlComponent,
  LevelFormat,
  Math as DocxMath,
  MathFraction,
  MathRun,
  MathSubScript,
  MathSuperScript,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableOfContents,
  TableRow,
  TextRun,
  UnderlineType,
  VerticalAlignTable,
  WidthType
} from "docx";

const DEFAULT_THEME = {
  font: "Arial",
  eastAsiaFont: "Microsoft YaHei",
  codeFont: "Consolas",
  primaryColor: "1F4E79",
  textColor: "222222",
  mutedColor: "666666",
  codeBg: "F6F8FA",
  quoteBg: "F7F7F7",
  quoteBorder: "D0D7DE",
  tableHeaderBg: "EAF2F8",
  linkColor: "0563C1"
};

const headingMap = {
  h1: HeadingLevel.HEADING_1,
  h2: HeadingLevel.HEADING_2,
  h3: HeadingLevel.HEADING_3,
  h4: HeadingLevel.HEADING_4,
  h5: HeadingLevel.HEADING_5,
  h6: HeadingLevel.HEADING_6
};

const headingSize = {
  h1: 34,
  h2: 30,
  h3: 26,
  h4: 24,
  h5: 22,
  h6: 20
};

export async function convertMarkdownToDocx(markdown, options = {}) {
  const theme = { ...DEFAULT_THEME, ...(options.theme ?? {}) };
  const env = {};
  const normalizedMarkdown = preprocessMarkdown(markdown ?? "");
  const md = createMarkdownParser();
  const tokens = md.parse(normalizedMarkdown, env);
  const state = {
    markdown: normalizedMarkdown,
    options,
    theme,
    baseDir: options.baseDir ? path.resolve(options.baseDir) : process.cwd(),
    references: env.references ?? {},
    footnotes: [],
    listStack: [],
    tempDir: options.tempDir,
    imageCache: new Map(),
    footnoteDefinitions: collectFootnoteDefinitions(tokens),
    usedFootnoteIds: new Set(),
    tocRequested: hasTocPlaceholder(normalizedMarkdown),
    tocEntries: collectHeadingEntries(tokens)
  };

  const children = await renderBlocks(tokens, state);
  const footnotes = await buildFootnotes(state);
  const doc = new Document({
    creator: options.creator ?? "markdown-to-word-agent",
    title: options.title ?? inferTitle(tokens) ?? "Markdown Document",
    description: "Generated from Markdown",
    styles: buildStyles(theme),
    numbering: buildNumbering(),
    footnotes,
    features: { updateFields: true },
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1440,
              right: 1440,
              bottom: 1440,
              left: 1440
            }
          }
        },
        footers: options.pageNumbers === false ? undefined : {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ children: [PageNumber.CURRENT] })
                ]
              })
            ]
          })
        },
        children: children.length ? children : [new Paragraph("")]
      }
    ]
  });

  return Packer.toBuffer(doc);
}

export async function convertMarkdownFile(inputPath, outputPath, options = {}) {
  const absoluteInput = path.resolve(inputPath);
  const markdown = await fs.readFile(absoluteInput, "utf8");
  const baseDir = options.baseDir ?? path.dirname(absoluteInput);
  const buffer = await convertMarkdownToDocx(markdown, { ...options, baseDir });
  const absoluteOutput = path.resolve(outputPath ?? replaceExt(absoluteInput, ".docx"));
  await fs.mkdir(path.dirname(absoluteOutput), { recursive: true });
  await fs.writeFile(absoluteOutput, buffer);
  return absoluteOutput;
}

function createMarkdownParser() {
  return new MarkdownIt({
    html: true,
    linkify: true,
    typographer: true,
    breaks: false,
    highlight(str) {
      return escapeHtml(str);
    }
  })
    .use(markdownItFootnote)
    .use(markdownItTaskLists, { enabled: true, label: true, labelAfter: true })
    .use(markdownItAnchor);
}

async function renderBlocks(tokens, state) {
  const children = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];

    if (token.type === "footnote_block_open") {
      const closeIndex = findMatchingClose(tokens, i, "footnote_block_open", "footnote_block_close");
      i = closeIndex;
      continue;
    }

    if (token.type === "html_block") {
      children.push(...renderHtmlBlock(token, state));
      continue;
    }

    if (token.type === "heading_open") {
      const inline = tokens[i + 1];
      const headingChildren = await renderInline(inline?.children ?? [], state, { size: headingSize[token.tag], bold: true, color: state.theme.primaryColor });
      const headingText = inline?.content ?? "";
      children.push(new Paragraph({
        heading: headingMap[token.tag],
        spacing: { before: 360, after: 160 },
        children: headingChildren,
        bookmark: slugifyHeading(headingText)
      }));
      i += 2;
      continue;
    }

    if (token.type === "paragraph_open") {
      const inline = tokens[i + 1];
      if (/^\s*(\[toc\]|\[\[toc\]\]|\{\{toc\}\})\s*$/i.test(inline?.content ?? "")) {
        children.push(renderTableOfContents(state));
      } else if (/^\s*\$\$([\s\S]+)\$\$\s*$/.test(inline?.content ?? "")) {
        const expression = inline.content.match(/^\s*\$\$([\s\S]+)\$\$\s*$/)?.[1]?.trim() ?? "";
        children.push(new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 120, after: 160 },
          children: [createMath(expression)]
        }));
      } else {
        children.push(new Paragraph({
          spacing: { after: 160 },
          children: await renderInline(inline?.children ?? [], state)
        }));
      }
      i += 2;
      continue;
    }

    if (token.type === "blockquote_open") {
      const closeIndex = findMatchingClose(tokens, i, "blockquote_open", "blockquote_close");
      const inner = await renderBlocks(tokens.slice(i + 1, closeIndex), state);
      for (const block of inner) {
        if (block instanceof Paragraph) {
          children.push(new Paragraph({
            children: block.root?.children ?? [],
            spacing: { before: 80, after: 120 },
            shading: { type: ShadingType.CLEAR, fill: state.theme.quoteBg },
            border: { left: { color: state.theme.quoteBorder, size: 12, style: BorderStyle.SINGLE, space: 10 } }
          }));
        } else {
          children.push(block);
        }
      }
      i = closeIndex;
      continue;
    }

    if (token.type === "bullet_list_open" || token.type === "ordered_list_open") {
      const closeIndex = findMatchingClose(tokens, i, token.type, token.type.replace("open", "close"));
      const ordered = token.type === "ordered_list_open";
      children.push(...await renderList(tokens.slice(i + 1, closeIndex), state, ordered));
      i = closeIndex;
      continue;
    }

    if (token.type === "fence" || token.type === "code_block") {
      if (token.type === "fence" && (token.info ?? "").trim().toLowerCase().startsWith("mermaid")) {
        children.push(renderMermaidBlock(token, state));
      } else {
        children.push(...renderCodeBlock(token, state));
      }
      continue;
    }

    if (token.type === "toc_open" || token.type === "toc_body") {
      children.push(renderTableOfContents(state));
      continue;
    }

    if (token.type === "hr") {
      children.push(new Paragraph({
        border: { bottom: { color: "CCCCCC", size: 6, style: BorderStyle.SINGLE } },
        spacing: { before: 160, after: 160 }
      }));
      continue;
    }

    if (token.type === "table_open") {
      const closeIndex = findMatchingClose(tokens, i, "table_open", "table_close");
      children.push(await renderTable(tokens.slice(i + 1, closeIndex), state));
      i = closeIndex;
      continue;
    }
  }

  return children;
}

async function renderList(tokens, state, ordered) {
  const children = [];
  const level = state.listStack.length;
  state.listStack.push(ordered ? "ordered" : "bullet");

  for (let i = 0; i < tokens.length; i += 1) {
    if (tokens[i].type !== "list_item_open") continue;
    const closeIndex = findMatchingClose(tokens, i, "list_item_open", "list_item_close");
    const itemTokens = tokens.slice(i + 1, closeIndex);
    const firstParagraphStart = itemTokens.findIndex((t) => t.type === "paragraph_open");
    const inline = firstParagraphStart >= 0 ? itemTokens[firstParagraphStart + 1] : undefined;
    const rendered = await renderInline(inline?.children ?? textTokensFromItem(itemTokens), state);

    children.push(new Paragraph({
      spacing: { after: 80 },
      numbering: { reference: ordered ? "ordered-list" : "bullet-list", level: Math.min(level, 8) },
      children: rendered
    }));

    const nested = itemTokens.filter((t, idx) => idx > firstParagraphStart + 2);
    children.push(...await renderBlocks(nested, state));
    i = closeIndex;
  }

  state.listStack.pop();
  return children;
}

async function renderTable(tokens, state) {
  const rows = [];
  let currentCells = [];
  let inHeader = false;
  let rowIndex = -1;
  const alignments = extractTableAlignments(tokens);
  const columnCount = Math.max(alignments.length, countMaxColumns(tokens), 1);
  const columnWidthPercents = calculateColumnWidthPercents(tokens, columnCount);
  const columnWidths = columnWidthPercents.map((percent) => Math.max(720, Math.round((9360 * percent) / 100)));
  const cellBorders = createTableCellBorders();

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token.type === "thead_open") inHeader = true;
    if (token.type === "thead_close") inHeader = false;
    if (token.type === "tr_open") {
      currentCells = [];
      rowIndex += 1;
    }
    if (token.type === "th_open" || token.type === "td_open") {
      const columnIndex = currentCells.length;
      const isHeader = token.type === "th_open" || inHeader;
      const inline = tokens[i + 1];
      const alignment = alignments[columnIndex] ?? AlignmentType.LEFT;
      const runs = await renderInline(inline?.children ?? [], state, { bold: isHeader });
      currentCells.push(new TableCell({
        width: { size: columnWidthPercents[columnIndex] ?? Math.floor(100 / columnCount), type: WidthType.PERCENTAGE },
        verticalAlign: VerticalAlignTable.CENTER,
        shading: isHeader
          ? { type: ShadingType.CLEAR, fill: state.theme.tableHeaderBg }
          : rowIndex % 2 === 0
            ? undefined
            : { type: ShadingType.CLEAR, fill: "FBFCFD" },
        borders: cellBorders,
        margins: { top: 120, bottom: 120, left: 160, right: 160 },
        children: [
          new Paragraph({
            alignment,
            spacing: { before: 0, after: 0, line: 300 },
            children: runs
          })
        ]
      }));
    }
    if (token.type === "tr_close") {
      while (currentCells.length < columnCount) {
        currentCells.push(new TableCell({
          width: { size: columnWidthPercents[currentCells.length] ?? Math.floor(100 / columnCount), type: WidthType.PERCENTAGE },
          verticalAlign: VerticalAlignTable.CENTER,
          borders: cellBorders,
          margins: { top: 120, bottom: 120, left: 160, right: 160 },
          children: [new Paragraph({ spacing: { before: 0, after: 0 }, children: [new TextRun("")] })]
        }));
      }
      rows.push(new TableRow({
        tableHeader: rowIndex === 0,
        children: currentCells
      }));
    }
  }

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths,
    layout: TableLayoutType.FIXED,
    borders: createTableBorders(),
    rows
  });
}

function extractTableAlignments(tokens) {
  return tokens
    .filter((token) => token.type === "th_open")
    .map((token) => {
      const style = token.attrGet("style") ?? "";
      if (/text-align\s*:\s*center/i.test(style)) return AlignmentType.CENTER;
      if (/text-align\s*:\s*right/i.test(style)) return AlignmentType.RIGHT;
      return AlignmentType.LEFT;
    });
}

function countMaxColumns(tokens) {
  let max = 0;
  let current = 0;
  for (const token of tokens) {
    if (token.type === "tr_open") current = 0;
    if (token.type === "th_open" || token.type === "td_open") current += 1;
    if (token.type === "tr_close") max = Math.max(max, current);
  }
  return max;
}

function calculateColumnWidthPercents(tokens, columnCount) {
  const weights = Array.from({ length: columnCount }, () => 1);
  let columnIndex = 0;
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token.type === "tr_open") columnIndex = 0;
    if (token.type === "th_open" || token.type === "td_open") {
      const inline = tokens[i + 1];
      const textLength = String(inline?.content ?? "").replace(/[\u4e00-\u9fa5]/g, "xx").length;
      weights[columnIndex] = Math.max(weights[columnIndex] ?? 1, Math.min(textLength || 1, 40));
      columnIndex += 1;
    }
  }
  const total = weights.reduce((sum, value) => sum + value, 0) || 1;
  return weights.map((value, index) => {
    const minWidth = columnCount >= 5 ? 10 : 12;
    const maxWidth = columnCount >= 5 ? 34 : 44;
    const raw = Math.round((value / total) * 100);
    const width = Math.max(minWidth, Math.min(maxWidth, raw));
    if (index === columnCount - 1) {
      const used = weights.slice(0, -1).reduce((sum, _, idx) => {
        const previousRaw = Math.round((weights[idx] / total) * 100);
        return sum + Math.max(minWidth, Math.min(maxWidth, previousRaw));
      }, 0);
      return Math.max(minWidth, 100 - used);
    }
    return width;
  });
}

function createTableBorders() {
  return {
    top: { style: BorderStyle.SINGLE, size: 6, color: "B8C6D1" },
    bottom: { style: BorderStyle.SINGLE, size: 6, color: "B8C6D1" },
    left: { style: BorderStyle.SINGLE, size: 6, color: "B8C6D1" },
    right: { style: BorderStyle.SINGLE, size: 6, color: "B8C6D1" },
    insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: "D9E2EA" },
    insideVertical: { style: BorderStyle.SINGLE, size: 4, color: "D9E2EA" }
  };
}

function createTableCellBorders() {
  return {
    top: { style: BorderStyle.SINGLE, size: 4, color: "D9E2EA" },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: "D9E2EA" },
    left: { style: BorderStyle.SINGLE, size: 4, color: "D9E2EA" },
    right: { style: BorderStyle.SINGLE, size: 4, color: "D9E2EA" }
  };
}

function renderTableOfContents(state) {
  const cachedEntries = state.tocEntries.length
    ? state.tocEntries.map((entry, index) => ({ ...entry, page: index + 1 }))
    : [{ title: "请在 Word 中更新目录域", level: 1, page: 1 }];

  return new TableOfContents("目录", {
    hyperlink: true,
    headingStyleRange: "1-3",
    useAppliedParagraphOutlineLevel: true,
    beginDirty: true,
    cachedEntries
  });
}

function renderHtmlBlock(token, state) {
  const blocks = htmlToParagraphs(token.content, state);
  return blocks.length ? blocks : [new Paragraph({ children: [new TextRun(stripHtml(token.content))] })];
}

function renderMermaidBlock(token, state) {
  const diagram = parseMermaidDiagram(token.content);
  const svg = mermaidDiagramToSvg(diagram, state);
  const png = mermaidDiagramToPng(diagram);
  return new Paragraph({
    spacing: { before: 120, after: 180 },
    children: [
      new ImageRun({
        type: "svg",
        data: Buffer.from(svg, "utf8"),
        transformation: { width: 560, height: Math.round((560 * diagram.height) / diagram.width) },
        fallback: {
          type: "png",
          data: png,
          transformation: { width: 560, height: Math.round((560 * diagram.height) / diagram.width) }
        },
        altText: { title: "Mermaid diagram", description: token.content, name: "mermaid" }
      })
    ]
  });
}

function renderCodeBlock(token, state) {
  const lang = (token.info ?? "").trim().split(/\s+/)[0];
  const caption = lang ? [new Paragraph({ children: [new TextRun({ text: lang, italics: true, color: state.theme.mutedColor, size: 18 })] })] : [];
  const lines = token.content.replace(/\n$/, "").split("\n");
  return [
    ...caption,
    ...lines.map((line) => new Paragraph({
      shading: { type: ShadingType.CLEAR, fill: state.theme.codeBg },
      spacing: { before: 0, after: 0 },
      children: [new TextRun({ text: line || " ", font: state.theme.codeFont, size: 18 })]
    }))
  ];
}

async function renderInline(tokens, state, style = {}) {
  const runs = [];
  const stack = [{ ...style }];

  const current = () => Object.assign({}, ...stack);
  const pushText = (text, extra = {}) => {
    if (!text) return;
    const merged = { ...current(), ...extra };
    runs.push(new TextRun({
      text,
      bold: merged.bold,
      italics: merged.italics,
      underline: merged.underline ? { type: UnderlineType.SINGLE } : undefined,
      strike: merged.strike,
      superScript: merged.superScript,
      subScript: merged.subScript,
      color: merged.color ?? state.theme.textColor,
      size: merged.size ?? 22,
      font: merged.code ? state.theme.codeFont : state.theme.font
    }));
  };

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    switch (token.type) {
      case "text":
        runs.push(...renderTextWithMath(token.content, state, current()));
        break;
      case "code_inline":
        pushText(token.content, { code: true, size: 20 });
        break;
      case "softbreak":
      case "hardbreak":
        runs.push(new TextRun({ break: 1 }));
        break;
      case "strong_open":
        stack.push({ bold: true });
        break;
      case "strong_close":
        stack.pop();
        break;
      case "em_open":
        stack.push({ italics: true });
        break;
      case "em_close":
        stack.pop();
        break;
      case "s_open":
        stack.push({ strike: true });
        break;
      case "s_close":
        stack.pop();
        break;
      case "link_open": {
        const href = token.attrGet("href") ?? "";
        const closeIndex = findInlineClose(tokens, i, "link_open", "link_close");
        const innerRuns = await renderInline(tokens.slice(i + 1, closeIndex), state, { ...current(), underline: true, color: state.theme.linkColor });
        runs.push(new ExternalHyperlink({ link: href, children: innerRuns }));
        i = closeIndex;
        break;
      }
      case "image": {
        const src = token.attrGet("src");
        const alt = token.content || src || "image";
        const imageRun = await createImageRun(src, alt, state);
        runs.push(imageRun ?? new TextRun({ text: `[${alt}]`, italics: true, color: state.theme.mutedColor }));
        break;
      }
      case "footnote_ref": {
        const id = Number(token.meta?.id ?? 0) + 1;
        state.usedFootnoteIds.add(id);
        runs.push(new FootnoteReferenceRun(id));
        break;
      }
      case "html_inline":
        runs.push(...renderInlineHtml(token.content, state, current()));
        break;
      default:
        if (token.children?.length) {
          runs.push(...await renderInline(token.children, state, current()));
        }
    }
  }

  return runs.length ? runs : [new TextRun("")];
}

function renderTextWithMath(text, state, style = {}) {
  const parts = splitInlineMath(text);
  return parts.flatMap((part) => {
    if (part.type === "math") return [createMath(part.value)];
    if (!part.value) return [];
    return [createTextRun(part.value, state, style)];
  });
}

function createTextRun(text, state, style = {}) {
  return new TextRun({
    text,
    bold: style.bold,
    italics: style.italics,
    underline: style.underline ? { type: UnderlineType.SINGLE } : undefined,
    strike: style.strike,
    color: style.color ?? state.theme.textColor,
    size: style.size ?? 22,
    font: style.code ? state.theme.codeFont : state.theme.font
  });
}

function splitInlineMath(text) {
  const parts = [];
  let cursor = 0;
  const regex = /\$([^$\n]+?)\$/g;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > cursor) parts.push({ type: "text", value: text.slice(cursor, match.index) });
    parts.push({ type: "math", value: match[1].trim() });
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) parts.push({ type: "text", value: text.slice(cursor) });
  return parts;
}

function createMath(expression) {
  return new DocxMath({ children: parseSimpleMath(expression) });
}

function parseSimpleMath(expression) {
  const fractionMatch = expression.match(/^\\frac\{([^{}]+)\}\{([^{}]+)\}$/);
  if (fractionMatch) {
    return [new MathFraction({ numerator: [new MathRun(fractionMatch[1])], denominator: [new MathRun(fractionMatch[2])] })];
  }
  const components = [];
  const regex = /([A-Za-z0-9]+)_\{?([A-Za-z0-9+\-=]+)\}?\^\{?([A-Za-z0-9+\-=]+)\}?|([A-Za-z0-9]+)\^\{?([A-Za-z0-9+\-=]+)\}?|([A-Za-z0-9]+)_\{?([A-Za-z0-9+\-=]+)\}?/g;
  let cursor = 0;
  let match;
  while ((match = regex.exec(expression)) !== null) {
    if (match.index > cursor) components.push(new MathRun(normalizeMathText(expression.slice(cursor, match.index))));
    if (match[1]) {
      components.push(new MathSubScript({ children: [new MathSuperScript({ children: [new MathRun(match[1])], superScript: [new MathRun(match[3])] })], subScript: [new MathRun(match[2])] }));
    } else if (match[4]) {
      components.push(new MathSuperScript({ children: [new MathRun(match[4])], superScript: [new MathRun(match[5])] }));
    } else if (match[6]) {
      components.push(new MathSubScript({ children: [new MathRun(match[6])], subScript: [new MathRun(match[7])] }));
    }
    cursor = match.index + match[0].length;
  }
  if (cursor < expression.length) components.push(new MathRun(normalizeMathText(expression.slice(cursor))));
  return components.length ? components : [new MathRun(normalizeMathText(expression))];
}

function normalizeMathText(value) {
  return value
    .replace(/\\times/g, "×")
    .replace(/\\cdot/g, "·")
    .replace(/\\pi/g, "π")
    .replace(/\\alpha/g, "α")
    .replace(/\\beta/g, "β")
    .replace(/\\gamma/g, "γ")
    .replace(/\\sum/g, "∑")
    .replace(/\\int/g, "∫")
    .replace(/\\sqrt/g, "√");
}

function renderInlineHtml(html, state, style = {}) {
  const text = stripHtml(html);
  if (!text) return [];
  const tagStyle = { ...style };
  if (/<\s*(strong|b)\b/i.test(html)) tagStyle.bold = true;
  if (/<\s*(em|i)\b/i.test(html)) tagStyle.italics = true;
  if (/<\s*(del|s|strike)\b/i.test(html)) tagStyle.strike = true;
  if (/<\s*(code|kbd)\b/i.test(html)) tagStyle.code = true;
  const href = html.match(/href=["']([^"']+)["']/i)?.[1];
  if (href) {
    return [new ExternalHyperlink({ link: href, children: [createTextRun(text, state, { ...tagStyle, underline: true, color: state.theme.linkColor })] })];
  }
  return [createTextRun(text, state, tagStyle)];
}

async function createImageRun(src, alt, state) {
  if (!src) return null;
  if (/^https?:\/\//i.test(src)) {
    return new TextRun({ text: `[远程图片: ${alt}]`, italics: true, color: state.theme.mutedColor });
  }

  const imagePath = path.resolve(state.baseDir, src);
  try {
    const data = await fs.readFile(imagePath);
    return new ImageRun({
      type: inferImageType(src),
      data,
      transformation: { width: 480, height: 300 },
      altText: { title: alt, description: alt, name: alt }
    });
  } catch {
    return new TextRun({ text: `[图片未找到: ${src}]`, italics: true, color: state.theme.mutedColor });
  }
}

function inferImageType(src) {
  const ext = path.extname(src || "").toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "jpg";
  if (ext === ".gif") return "gif";
  if (ext === ".bmp") return "bmp";
  return "png";
}

function buildStyles(theme) {
  return {
    default: {
      document: {
        run: {
          font: theme.font,
          size: 22,
          color: theme.textColor
        },
        paragraph: {
          spacing: { line: 330 }
        }
      }
    },
    paragraphStyles: [
      {
        id: "Heading1",
        name: "Heading 1",
        basedOn: "Normal",
        next: "Normal",
        quickFormat: true,
        run: { size: 34, bold: true, color: theme.primaryColor },
        paragraph: { spacing: { before: 400, after: 180 } }
      },
      {
        id: "Heading2",
        name: "Heading 2",
        basedOn: "Normal",
        next: "Normal",
        quickFormat: true,
        run: { size: 30, bold: true, color: theme.primaryColor },
        paragraph: { spacing: { before: 320, after: 160 } }
      },
      {
        id: "Heading3",
        name: "Heading 3",
        basedOn: "Normal",
        next: "Normal",
        quickFormat: true,
        run: { size: 26, bold: true, color: theme.primaryColor },
        paragraph: { spacing: { before: 260, after: 140 } }
      }
    ]
  };
}

function buildNumbering() {
  return {
    config: [
      {
        reference: "bullet-list",
        levels: Array.from({ length: 9 }, (_, level) => ({
          level,
          format: LevelFormat.BULLET,
          text: level % 3 === 0 ? "•" : level % 3 === 1 ? "◦" : "▪",
          alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: 720 + level * 360, hanging: 360 } } }
        }))
      },
      {
        reference: "ordered-list",
        levels: Array.from({ length: 9 }, (_, level) => ({
          level,
          format: LevelFormat.DECIMAL,
          text: `%${level + 1}.`,
          alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: 720 + level * 360, hanging: 360 } } }
        }))
      }
    ]
  };
}

function preprocessMarkdown(markdown) {
  return markdown
    .replace(/^\s*\[\[toc\]\]\s*$/gim, "[TOC]")
    .replace(/^\s*\{\{toc\}\}\s*$/gim, "[TOC]");
}

function hasTocPlaceholder(markdown) {
  return /^\s*(\[toc\]|\[\[toc\]\]|\{\{toc\}\})\s*$/im.test(markdown);
}

function collectHeadingEntries(tokens) {
  const entries = [];
  for (let i = 0; i < tokens.length; i += 1) {
    if (tokens[i].type !== "heading_open") continue;
    const level = Number(tokens[i].tag.replace("h", ""));
    if (!Number.isFinite(level) || level < 1 || level > 3) continue;
    const title = tokens[i + 1]?.content?.trim();
    if (!title) continue;
    entries.push({ title, level, href: slugifyHeading(title) });
  }
  return entries;
}

function collectFootnoteDefinitions(tokens) {
  const definitions = new Map();
  for (let i = 0; i < tokens.length; i += 1) {
    if (tokens[i].type !== "footnote_open") continue;
    const id = Number(tokens[i].meta?.id ?? 0) + 1;
    const closeIndex = findMatchingClose(tokens, i, "footnote_open", "footnote_close");
    const inline = tokens.slice(i + 1, closeIndex).find((token) => token.type === "inline");
    definitions.set(id, inline?.children ?? []);
    i = closeIndex;
  }
  return definitions;
}

async function buildFootnotes(state) {
  const result = {};
  for (const id of state.usedFootnoteIds) {
    const children = state.footnoteDefinitions.get(id) ?? [textToken(`Footnote ${id}`)];
    result[String(id)] = {
      children: [
        new Paragraph({
          children: await renderInline(children.filter((token) => token.type !== "footnote_anchor"), state, { size: 18 })
        })
      ]
    };
  }
  return result;
}

function textToken(content) {
  return { type: "text", content };
}

function inferTitle(tokens) {
  for (let i = 0; i < tokens.length; i += 1) {
    if (tokens[i].type === "heading_open" && tokens[i].tag === "h1") {
      return tokens[i + 1]?.content;
    }
  }
  return undefined;
}

function findMatchingClose(tokens, start, openType, closeType) {
  let depth = 0;
  for (let i = start; i < tokens.length; i += 1) {
    if (tokens[i].type === openType) depth += 1;
    if (tokens[i].type === closeType) depth -= 1;
    if (depth === 0) return i;
  }
  return tokens.length - 1;
}

function findInlineClose(tokens, start, openType, closeType) {
  let depth = 0;
  for (let i = start; i < tokens.length; i += 1) {
    if (tokens[i].type === openType) depth += 1;
    if (tokens[i].type === closeType) depth -= 1;
    if (depth === 0) return i;
  }
  return start;
}

function textTokensFromItem(tokens) {
  return tokens.filter((t) => t.type === "inline").flatMap((t) => t.children ?? []);
}

function replaceExt(file, ext) {
  return path.join(path.dirname(file), `${path.basename(file, path.extname(file))}${ext}`);
}

function htmlToParagraphs(html, state) {
  const normalized = html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\s*\/p\s*>/gi, "\n")
    .replace(/<\s*\/div\s*>/gi, "\n")
    .replace(/<\s*li\b[^>]*>/gi, "• ")
    .replace(/<\s*\/li\s*>/gi, "\n");
  const lines = stripHtml(normalized)
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.map((line) => new Paragraph({
    spacing: { after: 120 },
    children: renderTextWithMath(line, state)
  }));
}

function parseMermaidDiagram(source) {
  const lines = source.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const direction = lines[0]?.match(/^(graph|flowchart)\s+(TD|TB|BT|LR|RL)/i)?.[2]?.toUpperCase() ?? "TD";
  const nodes = new Map();
  const edges = [];
  const nodePattern = /([A-Za-z0-9_]+)(?:\[([^\]]+)\]|\(([^)]+)\)|\{([^}]+)\})?/g;

  for (const line of lines.slice(1)) {
    if (!line.includes("--")) continue;
    const parts = line.split(/-->|---|--[^-]*-->/).map((part) => part.trim()).filter(Boolean);
    if (parts.length < 2) continue;
    const parsed = parts.map((part) => {
      const matches = [...part.matchAll(nodePattern)];
      const match = matches.at(-1);
      if (!match) return null;
      const id = match[1];
      const label = match[2] ?? match[3] ?? match[4] ?? id;
      nodes.set(id, label);
      return id;
    }).filter(Boolean);
    for (let i = 0; i < parsed.length - 1; i += 1) {
      edges.push([parsed[i], parsed[i + 1]]);
    }
  }

  if (!nodes.size) {
    lines.slice(1).forEach((line, index) => nodes.set(`N${index + 1}`, line));
  }

  const ids = [...nodes.keys()];
  const horizontal = direction === "LR" || direction === "RL";
  const nodeWidth = 150;
  const nodeHeight = 54;
  const gap = 80;
  const margin = 48;
  const width = horizontal ? Math.max(420, margin * 2 + ids.length * nodeWidth + Math.max(0, ids.length - 1) * gap) : 760;
  const height = horizontal ? 260 : Math.max(260, margin * 2 + ids.length * nodeHeight + Math.max(0, ids.length - 1) * gap);
  const positions = new Map();

  ids.forEach((id, index) => {
    const x = horizontal ? margin + index * (nodeWidth + gap) : Math.round(width / 2 - nodeWidth / 2);
    const y = horizontal ? Math.round(height / 2 - nodeHeight / 2) : margin + index * (nodeHeight + gap);
    positions.set(id, { x, y, width: nodeWidth, height: nodeHeight });
  });

  return { width, height, direction, nodes, edges, positions };
}

function mermaidDiagramToSvg(diagram, state) {
  const arrowMarker = `<defs><marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L0,6 L9,3 z" fill="#64748B"/></marker></defs>`;
  const edgeSvg = diagram.edges.map(([from, to]) => {
    const a = diagram.positions.get(from);
    const b = diagram.positions.get(to);
    if (!a || !b) return "";
    const horizontal = diagram.direction === "LR" || diagram.direction === "RL";
    const x1 = horizontal ? a.x + a.width : a.x + a.width / 2;
    const y1 = horizontal ? a.y + a.height / 2 : a.y + a.height;
    const x2 = horizontal ? b.x : b.x + b.width / 2;
    const y2 = horizontal ? b.y + b.height / 2 : b.y;
    const c1x = horizontal ? x1 + 34 : x1;
    const c1y = horizontal ? y1 : y1 + 34;
    const c2x = horizontal ? x2 - 34 : x2;
    const c2y = horizontal ? y2 : y2 - 34;
    return `<path d="M ${x1} ${y1} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${x2} ${y2}" fill="none" stroke="#64748B" stroke-width="2" marker-end="url(#arrow)"/>`;
  }).join("");

  const nodeSvg = [...diagram.nodes.entries()].map(([id, label]) => {
    const p = diagram.positions.get(id);
    const safeLabel = escapeXml(label);
    return `<g><rect x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}" rx="12" fill="#EFF6FF" stroke="#2563EB" stroke-width="2"/><text x="${p.x + p.width / 2}" y="${p.y + p.height / 2 + 5}" text-anchor="middle" font-family="${escapeXml(state.theme.eastAsiaFont || state.theme.font)}" font-size="16" font-weight="600" fill="#1E3A8A">${safeLabel}</text></g>`;
  }).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${diagram.width}" height="${diagram.height}" viewBox="0 0 ${diagram.width} ${diagram.height}">${arrowMarker}<rect x="1" y="1" width="${diagram.width - 2}" height="${diagram.height - 2}" rx="18" fill="#FFFFFF" stroke="#CBD5E1"/>${edgeSvg}${nodeSvg}</svg>`;
}

function mermaidDiagramToPng(diagram) {
  const width = Math.min(1200, Math.max(320, Math.round(diagram.width)));
  const height = Math.min(1200, Math.max(180, Math.round(diagram.height)));
  const rowSize = width * 4;
  const raw = Buffer.alloc((rowSize + 1) * height);

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (rowSize + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x += 1) {
      const offset = rowStart + 1 + x * 4;
      const pixel = pixelForMermaidDiagram(x, y, diagram);
      raw[offset] = pixel[0];
      raw[offset + 1] = pixel[1];
      raw[offset + 2] = pixel[2];
      raw[offset + 3] = pixel[3];
    }
  }

  const chunks = [
    pngChunk("IHDR", createPngHeader(width, height)),
    pngChunk("IDAT", zlib.deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0))
  ];
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ...chunks]);
}

function pixelForMermaidDiagram(x, y, diagram) {
  const borderColor = [203, 213, 225, 255];
  const nodeFill = [239, 246, 255, 255];
  const nodeBorder = [37, 99, 235, 255];
  const edgeColor = [100, 116, 139, 255];
  const background = [255, 255, 255, 255];

  if (x < 2 || y < 2 || x > diagram.width - 3 || y > diagram.height - 3) return borderColor;

  for (const [from, to] of diagram.edges) {
    const a = diagram.positions.get(from);
    const b = diagram.positions.get(to);
    if (!a || !b) continue;
    const horizontal = diagram.direction === "LR" || diagram.direction === "RL";
    const x1 = horizontal ? a.x + a.width : a.x + a.width / 2;
    const y1 = horizontal ? a.y + a.height / 2 : a.y + a.height;
    const x2 = horizontal ? b.x : b.x + b.width / 2;
    const y2 = horizontal ? b.y + b.height / 2 : b.y;
    if (distanceToSegment(x, y, x1, y1, x2, y2) < 2.4) return edgeColor;
  }

  for (const p of diagram.positions.values()) {
    const inside = x >= p.x && x <= p.x + p.width && y >= p.y && y <= p.y + p.height;
    if (!inside) continue;
    const border = x < p.x + 3 || x > p.x + p.width - 3 || y < p.y + 3 || y > p.y + p.height - 3;
    if (border) return nodeBorder;
    return nodeFill;
  }

  return background;
}

function distanceToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lengthSq));
  const x = x1 + t * dx;
  const y = y1 + t * dy;
  return Math.hypot(px - x, py - y);
}

function createPngHeader(width, height) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;
  return header;
}

function pngChunk(type, data) {
  const typeBuffer = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function slugifyHeading(text) {
  return String(text || "heading")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/gi, "-")
    .replace(/^-+|-+$/g, "") || "heading";
}

function stripHtml(value) {
  return decodeHtml(String(value).replace(/<[^>]+>/g, ""));
}

function decodeHtml(value) {
  return value
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;");
}

function escapeHtml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;");
}
