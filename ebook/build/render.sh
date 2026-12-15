#!/bin/bash
# 워드 → PDF 변환, 목차 쪽수 계산 후 재조립
set -e
cd "$(dirname "$0")/.."
NAME="AI시대_사회복지사는_대체될_수_있을까"
python3 build/build_docx.py "out/$NAME.docx"
soffice --headless --convert-to pdf --outdir out "out/$NAME.docx" >/dev/null 2>&1
python3 build/toc_pages.py "out/$NAME.pdf" out/pages.json
python3 build/build_docx.py "out/$NAME.docx" out/pages.json
soffice --headless --convert-to pdf --outdir out "out/$NAME.docx" >/dev/null 2>&1
python3 build/toc_pages.py "out/$NAME.pdf" out/pages_check.json
