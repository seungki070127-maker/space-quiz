"""영상 속 사람을 RTMDet + RTMPose(Halpe26)로 찾아 관절 위치를 CSV로 저장해요.
사용: python3 -I pose_csv.py <입력 영상> <출력 폴더> [--video]
  --video : 뼈대만 그린 영상(pose_only.mp4)과 원본 위에 그린 영상(pose_overlay.mp4)도 만들어요.
  --crop=w:h:x:y : 자를 범위를 직접 정해요.
  결과 CSV에는 관절 26개(0~25)와 무게중심(26번, 뎀스터 몸 부위 비율)이 들어가요. 뼈대 영상에는 빨간 큰 점으로 그려요.
  기본: 처음에 옆을 보고 서 있는 사람 중 가장 가까운(화면에서 가장 큰) 사람을 골라 그 사람만 따라가요 (--pick=x,y 로 직접, --detect 예전 방식).
화면 녹화의 검은 테두리와 움직이지 않는 글자·버튼(인스타그램 화면 등)은 자동으로 잘라내요. 모델은 ../rtm 의 base64 파일에서 풀어 캐시에 둬요.
착지 시험 페이지(longjump/index.html)와 같은 전처리·후처리·사람 고르기를 써요."""
import sys, csv, os, subprocess, json, base64, re
import numpy as np, cv2, onnxruntime as ort

args = [a for a in sys.argv[1:] if not a.startswith("--")]
src, out = args[0], args[1]
MAKE_VIDEO = "--video" in sys.argv
# --predict: 움직이는 방향을 예측해서 가장 가까운 사람을 고름 (뛰는 사람이 흐려질 때 옆에 서 있는 사람으로 넘어가지 않게)
PREDICT = "--predict" in sys.argv
# 기본(2026-12-14 사용자 요청): 처음에 화면의 사람을 모두 잡아 보고 "옆을 보고 서 있는 사람" 중 가장 가까운 사람을 골라 그 사람만 따라감
#   --follow 가 기본으로 켜짐. 예전 방식(매 프레임 사람 찾기, 가장 큰 사람)은 --detect, 옆모습 고르기만 끄려면 --no-side
# --follow: 처음 한 번만 사람을 찾고, 그 뒤로는 앞 프레임 관절로 만든 영역(움직임 예측 포함)에서 관절을 찾음
#           (검은 옷·번짐으로 사람 찾기 모델이 공중에서 놓칠 때)
FOLLOW = "--detect" not in sys.argv
SIDE = "--no-side" not in sys.argv
# 움직임 확인(기본, 2026-12-14 사용자 요청): 사람이 움직이는 동안에는 화면에서 실제로 움직이는 픽셀 위에 있고
#   지금까지 가던 방향으로 예측한 자리에 가까운 뼈대만 고름 → 벽 그림·서 있는 구경꾼으로 넘어가지 않게. 끄려면 --no-motion
MOTION = "--no-motion" not in sys.argv
# --pick=x,y: 처음에 이 화면 위치(자른 뒤 좌표)에 가장 가까운 사람을 고름 (벽 그림·관중을 먼저 잡을 때)
PICK = next((tuple(map(float, a.split("=", 1)[1].split(","))) for a in sys.argv if a.startswith("--pick=")), None)
prev_kp = None
CROP = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--crop=")), None)   # 직접 자르기 w:h:x:y
os.makedirs(out, exist_ok=True)

def models():
    rtm = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "rtm")
    cache = os.path.join(os.environ.get("XDG_CACHE_HOME", os.path.expanduser("~/.cache")), "longjump-rtm")
    os.makedirs(cache, exist_ok=True)
    det_p, pose_p = os.path.join(cache, "det.onnx"), os.path.join(cache, "pose.onnx")
    if not os.path.exists(det_p):
        open(det_p, "wb").write(base64.b64decode(open(os.path.join(rtm, "det.b64.txt")).read().strip()))
    if not os.path.exists(pose_p):
        txt = "".join(open(os.path.join(rtm, f"pose.part{i}.b64.txt")).read().strip() for i in (1, 2, 3))
        open(pose_p, "wb").write(base64.b64decode(txt))
    return det_p, pose_p
det_p, pose_p = models()
det = ort.InferenceSession(det_p, providers=["CPUExecutionProvider"])
pose = ort.InferenceSession(pose_p, providers=["CPUExecutionProvider"])

DET, PW, PH, KPT_MIN = 320, 192, 256, 0.3
NAMES = ["코", "왼눈", "오른눈", "왼귀", "오른귀", "왼어깨", "오른어깨", "왼팔꿈치", "오른팔꿈치",
         "왼손목", "오른손목", "왼엉덩이", "오른엉덩이", "왼무릎", "오른무릎", "왼발목", "오른발목",
         "머리꼭대기", "목", "골반가운데", "왼엄지발가락", "오른엄지발가락", "왼새끼발가락", "오른새끼발가락",
         "왼뒤꿈치", "오른뒤꿈치"]
