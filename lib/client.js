/**
 * Browser half of the DSH “delete conversation” plugin.
 *
 * It contributes:
 *   - a red 删除 row to every conversation's “…” menu (moves the conversation
 *     into the Host recycle bin);
 *   - a 回收站 button in the sidebar footer that opens the recycle-bin modal,
 *     where entries can be restored or permanently purged.
 */
window.__ModuleLoader__.load({
  id: 'dsh-plugin-session-delete',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const React = require('react')
    const { createRoot } = require('react-dom/client')
    const { Button, IconTrashOutlineRegular, MenuItemButton, Modal } = require(
      '@deepseek-ai/dsh-client-ui-primitives',
    )

    const h = React.createElement
    const { useEffect, useState } = React
    const DANGER = 'var(--dsw-alias-state-error-primary)'
    const DEFAULT_CLEANUP_SETTINGS = Object.freeze({
      autoCleanup: true,
      thresholdDays: 30,
      basis: 'lastActivity',
      skipPinned: true,
      skipArchived: true,
      skipBlank: true,
    })
    const TRASH_EVENT = 'dsh-session-delete:trash-changed'
    const STYLE_ID = 'dsh-plugin-session-delete/styles'

    let style = document.querySelector(`style[data-plugin-css="${STYLE_ID}"]`)
    if (style === null) {
      style = document.createElement('style')
      style.dataset.plugin = 'dsh-plugin-session-delete'
      style.dataset.pluginCss = STYLE_ID
      document.head.append(style)
    }
    style.textContent = `
        .dsh-sd-footer {
          position: relative;
          display: flex;
          align-items: center;
          gap: 8px;
          box-sizing: border-box;
          width: 100%;
          min-height: 36px;
          margin: 0 2px;
          padding: 7px 8px;
          border: 0;
          border-radius: var(--dsw-radius-md, 8px);
          background: transparent;
          color: var(--dsw-alias-label-primary, #e6e6e6);
          font: inherit;
          font-size: 14px;
          line-height: 22px;
          text-align: left;
          cursor: pointer;
        }
        .dsh-sd-footer:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.08)); }
        .dsh-sd-footer:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, #4d6bfe); outline-offset: -2px; }
        .dsh-sd-footer[data-wide="false"] { width: 36px; height: 36px; min-height: 36px; justify-content: center; margin: 0; padding: 0; }
        .dsh-sd-footer svg { flex: none; }
        .dsh-sd-footer-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .dsh-sd-badge {
          position: absolute;
          top: 2px;
          right: 4px;
          min-width: 16px;
          height: 16px;
          padding: 0 4px;
          border-radius: 8px;
          background: var(--dsw-alias-state-business-primary, #4d6bfe);
          color: #fff;
          font-size: 10px;
          line-height: 16px;
          text-align: center;
        }
        .dsh-sd-footer[data-wide="false"] .dsh-sd-badge { top: 0; right: 0; }
        .dsh-sd-trash-list { display: flex; flex-direction: column; gap: 0; max-height: 46vh; margin: 0; padding: 0 2px; overflow: auto; list-style: none; }
        .dsh-sd-trash-row { display: flex; gap: 10px; align-items: center; justify-content: space-between; padding: 10px 4px; border: 0; border-bottom: 0.5px solid var(--dsw-alias-border-l4, rgba(255,255,255,.14)); border-radius: 0; }
        .dsh-sd-trash-row:last-child { border-bottom: 0; }
        .dsh-sd-trash-row:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.06)); border-radius: var(--dsw-radius-sm, 6px); }
        .dsh-sd-trash-main { min-width: 0; flex: 1; }
        .dsh-sd-trash-title { overflow: hidden; color: var(--dsw-alias-label-primary, #e6e6e6); font-size: 13px; line-height: 19px; text-overflow: ellipsis; white-space: nowrap; }
        .dsh-sd-trash-meta { color: var(--dsw-alias-label-tertiary, #8a8a8a); font-size: 11px; line-height: 17px; }
        .dsh-sd-trash-actions { display: flex; flex: none; gap: 4px; }
        .dsh-sd-link { padding: 5px 8px; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-link, #6f9bff); font-size: 12px; line-height: 18px; cursor: pointer; }
        .dsh-sd-link:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.08)); }
        .dsh-sd-link:disabled { color: var(--dsw-alias-label-dimmed, #666); cursor: default; }
        .dsh-sd-link.dsh-sd-danger { color: ${DANGER}; }
        .dsh-sd-status { color: var(--dsw-alias-label-secondary, #b0b0b0); font-size: 12px; line-height: 18px; }
        .dsh-sd-error { color: ${DANGER}; font-size: 12px; line-height: 18px; }
        .dsh-sd-empty { padding: 24px 8px; color: var(--dsw-alias-label-tertiary, #8a8a8a); font-size: 13px; line-height: 20px; text-align: center; }
        .dsh-sd-toolbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-height: 24px; }
        .dsh-sd-toolbar-spacer { flex: 1; }
        .dsh-sd-tool { padding: 3px 6px; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-link, #6f9bff); font-size: 12px; line-height: 18px; cursor: pointer; }
        .dsh-sd-tool:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.08)); }
        .dsh-sd-tool:disabled { color: var(--dsw-alias-label-dimmed, #666); cursor: default; }
        .dsh-sd-tool.dsh-sd-danger { color: ${DANGER}; }
        .dsh-sd-multi-list { display: flex; flex-direction: column; gap: 2px; max-height: 46vh; overflow: auto; }
        .dsh-sd-select-row { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 6px; }
        .dsh-sd-select-row:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.06)); }
        .dsh-sd-select-row[data-disabled="true"] { opacity: .55; }
        .dsh-sd-select-title { flex: 1; min-width: 0; overflow: hidden; color: var(--dsw-alias-label-primary, #e6e6e6); font-size: 13px; line-height: 19px; text-overflow: ellipsis; white-space: nowrap; }
        .dsh-sd-select-meta { flex: none; color: var(--dsw-alias-label-tertiary, #8a8a8a); font-size: 11px; line-height: 17px; }
        .dsh-sd-checkbox { flex: none; width: 15px; height: 15px; margin: 0; accent-color: var(--dsw-alias-state-business-primary, #4d6bfe); cursor: pointer; }
        .dsh-sd-row-check { width: 14px; height: 14px; margin: 0; accent-color: var(--dsw-alias-state-business-primary, #4d6bfe); cursor: pointer; }
        .dsh-sd-selectall { display: inline-flex; align-items: center; gap: 6px; color: var(--dsw-alias-label-secondary, #b0b0b0); font-size: 12px; line-height: 18px; cursor: pointer; }
        .dsh-sd-selected-count { margin-left: auto; color: var(--dsw-alias-label-secondary, #b0b0b0); font-size: 12px; line-height: 18px; text-align: right; white-space: nowrap; }
        .dsh-sd-multi-toolbar { justify-content: space-between; }
        .dsh-sd-select-bar { display: flex; flex-direction: column; flex: 1 1 100%; gap: 6px; box-sizing: border-box; width: 100%; min-width: 0; padding: 8px 16px 7px; border-top: 0.5px solid var(--dsw-alias-border-l4, rgba(255,255,255,.14)); background: var(--dsw-alias-bg-elevated, transparent); font: inherit; }
        .dsh-sd-select-bar-row { display: flex; align-items: center; gap: 8px; min-width: 0; }
        .dsh-sd-select-bar-actions { gap: 4px; }
        .dsh-sd-bar-btn { display: inline-flex; flex: 1 1 0; align-items: center; justify-content: center; box-sizing: border-box; min-width: 0; min-height: 34px; padding: 7px 10px; border: 0; border-radius: var(--dsw-radius-sm, 6px); background: transparent; color: var(--dsw-alias-label-primary, #e6e6e6); font: inherit; font-size: 12px; line-height: 18px; white-space: nowrap; cursor: pointer; }
        .dsh-sd-bar-btn:first-child { justify-content: flex-start; padding-left: 0; color: var(--dsw-alias-label-secondary, #b0b0b0); }
        .dsh-sd-bar-btn:last-child { justify-content: flex-end; padding-right: 0; }
        .dsh-sd-bar-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.08)); }
        .dsh-sd-bar-btn:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, #4d6bfe); outline-offset: -2px; }
        .dsh-sd-bar-btn:disabled { color: var(--dsw-alias-label-dimmed, #666); cursor: default; }
        .dsh-sd-bar-btn.dsh-sd-danger { color: ${DANGER}; }
        .dsh-sd-bar-btn.dsh-sd-danger:disabled { color: var(--dsw-alias-label-dimmed, #666); }
        .dsh-sd-select-notice { color: var(--dsw-alias-label-secondary, #b0b0b0); font-size: 11px; line-height: 16px; }
        .dsh-sd-select-error { color: ${DANGER}; font-size: 11px; line-height: 16px; }
        .dsh-sd-menu-batch-icon { display: inline-flex; align-items: center; justify-content: center; }
        button[role="menuitem"]:has(.dsh-sd-menu-batch-icon) { border-bottom: 0.5px solid var(--dsw-alias-border-l4, rgba(255,255,255,.14)); border-bottom-left-radius: 0; border-bottom-right-radius: 0; }
        .dsh-sd-modal-footer { display: flex; flex: 1 1 auto; align-items: center; justify-content: space-between; gap: 8px; width: 100%; min-width: 0; }
        .dsh-sd-modal-footer-right { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap; margin-left: auto; }
        .dsh-sd-settings { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
        .dsh-sd-option { display: inline-flex; align-items: center; gap: 7px; color: var(--dsw-alias-label-primary, #e6e6e6); font: inherit; font-size: 13px; line-height: 19px; cursor: pointer; }
        .dsh-sd-options-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 18px; }
        .dsh-sd-field-label { color: var(--dsw-alias-label-secondary, #b0b0b0); font-size: 12px; line-height: 18px; }
        .dsh-sd-field-line { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 8px; }
        .dsh-sd-stepper { display: inline-flex; align-items: center; gap: 12px; }
        .dsh-sd-step-btn { display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; width: 34px; height: 34px; padding: 0; border: 0.5px solid var(--dsw-alias-border-l4, rgba(255,255,255,.28)); border-radius: 9px; background: transparent; color: var(--dsw-alias-label-primary, #e6e6e6); font: inherit; font-size: 20px; font-weight: 400; line-height: 1; cursor: pointer; }
        .dsh-sd-step-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.08)); }
        .dsh-sd-step-btn:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, #4d6bfe); outline-offset: -2px; }
        .dsh-sd-step-btn:disabled { color: var(--dsw-alias-label-dimmed, #666); border-color: var(--dsw-alias-border-l4, rgba(255,255,255,.14)); cursor: default; }
        .dsh-sd-stepper-box { display: inline-flex; align-items: center; justify-content: center; gap: 4px; box-sizing: border-box; height: 34px; min-width: 88px; padding: 0 10px; border: 0.5px solid var(--dsw-alias-border-l4, rgba(255,255,255,.28)); border-radius: 9px; background: transparent; color: var(--dsw-alias-label-primary, #e6e6e6); }
        .dsh-sd-stepper-box:focus-within { border-color: var(--dsw-focus-ring-color, #4d6bfe); box-shadow: 0 0 0 1px var(--dsw-focus-ring-color, #4d6bfe); }
        .dsh-sd-stepper-input { appearance: textfield; -moz-appearance: textfield; width: 48px; min-width: 0; padding: 0; border: 0; outline: 0; background: transparent; color: inherit; font: inherit; font-size: 16px; line-height: 24px; text-align: right; font-variant-numeric: tabular-nums; }
        .dsh-sd-stepper-input::-webkit-inner-spin-button, .dsh-sd-stepper-input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
        .dsh-sd-stepper-unit { color: var(--dsw-alias-label-secondary, #b0b0b0); font-size: 13px; line-height: 20px; white-space: nowrap; }
        .dsh-sd-radio { flex: none; width: 14px; height: 14px; margin: 0; accent-color: var(--dsw-alias-state-business-primary, #4d6bfe); cursor: pointer; }
        .dsh-sd-radio:disabled { cursor: default; }
        .dsh-sd-help { display: inline-flex; flex: none; align-items: center; justify-content: center; width: 16px; height: 16px; margin-left: 2px; border: 0.5px solid var(--dsw-alias-border-l4, rgba(255,255,255,.24)); border-radius: 50%; color: var(--dsw-alias-label-tertiary, #8a8a8a); font-size: 11px; line-height: 16px; cursor: help; user-select: none; }
        .dsh-sd-settings-note { color: var(--dsw-alias-label-tertiary, #8a8a8a); font-size: 11px; line-height: 16px; }
        .dsh-sd-wide-modal[role="dialog"] { width: min(720px, calc(100vw - 32px)); max-height: 66.667vh; max-height: 66.667dvh; gap: 16px; }
        .dsh-sd-wide-content { flex: 1 1 auto; min-height: 0; }
        .dsh-sd-trash-content { overflow: hidden; }
        .dsh-sd-trash-content > div:last-child { flex: 1 1 auto; min-height: 0; margin-top: 0; overflow: hidden; }
        .dsh-sd-settings-content { overflow: hidden; }
        .dsh-sd-settings-content > div:last-child { flex: 1 1 auto; min-height: 0; overflow-y: auto; }
        .dsh-sd-trash-summary { margin-bottom: 12px; }
        .dsh-sd-trash-content .dsh-sd-trash-list { flex: 1 1 auto; min-height: 0; max-height: none; overflow-y: auto; }
      `

    /**
     * The DSH locale service is authoritative once available; the browser
     * languages are only a fallback for the first paint. Reading the document
     * `<html lang>` first is wrong: the shell ships `lang="en"` and sets it to
     * the real locale asynchronously, which made an early-loaded plugin stick
     * to English after a restart.
     */
    /** A check-square glyph for the multi-select controls. */
    function CheckSquareIcon({ size = 16 }) {
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
        },
        h('rect', { x: 3, y: 3, width: 18, height: 18, rx: 4 }),
        h('path', { d: 'M8 12l3 3 5-6' }),
      )
    }

    /** A marker span lets our CSS add the separator below the batch row. */
    function BatchMenuIcon() {
      return h('span', { className: 'dsh-sd-menu-batch-icon' }, h(CheckSquareIcon, { size: 14 }))
    }

    function DeleteMenuIcon() {
      return h(IconTrashOutlineRegular, { size: 14, style: { color: DANGER } })
    }

    let localeService
    function isChinese() {
      try {
        const snapshot = localeService?.getLocale?.() ?? localeService?.getSnapshot?.()
        const active = snapshot?.active
        const id = typeof active?.id === 'string'
          ? active.id
          : typeof snapshot?.id === 'string' ? snapshot.id : undefined
        if (id !== undefined) return id.toLowerCase().startsWith('zh')
      } catch {
        // Fall through to the browser language.
      }
      const candidates = []
      if (Array.isArray(navigator.languages)) candidates.push(...navigator.languages)
      if (navigator.language) candidates.push(navigator.language)
      if (document.documentElement.lang) candidates.push(document.documentElement.lang)
      return candidates.some((value) => String(value).toLowerCase().startsWith('zh'))
    }

    const zh = {
      menu: '删除',
      menuMulti: '批量操作',
      archive: '归档',
      archiveFailed: '{n} 个归档失败：{names}',
      unavailable: '当前 DSH 版本无法执行该操作。',
      title: '删除对话',
      description: '“{title}”将被移入回收站，可随时恢复或彻底删除。已安装的插件、S 盘插件目录和安装脚本不受影响。',
      cancel: '取消',
      confirm: '移入回收站',
      deleting: '正在移动…',
      fallbackTitle: '未命名对话',
      live: '该对话仍在 Harness 中打开或运行。请先切换到其他对话，或停止正在进行的回答后再删除。',
      busy: '无法移动：该对话的文件仍被 Harness 占用。请重启 Harness 后重试。',
      notFound: '找不到该对话，它可能已被删除。',
      failed: '操作失败，请稍后重试。',
      close: '关闭',
      trash: '回收站',
      trashTitle: '回收站',
      restore: '恢复',
      purge: '彻底删除',
      confirmPurge: '确认彻底删除',
      empty: '清空回收站',
      confirmEmpty: '确认清空',
      loading: '正在读取回收站…',
      emptyTrash: '回收站是空的。',
      restored: '已恢复到对话列表。',
      restoreExists: '原会话目录已存在，无法恢复。',
      trashCorrupt: '这条回收站记录已损坏。',
      trashNoPayload: '这条记录没有可恢复的会话文件。',
      trashNotFound: '回收站里找不到这条记录。',
      sizeUnknown: '大小未知',
      count: '共 {n} 条，合计 {size}',
      closeTrash: '关闭',
      settings: '设置',
      addExpired: '添加过期对话',
      addExpiredBusy: '正在查找…',
      expiredAdded: '已添加 {n} 个过期对话到回收站。',
      expiredFailed: '有 {n} 个过期对话未能移动。',
      noExpired: '没有符合条件的过期对话。',
      settingsTitle: '自动清理设置',
      restoreDefaults: '恢复默认',
      autoCleanup: '启动 DSH 时自动清理过期对话',
      autoCleanupHelp: '每次启动 DSH 自动执行一次。',
      threshold: '过期阈值',
      days: '天',
      thresholdDecrease: '减少 1 天',
      thresholdIncrease: '增加 1 天',
      basis: '判断依据',
      basisLastActivity: '最后一次活动时间',
      basisArchiveCycle: '归档周期结束自动删除',
      archiveBasisNote: '按进入归档状态后的天数计算；此模式只处理已归档对话。',
      skipOnExpire: '清理时跳过',
      skipPinned: '置顶对话',
      skipArchived: '已归档对话',
      skipBlank: '空白对话',
      save: '保存设置',
      saving: '正在保存…',
      invalidThreshold: '过期天数需为 1–3650 的整数。',
      settingsLoadFailed: '读取设置失败。',
      settingsSaveFailed: '保存设置失败。',
      loadingSettings: '正在读取设置…',
      multiSelect: '多选',
      multiExit: '取消',
      multiDeleteTitle: '多选删除对话',
      multiDeleteHint: '勾选要移入回收站的对话；运行中的对话不可选择。',
      selectAll: '全选',
      selectNone: '取消全选',
      selectedCount: '已选择 {n} 项',
      selectedCountSize: '已选择 {n} 项 · 合计 {size}',
      deleteSelected: '移入回收站 ({n})',
      running: '运行中',
      multiDeleting: '正在删除 {done}/{total}…',
      multiDeleteDone: '已移入回收站 {n} 个对话。',
      multiDeleteFailed: '{n} 个删除失败：{names}',
      multiDeletePartial: '已删除 {ok} 个，{fail} 个失败：{names}',
      noDeletable: '没有可删除的对话。',
      chooseTitle: '选择“{title}”',
      restoreSelected: '恢复所选 ({n})',
      purgeSelected: '彻底删除所选 ({n})',
      confirmPurgeSelected: '确认删除所选 ({n})',
      restoredMany: '已恢复 {n} 个对话。',
      restoreSomeFailed: '已恢复 {ok} 个，{fail} 个失败：{names}',
      purgedMany: '已彻底删除 {n} 个对话。',
      purgeSomeFailed: '已删除 {ok} 个，{fail} 个失败：{names}',
    }

    const en = {
      menu: 'Delete',
      menuMulti: 'Batch actions',
      archive: 'Archive',
      archiveFailed: '{n} failed to archive: {names}',
      unavailable: 'This action is unavailable in the current DSH version.',
      title: 'Delete conversation',
      description: '“{title}” will be moved to the recycle bin, where it can be restored or permanently deleted. Installed plugins, the S: plugin folder, and installer scripts are not affected.',
      cancel: 'Cancel',
      confirm: 'Move to recycle bin',
      deleting: 'Moving…',
      fallbackTitle: 'Untitled conversation',
      live: 'This conversation is still open or running in Harness. Switch to another conversation or stop the reply first.',
      busy: 'Cannot move: Harness still holds this conversation’s files. Restart Harness and try again.',
      notFound: 'This conversation could not be found; it may already be deleted.',
      failed: 'The operation failed. Try again.',
      close: 'Close',
      trash: 'Recycle bin',
      trashTitle: 'Recycle bin',
      restore: 'Restore',
      purge: 'Delete permanently',
      confirmPurge: 'Confirm permanent delete',
      empty: 'Empty recycle bin',
      confirmEmpty: 'Confirm empty',
      loading: 'Loading recycle bin…',
      emptyTrash: 'The recycle bin is empty.',
      restored: 'Restored to the conversation list.',
      restoreExists: 'The original session folder already exists; cannot restore.',
      trashCorrupt: 'This recycle-bin record is corrupt.',
      trashNoPayload: 'This record has no restorable session files.',
      trashNotFound: 'This record is no longer in the recycle bin.',
      sizeUnknown: 'Unknown size',
      count: '{n} entries, {size} total',
      closeTrash: 'Close',
      settings: 'Settings',
      addExpired: 'Add expired',
      addExpiredBusy: 'Scanning…',
      expiredAdded: 'Added {n} expired conversations to the recycle bin.',
      expiredFailed: '{n} expired conversations could not be moved.',
      noExpired: 'No expired conversations found.',
      settingsTitle: 'Auto-cleanup settings',
      restoreDefaults: 'Restore defaults',
      autoCleanup: 'Clean up expired conversations on DSH startup',
      autoCleanupHelp: 'Runs once each time DSH starts.',
      threshold: 'Expiry threshold',
      days: 'days',
      thresholdDecrease: 'Decrease by 1 day',
      thresholdIncrease: 'Increase by 1 day',
      basis: 'Basis',
      basisLastActivity: 'Last activity time',
      basisArchiveCycle: 'End of archive cycle',
      archiveBasisNote: 'Counts days since entering the archive; only archived conversations are considered.',
      skipOnExpire: 'Skip during cleanup',
      skipPinned: 'Pinned conversations',
      skipArchived: 'Archived conversations',
      skipBlank: 'Blank conversations',
      save: 'Save settings',
      saving: 'Saving…',
      invalidThreshold: 'Threshold must be an integer from 1 to 3650.',
      settingsLoadFailed: 'Could not load settings.',
      settingsSaveFailed: 'Could not save settings.',
      loadingSettings: 'Loading settings…',
      multiSelect: 'Select',
      multiExit: 'Cancel',
      multiDeleteTitle: 'Delete multiple conversations',
      multiDeleteHint: 'Choose conversations to move to the recycle bin. Running conversations cannot be selected.',
      selectAll: 'Select all',
      selectNone: 'Clear selection',
      selectedCount: '{n} selected',
      selectedCountSize: '{n} selected · {size} total',
      deleteSelected: 'Move to recycle bin ({n})',
      running: 'Running',
      multiDeleting: 'Deleting {done}/{total}…',
      multiDeleteDone: 'Moved {n} conversations to the recycle bin.',
      multiDeleteFailed: '{n} failed: {names}',
      multiDeletePartial: 'Deleted {ok}, {fail} failed: {names}',
      noDeletable: 'There are no deletable conversations.',
      chooseTitle: 'Select “{title}”',
      restoreSelected: 'Restore selected ({n})',
      purgeSelected: 'Delete selected ({n})',
      confirmPurgeSelected: 'Confirm delete selected ({n})',
      restoredMany: 'Restored {n} conversations.',
      restoreSomeFailed: '{ok} restored, {fail} failed: {names}',
      purgedMany: 'Permanently deleted {n} conversations.',
      purgeSomeFailed: '{ok} deleted, {fail} failed: {names}',
    }

    /** Property access resolves against the current locale at render time. */
    const t = new Proxy({}, {
      get(_target, key) {
        return (isChinese() ? zh : en)[key]
      },
    })

    /** Re-render one component when the DSH locale changes. */
    function useLocaleTick() {
      const [, setTick] = useState(0)
      useEffect(() => {
        if (typeof localeService?.subscribe !== 'function') return undefined
        return localeService.subscribe(() => setTick((value) => value + 1))
      }, [])
    }

    /** Map the Host's stable failure codes onto localized copy. */
    function failureText(code) {
      if (code === 'session-live') return t.live
      if (code === 'session-busy') return t.busy
      if (code === 'session-not-found') return t.notFound
      if (code === 'restore-target-exists') return t.restoreExists
      if (code === 'trash-corrupt') return t.trashCorrupt
      if (code === 'trash-no-payload') return t.trashNoPayload
      if (code === 'trash-not-found') return t.trashNotFound
      return t.failed
    }

    /** Format a byte count compactly. */
    function formatSize(bytes) {
      if (!Number.isFinite(bytes) || bytes <= 0) return t.sizeUnknown
      if (bytes < 1024) return `${String(bytes)} B`
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
      return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    }

    /** Format a timestamp with the page locale. */
    function formatTime(value) {
      const date = new Date(value)
      return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString()
    }

    /** Read the Host recycle-bin list. */
    async function fetchTrash() {
      const response = await fetch('/api/session-delete/trash', { method: 'GET' })
      let payload
      try {
        payload = await response.json()
      } catch {
        payload = undefined
      }
      if (!response.ok || payload?.ok !== true) throw new Error(failureText(payload?.code))
      return payload
    }

    /** Post one recycle-bin action. */
    async function postTrash(path, body) {
      const response = await fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body ?? {}),
      })
      let payload
      try {
        payload = await response.json()
      } catch {
        payload = undefined
      }
      if (!response.ok || payload?.ok !== true) throw new Error(failureText(payload?.code))
      return payload
    }

    /** Read automatic-cleanup settings from the Host. */
    async function fetchSettings() {
      const response = await fetch('/api/session-delete/settings', { method: 'GET' })
      let payload
      try {
        payload = await response.json()
      } catch {
        payload = undefined
      }
      if (!response.ok || payload?.ok !== true || payload?.settings === undefined) {
        throw new Error(payload?.message || t.settingsLoadFailed)
      }
      return payload.settings
    }

    /** Persist automatic-cleanup settings on the Host. */
    async function postSettings(settings) {
      const response = await fetch('/api/session-delete/settings', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(settings),
      })
      let payload
      try {
        payload = await response.json()
      } catch {
        payload = undefined
      }
      if (!response.ok || payload?.ok !== true) {
        throw new Error(payload?.message || t.settingsSaveFailed)
      }
      return payload.settings
    }

    /** Notify the footer badge that the recycle bin changed. */
    function announceTrashChange() {
      window.dispatchEvent(new Event(TRASH_EVENT))
    }

    /** DSH's uiWorkspace service, used for the existing archive operation. */
    let archiveService

    /**
     * Shared state for the sidebar multi-select mode. Only idle sessions mount
     * the leading slot, so `selectableRows` holds exactly the rows that show a
     * checkbox.
     */
    const selectableRows = new Map()
    const selection = {
      active: false,
      selected: new Map(),
      busy: false,
      notice: null,
      error: null,
      snapshot: { active: false, ids: [], count: 0, busy: false, notice: null, error: null },
      listeners: new Set(),
      publish() {
        this.snapshot = {
          active: this.active,
          ids: [...this.selected.keys()],
          count: this.selected.size,
          busy: this.busy,
          notice: this.notice,
          error: this.error,
        }
        for (const listener of [...this.listeners]) listener()
      },
      subscribe(listener) {
        this.listeners.add(listener)
        return () => this.listeners.delete(listener)
      },
      enter(sessionId, title) {
        if (this.busy) return
        this.active = true
        this.selected = new Map(sessionId ? [[sessionId, title || sessionId]] : [])
        this.notice = null
        this.error = null
        this.publish()
      },
      cancel() {
        if (this.busy) return
        this.active = false
        this.selected = new Map()
        this.notice = null
        this.error = null
        this.publish()
      },
      toggle(sessionId, title) {
        if (this.busy) return
        if (this.selected.has(sessionId)) this.selected.delete(sessionId)
        else this.selected.set(sessionId, title || sessionId)
        this.notice = null
        this.error = null
        this.publish()
      },
      toggleAll(rows) {
        if (this.busy) return
        const all = rows.size > 0 && [...rows.keys()].every((id) => this.selected.has(id))
        this.selected = all ? new Map() : new Map(rows)
        this.notice = null
        this.error = null
        this.publish()
      },
    }

    function useSelectionSnapshot() {
      const [snap, setSnap] = useState(selection.snapshot)
      useEffect(() => selection.subscribe(() => setSnap(selection.snapshot)), [])
      return snap
    }

    function registerSelectableRow(sessionId, title) {
      const previous = selectableRows.get(sessionId)
      if (previous === title) return
      selectableRows.set(sessionId, title)
      if (selection.selected.has(sessionId) && selection.selected.get(sessionId) !== title) {
        selection.selected.set(sessionId, title)
        selection.publish()
      } else if (selection.active && previous === undefined) {
        selection.publish()
      }
    }

    function unregisterSelectableRow(sessionId) {
      if (selectableRows.delete(sessionId) && selection.active) selection.publish()
    }

    /** Return the sidebar conversation id of a DOM row, if this is one. */
    function rowSessionId(target) {
      const row = target?.closest?.('[data-row-key^="session:"]')
      if (row === null || row === undefined) return { row: undefined, sessionId: undefined }
      return { row, sessionId: row.getAttribute('data-row-key').slice('session:'.length) }
    }

    /**
     * In multi-select mode a click anywhere on a selectable row toggles it
     * instead of opening the conversation. The DSH row stays untouched; the
     * capture listener runs before its own click handler.
     */
    function onSelectionClick(event) {
      if (!selection.active || selection.busy || event.defaultPrevented) return
      const { row, sessionId } = rowSessionId(event.target)
      if (row === undefined || sessionId === undefined) return
      if (event.target.closest?.('.dsh-sd-row-check')) return
      if (!selectableRows.has(sessionId) && !selection.selected.has(sessionId)) return
      event.preventDefault()
      event.stopPropagation()
      // The first click already toggled this row; a double click must not
      // toggle it back or reach the row's own double-click rename handler.
      if (event.detail > 1) return
      selection.toggle(sessionId, selectableRows.get(sessionId) || sessionId)
    }

    /** Block the row title's mousedown arm-rename while selecting. */
    function onSelectionMouseDown(event) {
      if (!selection.active || selection.busy || event.defaultPrevented) return
      const { row, sessionId } = rowSessionId(event.target)
      if (row === undefined || sessionId === undefined) return
      if (event.target.closest?.('.dsh-sd-row-check')) return
      if (!selectableRows.has(sessionId) && !selection.selected.has(sessionId)) return
      // Do not preventDefault: the checkbox and focus behavior still need the
      // click, only the DSH row's React mousedown handler must not run.
      event.stopPropagation()
    }

    /** Swallow double click so it cannot open rename while selecting. */
    function onSelectionDoubleClick(event) {
      if (!selection.active || selection.busy || event.defaultPrevented) return
      const { row, sessionId } = rowSessionId(event.target)
      if (row === undefined || sessionId === undefined) return
      if (event.target.closest?.('.dsh-sd-row-check')) return
      if (!selectableRows.has(sessionId) && !selection.selected.has(sessionId)) return
      event.preventDefault()
      event.stopPropagation()
    }

    /** Enter/Space on a focused row toggles it too while selecting. */
    function onSelectionKeyDown(event) {
      if (!selection.active || selection.busy) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        selection.cancel()
        return
      }
      if (event.key !== 'Enter' && event.key !== ' ') return
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      const { row, sessionId } = rowSessionId(event.target)
      if (row === undefined || sessionId === undefined || event.target !== row) return
      if (!selectableRows.has(sessionId)) return
      event.preventDefault()
      event.stopPropagation()
      selection.toggle(sessionId, selectableRows.get(sessionId) || sessionId)
    }

    /** Leading-slot checkbox that appears in the existing sidebar rows. */
    function SessionRowCheckbox({ sessionId, useSessions }) {
      useSelectionSnapshot()
      useLocaleTick()
      const list = typeof useSessions === 'function' ? useSessions((state) => state) : undefined
      const title = list?.byId?.[sessionId]?.displayTitle || sessionId
      useEffect(() => {
        registerSelectableRow(sessionId, title)
        return () => unregisterSelectableRow(sessionId)
      }, [sessionId, title])
      if (!selection.active) return null
      return h('input', {
        type: 'checkbox',
        className: 'dsh-sd-row-check',
        checked: selection.selected.has(sessionId),
        'aria-label': t.chooseTitle.replace('{title}', title),
        title: t.chooseTitle.replace('{title}', title),
        onChange: () => selection.toggle(sessionId, title),
        onClick: (event) => event.stopPropagation(),
      })
    }

    async function deleteSelected() {
      if (selection.busy || selection.selected.size === 0) return
      const entries = [...selection.selected.entries()]
      selection.busy = true
      selection.notice = null
      selection.error = null
      selection.publish()
      const failed = []
      let succeeded = 0
      for (const [sessionId, title] of entries) {
        try {
          const response = await fetch('/api/session-delete', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ sessionId, title }),
          })
          let payload
          try {
            payload = await response.json()
          } catch {
            payload = undefined
          }
          if (!response.ok || payload?.ok !== true) {
            failed.push({ sessionId, title, message: failureText(payload?.code) })
          } else {
            succeeded++
          }
        } catch (reason) {
          failed.push({ sessionId, title, message: reason instanceof Error ? reason.message : String(reason) })
        }
      }
      if (succeeded > 0) announceTrashChange()
      selection.busy = false
      if (failed.length === 0) {
        selection.active = false
        selection.selected = new Map()
        selection.notice = null
        selection.error = null
        selection.publish()
        return
      }
      selection.selected = new Map(failed.map((item) => [item.sessionId, item.title]))
      const names = failed.map((item) => item.title).join('、')
      selection.error = (
        succeeded > 0 ? t.multiDeletePartial : t.multiDeleteFailed
      )
        .replace('{n}', String(failed.length))
        .replace('{ok}', String(succeeded))
        .replace('{fail}', String(failed.length))
        .replace('{names}', names)
      selection.publish()
    }

    async function archiveSelected() {
      if (selection.busy || selection.selected.size === 0) return
      if (typeof archiveService?.archiveSession !== 'function') {
        selection.error = t.unavailable
        selection.publish()
        return
      }
      const entries = [...selection.selected.entries()]
      selection.busy = true
      selection.notice = null
      selection.error = null
      selection.publish()
      const failed = []
      for (const [sessionId, title] of entries) {
        try {
          await archiveService.archiveSession(sessionId)
        } catch (reason) {
          failed.push({ sessionId, title, message: reason instanceof Error ? reason.message : String(reason) })
        }
      }
      selection.busy = false
      if (failed.length === 0) {
        selection.active = false
        selection.selected = new Map()
        selection.notice = null
        selection.error = null
        selection.publish()
        return
      }
      selection.selected = new Map(failed.map((item) => [item.sessionId, item.title]))
      selection.error = t.archiveFailed
        .replace('{n}', String(failed.length))
        .replace('{names}', failed.map((item) => item.title).join('、'))
      selection.publish()
    }

    /** The two-line fixed action bar shown in the sidebar footer while selecting. */
    function SelectedActionBar({ wide }) {
      useSelectionSnapshot()
      useLocaleTick()
      const snap = selection.snapshot
      const allSelected =
        selectableRows.size > 0 && [...selectableRows.keys()].every((id) => selection.selected.has(id))
      return h(
        'div',
        { className: 'dsh-sd-select-bar', 'data-wide': wide ? 'true' : 'false' },
        h(
          'div',
          { className: 'dsh-sd-select-bar-row' },
          h(
            'label',
            { className: 'dsh-sd-selectall' },
            h('input', {
              type: 'checkbox',
              className: 'dsh-sd-checkbox',
              checked: allSelected,
              disabled: snap.busy || selectableRows.size === 0,
              onChange: () => selection.toggleAll(selectableRows),
            }),
            h('span', null, t.selectAll),
          ),
          h('span', { className: 'dsh-sd-selected-count' }, t.selectedCount.replace('{n}', String(snap.count))),
        ),
        h(
          'div',
          { className: 'dsh-sd-select-bar-row dsh-sd-select-bar-actions' },
          h(
            'button',
            { type: 'button', className: 'dsh-sd-bar-btn', disabled: snap.busy, onClick: () => selection.cancel() },
            t.cancel,
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-sd-bar-btn',
              disabled: snap.busy || snap.count === 0,
              onClick: () => void archiveSelected(),
            },
            t.archive,
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-sd-bar-btn dsh-sd-danger',
              disabled: snap.busy || snap.count === 0,
              onClick: () => void deleteSelected(),
            },
            t.menu,
          ),
        ),
        snap.error === null ? null : h('div', { className: 'dsh-sd-select-error', role: 'alert' }, snap.error),
        snap.notice === null ? null : h('div', { className: 'dsh-sd-select-notice', role: 'status' }, snap.notice),
      )
    }

    /** The delete confirmation; a successful move closes the dialog without a reload. */
    function DeleteDialog({ sessionId, displayTitle, onDone }) {
      useLocaleTick()
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const close = () => {
        if (!busy) onDone(false)
      }
      const confirm = async () => {
        if (busy) return
        setBusy(true)
        setError(null)
        try {
          const response = await fetch('/api/session-delete', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ sessionId, title: displayTitle }),
          })
          let payload
          try {
            payload = await response.json()
          } catch {
            payload = undefined
          }
          if (!response.ok || payload?.ok !== true) {
            setBusy(false)
            setError(failureText(payload?.code))
            return
          }
          announceTrashChange()
          onDone(true)
        } catch (reason) {
          setBusy(false)
          setError(reason instanceof Error ? reason.message : String(reason))
        }
      }
      return h(
        Modal,
        {
          open: true,
          onClose: close,
          closeLabel: t.close,
          title: t.title,
          description: t.description.replace('{title}', displayTitle || t.fallbackTitle),
          footer: [
            h(Button, { key: 'cancel', variant: 'outline', disabled: busy, onClick: close }, t.cancel),
            h(
              Button,
              { key: 'delete', variant: 'outline', disabled: busy, onClick: confirm },
              h('span', { style: { color: DANGER } }, busy ? t.deleting : t.confirm),
            ),
          ],
        },
        error === null
          ? null
          : h('div', { role: 'alert', className: 'dsh-sd-error' }, error),
      )
    }


    /** Automatic-cleanup settings, opened from the recycle-bin footer. */
    function SettingsDialog({ onExit, onBack, onSaved }) {
      useLocaleTick()
      const [state, setState] = useState({ loading: true, settings: null, saving: false, error: null })
      useEffect(() => {
        let alive = true
        fetchSettings()
          .then((settings) => {
            if (alive) setState({ loading: false, settings, saving: false, error: null })
          })
          .catch((reason) => {
            if (alive) {
              setState({
                loading: false,
                settings: null,
                saving: false,
                error: reason instanceof Error ? reason.message : t.settingsLoadFailed,
              })
            }
          })
        return () => {
          alive = false
        }
      }, [])

      const update = (patch) => {
        setState((current) =>
          current.settings === null
            ? current
            : { ...current, settings: { ...current.settings, ...patch }, error: null },
        )
      }

      const thresholdDays = state.settings === null
        ? 30
        : Number.isInteger(Number(state.settings.thresholdDays)) && Number(state.settings.thresholdDays) >= 1
          ? Number(state.settings.thresholdDays)
          : 30
      const adjustThreshold = (delta) => {
        update({ thresholdDays: Math.min(3650, Math.max(1, thresholdDays + delta)) })
      }

      const save = async () => {
        if (state.settings === null || state.saving) return
        const days = Number(state.settings.thresholdDays)
        if (!Number.isInteger(days) || days < 1 || days > 3650) {
          setState((current) => ({ ...current, error: t.invalidThreshold }))
          return
        }
        setState((current) => ({ ...current, saving: true, error: null }))
        try {
          await postSettings({ ...state.settings, thresholdDays: days })
          if (typeof onSaved === 'function') onSaved()
          else onBack()
        } catch (reason) {
          setState((current) => ({
            ...current,
            saving: false,
            error: reason instanceof Error ? reason.message : t.settingsSaveFailed,
          }))
        }
      }

      const handleModalClose = (event) => {
        if (state.saving) return
        const clickedBackdrop = event?.type === 'click' && event.currentTarget?.tagName !== 'BUTTON'
        if (clickedBackdrop) {
          if (typeof onExit === 'function') onExit()
        } else if (typeof onBack === 'function') {
          onBack()
        }
      }

      const restoreDefaults = () => {
        if (state.saving) return
        setState((current) => ({
          ...current,
          settings: { ...DEFAULT_CLEANUP_SETTINGS },
          error: null,
        }))
      }

      const body = []
      if (state.loading) {
        body.push(h('div', { key: 'loading', className: 'dsh-sd-status' }, t.loadingSettings))
      } else if (state.settings === null) {
        body.push(h('div', { key: 'error', className: 'dsh-sd-error', role: 'alert' }, state.error || t.settingsLoadFailed))
      } else {
        const settings = state.settings
        const archiveBasis = settings.basis === 'archiveCycle'
        body.push(
          h(
            'div',
            { key: 'settings', className: 'dsh-sd-settings' },
            h(
              'label',
              { className: 'dsh-sd-option' },
              h('input', {
                type: 'checkbox',
                className: 'dsh-sd-checkbox',
                checked: settings.autoCleanup === true,
                onChange: (event) => update({ autoCleanup: event.target.checked }),
              }),
              h('span', null, t.autoCleanup),
              h(
                'span',
                {
                  className: 'dsh-sd-help',
                  title: t.autoCleanupHelp,
                  'aria-label': t.autoCleanupHelp,
                  role: 'img',
                  onClick: (event) => {
                    event.preventDefault()
                    event.stopPropagation()
                  },
                },
                '?',
              ),
            ),
            h(
              'div',
              { className: 'dsh-sd-field-line' },
              h('span', { className: 'dsh-sd-field-label' }, `${t.threshold}：`),
              h(
                'div',
                { className: 'dsh-sd-stepper', role: 'group', 'aria-label': t.threshold },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-sd-step-btn',
                    disabled: state.saving || thresholdDays <= 1,
                    'aria-label': t.thresholdDecrease,
                    title: t.thresholdDecrease,
                    onClick: () => adjustThreshold(-1),
                  },
                  '−',
                ),
                h(
                  'label',
                  { className: 'dsh-sd-stepper-box' },
                  h('input', {
                    type: 'number',
                    min: 1,
                    max: 3650,
                    step: 1,
                    inputMode: 'numeric',
                    className: 'dsh-sd-stepper-input',
                    'aria-label': t.threshold,
                    value: String(settings.thresholdDays ?? ''),
                    onChange: (event) => update({ thresholdDays: event.target.value }),
                  }),
                  h('span', { className: 'dsh-sd-stepper-unit' }, t.days),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-sd-step-btn',
                    disabled: state.saving || thresholdDays >= 3650,
                    'aria-label': t.thresholdIncrease,
                    title: t.thresholdIncrease,
                    onClick: () => adjustThreshold(1),
                  },
                  '+',
                ),
              ),
            ),
            h(
              'div',
              { className: 'dsh-sd-field-line' },
              h('span', { className: 'dsh-sd-field-label' }, `${t.basis}：`),
              h(
                'label',
                { className: 'dsh-sd-option' },
                h('input', {
                  type: 'radio',
                  name: 'dsh-sd-basis',
                  className: 'dsh-sd-radio',
                  checked: settings.basis !== 'archiveCycle',
                  onChange: () => update({ basis: 'lastActivity' }),
                }),
                h('span', null, t.basisLastActivity),
              ),
              h(
                'label',
                { className: 'dsh-sd-option' },
                h('input', {
                  type: 'radio',
                  name: 'dsh-sd-basis',
                  className: 'dsh-sd-radio',
                  checked: archiveBasis,
                  onChange: () => update({ basis: 'archiveCycle' }),
                }),
                h('span', null, t.basisArchiveCycle),
              ),
            ),
            archiveBasis ? h('div', { className: 'dsh-sd-settings-note' }, t.archiveBasisNote) : null,
            h('div', { className: 'dsh-sd-field-label' }, `${t.skipOnExpire}：`),
            h(
              'div',
              { className: 'dsh-sd-options-row' },
              h(
                'label',
                { className: 'dsh-sd-option' },
                h('input', {
                  type: 'checkbox',
                  className: 'dsh-sd-checkbox',
                  checked: settings.skipPinned === true,
                  onChange: (event) => update({ skipPinned: event.target.checked }),
                }),
                h('span', null, t.skipPinned),
              ),
              h(
                'label',
                { className: 'dsh-sd-option' },
                h('input', {
                  type: 'checkbox',
                  className: 'dsh-sd-checkbox',
                  checked: archiveBasis ? false : settings.skipArchived === true,
                  disabled: archiveBasis,
                  onChange: (event) => update({ skipArchived: event.target.checked }),
                }),
                h('span', null, t.skipArchived),
              ),
              h(
                'label',
                { className: 'dsh-sd-option' },
                h('input', {
                  type: 'checkbox',
                  className: 'dsh-sd-checkbox',
                  checked: settings.skipBlank === true,
                  onChange: (event) => update({ skipBlank: event.target.checked }),
                }),
                h('span', null, t.skipBlank),
              ),
            ),
          ),
        )
      }
      if (state.error !== null && state.settings !== null) {
        body.push(h('div', { key: 'error', className: 'dsh-sd-error', role: 'alert' }, state.error))
      }

      return h(
        Modal,
        {
          open: true,
          onClose: handleModalClose,
          closeLabel: t.close,
          title: t.settingsTitle,
          className: 'dsh-sd-wide-modal',
          contentClassName: 'dsh-sd-wide-content dsh-sd-settings-content',
          footer: [
            h(
              Button,
              {
                key: 'restore-defaults',
                variant: 'outline',
                disabled: state.loading || state.saving || state.settings === null,
                onClick: restoreDefaults,
              },
              t.restoreDefaults,
            ),
            h(
              Button,
              { key: 'save', variant: 'outline', disabled: state.loading || state.saving || state.settings === null, onClick: save },
              state.saving ? t.saving : t.save,
            ),
          ],
        },
        body,
      )
    }

    /** One recycle-bin row: title/time/size plus restore and purge actions. */
    function TrashRow({ entry, busy, confirming, selectable, selected, onToggle, onRestore, onPurge }) {
      return h(
        'li',
        { className: 'dsh-sd-trash-row' },
        selectable
          ? h('input', {
              type: 'checkbox',
              className: 'dsh-sd-checkbox',
              checked: selected,
              disabled: busy !== null,
              'aria-label': t.chooseTitle.replace('{title}', entry.title || entry.entryId),
              onChange: () => onToggle(entry.entryId),
            })
          : null,
        h(
          'div',
          { className: 'dsh-sd-trash-main' },
          h('div', { className: 'dsh-sd-trash-title', title: entry.title }, entry.title),
          h(
            'div',
            { className: 'dsh-sd-trash-meta' },
            `${formatTime(entry.deletedAt)} · ${formatSize(entry.sizeBytes)}`,
          ),
        ),
        selectable
          ? null
          : h(
          'div',
          { className: 'dsh-sd-trash-actions' },
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-sd-link',
              disabled: busy !== null,
              onClick: () => onRestore(entry.entryId),
            },
            t.restore,
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-sd-link dsh-sd-danger',
              disabled: busy !== null,
              onClick: () => onPurge(entry.entryId),
            },
            confirming ? t.confirmPurge : t.purge,
          ),
        ),
      )
    }

    /** The recycle-bin modal: list, restore, purge one, or empty everything. */
    function TrashDialog({ onClose, onOpenSettings }) {
      useLocaleTick()
      const [state, setState] = useState({
        loading: true,
        entries: [],
        totalBytes: 0,
        error: null,
        notice: null,
        busy: null,
        confirmPurge: null,
        confirmEmpty: false,
        multi: false,
        selected: {},
        confirmPurgeSelected: false,
      })

      const load = async () => {
        setState((current) => ({ ...current, loading: true, error: null }))
        try {
          const data = await fetchTrash()
          setState((current) => ({
            ...current,
            loading: false,
            entries: data.entries,
            totalBytes: data.totalBytes,
          }))
        } catch (reason) {
          setState((current) => ({
            ...current,
            loading: false,
            error: reason instanceof Error ? reason.message : String(reason),
          }))
        }
      }

      useEffect(() => {
        void load()
      }, [])

      // Escape exits recycle-bin multi-select without closing the dialog.
      useEffect(() => {
        if (!state.multi || typeof window.addEventListener !== 'function') return undefined
        const onKeyDown = (event) => {
          if (event.key !== 'Escape' || state.busy !== null) return
          event.preventDefault()
          event.stopPropagation()
          setState((current) => ({
            ...current,
            multi: false,
            selected: {},
            confirmPurgeSelected: false,
            confirmEmpty: false,
            error: null,
            notice: null,
          }))
        }
        window.addEventListener('keydown', onKeyDown, true)
        return () => window.removeEventListener('keydown', onKeyDown, true)
      }, [state.multi, state.busy])

      const restore = async (entryId) => {
        const entry = state.entries.find((item) => item.entryId === entryId)
        setState((current) => ({ ...current, busy: entryId, error: null, confirmPurge: null }))
        try {
          await postTrash('/api/session-delete/trash/restore', { entryId })
          announceTrashChange()
          setState((current) => ({
            ...current,
            busy: null,
            notice: t.restored,
            confirmPurge: null,
            confirmPurgeSelected: false,
            entries: current.entries.filter((item) => item.entryId !== entryId),
            totalBytes: Math.max(0, current.totalBytes - (entry?.sizeBytes || 0)),
            selected: { ...current.selected, [entryId]: undefined },
          }))
        } catch (reason) {
          setState((current) => ({
            ...current,
            busy: null,
            error: reason instanceof Error ? reason.message : String(reason),
          }))
        }
      }

      const purge = async (entryId) => {
        if (state.confirmPurge !== entryId) {
          setState((current) => ({ ...current, confirmPurge: entryId, error: null }))
          return
        }
        setState((current) => ({ ...current, busy: entryId, error: null }))
        try {
          await postTrash('/api/session-delete/trash/purge', { entryId })
          announceTrashChange()
          setState((current) => ({
            ...current,
            busy: null,
            confirmPurge: null,
            confirmPurgeSelected: false,
            entries: current.entries.filter((entry) => entry.entryId !== entryId),
            selected: { ...current.selected, [entryId]: undefined },
          }))
        } catch (reason) {
          setState((current) => ({
            ...current,
            busy: null,
            error: reason instanceof Error ? reason.message : String(reason),
          }))
        }
      }

      const empty = async () => {
        if (!state.confirmEmpty) {
          setState((current) => ({ ...current, confirmEmpty: true, error: null }))
          return
        }
        setState((current) => ({ ...current, busy: 'empty', error: null }))
        try {
          await postTrash('/api/session-delete/trash/empty')
          announceTrashChange()
          setState((current) => ({
            ...current,
            busy: null,
            confirmEmpty: false,
            multi: false,
            selected: {},
            confirmPurgeSelected: false,
            entries: [],
            totalBytes: 0,
          }))
        } catch (reason) {
          setState((current) => ({
            ...current,
            busy: null,
            error: reason instanceof Error ? reason.message : String(reason),
          }))
        }
      }

      const addExpired = async () => {
        if (state.busy !== null) return
        setState((current) => ({
          ...current,
          busy: 'add-expired',
          error: null,
          notice: null,
          confirmPurge: null,
          confirmEmpty: false,
        }))
        try {
          const payload = await postTrash('/api/session-delete/expired')
          const data = await fetchTrash()
          announceTrashChange()
          const added = Number.isFinite(payload?.added) ? payload.added : 0
          const failed = Number.isFinite(payload?.failed) ? payload.failed : 0
          setState((current) => ({
            ...current,
            loading: false,
            busy: null,
            entries: data.entries,
            totalBytes: data.totalBytes,
            selected: {},
            multi: false,
            confirmEmpty: false,
            confirmPurge: null,
            confirmPurgeSelected: false,
            notice: added > 0 ? t.expiredAdded.replace('{n}', String(added)) : failed === 0 ? t.noExpired : null,
            error: failed > 0 ? t.expiredFailed.replace('{n}', String(failed)) : null,
          }))
        } catch (reason) {
          setState((current) => ({
            ...current,
            busy: null,
            error: reason instanceof Error ? reason.message : String(reason),
          }))
        }
      }

      const toggleMulti = () => {
        setState((current) => ({
          ...current,
          multi: !current.multi,
          selected: {},
          confirmPurgeSelected: false,
          confirmEmpty: false,
          error: null,
          notice: null,
        }))
      }

      const toggleSelected = (entryId) => {
        setState((current) => {
          const selected = { ...current.selected }
          if (selected[entryId]) delete selected[entryId]
          else selected[entryId] = true
          return { ...current, selected, confirmPurgeSelected: false, confirmEmpty: false }
        })
      }

      const selectAllOrNone = () => {
        setState((current) => {
          const ids = current.entries.map((entry) => entry.entryId)
          const all = ids.length > 0 && ids.every((id) => current.selected[id])
          return {
            ...current,
            selected: all ? {} : Object.fromEntries(ids.map((id) => [id, true])),
            confirmPurgeSelected: false,
          }
        })
      }

      const restoreSelected = async () => {
        const ids = state.entries.filter((entry) => state.selected[entry.entryId]).map((entry) => entry.entryId)
        if (ids.length === 0 || state.busy !== null) return
        setState((current) => ({
          ...current,
          busy: 'restore-selected',
          error: null,
          notice: null,
          confirmPurgeSelected: false,
          confirmEmpty: false,
        }))
        const ok = []
        const failed = []
        for (const entryId of ids) {
          try {
            await postTrash('/api/session-delete/trash/restore', { entryId })
            ok.push(entryId)
          } catch (reason) {
            failed.push(entryId)
          }
        }
        if (ok.length > 0) announceTrashChange()
        const failedNames = failed
          .map((id) => state.entries.find((entry) => entry.entryId === id)?.title || id)
          .join('、')
        setState((current) => {
          const okSet = new Set(ok)
          const removedBytes = current.entries
            .filter((entry) => okSet.has(entry.entryId))
            .reduce((sum, entry) => sum + (entry.sizeBytes || 0), 0)
          const selected = { ...current.selected }
          for (const id of ok) delete selected[id]
          const exitMulti = failed.length === 0
          return {
            ...current,
            busy: null,
            entries: current.entries.filter((entry) => !okSet.has(entry.entryId)),
            totalBytes: Math.max(0, current.totalBytes - removedBytes),
            selected: exitMulti ? {} : selected,
            ...(exitMulti ? { multi: false, confirmPurgeSelected: false } : {}),
            notice: ok.length > 0 ? t.restoredMany.replace('{n}', String(ok.length)) : null,
            error: failed.length > 0
              ? t.restoreSomeFailed
                  .replace('{ok}', String(ok.length))
                  .replace('{fail}', String(failed.length))
                  .replace('{names}', failedNames)
              : null,
          }
        })
      }

      const purgeSelected = async () => {
        const ids = state.entries.filter((entry) => state.selected[entry.entryId]).map((entry) => entry.entryId)
        if (ids.length === 0 || state.busy !== null) return
        if (!state.confirmPurgeSelected) {
          setState((current) => ({ ...current, confirmPurgeSelected: true, error: null, notice: null }))
          return
        }
        setState((current) => ({
          ...current,
          busy: 'purge-selected',
          error: null,
          notice: null,
          confirmPurgeSelected: false,
          confirmEmpty: false,
        }))
        const ok = []
        const failed = []
        for (const entryId of ids) {
          try {
            await postTrash('/api/session-delete/trash/purge', { entryId })
            ok.push(entryId)
          } catch (reason) {
            failed.push(entryId)
          }
        }
        if (ok.length > 0) announceTrashChange()
        const failedNames = failed
          .map((id) => state.entries.find((entry) => entry.entryId === id)?.title || id)
          .join('、')
        setState((current) => {
          const okSet = new Set(ok)
          const removedBytes = current.entries
            .filter((entry) => okSet.has(entry.entryId))
            .reduce((sum, entry) => sum + (entry.sizeBytes || 0), 0)
          const selected = { ...current.selected }
          for (const id of ok) delete selected[id]
          const exitMulti = failed.length === 0
          return {
            ...current,
            busy: null,
            entries: current.entries.filter((entry) => !okSet.has(entry.entryId)),
            totalBytes: Math.max(0, current.totalBytes - removedBytes),
            selected: exitMulti ? {} : selected,
            ...(exitMulti ? { multi: false, confirmPurgeSelected: false } : {}),
            notice: ok.length > 0 ? t.purgedMany.replace('{n}', String(ok.length)) : null,
            error: failed.length > 0
              ? t.purgeSomeFailed
                  .replace('{ok}', String(ok.length))
                  .replace('{fail}', String(failed.length))
                  .replace('{names}', failedNames)
              : null,
          }
        })
      }

      const close = () => {
        if (state.busy === null) onClose()
      }

      const body = []
      if (state.loading) {
        body.push(h('div', { key: 'loading', className: 'dsh-sd-status' }, t.loading))
      } else if (state.error !== null && state.entries.length === 0) {
        body.push(h('div', { key: 'error', className: 'dsh-sd-error', role: 'alert' }, state.error))
      } else if (state.entries.length === 0) {
        body.push(h('div', { key: 'empty', className: 'dsh-sd-empty' }, t.emptyTrash))
      } else {
        body.push(
          h(
            'div',
            { key: 'count', className: 'dsh-sd-status dsh-sd-trash-summary' },
            t.count.replace('{n}', String(state.entries.length)).replace('{size}', formatSize(state.totalBytes)),
          ),
        )
        if (state.multi) {
          const selectedEntries = state.entries.filter((entry) => state.selected[entry.entryId])
          const selectedCount = selectedEntries.length
          const selectedBytes = selectedEntries.reduce((sum, entry) => sum + (entry.sizeBytes || 0), 0)
          const allSelected = state.entries.length > 0 && selectedCount === state.entries.length
          body.push(
            h(
              'div',
              { key: 'multi-toolbar', className: 'dsh-sd-toolbar dsh-sd-multi-toolbar' },
              h(
                'label',
                { className: 'dsh-sd-selectall' },
                h('input', {
                  type: 'checkbox',
                  className: 'dsh-sd-checkbox',
                  checked: allSelected,
                  disabled: state.busy !== null,
                  onChange: selectAllOrNone,
                }),
                h('span', null, t.selectAll),
              ),
              h(
                'span',
                { className: 'dsh-sd-selected-count' },
                t.selectedCountSize
                  .replace('{n}', String(selectedCount))
                  .replace('{size}', selectedBytes > 0 ? formatSize(selectedBytes) : '0 B'),
              ),
            ),
          )
        }
        body.push(
          h(
            'ul',
            { key: 'list', className: 'dsh-sd-trash-list' },
            state.entries.map((entry) =>
              h(TrashRow, {
                key: entry.entryId,
                entry,
                busy: state.busy,
                confirming: state.confirmPurge === entry.entryId,
                selectable: state.multi,
                selected: state.selected[entry.entryId] === true,
                onToggle: toggleSelected,
                onRestore: restore,
                onPurge: purge,
              }),
            ),
          ),
        )
      }
      if (state.notice !== null) {
        body.push(h('div', { key: 'notice', className: 'dsh-sd-status', role: 'status' }, state.notice))
      }
      if (state.error !== null && state.entries.length > 0) {
        body.push(h('div', { key: 'error-row', className: 'dsh-sd-error', role: 'alert' }, state.error))
      }

      const selectedCount = state.entries.filter((entry) => state.selected[entry.entryId]).length
      return h(
        Modal,
        {
          open: true,
          onClose: close,
          closeLabel: t.closeTrash,
          title: t.trashTitle,
          className: 'dsh-sd-wide-modal',
          contentClassName: 'dsh-sd-wide-content dsh-sd-trash-content',
          footer: state.multi
            ? [
                h(
                  Button,
                  { key: 'cancel-multi', variant: 'outline', disabled: state.busy !== null, onClick: toggleMulti },
                  t.multiExit,
                ),
                h(
                  Button,
                  {
                    key: 'restore-selected',
                    variant: 'outline',
                    disabled: selectedCount === 0 || state.busy !== null,
                    onClick: restoreSelected,
                  },
                  t.restoreSelected.replace('{n}', String(selectedCount)),
                ),
                h(
                  Button,
                  {
                    key: 'purge-selected',
                    variant: 'outline',
                    disabled: selectedCount === 0 || state.busy !== null,
                    onClick: purgeSelected,
                  },
                  h(
                    'span',
                    { style: { color: DANGER } },
                    (state.confirmPurgeSelected ? t.confirmPurgeSelected : t.purgeSelected).replace('{n}', String(selectedCount)),
                  ),
                ),
              ]
            : [
                h(
                  'div',
                  { key: 'normal-footer', className: 'dsh-sd-modal-footer' },
                  h(
                    Button,
                    {
                      key: 'settings',
                      variant: 'outline',
                      disabled: state.busy !== null,
                      onClick: () => {
                        if (typeof onOpenSettings === 'function') onOpenSettings()
                      },
                    },
                    t.settings,
                  ),
                  h(
                    'div',
                    { className: 'dsh-sd-modal-footer-right' },
                    h(
                      Button,
                      {
                        key: 'multi',
                        variant: 'outline',
                        disabled: state.entries.length === 0 || state.busy !== null,
                        onClick: toggleMulti,
                      },
                      t.multiSelect,
                    ),
                    h(
                      Button,
                      {
                        key: 'add-expired',
                        variant: 'outline',
                        disabled: state.busy !== null,
                        onClick: addExpired,
                      },
                      state.busy === 'add-expired' ? t.addExpiredBusy : t.addExpired,
                    ),
                    h(
                      Button,
                      {
                        key: 'empty',
                        variant: 'outline',
                        disabled: state.entries.length === 0 || state.busy !== null,
                        onClick: empty,
                      },
                      h('span', { style: { color: DANGER } }, state.confirmEmpty ? t.confirmEmpty : t.empty),
                    ),
                  ),
                ),
              ],
        },
        body,
      )
    }

    /** Mount any dialog into its own React root so menu closure cannot take it away. */
    function mountDialog(attribute, component) {
      if (document.querySelector(`[${attribute}]`) !== null) return
      const container = document.createElement('div')
      container.setAttribute(attribute, '')
      document.body.append(container)
      const root = createRoot(container)
      let disposed = false
      const dispose = () => {
        if (disposed) return
        disposed = true
        try {
          root.unmount()
        } catch {
          // The root may already be gone while the page is unloading.
        }
        container.remove()
      }
      root.render(component(dispose))
    }

    /** Open the confirmation for one conversation. */
    function openDeleteDialog(sessionId, displayTitle) {
      mountDialog('data-dsh-session-delete-dialog', (dispose) =>
        h(DeleteDialog, {
          sessionId,
          displayTitle,
          // The Host emits api-session/removed after a successful move; DSH's
          // own client controller drops the row. No page reload is needed.
          onDone: () => dispose(),
        }),
      )
    }


    /** Open the recycle-bin modal. */
    function openTrashDialog() {
      announceTrashChange()
      mountDialog('data-dsh-session-delete-trash', (dispose) =>
        h(TrashDialog, {
          onClose: dispose,
          onOpenSettings: () => {
            dispose()
            openSettingsDialog()
          },
        }),
      )
    }

    /**
     * Settings is its own modal root. Opening it disposes the recycle-bin root,
     * so the X button (and Esc) can reopen the recycle-bin list; clicking the
     * backdrop disposes settings without reopening anything and returns to the
     * DSH main page. Saving settings also reopens the recycle-bin list.
     */
    function openSettingsDialog() {
      mountDialog('data-dsh-session-delete-settings', (dispose) =>
        h(SettingsDialog, {
          onExit: dispose,
          onBack: () => {
            dispose()
            openTrashDialog()
          },
          onSaved: () => {
            dispose()
            openTrashDialog()
          },
        }),
      )
    }

    /** Sidebar footer entry, or the fixed multi-select bar while selecting. */
    function TrashFooterButton({ wide }) {
      const snap = useSelectionSnapshot()
      useLocaleTick()
      const [count, setCount] = useState(0)
      useEffect(() => {
        let alive = true
        const refresh = () => {
          fetchTrash()
            .then((data) => {
              if (alive) setCount(data.entries.length)
            })
            .catch(() => {})
        }
        refresh()
        window.addEventListener(TRASH_EVENT, refresh)
        return () => {
          alive = false
          window.removeEventListener(TRASH_EVENT, refresh)
        }
      }, [])
      if (snap.active) return h(SelectedActionBar, { wide })
      return h(
        'button',
        {
          type: 'button',
          className: 'dsh-sd-footer',
          'data-wide': wide ? 'true' : 'false',
          title: t.trash,
          'aria-label': t.trash,
          onClick: openTrashDialog,
        },
        h(IconTrashOutlineRegular, { size: 16 }),
        wide ? h('span', { className: 'dsh-sd-footer-label' }, t.trash) : null,
        count > 0 ? h('span', { className: 'dsh-sd-badge' }, String(count)) : null,
      )
    }




    const inject = ['contextMenus', 'slots', 'locale', 'uiWorkspace']

    function apply(ctx) {
      localeService = ctx.locale
      archiveService = ctx.uiWorkspace
      if (typeof document.addEventListener === 'function') {
        const attachRowListeners = () => {
          document.addEventListener('click', onSelectionClick, true)
          document.addEventListener('mousedown', onSelectionMouseDown, true)
          document.addEventListener('dblclick', onSelectionDoubleClick, true)
          document.addEventListener('keydown', onSelectionKeyDown, true)
          return () => {
            document.removeEventListener('click', onSelectionClick, true)
            document.removeEventListener('mousedown', onSelectionMouseDown, true)
            document.removeEventListener('dblclick', onSelectionDoubleClick, true)
            document.removeEventListener('keydown', onSelectionKeyDown, true)
          }
        }
        if (typeof ctx.effect === 'function') ctx.effect(attachRowListeners, 'session-delete: row selection')
        else attachRowListeners()
      }
      // Handshake with the Host half: it records that this bundle executed, so
      // an installation can be diagnosed without opening DevTools.
      fetch('/api/session-delete/ping', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ version: '1.4.7' }),
      }).catch(() => {})

      ctx.slots.inject('sidebar.footer.action', () =>
        ctx.slots.register(
          {
            name: 'sidebar.footer.action',
            id: 'session-delete.trash',
            order: 100,
          },
          TrashFooterButton,
        ),
      )

      ctx.slots.inject('sidebar.session.row.leading', () =>
        ctx.slots.register(
          {
            name: 'sidebar.session.row.leading',
            id: 'session-delete.select',
            order: 50,
          },
          SessionRowCheckbox,
        ),
      )

      ctx.slots.inject('contextMenu.icon', () =>
        ctx.slots.register(
          { name: 'contextMenu.icon', key: 'session-delete.batch' },
          BatchMenuIcon,
        ),
      )

      ctx.slots.inject('contextMenu.icon', () =>
        ctx.slots.register(
          { name: 'contextMenu.icon', key: 'session-delete.delete' },
          DeleteMenuIcon,
        ),
      )

      if (typeof ctx.contextMenus?.register === 'function') {
        const registerMenus = () => {
          const disposeBatch = ctx.contextMenus.register({
            id: 'session-delete.select',
            target: 'session',
            order: 50,
            resolve: (target) => [
              {
                id: 'select',
                label: t.menuMulti,
                icon: { key: 'session-delete.batch' },
                run: () => selection.enter(target.sessionId, target.displayTitle),
              },
            ],
          })
          const disposeDelete = ctx.contextMenus.register({
            id: 'session-delete.delete',
            target: 'session',
            order: 700,
            resolve: (target) => [
              {
                id: 'delete',
                label: t.menu,
                danger: true,
                separatorBefore: true,
                afterContent: true,
                icon: { key: 'session-delete.delete' },
                run: () => openDeleteDialog(target.sessionId, target.displayTitle),
              },
            ],
          })
          return () => {
            disposeBatch?.()
            disposeDelete?.()
          }
        }
        if (typeof ctx.effect === 'function') ctx.effect(registerMenus, 'session-delete: context menu')
        else registerMenus()
      }
    }

    exports.apply = apply
    exports.inject = inject
    return module.exports
  },
})
