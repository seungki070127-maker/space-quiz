--!strict
-- 화면: 능력치 표시, 훈련 버튼, 구매 버튼, 알림
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local Config = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Config"))
local GameRules = require(ReplicatedStorage.Shared:WaitForChild("GameRules"))
local remotes = ReplicatedStorage:WaitForChild("Remotes")
local trainRemote = remotes:WaitForChild("Train") :: RemoteEvent
local buyTrainingRemote = remotes:WaitForChild("BuyTraining") :: RemoteEvent
local buySlotRemote = remotes:WaitForChild("BuySlot") :: RemoteEvent
local notifyRemote = remotes:WaitForChild("Notify") :: RemoteEvent

local PANEL = Color3.fromRGB(35, 45, 40)
local GREEN = Color3.fromRGB(60, 150, 80)
local ORANGE = Color3.fromRGB(215, 105, 40)
local GREY = Color3.fromRGB(95, 100, 98)
local RED = Color3.fromRGB(185, 65, 60)
local WHITE = Color3.new(1, 1, 1)

local player = Players.LocalPlayer
local format = GameRules.formatNumber

local function attribute(name: string, default: number): number
	return (player:GetAttribute(name) or default) :: number
end

local gui = Instance.new("ScreenGui")
gui.Name = "Hud"
gui.ResetOnSpawn = false
gui.Parent = player:WaitForChild("PlayerGui")

-- 작은 휴대폰 화면에서는 전체를 줄입니다.
local scales: { UIScale } = {}
local function updateScale()
	local camera = Workspace.CurrentCamera
	if camera then
		local view = camera.ViewportSize
		local value = math.clamp(math.min(view.X / 800, view.Y / 560), 0.6, 1.15)
		for _, scale in scales do
			scale.Scale = value
		end
	end
end

local function decorate(object: GuiObject, scaled: boolean)
	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, 12)
	corner.Parent = object
	if scaled then
		local scale = Instance.new("UIScale")
		scale.Parent = object
		table.insert(scales, scale)
	end
end

local function styleText(object: TextLabel | TextButton, size: number)
	object.Font = Enum.Font.GothamBold
	object.TextColor3 = WHITE
	object.TextSize = size
	object.TextWrapped = true
	object.BorderSizePixel = 0
end

-- 위쪽: 능력치
local stats = Instance.new("TextLabel")
stats.Name = "Stats"
stats.AnchorPoint = Vector2.new(0.5, 0)
stats.Position = UDim2.new(0.5, 0, 0, 8)
stats.Size = UDim2.fromOffset(440, 62)
stats.BackgroundColor3 = PANEL
stats.BackgroundTransparency = 0.15
styleText(stats, 18)
stats.Text = "기록을 불러오는 중..."
decorate(stats, true)
stats.Parent = gui

-- 아래쪽: 훈련 버튼
local trainButton = Instance.new("TextButton")
trainButton.Name = "Train"
trainButton.AnchorPoint = Vector2.new(0.5, 1)
trainButton.Position = UDim2.new(0.5, 0, 1, -16)
trainButton.Size = UDim2.fromOffset(210, 72)
trainButton.BackgroundColor3 = ORANGE
styleText(trainButton, 22)
trainButton.Text = "훈련하기"
decorate(trainButton, true)
trainButton.Parent = gui

-- 왼쪽: 구매 버튼
local shop = Instance.new("Frame")
shop.Name = "Shop"
shop.AnchorPoint = Vector2.new(0, 0.5)
shop.Position = UDim2.new(0, 10, 0.4, 0)
shop.Size = UDim2.fromOffset(190, 144)
shop.BackgroundTransparency = 1
decorate(shop, true)
shop.Parent = gui

local function makeBuyButton(name: string, y: number): TextButton
	local button = Instance.new("TextButton")
	button.Name = name
	button.Position = UDim2.fromOffset(0, y)
	button.Size = UDim2.fromOffset(190, 66)
	button.BackgroundColor3 = GREY
	styleText(button, 15)
	decorate(button, false)
	button.Parent = shop
	return button
end
local trainingButton = makeBuyButton("BuyTraining", 0)
local slotButton = makeBuyButton("BuySlot", 76)

