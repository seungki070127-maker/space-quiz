"""작가가 준 표지(assets/cover_original.png)의 부제 문구를 책 부제로 바꿔 out/cover.jpg로 저장."""
import os
from PIL import Image, ImageDraw, ImageFont
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
im = Image.open(os.path.join(ROOT, "assets", "cover_original.png")).convert("RGB")
a = np.asarray(im).astype(float)

# 기존 부제 영역: 위아래 배경색으로 세로 보간해 지운다
y0, y1, x0, x1 = 806, 896, 440, 1290
top, bot = a[y0 - 1, x0:x1], a[y1 + 1, x0:x1]
for y in range(y0, y1 + 1):
    t = (y - y0) / (y1 - y0)
    a[y, x0:x1] = top * (1 - t) + bot * t
im = Image.fromarray(a.clip(0, 255).astype("uint8"))

# 새 부제
text = "인간만이 행할 수 있는 돌봄과 공감의 가치"
d = ImageDraw.Draw(im)
f = ImageFont.truetype("/usr/share/fonts/truetype/nanum/NanumSquareB.ttf", 54)
w = d.textlength(text, font=f)
cx = 864
box = d.textbbox((0, 0), text, font=f)
y = 851 - (box[1] + box[3]) / 2
d.text((cx - w / 2, y), text, font=f, fill=(92, 62, 47), stroke_width=1, stroke_fill=(92, 62, 47))
im.save(os.path.join(ROOT, "out", "cover.jpg"), quality=93)
print("width", w)
