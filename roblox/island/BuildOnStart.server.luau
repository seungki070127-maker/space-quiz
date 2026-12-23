--!strict
-- 편집 화면에서 지형을 미리 만들어 두지 않았으면 게임이 시작될 때 만듭니다.
if not workspace.Terrain:GetAttribute("IslandBuilt") then
	require(script.Parent.TerrainBuilder).build()
end
