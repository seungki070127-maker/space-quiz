--!strict
-- 섬의 모양만 계산합니다. 로블록스 기능을 쓰지 않아 lune으로도 실행할 수 있습니다.
-- 단위는 스터드, 물 높이는 y = 0, 섬 가운데가 (0, 0)입니다.
local IslandShape = {}

export type Point = { number }

-- 해안선. 가장 먼 두 점 사이가 160스터드(기본 속도 16으로 10초)입니다.
local OUTLINE: { Point } = {
	{ -69, -47 }, { -61, -53 }, { -42, -54 }, { -30, -49 }, { -14, -43 }, { 6, -42 }, { 23, -36 }, { 35, -22 },
	{ 48, -15 }, { 68, 0 }, { 74, 21 }, { 68, 36 }, { 58, 45 }, { 37, 53 }, { 20, 52 }, { 8, 48 },
	{ -14, 40 }, { -31, 37 }, { -51, 28 }, { -66, 21 }, { -74, 8 }, { -71, -11 }, { -69, -30 },
}
-- 모래사장: 이 선에서 가까운 곳은 모래입니다. { 너비, 점들 }
local BEACHES: { { width: number, line: { Point } } } = {
	{ width = 13, line = { { -61, -53 }, { -69, -47 }, { -71, -11 }, { -74, 8 }, { -66, 21 }, { -51, 28 }, { -31, 37 }, { -14, 40 }, { 6, 48 } } },
	{ width = 13, line = { { 2, -43 }, { 23, -36 }, { 34, -23 } } },
	{ width = 8, line = { { 73, 24 }, { 66, 39 } } },
}
IslandShape.Crater = { x = -29, z = -14, radius = 16 }
IslandShape.Cave = { x = 26, z = 0, radius = 14 }
IslandShape.SeaFloor = -14

-- 풀밭 위로 드러난 바위. { x, z, 가로 반지름, 세로 반지름, 높이, 방향(라디안) }
local ROCKS = {
	{ -7, -36, 10, 4, 3.5, 0.15 },
	{ -3, 16, 10, 4, 4, -0.2 },
	{ 5, 13, 5, 4, 5, 0 },
}

