export type SeatStatus = 'running' | 'completed' | 'failed' | 'interrupted' | 'stopped'

type Common = {
  id: string
  task: string
  model?: string
  effort?: string
  startedAt: number
  endedAt?: number
  status: SeatStatus
  last: string
}

export type RunnerSeat = Common & {
  kind: 'seat'
  provider: string
  model: string
  effort: string
  isReadOnly: boolean
  agent?: string
  log: string
}

export type AgentSeat = Common & {
  kind: 'agent'
  agentId: string
  subagentType: string
}

export type Seat = RunnerSeat | AgentSeat

declare module 'claude-code' {
  interface PluginState {
    'model-seats': { seats: Shaped<Seat[]>; dismissedAgents: string[]; now: number }
  }
}
