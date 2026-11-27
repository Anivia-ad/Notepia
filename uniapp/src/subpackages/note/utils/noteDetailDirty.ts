const dirtyNoteIds = new Set<number>()

/**
 * 标记指定笔记详情在下次返回详情页 onShow 时需静默刷新（供 Story 10.5 编辑页复用）。
 */
export function markNoteDetailDirty(noteId: number): void {
  if (Number.isSafeInteger(noteId) && noteId > 0) {
    dirtyNoteIds.add(noteId)
  }
}

export function consumeNoteDetailDirty(noteId: number): boolean {
  if (!dirtyNoteIds.has(noteId)) {
    return false
  }
  dirtyNoteIds.delete(noteId)
  return true
}

export function clearAllNoteDetailDirty(): void {
  dirtyNoteIds.clear()
}
