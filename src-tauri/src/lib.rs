mod commands;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            commands::scan_music_dir,
            commands::read_audio_file,
            commands::read_file_head,
            commands::read_local_lrc,
            commands::write_binary_file,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
