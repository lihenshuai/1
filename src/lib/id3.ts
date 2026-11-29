/**
 * 从本地 MP3 的 ID3v2 标签里提取内嵌封面（APIC / PIC 帧）与文本元数据
 * （标题 / 艺术家 / 专辑）。
 *
 * 纯前端解析，不引入第三方库；支持 ID3v2.2 / 2.3 / 2.4、
 * syncsafe 整数、unsynchronisation、UTF-16 描述字段，并按图片魔数嗅探真实 MIME。
 * 每个 track 只解析一次，结果以 Blob URL 缓存；取不到时安静回落生成式封面。
 */
import { readFileHead } from '../platform'
import type { Track } from '../types'

const MAX_HEAD = 512 * 1024
const cache = new Map<string, string | null>()
const pending = new Map<string, Promise<string | null>>()

function syncsafe(b: Uint8Array, o: number): number {
  return (
    ((b[o] & 0x7f) << 21) |
    ((b[o + 1] & 0x7f) << 14) |
    ((b[o + 2] & 0x7f) << 7) |
    (b[o + 3] & 0x7f)
  )
}
function be24(b: Uint8Array, o: number): number {
  return (b[o] << 16) | (b[o + 1] << 8) | b[o + 2]
}
function be32(b: Uint8Array, o: number): number {
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0
}
function latin1(b: Uint8Array, s: number, e: number): string {
  let out = ''
  for (let i = s; i < e && i < b.length; i += 1) out += String.fromCharCode(b[i])
  return out
}

/** 去掉 unsynchronisation 插入的 0x00（0xFF 0x00 -> 0xFF） */
function deunsync(data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length)
  let n = 0
  for (let i = 0; i < data.length; i += 1) {
    if (data[i] === 0xff && data[i + 1] === 0x00) {
      out[n++] = 0xff
      i += 1
    } else {
      out[n++] = data[i]
    }
  }
  return out.slice(0, n)
}

function sniffMime(d: Uint8Array): string | null {
  if (d.length > 3 && d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff) return 'image/jpeg'
  if (d.length > 4 && d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47) return 'image/png'
  if (d.length > 3 && d[0] === 0x47 && d[1] === 0x49 && d[2] === 0x46) return 'image/gif'
  if (d.length > 12 && latin1(d, 0, 4) === 'RIFF' && latin1(d, 8, 12) === 'WEBP') return 'image/webp'
  if (d.length > 2 && d[0] === 0x42 && d[1] === 0x4d) return 'image/bmp'
  return null
}

