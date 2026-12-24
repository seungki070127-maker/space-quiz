-- 게임 맵(시작 자리, 투명 벽)을 만듭니다: lune run tools/generate-map
-- 이후 Studio에서 맵을 직접 꾸몄다면 다시 실행하지 마세요(덮어씁니다). 땅과 바다는 island/에서 만듭니다.
local fs = require("@lune/fs")
local serde = require("@lune/serde")
local IslandShape = require("../island/IslandShape")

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
	-- 바다 끝으로 나가지 못하게 막는 투명 벽
	{
		name = "Walls",
		className = "Folder",
		children = { wall({ 500, 100, 2 }, 0, -250), wall({ 500, 100, 2 }, 0, 250), wall({ 2, 100, 500 }, -250, 0), wall({ 2, 100, 500 }, 250, 0) },
	},
}
fs.writeFile("src/map/Map.model.json", serde.encode("json", { className = "Folder", children = children }, true) .. "\n")
print("맵을 만들었습니다.")
