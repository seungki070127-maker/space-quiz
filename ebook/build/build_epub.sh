#!/bin/bash
# 같은 원고로 EPUB 3 생성 (판권지 포함, [[...]]는 형광 표시)
set -e
cd "$(dirname "$0")/.."
T=$(mktemp -d)
cat > "$T/meta.yaml" <<'YAML'
---
title: "AI 시대, 사회복지사는 대체될 수 있을까?"
subtitle: "인간만이 행할 수 있는 돌봄과 공감의 가치"
creator:
  - role: author
    text: 신재인
lang: ko-KR
rights: "ⓒ 신재인. 무단 전재와 무단 복제를 금합니다."
---
YAML
cat > "$T/colophon.md" <<'MD'
# 판권 {.unnumbered .unlisted}

**AI 시대, 사회복지사는 대체될 수 있을까?**
인간만이 행할 수 있는 돌봄과 공감의 가치

초판 1쇄 발행 [[0000년 00월 00일]]
지은이 신재인
펴낸이 [[발행인 이름]]
펴낸곳 [[출판사명]]
출판등록 [[등록번호 · 등록일]]
이메일 [[연락처 이메일]]
ISBN [[ISBN 번호]]
정가 6,000원

ⓒ 신재인, [[0000]]
이 책은 저작권법에 따라 보호받는 저작물이므로 무단 전재와 무단 복제를 금합니다.
MD
# 판권 줄바꿈 유지, [[...]] → <mark>
python3 - "$T" <<'PY'
import re, sys, glob, os
T = sys.argv[1]
c = open(f"{T}/colophon.md").read().split("\n\n")
c = [c[0]] + ["\\\n".join(b.split("\n")) for b in c[1:]]
open(f"{T}/colophon.md", "w").write("\n\n".join(c))
files = [f"{T}/colophon.md"] + sorted(glob.glob("src/*.md"))
out = []
for f in files:
    s = open(f).read()
    s = re.sub(r"^### (.*)$", r"**\1**", s, flags=re.M)
    s = re.sub(r"\[\[(.*?)\]\]", r"<mark>[\1]</mark>", s)
    s = s.replace("# 프롤로그", "# 프롤로그 {.unnumbered}")
    out.append(s)
open(f"{T}/book.md", "w").write("\n\n".join(out))
PY
cat > "$T/style.css" <<'CSS'
body { font-family: serif; line-height: 1.8; }
h1 { font-family: sans-serif; color: #1F5C63; margin-top: 2em; }
h2 { font-family: sans-serif; color: #1F5C63; font-size: 1.15em; margin-top: 1.6em; }
p { text-indent: 1em; margin: 0 0 .5em; text-align: justify; }
mark { background: #fff59d; }
CSS
pandoc "$T/meta.yaml" "$T/book.md" -o "out/AI시대_사회복지사는_대체될_수_있을까.epub" \
  --epub-cover-image=out/cover.jpg --css "$T/style.css" --toc --toc-depth=2 --split-level=1
rm -rf "$T"
echo "epub ok"
