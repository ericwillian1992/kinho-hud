//! Kinho HUD: the local ports of some programs' TCP connections, from
//! Windows' own table (what `netstat -o` shows). Needs no elevation.

use std::collections::HashMap;

#[link(name = "iphlpapi")]
unsafe extern "system" {
    fn GetExtendedTcpTable(table: *mut u8, size: *mut u32, order: i32, family: u32, class: u32, reserved: u32) -> u32;
}
/// TCP_TABLE_OWNER_PID_CONNECTIONS
const CONNECTIONS: u32 = 4;
const AF_INET: u32 = 2;
const AF_INET6: u32 = 23;

fn table(family: u32) -> Vec<u8> {
    let mut size = 0u32;
    for _ in 0..4 {
        let mut b = vec![0u8; size as usize + 1024];
        size = b.len() as u32;
        match unsafe { GetExtendedTcpTable(b.as_mut_ptr(), &mut size, 0, family, CONNECTIONS, 0) } {
            0 => return b,
            122 => continue, // too small: `size` now says how much
            _ => return Vec::new(),
        }
    }
    Vec::new()
}

pub fn ports_of(pids: &[u32]) -> HashMap<u16, u32> {
    let mut out = HashMap::new();
    // For the simulation (`--donos porta:pid,..`): Wine lists no owners.
    let args: Vec<String> = std::env::args().collect();
    if let Some(l) = args.iter().position(|a| a == "--donos").and_then(|i| args.get(i + 1)) {
        out.extend(l.split(',').filter_map(|x| x.split_once(':')).filter_map(|(a, b)| Some((a.parse::<u16>().ok()?, b.parse::<u32>().ok()?))));
        return out;
    }
    // Row size, and where in it the local port and the program are.
    for (family, row, port, pid) in [(AF_INET, 24, 8, 20), (AF_INET6, 56, 20, 52)] {
        let t = table(family);
        let u32_at = |o: usize| t.get(o..o + 4).map(|b| u32::from_le_bytes(b.try_into().unwrap()));
        for i in 0..u32_at(0).unwrap_or(0) as usize {
            let o = 4 + i * row;
            let (Some(p), Some(b)) = (u32_at(o + pid), t.get(o + port..o + port + 2)) else { break };
            if pids.contains(&p) {
                out.insert(u16::from_be_bytes([b[0], b[1]]), p);
            }
        }
    }
    out
}