function parsePicture(data: Uint8Array, v22: boolean): { mime: string; bytes: Uint8Array } | null {
  let p = 0
  if (p >= data.length) return null
  const encoding = data[p++]
  let mime: string

  if (v22) {
    // ID3v2.2 PIC：3 字节图片格式（"JPG" / "PNG"）+ 1 字节图片类型
    const fmt = latin1(data, p, p + 3).toUpperCase()
    mime = fmt.startsWith('PNG') ? 'image/png' : 'image/jpeg'
    p += 4
  } else {
    // APIC：MIME 类型以单个 0 结尾，随后 1 字节图片类型
    const end = data.indexOf(0, p)
    if (end < 0) return null
    mime = latin1(data, p, end) || 'image/jpeg'
    p = end + 2 // 跳过 \0 与 picture type
  }

  // 描述字段：UTF-16（encoding 1/2）用双字节 0 结尾，其余用单字节 0
  if (encoding === 1 || encoding === 2) {
    while (p + 1 < data.length) {
      if (data[p] === 0 && data[p + 1] === 0) {
        p += 2
        break
      }
      p += 2
    }
  } else {
    while (p < data.length && data[p] !== 0) p += 1
    p += 1
  }
  if (p >= data.length) return null

  const image = data.slice(p)
  const real = sniffMime(image) ?? mime
  if (!/^image\//i.test(real)) return null
  return { mime: real, bytes: image }
}

/** 一个已经过 unsynchronisation / 压缩过滤的 ID3 帧 */
interface Id3Frame {
  id: string
  data: Uint8Array
}

/**
 * 遍历 ID3v2 标签里的所有帧，回调拿到归一化后的帧 id 与数据。
 * 返回 true 表示提前结束遍历。cover 与文本解析共用这一套边界处理。
 */
function walkFrames(
  bytes: Uint8Array,
  visit: (frame: Id3Frame) => boolean | void,
): void {
  if (bytes.length < 10) return
  if (bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return // "ID3"
  const major = bytes[3]
  if (major < 2 || major > 4) return
  const flags = bytes[5]
  const tagSize = syncsafe(bytes, 6)
  const end = Math.min(bytes.length, 10 + tagSize)
  const v22 = major === 2
  const tagUnsync = (flags & 0x80) !== 0
  let p = 10

  // 扩展头：v2.3 为 4 字节长度 + 数据；v2.4 为 syncsafe 长度（含自身）
  if (!v22 && (flags & 0x40) !== 0) {
    if (major === 3) p += 4 + be32(bytes, p)
    else p += syncsafe(bytes, p)
  }

  while (p + (v22 ? 6 : 10) <= end) {
    const idLen = v22 ? 3 : 4
    const id = latin1(bytes, p, p + idLen)
    if (!/^[A-Z0-9]{3,4}$/.test(id)) break // padding / 非法帧尾
    const headerLen = v22 ? 6 : 10
    const size = v22
      ? be24(bytes, p + 3)
      : major === 4
        ? syncsafe(bytes, p + 4)
        : be32(bytes, p + 4)
    if (size <= 0 || p + headerLen + size > end) break

    let data: Uint8Array = bytes.slice(p + headerLen, p + headerLen + size)
    const flagByte = v22 ? 0 : bytes[p + 9]
    p += headerLen + size

    const skip = v22
      ? false
      : major === 3
        ? (flagByte & 0xc0) !== 0 // 压缩 / 加密
        : (flagByte & 0x0c) !== 0 // v2.4 压缩(0x08) / 加密(0x04)
    if (skip) continue
    if (major === 4 && (flagByte & 0x01)) data = data.slice(4) // data length indicator
    if (tagUnsync || (major === 4 && (flagByte & 0x02))) data = deunsync(data)

    if (visit({ id, data })) return
  }
}

/** 按 ID3 文本编码字节解出字符串（去掉结尾 NUL / BOM） */
function decodeText(data: Uint8Array): string {
  if (data.length < 1) return ''
  const enc = data[0]
  const body = data.slice(1)
  let text = ''
  if (enc === 0) {
    text = latin1(body, 0, body.length)
  } else if (enc === 3) {
    text = new TextDecoder('utf-8').decode(body)
  } else if (enc === 1 || enc === 2) {
    // UTF-16：enc=1 带 BOM，enc=2 为 big-endian 无 BOM
    let view = body
    let little = enc === 1
    if (enc === 1 && body.length >= 2) {
      const b0 = body[0], b1 = body[1]
      if (b0 === 0xff && b1 === 0xfe) little = true
      else if (b0 === 0xfe && b1 === 0xff) little = false
      else {
        // 没有 BOM 时按平台默认（小端）猜测
        little = true
        view = body
      }
      if (b0 === 0xff && b1 === 0xfe || b0 === 0xfe && b1 === 0xff) view = body.slice(2)
    }
    const units: number[] = []
    for (let i = 0; i + 1 < view.length; i += 2) {
      units.push(little ? view[i] | (view[i + 1] << 8) : (view[i] << 8) | view[i + 1])
    }
    text = String.fromCharCode(...units)
  }
  // 去掉结尾 NUL 与首尾空白
  return text.replace(/\0+$/, '').trim()
}

export function parseId3Cover(bytes: Uint8Array): { mime: string; bytes: Uint8Array } | null {
  let found: { mime: string; bytes: Uint8Array } | null = null
  walkFrames(bytes, (frame) => {
    if (frame.id === 'APIC' || frame.id === 'PIC') {
      const pic = parsePicture(frame.data, frame.id === 'PIC')
      if (pic) {
        found = pic
        return true
      }
    }
    return false
  })
  return found
}

/** 从 ID3v2 里读到的文本元数据；字段缺失时为 null */
export interface Id3Meta {
  title: string | null
  artist: string | null
  album: string | null
}

/**
 * 解析 ID3v2 文本帧：标题 / 艺术家 / 专辑。
 * 同时兼容 v2.2（TT2/TP1/TAL）与 v2.3/2.4（TIT2/TPE1/TALB）。
 */
export function parseId3Meta(bytes: Uint8Array): Id3Meta {
  const meta: Id3Meta = { title: null, artist: null, album: null }
  walkFrames(bytes, (frame) => {
    switch (frame.id) {
      case 'TIT2':
      case 'TT2':
        if (!meta.title) meta.title = decodeText(frame.data) || null
        break
      case 'TPE1':
      case 'TP1':
        if (!meta.artist) meta.artist = decodeText(frame.data) || null
        break
      case 'TALB':
      case 'TAL':
        if (!meta.album) meta.album = decodeText(frame.data) || null
        break
      default:
        break
    }
    // 三个字段都拿到后可提前结束
    return !!(meta.title && meta.artist && meta.album)
  })
  return meta
}

const metaCache = new Map<string, Id3Meta>()

/** 供 store 在扫描后回填曲库：返回该曲目的 ID3 文本元数据（带缓存）。 */
export function getEmbeddedMeta(track: Track): Promise<Id3Meta> {
  const empty: Id3Meta = { title: null, artist: null, album: null }
  const hit = metaCache.get(track.id)
  if (hit) return Promise.resolve(hit)
  return (async () => {
    try {
      if (track.ext.toLowerCase() !== 'mp3') return empty
      const head = await readFileHead(track, MAX_HEAD)
      const meta = parseId3Meta(head)
      metaCache.set(track.id, meta)
      return meta
    } catch {
      return empty
    }
  })()
}

/** 清空元数据缓存（曲库被清空/重新扫描时调用） */
export function clearMetaCache(): void {
  metaCache.clear()
}

/** 供组件按需调用：返回可直接放进 <img src> 的 Blob URL，或 null。 */
export function getEmbeddedCover(track: Track): Promise<string | null> {
  const hit = cache.get(track.id)
  if (hit !== undefined) return Promise.resolve(hit)
  const running = pending.get(track.id)
  if (running) return running

  const task = (async (): Promise<string | null> => {
    try {
      if (track.ext.toLowerCase() !== 'mp3') return null
      const head = await readFileHead(track, MAX_HEAD)
      const pic = parseId3Cover(head)
      if (!pic) return null
      const blob = new Blob([pic.bytes as BlobPart], { type: pic.mime })
      const url = URL.createObjectURL(blob)
      cache.set(track.id, url)
      return url
    } catch {
      return null
    } finally {
      pending.delete(track.id)
      if (!cache.has(track.id)) cache.set(track.id, null)
    }
  })()
  pending.set(track.id, task)
  return task
}

/** 曲库被清空/重新扫描时释放封面 Blob URL */
export function clearCoverCache(): void {
  for (const url of cache.values()) if (url) URL.revokeObjectURL(url)
  cache.clear()
  pending.clear()
}
