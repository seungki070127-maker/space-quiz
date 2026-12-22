// 맵 원본을 만듭니다: node tools/generate-map.mjs
// 이후 Studio에서 맵을 직접 꾸몄다면 다시 실행하지 마세요(덮어씁니다).
import { writeFileSync } from "node:fs";

const rgb = (r, g, b) => [r / 255, g / 255, b / 255];
const part = (name, size, pos, color, extra = {}) => ({
  name,
  className: extra.className ?? "Part",
  properties: {
    Anchored: true,
    Size: size,
    CFrame: [...pos, 1, 0, 0, 0, 1, 0, 0, 0, 1],
    Color: rgb(...color),
    Material: extra.material ?? "SmoothPlastic",
    TopSurface: "Smooth",
    BottomSurface: "Smooth",
    ...extra.properties,
  },
});
const folder = (name, children) => ({ name, className: "Folder", children });

const WOOD = [140, 95, 60];
const children = [
  part("Ground", [400, 4, 400], [0, -2.2, 0], [95, 150, 75], { material: "Grass" }),
  // 토끼가 돌아다니는 범위는 Field의 위치와 크기로 정해집니다.
  part("Field", [240, 0.4, 240], [0, -0.2, 0], [120, 190, 90], { material: "Grass" }),
  part("SpawnLocation", [16, 0.4, 16], [0, 0.2, 0], [235, 225, 195], {
    className: "SpawnLocation",
    properties: { Neutral: true, Duration: 0 },
  }),
];

// 농장 12곳: 들판의 위아래에 6곳씩
const plots = [];
for (let i = 0; i < 12; i++) {
  const x = -100 + (i % 6) * 40;
  const side = i < 6 ? -1 : 1;
  const z = side * 150;
  const fence = [
    part("FenceBack", [32, 3, 0.6], [x, 1.5, z + side * 13], WOOD, { material: "Wood" }),
    part("FenceLeft", [0.6, 3, 26], [x - 16, 1.5, z], WOOD, { material: "Wood" }),
    part("FenceRight", [0.6, 3, 26], [x + 16, 1.5, z], WOOD, { material: "Wood" }),
  ];
  plots.push({
    name: `Plot${String(i + 1).padStart(2, "0")}`,
    className: "Model",
    children: [
      part("Base", [32, 0.4, 26], [x, 0, z], [190, 150, 100], { material: "Ground" }),
      part("Sign", [14, 4, 0.6], [x, 7, z + side * 13], [250, 240, 215]),
      part("SignPost", [0.8, 6, 0.8], [x, 3, z + side * 13.5], WOOD, { material: "Wood" }),
      ...fence,
    ],
  });
}
children.push(folder("Plots", plots));

// 가장자리 나무
const trees = [];
for (let i = 0; i < 14; i++) {
  const x = i % 2 ? 160 : -160;
  const z = -168 + Math.floor(i / 2) * 56;
  trees.push(
    part("Trunk", [3, 12, 3], [x, 6, z], [110, 75, 45], { material: "Wood" }),
    part("Leaves", [14, 14, 14], [x, 17, z], [70, 140, 65], {
      material: "Grass",
      properties: { Shape: "Ball" },
    }),
  );
}
children.push(folder("Trees", trees));

// 맵 밖으로 떨어지지 않게 막는 투명 벽
const wall = (size, pos) => part("Wall", size, pos, [255, 255, 255], { properties: { Transparency: 1 } });
children.push(folder("Walls", [
  wall([400, 80, 2], [0, 40, -200]), wall([400, 80, 2], [0, 40, 200]),
  wall([2, 80, 400], [-200, 40, 0]), wall([2, 80, 400], [200, 40, 0]),
]));

writeFileSync(
  new URL("../src/map/Map.model.json", import.meta.url),
  JSON.stringify({ className: "Folder", children }, null, 1) + "\n",
);