# (a, b, 쪽) 쪽: L 왼쪽, R 오른쪽, C 가운데
LINKS = [(17, 18, "C"), (18, 19, "C"), (0, 18, "C"), (0, 1, "L"), (0, 2, "R"), (1, 3, "L"), (2, 4, "R"),
         (18, 5, "L"), (18, 6, "R"), (5, 7, "L"), (7, 9, "L"), (6, 8, "R"), (8, 10, "R"),
         (19, 11, "L"), (19, 12, "R"), (11, 13, "L"), (13, 15, "L"), (12, 14, "R"), (14, 16, "R"),
         (15, 24, "L"), (15, 20, "L"), (15, 22, "L"), (20, 22, "L"), (24, 20, "L"),
         (16, 25, "R"), (16, 21, "R"), (16, 23, "R"), (21, 23, "R"), (25, 21, "R")]
COL = {"L": (51, 122, 255), "R": (255, 200, 60), "C": (235, 235, 235)}   # BGR: 왼쪽 주황, 오른쪽 하늘색, 가운데 흰색

def detect_people(img):
    h, w = img.shape[:2]
    r = min(DET / w, DET / h)
    canvas = np.full((DET, DET, 3), 114, np.uint8)
    canvas[:round(h * r), :round(w * r)] = cv2.resize(img, (round(w * r), round(h * r)), interpolation=cv2.INTER_LINEAR)
    x = (canvas.astype(np.float32) - [103.53, 116.28, 123.675]) / [57.375, 57.12, 58.395]   # BGR 순서
    d = det.run(None, {"input": x.transpose(2, 0, 1)[None].astype(np.float32)})[0][0]
    return [dict(x1=a / r, y1=b / r, x2=c / r, y2=e / r, score=s) for a, b, c, e, s in d if s >= 0.3]

def crop_box(b):
    cx, cy = (b["x1"] + b["x2"]) / 2, (b["y1"] + b["y2"]) / 2
    sw, sh = (b["x2"] - b["x1"]) * 1.25, (b["y2"] - b["y1"]) * 1.25
    if sw > sh * (PW / PH): sh = sw / (PW / PH)
    else: sw = sh * (PW / PH)
    return cx, cy, PW / sw

def argmax_sub(a):
    m = int(a.argmax()); x = float(m); v = float(a[m])
    if 0 < m < len(a) - 1:
        l, c, r = a[m - 1], a[m], a[m + 1]; den = l - 2 * c + r
        if den < 0: x += max(-0.5, min(0.5, 0.5 * (l - r) / den))
    return x, v

def run_pose(img, c):
    cx, cy, k = c
    M = np.array([[k, 0, PW / 2 - k * cx], [0, k, PH / 2 - k * cy]], np.float32)
    crop = cv2.warpAffine(img, M, (PW, PH), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0))
    x = (crop[:, :, ::-1].astype(np.float32) - [123.675, 116.28, 103.53]) / [58.395, 57.12, 57.375]   # RGB 순서
    sx, sy = pose.run(None, {"input": x.transpose(2, 0, 1)[None].astype(np.float32)})
    kp = []
    for j in range(sx.shape[1]):
        ax, vx = argmax_sub(sx[0, j]); ay, vy = argmax_sub(sy[0, j])
        kp.append(((ax / 2 - PW / 2) / k + cx, (ay / 2 - PH / 2) / k + cy, (vx + vy) / 2))
    return kp

def box_from_kpts(kp):
    ok = [p for p in kp if p[2] >= KPT_MIN]
    if len(ok) < 10 or sum(p[2] for p in ok) / len(ok) < 0.4: return None
    xs, ys = [p[0] for p in ok], [p[1] for p in ok]
    x1, x2, y1, y2 = min(xs), max(xs), min(ys), max(ys)
    mx, my = (x2 - x1) * 0.05, (y2 - y1) * 0.05
    return dict(x1=x1 - mx, y1=y1 - my, x2=x2 + mx, y2=y2 + my)

track, stale, ref_area = None, 0, 0   # 착지 시험 페이지(longjump/index.html)와 같은 사람 고르기
STALE_MAX = 2
area = lambda q: (q["x2"] - q["x1"]) * (q["y2"] - q["y1"])
def iou(a, b):
    ix = max(0, min(a["x2"], b["x2"]) - max(a["x1"], b["x1"])); iy = max(0, min(a["y2"], b["y2"]) - max(a["y1"], b["y1"]))
    u = area(a) + area(b) - ix * iy
    return ix * iy / u if u > 0 else 0
last_seen = None
vel = (0.0, 0.0)

def _ang(a, b, c):
    v1, v2 = np.subtract(a[:2], b[:2]), np.subtract(c[:2], b[:2])
    n = np.linalg.norm(v1) * np.linalg.norm(v2)
    return float(np.degrees(np.arccos(np.clip(np.dot(v1, v2) / n, -1, 1)))) if n > 0 else 0.0
