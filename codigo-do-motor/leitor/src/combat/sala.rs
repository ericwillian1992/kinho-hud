//! Kinho HUD: the room of a party being formed for a dungeon: who is in it,
//! who is Ready, and who asked to join. Kept apart from the meter's party,
//! which a leader left alone in the room ends (`DataStorage::end_party`).
//!
//! The game prompts for one request at a time, the oldest first, and drops it
//! by itself after 20 s without a word from the server; the others wait their
//! turn (seen 2026-12-26). The queue here follows it the same way.

use super::data_storage::PartyMember;
use std::collections::VecDeque;

/// How long the game shows one request.
const NA_TELA_MS: i64 = 20_000;
/// How long a request lasts on the server, waiting or not: its own end time
/// was 126 s after it came, by a clock some seconds off.
const VALIDADE_MS: i64 = 120_000;
/// Unread party packets kept for the app's diagnosis.
const GUARDA: usize = 20;

#[derive(Debug, Clone)]
pub struct Candidato {
    pub nome: String,
    pub ficha: PartyMember,
    /// When the request (its latest) arrived.
    pub em: i64,
}

#[derive(Debug, Default)]
pub struct Sala {
    pub chave: Option<u32>,
    pub lider: u64,
    /// Your own dbid, once found in the room.
    pub eu: Option<u64>,
    pub masmorra: i32,
    pub membros: Vec<(String, PartyMember)>,
    /// The requests in the order they came: the first is on the screen.
    pub candidatos: Vec<Candidato>,
    /// Since when the first one is on the screen, and if it followed one that ran out.
    desde: i64,
    venceu: bool,
    /// A candidate joined before the answer to accepting them came.
    aceito: i64,
    /// Packets of the party family nothing here reads: (when, bytes in hex).
    pub sobras: VecDeque<(i64, String)>,
}

impl Sala {
    /// A roster of your party. A part of one only updates whom it names.
    pub fn lista(&mut self, chave: u32, lider: u64, masmorra: i32, membros: &[(String, PartyMember)], inteira: bool) {
        if self.chave != Some(chave) {
            self.membros.clear();
            self.candidatos.clear();
            self.sobras.clear();
        }
        (self.chave, self.lider, self.masmorra) = (Some(chave), lider, masmorra);
        if inteira {
            self.membros = membros.to_vec();
            for (n, m) in membros {
                self.virou_membro(n, m.dbid);
            }
        } else {
            for (n, m) in membros {
                self.entrou(n, m);
            }
        }
    }

    pub fn entrou(&mut self, nome: &str, m: &PartyMember) {
        self.virou_membro(nome, m.dbid);
        self.membros.retain(|(n, x)| n != nome && x.slot != m.slot);
        self.membros.push((nome.to_string(), m.clone()));
        self.membros.sort_by_key(|x| x.1.slot);
    }

    fn virou_membro(&mut self, nome: &str, dbid: u64) {
        if let Some(i) = self.candidatos.iter().position(|c| c.nome == nome || c.ficha.dbid == dbid) {
            let agora = crate::clock::now_ms();
            self.tirar(i, agora, false);
            self.aceito = agora;
        }
    }

    fn tirar(&mut self, i: usize, agora: i64, venceu: bool) {
        self.candidatos.remove(i);
        if i == 0 {
            (self.desde, self.venceu) = (agora, venceu);
        }
    }

    /// The requests whose time ran out leave, each turn starting as the last ended.
    pub fn passar(&mut self, agora: i64) {
        while !self.candidatos.is_empty() && agora - self.desde >= NA_TELA_MS {
            let fim = self.desde + NA_TELA_MS;
            self.tirar(0, fim, true);
            if let Some(c) = self.candidatos.first() {
                self.desde = fim.max(c.em);
            }
        }
        while let Some(i) = self.candidatos.iter().position(|c| agora - c.em >= VALIDADE_MS) {
            self.tirar(i, agora, true);
        }
    }

    /// Milliseconds left to answer the request on the screen.
    pub fn resta(&self, agora: i64) -> i64 {
        (NA_TELA_MS - (agora - self.desde)).max(0)
    }

    /// You accepted or rejected the request on the screen.
    pub fn respondeu(&mut self, agora: i64) {
        self.passar(agora);
        if agora - self.aceito < 1_500 {
            self.aceito = 0; // the one accepted is already in the room
        } else if !self.candidatos.is_empty() && !(self.venceu && agora - self.desde < 400) {
            // (an answer that soon after was to the one that just ran out)
            self.tirar(0, agora, false);
        }
    }

    pub fn pronto(&mut self, dbid: Option<u64>, pronto: bool) {
        for (_, m) in self.membros.iter_mut().filter(|(_, m)| Some(m.dbid) == dbid) {
            m.ready = pronto;
        }
    }

    pub fn saiu(&mut self) {
        let sobras = std::mem::take(&mut self.sobras);
        *self = Sala { sobras, ..Default::default() };
    }

    pub fn pediu(&mut self, nome: String, ficha: PartyMember, em: i64) {
        self.passar(em);
        if self.membros.iter().any(|(_, m)| m.dbid == ficha.dbid) {
            return;
        }
        if let Some(i) = self.candidatos.iter().position(|c| c.ficha.dbid == ficha.dbid) {
            self.tirar(i, em, false);
        }
        if self.candidatos.is_empty() {
            (self.desde, self.venceu) = (em, false);
        }
        self.candidatos.push(Candidato { nome, ficha, em });
    }

    pub fn guardar(&mut self, em: i64, pacote: &[u8]) {
        let hex: String = pacote.iter().take(300).map(|b| format!("{b:02x}")).collect();
        if self.chave.is_none() || self.sobras.iter().any(|(_, h)| *h == hex) {
            return;
        }
        self.sobras.push_back((em, hex));
        if self.sobras.len() > GUARDA {
            self.sobras.pop_front();
        }
    }
}
