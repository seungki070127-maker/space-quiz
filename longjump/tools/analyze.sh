#!/usr/bin/env bash
# 제자리멀리뛰기 영상 한 번에 분석: 포즈 변환 → 착지·발끝 이륙·다리 각도 유지 → 결과표와 경고
# 사용: longjump/tools/analyze.sh <영상> [출력 폴더] [--video] [--frames]
#   --video  : 뼈대 영상(pose_only.mp4, pose_overlay.mp4)도 만들어요.
#   --frames : 발끝 이륙·당기기 시작·착지 프레임 사진(key_*.png)을 만들어요. (--video 포함)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
video="$1"; shift
out="${1:-}"
if [[ -z "$out" || "$out" == --* ]]; then out="$(dirname "$video")/$(basename "${video%.*}")_분석"; else shift; fi
out="$(mkdir -p "$out" && cd "$out" && pwd)"
flags=("$@")
want_frames=0
for f in "${flags[@]}"; do [[ "$f" == "--frames" ]] && want_frames=1; done
pyflags=()
for f in "${flags[@]}"; do [[ "$f" == --crop=* || "$f" == "--predict" || "$f" == "--follow" || "$f" == "--detect" || "$f" == "--no-side" || "$f" == --pick=* ]] && pyflags+=("$f"); done
for f in "${flags[@]}"; do [[ "$f" == "--video" || "$f" == "--frames" ]] && pyflags+=(--video); done

python3 -I "$here/pose_csv.py" "$video" "$out" "${pyflags[@]}"
node "$here/report.mjs" "$out"

if [[ $want_frames == 1 ]]; then
  node -e '
    const s = require(process.argv[1] + "/summary.json").keyFrames;
    for (const [k, v] of Object.entries(s)) if (v !== null && v !== undefined) console.log(k + " " + v);
  ' "$out" | while read -r name idx; do
    ffmpeg -v error -y -i "$out/pose_overlay.mp4" -vf "select=eq(n\,$idx)" -frames:v 1 "$out/key_${name}.png"
  done
  echo "프레임 사진: $out/key_*.png"
fi
echo "출력 폴더: $out"