def side_stand_score(kp):
    """옆을 보고 서 있는 사람이면 카메라와 가까운 정도(키 px), 아니면 None.
    서 있음: 몸통(목→골반)이 세로에서 30° 안, 보이는 쪽 무릎 150° 이상, 발목이 엉덩이 아래
    옆모습: 양 어깨·양 엉덩이의 가로 간격이 몸통 길이에 비해 좁음 (정면이면 넓음)
    가까움: 화면에서 키(머리 꼭대기 → 발목)가 가장 큰 사람 = 카메라와 가장 가까운 사람 (2026-12-14 사용자 요청)
            → 옆으로 선 사람들 중 가장 가까운 사람만 고름 (거울에 비친 모습·멀리 선 관중 제외)"""
    ok = lambda j: kp[j][2] >= KPT_MIN
    if not all(ok(j) for j in (5, 6, 11, 12, 18, 19)): return None
    torso = float(np.hypot(kp[18][0] - kp[19][0], kp[18][1] - kp[19][1]))
    if torso < 1 or kp[19][1] <= kp[18][1] or abs(kp[18][0] - kp[19][0]) / torso > 0.5: return None
    legs = [(h, k, a) for h, k, a in ((11, 13, 15), (12, 14, 16)) if ok(h) and ok(k) and ok(a)]
    if not legs or max(_ang(kp[h], kp[k], kp[a]) for h, k, a in legs) < 150: return None
    if not any(kp[a][1] > kp[h][1] + torso * 0.5 for h, k, a in legs): return None
    sep = (abs(kp[5][0] - kp[6][0]) + abs(kp[11][0] - kp[12][0])) / 2 / torso
    if sep > 0.45: return None
    top = min(kp[j][1] for j in (0, 17, 18) if ok(j))
    return max(kp[a][1] for h, k, a in legs) - top
locked = not SIDE
pick_info = None
PICK_WAIT = 90   # 이 프레임 수 안에 옆으로 선 사람이 없으면 예전 방식(가장 큰 사람)으로
def pick_side(img, n):
    """사람 찾기 모델의 후보마다 관절을 잡아 보고 옆으로 서 있는 사람을 고름"""
    global locked, track, last_seen, ref_area, prev_kp, pick_info
    h, w = img.shape[:2]
    boxes = detect_people(img)
    if not boxes: return None
    big = max(area(b) for b in boxes)
    best = None
    for b in boxes:
        if area(b) < 0.1 * big: continue
        kp = run_pose(img, crop_box(b))
        kp = [(x, y, s if 0 <= x <= w and 0 <= y <= h else 0.0) for x, y, s in kp]
        sc = side_stand_score(kp)
        if sc is not None and (best is None or sc > best[0]): best = (sc, b, kp)
    if best is None:
        if n < PICK_WAIT: return None
        b = max(boxes, key=area); kp = run_pose(img, crop_box(b))
        kp = [(x, y, s if 0 <= x <= w and 0 <= y <= h else 0.0) for x, y, s in kp]
        pick_info = {"frame": n, "how": "옆으로 선 사람을 못 찾아 가장 큰 사람", "people": len(boxes)}
    else:
        _, b, kp = best
        pick_info = {"frame": n, "how": "가장 가까운, 옆으로 서 있는 사람", "people": len(boxes), "height_px": round(best[0]),
                     "box": [round(b["x1"]), round(b["y1"]), round(b["x2"]), round(b["y2"])]}
    locked = True; track = b; last_seen = b; ref_area = area(b)
    accept(n, kp)
    if box_from_kpts(kp) is not None: prev_kp = kp
    return kp

cur_gray = prev_gray = None
hip_hist = []          # (프레임, 엉덩이 가운데)
motion_log = []        # 움직임 확인으로 뼈대를 바꾼 프레임
lost_log = []          # 움직이는 사람을 못 찾아 비워 둔 프레임
lost_run = 0           # 연속으로 놓친 프레임 수
last_side = None
def hip_c(kp):
    if kp[11][2] >= KPT_MIN and kp[12][2] >= KPT_MIN: return np.array([(kp[11][0] + kp[12][0]) / 2, (kp[11][1] + kp[12][1]) / 2])
    if kp[19][2] >= KPT_MIN: return np.array(kp[19][:2])
    return None
MOVING_J = (5, 6, 7, 8, 11, 12, 13, 14, 15, 16, 18, 19)
def motion_score(kp, M):
    h, w = M.shape
    v = [M[min(h - 1, max(0, int(p[1]))), min(w - 1, max(0, int(p[0])))] for j, p in enumerate(kp) if j in MOVING_J and p[2] >= KPT_MIN]
    return float(np.mean(v)) if len(v) >= 5 else 0.0
