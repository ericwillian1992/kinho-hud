//! Kinho HUD: with two games open on one PC, whose packets are whose. Both can
//! talk to the same server port (or the same local relay), so the server's side
//! says nothing: the client's own port does, as Windows lists which program
//! owns each connection. With one game open nothing here takes part.

use std::collections::{BTreeMap, HashMap};
use std::sync::atomic::{AtomicI64, Ordering};

use parking_lot::{Mutex, RwLock};

/// The games open and the one read.
static JOGOS: RwLock<(Vec<u32>, u32)> = RwLock::new((Vec::new(), 0));
/// Local ports of the games' connections, and when they were listed.
static PORTAS: Mutex<Option<(i64, HashMap<u16, u32>)>> = Mutex::new(None);
/// The connections carrying the game's stream, by the client's port: since
/// when, when last, and if on this PC's loopback. Only when no owner is known.
static FLUXOS: Mutex<BTreeMap<u16, (i64, i64, bool)>> = Mutex::new(BTreeMap::new());
/// When a game's own connection last carried the game's stream.
static ULTIMO_COM_DONO: AtomicI64 = AtomicI64::new(0);

const RELISTAR_MS: i64 = 400;
const VALE_MS: i64 = 5_000;
/// A connection nobody owns (a relay's copy outside this PC) is left out while
/// the games' own connections are seen carrying the stream.
const COM_DONO_MS: i64 = 15_000;
/// How long the connections are watched before one is taken without owners.
const OLHAR_MS: i64 = 2_000;
const FLUXO_VIVO_MS: i64 = 10_000;

pub fn definir(jogos: Vec<u32>, escolhido: u32) {
    let novo = (jogos, escolhido);
    if *JOGOS.read() != novo {
        *JOGOS.write() = novo;
        *PORTAS.lock() = None;
    }
}

fn dono(portas: [u16; 2], jogos: &[u32], agora: i64) -> Option<u32> {
    let mut g = PORTAS.lock();
    let achar = |m: &HashMap<u16, u32>| portas.iter().find_map(|p| m.get(p).copied());
    if let Some((em, m)) = g.as_ref() {
        let idade = agora - em;
        if idade < VALE_MS {
            if let Some(p) = achar(m) {
                return Some(p);
            }
            if idade < RELISTAR_MS {
                return None;
            }
        }
    }
    let m = crate::platform::tcp_owner::ports_of(jogos);
    let p = achar(&m);
    *g = Some((agora, m));
    p
}

/// Without owners, each game takes one connection, by their order: which is
/// whose may be swapped, but two are never read as one.
fn por_ordem(portas: [u16; 2], jogo: bool, local: bool, posicao: usize, agora: i64) -> bool {
    let mut f = FLUXOS.lock();
    f.retain(|_, v| agora - v.1 < FLUXO_VIVO_MS);
    if jogo {
        f.entry(portas[0]).or_insert((agora, agora, local)).1 = agora;
    }
    if f.values().map(|v| v.0).min().is_none_or(|desde| agora - desde < OLHAR_MS) {
        return false;
    }
    let algum_local = f.values().any(|v| v.2);
    let minha = f.iter().filter(|(_, v)| v.2 == algum_local).nth(posicao).map(|(&p, _)| p);
    minha.is_some_and(|p| portas.contains(&p))
}

/// The connections known to be a game's, for the app's diagnosis.
pub fn resumo() -> Vec<(u16, u32)> {
    let mut v: Vec<(u16, u32)> = PORTAS.lock().as_ref().map(|(_, m)| m.iter().map(|(&p, &d)| (p, d)).collect()).unwrap_or_default();
    v.sort_unstable();
    v
}

/// Whether a packet between these ports (the receiver's first) is the chosen
/// game's. `jogo`: it carries the game's own marks. `local`: on the loopback.
pub fn aceita(portas: [u16; 2], jogo: bool, local: bool, agora: i64) -> bool {
    let (jogos, escolhido) = {
        let j = JOGOS.read();
        if j.0.len() < 2 || j.1 == 0 {
            return true;
        }
        j.clone()
    };
    match dono(portas, &jogos, agora) {
        Some(p) => {
            if jogo {
                ULTIMO_COM_DONO.store(agora, Ordering::Relaxed);
            }
            p == escolhido
        }
        None => {
            agora - ULTIMO_COM_DONO.load(Ordering::Relaxed) > COM_DONO_MS
                && por_ordem(portas, jogo, local, jogos.iter().position(|&p| p == escolhido).unwrap_or(0), agora)
        }
    }
}
