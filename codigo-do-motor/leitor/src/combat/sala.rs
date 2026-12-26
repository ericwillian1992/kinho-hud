//! Kinho HUD: the room of a party being formed for a dungeon: who is in it,
//! who is Ready, and who asked to join. Kept apart from the meter's party,
//! which a leader left alone in the room ends (`DataStorage::end_party`).

use super::data_storage::PartyMember;
use std::collections::VecDeque;

/// Unread party packets kept for the app's diagnosis, and how much of each.
const GUARDA: usize = 40;
const CORTE: usize = 400;
/// Of one kind of packet, so a frequent one does not push the others out.
const POR_TIPO: usize = 5;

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
    pub masmorra: i32,
    pub membros: Vec<(String, PartyMember)>,
    pub candidatos: Vec<Candidato>,
    /// Packets of the party family nothing here reads: (when, bytes in hex).
    pub sobras: VecDeque<(i64, String)>,
    /// Every kind of packet since the room opened: how many, the shortest and
    /// longest, and when the last came. No contents.
    pub tipos: std::collections::BTreeMap<[u8; 2], (u32, usize, usize, i64)>,
    /// The room's title, which is no one's name.
    pub titulo: String,
}

impl Sala {
    /// A roster of your party. A part of one only updates whom it names.
    pub fn lista(&mut self, chave: u32, lider: u64, masmorra: i32, membros: &[(String, PartyMember)], inteira: bool) {
        if self.chave != Some(chave) {
            self.membros.clear();
            self.candidatos.clear();
            self.sobras.clear();
            self.tipos.clear();
        }
        (self.chave, self.lider, self.masmorra) = (Some(chave), lider, masmorra);
        if inteira {
            self.membros = membros.to_vec();
        } else {
            for (n, m) in membros {
                self.entrou(n, m);
            }
        }
        let dentro: Vec<u64> = self.membros.iter().map(|m| m.1.dbid).collect();
        self.candidatos.retain(|c| !dentro.contains(&c.ficha.dbid) && !membros.iter().any(|(n, _)| *n == c.nome));
    }

    pub fn entrou(&mut self, nome: &str, m: &PartyMember) {
        self.candidatos.retain(|c| c.nome != nome);
        self.membros.retain(|(n, x)| n != nome && x.slot != m.slot);
        self.membros.push((nome.to_string(), m.clone()));
        self.membros.sort_by_key(|x| x.1.slot);
    }

    pub fn pronto(&mut self, dbid: Option<u64>, pronto: bool) {
        for (_, m) in self.membros.iter_mut().filter(|(_, m)| Some(m.dbid) == dbid) {
            m.ready = pronto;
        }
    }

    pub fn saiu(&mut self) {
        let (sobras, tipos) = (std::mem::take(&mut self.sobras), std::mem::take(&mut self.tipos));
        *self = Sala { sobras, tipos, ..Default::default() };
    }

    /// Someone asked to join. Not one of the room, and nobody without a room.
    pub fn pediu(&mut self, nome: String, ficha: PartyMember, em: i64) {
        if self.chave.is_none() || self.membros.iter().any(|(n, m)| *n == nome || (m.dbid == ficha.dbid && m.dbid != 0)) {
            return;
        }
        self.candidatos.retain(|c| c.nome != nome);
        self.candidatos.push(Candidato { nome, ficha, em });
        if self.candidatos.len() > 20 {
            self.candidatos.remove(0);
        }
    }

    /// A short packet of the party with a candidate's id and no name, a while
    /// after they asked: their request was answered or taken back.
    pub fn respondido(&mut self, em: i64, corpo: &[u8]) {
        if corpo.len() <= 40 {
            self.candidatos.retain(|c| c.ficha.dbid == 0 || em - c.em < 1000 || !corpo.windows(8).any(|w| w == c.ficha.dbid.to_le_bytes()));
        }
    }

    pub fn contar(&mut self, em: i64, tipo: [u8; 2], tamanho: usize) {
        if self.tipos.len() < 400 || self.tipos.contains_key(&tipo) {
            let t = self.tipos.entry(tipo).or_insert((0, tamanho, tamanho, em));
            *t = (t.0 + 1, t.1.min(tamanho), t.2.max(tamanho), em);
        }
    }

    pub fn guardar(&mut self, em: i64, pacote: &[u8], corte: usize) {
        let hex: String = pacote.iter().take(corte.min(CORTE)).map(|b| format!("{b:02x}")).collect();
        if self.sobras.iter().any(|(_, h)| *h == hex) {
            return;
        }
        // The kind is the opcode: two bytes after a length of one or two.
        let tipo = |h: &str| h.get(if pacote[0] > 127 { 4..8 } else { 2..6 }).map(str::to_string);
        let novo = tipo(&hex);
        if self.sobras.iter().filter(|(_, h)| tipo(h) == novo).count() >= POR_TIPO {
            if let Some(i) = self.sobras.iter().position(|(_, h)| tipo(h) == novo) {
                self.sobras.remove(i);
            }
        }
        self.sobras.push_back((em, hex));
        if self.sobras.len() > GUARDA {
            self.sobras.pop_front();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn m(slot: u8, dbid: u64) -> PartyMember {
        PartyMember { slot, dbid, ..Default::default() }
    }

    #[test]
    fn a_candidate_leaves_the_list_on_joining_and_the_room_outlives_its_members() {
        let mut s = Sala::default();
        s.pediu("Nephisss".into(), m(0, 9), 1);
        assert!(s.candidatos.is_empty(), "no room, no candidates");
        s.lista(7, 1, 600_001, &[("Kinho".into(), m(1, 1)), ("Kelsi".into(), m(2, 2))], true);
        s.pediu("Nephisss".into(), m(0, 9), 1);
        s.pediu("Smzinha".into(), m(0, 8), 2);
        s.pediu("Nephisss".into(), m(0, 9), 3);
        s.pediu("Kelsi".into(), m(0, 2), 3);
        assert_eq!(s.candidatos.iter().map(|c| (&c.nome[..], c.em)).collect::<Vec<_>>(), [("Smzinha", 2), ("Nephisss", 3)]);
        s.entrou("Nephisss", &m(3, 9));
        assert_eq!((s.candidatos.len(), s.membros.len()), (1, 3));
        s.pronto(Some(9), true);
        assert!(s.membros[2].1.ready);
        s.lista(7, 1, 600_001, &[("Kinho".into(), m(1, 1))], true);
        assert_eq!((s.candidatos.len(), s.membros.len()), (1, 1), "alone in the room, still recruiting");
        s.saiu();
        assert!(s.chave.is_none() && s.candidatos.is_empty());
    }
}