def motion_mask():
    """카메라 흔들림·따라감을 빼고 실제로 움직인 픽셀 (앞 프레임을 화면 전체 이동만큼 옮겨 맞춘 뒤 차이)"""
    (dx, dy), _ = cv2.phaseCorrelate(prev_gray.astype(np.float32), cur_gray.astype(np.float32))
    h, w = cur_gray.shape
    al = cv2.warpAffine(prev_gray, np.float32([[1, 0, dx], [0, 1, dy]]), (w, h), borderMode=cv2.BORDER_REPLICATE)
    d = (cv2.absdiff(cur_gray, al) > 25).astype(np.uint8)
    d = cv2.morphologyEx(d, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    return (cv2.dilate(d, np.ones((9, 9), np.uint8)) > 0).astype(np.float32)
def pose_at(img, box):
    h, w = img.shape[:2]
    kp = run_pose(img, crop_box(box))
    return [(x, y, s if 0 <= x <= w and 0 <= y <= h else 0.0) for x, y, s in kp]
TORSO = None           # 서 있을 때 몸통(목–골반) 길이
pstate = None          # 예측 상태 [자리, 속도] (제대로 잡은 프레임으로만 갱신)
jump_u = None          # 마지막으로 움직이던 방향
jumped = False         # 빠르게 움직인 적이 있음(뛰었음)
ghost = None           # 놓친 동안의 예측 자리 (자리, 프레임)
far = None             # 뛴 뒤 지금까지 간 가장 먼 자리 (뛰는 수평 방향 성분)
jump_x = None          # 뛰기 시작할 때의 수평 방향 (왼쪽 또는 오른쪽)
def torso_len(kp):
    if kp[18][2] >= KPT_MIN and kp[19][2] >= KPT_MIN: return float(np.hypot(kp[18][0] - kp[19][0], kp[18][1] - kp[19][1]))
    return None
def accept(n, kp):
    """제대로 잡은 뼈대로 예측 상태 갱신"""
    global pstate, TORSO
    c = hip_c(kp)
    if c is None: return
    if TORSO is None: TORSO = torso_len(kp)
    if pstate is None or pstate[2] is None: pstate = [c, np.zeros(2), n]; return
    v = (c - pstate[0]) / max(1, n - pstate[2])
    pstate = [c, 0.5 * pstate[1] + 0.5 * v, n]
def upright(k, T):
    """상체가 세로(15° 안)이고 한쪽 다리라도 곧게(무릎 160° 이상, 발목이 엉덩이보다 몸통 0.8배 넘게 아래) 서 있음"""
    ok_ = lambda j: k[j][2] >= KPT_MIN
    if not (ok_(18) and ok_(19)): return False
    dx, dy = k[19][0] - k[18][0], k[19][1] - k[18][1]
    if dy <= 0 or abs(dx) / dy > 0.27: return False         # 상체가 세로(15° 안)
    legs = [(h, kn, a) for h, kn, a in ((11, 13, 15), (12, 14, 16)) if ok_(h) and ok_(kn) and ok_(a)]
    return any(_ang(k[h], k[kn], k[a]) >= 160 and k[a][1] - k[h][1] > 0.8 * T for h, kn, a in legs)   # 한쪽 다리라도 곧게 서 있음
def choose_moving(img, n, kp, side):
    """한 방향으로 쭉 이동하는 사람(제멀을 뛰는 사람)만 고름.
    움직이는 동안 후보(지금 뼈대, 예측 자리, 사람 찾기 상자) 중 ① 실제로 움직이는 픽셀 위에 있고
    ② 가던 방향·속도로 예측한 자리보다 몸통 길이의 0.8배 넘게 뒤처지지 않고 ③ 옆·위아래로 1배 안인 것만 씀.
    없으면 비워 두고(None) 예측 속도를 줄여 가며 다시 찾음"""
    if not MOTION or TORSO is None or pstate is None: return kp
    c0, v, n0 = pstate
    T = TORSO
    global jump_u, jumped, ghost, far
    speed = float(np.linalg.norm(v))
    global jump_x
    if abs(v[0]) > 0.15 * T and not jumped:                  # 앞으로 빠르게 나가기 시작 = 뜀 (가장 먼 자리는 여기서부터, 방향은 이때의 수평 방향)
        jumped = True; far = None; jump_x = np.array([np.sign(v[0]), 0.0])
    if speed < 0.06 * T and not lost_run:
        if not jumped: return kp                             # 뛰기 전 거의 안 움직임(서 있기): 그대로
        # 뛴 뒤(착지): 마지막 자리에서 떨어진 곳에 똑바로 선 사람(뒤 구경꾼)은 아님 → 마지막 자리 근처 뼈대를 찾음
        near = lambda k: (lambda c: c is not None and np.linalg.norm(c - c0) < 0.6 * T)(hip_c(k))
        back = lambda k: (lambda c: c is None or (far is not None and float(c @ jump_x) < far - 0.8 * T))(hip_c(k))
        Ml = motion_mask() if (prev_gray is not None and cur_gray is not None) else None
        if Ml is not None and Ml.mean() < 0.002: Ml = None
        still = lambda k: Ml is not None and motion_score(k, Ml) < 0.15   # 전혀 안 움직임(벽 그림 등)
        if not back(kp) and not still(kp) and (near(kp) or not upright(kp, T)): return kp
        for k in [pose_at(img, {"x1": c0[0] - side, "x2": c0[0] + side, "y1": c0[1] - side, "y2": c0[1] + side})] + [pose_at(img, b) for b in detect_people(img) if np.linalg.norm(np.array([(b["x1"] + b["x2"]) / 2, (b["y1"] + b["y2"]) / 2]) - c0) < 3 * T]:
            if not upright(k, T) and not back(k) and not still(k): motion_log.append(n); return k
        return None
    if speed >= 0.06 * T: jump_u = v / speed
    if jump_u is None: return kp
    if lost_run and ghost is not None:                       # 놓친 동안: 줄어든 속도로 한 프레임씩 옮긴 예측 자리
        pred = ghost[0] + v * (n - ghost[1])
    else:
        pred = c0 + v * (n - n0)
    u = jump_u
    behind_far = lambda c: far is not None and float(c @ jump_x) < far - 0.8 * T   # 지금까지 간 가장 먼 자리보다 뒤 → 아님
    M = motion_mask() if (prev_gray is not None and cur_gray is not None) else None
    if M is not None and M.mean() < 0.002: M = None          # 판단 못 함(같은 프레임 반복 등)
    wide = 2.5 if lost_run else 1.0                          # 놓친 뒤 다시 찾을 때는 위아래로 넓게 (착지하며 낮아짐)
    def ok(k):
        c = hip_c(k)
        if c is None: return None
        if not jumped and not lost_run:                      # 뛰기 전(팔치기·웅크리기): 움직이는 픽셀 위 + 크게 튀지 않음만 확인
            if np.linalg.norm(pred - c) > 0.8 * T: return None
            if M is not None and motion_score(k, M) < 0.25: return None
            return float(np.linalg.norm(pred - c))
        if upright(k, T): return None                        # 뛰는 중에 똑바로 선 사람(구경꾼) → 아님
        if behind_far(c): return None
        d = pred - c
        lag = float(d @ u); lat = float(np.linalg.norm(d - lag * u))
        if lag > 0.8 * T or lat > wide * T or lag < -1.5 * T: return None
        if lost_run:
            if float((c - c0) @ u) < -0.3 * T: return None   # 다시 잡을 때는 마지막 자리보다 뒤쪽(그림·뒤 구경꾼)은 아님
        elif jumped and speed > 0.1 * T and float((c - c0) @ u) / max(1, n - n0) < 0.3 * speed: return None   # 앞으로 빠르게 가다 한 프레임에 갑자기 멈춤 → 아님 (뛴 뒤에만)
        if M is not None and motion_score(k, M) < 0.25: return None
        return float(np.hypot(lag, lat))
    best, bd = None, None
    s0 = ok(kp)
    if s0 is not None: best, bd = kp, s0
    if best is None or bd > 0.4 * T:
        cands = [pose_at(img, {"x1": pred[0] - side, "x2": pred[0] + side, "y1": pred[1] - side, "y2": pred[1] + side})]
        for b in detect_people(img):
            bc = np.array([(b["x1"] + b["x2"]) / 2, (b["y1"] + b["y2"]) / 2])
            if np.linalg.norm(bc - pred) < (4 if lost_run else 3) * T: cands.append(pose_at(img, b))
        if lost_run:                                         # 다시 잡을 때: 조건에 맞는 후보 중 가장 앞쪽(뛰는 방향)에 있는 사람
            ahead = lambda k: float((hip_c(k) - c0) @ (jump_x if jumped else u))
            pool = [k for k in [kp] + cands if ok(k) is not None]
            if pool:
                best = max(pool, key=ahead); bd = ok(best)
        else:
            for k in cands:
                sk = ok(k)
                if sk is not None and (bd is None or sk < bd - 0.1 * T): best, bd = k, sk
    if os.environ.get("MOTION_DEBUG"): print(f"[움직임] {n} 지금={s0} 고름={bd}", file=sys.stderr)
    if best is None and not jumped and not lost_run: return kp   # 뛰기 전에는 비우지 않고 그대로 따라감
    if best is None:
        ghost = (pred, n)                                    # 이번 프레임의 예측 자리
        pstate[1] = v * 0.75                                 # 착지하며 느려지는 것처럼 예측 속도를 줄임
        return None
    if best is not kp: motion_log.append(n)
    cb = hip_c(best)
    if jumped and cb is not None: far = max(far, float(cb @ jump_x)) if far is not None else float(cb @ jump_x)
    return best

def detect(img, n=0):
    global track, stale, ref_area, last_seen, vel, prev_kp
    if not locked and not PICK:
        kp = pick_side(img, n)
        return (kp, "고름") if kp else (None, "고르는 중")
    if FOLLOW and prev_kp is not None:
        global lost_run, last_side
        h, w = img.shape[:2]
        b = box_from_kpts(prev_kp)
        if b is None: b = track
        cx, cy = (b["x1"] + b["x2"]) / 2 + vel[0], (b["y1"] + b["y2"]) / 2 + vel[1]
        hw, hh = (b["x2"] - b["x1"]) * 0.6, (b["y2"] - b["y1"]) * 0.6
        side = max(hw, hh)   # 자세가 바뀌어도(서기 → 공중에서 눕기) 다 들어오게 정사각형에 가깝게
        if lost_run and pstate is not None and last_side:      # 놓친 동안은 가던 방향·속도로 예측한 자리에서 찾음
            pc = pstate[0] + pstate[1] * (n - pstate[2])
            cx, cy, side = pc[0], pc[1] - 0.15 * last_side, last_side
        box = {"x1": cx - side, "x2": cx + side, "y1": cy - side, "y2": cy + side}
        kp = run_pose(img, crop_box(box))
        kp = [(x, y, s if 0 <= x <= w and 0 <= y <= h else 0.0) for x, y, s in kp]
        kp = choose_moving(img, n, kp, side)
        if kp is None:
            lost_run += 1; lost_log.append(n)
            # 다시 찾을 때까지 비워 둠 (예전처럼 아무나 따라가지 않음)
            return None, "놓침"
        lost_run = 0; last_side = side
        accept(n, kp)
        nb = box_from_kpts(kp)
        if nb is not None:
            nv = ((nb["x1"] + nb["x2"]) / 2 - (b["x1"] + b["x2"]) / 2, (nb["y1"] + nb["y2"]) / 2 - (b["y1"] + b["y2"]) / 2)
            vel = (0.5 * vel[0] + 0.5 * nv[0], 0.5 * vel[1] + 0.5 * nv[1])
            prev_kp = kp; track = nb
        else:
            track = box
        return kp, "따라감"
    h, w = img.shape[:2]
    boxes = detect_people(img)
    if PICK and not ref_area and boxes:
        pc = lambda q: ((q["x1"] + q["x2"]) / 2 - PICK[0]) ** 2 + ((q["y1"] + q["y2"]) / 2 - PICK[1]) ** 2
        ref_area = area(min(boxes, key=pc))
        last_seen = min(boxes, key=pc)
    if not ref_area and boxes: ref_area = max(area(b) for b in boxes)
    cands = [b for b in boxes if area(b) >= 0.4 * ref_area]
    c = lambda q: ((q["x1"] + q["x2"]) / 2, (q["y1"] + q["y2"]) / 2)
    d = lambda a, b: ((c(a)[0] - c(b)[0]) ** 2 + (c(a)[1] - c(b)[1]) ** 2) ** 0.5
    near = lambda b, ref: d(b, ref) <= ((ref["x2"] - ref["x1"]) ** 2 + (ref["y2"] - ref["y1"]) ** 2) ** 0.5
    box = None
    if PREDICT and track is not None:
        pred = {"x1": track["x1"] + vel[0], "x2": track["x2"] + vel[0], "y1": track["y1"] + vel[1], "y2": track["y2"] + vel[1]}
        diag = ((pred["x2"] - pred["x1"]) ** 2 + (pred["y2"] - pred["y1"]) ** 2) ** 0.5
        pool = [b for b in cands if d(b, pred) <= 0.5 * diag]
        if pool: box = min(pool, key=lambda b: d(b, pred))
        if box is not None:
            nv = (c(box)[0] - c(track)[0], c(box)[1] - c(track)[1])
            vel = (0.5 * vel[0] + 0.5 * nv[0], 0.5 * vel[1] + 0.5 * nv[1])
        else:
            track = pred   # 못 찾으면 예측한 자리로 옮겨 둠
    elif track is not None:
        best = max(cands, key=lambda b: iou(b, track) * b["score"]) if cands else None
        if best is not None and iou(best, track) > 0: box = best
        else:
            close = [b for b in cands if near(b, track)]
            if close: box = min(close, key=lambda b: d(b, track))
    elif cands:
        pool = [b for b in cands if near(b, last_seen)] if last_seen else cands
        if pool: box = max(pool, key=area)
    if box is not None: stale = 0; last_seen = box
    else:
        stale += 1
        if stale > STALE_MAX: track = None
        box = track
    if box is None: return None, "없음"
    track = box
    kp = run_pose(img, crop_box(box))
    kp = [(x, y, s if 0 <= x <= w and 0 <= y <= h else 0.0) for x, y, s in kp]
    if FOLLOW and box_from_kpts(kp) is not None: prev_kp = kp
    return kp, "감지"

# 무게중심(26번 점, 2026-12-14): 몸 부위 12곳의 가운데 점을 부위 무게(뎀스터 비율)로 평균한 점.
#   takeoff_angle.mjs·start_com.mjs의 계산과 같음. 한쪽 부위가 안 보이면 반대쪽 같은 부위로, 무게 합이 0.8 미만이면 없음.
#   점수 = 계산에 쓴 부위 무게 합(0.8~1.0). 따라가기 계산에는 쓰지 않고 결과(CSV·뼈대 영상)에만 넣음.
COM_SEGS = [(17, 18, 0.5, 0.081), (18, 19, 0.5, 0.497), (5, 7, 0.436, 0.028), (6, 8, 0.436, 0.028), (7, 9, 0.682, 0.022), (8, 10, 0.682, 0.022),
            (11, 13, 0.433, 0.10), (12, 14, 0.433, 0.10), (13, 15, 0.433, 0.0465), (14, 16, 0.433, 0.0465), (24, 20, 0.5, 0.0145), (25, 21, 0.5, 0.0145)]
COM_MIRROR = {5: 6, 6: 5, 7: 8, 8: 7, 9: 10, 10: 9, 11: 12, 12: 11, 13: 14, 14: 13, 15: 16, 16: 15, 24: 25, 25: 24, 20: 21, 21: 20}
def com_point(kp):
    sx = sy = sw = 0.0
    for a, b, u, wt in COM_SEGS:
        if not (kp[a][2] >= KPT_MIN and kp[b][2] >= KPT_MIN):
            if a in COM_MIRROR and kp[COM_MIRROR[a]][2] >= KPT_MIN and kp[COM_MIRROR[b]][2] >= KPT_MIN: a, b = COM_MIRROR[a], COM_MIRROR[b]
            else: continue
        sx += (kp[a][0] + (kp[b][0] - kp[a][0]) * u) * wt; sy += (kp[a][1] + (kp[b][1] - kp[a][1]) * u) * wt; sw += wt
    return (sx / sw, sy / sw, round(min(sw, 1.0), 4)) if sw >= 0.8 else None

def draw(canvas, kp, w):
    t = max(2, round(w / 320)); rad = t + 2
    for a, b, side in LINKS:
        if kp[a][2] >= KPT_MIN and kp[b][2] >= KPT_MIN:
            cv2.line(canvas, (round(kp[a][0]), round(kp[a][1])), (round(kp[b][0]), round(kp[b][1])), COL[side], t, cv2.LINE_AA)
    for j, (x, y, s) in enumerate(kp):
        if s < KPT_MIN: continue
        side = "C" if j in (0, 17, 18, 19) else ("L" if NAMES[j].startswith("왼") else "R")
        cv2.circle(canvas, (round(x), round(y)), rad, COL[side], -1, cv2.LINE_AA)
        cv2.circle(canvas, (round(x), round(y)), rad, (20, 20, 20), 1, cv2.LINE_AA)
    c = com_point(kp)
    if c:                                                    # 무게중심: 빨간 큰 점 + 흰 테두리
        cv2.circle(canvas, (round(c[0]), round(c[1])), rad * 2 + 2, (44, 69, 200), -1, cv2.LINE_AA)
        cv2.circle(canvas, (round(c[0]), round(c[1])), rad * 2 + 2, (255, 255, 255), max(2, t // 2 + 1), cv2.LINE_AA)

# 검은 테두리 자동 자르기: 10프레임마다 보면서 테두리 밖 전체를 합친 범위
def auto_crop():
    """화면 녹화에서 영상이 실제로 움직이는 띠만 남겨요. 10프레임마다 흑백으로 읽어,
    행·열마다 프레임 사이 변화량(95번째 백분위)이 큰 가장 긴 연속 구간을 고르고 여백을 조금 둬요."""
    info = json.loads(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height",
                                      "-of", "json", src], capture_output=True, text=True).stdout)["streams"][0]
    png = subprocess.run(["ffmpeg", "-v", "error", "-i", src, "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"], capture_output=True).stdout
    h0, w0 = cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_GRAYSCALE).shape   # 회전 적용된 크기
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", src, "-vf", "select='not(mod(n\\,10))'", "-fps_mode", "passthrough",
                          "-f", "rawvideo", "-pix_fmt", "gray", "-"], capture_output=True).stdout
    a = np.frombuffer(raw, np.uint8)[: (len(raw) // (w0 * h0)) * w0 * h0].reshape(-1, h0, w0).astype(np.float32)
    if len(a) < 3: return None
    sd = a.std(0)
    def span(prof, n):
        best, cur = (0, 0), None   # 가장 긴 연속 구간 [시작, 끝)
        for i, v in enumerate(list(prof > 12) + [False]):
            if v and cur is None: cur = i
            if not v and cur is not None:
                if i - cur > best[1] - best[0]: best = (cur, i)
                cur = None
        if best[1] - best[0] < 0.2 * n: return 0, n
        m = round(0.01 * n)
        return max(0, best[0] - m), min(n, best[1] + m)
    y0, y1 = span(np.percentile(sd, 95, axis=1), h0)
    x0, x1 = span(np.percentile(sd[y0:y1], 95, axis=0), w0)
    if (x1 - x0) * (y1 - y0) > 0.7 * w0 * h0: return None   # 글자·버튼이 크게 차지할 때만 (보통 영상은 검은 테두리만)
    return f"{x1 - x0}:{y1 - y0}:{x0}:{y0}"
def black_border():
    cd = subprocess.run(["ffmpeg", "-v", "info", "-i", src, "-vf", "select='not(mod(n\\,10))',cropdetect=24:2:0", "-f", "null", "-"],
                        capture_output=True, text=True).stderr
    found = re.findall(r"crop=(\d+:\d+:\d+:\d+)", cd)
    return found[-1] if found else None
crop = CROP or auto_crop() or black_border()
crops = [crop] if crop else []
vf = ["-vf", "crop=" + crop] if crop else []

def first_frame():
    png = subprocess.run(["ffmpeg", "-v", "error", "-i", src, *vf, "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"],
                         capture_output=True).stdout
    return cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_COLOR)
H, W = first_frame().shape[:2]   # 회전·자르기가 적용된 실제 크기
if W % 2 or H % 2: vf = ["-vf", (vf[1] + "," if vf else "") + f"crop={W - W % 2}:{H - H % 2}:0:0"]; W -= W % 2; H -= H % 2

# 프레임 시각은 영상에 저장된 값을 그대로 씀 (가변 프레임 화면 녹화도 프레임을 늘리거나 빼지 않음)
pts = json.loads(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "frame=pts_time",
                                 "-of", "json", src], capture_output=True, text=True).stdout)["frames"]
