local Selection = game:GetService("Selection")
local History = game:GetService("ChangeHistoryService")
local Storage = game:GetService("ServerStorage")

local function partsOf(item: Instance): { BasePart }
	local list: { BasePart } = {}
	if item:IsA("BasePart") then
		table.insert(list, item)
	end
	for _, child in item:GetDescendants() do
		if child:IsA("BasePart") then
			table.insert(list, child)
		end
	end
	return list
end

local function bounds(item: Instance): (Vector3, Vector3)
	local low, high = Vector3.one * math.huge, Vector3.one * -math.huge
	for _, part in partsOf(item) do
		local c, s = part.CFrame, part.Size / 2
		local r, u, b = c.RightVector * s.X, c.UpVector * s.Y, c.LookVector * s.Z
		local half = Vector3.new(
			math.abs(r.X) + math.abs(u.X) + math.abs(b.X),
			math.abs(r.Y) + math.abs(u.Y) + math.abs(b.Y),
			math.abs(r.Z) + math.abs(u.Z) + math.abs(b.Z)
		)
		low, high = low:Min(c.Position - half), high:Max(c.Position + half)
	end
	return low, high
end

local templates: { Instance } = {}
for _, name in { "NewRock1", "NewRock2" } do
	local found = workspace:FindFirstChild(name) or Storage:FindFirstChild(name)
	assert(found and #partsOf(found) > 0, "Workspace에 이름이 " .. name .. "인 새 바위가 없습니다. 이름을 확인하세요.")
	table.insert(templates, found)
end

local chosen: { [Instance]: boolean } = {}
for _, item in Selection:Get() do
	for _, stone in if item:IsA("Folder") then item:GetChildren() else { item } do
		local isNew = false
		for _, template in templates do
			isNew = isNew or stone == template or stone:IsDescendantOf(template)
		end
		if not isNew and stone:IsDescendantOf(workspace) and not stone:IsA("Terrain") and #partsOf(stone) > 0 then
			chosen[stone] = true
		end
	end
end
local old: { Instance } = {}
for stone in chosen do
	local parent, inside = stone.Parent, false
	while parent do
		inside = inside or chosen[parent] == true
		parent = parent.Parent
	end
	if not inside then
		table.insert(old, stone)
	end
end
assert(#old > 0, "탐색기에서 바꿀 옛날 돌을 먼저 선택하세요.")

local recording = History:TryBeginRecording("ReplaceRocks", "돌 바꾸기")
local folder = Instance.new("Folder")
folder.Name = "NewRocks"
local backup = Storage:FindFirstChild("OldRocks_Backup") or Instance.new("Folder")
backup.Name = "OldRocks_Backup"
backup.Parent = Storage

local random = Random.new(7)
local at: Vector3? = nil
local count = { 0, 0 }
for index = 1, #old do
	local pick, best = 1, math.huge
	for i, stone in old do
		local low, high = bounds(stone)
		local middle = (low + high) / 2
		local distance = if at then (middle - at).Magnitude else middle.X
		if distance < best then
			pick, best = i, distance
		end
	end
	local stone = table.remove(old, pick) :: Instance
	local low, high = bounds(stone)
	local size = high - low
	at = (low + high) / 2

	local kind = (index - 1) % 2 + 1
	count[kind] += 1
	local rock = Instance.new("Model")
	rock.Name = if kind == 1 then "Rock" else "RealisticRock"
	templates[kind]:Clone().Parent = rock
	for _, child in rock:GetDescendants() do
		if child:IsA("LuaSourceContainer") then
			child:Destroy()
		elseif child:IsA("BasePart") then
			child.Anchored = true
			child.CanCollide = true
		end
	end
	rock.Parent = folder
	local firstLow, firstHigh = bounds(rock)
	local first = firstHigh - firstLow
	local byVolume = ((size.X * size.Y * size.Z) / (first.X * first.Y * first.Z)) ^ (1 / 3)
	local byWidth = math.max(size.X, size.Z) / math.max(first.X, first.Z)
	rock:ScaleTo(math.max(0.01, math.min(byVolume * 1.1, byWidth)))
	rock:PivotTo(rock:GetPivot() * CFrame.Angles(0, random:NextNumber(0, math.pi * 2), 0))
	local newLow, newHigh = bounds(rock)
	local move = Vector3.new(
		(low.X + high.X - newLow.X - newHigh.X) / 2,
		low.Y - newLow.Y - (newHigh.Y - newLow.Y) * 0.08,
		(low.Z + high.Z - newLow.Z - newHigh.Z) / 2
	)
	rock:PivotTo(rock:GetPivot() + move)
	stone.Parent = backup
end

folder.Parent = workspace
for _, template in templates do
	template.Parent = Storage
end
Selection:Set({ folder })
if recording then
	History:FinishRecording(recording, Enum.FinishRecordingOperation.Commit)
end
print(`돌 {count[1] + count[2]}개를 바꿨습니다. Rock {count[1]}개, Realistic Rock {count[2]}개`)
