--!strict
-- 게임 밸런스 숫자는 모두 여기에 있습니다. 이 파일만 고쳐도 난이도를 바꿀 수 있습니다.

export type RabbitInfo = {
	id: string, -- 저장 데이터에 쓰는 이름입니다. 출시한 뒤에는 바꾸지 마세요.
	name: string,
	requiredSpeed: number, -- 잡는 데 필요한 속도 능력치
	income: number, -- 농장에서 1초마다 버는 돈
	moveSpeed: number, -- 도망가는 속도(스터드/초)
	count: number, -- 들판에 동시에 나오는 수
	color: { number }, -- RGB
}

local Config = {}

-- 낮은 등급부터 높은 등급 순서로 적습니다.
Config.Rabbits = {
	{ id = "white", name = "하얀 토끼", requiredSpeed = 0, income = 1, moveSpeed = 10, count = 10, color = { 245, 245, 245 } },
	{ id = "brown", name = "갈색 토끼", requiredSpeed = 100, income = 5, moveSpeed = 17, count = 7, color = { 150, 95, 55 } },
	{ id = "black", name = "검은 토끼", requiredSpeed = 500, income = 25, moveSpeed = 28, count = 5, color = { 45, 45, 50 } },
	{ id = "gold", name = "황금 토끼", requiredSpeed = 2000, income = 150, moveSpeed = 45, count = 2, color = { 255, 200, 40 } },
} :: { RabbitInfo }

-- 훈련
Config.BaseTrainGain = 1 -- 훈련 1회에 오르는 속도
Config.TrainGainPerLevel = 1 -- 훈련 효율 1단계마다 추가로 오르는 속도
Config.TrainPerSecond = 8 -- 1초에 인정하는 최대 훈련 횟수
Config.TrainBurst = 5 -- 한꺼번에 몰려도 인정하는 횟수
Config.TrainCostBase = 25
Config.TrainCostGrowth = 1.6
Config.MaxTrainLevel = 50

-- 농장
Config.StartCapacity = 8
Config.MaxCapacity = 20
Config.SlotCostBase = 100
Config.SlotCostGrowth = 2

-- 실제 달리기 속도
Config.BaseWalkSpeed = 16
Config.MaxWalkSpeed = 60
Config.WalkSpeedScale = 800 -- 작을수록 빨리 최고 속도에 가까워집니다.

-- 토끼 행동
Config.CatchDistance = 5
Config.FleeDistance = 28
Config.RespawnSeconds = 4
Config.StartleSeconds = 1.2 -- 능력치가 부족할 때 놀라서 달아나는 시간
Config.StartleSpeed = 70

-- 저장
Config.DataStoreName = "RabbitCatch_v1"
Config.AutosaveSeconds = 90

return Config
