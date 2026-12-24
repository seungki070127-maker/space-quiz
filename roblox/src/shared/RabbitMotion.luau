--!strict
-- 토끼 한 마리의 움직임 계산. 좌표는 세상의 x, z를 그대로 씁니다.
local Config = require("./Config")

export type State = {
	x: number,
	z: number,
	heading: number, -- 라디안
	time: number,
	wanderLeft: number,
	startleLeft: number,
}

local RabbitMotion = {}

-- 막혔을 때 차례로 시도하는 방향(원래 방향에서 벗어난 각도)
local DETOURS = { 0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.1, -2.1 }

function RabbitMotion.new(x: number, z: number, heading: number): State
	return { x = x, z = z, heading = heading, time = 0, wanderLeft = 0, startleLeft = 0 }
end

function RabbitMotion.startle(state: State)
	state.startleLeft = Config.StartleSeconds
end

-- threatX, threatZ: 가장 가까운 플레이어 위치(없으면 nil)
-- canStand: 토끼가 그 자리에 있어도 되면 true를 돌려주는 함수
-- random: 0 이상 1 미만의 값을 돌려주는 함수
function RabbitMotion.step(
	state: State,
	dt: number,
	moveSpeed: number,
	canStand: (x: number, z: number) -> boolean,
	threatX: number?,
	threatZ: number?,
	random: () -> number
)
	state.time += dt
	local speed = 0
	local dx, dz = 0, 0
	local threatDistance = math.huge
	if threatX and threatZ then
		dx, dz = state.x - threatX, state.z - threatZ
		threatDistance = math.sqrt(dx * dx + dz * dz)
	end

	if state.startleLeft > 0 or threatDistance < Config.FleeDistance then
		if threatDistance < math.huge then
			local away = if threatDistance > 0.01 then math.atan2(dz, dx) else state.heading
			-- 좌우로 흔들며 도망갑니다.
			state.heading = away + math.sin(state.time * 5) * 0.6
		end
		speed = if state.startleLeft > 0 then Config.StartleSpeed else moveSpeed
		state.wanderLeft = 0
	else
		-- 평소에는 잠깐씩 다른 방향으로 천천히 돌아다닙니다.
		state.wanderLeft -= dt
		if state.wanderLeft <= 0 then
			state.wanderLeft = 1 + random() * 2
			state.heading = random() * math.pi * 2
		end
		speed = moveSpeed * 0.35
	end
	state.startleLeft = math.max(0, state.startleLeft - dt)

	-- 바다나 동굴에 막히면 가장 덜 꺾이는 방향으로 비켜 갑니다.
	for index, detour in DETOURS do
		local heading = state.heading + detour
		local nextX = state.x + math.cos(heading) * speed * dt
		local nextZ = state.z + math.sin(heading) * speed * dt
		if canStand(nextX, nextZ) then
			state.x, state.z, state.heading = nextX, nextZ, heading
			if index > 1 then
				state.wanderLeft = math.min(state.wanderLeft, 0.5)
			end
			return
		end
	end
	state.wanderLeft = 0 -- 갈 곳이 없으면 멈췄다가 방향을 새로 고릅니다.
end

return RabbitMotion
