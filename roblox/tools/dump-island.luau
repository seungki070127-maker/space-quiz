-- generate-island.mjs가 부릅니다. 소품을 놓을 자리의 땅 높이를 출력합니다: lune run tools/dump-island x z [x z ...]
local process = require("@lune/process")
local stdio = require("@lune/stdio")
local IslandShape = require("../island/IslandShape")
local heights = {}
for i = 1, #process.args, 2 do
	table.insert(heights, tostring(IslandShape.surfaceHeight(tonumber(process.args[i]) :: number, tonumber(process.args[i + 1]) :: number)))
end
stdio.write(table.concat(heights, " "))
