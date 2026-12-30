//! Finding the AION 2 window on Windows.
//!
//! By title first (`AION2…`), which is how the meter always did it. Failing
//! that, by the program that owns the window (`AION2.exe`): a player's log
//! showed ~600 game packets every 30 s ignored because his game window was not
//! titled `AION2…` (a localised or wrapped client), so the title alone is not
//! enough.

use windows::Win32::Foundation::{BOOL, CloseHandle, HWND, LPARAM};
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetForegroundWindow, GetWindowTextW, GetWindowThreadProcessId, IsWindowVisible,
};

fn is_game_title(title: &str) -> bool {
    // Kinho HUD: "AION 2" with the space too (the PURPLE client may write it so).
    title.trim_start().chars().filter(|c| !c.is_whitespace()).take(5).collect::<String>().eq_ignore_ascii_case("AION2")
}

fn is_game_exe(path: &str) -> bool {
    path.rsplit(['\\', '/']).next().is_some_and(|name| {
        // Kinho HUD: also the names Unreal gives a build of its own.
        let name = name.to_ascii_lowercase();
        name == "aion2.exe" || (name.starts_with("aion2") && name.ends_with("-shipping.exe"))
    })
}

/// Kinho HUD: the program of a process whose handle can't be opened (the game
/// protects its own), from the list of processes, which needs no handle.
fn exe_name_listed(pid: u32) -> Option<String> {
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
    };
    unsafe {
        let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0).ok()?;
        let mut e = PROCESSENTRY32W { dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        let mut found = None;
        let mut more = Process32FirstW(snapshot, &mut e).is_ok();
        while more && found.is_none() {
            if e.th32ProcessID == pid {
                let end = e.szExeFile.iter().position(|&c| c == 0).unwrap_or(e.szExeFile.len());
                found = Some(String::from_utf16_lossy(&e.szExeFile[..end]));
            }
            more = Process32NextW(snapshot, &mut e).is_ok();
        }
        let _ = CloseHandle(snapshot);
        found
    }
}

/// Kinho HUD: Windows' own word for a program that has the whole screen to
/// itself (exclusive full screen), where no other window can show.
pub fn exclusive_full_screen() -> bool {
    use windows::Win32::UI::Shell::{SHQueryUserNotificationState, QUNS_RUNNING_D3D_FULL_SCREEN};
    unsafe { SHQueryUserNotificationState() }.is_ok_and(|s| s == QUNS_RUNNING_D3D_FULL_SCREEN)
}

fn window_title(hwnd: HWND) -> String {
    let mut buf = [0u16; 256];
    let len = unsafe { GetWindowTextW(hwnd, &mut buf) } as usize;
    String::from_utf16_lossy(&buf[..len])
}

/// The full path of the program that owns `hwnd`. Needs no elevation for the
/// player's own processes.
pub(crate) fn exe_path(hwnd: HWND) -> Option<String> {
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_FORMAT, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    unsafe {
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0 {
            return None;
        }
        let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else { return exe_name_listed(pid) };
        let mut buf = [0u16; 512];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_FORMAT(0),
            windows::core::PWSTR(buf.as_mut_ptr()),
            &mut len,
        )
        .is_ok();
        let _ = CloseHandle(handle);
        if ok { Some(String::from_utf16_lossy(&buf[..len as usize])) } else { exe_name_listed(pid) }
    }
}

fn top_level_windows() -> Vec<HWND> {
    unsafe extern "system" fn collect(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let windows = unsafe { &mut *(lparam.0 as *mut Vec<HWND>) };
        windows.push(hwnd);
        BOOL(1)
    }
    let mut windows: Vec<HWND> = Vec::new();
    unsafe {
        let _ = EnumWindows(Some(collect), LPARAM(&mut windows as *mut Vec<HWND> as isize));
    }
    windows
}

