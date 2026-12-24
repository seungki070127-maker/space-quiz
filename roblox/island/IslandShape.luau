--!strict
-- 섬의 모양만 계산합니다. 로블록스 기능을 쓰지 않아 lune으로도 실행할 수 있습니다.
-- 단위는 스터드, 물 높이는 y = 0, 섬 가운데가 (0, 0)입니다.
local IslandShape = {}

export type Point = { number }
-- 농장을 올려놓을 모래톱. yaw는 파츠의 Y축 회전(라디안), halfX·halfZ는 평평한 부분의 절반 크기입니다.
export type Pad = { x: number, z: number, yaw: number, halfX: number, halfZ: number }

-- 해안선. 가장 먼 두 점 사이가 160스터드(기본 속도 16으로 10초)입니다.
local OUTLINE: { Point } = {
	{ -69, -47 }, { -61, -53 }, { -42, -54 }, { -30, -49 }, { -14, -43 }, { 6, -42 }, { 23, -36 }, { 35, -22 },
	{ 48, -15 }, { 68, 0 }, { 74, 21 }, { 68, 36 }, { 58, 45 }, { 37, 53 }, { 20, 52 }, { 8, 48 },
	{ -14, 40 }, { -31, 37 }, { -51, 28 }, { -66, 21 }, { -74, 8 }, { -71, -11 }, { -69, -30 },
}
-- 섬을 빙 두르는 모래사장의 너비. 어디서나 같습니다.
IslandShape.BeachWidth = 13
IslandShape.Crater = { x = -29, z = -14, radius = 16 }
IslandShape.Cave = { x = 22, z = 6, radius = 14 }
IslandShape.SeaFloor = -14
IslandShape.PadHeight = 1.8

-- 풀밭 위로 드러난 바위. { x, z, 가로 반지름, 세로 반지름, 높이, 방향(라디안) }
local ROCKS = {
	{ 2, -25, 9, 4, 3.5, 0.15 },
	{ -9, 20, 10, 4, 4, -0.2 },
	{ -1, 17, 5, 4, 5, 0 },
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
	-- 물가에서 턱 없이 이어지도록 바다 쪽과 모래 쪽의 기울기를 똑같이 맞춥니다.
	if shore < 0 then
		return math.max(IslandShape.SeaFloor, 0.15 * shore - 0.006 * shore * shore)
	end
	-- 모래에서 잔디까지 꺾이는 곳 없이 섬 가운데로 천천히 올라갑니다.
	local height = 7 * (1 - math.exp(-(0.15 * shore + 0.0035 * shore * shore) / 7))
	height += smoothstep(10, 36, shore) * (0.5 * math.sin(x * 0.11 + 1) + 0.4 * math.cos(z * 0.13 + x * 0.05))
	local crater = IslandShape.Crater
	local angle = math.atan2(z - crater.z, x - crater.x)
	local distance = math.sqrt((x - crater.x) ^ 2 + (z - crater.z) ^ 2) / (1 + 0.05 * math.sin(angle * 5) + 0.03 * math.sin(angle * 9))
	height += 1.2 * math.exp(-((distance - crater.radius) / 6) ^ 2)
	return if distance < crater.radius then 0.8 + (height - 0.8) * smoothstep(0.5, 1, distance / crater.radius) else height
end

-- 모래톱의 높이. 가장자리에서 물속으로 완만하게 내려갑니다.
function IslandShape.padHeight(pads: { Pad }, x: number, z: number): number
	local height = -math.huge
	for _, pad in pads do
		local dx, dz = x - pad.x, z - pad.z
		local c, s = math.cos(pad.yaw), math.sin(pad.yaw)
		local outX = math.max(0, math.abs(dx * c - dz * s) - pad.halfX)
		local outZ = math.max(0, math.abs(dx * s + dz * c) - pad.halfZ)
		local out = math.sqrt(outX * outX + outZ * outZ)
		height = math.max(height, IslandShape.PadHeight - 0.35 * out - 0.012 * out * out)
	end
	return height
end

-- 토끼가 다닐 수 있는 곳이면 땅의 높이, 바다나 동굴이면 nil입니다.
function IslandShape.walkHeight(x: number, z: number): number?
	local shore = IslandShape.shoreDistance(x, z)
	local cave = IslandShape.Cave
	if shore < 3 or (x - cave.x) ^ 2 + (z - cave.z) ^ 2 < (cave.radius + 5) ^ 2 then
		return nil
	end
	local ground = IslandShape.groundHeight(x, z, shore)
	local height = ground
	for _, rock in ROCKS do
		local c, s = math.cos(rock[6]), math.sin(rock[6])
		local dx, dz = x - rock[1], z - rock[2]
		local flat = ((dx * c + dz * s) / rock[3]) ^ 2 + ((-dx * s + dz * c) / rock[4]) ^ 2
		if flat < 1 then
			height = math.max(height, ground + rock[5] * math.sqrt(1 - flat))
		end
	end
	return height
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
	local dx, dy, dz = x - cave.x, y - 5.5, z - cave.z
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
	if shore < IslandShape.BeachWidth then
		return "Sand"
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
function IslandShape.voxels(minX: number, minY: number, minZ: number, sizeX: number, sizeY: number, sizeZ: number, pads: { Pad }?): (Grid, Grid, Grid)
	local materials: Grid, solids: Grid, liquids: Grid = {}, {}, {}
	for i = 1, sizeX do
		materials[i], solids[i], liquids[i] = {}, {}, {}
		for j = 1, sizeY do
			materials[i][j], solids[i][j], liquids[i][j] = table.create(sizeZ), table.create(sizeZ), table.create(sizeZ)
		end
		local x = minX + i * 4 - 2
		for k = 1, sizeZ do
			local z = minZ + k * 4 - 2
			local shore = IslandShape.shoreDistance(x, z)
			local ground = IslandShape.groundHeight(x, z, shore)
			if pads and shore < 0 then
				ground = math.max(ground, IslandShape.padHeight(pads, x, z))
			end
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
