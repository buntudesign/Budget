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

type ExcelCell = { t: string; v?: number | string | boolean; f?: string }
declare const XLSX: {
  read(
    bytes: ArrayBuffer,
    opts: Record<string, unknown>,
  ): {
    SheetNames: string[]
    Sheets: Record<string, Record<string, ExcelCell>>
    Workbook?: { WBProps?: { date1904?: boolean } }
  }
  utils: { decode_cell(key: string): { c: number; r: number } }
}
export const isExcel = (ext: string) => ext === 'xlsx' || ext === 'xls'
export async function workbook(file: File) {
  const bytes = await file.arrayBuffer()
  const magic = new Uint8Array(bytes, 0, 2)
  if (!((magic[0] === 80 && magic[1] === 75) || (magic[0] === 208 && magic[1] === 207)))
    throw Error('Format Excel non reconnu')
  await loadReader('xlsx.full.min.js')
  const book = XLSX.read(bytes, {
    type: 'array',
    cellHTML: false,
    cellText: false,
    cellFormula: true,
    bookVBA: false,
    sheetRows: 10001,
  })
  return book.SheetNames.map((name) => ({
    name,
    read() {
      const sheet = book.Sheets[name]
      if (!sheet || sheet['!fullref']) throw Error('Feuille absente ou supérieure à 10 000 lignes.')
      const rows: string[][] = []
      let missing = 0,
        width = 0,
        size = 0
      for (const key of Object.keys(sheet)) {
        if (!/^[A-Z]{1,3}\d+$/.test(key)) continue
        const cell = sheet[key]!
        if (cell.t === 'e' || cell.v == null || cell.t === 'z') {
          if (cell.f || cell.t === 'e') missing++
          continue
        }
        const { r, c } = XLSX.utils.decode_cell(key)
        if (r >= 10000 || c >= 256 || ++size > 150000)
          throw Error('Feuille trop grande. Limitez les données à 10 000 lignes et 256 colonnes.')
        const v = String(cell.v)
          .replace(/[\r\n\t]+/g, ' ')
          .trim()
        if (!v) continue
        width = Math.max(width, c + 1)
        ;(rows[r] ??= [])[c] = v
      }
      return { rows, width, missing, date1904: !!book.Workbook?.WBProps?.date1904 }
    },
  }))
}
