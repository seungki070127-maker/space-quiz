-- 게임 맵(시작 자리, 농장 12곳, 투명 벽)을 만듭니다: lune run tools/generate-map
-- 이후 Studio에서 맵을 직접 꾸몄다면 다시 실행하지 마세요(덮어씁니다). 땅과 바다는 island/에서 만듭니다.
local fs = require("@lune/fs")
local serde = require("@lune/serde")
local IslandShape = require("../island/IslandShape")

local PLOTS, GAP = 12, 54 -- 농장 수, 해안에서 농장 가운데까지의 거리
local BASE_Y = IslandShape.PadHeight + 0.2
local WOOD = { 140, 95, 60 }

local function part(name: string, size: { number }, cframe: { number }, color: { number }, material: string?, extra: { [string]: any }?)
	local properties: { [string]: any } = {
		Anchored = true,
		Size = size,
		CFrame = cframe,
		Color = { color[1] / 255, color[2] / 255, color[3] / 255 },
		Material = material or "SmoothPlastic",
		TopSurface = "Smooth",
		BottomSurface = "Smooth",
	}
	for key, value in extra or {} do
		properties[key] = value
	end
	return { name = name, className = if name == "SpawnLocation" then name else "Part", properties = properties }
end
local function at(x: number, y: number, z: number): { number }
	return { x, y, z, 1, 0, 0, 0, 1, 0, 0, 0, 1 }
end

-- 해안에서 GAP만큼 떨어져 섬을 도는 길을 촘촘히 구한 뒤 똑같은 간격으로 나눕니다.
local path, total = {}, 0
for i = 0, 1440 do
	local angle = i / 1440 * math.pi * 2
	local low, high = 0, 250
	for _ = 1, 40 do
		local middle = (low + high) / 2
		if IslandShape.shoreDistance(math.cos(angle) * middle, math.sin(angle) * middle) > -GAP then
			low = middle
		else
			high = middle
		end
	end
	local x, z = math.cos(angle) * low, math.sin(angle) * low
	local last = path[#path]
	if last then
		total += math.sqrt((x - last.x) ^ 2 + (z - last.z) ^ 2)
	end
	table.insert(path, { x = x, z = z, length = total })
end

local plots = {}
local index = 1
for i = 1, PLOTS do
	while path[index].length < (i - 0.5) / PLOTS * total do
		index += 1
	end
	local x, z = path[index].x, path[index].z
	-- 울타리가 없는 앞쪽(+Z)이 가장 가까운 해안을 봅니다.
	local gx = IslandShape.shoreDistance(x + 0.5, z) - IslandShape.shoreDistance(x - 0.5, z)
	local gz = IslandShape.shoreDistance(x, z + 0.5) - IslandShape.shoreDistance(x, z - 0.5)
	local yaw = math.atan2(gx, gz)
	local c, s = math.cos(yaw), math.sin(yaw)
	local function place(lx: number, ly: number, lz: number): { number }
		return { x + c * lx + s * lz, BASE_Y + ly, z - s * lx + c * lz, c, 0, s, 0, 1, 0, -s, 0, c }
	end
	table.insert(plots, {
		name = string.format("Plot%02d", i),
		className = "Model",
		children = {
			part("Base", { 32, 0.4, 26 }, place(0, 0, 0), { 190, 150, 100 }, "Ground"),
			part("Sign", { 14, 4, 0.6 }, place(0, 7, -13), { 250, 240, 215 }),
			part("SignPost", { 0.8, 6, 0.8 }, place(0, 3, -13.5), WOOD, "Wood"),
			part("FenceBack", { 32, 3, 0.6 }, place(0, 1.5, -13), WOOD, "Wood"),
			part("FenceLeft", { 0.6, 3, 26 }, place(-16, 1.5, 0), WOOD, "Wood"),
			part("FenceRight", { 0.6, 3, 26 }, place(16, 1.5, 0), WOOD, "Wood"),
		},
	})
end

local function wall(size: { number }, x: number, z: number)
	return part("Wall", size, at(x, 30, z), { 255, 255, 255 }, nil, { Transparency = 1 })
end
local children = {
	-- 보이지 않는 시작 자리. 섬 한가운데 땅 바로 위입니다.
	part("SpawnLocation", { 12, 1, 12 }, at(0, IslandShape.walkHeight(0, 0) :: number + 1.5, 0), { 235, 225, 195 }, nil, {
		Neutral = true,
		Duration = 0,
		Transparency = 1,
		CanCollide = false,
	}),
	{ name = "Plots", className = "Folder", children = plots },
	-- 바다 끝으로 나가지 못하게 막는 투명 벽
	{
		name = "Walls",
		className = "Folder",
		children = { wall({ 500, 100, 2 }, 0, -250), wall({ 500, 100, 2 }, 0, 250), wall({ 2, 100, 500 }, -250, 0), wall({ 2, 100, 500 }, 250, 0) },
	},
}
fs.writeFile("src/map/Map.model.json", serde.encode("json", { className = "Folder", children = children }, true) .. "\n")
print(`농장 {#plots}곳, 둘레 간격 {math.floor(total / PLOTS)}스터드`)
