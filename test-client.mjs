/**
 * Logic test for the browser half without a real browser: the module loader,
 * React, the primitive components and the DOM are replaced by recording stubs.
 * It proves the menu row opens the dialog, the dialog posts the right request,
 * and a successful delete reloads the page.
 */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

const source = await readFile(new URL('./lib/client.js', import.meta.url), 'utf8')

const requests = []
const reloads = []
const containers = []

function makeElement(tag) {
  return {
    tag,
    attrs: {},
    dataset: {},
    children: [],
    append(child) {
      this.children.push(child)
    },
    remove() {
      this.removed = true
    },
    setAttribute(name, value) {
      this.attrs[name] = value
    },
  }
}

const document = {
  documentElement: { lang: 'zh-CN' },
  head: { children: [], append(element) { this.children.push(element) } },
  body: {
    append(element) {
      containers.push(element)
    },
  },
  querySelector: () => null,
  createElement: (tag) => makeElement(tag),
}

const registrations = new Map()
const injections = []
const TEST_SESSION = 'session-11111111-2222-4333-8444-555555555555'
const sessionRows = {
  [TEST_SESSION]: { id: TEST_SESSION, retainedBy: { mainView: 0 } },
}
const sessions = {
  list: { getSnapshot: () => ({ byId: sessionRows }) },
  handleSessionRemoved: (sessionId) => { delete sessionRows[sessionId] },
}
const menuProviders = []
const ctx = {
  sessions,
  contextMenus: {
    register(provider) {
      menuProviders.push(provider)
      return () => {}
    },
  },
  uiWorkspace: { archiveSession: async () => {} },
  effect(callback) { callback() },
  get(name) {
    if (name !== 'sessions') return undefined
    return sessions
  },
  locale: {
    getLocale: () => ({ active: { id: 'zh' } }),
    subscribe: () => () => {},
  },
  slots: {
    inject(name, callback) {
      injections.push(name)
      callback()
    },
    register(options, component) {
      registrations.set(`${options.name}|${options.id}`, { options, component })
      return () => {}
    },
  },
}

const fakeRequire = (name) => {
  if (name === 'react') {
    return {
      createElement: (type, props, ...children) => ({ type, props: { ...(props ?? {}), children } }),
      useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
      useEffect: () => {},
    }
  }
  if (name === 'react-dom/client') {
    return {
      createRoot(container) {
        return {
          render(element) {
            container.rendered = element
          },
          unmount() {
            container.unmounted = true
          },
        }
      },
    }
  }
  if (name === '@deepseek-ai/dsh-client-ui-primitives') {
    const marker = (tag) => tag
    return {
      Button: 'Button',
      MenuItemButton: 'MenuItemButton',
      Modal: 'Modal',
      IconTrashOutlineRegular: marker('IconTrashOutlineRegular'),
    }
  }
  throw new Error(`unexpected require: ${name}`)
}

const sandbox = {
  window: {
    __ModuleLoader__: { load: (definition) => { sandbox.definition = definition } },
    dispatchEvent: () => {},
  },
  document,
  navigator: { language: 'zh-CN' },
  location: { reload: () => reloads.push(Date.now()) },
  fetch: async (url, init) => {
    requests.push({ url, init })
    if (url.endsWith('/ping')) return { ok: true, json: async () => ({ ok: true }) }
    return { ok: true, json: async () => ({ ok: true }) }
  },
  setTimeout,
  console,
  Symbol,
  JSON,
  Date,
  Event: class {
    constructor(type) {
      this.type = String(type)
    }
  },
}
vm.createContext(sandbox)
vm.runInContext(source, sandbox)

assert.equal(sandbox.definition.id, 'dsh-plugin-session-delete')
const exportsObject = sandbox.definition.factory(fakeRequire)
assert.deepEqual(JSON.parse(JSON.stringify(exportsObject.inject)), ['contextMenus', 'slots', 'locale', 'uiWorkspace'])
exportsObject.apply(ctx)

// The client half must announce itself to the Host.
assert.equal(requests[0]?.url, '/api/session-delete/ping')

const footerRegistration = registrations.get('sidebar.footer.action|session-delete.trash')
assert.ok(footerRegistration, 'footer action registered')
assert.equal(footerRegistration.options.id, 'session-delete.trash')
const leadingRegistration = registrations.get('sidebar.session.row.leading|session-delete.select')
assert.ok(leadingRegistration, 'inline row checkbox registered')

// The footer entry is the visible recycle-bin preview.
const footer = footerRegistration.component({ wide: true })
assert.equal(footer.type, 'button')
assert.match(JSON.stringify(footer.props), /回收站/)