local function segmentDistance(x: number, z: number, a: Point, b: Point): number
	local dx, dz = b[1] - a[1], b[2] - a[2]
	local t = math.clamp(((x - a[1]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz), 0, 1)
	return math.sqrt((x - a[1] - dx * t) ^ 2 + (z - a[2] - dz * t) ^ 2)
end

-- 해안선까지의 거리. 섬 안쪽은 양수, 바다는 음수입니다.
function IslandShape.shoreDistance(x: number, z: number): number
	local nearest, inside = math.huge, false
	for i, a in OUTLINE do
		local b = OUTLINE[i % #OUTLINE + 1]
		nearest = math.min(nearest, segmentDistance(x, z, a, b))
		if (a[2] > z) ~= (b[2] > z) and x < (b[1] - a[1]) * (z - a[2]) / (b[2] - a[2]) + a[1] then
			inside = not inside
		end
	end
	return if inside then nearest else -nearest
end

local function smoothstep(a: number, b: number, v: number): number
	local t = math.clamp((v - a) / (b - a), 0, 1)
	return t * t * (3 - 2 * t)
end

-- 동굴과 덩어리 바위를 뺀 땅의 높이
function IslandShape.groundHeight(x: number, z: number, shore: number): number
	if shore < 0 then
		return math.max(IslandShape.SeaFloor, 2 + shore * 1.5)
	end
	local height = 2 + 5 * (1 - math.exp(-shore / 11)) + smoothstep(4, 16, shore) * (0.8 * math.sin(x * 0.11 + 1) + 0.7 * math.cos(z * 0.13 + x * 0.05))
	local crater = IslandShape.Crater
	local angle = math.atan2(z - crater.z, x - crater.x)
	local distance = math.sqrt((x - crater.x) ^ 2 + (z - crater.z) ^ 2) / (1 + 0.05 * math.sin(angle * 5) + 0.03 * math.sin(angle * 9))
	height += 3 * math.exp(-((distance - crater.radius) / 3.2) ^ 2)
	return if distance < crater.radius then 1 + (height - 1) * smoothstep(0.5, 1, distance / crater.radius) else height
end

-- 땅속이면 양수, 공중이면 음수(대략 표면까지의 거리)
function IslandShape.density(x: number, y: number, z: number, shore: number, ground: number): number
	local solid = ground - y
	if shore < 0 then
		return solid
	end
	for _, rock in ROCKS do
		local c, s = math.cos(rock[6]), math.sin(rock[6])
		local dx, dz = x - rock[1], z - rock[2]
		local u, v, w = (dx * c + dz * s) / rock[3], (-dx * s + dz * c) / rock[4], (y - ground) / rock[5]
		solid = math.max(solid, (1 - math.sqrt(u * u + v * v + w * w)) * rock[5])
	end
	-- 동굴: 속이 빈 돔에서 앞쪽을 뚫습니다.
	local cave = IslandShape.Cave
	local dx, dy, dz = x - cave.x, y - 7, z - cave.z
	local far = math.sqrt(dx * dx + (dy * 0.95) ^ 2 + dz * dz)
	local bumpy = cave.radius + 0.6 * math.sin(x * 0.7) + 0.6 * math.cos(z * 0.8 + y * 0.5)
	local mouth = math.sqrt((dx + 5) ^ 2 + (dy - 6) ^ 2 + (dz - 11) ^ 2)
	return math.max(solid, math.min(bumpy - far, far - 8, mouth - 9.5))
end

-- "Air", "Rock", "Sand", "Grass" 가운데 하나
function IslandShape.material(x: number, y: number, z: number, shore: number, ground: number): string
	local crater, cave = IslandShape.Crater, IslandShape.Cave
	local wobble = 1.1 * math.sin(x * 0.45 + z * 0.3) + 0.9 * math.cos(z * 0.5 - x * 0.2)
	if shore > 0 then
		if math.sqrt((x - crater.x) ^ 2 + (z - crater.z) ^ 2) < crater.radius + 3.5 + wobble then
			return "Rock"
		end
		if math.sqrt((x - cave.x) ^ 2 + (z - cave.z) ^ 2) < cave.radius + 0.5 + wobble then
			return "Rock"
		end
		for _, rock in ROCKS do
			local c, s = math.cos(rock[6]), math.sin(rock[6])
			local dx, dz = x - rock[1], z - rock[2]
			if ((dx * c + dz * s) / rock[3]) ^ 2 + ((-dx * s + dz * c) / rock[4]) ^ 2 < 1.1 then
				return "Rock"
			end
		end
	end
	if shore < -3 then
		return "Sand"
	end
	for _, beach in BEACHES do
		for i = 1, #beach.line - 1 do
			if segmentDistance(x, z, beach.line[i], beach.line[i + 1]) < beach.width + wobble then
				return "Sand"
			end
		end
	end
	return "Grass"
end

-- 서 있을 수 있는 가장 높은 곳
function IslandShape.surfaceHeight(x: number, z: number): number
	local shore = IslandShape.shoreDistance(x, z)
	local ground = IslandShape.groundHeight(x, z, shore)
	for y = 30, IslandShape.SeaFloor, -0.25 do
		if IslandShape.density(x, y, z, shore, ground) >= 0 then
			return y
		end
	end
	return IslandShape.SeaFloor
end

export type Grid = { { { any } } }

-- 한 칸이 4스터드인 지형 자료를 만듭니다. 배열 순서는 [x][y][z]입니다.
function IslandShape.voxels(minX: number, minY: number, minZ: number, sizeX: number, sizeY: number, sizeZ: number): (Grid, Grid, Grid)
	local materials, solids, liquids = table.create(sizeX), table.create(sizeX), table.create(sizeX)
	for i = 1, sizeX do
		materials[i], solids[i], liquids[i] = table.create(sizeY), table.create(sizeY), table.create(sizeY)
		for j = 1, sizeY do
			materials[i][j], solids[i][j], liquids[i][j] = table.create(sizeZ), table.create(sizeZ), table.create(sizeZ)
		end
		local x = minX + i * 4 - 2
		for k = 1, sizeZ do
			local z = minZ + k * 4 - 2
			local shore = IslandShape.shoreDistance(x, z)
			local ground = IslandShape.groundHeight(x, z, shore)
			for j = 1, sizeY do
				local y = minY + j * 4 - 2
				local solid = math.clamp(0.5 + IslandShape.density(x, y, z, shore, ground) / 4, 0, 1)
				materials[i][j][k] = if solid > 0 then IslandShape.material(x, y, z, shore, ground) else "Air"
				solids[i][j][k] = solid
				-- 섬 안쪽 구덩이에는 물이 차지 않게 합니다.
				liquids[i][j][k] = if y < 0 and shore < 4 and solid < 1 then 1 else 0
			end
		end
	end
	return materials, solids, liquids
end

return IslandShape
