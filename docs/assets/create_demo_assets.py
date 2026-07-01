from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
W, H = 1200, 720
BG = "#f8fafc"
PANEL = "#ffffff"
INK = "#0f172a"
MUTED = "#64748b"
BLUE = "#2563eb"
GREEN = "#16a34a"
PURPLE = "#7c3aed"
ORANGE = "#f97316"
BORDER = "#dbe4ee"

try:
    FONT_BOLD = ImageFont.truetype("/System/Library/Fonts/PingFang.ttc", 38)
    FONT_H2 = ImageFont.truetype("/System/Library/Fonts/PingFang.ttc", 28)
    FONT = ImageFont.truetype("/System/Library/Fonts/PingFang.ttc", 22)
    FONT_SM = ImageFont.truetype("/System/Library/Fonts/PingFang.ttc", 18)
    FONT_CODE = ImageFont.truetype("/System/Library/Fonts/Menlo.ttc", 18)
except Exception:
    FONT_BOLD = FONT_H2 = FONT = FONT_SM = FONT_CODE = ImageFont.load_default()


def rr(draw, xy, r, fill, outline=None, width=1):
    draw.rounded_rectangle(xy, radius=r, fill=fill, outline=outline, width=width)


def text(draw, xy, value, font=FONT, fill=INK):
    draw.text(xy, value, font=font, fill=fill)


def pill(draw, xy, label, color):
    x, y = xy
    bbox = draw.textbbox((0, 0), label, font=FONT_SM)
    tw = bbox[2] - bbox[0]
    rr(draw, (x, y, x + tw + 28, y + 34), 17, fill=color)
    text(draw, (x + 14, y + 5), label, FONT_SM, "#ffffff")
    return x + tw + 38


def draw_window(draw, xy, title):
    x1, y1, x2, y2 = xy
    rr(draw, xy, 18, PANEL, BORDER, 2)
    draw.rectangle((x1, y1, x2, y1 + 48), fill="#f1f5f9")
    draw.ellipse((x1 + 20, y1 + 18, x1 + 32, y1 + 30), fill="#ef4444")
    draw.ellipse((x1 + 42, y1 + 18, x1 + 54, y1 + 30), fill="#f59e0b")
    draw.ellipse((x1 + 64, y1 + 18, x1 + 76, y1 + 30), fill="#22c55e")
    text(draw, (x1 + 94, y1 + 13), title, FONT_SM, MUTED)


def frame(step):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    text(d, (56, 34), "Markdown → Word for Agents / 面向 Agent 的 Word 转换", FONT_BOLD, INK)
    text(d, (58, 86), "CLI · HTTP API · MCP · Rich Markdown · DOCX validation / 高级语法与结构验证", FONT, MUTED)
    x = 58
    x = pill(d, (x, 126), "CLI", BLUE)
    x = pill(d, (x, 126), "API", GREEN)
    x = pill(d, (x, 126), "MCP", PURPLE)
    x = pill(d, (x, 126), "DOCX", ORANGE)

    draw_window(d, (58, 190, 544, 646), "input.md / 输入")
    md_lines = [
        "# Agent Report / Agent 报告",
        "[TOC]",
        "",
        "## Metrics / 核心指标",
        "| Module | Status |",
        "| --- | :---: |",
        "| CLI | done |",
        "| API | done |",
        "",
        "> Auto-generated Word report",
        "> 自动生成 Word 报告",
        "",
        "```mermaid",
        "graph TD",
        "A[Markdown] --> B[DOCX]",
        "```",
        "",
        "Math: $E=mc^2$  Footnote[^1]",
    ]
    visible = min(len(md_lines), 5 + step * 3)
    y = 256
    for line in md_lines[:visible]:
        fill = BLUE if line.startswith("#") else INK
        text(d, (88, y), line, FONT_CODE, fill)
        y += 24

    draw_window(d, (656, 190, 1142, 646), "output.docx / 输出")
    rr(d, (722, 246, 1076, 610), 8, "#ffffff", "#cbd5e1", 2)
    text(d, (762, 276), "Agent Report / Agent 报告", FONT_H2, INK)
    if step >= 1:
        text(d, (762, 324), "TOC / 目录", FONT, BLUE)
        d.line((762, 358, 1030, 358), fill=BORDER, width=2)
    if step >= 2:
        d.rectangle((762, 386, 1030, 470), outline="#94a3b8", width=2)
        d.rectangle((762, 386, 1030, 414), fill="#e0f2fe", outline="#94a3b8")
        d.line((896, 386, 896, 470), fill="#94a3b8", width=2)
        d.line((762, 414, 1030, 414), fill="#94a3b8", width=2)
        d.line((762, 442, 1030, 442), fill="#cbd5e1", width=1)
        text(d, (778, 390), "Module", FONT_SM, INK)
        text(d, (920, 390), "Status", FONT_SM, INK)
        text(d, (778, 420), "CLI", FONT_SM, INK)
        text(d, (936, 420), "done", FONT_SM, GREEN)
        text(d, (778, 448), "API", FONT_SM, INK)
        text(d, (936, 448), "done", FONT_SM, GREEN)
    if step >= 3:
        rr(d, (766, 500, 886, 548), 12, "#dbeafe", BLUE, 2)
        rr(d, (930, 500, 1050, 548), 12, "#dcfce7", GREEN, 2)
        text(d, (788, 512), "Markdown", FONT_SM, INK)
        text(d, (970, 512), "DOCX", FONT_SM, INK)
        d.line((886, 524, 930, 524), fill=MUTED, width=3)
        d.polygon([(930, 524), (918, 517), (918, 531)], fill=MUTED)
    if step >= 4:
        text(d, (762, 572), "E=mc²   Footnote¹ / 脚注¹", FONT, INK)

    d.line((574, 410, 626, 410), fill=BLUE, width=6)
    d.polygon([(626, 410), (604, 398), (604, 422)], fill=BLUE)
    text(d, (540, 438), "convert / 转换", FONT_SM, BLUE)
    return img


