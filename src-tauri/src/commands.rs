use serde::Serialize;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;
use tauri::ipc::Response;

/// 支持的音频容器。是否真的能解码由 WebView 决定，这里只做扩展名过滤。
const AUDIO_EXTS: &[&str] = &[
    "mp3", "flac", "wav", "m4a", "aac", "ogg", "oga", "opus", "aiff", "aif", "ape", "wma",
    "mp2", "webm",
];

/// 单次扫描上限，避免误选根目录时卡死。
const MAX_FILES: usize = 5000;
const MAX_DEPTH: usize = 8;

#[derive(Debug, Serialize)]
pub struct ScannedTrack {
    pub path: String,
    pub name: String,
    pub size: u64,
    pub modified: u64,
}

#[derive(Debug, Serialize)]
pub struct ScanSummary {
    pub path: String,
    pub files: Vec<ScannedTrack>,
    pub truncated: bool,
}

fn is_audio(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| AUDIO_EXTS.contains(&e.to_lowercase().as_str()))
        .unwrap_or(false)
}

fn walk(dir: &Path, recursive: bool, depth: usize, out: &mut Vec<ScannedTrack>) -> bool {
    if depth > MAX_DEPTH || out.len() >= MAX_FILES {
        return out.len() >= MAX_FILES;
    }
    let entries = match std::fs::read_dir(dir) {
        Ok(v) => v,
        Err(_) => return false,
    };
    for entry in entries.flatten() {
        if out.len() >= MAX_FILES {
            return true;
        }
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.') {
            continue;
        }
        if path.is_dir() {
            if recursive && walk(&path, recursive, depth + 1, out) {
                return true;
            }
        } else if is_audio(&path) {
            let meta = entry.metadata().ok();
            let modified = meta
                .as_ref()
                .and_then(|m| m.modified().ok())
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);
            out.push(ScannedTrack {
                path: path.to_string_lossy().to_string(),
                name,
                size: meta.map(|m| m.len()).unwrap_or(0),
                modified,
            });
        }
    }
    false
}

/// 递归扫描用户选择的文件夹，返回音频文件元数据（不读取文件内容）。
#[tauri::command]
pub fn scan_music_dir(path: String, recursive: Option<bool>) -> Result<ScanSummary, String> {
    let root = PathBuf::from(&path);
    if !root.is_dir() {
        return Err(format!("不是有效的文件夹：{path}"));
    }
    let mut files = Vec::new();
    let truncated = walk(&root, recursive.unwrap_or(true), 0, &mut files);
    // 按文件名排序，忽略大小写，让曲库顺序稳定可预期
    files.sort_by(|a, b| {
        let la = a.name.to_lowercase();
        let lb = b.name.to_lowercase();
        la.cmp(&lb)
    });
    Ok(ScanSummary {
        path,
        files,
        truncated,
    })
}

/// 以二进制形式把一个音频文件送回前端。
///
/// 用 tauri::ipc::Response 而不是 Vec<u8>：后者会走 JSON 序列化，
/// 一首 10MB 的 FLAC 会变成几十 MB 的 JSON 数组，切歌会明显卡顿。
/// 前端拿到原始字节后转成 Blob URL，保证与 Web Audio API 同源，
/// AnalyserNode 才能取到频谱数据（asset:// 协议存在 CORS 静音风险）。
#[tauri::command]
pub fn read_audio_file(path: String) -> Result<Response, String> {
    let data = std::fs::read(&path).map_err(|e| format!("读取失败：{e}"))?;
    Ok(Response::new(data))
}

/// 只读文件头部若干字节，用于前端解析 ID3v2 内嵌封面。
/// 与 read_audio_file 一样走 tauri::ipc::Response 传原始字节，避免 JSON 膨胀；
/// 上限 4 MB，避免误传路径时把整个大文件读进内存。
#[tauri::command]
pub fn read_file_head(path: String, max_bytes: Option<u64>) -> Result<Response, String> {
    use std::io::Read;
    let cap = max_bytes.unwrap_or(512 * 1024).min(4 * 1024 * 1024) as usize;
    let mut file = std::fs::File::open(&path).map_err(|e| format!("读取失败：{e}"))?;
    let mut buf = vec![0u8; cap];
    let n = file.read(&mut buf).map_err(|e| format!("读取失败：{e}"))?;
    buf.truncate(n);
    Ok(Response::new(buf))
}

/// 读取与音频同名的 .lrc 歌词；不存在时返回空字符串而不是报错。
/// 优先本地歌词是产品约定，在线歌词只在插件接入后作为兜底。
#[tauri::command]
pub fn read_local_lrc(path: String) -> Result<String, String> {
    let lrc = PathBuf::from(path).with_extension("lrc");
    if !lrc.is_file() {
        return Ok(String::new());
    }
    let bytes = std::fs::read(lrc).map_err(|e| format!("歌词读取失败：{e}"))?;
    Ok(String::from_utf8_lossy(&bytes).to_string())
}

/// 把下载完成的音频字节写入用户指定的目录，返回落盘路径。
///
/// 前端负责 fetch（可统一计算进度、设置超时、取消），Rust 只做落盘，
/// 因此需要前端把字节以 base64 传来。个人自用的单曲文件体积下，
/// base64 约 33% 的膨胀远小于引入 HTTP 客户端带来的编译与维护成本。
/// 路径由「用户选择的下载目录 + 清洗过的文件名」拼成，不会写到系统目录。
#[tauri::command]
pub fn write_binary_file(path: String, data_base64: String) -> Result<usize, String> {
    use base64::Engine;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data_base64.as_bytes())
        .map_err(|e| format!("下载数据解码失败：{e}"))?;
    let target = PathBuf::from(&path);
    if let Some(parent) = target.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("创建下载目录失败：{e}"))?;
    }
    std::fs::write(&target, &bytes).map_err(|e| format!("写入文件失败：{e}"))?;
    Ok(bytes.len())
}