/// Whether a window titled like the game is the game's: its program is the
/// game, or can't be read (the game's may refuse to be opened). A readable
/// program that isn't the game is not it: a VS Code workspace named AION2
/// titles its window "AION2 (Workspace) - Visual Studio Code", and Roster
/// took that for a character (#207).
fn titled_game_window(hwnd: HWND, title: &str) -> bool {
    is_game_title(title) && exe_path(hwnd).is_none_or(|p| is_game_exe(&p))
}

/// Kinho HUD: the game whose window is followed (its process id, 0: none yet).
/// Stays the same while that game is open, whichever is in front.
static ESCOLHIDO: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);

pub fn choose_game(pid: u32) {
    ESCOLHIDO.store(pid, std::sync::atomic::Ordering::Relaxed);
}

fn pid_of(hwnd: HWND) -> u32 {
    let mut pid: u32 = 0;
    unsafe { GetWindowThreadProcessId(hwnd, Some(&mut pid)) };
    pid
}

/// One window per game open, the one in front first: by title, else (none so
/// titled) by the program that owns it.
fn game_windows() -> Vec<(HWND, u32)> {
    let windows = top_level_windows();
    fn one_each(windows: impl Iterator<Item = HWND>) -> Vec<(HWND, u32)> {
        let mut out: Vec<(HWND, u32)> = Vec::new();
        for h in windows {
            let pid = pid_of(h);
            if pid != 0 && !out.iter().any(|g| g.1 == pid) {
                out.push((h, pid));
            }
        }
        out
    }
    let visible = |h: HWND| unsafe { IsWindowVisible(h) }.as_bool();
    let mut out = one_each(windows.iter().copied().filter(|&h| visible(h) && titled_game_window(h, &window_title(h))));
    if out.is_empty() {
        out = one_each(windows.iter().copied().filter(|&h| visible(h) && !window_title(h).is_empty() && exe_path(h).is_some_and(|p| is_game_exe(&p))));
    }
    if out.is_empty() {
        // The game starting up, its window titled and not shown yet.
        if let Some(h) = windows.iter().copied().find(|&h| titled_game_window(h, &window_title(h))) {
            out.push((h, pid_of(h)));
        }
    }
    out
}

fn chosen_window() -> Option<HWND> {
    chosen_of(&game_windows())
}

fn chosen_of(games: &[(HWND, u32)]) -> Option<HWND> {
    let pid = ESCOLHIDO.load(std::sync::atomic::Ordering::Relaxed);
    if let Some(g) = games.iter().find(|g| g.1 == pid) {
        return Some(g.0);
    }
    let g = games.first()?;
    choose_game(g.1);
    Some(g.0)
}

/// A game open, for the app to list.
pub struct OpenGame {
    pub pid: u32,
    /// Physical pixels: x, y, width, height; all 0 while minimised.
    pub rect: [i32; 4],
    pub front: bool,
}

/// Every game open, by process id, the one followed, and whether another of
/// them is in front covering a good part of it.
pub fn open_games() -> (Vec<OpenGame>, u32, bool) {
    use windows::Win32::Foundation::RECT;
    use windows::Win32::UI::WindowsAndMessaging::{GetWindowRect, IsIconic};
    let games = game_windows();
    let chosen = chosen_of(&games).map_or(0, pid_of);
    let front = pid_of(unsafe { GetForegroundWindow() });
    let mut out: Vec<OpenGame> = games.iter().map(|&(h, pid)| {
        let mut r = RECT::default();
        if !unsafe { IsIconic(h) }.as_bool() {
            let _ = unsafe { GetWindowRect(h, &mut r) };
        }
        OpenGame { pid, rect: [r.left, r.top, r.right - r.left, r.bottom - r.top], front: pid == front }
    }).collect();
    out.sort_by_key(|g| g.pid);
    let covered = front != chosen && {
        let of = |pid: u32| out.iter().find(|g| g.pid == pid).map(|g| g.rect);
        match (of(chosen), of(front)) {
            (Some(a), Some(b)) => {
                let side = |i: usize| i64::from(((a[i] + a[i + 2]).min(b[i] + b[i + 2]) - a[i].max(b[i])).max(0));
                side(0) * side(1) * 10 > i64::from(a[2]) * i64::from(a[3]) * 3
            }
            _ => false,
        }
    };
    (out, chosen, covered)
}

