/** Turns an uploaded file into plain text for the assistant's knowledge. Runs on this computer. */
export async function readFileText(file: File): Promise<string> {
  const name = file.name.toLowerCase()
  if (file.size > 25 * 1024 * 1024) throw new Error('That file is over 25 MB. Try a smaller one.')
  if (name.endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist')
    const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
    pdfjs.GlobalWorkerOptions.workerSrc = worker
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
    const pages: string[] = []
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i)
      const c = await page.getTextContent()
      pages.push(c.items.map((it) => ('str' in it ? it.str + (it.hasEOL ? '\n' : ' ') : '')).join(''))
    }
    return pages.join('\n\n')
  }
  if (name.endsWith('.docx')) {
    const mammoth = await import('mammoth')
    const r = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
    return r.value
  }
  if (/\.(html?|htm)$/.test(name)) {
    const doc = new DOMParser().parseFromString(await file.text(), 'text/html')
    doc.querySelectorAll('script,style,noscript').forEach((n) => n.remove())
    return (doc.body?.innerText || doc.body?.textContent || '').replace(/\n\s*\n+/g, '\n\n')
  }
  if (/\.(txt|md|markdown|csv|json|tsv|rtf|xml)$/.test(name) || file.type.startsWith('text/')) return file.text()
  throw new Error('That type of file can’t be read yet. Use PDF, Word (.docx), text, Markdown, CSV or HTML.')
}
export const ACCEPT = '.pdf,.docx,.txt,.md,.markdown,.csv,.tsv,.json,.html,.htm,.xml'