times = [float(f["pts_time"]) for f in pts if "pts_time" in f]
fps = json.loads(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=r_frame_rate",
                                 "-of", "json", src], capture_output=True, text=True).stdout)["streams"][0]["r_frame_rate"]

dec = subprocess.Popen(["ffmpeg", "-v", "fatal", "-i", src, *vf, "-fps_mode", "passthrough", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"],
                       stdout=subprocess.PIPE)
def enc(path):
    return subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", fps, "-i", "-",
                             "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-movflags", "+faststart", path], stdin=subprocess.PIPE)
encs = (enc(os.path.join(out, "pose_only.mp4")), enc(os.path.join(out, "pose_overlay.mp4"))) if MAKE_VIDEO else None
rows, n, missing = [], 0, 0
while True:
    buf = dec.stdout.read(W * H * 3)
    if len(buf) < W * H * 3: break
    img = np.frombuffer(buf, np.uint8).reshape(H, W, 3).copy()
    cur_gray = cv2.GaussianBlur(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), (5, 5), 0)
    dup = prev_gray is not None and float(cv2.absdiff(cur_gray, prev_gray).mean()) < 0.6   # 화면 녹화에서 같은 프레임이 반복됨
    if dup: cur_gray = None
    kp, source = detect(img, n)
    if not dup: prev_gray = cur_gray
    t = times[n] if n < len(times) else (times[-1] if times else 0) + 1 / eval(fps)
    if kp:
        for j, (x, y, s) in enumerate(kp):
            rows.append([n, f"{t:.6f}", j, NAMES[j], f"{x:.2f}", f"{y:.2f}", f"{s:.4f}"])
        c = com_point(kp)
        if c: rows.append([n, f"{t:.6f}", 26, "무게중심", f"{c[0]:.2f}", f"{c[1]:.2f}", f"{c[2]:.4f}"])
    else:
        missing += 1
    if encs:
        black, over = np.zeros_like(img), (img * 0.55).astype(np.uint8)
        if kp: draw(black, kp, W); draw(over, kp, W)
        for c in (black, over):
            cv2.putText(c, f"#{n}  {t:.3f}s", (16, 36), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (200, 200, 200), 2, cv2.LINE_AA)
        encs[0].stdin.write(black.tobytes()); encs[1].stdin.write(over.tobytes())
    n += 1
if encs:
    for e in encs: e.stdin.close(); e.wait()
dec.wait()
with open(os.path.join(out, "keypoints.csv"), "w", newline="", encoding="utf-8-sig") as f:
    w = csv.writer(f); w.writerow(["frame", "time_s", "kpt", "name", "x_px", "y_px", "score"]); w.writerows(rows)
if lost_log: print(f"움직이는 사람을 못 찾아 비워 둔 프레임 {len(lost_log)}개: {lost_log[:20]}", file=sys.stderr)
if motion_log: print(f"움직임 확인으로 뼈대를 바꾼 프레임 {len(motion_log)}개: {motion_log[:20]}", file=sys.stderr)
if pick_info: print(f"사람 고르기: {pick_info['frame']}번 프레임, {pick_info['how']} (화면 속 {pick_info['people']}명)", file=sys.stderr)
json.dump({"frames": n, "missing": missing, "width": W, "height": H, "fps": fps, "crop": crops[-1] if crops else None, "pick": pick_info, "motion_switch": motion_log, "motion_lost": lost_log},
          open(os.path.join(out, "video.json"), "w"))
