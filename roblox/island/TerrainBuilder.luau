--!strict
-- 섬 지형과 바다를 Terrain에 그립니다.
-- 편집 화면에서 미리 만들려면 명령 모음에 입력: require(workspace.Island.TerrainBuilder).build()
local IslandShape = require(script.Parent.IslandShape)

local TerrainBuilder = {}

-- 섬 모양을 바꿀 때마다 1씩 올리면, 저장해 둔 옛 지형을 시작할 때 새로 만듭니다.
TerrainBuilder.Version = 2

local MIN, SIZE = Vector3.new(-256, -20, -256), Vector3.new(128, 15, 128) -- 시작 위치(스터드), 크기(칸)

function TerrainBuilder.build()
	local terrain = workspace.Terrain
	local names, solids, liquids = IslandShape.voxels(MIN.X, MIN.Y, MIN.Z, SIZE.X, SIZE.Y, SIZE.Z)
	local byName = { Air = Enum.Material.Air, Rock = Enum.Material.Rock, Sand = Enum.Material.Sand, Grass = Enum.Material.Grass }
	for _, plane in names do
		for _, row in plane do
			for k, name in row do
				row[k] = byName[name]
			end
		end
	end
	terrain:WriteVoxelChannels(Region3.new(MIN, MIN + SIZE * 4), 4, {
		SolidMaterial = names,
		SolidOccupancy = solids,
		LiquidOccupancy = liquids,
	})
	terrain:SetMaterialColor(Enum.Material.Grass, Color3.fromRGB(88, 120, 52))
	terrain:SetMaterialColor(Enum.Material.Sand, Color3.fromRGB(222, 170, 140))
	terrain:SetMaterialColor(Enum.Material.Rock, Color3.fromRGB(62, 72, 88))
	terrain.WaterColor = Color3.fromRGB(60, 150, 215)
	terrain.WaterTransparency = 0.5
	terrain.WaterReflectance = 0.4
	terrain.WaterWaveSize = 0.12
	terrain.WaterWaveSpeed = 8
	terrain:SetAttribute("IslandBuilt", TerrainBuilder.Version)
end

return TerrainBuilder