-- 알림
local toast = Instance.new("TextLabel")
toast.Name = "Toast"
toast.AnchorPoint = Vector2.new(0.5, 0)
toast.Position = UDim2.new(0.5, 0, 0, 84)
toast.Size = UDim2.fromOffset(420, 52)
toast.BackgroundTransparency = 0.1
toast.Visible = false
styleText(toast, 16)
decorate(toast, true)
toast.Parent = gui

local toastId = 0
local function showToast(text: string, kind: string?)
	toastId += 1
	local id = toastId
	toast.Text = text
	toast.BackgroundColor3 = if kind == "warn" then RED else GREEN
	toast.Visible = true
	task.delay(3, function()
		if toastId == id then
			toast.Visible = false
		end
	end)
end

local function goalText(speed: number): string
	for tier, info in Config.Rabbits do
		if not GameRules.canCatch(speed, tier) then
			return `다음 목표: {info.name} (속도 {format(speed)} / {format(info.requiredSpeed)})`
		end
	end
	return "모든 토끼를 잡을 수 있어요!"
end

local function updateBuyButton(button: TextButton, title: string, cost: number?, money: number)
	if cost then
		button.Text = `{title}\n{format(cost)}원`
		button.BackgroundColor3 = if money >= cost then GREEN else GREY
	else
		button.Text = `{title}\n최대`
		button.BackgroundColor3 = GREY
	end
end

local function refresh()
	if not player:GetAttribute("DataReady") then
		return
	end
	local speed = attribute("Speed", 0)
	local money = attribute("Money", 0)
	local level = attribute("TrainLevel", 0)
	local capacity = attribute("Capacity", Config.StartCapacity)
	local gain = GameRules.trainGain(level)

	stats.Text = `속도 {format(speed)}   돈 {format(money)}원 (+{format(attribute("Income", 0))}/초)   토끼 {attribute(
		"RabbitCount",
		0
	)}/{capacity}\n{goalText(speed)}`
	trainButton.Text = if UserInputService.KeyboardEnabled
		then `훈련하기 (F)\n속도 +{gain}`
		else `훈련하기\n속도 +{gain}`
	updateBuyButton(trainingButton, `훈련 효율 +{Config.TrainGainPerLevel}`, GameRules.trainCost(level), money)
	updateBuyButton(slotButton, "농장 1칸 늘리기", GameRules.slotCost(capacity), money)
end

local function popup(text: string)
	local label = Instance.new("TextLabel")
	label.AnchorPoint = Vector2.new(0.5, 1)
	label.Position = UDim2.new(0.5, math.random(-70, 70), 1, -105)
	label.Size = UDim2.fromOffset(100, 30)
	label.BackgroundTransparency = 1
	styleText(label, 24)
	label.TextStrokeTransparency = 0.3
	label.Text = text
	label.Parent = gui
	local tween = TweenService:Create(label, TweenInfo.new(0.7), {
		Position = label.Position - UDim2.fromOffset(0, 60),
		TextTransparency = 1,
		TextStrokeTransparency = 1,
	})
	tween.Completed:Once(function()
		label:Destroy()
	end)
	tween:Play()
end

local bucket = GameRules.newBucket(os.clock())
local function train()
	if player:GetAttribute("DataReady") and GameRules.takeToken(bucket, os.clock()) then
		trainRemote:FireServer()
		popup(`+{GameRules.trainGain(attribute("TrainLevel", 0))}`)
	end
end

local function buy(remote: RemoteEvent, cost: number?)
	if not cost then
		showToast("이미 최대예요!", "warn")
	elseif attribute("Money", 0) < cost then
		showToast(`돈이 부족해요! (필요: {format(cost)}원)`, "warn")
	else
		remote:FireServer()
	end
end

trainButton.Activated:Connect(train)
UserInputService.InputBegan:Connect(function(input, handled)
	if not handled and (input.KeyCode == Enum.KeyCode.F or input.KeyCode == Enum.KeyCode.ButtonX) then
		train()
	end
end)
trainingButton.Activated:Connect(function()
	buy(buyTrainingRemote, GameRules.trainCost(attribute("TrainLevel", 0)))
end)
slotButton.Activated:Connect(function()
	buy(buySlotRemote, GameRules.slotCost(attribute("Capacity", Config.StartCapacity)))
end)
notifyRemote.OnClientEvent:Connect(showToast)

player.AttributeChanged:Connect(refresh)
local camera = Workspace.CurrentCamera
if camera then
	camera:GetPropertyChangedSignal("ViewportSize"):Connect(updateScale)
end
updateScale()
refresh()
