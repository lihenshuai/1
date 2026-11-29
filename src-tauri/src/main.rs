// 在 Windows release 构建时不额外弹出控制台窗口
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    cadence_player_lib::run()
}
