import { baseKey, isAudioName } from '../lib/metadata'
import type { ScanResult, ScannedFile, Track } from '../types'

/** 浏览器模式下保存本次扫描到的 .lrc 文件，供同名匹配 */
let lrcFiles = new Map<string, File>()

/**
 * 浏览器模式：用 webkitdirectory 选择文件夹。
 * 不设置 accept（会过滤掉 .lrc），改为在 JS 侧筛选音频。
 */
export function pickFolder(): Promise<ScanResult | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = true
    input.setAttribute('webkitdirectory', '')
    input.setAttribute('directory', '')
    input.style.display = 'none'
    document.body.appendChild(input)

    let settled = false
    // 现代浏览器取消对话框会派发 cancel；极老浏览器用一个较长的安全兜底，
    // 避免「扫描中」状态永久卡住。不用 focus 事件兜底——切窗口会误判。
    const safety = window.setTimeout(() => finish(null), 30_000)

    const finish = (value: ScanResult | null) => {
      if (settled) return
      settled = true
      window.clearTimeout(safety)
      input.remove()
      resolve(value)
    }

    input.addEventListener('change', () => {
      const all = Array.from(input.files ?? [])
      lrcFiles = new Map()
      for (const f of all) {
        if (/\.lrc$/i.test(f.name)) lrcFiles.set(baseKey(f.name), f)
      }
      const files: ScannedFile[] = all
        .filter((f) => isAudioName(f.name))
        .map((f) => ({
          path: f.webkitRelativePath || f.name,
          name: f.name,
          size: f.size,
          modified: Math.floor(f.lastModified / 1000),
          file: f,
        }))
      const firstPath = files[0]?.path ?? ''
      const label = firstPath.includes('/')
        ? firstPath.split('/')[0]
        : all[0]?.webkitRelativePath?.split('/')[0] || '所选文件夹'
      finish({ files, label, folderPath: '', truncated: false })
    })
    input.addEventListener('cancel', () => finish(null))
    input.click()
  })
}

export function loadBytes(track: Track): Promise<{ url: string; owned: boolean }> {
  if (!track.file) throw new Error('浏览器模式下缺少文件句柄')
  return Promise.resolve({ url: URL.createObjectURL(track.file), owned: true })
}

/** 只读文件头部若干字节，用于解析 ID3v2 内嵌封面（不把整首歌读进内存）。 */
export async function readFileHead(track: Track, maxBytes: number): Promise<Uint8Array> {
  if (!track.file) return new Uint8Array(0)
  const buf = await track.file.slice(0, maxBytes).arrayBuffer()
  return new Uint8Array(buf)
}

/**
 * 浏览器没有任意目录写权限：下载完成后由 store 用 File 对象登记进曲库，
 * 并额外提供 Blob URL 让用户「另存到磁盘」。这里返回空路径表示未落盘。
 */
export async function saveDownloadedFile(
  _bytes: Uint8Array,
  _fileName: string,
  _dir: string,
): Promise<string> {
  return ''
}

export async function chooseDownloadDir(): Promise<string> {
  return ''
}

export async function readLyrics(track: Track): Promise<string> {
  const f = lrcFiles.get(baseKey(track.fileName))
  if (!f) return ''
  try {
    return await f.text()
  } catch {
    return ''
  }
}
