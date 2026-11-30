import { expect, mock, test } from 'claude-code/testing'

const PANE = {
  plugin: 'model-seats',
  component: 'Pane',
  requestId: 'model-seats',
  props: {
    title: 'Model seats',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

const COMMAND =
  '"/p/skills/seat/scripts/seat-run.mjs" codex /repo gpt-6.1-terra high /s/codex-review.md read-only --agent "/agents/review prompts/reviewer.md"'

test('the pane displays any provider with its default model', async ($, on) => {
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('tool.call', () => ({
    result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'b1' },
  }))
  await $.tool.call({
    tool: 'Bash',
    command: 'node /p/skills/seat/scripts/seat-run.mjs example /repo default medium /s/brief.md',
    run_in_background: true,
  })
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /example default/ }))?.text).toBe(
    '  example default · medium · write',
  )
  await ui.unmount()
})

for (const status of ['completed', 'failed'] as const) {
  test(`the seat log marks a background seat ${status}`, async ($, on) => {
    const clock = mock.clock(on)
    const log = `[seat] start provider=codex model=gpt-6.1-terra effort=high mode=read-only\n[seat] end status=${status} exit=${status === 'completed' ? 0 : 37}\n`
    let logPath = ''
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('command.register', (_, e) => ({ value: { command: e.name } }))
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('fs.stat', (_, e) => {
      logPath = e.path
      return { value: { kind: 'file', size: log.length, mtimeMs: 0, isLink: false } }
    })
    on('fs.read', () => ({ value: log }))
    on('tool.call', () => ({
      result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'b1' },
    }))
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await $.tool.call({ tool: 'Bash', command: COMMAND, run_in_background: true })
    await clock.advance(1500)
    expect(logPath).toBe('/s/codex-review.seat.log')
    const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
    expect((await ui.find({ type: 'Text', text: /running ·/ }))?.text).toBe('0 running · 1 finished')
    expect((await ui.find({ type: 'Text', text: new RegExp(`^  ${status}$`) }))?.text).toBe(`  ${status}`)
    await ui.unmount()
  })
}

test('an agent named read-only appears as a writing seat', async ($, on) => {
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('tool.call', () => ({
    result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'b1' },
  }))

  await $.tool.call({
    tool: 'Bash',
    command: '"/p/skills/seat/scripts/seat-run.mjs" codex /repo gpt-6.1-terra high /s/brief.md --agent read-only',
    run_in_background: true,
  })

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /gpt-6.1-terra/ }))?.text).toBe(
    '  codex/gpt-6.1-terra · high · write · read-only',
  )
  await ui.unmount()
})

test('a seat-run.mjs call becomes a seat, and its notification ends it', async ($, on) => {
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  let callId = ''
  on('tool.call', (_, e) => {
    callId = e.tool_use_id
    return { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'b1' } }
  })

  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.tool.call({
    tool: 'Bash',
    command: COMMAND,
    description: 'Model: review PR 56',
    run_in_background: true,
  })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /review PR 56/ }))?.text).toContain('review PR 56')
    expect((await ui.find({ type: 'Text', text: /gpt-6.1-terra/ }))?.text).toBe(
      '  codex/gpt-6.1-terra · high · read-only · reviewer',
    )
    expect((await ui.find({ type: 'Text', text: /running ·/ }))?.text).toBe('1 running · 0 finished')
    await ui.unmount()
  }

  await $.prompt.submit({
    text: `<task-notification>\n<task-id>b1</task-id>\n<tool-use-id>${callId}</tool-use-id>\n<status>killed</status>\n</task-notification>`,
    wait: false,
    origin: { kind: 'task-notification' },
  })

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /running ·/ }))?.text).toBe('0 running · 1 finished')
  expect((await ui.find({ type: 'Text', text: /^  stopped$/ }))?.text).toBe('  stopped')
  await ui.unmount()
})

test('a provider word before the colon is stripped from the seat task', async ($, on) => {
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('tool.call', () => ({
    result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'b1' },
  }))
  const command = '"/p/skills/seat/scripts/seat-run.mjs" codex /repo gpt-6.1-terra high /s/brief.md'

  await $.tool.call({ tool: 'Bash', command, description: 'Codex: review', run_in_background: true })
  await $.tool.call({ tool: 'Bash', command, description: 'Gemini: trace', run_in_background: true })

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  const review = (await ui.find({ type: 'Text', text: /review/ }))?.text ?? ''
  const trace = (await ui.find({ type: 'Text', text: /trace/ }))?.text ?? ''
  expect(review).toContain('review')
  expect(review).not.toContain('Codex:')
  expect(trace).toContain('trace')
  expect(trace).not.toContain('Gemini:')
  await ui.unmount()
})
