--!strict
-- 게임 규칙 계산. 로블록스 API를 쓰지 않으므로 Studio 밖에서도 검사할 수 있습니다.
local Config = require("./Config")

export type Profile = {
	speed: number,
	money: number,
	trainLevel: number,
	capacity: number,
	rabbits: { string },
}

export type TokenBucket = { tokens: number, updatedAt: number }

local GameRules = {}

local tierById: { [string]: number } = {}
for tier, info in Config.Rabbits do
	tierById[info.id] = tier
end

function GameRules.getTier(id: string): number?
	return tierById[id]
end

function GameRules.newProfile(): Profile
	return {
		speed = 0,
		money = 0,
		trainLevel = 0,
		capacity = Config.StartCapacity,
		rabbits = {},
	}
end

local function cleanNumber(value: any, min: number, max: number): number
	if type(value) ~= "number" or value ~= value then
		return min
	end
	return math.clamp(math.floor(value), min, max)
end

-- 저장에서 읽은 값을 안전한 기록으로 바꿉니다.
function GameRules.sanitize(raw: any): Profile
	local profile = GameRules.newProfile()
	if type(raw) ~= "table" then
		return profile
	end
	profile.speed = cleanNumber(raw.speed, 0, 2 ^ 53)
	profile.money = cleanNumber(raw.money, 0, 2 ^ 53)
	profile.trainLevel = cleanNumber(raw.trainLevel, 0, Config.MaxTrainLevel)
	profile.capacity = cleanNumber(raw.capacity, Config.StartCapacity, Config.MaxCapacity)
	if type(raw.rabbits) == "table" then
		for _, id in ipairs(raw.rabbits) do
			if #profile.rabbits >= profile.capacity then
				break
			end
			if type(id) == "string" and tierById[id] then
				table.insert(profile.rabbits, id)
			end
		end
	end
	return profile
end

function GameRules.canCatch(speed: number, tier: number): boolean
	return speed >= Config.Rabbits[tier].requiredSpeed
end

function GameRules.trainGain(level: number): number
	return Config.BaseTrainGain + Config.TrainGainPerLevel * level
end

-- 다음 단계 가격. 더 살 수 없으면 nil입니다.
function GameRules.trainCost(level: number): number?
	if level >= Config.MaxTrainLevel then
		return nil
	end
	return math.floor(Config.TrainCostBase * Config.TrainCostGrowth ^ level)
end

function GameRules.slotCost(capacity: number): number?
	if capacity >= Config.MaxCapacity then
		return nil
	end
	return math.floor(Config.SlotCostBase * Config.SlotCostGrowth ^ (capacity - Config.StartCapacity))
end

function GameRules.walkSpeed(speed: number): number
	local range = Config.MaxWalkSpeed - Config.BaseWalkSpeed
	return Config.BaseWalkSpeed + range * (1 - math.exp(-speed / Config.WalkSpeedScale))
end

function GameRules.incomePerSecond(rabbits: { string }): number
	local total = 0
	for _, id in rabbits do
		local tier = tierById[id]
		if tier then
			total += Config.Rabbits[tier].income
		end
	end
	return total
end

function GameRules.buyTraining(profile: Profile): boolean
	local cost = GameRules.trainCost(profile.trainLevel)
	if not cost or profile.money < cost then
		return false
	end
	profile.money -= cost
	profile.trainLevel += 1
	return true
end

function GameRules.buySlot(profile: Profile): boolean
	local cost = GameRules.slotCost(profile.capacity)
	if not cost or profile.money < cost then
		return false
	end
	profile.money -= cost
	profile.capacity += 1
	return true
end

-- 토끼를 농장에 넣습니다. 꽉 찼으면 더 낮은 등급과만 교체합니다.
-- 결과: "added", "replaced"(내보낸 토끼 id도 돌려줌), "full"
function GameRules.addRabbit(profile: Profile, id: string): (string, string?)
	if #profile.rabbits < profile.capacity then
		table.insert(profile.rabbits, id)
		return "added", nil
	end
	local lowestIndex, lowestTier = 0, math.huge
	for index, owned in profile.rabbits do
		local tier = tierById[owned]
		if tier < lowestTier then
			lowestIndex, lowestTier = index, tier
		end
	end
	if lowestIndex > 0 and lowestTier < tierById[id] then
		local removed = profile.rabbits[lowestIndex]
		profile.rabbits[lowestIndex] = id
		return "replaced", removed
	end
	return "full", nil
end

function GameRules.newBucket(now: number): TokenBucket
	return { tokens = Config.TrainBurst, updatedAt = now }
end

-- 훈련 연타 제한. 인정되면 true를 돌려줍니다.
function GameRules.takeToken(bucket: TokenBucket, now: number): boolean
	local elapsed = math.max(0, now - bucket.updatedAt)
	bucket.tokens = math.min(Config.TrainBurst, bucket.tokens + elapsed * Config.TrainPerSecond)
	bucket.updatedAt = now
	if bucket.tokens < 1 then
		return false
	end
	bucket.tokens -= 1
	return true
end

-- 1234567 -> "123.4만"
function GameRules.formatNumber(value: number): string
	local units = { { 1e12, "조" }, { 1e8, "억" }, { 1e4, "만" } }
	for _, unit in units do
		local size, label = unit[1] :: number, unit[2] :: string
		if value >= size then
			local scaled = math.floor(value / size * 10) / 10
			if scaled % 1 == 0 then
				return string.format("%d%s", scaled, label)
			end
			return string.format("%.1f%s", scaled, label)
		end
	end
	local digits = tostring(math.floor(value))
	return (string.gsub(digits, "^(%d)(%d%d%d)$", "%1,%2"))
end

return GameRules
