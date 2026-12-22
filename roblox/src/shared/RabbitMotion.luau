--!strict
-- 토끼 한 마리의 움직임 계산. 좌표는 들판 가운데를 (0, 0)으로 봅니다.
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

function RabbitMotion.new(x: number, z: number, heading: number): State
	return { x = x, z = z, heading = heading, time = 0, wanderLeft = 0, startleLeft = 0 }
end

function RabbitMotion.startle(state: State)
	state.startleLeft = Config.StartleSeconds
end

-- threatX, threatZ: 가장 가까운 플레이어 위치(없으면 nil)
-- random: 0 이상 1 미만의 값을 돌려주는 함수
function RabbitMotion.step(
	state: State,
	dt: number,
	moveSpeed: number,
	halfX: number,
	halfZ: number,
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

	local nextX = state.x + math.cos(state.heading) * speed * dt
	local nextZ = state.z + math.sin(state.heading) * speed * dt
	state.x = math.clamp(nextX, -halfX, halfX)
	state.z = math.clamp(nextZ, -halfZ, halfZ)
	if state.x ~= nextX or state.z ~= nextZ then
		state.wanderLeft = 0 -- 벽에 닿으면 다음에 방향을 새로 고릅니다.
	end
end

return RabbitMotion