frames = []
for i in range(5):
    frames.extend([frame(i)] * 8)
for i in range(4, -1, -1):
    frames.extend([frame(i)] * 3)

frames[0].save(ROOT / "demo.gif", save_all=True, append_images=frames[1:], duration=110, loop=0, optimize=False)
frame(4).save(ROOT / "hero.png")

svg = '''<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="560" viewBox="0 0 1200 560">
  <rect width="1200" height="560" rx="28" fill="#f8fafc"/>
  <style>text{font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Arial,sans-serif}.title{font-size:32px;font-weight:800;fill:#0f172a}.label{font-size:22px;font-weight:700;fill:#0f172a}.small{font-size:16px;fill:#64748b}.node{fill:#fff;stroke:#dbe4ee;stroke-width:2}.blue{fill:#dbeafe;stroke:#2563eb}.green{fill:#dcfce7;stroke:#16a34a}.purple{fill:#ede9fe;stroke:#7c3aed}.orange{fill:#ffedd5;stroke:#f97316}</style>
  <text x="60" y="60" class="title">Architecture / 架构：one converter core, three Agent-ready surfaces</text>
  <text x="60" y="94" class="small">一个转换核心，同时服务 CLI、HTTP API 与 MCP。</text>
  <rect x="70" y="145" width="220" height="100" rx="18" class="node blue"/><text x="132" y="190" class="label">CLI</text><text x="108" y="218" class="small">file / stdin · 文件/标准输入</text>
  <rect x="70" y="285" width="220" height="100" rx="18" class="node green"/><text x="110" y="330" class="label">HTTP API</text><text x="96" y="358" class="small">json / text / upload · 上传</text>
  <rect x="70" y="425" width="220" height="80" rx="18" class="node purple"/><text x="126" y="473" class="label">MCP</text>
  <rect x="470" y="220" width="290" height="150" rx="24" class="node"/><text x="515" y="278" class="label">Markdown Token</text><text x="527" y="312" class="small">markdown-it parser · 解析器</text><text x="535" y="338" class="small">plugins + extensions · 插件扩展</text>
  <rect x="885" y="220" width="250" height="150" rx="24" class="node orange"/><text x="944" y="278" class="label">DOCX</text><text x="930" y="312" class="small">WordprocessingML</text><text x="928" y="338" class="small">ZIP package · 文档包</text>
  <path d="M290 195 C360 195 390 265 470 265" stroke="#2563eb" stroke-width="4" fill="none" marker-end="url(#a)"/>
  <path d="M290 335 C370 335 390 315 470 315" stroke="#16a34a" stroke-width="4" fill="none" marker-end="url(#a)"/>
  <path d="M290 465 C380 465 390 350 470 350" stroke="#7c3aed" stroke-width="4" fill="none" marker-end="url(#a)"/>
  <path d="M760 295 L885 295" stroke="#f97316" stroke-width="5" fill="none" marker-end="url(#a)"/>
  <defs><marker id="a" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#334155"/></marker></defs>
</svg>'''
(ROOT / "architecture.svg").write_text(svg, encoding="utf-8")
print("created", ROOT / "demo.gif", ROOT / "hero.png", ROOT / "architecture.svg")
