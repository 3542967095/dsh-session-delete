/**
 * Isolated tests for the Host half's recycle-bin routine.
 * Run with the bundled Node binary:
 *   node test-host.mjs
 */
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  addExpiredConversations,
  deleteSession,
  emptyTrash,
  isExpiredCandidate,
  listTrash,
  purgeSession,
  readSettings,
  restoreSession,
  saveSettings,
} from './lib/index.js'

const SESSION = 'session-11111111-2222-4333-8444-555555555555'
const SESSION_2 = 'session-99999999-8888-4777-8666-555555555555'

function fakeRegistry(workspaces = [], archived = [], pinned = []) {
  const calls = []
  const registry = {
    calls,
    archivedSessionIds: archived,
    pinnedSessionIds: pinned,
    list: () => workspaces.map((workspace) => ({
      id: workspace.id,
      sessionIds: workspace.sessionIds,
      detachSession: async (id) => {
        calls.push(`detach:${workspace.id}:${id}`)
        workspace.sessionIds = workspace.sessionIds.filter((entry) => entry !== id)
      },
      attachSession: async (id) => {
        calls.push(`attach:${workspace.id}:${id}`)
        workspace.sessionIds.unshift(id)
      },
    })),
    get: (id) => registry.list().find((workspace) => workspace.id === id),
    unarchiveSession: async (id) => {
      calls.push(`unarchive:${id}`)
    },
    unpinSession: async (id) => {
      calls.push(`unpin:${id}`)
    },
    pinSession: async (id) => {
      calls.push(`pin:${id}`)
    },
    archiveSession: async (id) => {
      calls.push(`archive:${id}`)
    },
  }
  return registry
}

function fakeContext({ registry, live = false, agent = false, agentStatus = 'running' } = {}) {
  const detached = []
  const events = []
  return {
    detached,
    events,
    emit: (name, payload) => events.push([name, payload]),
    logger: { warn: (message) => console.warn('[warn]', message) },
    get(name) {
      if (name === 'sessions') {
        return {
          get: () => (live ? {} : undefined),
          liveEntryFor: () => ({ detach: () => detached.push('detach') }),
        }
      }
      if (name === 'agents') return { get: () => (agent ? { status: agentStatus } : undefined) }
      if (name === 'workspaceRegistry') return registry
      return undefined
    },
  }
}

async function makeHome() {
  const home = await mkdtemp(join(tmpdir(), 'dsh-trash-test-'))
  const sessionDir = join(home, 'sessions', '--D-project--', SESSION)
  await mkdir(sessionDir, { recursive: true })
  await writeFile(join(sessionDir, 'session.v4.jsonl.zstd'), 'x'.repeat(64))
  const cacheDir = join(home, 'storages', 'session_projcache', 'sessions')
  await mkdir(cacheDir, { recursive: true })
  await writeFile(join(cacheDir, `${SESSION}.json`), '{}')
  await writeFile(join(cacheDir, `${SESSION}.json.bak.1`), '{}')
  await writeFile(join(cacheDir, `${SESSION_2}.json`), '{}')
  return { home, sessionDir, cacheDir }
}

