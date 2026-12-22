--!strict
-- 플레이어 기록: 불러오기, 저장, 돈 벌기, 화면으로 값 보내기
local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage.Shared.Config)
local GameRules = require(ReplicatedStorage.Shared.GameRules)

export type Session = {
	profile: GameRules.Profile,
	bucket: GameRules.TokenBucket,
	canSave: boolean, -- 불러오기에 실패하면 false. 기존 기록을 덮어쓰지 않기 위해서입니다.
}

local LOAD_ATTEMPTS = 3
local SHUTDOWN_WAIT = 25

local PlayerData = {}

local sessions: { [Player]: Session } = {}
local pendingSaves = 0

-- 게시하지 않은 게임에서는 GetDataStore 자체가 오류를 냅니다.
local storeReady, storeOrError = pcall(function()
	return DataStoreService:GetDataStore(Config.DataStoreName)
end)
if not storeReady then
	warn("[PlayerData] 저장소를 쓸 수 없습니다:", storeOrError)
end

local function keyFor(player: Player): string
	return "player_" .. player.UserId
end

local function load(player: Player): (boolean, any)
	if not storeReady then
		return false, nil
	end
	for attempt = 1, LOAD_ATTEMPTS do
		local ok, result = pcall(function()
			return (storeOrError :: any):GetAsync(keyFor(player))
		end)
		if ok then
			return true, result
		end
		warn(`[PlayerData] {player.Name} 불러오기 실패 ({attempt}/{LOAD_ATTEMPTS}):`, result)
		if attempt < LOAD_ATTEMPTS then
			task.wait(attempt)
		end
	end
	return false, nil
end

local function save(player: Player, session: Session)
	if not session.canSave then
		return
	end
	pendingSaves += 1
	for attempt = 1, 3 do
		local ok, message = pcall(function()
			(storeOrError :: any):SetAsync(keyFor(player), session.profile, { player.UserId })
		end)
		if ok then
			break
		end
		warn(`[PlayerData] {player.Name} 저장 실패 ({attempt}/3):`, message)
		if attempt < 3 then
			task.wait(attempt)
		end
	end
	pendingSaves -= 1
end

local function setLeaderstat(player: Player, name: string, value: number)
	local leaderstats = player:FindFirstChild("leaderstats")
	if not leaderstats then
		leaderstats = Instance.new("Folder")
		leaderstats.Name = "leaderstats"
		leaderstats.Parent = player
	end
	local stat = (leaderstats :: Instance):FindFirstChild(name) :: IntValue?
	if not stat then
		local created = Instance.new("IntValue")
		created.Name = name
		created.Parent = leaderstats
		stat = created
	end
	(stat :: IntValue).Value = value
end

function PlayerData.get(player: Player): Session?
	return sessions[player]
end

function PlayerData.applyWalkSpeed(player: Player)
	local session = sessions[player]
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	if session and humanoid then
		humanoid.WalkSpeed = GameRules.walkSpeed(session.profile.speed)
	end
end

-- 바뀐 기록을 클라이언트 화면(Attribute)과 순위표에 반영합니다.
function PlayerData.publish(player: Player)
	local session = sessions[player]
	if not session then
		return
	end
	local profile = session.profile
	player:SetAttribute("Speed", profile.speed)
	player:SetAttribute("Money", profile.money)
	player:SetAttribute("TrainLevel", profile.trainLevel)
	player:SetAttribute("Capacity", profile.capacity)
	player:SetAttribute("RabbitCount", #profile.rabbits)
	player:SetAttribute("Income", GameRules.incomePerSecond(profile.rabbits))
	setLeaderstat(player, "속도", profile.speed)
	setLeaderstat(player, "돈", profile.money)
	setLeaderstat(player, "토끼", #profile.rabbits)
	PlayerData.applyWalkSpeed(player)
end

-- 불러오는 동안 나간 플레이어는 nil을 돌려줍니다.
function PlayerData.open(player: Player): Session?
	local loaded, raw = load(player)
	if player.Parent ~= Players then
		return nil
	end
	local session: Session = {
		profile = GameRules.sanitize(raw),
		bucket = GameRules.newBucket(os.clock()),
		canSave = loaded,
	}
	sessions[player] = session
	PlayerData.publish(player)
	player:SetAttribute("DataReady", true)
	return session
end

function PlayerData.close(player: Player)
	local session = sessions[player]
	if session then
		sessions[player] = nil
		save(player, session)
	end
end

function PlayerData.startLoops()
	task.spawn(function()
		while true do
			task.wait(1)
			for player, session in sessions do
				local income = GameRules.incomePerSecond(session.profile.rabbits)
				if income > 0 then
					session.profile.money += income
					PlayerData.publish(player)
				end
			end
		end
	end)

	task.spawn(function()
		while true do
			task.wait(Config.AutosaveSeconds)
			for player, session in table.clone(sessions) do
				if sessions[player] == session then
					task.spawn(save, player, session)
				end
			end
		end
	end)

	game:BindToClose(function()
		for player in table.clone(sessions) do
			task.spawn(PlayerData.close, player)
		end
		local deadline = os.clock() + SHUTDOWN_WAIT
		while pendingSaves > 0 and os.clock() < deadline do
			task.wait(0.1)
		end
	end)
end

return PlayerData
