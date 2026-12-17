/*
 * Each business's tools only ever know that business. The tools keep their keys (like the Support AI owner secret)
 * on this computer, so when the business on this computer changes (a reset, or someone else's business set up on the
 * same Hub), the old business's tool keys are wiped before any tool loads them.
 * Imported first in main.tsx, so it runs before the tools' saved state is read.
 */
const TOOL_KEYS = ['abh-support-ai', 'abh-tutorial-ai', 'abh-visitor-pulse', 'abh-managers', 'abh-marketing']
const OWNER = 'abh-tools-owner'

function currentBusinessId(): string {
  try { return JSON.parse(localStorage.getItem('abh-store') || '{}')?.state?.business?.id || '' } catch { return '' }
}

export function scopeToolsTo(id: string) {
  try {
    const owner = localStorage.getItem(OWNER)
    // No business any more (everything was reset): the old business's tool keys go too.
    if (!id) { if (owner === null) return false; for (const k of TOOL_KEYS) localStorage.removeItem(k); localStorage.removeItem(OWNER); return true }
    if (owner === id) return false
    // First run after this was added: the tools already belong to this business.
    if (owner === null) { localStorage.setItem(OWNER, id); return false }
    for (const k of TOOL_KEYS) localStorage.removeItem(k)
    localStorage.setItem(OWNER, id)
    return true
  } catch { return false }
}

scopeToolsTo(currentBusinessId())