/// Find the AION 2 game window and return its title, or None if not found.
pub fn find_aion2_window_title() -> Option<String> {
    chosen_window().map(window_title)
}

/// The process id of the AION 2 game window, found as `find_aion2_window_title`
/// finds it.
pub(super) fn game_pid() -> Option<u32> {
    let hwnd = chosen_window()?;
    let mut pid: u32 = 0;
    unsafe { GetWindowThreadProcessId(hwnd, Some(&mut pid)) };
    (pid != 0).then_some(pid)
}

/// The screen the game's window is on (physical pixels: x, y, width,
/// height), for something to place over the game rather than over the meter.
pub fn game_screen() -> Option<(i32, i32, u32, u32)> {
    use windows::Win32::Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST};
    let hwnd = chosen_window()?;
    let mut info = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
    let monitor = unsafe { MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST) };
    if !unsafe { GetMonitorInfoW(monitor, &mut info) }.as_bool() {
        return None;
    }
    let m = info.rcMonitor;
    Some((m.left, m.top, (m.right - m.left).max(0) as u32, (m.bottom - m.top).max(0) as u32))
}

/// Kinho HUD: a area do jogo dentro da janela, sem a barra de titulo
/// (pixels fisicos: x, y, largura, altura), e se ela esta minimizada.
pub fn game_client_rect() -> Option<([i32; 4], bool)> {
    use windows::Win32::Foundation::{POINT, RECT};
    use windows::Win32::Graphics::Gdi::ClientToScreen;
    use windows::Win32::UI::WindowsAndMessaging::{GetClientRect, IsIconic};
    let hwnd = chosen_window()?;
    if unsafe { IsIconic(hwnd) }.as_bool() {
        return Some(([0; 4], true));
    }
    let (mut r, mut p) = (RECT::default(), POINT::default());
    unsafe { GetClientRect(hwnd, &mut r) }.ok()?;
    if !unsafe { ClientToScreen(hwnd, &mut p) }.as_bool() || r.right < 200 || r.bottom < 150 {
        return None;
    }
    Some(([p.x, p.y, r.right, r.bottom], false))
}

/// As medidas da janela em pixels de verdade, mesmo com o Windows ampliado.
pub fn use_physical_pixels() {
    use windows::Win32::UI::HiDpi::{SetProcessDpiAwarenessContext, DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2};
    let _ = unsafe { SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2) };
}

/// Check for the game process in this Windows session. Windowed mode can
/// leave no visible, titled game window while the process is still alive.
pub(crate) fn game_process_running() -> Option<bool> {
    session_process_running(is_game_exe)
}

fn session_process_running(matches_executable: impl Fn(&str) -> bool) -> Option<bool> {
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
    };
    use windows::Win32::System::RemoteDesktop::ProcessIdToSessionId;
    use windows::Win32::System::Threading::GetCurrentProcessId;

    unsafe {
        let mut session = 0;
        ProcessIdToSessionId(GetCurrentProcessId(), &mut session).ok()?;
        let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0).ok()?;
        let mut entry = PROCESSENTRY32W {
            dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        let result = (|| {
            Process32FirstW(snapshot, &mut entry).ok()?;
            let mut session_unknown = false;
            loop {
                let end = entry.szExeFile.iter().position(|&c| c == 0).unwrap_or(entry.szExeFile.len());
                let name = String::from_utf16_lossy(&entry.szExeFile[..end]);
                let mut process_session = 0;
                if matches_executable(&name) {
                    if ProcessIdToSessionId(entry.th32ProcessID, &mut process_session).is_err() {
                        session_unknown = true;
                    } else if process_session == session {
                        return Some(true);
                    }
                }
                if let Err(error) = Process32NextW(snapshot, &mut entry) {
                    use windows::Win32::Foundation::ERROR_NO_MORE_FILES;
                    let complete = error.code() == windows::core::HRESULT::from_win32(ERROR_NO_MORE_FILES.0);
                    return (complete && !session_unknown).then_some(false);
                }
            }
        })();
        let _ = CloseHandle(snapshot);
        result
    }
}

