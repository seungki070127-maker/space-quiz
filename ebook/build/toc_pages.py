"""PDF에서 각 제목이 처음 나오는 쪽을 찾아 화면에 찍힌 쪽 번호(프롤로그=1)로 저장."""
import glob, json, os, re, subprocess, sys
pdf, out = sys.argv[1], sys.argv[2]
src = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "src")
heads = []
for f in sorted(glob.glob(os.path.join(src, "*.md"))):
    for line in open(f, encoding="utf-8"):
        if line.startswith("#") and not line.startswith("###"):
            heads.append(line.lstrip("#").strip())
n = int(re.search(r"Pages:\s+(\d+)", subprocess.run(["pdfinfo", pdf], capture_output=True, text=True).stdout).group(1))
pages = [subprocess.run(["pdftotext", "-f", str(i), "-l", str(i), "-layout", pdf, "-"], capture_output=True, text=True).stdout for i in range(1, n + 1)]
norm = lambda s: re.sub(r"\s+", "", s)
# 목차 쪽 이후부터 검색
start = next(i for i, t in enumerate(pages) if "차례" in t) + 1
while norm(heads[-1])[:10] in norm(pages[start]) and "....." in pages[start]:
    start += 1
result, offset = {}, None
for h in heads:
    key = norm(re.sub(r"^\d장\s*", "", h))[:14]
    for i in range(start, n):
        if "....." not in pages[i] and any(norm(l).startswith(key) for l in pages[i].splitlines() if norm(l)):
            if offset is None:
                offset = i  # 프롤로그 = 1쪽
            result[h] = i - offset + 1
            break
    else:
        result[h] = "??"
ref = result.get("참고문헌")
body_pages = (ref - result[heads[1]]) if isinstance(ref, int) else None
json.dump(result, open(out, "w"), ensure_ascii=False, indent=1)
print(f"PDF 전체 {n}쪽, 프롤로그 시작 PDF {offset+1}쪽")
print("본문(1장~5장) 쪽수:", body_pages)
for h in heads: print(f"  {result[h]:>3}  {h}")
