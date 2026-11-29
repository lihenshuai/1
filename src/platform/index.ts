/**
 * 平台适配层统一出口。
 * 业务代码只依赖这里的四个能力，不直接 import Tauri / 浏览器 API。
 *
 *   pickFolder()         选择并扫描文件夹
 *   resolveMediaUrl()    得到可播放的同源 URL
 *   readLyrics()         读取同名 .lrc
 *   readFileHead()       只读文件头部字节（ID3 封面解析用）
 *   keepMedia()          释放不再需要的 Blob URL
 *   saveDownloadedFile() 把下载字节写入指定目录（Tauri）/ 返回空路径（浏览器）
 *   chooseDownloadDir()  选择下载目录
 */
import * as browser from './browser'
import * as tauri from './tauri'
import { IS_TAURI } from './environment'
import { setMediaLoader } from './mediaCache'

const impl = IS_TAURI ? tauri : browser

setMediaLoader(impl.loadBytes)

export const pickFolder = impl.pickFolder
export const readLyrics = impl.readLyrics
export const readFileHead = impl.readFileHead
export const saveDownloadedFile = impl.saveDownloadedFile
export const chooseDownloadDir = impl.chooseDownloadDir
export { resolveMediaUrl, keepMedia, clearMedia } from './mediaCache'
export { IS_TAURI, MODE_LABEL, MODE_HINT } from './environment'
