--!strict
-- 서버 시작점: 플레이어 입장·퇴장과 버튼 요청을 연결합니다.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameRules = require(ReplicatedStorage.Shared.GameRules)
local Farms = require(script.Parent.Farms)
local PlayerData = require(script.Parent.PlayerData)
local Rabbits = require(script.Parent.Rabbits)

local remotes = ReplicatedStorage.Remotes

local function onCharacterAdded(player: Player, character: Model)
	if character:WaitForChild("Humanoid", 10) then
		PlayerData.applyWalkSpeed(player)
	end
end

local function onPlayerAdded(player: Player)
	player.CharacterAdded:Connect(function(character)
		onCharacterAdded(player, character)
	end)

	local session = PlayerData.open(player)
	if not session then
		return
	end
	Farms.assign(player)
	Farms.render(player, session.profile.rabbits)
	if not session.canSave then
		remotes.Notify:FireClient(player, "기록을 불러오지 못해 이번 플레이는 저장되지 않아요.", "warn")
	end
end

remotes.Train.OnServerEvent:Connect(function(player)
	local session = PlayerData.get(player)
	if session and GameRules.takeToken(session.bucket, os.clock()) then
		session.profile.speed += GameRules.trainGain(session.profile.trainLevel)
		PlayerData.publish(player)
	end
end)

remotes.BuyTraining.OnServerEvent:Connect(function(player)
	local session = PlayerData.get(player)
	if not session then
		return
	end
	if GameRules.buyTraining(session.profile) then
		PlayerData.publish(player)
		local gain = GameRules.trainGain(session.profile.trainLevel)
		remotes.Notify:FireClient(player, `이제 훈련 1회에 속도가 {gain}씩 올라요!`, "good")
	end
end)

remotes.BuySlot.OnServerEvent:Connect(function(player)
	local session = PlayerData.get(player)
	if not session then
		return
	end
	if GameRules.buySlot(session.profile) then
		PlayerData.publish(player)
		remotes.Notify:FireClient(player, `농장이 {session.profile.capacity}칸으로 늘었어요!`, "good")
	end
end)

Players.PlayerAdded:Connect(onPlayerAdded)
Players.PlayerRemoving:Connect(function(player)
	Farms.release(player)
	PlayerData.close(player)
end)
for _, player in Players:GetPlayers() do
	task.spawn(onPlayerAdded, player)
end

PlayerData.startLoops()
Rabbits.start()
