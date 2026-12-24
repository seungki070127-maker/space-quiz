-- 실행: lune run tests/rules.luau
local Config = require("../src/shared/Config")
local GameRules = require("../src/shared/GameRules")
local RabbitMotion = require("../src/shared/RabbitMotion")
local IslandShape = require("../island/IslandShape")

local function open(): boolean
	return true
end
local function onIsland(x: number, z: number): boolean
	return IslandShape.walkHeight(x, z) ~= nil
end

local passed, failed = 0, 0
local function test(name: string, run: () -> ())
	local ok, message = pcall(run)
	if ok then
		passed += 1
	else
		failed += 1
		print("실패: " .. name .. "\n  " .. tostring(message))
	end
end
local function equal(actual: any, expected: any)
	if actual ~= expected then
		error(`기대 {expected}, 실제 {actual}`, 2)
	end
end

test("등급표가 설계와 같다", function()
	local expected = { { "white", 0, 1 }, { "brown", 100, 5 }, { "black", 500, 25 }, { "gold", 2000, 150 } }
	equal(#Config.Rabbits, 4)
	for tier, row in expected do
		equal(Config.Rabbits[tier].id, row[1])
		equal(Config.Rabbits[tier].requiredSpeed, row[2])
		equal(Config.Rabbits[tier].income, row[3])
	end
end)

test("필요 속도 미만이면 잡을 수 없다", function()
	equal(GameRules.canCatch(99, 2), false)
	equal(GameRules.canCatch(100, 2), true)
	equal(GameRules.canCatch(0, 1), true)
	equal(GameRules.canCatch(1999, 4), false)
end)

test("기준을 넘긴 플레이어는 토끼보다 빠르고 상한을 넘지 않는다", function()
	for _, info in Config.Rabbits do
		assert(GameRules.walkSpeed(info.requiredSpeed) > info.moveSpeed + 2, info.name)
	end
	equal(GameRules.walkSpeed(0), 16)
	assert(GameRules.walkSpeed(1e9) <= Config.MaxWalkSpeed)
end)

test("훈련 효율 구매", function()
	local p = GameRules.newProfile()
	equal(GameRules.trainGain(0), 1)
	p.money = 24
	equal(GameRules.buyTraining(p), false)
	equal(p.money, 24)
	p.money = 25
	equal(GameRules.buyTraining(p), true)
	equal(p.money, 0)
	equal(GameRules.trainGain(p.trainLevel), 2)
	equal(GameRules.trainCost(1), 40)
	equal(GameRules.trainCost(Config.MaxTrainLevel), nil)
end)

test("농장 칸 구매와 상한", function()
	local p = GameRules.newProfile()
	p.money = 100
	equal(GameRules.buySlot(p), true)
	equal(p.capacity, 9)
	equal(p.money, 0)
	equal(GameRules.slotCost(9), 200)
	p.capacity, p.money = Config.MaxCapacity, 1e15
	equal(GameRules.buySlot(p), false)
end)

test("꽉 찬 농장은 더 높은 등급만 교체한다", function()
	local p = GameRules.newProfile()
	for _ = 1, 7 do
		equal((GameRules.addRabbit(p, "brown")), "added")
	end
	GameRules.addRabbit(p, "white")
	equal(#p.rabbits, 8)
	equal((GameRules.addRabbit(p, "white")), "full")
	local result, removed = GameRules.addRabbit(p, "black")
	equal(result, "replaced")
	equal(removed, "white")
	equal(#p.rabbits, 8)
	equal((GameRules.addRabbit(p, "brown")), "full")
	equal(GameRules.incomePerSecond(p.rabbits), 7 * 5 + 25)
end)

test("손상된 저장 데이터를 고친다", function()
	equal(GameRules.sanitize(nil).capacity, 8)
	equal(GameRules.sanitize("x").speed, 0)
	local p = GameRules.sanitize({
		speed = 0 / 0,
		money = -5,
		trainLevel = 9999,
		capacity = 9999,
		rabbits = { "white", "없는토끼", 3, "gold" },
	})
	equal(p.speed, 0)
	equal(p.money, 0)
	equal(p.trainLevel, Config.MaxTrainLevel)
	equal(p.capacity, Config.MaxCapacity)
	equal(table.concat(p.rabbits, ","), "white,gold")
end)

test("훈련 연타는 초당 횟수로 제한된다", function()
	local bucket = GameRules.newBucket(0)
	local accepted = 0
	for i = 0, 999 do -- 10초 동안 초당 100회
		if GameRules.takeToken(bucket, i / 100) then
			accepted += 1
		end
	end
	assert(accepted <= Config.TrainBurst + 10 * Config.TrainPerSecond, accepted)
	assert(accepted >= 10 * Config.TrainPerSecond - 1, accepted)
end)

test("숫자 표시", function()
	equal(GameRules.formatNumber(0), "0")
	equal(GameRules.formatNumber(999), "999")
	equal(GameRules.formatNumber(2000), "2,000")
	equal(GameRules.formatNumber(10000), "1만")
	equal(GameRules.formatNumber(12345), "1.2만")
	equal(GameRules.formatNumber(250000000), "2.5억")
end)

test("토끼는 플레이어 반대쪽으로 도망간다", function()
	local s = RabbitMotion.new(0, 0, 0)
	for _ = 1, 10 do
		RabbitMotion.step(s, 0.05, 28, open, -10, 0, math.random)
	end
	assert(s.x > 5, s.x)
end)

test("토끼는 섬 밖이나 동굴로 나가지 않는다", function()
	for _, chased in { true, false } do
		local s = RabbitMotion.new(0, 0, 0)
		for _ = 1, 20000 do
			local x, z = s.x, s.z
			if chased and math.random() < 0.02 then
				RabbitMotion.startle(s)
			end
			RabbitMotion.step(s, 0.05, 45, onIsland, if chased then x - 3 else nil, if chased then z + 1 else nil, math.random)
			assert(onIsland(s.x, s.z), `{s.x}, {s.z}`)
		end
	end
end)

test("시작 자리는 섬 위에 있다", function()
	assert(onIsland(0, 0))
	assert(not onIsland(IslandShape.Cave.x, IslandShape.Cave.z))
	assert(not onIsland(100, 0))
end)

test("섬에서 기준 속도의 플레이어가 쫓아가면 거의 30초 안에 잡는다", function()
	for tier, info in Config.Rabbits do
		local walk = GameRules.walkSpeed(info.requiredSpeed)
		local caught = 0
		for _ = 1, 100 do
			local s = RabbitMotion.new(-60, 5, math.random() * 6)
			local px, pz = 0, 0
			for _ = 1, 30 * 20 do
				RabbitMotion.step(s, 0.05, info.moveSpeed, onIsland, px, pz, math.random)
				local dx, dz = s.x - px, s.z - pz
				local d = math.sqrt(dx * dx + dz * dz)
				if d <= Config.CatchDistance then
					caught += 1
					break
				end
				px += dx / d * walk * 0.05
				pz += dz / d * walk * 0.05
			end
		end
		assert(caught >= 95, `{tier}단계: 100번 중 {caught}번`)
	end
end)

test("농장 12곳은 물 위에 있고 서로 겹치지 않는다", function()
	local fs = require("@lune/fs")
	local map = require("@lune/serde").decode("json", fs.readFile("src/map/Map.model.json"))
	local bases = {}
	for _, child in map.children do
		if child.name == "Plots" then
			for _, plot in child.children do
				table.insert(bases, plot.children[1].properties)
			end
		end
	end
	equal(#bases, 12)
	for i, base in bases do
		local c = base.CFrame
		for u = -1, 1, 0.25 do
			for v = -1, 1, 0.25 do
				local lx, lz = u * base.Size[1] / 2, v * base.Size[3] / 2
				local x, z = c[1] + c[4] * lx + c[6] * lz, c[3] + c[10] * lx + c[12] * lz
				assert(IslandShape.shoreDistance(x, z) < -8, `농장 {i}이 섬과 너무 가까움`)
				assert(math.abs(x) < 240 and math.abs(z) < 240, `농장 {i}이 벽 밖`)
				for j, other in bases do
					if i ~= j then
						local o = other.CFrame
						local dx, dz = x - o[1], z - o[3]
						local ox, oz = dx * o[4] + dz * o[10], dx * o[6] + dz * o[12]
						assert(math.abs(ox) > other.Size[1] / 2 + 2 or math.abs(oz) > other.Size[3] / 2 + 2, `농장 {i}, {j} 겹침`)
					end
				end
			end
		end
	end
end)

print(`통과 {passed}, 실패 {failed}`)
if failed > 0 then
	error("테스트 실패")
end
