interface PDFItem {
  str: string
  transform: [number, number, number, number, number, number]
}
interface OCRWorker {
  setParameters(params: Record<string, string>): Promise<unknown>
  recognize(c: HTMLCanvasElement): Promise<{ data: { text: string } }>
  terminate(): Promise<unknown>
}
declare const Tesseract: {
  createWorker(
    lang: string,
    mode: number,
    opts: {
      logger: (x: { status: string; progress: number }) => void
      workerPath: string
      corePath: string
      langPath: string
      workerBlobURL: boolean
      errorHandler: () => void
    },
  ): Promise<OCRWorker>
}
declare function heic2any(opts: { blob: Blob; toType: string; quality: number }): Promise<Blob>
import { formats } from '../core/storage.js'

const readerScripts = new Map<string, Promise<void>>()
function loadReader(name: string) {
  if (!readerScripts.has(name))
    readerScripts.set(
      name,
      new Promise((ok, fail) => {
        const s = document.createElement('script')
        s.src = './lecture/' + name
        s.onload = () => ok()
        s.onerror = () => {
          readerScripts.delete(name)
          fail(Error('Lecteur indisponible. Vérifiez la connexion.'))
        }
        document.head.append(s)
      }),
    )
  return readerScripts.get(name)
}
function pdfLines(items: PDFItem[]) {
  const lines: { y: number; items: PDFItem[] }[] = []
  for (const x of items.filter((x) => x.str?.trim()).sort((a, b) => b.transform[5] - a.transform[5])) {
    const y = x.transform[5]
    if (!lines.length || Math.abs(lines.at(-1)!.y - y) > 3) lines.push({ y, items: [] })
    lines.at(-1)!.items.push(x)
  }
  return lines
    .map((l) =>
      l.items
        .sort((a, b) => a.transform[4] - b.transform[4])
        .map((x) => x.str.trim())
        .join(' '),
    )
    .join('\n')
}
async function documentText(file: File, progress: (msg: string) => void, alive = () => true) {
  const ext = file.name.split('.').pop()!.toLowerCase()
  if (formats[ext] === 'text/plain') {
    const bytes = await file.arrayBuffer()
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch {
      return new TextDecoder('windows-1252').decode(bytes)
    }
  }
  let worker: OCRWorker | undefined,
    pdf,
    where = ''
  const base = new URL('./lecture/', location.href).href
  async function scan(canvas: HTMLCanvasElement) {
    if (!alive()) throw Error('Annulé')
    progress(where + 'Lecture de l’image…')
    await loadReader('tesseract.min.js')
    if (!worker) {
      worker = await Tesseract.createWorker('fra', 1, {
        workerPath: base + 'worker.min.js',
        corePath: base,
        langPath: base.slice(0, -1),
        workerBlobURL: false,
        logger: (x) => {
          if (x.status === 'recognizing text')
            progress(where + 'Lecture · ' + Math.round(x.progress * 100) + ' %')
        },
        errorHandler: () => {},
      })
      await worker.setParameters({ tessedit_pageseg_mode: '6' })
    }
    const text = (await worker.recognize(canvas)).data.text
    canvas.width = canvas.height = 1
    return text
  }
  const size = (w: number, h: number) => Math.min(2.4, 1550 / w, Math.sqrt(6500000 / (w * h)), 7900 / h)
  try {
    if (ext === 'pdf') {
      const lib = await import(base + 'pdf.min.mjs')
      lib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs'
      pdf = await lib.getDocument({
        data: await file.arrayBuffer(),
        isEvalSupported: false,
        useSystemFonts: true,
      }).promise
      const pages = []
      for (let i = 1; i <= pdf.numPages; i++) {
        if (!alive()) throw Error('Annulé')
        where = 'Page ' + i + '/' + pdf.numPages + ' · '
        progress(where + 'Lecture du PDF…')
        const page = await pdf.getPage(i)
        let text = pdfLines((await page.getTextContent()).items)
        if (!/\d[.,]\d\d/.test(text)) {
          const { width, height } = page.getViewport({ scale: 1 }),
            viewport = page.getViewport({ scale: size(width, height) })
          const canvas = document.createElement('canvas')
          canvas.width = Math.ceil(viewport.width)
          canvas.height = Math.ceil(viewport.height)
          await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise
          text = (await scan(canvas)).trim() || text
        }
        pages.push(text)
        page.cleanup()
      }
      return pages.join('\n')
    }
    const img = new Image()
    async function decode(blob: Blob) {
      const url = URL.createObjectURL(blob)
      try {
        img.src = url
        await img.decode()
      } finally {
        URL.revokeObjectURL(url)
      }
    }
    try {
      await decode(file)
    } catch {
      if (!/^hei[cf]$/.test(ext)) throw Error('Image illisible')
      await loadReader('heic2any.min.js')
      await decode(await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.95 }))
    }
    const c = document.createElement('canvas'),
      s = size(img.naturalWidth, img.naturalHeight)
    c.width = img.naturalWidth * s
    c.height = img.naturalHeight * s
    const ctx = c.getContext('2d')
    if (!ctx) throw Error('Image illisible')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(img, 0, 0, c.width, c.height)
    return await scan(c)
  } finally {
    if (worker) await worker.terminate()
    if (pdf) await pdf.destroy()
  }
}

export { documentText }
