"""전자책 표지 이미지(1600x2560) 생성."""
import math
import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H = 1600, 2560
FONT_DIR = "/usr/share/fonts/truetype/nanum/"
out = sys.argv[1]

img = Image.new("RGB", (W, H))
px = img.load()
# 세로 그라데이션: 깊은 남색 -> 짙은 청록
top, bottom = (24, 33, 58), (18, 74, 82)
for y in range(H):
    t = y / (H - 1)
    c = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
    for x in range(W):
        px[x, y] = c

# 은은한 빛 번짐
glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
gd = ImageDraw.Draw(glow)
gd.ellipse((380, 1080, 1420, 2120), fill=(255, 170, 120, 70))
glow = glow.filter(ImageFilter.GaussianBlur(160))
img = Image.alpha_composite(img.convert("RGBA"), glow)

layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
d = ImageDraw.Draw(layer)

# AI를 뜻하는 점 격자 원 (왼쪽)
cx1, cy1, r1 = 640, 1560, 360
for gx in range(cx1 - r1, cx1 + r1 + 1, 40):
    for gy in range(cy1 - r1, cy1 + r1 + 1, 40):
        dist = math.hypot(gx - cx1, gy - cy1)
        if dist <= r1:
            a = int(200 * (1 - dist / r1 * 0.6))
            d.ellipse((gx - 5, gy - 5, gx + 5, gy + 5), fill=(150, 220, 230, a))
d.ellipse((cx1 - r1, cy1 - r1, cx1 + r1, cy1 + r1), outline=(150, 220, 230, 200), width=4)

# 사람(돌봄)을 뜻하는 따뜻한 원 (오른쪽)
cx2, cy2, r2 = 960, 1560, 360
d.ellipse((cx2 - r2, cy2 - r2, cx2 + r2, cy2 + r2), fill=(244, 150, 110, 150))
# 겹치는 부분 강조
inter = Image.new("L", (W, H), 0)
ImageDraw.Draw(inter).ellipse((cx1 - r1, cy1 - r1, cx1 + r1, cy1 + r1), fill=255)
mask2 = Image.new("L", (W, H), 0)
ImageDraw.Draw(mask2).ellipse((cx2 - r2, cy2 - r2, cx2 + r2, cy2 + r2), fill=255)
from PIL import ImageChops
both = ImageChops.multiply(inter, mask2)
warm = Image.new("RGBA", (W, H), (255, 214, 170, 170))
layer.paste(warm, (0, 0), both)

img = Image.alpha_composite(img, layer)
d = ImageDraw.Draw(img)

def font(name, size):
    return ImageFont.truetype(FONT_DIR + name, size)

def center(text, y, f, fill):
    w = d.textlength(text, font=f)
    d.text(((W - w) / 2, y), text, font=f, fill=fill)

white = (250, 247, 240)
soft = (214, 228, 226)
accent = (255, 190, 150)

center("AI 시대,", 300, font("NanumSquareB.ttf", 150), white)
center("사회복지사는", 480, font("NanumSquareB.ttf", 150), white)
center("대체될 수 있을까?", 660, font("NanumSquareB.ttf", 150), white)
d.line(((W / 2 - 90), 900, (W / 2 + 90), 900), fill=accent, width=6)
center("인간만이 행할 수 있는", 950, font("NanumMyeongjo.ttf", 64), soft)
center("돌봄과 공감의 가치", 1035, font("NanumMyeongjo.ttf", 64), soft)

center("신재인 지음", 2260, font("NanumSquareR.ttf", 68), white)

img.convert("RGB").save(out, quality=92)
print("saved", out)
