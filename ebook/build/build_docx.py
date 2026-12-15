"""원고(src/*.md)를 전자책용 워드 문서로 조립한다.

사용법: python3 build_docx.py <출력.docx> [쪽번호.json]
쪽번호.json이 있으면 목차에 실제 쪽수를 넣고, 없으면 '00'으로 채운다.
"""
import copy
import glob
import json
import os
import re
import sys

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT  # noqa: F401
from docx.enum.text import (WD_ALIGN_PARAGRAPH, WD_BREAK, WD_COLOR_INDEX,
                            WD_LINE_SPACING, WD_TAB_ALIGNMENT, WD_TAB_LEADER)
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "src")
OUT = sys.argv[1]
PAGES = json.load(open(sys.argv[2])) if len(sys.argv) > 2 else {}

BODY_FONT = "나눔명조"
HEAD_FONT = "나눔고딕"
INK = RGBColor(0x22, 0x22, 0x22)
ACCENT = RGBColor(0x1F, 0x5C, 0x63)
TEXT_WIDTH = Cm(21.0 - 2.54 * 2)

TITLE = "AI 시대, 사회복지사는 대체될 수 있을까?"
SUBTITLE = "인간만이 행할 수 있는 돌봄과 공감의 가치"
AUTHOR = "신재인"
PRICE = "6,000원"
PUB_DATE = "2026년 12월 15일"
PUB_YEAR = "2026"


# ---------- 원고 읽기 ----------
def load_parts():
    parts = []  # (kind, text) kind: h1, h2, p
    for f in sorted(glob.glob(os.path.join(SRC, "*.md"))):
        for block in open(f, encoding="utf-8").read().split("\n\n"):
            block = block.strip()
            if not block:
                continue
            if block.startswith("### "):
                parts.append(("h3", block[4:].strip()))
            elif block.startswith("- "):
                for item in block.split("\n"):
                    parts.append(("li", item[2:].strip()))
            elif block.startswith("## "):
                parts.append(("h2", block[3:].strip()))
            elif block.startswith("# "):
                parts.append(("h1", block[2:].strip()))
            else:
                parts.append(("p", " ".join(block.split("\n"))))
    return parts


# ---------- 서식 도우미 ----------
def set_font(run, name, size=None, bold=None, color=None):
    run.font.name = name
    rpr = run._element.get_or_add_rPr()
    fonts = rpr.find(qn("w:rFonts"))
    if fonts is None:
        fonts = OxmlElement("w:rFonts")
        rpr.insert(0, fonts)
    for attr in ("w:ascii", "w:hAnsi", "w:eastAsia", "w:cs"):
        fonts.set(qn(attr), name)
    if size:
        run.font.size = Pt(size)
    if bold is not None:
        run.font.bold = bold
    if color is not None:
        run.font.color.rgb = color


def fmt(p, size_line=None, before=0, after=0, align=None, indent=None, keep=False):
    pf = p.paragraph_format
    if size_line:
        pf.line_spacing = Pt(size_line)
        pf.line_spacing_rule = WD_LINE_SPACING.EXACTLY
    else:
        pf.line_spacing = 1.25
    pf.space_before = Pt(before)
    pf.space_after = Pt(after)
    if align is not None:
        p.alignment = align
    if indent is not None:
        pf.first_line_indent = indent
    if keep:
        pf.keep_with_next = True


def add_text(p, text, font=BODY_FONT, size=12, bold=False, color=INK):
    """[[...]] 부분은 노란 형광으로 표시해 나중에 찾기 쉽게 한다."""
    for i, chunk in enumerate(re.split(r"\[\[(.*?)\]\]", text)):
        if not chunk:
            continue
        r = p.add_run(f"[{chunk}]" if i % 2 else chunk)
        set_font(r, font, size, bold, color)
        if i % 2:
            r.font.highlight_color = WD_COLOR_INDEX.YELLOW


def shade(p, hex_fill):
    ppr = p._p.get_or_add_pPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_fill)
    ppr.append(shd)