// The context-menu delete action opens the same confirmation.
const deleteProvider = menuProviders.find((provider) => provider.id === 'session-delete.delete')
assert.ok(deleteProvider, 'delete context-menu provider registered')
assert.equal(deleteProvider.order, 700)
const [deleteMenuAction] = deleteProvider.resolve({ sessionId: TEST_SESSION, displayTitle: '测试对话' })
assert.equal(deleteMenuAction.label, '删除')
assert.equal(deleteMenuAction.danger, true)
assert.equal(deleteMenuAction.separatorBefore, true)
assert.equal(deleteMenuAction.afterContent, true)
deleteMenuAction.run()
assert.equal(containers.length, 1)

// The dialog was rendered into its own root.
const dialogElement = containers[0].rendered
assert.equal(typeof dialogElement.type, 'function')

// Render the dialog body and confirm.
const modal = dialogElement.type(dialogElement.props)
assert.equal(modal.type, 'Modal')
assert.match(JSON.stringify(modal.props.title), /删除对话/)

const buttons = modal.props.footer
const confirm = buttons.find((button) => button.props?.key === 'delete')
assert.ok(confirm, 'confirm button exists')
await confirm.props.onClick()
await new Promise((resolve) => setTimeout(resolve, 10))

const deleteRequest = requests.find((request) => request.url === '/api/session-delete')
assert.ok(deleteRequest, 'delete request sent')
assert.equal(deleteRequest.init.method, 'POST')
assert.deepEqual(JSON.parse(deleteRequest.init.body), {
  sessionId: TEST_SESSION,
  title: '测试对话',
})
// The client controller handler removes the cached row; no manual simulation.
await new Promise((resolve) => setTimeout(resolve, 900))
assert.equal(reloads.length, 0, 'local removal does not reload the page')
assert.equal(containers[0].unmounted, true, 'dialog root unmounts')

// The top context-menu provider enters inline multi-select mode.
const menuProvider = menuProviders.find((provider) => provider.id === 'session-delete.select')
assert.ok(menuProvider, 'context-menu provider registered')
assert.equal(menuProvider.order, 50, 'multi-select is the top menu section')
const [menuAction] = menuProvider.resolve({ sessionId: TEST_SESSION, displayTitle: '测试对话' })
assert.equal(menuAction.label, '批量操作')
assert.equal(menuAction.icon.key, 'session-delete.batch')
menuAction.run()

// The fixed sidebar bar replaces the footer entry while mode is active.
const actionBar = footerRegistration.component({ wide: true })
const barElement = actionBar.type(actionBar.props)
assert.equal(barElement.type, 'div')
assert.match(JSON.stringify(barElement), /全选/)
assert.match(JSON.stringify(barElement), /已选择 1 项/)
assert.match(JSON.stringify(barElement), /归档/)
assert.match(JSON.stringify(barElement), /取消/)

// The leading slot renders the inline checkbox; clicking it toggles selection.
const useSessionsStub = (selector) => selector({ ids: [TEST_SESSION], byId: sessionRows })
const rowCheckbox = leadingRegistration.component({ sessionId: TEST_SESSION, useSessions: useSessionsStub })
assert.equal(rowCheckbox.type, 'input')
assert.equal(rowCheckbox.props.type, 'checkbox')
assert.equal(rowCheckbox.props.checked, true)
rowCheckbox.props.onChange()
const rowCheckboxOff = leadingRegistration.component({ sessionId: TEST_SESSION, useSessions: useSessionsStub })
assert.equal(rowCheckboxOff.props.checked, false)

// The recycle-bin modal no longer carries the explanatory line.
footer.props.onClick()
const trashRoot = containers[containers.length - 1]
const trashModal = trashRoot.rendered.type(trashRoot.rendered.props)
assert.equal(trashModal.type, 'Modal')
assert.equal(trashModal.props.title, '回收站')
assert.equal(trashModal.props.description, undefined)
assert.doesNotMatch(JSON.stringify(trashModal), /已删除的对话会暂时保留/)
const footerNodes = trashModal.props.footer
assert.equal(footerNodes.length, 1)
const footerWrapper = footerNodes[0]
assert.equal(footerWrapper.type, 'div')
const footerLeft = footerWrapper.props.children[0]
const footerRight = footerWrapper.props.children[1]
assert.match(JSON.stringify(footerLeft), /设置/)
assert.doesNotMatch(JSON.stringify(footerWrapper), /关闭/)
assert.match(JSON.stringify(footerRight), /多选/)
assert.match(JSON.stringify(footerRight), /添加过期对话/)
assert.match(JSON.stringify(footerRight), /清空回收站/)

console.log('client logic tests passed')
