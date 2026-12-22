--!strict
-- 서버가 움직이는 투명 파트를 따라 토끼 모습을 부드럽게 그립니다.
local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local Config = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Config"))
local GameRules = require(ReplicatedStorage.Shared:WaitForChild("GameRules"))

local SNAP_DISTANCE = 30
local CAN_CATCH = Color3.fromRGB(150, 255, 150)
local CANNOT_CATCH = Color3.fromRGB(255, 130, 120)

type Visual = {
	source: BasePart,
	model: Model,
	body: BasePart,
	label: TextLabel?,
	tier: number,
	cframe: CFrame,
	hopTime: number,
}

local player = Players.LocalPlayer
local visuals: { [Instance]: Visual } = {}

local folder = Instance.new("Folder")
folder.Name = "RabbitVisuals"
folder.Parent = Workspace

local function addPart(model: Model, body: BasePart?, size: Vector3, offset: CFrame, color: Color3, round: boolean): BasePart
	local part = Instance.new("Part")
	part.Size = size
	part.Color = color
	part.Material = Enum.Material.SmoothPlastic
	part.CanCollide = false
	part.CanTouch = false
	part.CanQuery = false
	part.Massless = true
	if round then
		local mesh = Instance.new("SpecialMesh")
		mesh.MeshType = Enum.MeshType.Sphere
		mesh.Parent = part
	end
	if body then
		local weld = Instance.new("Weld")
		weld.Part0 = body
		weld.Part1 = part
		weld.C0 = offset
		weld.Parent = part
	else
		part.Anchored = true
		part.CFrame = offset
	end
	part.Parent = model
	return part
end

local function buildModel(info: Config.RabbitInfo): (Model, BasePart)
	local color = Color3.fromRGB(info.color[1], info.color[2], info.color[3])
	local pink = Color3.fromRGB(255, 170, 185)
	local eye = if info.id == "black" then Color3.fromRGB(230, 60, 60) else Color3.fromRGB(25, 25, 30)
	local tail = if info.id == "white" then Color3.fromRGB(225, 225, 225) else Color3.fromRGB(250, 250, 250)

	local model = Instance.new("Model")
	model.Name = info.name
	-- 앞쪽은 -Z입니다.
	local body = addPart(model, nil, Vector3.new(2, 1.9, 2.8), CFrame.identity, color, true)
	addPart(model, body, Vector3.new(1.6, 1.5, 1.6), CFrame.new(0, 0.9, -1.4), color, true)
	addPart(model, body, Vector3.new(0.9, 0.9, 0.9), CFrame.new(0, 0.2, 1.5), tail, true)
	addPart(model, body, Vector3.new(0.3, 0.22, 0.25), CFrame.new(0, 0.85, -2.2), pink, true)
	for _, side in { -1, 1 } do
		local ear = CFrame.new(side * 0.38, 2.2, -1.2) * CFrame.Angles(math.rad(12), 0, math.rad(-8 * side))
		addPart(model, body, Vector3.new(0.45, 1.8, 0.3), ear, color, true)
		addPart(model, body, Vector3.new(0.22, 1.3, 0.12), ear * CFrame.new(0, 0, -0.13), pink, true)
		addPart(model, body, Vector3.new(0.24, 0.3, 0.2), CFrame.new(side * 0.45, 1.15, -2.05), eye, true)
		addPart(model, body, Vector3.new(0.6, 0.45, 1.3), CFrame.new(side * 0.65, -0.8, 0.5), color, true)
		addPart(model, body, Vector3.new(0.45, 0.4, 0.7), CFrame.new(side * 0.5, -0.8, -0.9), color, true)
	end
	model.PrimaryPart = body
	return model, body
end

local function addLabel(body: BasePart, info: Config.RabbitInfo): TextLabel
	local gui = Instance.new("BillboardGui")
	gui.Size = UDim2.fromOffset(150, 40)
	gui.StudsOffset = Vector3.new(0, 4.2, 0)
	gui.MaxDistance = 90
	local label = Instance.new("TextLabel")
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.Font = Enum.Font.GothamBold
	label.TextSize = 15
	label.TextStrokeTransparency = 0.4
	label.Text = `{info.name}\n필요 속도 {GameRules.formatNumber(info.requiredSpeed)}`
	label.Parent = gui
	gui.Parent = body
	return label
end

local function refreshLabel(visual: Visual)
	if visual.label then
		local speed = (player:GetAttribute("Speed") or 0) :: number
		visual.label.TextColor3 = if GameRules.canCatch(speed, visual.tier) then CAN_CATCH else CANNOT_CATCH
	end
end

local function onAdded(instance: Instance)
	if visuals[instance] or not instance:IsA("BasePart") or not instance:IsDescendantOf(Workspace) then
		return
	end
	local source = instance :: BasePart
	local tier = GameRules.getTier(tostring(source:GetAttribute("RabbitId")))
	if not tier then
		return
	end
	local info = Config.Rabbits[tier]
	local model, body = buildModel(info)
	local visual: Visual = {
		source = source,
		model = model,
		body = body,
		label = if source:GetAttribute("InFarm") then nil else addLabel(body, info),
		tier = tier,
		cframe = source.CFrame,
		hopTime = math.random() * 10,
	}
	refreshLabel(visual)
	body.CFrame = source.CFrame * CFrame.new(0, 1, 0)
	model.Parent = folder
	visuals[source] = visual
end

local function onRemoved(source: Instance)
	local visual = visuals[source]
	if visual then
		visuals[source] = nil
		visual.model:Destroy()
	end
end

CollectionService:GetInstanceAddedSignal("Rabbit"):Connect(onAdded)
CollectionService:GetInstanceRemovedSignal("Rabbit"):Connect(onRemoved)
for _, source in CollectionService:GetTagged("Rabbit") do
	onAdded(source)
end

player:GetAttributeChangedSignal("Speed"):Connect(function()
	for _, visual in visuals do
		refreshLabel(visual)
	end
end)

RunService.RenderStepped:Connect(function(dt)
	local blend = 1 - math.exp(-14 * dt)
	for _, visual in visuals do
		local target = visual.source.CFrame
		local distance = (target.Position - visual.cframe.Position).Magnitude
		visual.cframe = if distance > SNAP_DISTANCE then target else visual.cframe:Lerp(target, blend)

		-- 움직일 때는 크게, 농장에서 쉴 때는 작게 뜁니다.
		local moving = distance > 0.05
		visual.hopTime += dt * (if moving then 11 else 3)
		local hop = math.abs(math.sin(visual.hopTime)) * (if moving then 1.1 else 0.12)
		visual.body.CFrame = visual.cframe * CFrame.new(0, 1 + hop, 0)
	end
end)
