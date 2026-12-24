--!strict
-- 지금 버전의 지형이 저장되어 있지 않으면 게임이 시작될 때 만듭니다.
local TerrainBuilder = require(script.Parent.TerrainBuilder)
if workspace.Terrain:GetAttribute("IslandBuilt") ~= TerrainBuilder.Version then
	TerrainBuilder.build()
end