def page_number_footer(section):
    section.footer.is_linked_to_previous = False
    p = section.footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run()
    set_font(run, HEAD_FONT, 9, color=RGBColor(0x66, 0x66, 0x66))
    for tag, text in (("begin", None), (None, "PAGE"), ("end", None)):
        if tag:
            el = OxmlElement("w:fldChar")
            el.set(qn("w:fldCharType"), tag)
        else:
            el = OxmlElement("w:instrText")
            el.set(qn("xml:space"), "preserve")
            el.text = text
        run._element.append(el)


def empty_footer(section):
    section.footer.is_linked_to_previous = False
    for p in section.footer.paragraphs:
        for r in p.runs:
            r.text = ""


def restart_numbering(section, start=1):
    sect = section._sectPr
    pg = sect.find(qn("w:pgNumType"))
    if pg is None:
        pg = OxmlElement("w:pgNumType")
        sect.append(pg)
    pg.set(qn("w:start"), str(start))


def a4(section):
    section.page_width, section.page_height = Cm(21.0), Cm(29.7)
    for side in ("left_margin", "right_margin", "top_margin", "bottom_margin"):
        setattr(section, side, Cm(2.54))
    section.header_distance = Cm(1.25)
    section.footer_distance = Cm(1.25)


def page_break(doc):
    doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)


# ---------- 문서 조립 ----------
doc = Document()
st = doc.styles["Normal"]
st.font.name = BODY_FONT
st.element.rPr.rFonts.set(qn("w:eastAsia"), BODY_FONT)
st.font.size = Pt(12)

# 1) 표지: 이미지 비율(1600x2560)에 맞춘 쪽 크기, 여백 0
cover = doc.sections[0]
cover.page_height = Cm(29.7)
from PIL import Image as _Img
_cw, _ch = _Img.open(os.path.join(ROOT, "out", "cover.jpg")).size
cover.page_width = Cm(29.7 * _cw / _ch)
for side in ("left_margin", "right_margin", "top_margin", "bottom_margin"):
    setattr(cover, side, Cm(0))
cover.header_distance = cover.footer_distance = Cm(0)
p = doc.paragraphs[0] if doc.paragraphs else doc.add_paragraph()
p.paragraph_format.space_before = p.paragraph_format.space_after = Pt(0)
p.paragraph_format.line_spacing = 1.0
p.add_run().add_picture(os.path.join(ROOT, "out", "cover.jpg"), height=Cm(29.6))

# 2) 판권지·목차 (쪽 번호 없음)
front = doc.add_section(WD_SECTION.NEW_PAGE)
a4(front)
empty_footer(front)

# 판권지: 쪽 아래쪽에 모아 배치
spacer = doc.add_paragraph()
fmt(spacer, before=330)
p = doc.add_paragraph(); fmt(p, after=2)
add_text(p, TITLE, HEAD_FONT, 13, True)
p = doc.add_paragraph(); fmt(p, after=14)
add_text(p, SUBTITLE, BODY_FONT, 10.5)
colophon = [
    ("초판 1쇄 발행", PUB_DATE),
    ("지은이", AUTHOR),
    ("펴낸이", AUTHOR),
    ("정가", PRICE),
]
for label, value in colophon:
    p = doc.add_paragraph(); fmt(p, after=1)
    p.paragraph_format.tab_stops.add_tab_stop(Cm(3.0))
    add_text(p, label, HEAD_FONT, 9.5, True)
    add_text(p, "\t" + value, BODY_FONT, 9.5)
p = doc.add_paragraph(); fmt(p, before=14)
add_text(p, f"ⓒ {AUTHOR}, {PUB_YEAR}", BODY_FONT, 9)
p = doc.add_paragraph(); fmt(p, before=4)
add_text(p, "이 책은 저작권법에 따라 보호받는 저작물이므로 무단 전재와 무단 복제를 금합니다. "
            "이 책 내용의 전부 또는 일부를 이용하려면 반드시 저작권자의 서면 동의를 받아야 합니다.",
         BODY_FONT, 9, color=RGBColor(0x55, 0x55, 0x55))
page_break(doc)

# 목차
parts = load_parts()
p = doc.add_paragraph(); fmt(p, after=24)
add_text(p, "차례", HEAD_FONT, 20, True, ACCENT)


