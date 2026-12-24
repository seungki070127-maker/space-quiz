--!strict
-- 맵에 농장(Workspace.Map.Plots)이 있으면 플레이어마다 한 곳을 주고, 잡은 토끼를 보여 줍니다.
-- 지금 맵에는 농장이 없으므로 아무것도 표시하지 않습니다. 토끼와 수입은 PlayerData에 그대로 있습니다.
local CollectionService = game:GetService("CollectionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Config = require(ReplicatedStorage.Shared.Config)

local COLUMNS = 5

local Farms = {}

local plotsFolder = Workspace:WaitForChild("Map"):FindFirstChild("Plots")
local plots: { Instance } = if plotsFolder then plotsFolder:GetChildren() else {}
table.sort(plots, function(a: Instance, b: Instance)
	return a.Name < b.Name
end)

local plotByPlayer: { [Player]: Instance } = {}

local function setSign(plot: Instance, text: string)
	local sign = plot:FindFirstChild("Sign") :: BasePart?
	if not sign then
		return
	end
	for _, face in { Enum.NormalId.Front, Enum.NormalId.Back } do
		local name = "Text" .. face.Name
		local gui = sign:FindFirstChild(name) :: SurfaceGui?
		if not gui then
			local created = Instance.new("SurfaceGui")
			created.Name = name
			created.Face = face
			created.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
			created.PixelsPerStud = 40
			local label = Instance.new("TextLabel")
			label.Name = "Label"
			label.Size = UDim2.fromScale(1, 1)
			label.BackgroundTransparency = 1
			label.Font = Enum.Font.GothamBold
			label.TextColor3 = Color3.fromRGB(90, 60, 35)
			label.TextScaled = true
			label.Parent = created
			created.Parent = sign
			gui = created
		end
		((gui :: SurfaceGui):FindFirstChild("Label") :: TextLabel).Text = text
	end
end

local function clearRabbits(plot: Instance)
	local folder = plot:FindFirstChild("Rabbits")
	if folder then
		folder:Destroy()
	end
end

for _, plot in plots do
	setSign(plot, "빈 농장")
end

-- 농장이 모자라면 표시만 없을 뿐, 토끼와 수입은 그대로 유지됩니다.
function Farms.assign(player: Player)
	local used: { [Instance]: boolean } = {}
	for _, plot in plotByPlayer do
		used[plot] = true
	end
	for _, plot in plots do
		if not used[plot] then
			plotByPlayer[player] = plot
			setSign(plot, player.DisplayName .. "의 농장")
			return
		end
	end
	if #plots > 0 then
		warn("[Farms] 남은 농장이 없습니다. Map.Plots를 늘리거나 최대 인원을 줄이세요.")
	end
end

function Farms.release(player: Player)
	local plot = plotByPlayer[player]
	if plot then
		plotByPlayer[player] = nil
		clearRabbits(plot)
		setSign(plot, "빈 농장")
	end
end

function Farms.render(player: Player, rabbits: { string })
	local plot = plotByPlayer[player]
	local base = plot and plot:FindFirstChild("Base") :: BasePart?
	if not plot or not base then
		return
	end
	clearRabbits(plot)

	local folder = Instance.new("Folder")
	folder.Name = "Rabbits"
	local rows = math.ceil(Config.MaxCapacity / COLUMNS)
	for index, id in rabbits do
		local column = (index - 1) % COLUMNS
		local row = (index - 1) // COLUMNS
		local root = Instance.new("Part")
		root.Name = "FarmRabbit"
		root.Anchored = true
		root.CanCollide = false
		root.CanTouch = false
		root.CanQuery = false
		root.Transparency = 1
		root.Size = Vector3.one
		root.CFrame = base.CFrame
			* CFrame.new(
				((column + 0.5) / COLUMNS - 0.5) * (base.Size.X - 4),
				base.Size.Y / 2,
				((row + 0.5) / rows - 0.5) * (base.Size.Z - 4)
			)
			* CFrame.Angles(0, index * 2.4, 0)
		root:SetAttribute("RabbitId", id)
		root:SetAttribute("InFarm", true)
		CollectionService:AddTag(root, "Rabbit")
		root.Parent = folder
	end
	folder.Parent = plot
end

return Farms