/// Whether the game is open, for the meter's own "hide / close while AION2
/// is closed": its process in this session, or else its window. Either one
/// counts, so a client whose window passes the title check but whose process
/// isn't `AION2.exe` (or can't be read) still keeps the meter (#230 review).
pub fn game_running_for_meter_visibility() -> Option<bool> {
    Some(game_process_running() == Some(true) || find_aion2_window())
}

/// Check if the AION 2 game window is currently running.
pub fn find_aion2_window() -> bool {
    find_aion2_window_title().is_some()
}

/// Nothing to start: the foreground window is asked for when needed.
/// KDE only (see the Linux version): nothing here draws under the meter.
pub fn watch_screenshot_tool(_on_change: impl Fn(bool) + Send + Sync + 'static) {}

pub fn watch_focus(_on_change: impl Fn() + Send + Sync + 'static) -> Result<(), String> {
    Ok(())
}

/// Check if the foreground window belongs to AION 2, by title or by program.
pub fn is_aion2_foreground() -> bool {
    let hwnd = unsafe { GetForegroundWindow() };
    if hwnd.0.is_null() {
        return false;
    }
    titled_game_window(hwnd, &window_title(hwnd)) || exe_path(hwnd).is_some_and(|p| is_game_exe(&p))
}

/// Whether the mouse cursor is showing (`GetCursorInfo`, `CURSOR_SHOWING`);
/// `game_menus` reads it only while the game is in front.
/// The game hides it while you play (the mouse turns the camera) and shows
/// it with a menu, the inventory, the map or Esc open: `game_menus`.
pub fn cursor_shown() -> Option<bool> {
    use windows::Win32::UI::WindowsAndMessaging::{GetCursorInfo, CURSORINFO, CURSOR_SHOWING};
    let mut info = CURSORINFO { cbSize: std::mem::size_of::<CURSORINFO>() as u32, ..Default::default() };
    unsafe { GetCursorInfo(&mut info) }.ok()?;
    Some(info.flags.0 & CURSOR_SHOWING.0 != 0)
}

/// Whether the cursor sits at the centre of the window in front (the
/// game's, as `game_menus` asks), from the same `GetCursorInfo`: while you
/// play the game puts its hidden cursor back there every frame or two
/// (exactly 1280,720 on a 2560x1440 screen, 2026-12-07); a drag in a menu,
/// which hides it too, leaves it where the mouse is. One pixel either way
/// for a window of odd size.
pub fn cursor_at_front_centre() -> Option<bool> {
    use windows::Win32::Foundation::{POINT, RECT};
    use windows::Win32::Graphics::Gdi::ClientToScreen;
    use windows::Win32::UI::WindowsAndMessaging::{GetClientRect, GetCursorInfo, CURSORINFO};
    let hwnd = unsafe { GetForegroundWindow() };
    if hwnd.0.is_null() {
        return None;
    }
    let mut rect = RECT::default();
    unsafe { GetClientRect(hwnd, &mut rect) }.ok()?;
    let mut centre = POINT { x: (rect.right - rect.left) / 2, y: (rect.bottom - rect.top) / 2 };
    if !unsafe { ClientToScreen(hwnd, &mut centre) }.as_bool() {
        return None;
    }
    let mut info = CURSORINFO { cbSize: std::mem::size_of::<CURSORINFO>() as u32, ..Default::default() };
    unsafe { GetCursorInfo(&mut info) }.ok()?;
    let p = info.ptScreenPos;
    Some((p.x - centre.x).abs() <= 1 && (p.y - centre.y).abs() <= 1)
}

/// Whether an Alt key is held now (`GetAsyncKeyState`): the game frees the
/// cursor while it is, and `game_menus` doesn't count that as a menu.
pub fn alt_held() -> Option<bool> {
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_MENU};
    Some(unsafe { GetAsyncKeyState(VK_MENU.0 as i32) } as u16 & 0x8000 != 0)
}