def toc_line(text, key, level):
    p = doc.add_paragraph()
    fmt(p, before=10 if level == 1 else 0, after=3 if level == 1 else 1)
    p.paragraph_format.left_indent = Cm(0 if level == 1 else 0.8)
    p.paragraph_format.tab_stops.add_tab_stop(TEXT_WIDTH, WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)
    font, size, bold = (HEAD_FONT, 11.5, True) if level == 1 else (BODY_FONT, 10.5, False)
    add_text(p, text, font, size, bold)
    add_text(p, "\t" + str(PAGES.get(key, "00")), font, size, bold)


for kind, text in parts:
    if kind == "h1":
        toc_line(text, text, 1)
    elif kind == "h2":
        toc_line(text, text, 2)

# 3) 프롤로그 ~ 참고문헌 (쪽 번호 1부터)
body = doc.add_section(WD_SECTION.NEW_PAGE)
a4(body)
page_number_footer(body)
restart_numbering(body, 1)

prev_kind = None
for kind, text in parts:
    if kind == "h1":
        m = re.match(r"(\d장)\s+(.*)", text)
        if prev_kind == "prologue_end":
            page_break(doc)  # 프롤로그 다음에만 새 쪽
        top = 0 if prev_kind in (None, "prologue_end") else 30
        if m:
            p = doc.add_paragraph(); fmt(p, before=top, after=4, keep=True)
            add_text(p, m.group(1), HEAD_FONT, 13, True, ACCENT)
            p = doc.add_paragraph(); fmt(p, after=18, keep=True)
            add_text(p, m.group(2), HEAD_FONT, 20, True)
        else:
            p = doc.add_paragraph(); fmt(p, before=top, after=18, keep=True)
            add_text(p, text, HEAD_FONT, 20, True)
        prev_kind = "h1"
        continue
    if kind == "p" and text == AUTHOR:
        p = doc.add_paragraph()
        fmt(p, size_line=21.6, after=0, align=WD_ALIGN_PARAGRAPH.RIGHT)
        add_text(p, text, BODY_FONT, 12)
        prev_kind = "prologue_end"
        continue
    prev_kind = kind
    if kind == "h3":
        p = doc.add_paragraph(); fmt(p, before=24, after=8, keep=True)
        shade(p, "E8F1F0")
        add_text(p, text, HEAD_FONT, 12, True, ACCENT)
    elif kind == "li":
        p = doc.add_paragraph(); fmt(p, size_line=21.6, after=2)
        p.paragraph_format.left_indent = Cm(0.6)
        p.paragraph_format.first_line_indent = Cm(-0.5)
        shade(p, "E8F1F0")
        add_text(p, "• " + text, BODY_FONT, 11.5)
    elif kind == "h2":
        p = doc.add_paragraph(); fmt(p, before=24, after=12, keep=True)
        add_text(p, text, HEAD_FONT, 14, True, ACCENT)
    else:
        p = doc.add_paragraph()
        is_sign = text == AUTHOR
        fmt(p, size_line=21.6, after=4,
            align=WD_ALIGN_PARAGRAPH.RIGHT if is_sign else WD_ALIGN_PARAGRAPH.JUSTIFY,
            indent=None if is_sign else Pt(12))
        add_text(p, text, BODY_FONT, 12)

# 구역 나누기용 빈 단락을 앞 단락에 합쳐, 표지 뒤에 빈 쪽이 생기지 않게 한다.
body_el = doc.element.body
for para in list(body_el.iterchildren(qn("w:p"))):
    ppr = para.find(qn("w:pPr"))
    if ppr is None or ppr.find(qn("w:sectPr")) is None:
        continue
    if para.findall(".//" + qn("w:t")) or para.findall(".//" + qn("w:drawing")):
        continue
    prev = para.getprevious()
    if prev is None or prev.tag != qn("w:p"):
        continue
    sect = ppr.find(qn("w:sectPr"))
    prev_ppr = prev.find(qn("w:pPr"))
    if prev_ppr is None:
        prev_ppr = OxmlElement("w:pPr")
        prev.insert(0, prev_ppr)
    if prev_ppr.find(qn("w:sectPr")) is not None:
        continue
    prev_ppr.append(copy.deepcopy(sect))
    body_el.remove(para)

doc.core_properties.title = TITLE
doc.core_properties.subject = SUBTITLE
doc.core_properties.author = AUTHOR
doc.save(OUT)
print("saved", OUT)
