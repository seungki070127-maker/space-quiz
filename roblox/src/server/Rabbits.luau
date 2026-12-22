--!strict
-- 들판의 토끼: 돌아다니기, 도망가기, 잡기 판정
-- 여기서는 투명한 위치 파트만 움직이고, 겉모습은 클라이언트의 RabbitVisuals가 그립니다.
local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local Config = require(ReplicatedStorage.Shared.Config)
local GameRules = require(ReplicatedStorage.Shared.GameRules)
local RabbitMotion = require(ReplicatedStorage.Shared.RabbitMotion)
local Farms = require(script.Parent.Farms)
local PlayerData = require(script.Parent.PlayerData)

local notifyRemote = ReplicatedStorage.Remotes.Notify

local STEP = 1 / 20
local EDGE_MARGIN = 4
local MAX_HEIGHT_GAP = 10
local NOTICE_COOLDOWN = 1.5

type WildRabbit = {
	tier: number,
	root: Part,
	motion: RabbitMotion.State,
	respawnAt: number?,
}

type Hunter = { player: Player, x: number, y: number, z: number }

local Rabbits = {}

local map = Workspace:WaitForChild("Map")
local field = map:WaitForChild("Field") :: BasePart
local halfX = field.Size.X / 2 - EDGE_MARGIN
local halfZ = field.Size.Z / 2 - EDGE_MARGIN
local surfaceY = field.Position.Y + field.Size.Y / 2

local folder = Instance.new("Folder")
folder.Name = "WildRabbits"
folder.Parent = Workspace

local lastNotice: { [Player]: number } = {}

local function notifyOften(player: Player, text: string)
	local now = os.clock()
	if now - (lastNotice[player] or -math.huge) >= NOTICE_COOLDOWN then
		lastNotice[player] = now
		notifyRemote:FireClient(player, text, "warn")
	end
end

-- 기록을 다 불러온, 살아 있는 플레이어의 위치(들판 가운데 기준)
local function getHunters(): { Hunter }
	local hunters: { Hunter } = {}
	for _, player in Players:GetPlayers() do
		local character = player.Character
		local humanoid = character and character:FindFirstChildOfClass("Humanoid")
		local root = character and character:FindFirstChild("HumanoidRootPart") :: BasePart?
		if PlayerData.get(player) and humanoid and humanoid.Health > 0 and root then
			local offset = root.Position - field.Position
			table.insert(hunters, { player = player, x = offset.X, y = root.Position.Y - surfaceY, z = offset.Z })
		end
	end
	return hunters
end

local function nearest(hunters: { Hunter }, x: number, z: number): (Hunter?, number)
	local best: Hunter?, bestDistance = nil, math.huge
	for _, hunter in hunters do
		local distance = math.sqrt((hunter.x - x) ^ 2 + (hunter.z - z) ^ 2)
		if distance < bestDistance then
			best, bestDistance = hunter, distance
		end
	end
	return best, bestDistance
end

local function randomUnit(): number
	return math.random()
end

local function place(rabbit: WildRabbit)
	local motion = rabbit.motion
	local position = Vector3.new(field.Position.X + motion.x, surfaceY, field.Position.Z + motion.z)
	local direction = Vector3.new(math.cos(motion.heading), 0, math.sin(motion.heading))
	rabbit.root.CFrame = CFrame.lookAt(position, position + direction)
end

-- 되도록 플레이어와 떨어진 곳에 나타나게 합니다.
local function spawnRabbit(rabbit: WildRabbit, hunters: { Hunter })
	local x, z = 0, 0
	for _ = 1, 10 do
		x = (math.random() * 2 - 1) * halfX
		z = (math.random() * 2 - 1) * halfZ
		local _, distance = nearest(hunters, x, z)
		if distance > Config.FleeDistance + 10 then
			break
		end
	end
	rabbit.motion = RabbitMotion.new(x, z, math.random() * math.pi * 2)
	rabbit.respawnAt = nil
	place(rabbit)
	rabbit.root.Parent = folder
end

-- 잡았으면 true
local function tryCatch(player: Player, rabbit: WildRabbit): boolean
	local session = PlayerData.get(player)
	if not session then
		return false
	end
	local info = Config.Rabbits[rabbit.tier]
	local profile = session.profile

	if not GameRules.canCatch(profile.speed, rabbit.tier) then
		notifyOften(player, `속도가 부족해요! (필요: {GameRules.formatNumber(info.requiredSpeed)})`)
		return false
	end

	local result, removedId = GameRules.addRabbit(profile, info.id)
	if result == "full" then
		notifyOften(player, "농장이 꽉 찼어요! 칸을 늘리거나 더 높은 등급을 잡으세요.")
		return false
	end

	local message = `{info.name}를 잡았다! 초당 +{info.income}원`
	local removedTier = removedId and GameRules.getTier(removedId)
	if removedTier then
		message ..= ` ({Config.Rabbits[removedTier].name}는 내보냈어요)`
	end
	notifyRemote:FireClient(player, message, "good")
	PlayerData.publish(player)
	Farms.render(player, profile.rabbits)
	return true
end

local function stepRabbit(rabbit: WildRabbit, dt: number, now: number, hunters: { Hunter })
	if rabbit.respawnAt then
		if now >= rabbit.respawnAt then
			spawnRabbit(rabbit, hunters)
		end
		return
	end

	local motion = rabbit.motion
	local threat = nearest(hunters, motion.x, motion.z)
	RabbitMotion.step(
		motion,
		dt,
		Config.Rabbits[rabbit.tier].moveSpeed,
		halfX,
		halfZ,
		threat and threat.x,
		threat and threat.z,
		randomUnit
	)
	place(rabbit)

	if motion.startleLeft > 0 then
		return -- 놀라서 달아나는 동안에는 잡을 수 없습니다.
	end
	local touched = false
	for _, hunter in hunters do
		local distance = math.sqrt((hunter.x - motion.x) ^ 2 + (hunter.z - motion.z) ^ 2)
		if distance <= Config.CatchDistance and math.abs(hunter.y) <= MAX_HEIGHT_GAP then
			touched = true
			if tryCatch(hunter.player, rabbit) then
				rabbit.respawnAt = now + Config.RespawnSeconds
				rabbit.root.Parent = nil
				return
			end
		end
	end
	if touched then
		RabbitMotion.startle(motion)
	end
end

function Rabbits.start()
	local wild: { WildRabbit } = {}
	for tier, info in Config.Rabbits do
		for _ = 1, info.count do
			local root = Instance.new("Part")
			root.Name = info.id
			root.Anchored = true
			root.CanCollide = false
			root.CanTouch = false
			root.CanQuery = false
			root.Transparency = 1
			root.Size = Vector3.one
			root:SetAttribute("RabbitId", info.id)
			CollectionService:AddTag(root, "Rabbit")
			local rabbit: WildRabbit = { tier = tier, root = root, motion = RabbitMotion.new(0, 0, 0), respawnAt = nil }
			spawnRabbit(rabbit, {})
			table.insert(wild, rabbit)
		end
	end

	Players.PlayerRemoving:Connect(function(player)
		lastNotice[player] = nil
	end)

	local elapsed = 0
	RunService.Heartbeat:Connect(function(dt)
		elapsed += dt
		if elapsed < STEP then
			return
		end
		local stepTime = math.min(elapsed, 0.2)
		elapsed = 0
		local now = os.clock()
		local hunters = getHunters()
		for _, rabbit in wild do
			stepRabbit(rabbit, stepTime, now, hunters)
		end
	end)
end

return Rabbits