const previousHome = process.env.DSH_HOME
try {
  // 1. Delete moves files and cache into the trash, and records title/size.
  {
    const { home, sessionDir, cacheDir } = await makeHome()
    process.env.DSH_HOME = home
    const registry = fakeRegistry([{ id: 'w1', sessionIds: [SESSION, SESSION_2] }], [SESSION], [SESSION])
    const deleteCtx = fakeContext({ registry })
    const result = await deleteSession(deleteCtx, SESSION, '测试对话')
    assert.equal(result.sessionId, SESSION)
    assert.ok(result.entryId)
    assert.ok(deleteCtx.events.some(([name, id]) => name === 'api-session/removed' && id === SESSION))
    assert.equal(existsSync(sessionDir), false)
    const trash = await listTrash()
    assert.equal(trash.entries.length, 1)
    assert.equal(trash.entries[0].title, '测试对话')
    assert.ok(trash.entries[0].sizeBytes > 0)
    assert.equal(trash.entries[0].wasArchived, true)
    assert.equal(trash.entries[0].wasPinned, true)
    assert.deepEqual((await readdir(cacheDir)).sort(), [`${SESSION_2}.json`])
    assert.ok(registry.calls.includes(`detach:w1:${SESSION}`))
    assert.ok(registry.calls.includes(`unarchive:${SESSION}`))
    assert.ok(registry.calls.includes(`unpin:${SESSION}`))

    // 2. Restore puts the log and cache back and re-attaches the workspace.
    const restored = await restoreSession(fakeContext({ registry }), result.entryId)
    assert.equal(restored.sessionId, SESSION)
    assert.equal(existsSync(sessionDir), true)
    assert.equal(existsSync(join(cacheDir, `${SESSION}.json`)), true)
    assert.ok(registry.calls.includes(`attach:w1:${SESSION}`))
    assert.deepEqual((await listTrash()).entries, [])
    await rm(home, { recursive: true, force: true })
  }

  // 3. Purge permanently removes only the trash entry.
  {
    const { home, sessionDir } = await makeHome()
    process.env.DSH_HOME = home
    const registry = fakeRegistry([{ id: 'w1', sessionIds: [SESSION] }])
    const deleted = await deleteSession(fakeContext({ registry }), SESSION)
    await purgeSession(deleted.entryId)
    assert.deepEqual((await listTrash()).entries, [])
    assert.equal(existsSync(sessionDir), false)
    await rm(home, { recursive: true, force: true })
  }

  // 4. Empty removes every entry.
  {
    const { home } = await makeHome()
    process.env.DSH_HOME = home
    const secondDir = join(home, 'sessions', '--D-project--', SESSION_2)
    await mkdir(secondDir, { recursive: true })
    await writeFile(join(secondDir, 'session.v4.jsonl.zstd'), 'y')
    const registry = fakeRegistry([{ id: 'w1', sessionIds: [SESSION, SESSION_2] }])
    await deleteSession(fakeContext({ registry }), SESSION)
    await deleteSession(fakeContext({ registry }), SESSION_2)
    assert.equal((await listTrash()).entries.length, 2)
    const emptied = await emptyTrash()
    assert.equal(emptied.removed, 2)
    assert.equal((await listTrash()).entries.length, 0)
    await rm(home, { recursive: true, force: true })
  }

  // 5. A running agent is refused; an attached but idle session may be moved.
  {
    const { home, sessionDir } = await makeHome()
    process.env.DSH_HOME = home
    await assert.rejects(
      () => deleteSession(fakeContext({ registry: fakeRegistry(), agent: true }), SESSION),
      (error) => error.code === 'session-live' && error.status === 409,
    )
    assert.equal(existsSync(sessionDir), true)
    assert.equal((await listTrash()).entries.length, 0)
    const idleCtx = fakeContext({ registry: fakeRegistry(), live: true, agent: true, agentStatus: 'idle' })
    const moved = await deleteSession(idleCtx, SESSION)
    assert.ok(moved.entryId)
    assert.equal(existsSync(sessionDir), false)
    assert.equal((await listTrash()).entries.length, 1)
    await rm(home, { recursive: true, force: true })
  }

  // 6. Unknown ids report not-found.
  {
    const { home } = await makeHome()
    process.env.DSH_HOME = home
    await assert.rejects(
      () => deleteSession(fakeContext({ registry: fakeRegistry() }), SESSION_2),
      (error) => error.code === 'session-not-found' && error.status === 404,
    )
    await rm(home, { recursive: true, force: true })
  }

  // 7. A tampered metadata path cannot restore outside the session root.
  {
    const { home } = await makeHome()
    process.env.DSH_HOME = home
    const registry = fakeRegistry([{ id: 'w1', sessionIds: [SESSION] }])
    const deleted = await deleteSession(fakeContext({ registry }), SESSION)
    const metaPath = join(home, 'trash', 'session-delete', deleted.entryId, 'meta.json')
    const meta = JSON.parse(await readFile(metaPath, 'utf8'))
    meta.originalDir = join(home, 'sessions', '--D-project--', '..', 'outside')
    await writeFile(metaPath, JSON.stringify(meta))
    await assert.rejects(
      () => restoreSession(fakeContext({ registry }), deleted.entryId),
      (error) => error.code === 'trash-corrupt',
    )
    await rm(home, { recursive: true, force: true })
  }

  // 8. Restore returns the cold-list summary and publishes api-session/added.
  {
    const { home } = await makeHome()
    process.env.DSH_HOME = home
    const registry = fakeRegistry([{ id: 'w1', sessionIds: [SESSION] }])
    const deleted = await deleteSession(fakeContext({ registry }), SESSION)
    const base = fakeContext({ registry })
    const summary = { sessionId: SESSION, updatedAt: 1, title: '恢复', formatStatus: 'current' }
    const rich = {
      ...base,
      get(name) {
        if (name === 'sessionQuery') return { listSessions: async () => [{ header: { id: SESSION } }] }
        if (name === 'sessionController') return { listState: { summarizeCold: () => summary } }
        return base.get(name)
      },
    }
    const restored = await restoreSession(rich, deleted.entryId)
    assert.equal(restored.summary?.sessionId, SESSION)
    assert.ok(base.events.some(([name, payload]) => name === 'api-session/added' && payload === summary))
    await rm(home, { recursive: true, force: true })
  }

  // 9. Automatic-cleanup settings have safe defaults and persist validated values.
  {
    const { home } = await makeHome()
    process.env.DSH_HOME = home
    assert.deepEqual(await readSettings(), {
      autoCleanup: true,
      thresholdDays: 30,
      basis: 'lastActivity',
      skipPinned: true,
      skipArchived: true,
      skipBlank: true,
    })
    const saved = await saveSettings({
      autoCleanup: false,
      thresholdDays: 7,
      basis: 'archiveCycle',
      skipPinned: false,
      skipArchived: false,
      skipBlank: true,
    })
    assert.equal(saved.thresholdDays, 7)
    assert.equal((await readSettings()).basis, 'archiveCycle')
    await assert.rejects(() => saveSettings({ thresholdDays: 0 }), (error) => error.code === 'bad-settings')
    await assert.rejects(() => saveSettings({ basis: 'createdAt' }), (error) => error.code === 'bad-settings')
    await rm(home, { recursive: true, force: true })
  }

  // 10. Last-activity and archive-cycle rules honour every skip switch.
  {
    const { home } = await makeHome()
    process.env.DSH_HOME = home
    const now = 1_800_000_000_000
    const old = now - 31 * 24 * 60 * 60 * 1000
    const fresh = now - 29 * 24 * 60 * 60 * 1000
    const registry = fakeRegistry([], [SESSION], [SESSION])
    const base = fakeContext({ registry })
    let running = false
    const ctx = {
      ...base,
      get(name) {
        if (name === 'agents') return { get: () => ({ status: running ? 'running' : 'idle' }) }
        return base.get(name)
      },
    }
    const defaults = {
      autoCleanup: true, thresholdDays: 30, basis: 'lastActivity',
      skipPinned: true, skipArchived: true, skipBlank: true,
    }
    const item = { sessionId: SESSION, title: 'old', updatedAt: old, blank: false, origin: undefined }
    assert.equal(isExpiredCandidate(ctx, item, { ...defaults, skipPinned: false, skipArchived: false }, {}, now), true)
    assert.equal(isExpiredCandidate(ctx, { ...item, updatedAt: fresh }, { ...defaults, skipPinned: false, skipArchived: false }, {}, now), false)
    assert.equal(isExpiredCandidate(ctx, item, { ...defaults, skipPinned: false }, {}, now), false, 'archived skipped by default')
    assert.equal(isExpiredCandidate(ctx, item, defaults, {}, now), false, 'pinned skipped')
    assert.equal(isExpiredCandidate(ctx, { ...item, sessionId: SESSION_2, origin: 'subagent' }, { ...defaults, skipArchived: false }, {}, now), false)
    assert.equal(isExpiredCandidate(ctx, { ...item, sessionId: SESSION_2, blank: true }, { ...defaults, skipArchived: false }, {}, now), false)
    running = true
    assert.equal(isExpiredCandidate(ctx, item, { ...defaults, skipPinned: false, skipArchived: false }, {}, now), false)
    running = false
    const archiveCtx = fakeContext({ registry: fakeRegistry([], [SESSION], []) })
    assert.equal(isExpiredCandidate(archiveCtx, { ...item, updatedAt: now }, { ...defaults, basis: 'archiveCycle' }, { [SESSION]: old }, now), true)
    assert.equal(isExpiredCandidate(archiveCtx, { ...item, updatedAt: now }, { ...defaults, basis: 'archiveCycle' }, { [SESSION]: fresh }, now), false)
    assert.equal(isExpiredCandidate(archiveCtx, { ...item, sessionId: SESSION_2 }, { ...defaults, basis: 'archiveCycle' }, { [SESSION_2]: old }, now), false)
    await rm(home, { recursive: true, force: true })
  }

  // 11. addExpiredConversations moves only the old eligible conversation.
  {
    const { home } = await makeHome()
    process.env.DSH_HOME = home
    const dir2 = join(home, 'sessions', '--D-project--', SESSION_2)
    await mkdir(dir2, { recursive: true })
    await writeFile(join(dir2, 'session.v4.jsonl.zstd'), 'y'.repeat(64))
    await saveSettings({ thresholdDays: 30, basis: 'lastActivity', autoCleanup: true })
    const now = Date.now()
    const registry = fakeRegistry([{ id: 'w1', sessionIds: [SESSION, SESSION_2] }], [], [])
    const base = fakeContext({ registry })
    const summaries = {
      [SESSION]: { sessionId: SESSION, updatedAt: now - 31 * 24 * 60 * 60 * 1000, blank: false },
      [SESSION_2]: { sessionId: SESSION_2, updatedAt: now - 2 * 24 * 60 * 60 * 1000, blank: false },
    }
    const ctx = {
      ...base,
      get(name) {
        if (name === 'sessionQuery') {
          return { listSessions: async () => Object.keys(summaries).map((id) => ({ header: { id }, formatStatus: 'current' })) }
        }
        if (name === 'sessionController') {
          return { listState: { summarizeCold: (record) => summaries[record.header.id] } }
        }
        return base.get(name)
      },
    }
    const result = await addExpiredConversations(ctx)
    assert.equal(result.added, 1)
    assert.equal(result.failed, 0)
    assert.equal((await listTrash()).entries.length, 1)
    assert.equal(existsSync(join(home, 'sessions', '--D-project--', SESSION)), false)
    assert.equal(existsSync(dir2), true)
    await rm(home, { recursive: true, force: true })
  }

  console.log('host recycle-bin tests passed')
} finally {
  if (previousHome === undefined) delete process.env.DSH_HOME
  else process.env.DSH_HOME = previousHome
}
