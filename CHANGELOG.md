# Changelog

## 1.4.8

- Centered the labels of all three sidebar batch-mode actions (`取消` / `归档` /
  `删除`) inside their full clickable areas. The asymmetric left/right
  alignment from 1.3.5 is removed.

## 1.4.7

- Settings close behavior: the X button (and Esc) reopens the recycle-bin list,
  while clicking the backdrop outside the settings dialog disposes everything
  and returns directly to the DSH main page. Saving still returns to the list.

## 1.4.6

- Fixed the settings X / backdrop close returning to the recycle-bin list.
  Settings now mounts in its own modal root and opening it disposes the
  recycle-bin root, so X, Esc and outside-click all return directly to the DSH
  main page. Saving settings reopens the recycle-bin list.

## 1.4.5

- Settings footer: replaced `取消` with `恢复默认`, which fills the form with
  the default values (auto cleanup on, 30 days, last activity, skip pinned,
  archived and blank); click `保存设置` to persist.
- Clicking outside the settings or recycle-bin dialog (or its X / Esc) closes
  the whole plugin overlay and returns directly to the DSH main page. Saving
  settings still returns to the recycle-bin list.

## 1.4.4

- The threshold value inside the stepper is now an editable bordered field
  (`[ 30 天 ]` between the − / + buttons). Type a number directly, or use the
  buttons; the value is validated as an integer from 1 to 3650 on save.

## 1.4.3

- Changed the expiry-threshold control to a minus / value / plus stepper like
  the supplied reference, with 34 px rounded-outline square buttons and the
  value shown in days (for example `30 天`). Buttons clamp to 1–3650 days.

## 1.4.2

- Restored outlined button boxes for recycle-bin and settings footer actions;
  the wider modal now fits them on one row. The wider modal, adaptive height,
  scrolling list, spacing fixes, and sidebar text actions remain.

## 1.4.1

- Recycle-bin/settings modals are now wider (720 px / viewport minus 32 px) and
  grow vertically with the list up to two thirds of the DSH page height; the
  list then scrolls.
- Reduced the title-to-summary gap and increased the summary-to-list gap.
- Recycle-bin footer actions are borderless text buttons (no button boxes).

## 1.4.0

- Added automatic cleanup of old conversations: enabled by default, runs once per
  DSH host process after startup, and only moves conversations to this plugin's
  recoverable recycle bin (never purges). No startup notice; the recycle-bin
  badge reflects the actual total.
- Settings (left side of the recycle-bin footer): auto-cleanup switch, threshold
  days (default 30, 1–3650), basis (`最后一次活动时间` default, or
  `归档周期结束自动删除`), and skip switches for pinned / archived / blank
  conversations (all default on). A `?` next to the auto-cleanup label explains
  the once-per-process rule on hover.
- Recycle bin footer: removed `关闭`, added `设置` at the left and `添加过期对话`
  between `多选` and `清空回收站`. Manual add works even when startup cleanup is
  disabled and keeps the dialog open with updated entries/count.
- Archive-cycle basis: DSH only stores the archived-id set, so the plugin records
  when a conversation is first observed archived under
  `$DSH_HOME/session-delete/archive-times.json`; unarchiving clears it.
- Recycle bin restyled as a lighter list (no heavy card frame) with the new footer.

## 1.3.5

- Corrected the hit-area fix: restored the previous checkbox sizes and enlarged
  the clickable areas of 取消/归档/删除 instead (each action now takes one third
  of the bar width and at least 34 px height, while remaining borderless text
  buttons). Escape and edge alignment are unchanged.

## 1.3.4

- Enlarged the multi-select checkboxes: 18 px in toolbars/recycle bin and 16 px
  in sidebar rows.
- Inset the sidebar multi-select action buttons from the edges with 16 px
  horizontal bar padding; cancel and delete still align with the row edges.
- Added Escape to cancel multi-select: in the sidebar it exits selection mode;
  in the recycle bin it exits multi-select without closing the dialog.

## 1.3.3

- Restyled the sidebar multi-select actions as borderless text buttons (option A):
  transparent background by default, subtle rounded hover only, muted cancel,
  primary archive, danger-red delete, with the last action right-aligned to the
  selected count.

## 1.3.2

- Fixed double-click while in sidebar multi-select mode reaching the row title's
  rename handler. A capture-phase mousedown listener now blocks the row's
  arm-rename, dblclick is swallowed, and a second click in the same double click
  no longer toggles the selection back.