/// Whether `alt_held` can see Alt while the game is in front. Windows hides
/// which keys are held from a program while one with more rights has focus,
/// and the game runs as administrator: a meter that doesn't reads Alt as never
/// held (2026-12-04, report ZEC96N: the cursor shown and hidden once a second
/// with Alt held, "Alt held" only once another window was in front). `None`
/// with no game window. A game whose rights can't be read counts as elevated:
/// a program without them can't read an elevated one's.
pub fn alt_readable() -> Option<bool> {
    if super::admin::is_admin() {
        return Some(true);
    }
    let pid = game_pid()?;
    Some(process_elevated(pid) == Some(false))
}

/// Whether process `pid` runs elevated; `None` if its token can't be read.
fn process_elevated(pid: u32) -> Option<bool> {
    use windows::Win32::Foundation::HANDLE;
    use windows::Win32::Security::{GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY};
    use windows::Win32::System::Threading::{OpenProcess, OpenProcessToken, PROCESS_QUERY_LIMITED_INFORMATION};
    unsafe {
        let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut token = HANDLE::default();
        let opened = OpenProcessToken(process, TOKEN_QUERY, &mut token).is_ok();
        let _ = CloseHandle(process);
        if !opened {
            return None;
        }
        let mut elevation = TOKEN_ELEVATION::default();
        let mut size = 0u32;
        let read = GetTokenInformation(
            token,
            TokenElevation,
            Some(&mut elevation as *mut _ as *mut _),
            std::mem::size_of::<TOKEN_ELEVATION>() as u32,
            &mut size,
        )
        .is_ok();
        let _ = CloseHandle(token);
        read.then_some(elevation.TokenIsElevated != 0)
    }
}

/// Windows that look like they might be the game (title or program mentions
/// "aion"), for the log when none is recognised. Deliberately not every window:
/// other titles (browser tabs above all) are none of the meter's business.
pub fn describe_candidates() -> Vec<String> {
    let mut out = Vec::new();
    for h in top_level_windows() {
        let title = window_title(h);
        let exe = exe_path(h).unwrap_or_default();
        let exe_name = exe.rsplit(['\\', '/']).next().unwrap_or("").to_string();
        if title.to_lowercase().contains("aion") || title.contains("아이온") || ["aion", "purple"].iter().any(|n| exe_name.to_lowercase().contains(n)) {
            let visible = unsafe { IsWindowVisible(h) }.as_bool();
            out.push(format!("title={title:?} exe={exe_name:?} visible={visible}"));
            if out.len() >= 8 {
                break;
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn process_presence_does_not_require_a_game_window() {
        let executable = std::env::current_exe().unwrap();
        let name = executable.file_name().unwrap().to_str().unwrap();
        assert_eq!(session_process_running(|candidate| candidate.eq_ignore_ascii_case(name)), Some(true));
        assert_eq!(session_process_running(|_| false), Some(false));
    }

    #[test]
    fn recognises_the_game_by_title_or_program() {
        assert!(is_game_title("AION2"));
        assert!(is_game_title("AION2 | Amber1"));
        assert!(!is_game_title("아이온2"));
        assert!(is_game_exe(r"D:\SteamLibrary\steamapps\common\AION2\Aion2\Binaries\Win64\AION2.exe"));
        assert!(is_game_exe(r"C:\Games\aion2.EXE"));
        assert!(!is_game_exe(r"C:\Games\AION2Launcher.exe"));
        assert!(!is_game_exe(""));
    }
}