## 1.3.1

- Fixed the new styles (flex alignment, full-width sidebar action bar, button
  spacing) not taking effect after hot reload: the existing plugin `<style>`
  is now updated on every bundle execution instead of being skipped.
- Context menu: renamed “多选” to “批量操作”, added a separator below it via its
  icon row, moved the delete row below the built-in archive row, and kept both
  as separate sections.
- Recycle bin: the multi-select header now shows the selected count plus the
  selected entries’ total size; successful batch restore/purge exits multi mode
  like conversation batch delete.

## 1.3.0

- Added inline multi-select mode on the existing sidebar conversation list:
  the top context-menu section “多选” enters the mode with that conversation
  selected; row checkboxes, select-all, a live count, “取消”, “归档” and “删除”
  appear in a fixed two-line sidebar bar. Clicking a row toggles selection
  instead of opening it.
- Added multi-select in the recycle bin: toggle “多选” to check entries inline,
  with select-all and selected count + total size, then “恢复所选” or two-click
  “彻底删除所选”. “取消” exits the mode without closing the dialog.
- Restoring one or many entries no longer closes the recycle-bin dialog; it
  stays open, updates the list/count, and shows a success/partial-failure notice.
- Removed the explanatory line under the recycle-bin title.
- Removed the obsolete “正在刷新页面…” wording from restore success messages.

## 1.2.0

- Made the UI updates event-driven and upgrade-resistant: the client no longer
  reads DSH's private session catalog, checks `retainedBy.mainView`, or calls
  private controller methods.
- Delete: the Host emits `api-session/removed`; DSH's own client drops the row.
- Restore: the Host builds a cold summary (with a metadata fallback) and emits
  `api-session/added`; DSH's own client inserts the row.
- Removed every automatic `location.reload()` from the delete and restore flows,
  including deleting the currently viewed conversation.
- Plugin folder organization: management docs moved to `S:\DSH-Plugins\_docs\`;
  each plugin now keeps its own installer zip and `INSTALL.txt`.

## 1.1.4

- Restoring from the recycle bin no longer reloads the whole page when the Host
  can build a cold session summary. The Host reads the restored session through
  `sessionQuery` and `sessionController.listState.summarizeCold`, returns it in
  the restore response, and emits `api-session/added`; the client also calls
  `handleSessionAdded(summary)` directly.
- If the summary cannot be built or the row is still absent after 900 ms, the
  client falls back to the previous reload.

## 1.1.3

- Adapted the local refresh to DSH `0.3.0-rc.4`: the client now injects the
  `sessions` service explicitly and uses `ctx.sessions` instead of assuming
  `ctx.get('sessions')` is available.
- After a successful non-current delete the client also calls the session
  controller's idempotent `handleSessionRemoved(sessionId)` directly, so the row
  disappears even if the Host's `api-session/removed` forwarding changes. The
  800 ms reload fallback remains if neither path removes it.

## 1.1.2

- Deleting a conversation no longer reloads the whole page. The Host emits
  `api-session/removed`, so the cached sidebar catalog drops the row in place;
  if that event does not arrive, the client falls back to a reload after 800 ms.
- Deleting the conversation currently shown in the main view still reloads, to
  avoid leaving an empty/stale main view.
- Restore still reloads, because re-adding a cold session to the catalog needs a
  fresh list read.

## 1.1.1

- Fixed the recycle-bin UI falling back to English after a restart: locale is read
  from the DSH locale service, with browser languages as a fallback, and the
  components re-render when the locale changes.
- Deleting a conversation is no longer blocked by an idle attached session.
  Only a turn that is actually running is refused; other conversations can run
  at the same time. An idle attached session is detached so its persistence
  write handle closes before the directory moves.
- Rename/move operations retry briefly on Windows `EBUSY`/`EPERM` handle contention.
- The diagnostic marker now records the last deletion error code/message.

## 1.1.0

- Delete now moves conversations into a recycle bin instead of removing them.
- Added sidebar footer **Recycle bin** entry with a live count badge.
- Added recycle-bin modal: list, restore, permanent delete, empty.
- Added Host routes for trash list/restore/purge/empty.
- Restores workspace membership, pin/archive state, and projection cache when possible.
- Added path validation and rollback on failed moves.
- Updated documentation and tests.

## 1.0.0

- Initial release: red Delete row in the conversation “…” menu.
- Permanent removal of session logs, projection cache, and workspace references.
