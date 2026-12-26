//! Motor do Kinho HUD. Le o trafego do AION 2 que chega neste computador e
//! escreve um JSON por linha na saida padrao. Nao envia nada, nao guarda
//! pacotes e nao abre janelas.
//!
//! Baseado no A2Tools DPS Meter (GPL-3.0), https://github.com/taengu/A2Tools-DPS-Meter
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use a2tools_dps_meter_lib::capture::{abnormal, captured_payload::CapturedPayload, loot::LootEvent, combat_port_detector::CombatPortDetector, pcap_capturer::PcapCapturer};
use a2tools_dps_meter_lib::combat::{capture_dispatcher::CaptureDispatcher, data_storage::DataStorage, dps_calculator::DpsCalculator, ping_tracker::PingTracker};
use a2tools_dps_meter_lib::i18n::lookup::{load_language, NpcLookup, SkillLookup};
use a2tools_dps_meter_lib::{clock, data_files, platform};
use serde_json::{json, Value};

fn escrever(v: &Value) {
    let mut o = std::io::stdout().lock();
    // O app fechou: o motor fecha junto.
    if writeln!(o, "{v}").and_then(|_| o.flush()).is_err() {
        std::process::exit(0);
    }
}

fn main() {
    platform::window_detector::use_physical_pixels();
    let args: Vec<String> = std::env::args().collect();
    let valor = |n: &str| args.iter().position(|a| a == n).and_then(|i| args.get(i + 1)).cloned();
    let dados: PathBuf = valor("--dados").map(Into::into)
        .or_else(|| std::env::current_exe().ok().and_then(|p| p.parent().map(|p| p.join("dados"))))
        .unwrap_or_else(|| "dados".into());
    // A entrada padrao fecha quando o app fecha ou trava.
    std::thread::spawn(|| {
        let mut b = [0u8; 64];
        while matches!(std::io::stdin().read(&mut b), Ok(n) if n > 0) {}
        std::process::exit(0);
    });
    let rt = tokio::runtime::Builder::new_multi_thread().worker_threads(2).enable_all().build().expect("tokio");
    rt.block_on(rodar(&dados, valor("--modo"), args.iter().any(|a| a == "--simular")));
}

async fn rodar(dados: &Path, modo: Option<String>, simular: bool) {
    let (hab, npc) = (SkillLookup::new(), NpcLookup::new());
    load_language(&hab, &npc, dados, "pt");
    // O jogo do Global esta em ingles: os nomes das habilidades tambem.
    if let Some(t) = data_files::read(Some(dados), "i18n/skills/en.json") {
        hab.load_from_json(&t);
    }
    let dots = data_files::read(Some(dados), "dot_skill_ids.json").and_then(|t| serde_json::from_str::<Vec<i32>>(&t).ok()).unwrap_or_default();
    let (hab, npc) = (Arc::new(hab), Arc::new(npc));
    let arm = Arc::new(DataStorage::new());
    if let Some(t) = data_files::read(Some(dados), "abnormals.json") {
        arm.set_abnormal_stack_limits(abnormal::stack_limits(&t));
    }
    let ping = Arc::new(PingTracker::with_perf_clock(platform::clock::perf_clock()));
    let porta = Arc::new(CombatPortDetector::new());
    let nomes = hab.clone();
    arm.want_own_hits(true);
    let mut calc = DpsCalculator::new(arm.clone(), hab.clone(), npc.clone(), ping.clone());
    calc.set_target_selection_mode(modo.as_deref().unwrap_or("allTargets"));

    // Um alvo antigo nao pode sumir da soma no meio da luta: o app mede o que aumenta.
    calc.set_all_targets_window_ms(900_000);

    let (tx, rx) = tokio::sync::mpsc::channel::<CapturedPayload>(4096);
    let cap = PcapCapturer::new(tx, porta.clone());
    let mut desp = CaptureDispatcher::new(arm.clone(), hab, npc.clone(), porta.clone(), ping);
    desp.set_dot_skill_ids(dots.iter().copied().collect());
    tokio::spawn(async move { desp.run(rx).await });
    if simular {
        simulacao::comecar(arm.clone());
    }

    let (mut seq, mut ficha, mut niveis, mut saques) = (0, 0, 0, 0);
    let mut alvo = Value::Null;
    let mut npcap = false;
    let mut volta = 0u32;
    let mut olhou: Option<std::time::Instant> = None;
    let mut janela = None;
    let mut jogo = false;
    let mut mouse = true;
    loop {
        if olhou.is_none_or(|t| t.elapsed().as_secs() >= 5) {
            olhou = Some(std::time::Instant::now());
            // O Npcap pode ser instalado com o app aberto.
            npcap = platform::pcap::library_available();
            if npcap && !cap.is_running() {
                cap.start();
            }
            jogo = platform::window_detector::find_aion2_window_title().is_some();
            // Para o diagnostico do app: so janelas com AION ou PURPLE no nome.
            escrever(&json!({"diag": {"janelas": platform::window_detector::describe_candidates(), "processo": platform::window_detector::game_running_for_meter_visibility(), "telaCheia": jogo && platform::window_detector::exclusive_full_screen(), "admin": platform::admin::is_admin(), "porta": porta.current_port(), "rede": porta.current_device(), "lido": porta.last_parsed_at_ms(), "tipos": arm.sala.lock().tipos.iter().map(|(t, (n, a, b, em))| format!("{:02x}{:02x} x{n} {a}-{b} {}", t[0], t[1], em / 1000 % 100_000)).collect::<Vec<_>>().join(", "), "grupo": arm.sala.lock().sobras.iter().map(|(t, h)| json!([t, h])).collect::<Vec<_>>()}}));
        }
        volta = volta.wrapping_add(1);
        let conta = std::time::Instant::now();
        let agora = clock::now_ms();
        if let Some((s, e)) = arm.target_since(seq) {
            seq = s;
            alvo = if e["player"] == true {
                // So o que o app mostra: quem e o alvo e a forca dele.
                json!({"nome": e["name"], "classe": e["class"], "nivel": e["level"], "gs": e["gearScore"], "power": e["combatPower"], "legiao": e["legion"], "lado": e["side"]})
            } else {
                Value::Null
            };
        }
        let d = calc.get_dps();
        let ult = arm.last_hits();
        // Quem morreu nos ultimos 15 minutos: (id, nome, quando, quando levantou).
        let mortes: Vec<(i32, String, i64, Option<i64>)> = arm.deaths_between(agora - 900_000, agora + 1000).into_iter().map(|(i, t, r)| (i, arm.get_nickname(i).unwrap_or_default(), t, r)).collect();
        let eu = arm.local_player_id();
        let pt = arm.fight_roster();
        let meu = arm.own_power_now().or_else(|| arm.local_profile().combat_power);
        let jogadores: Vec<Value> = d.map.iter().filter(|(_, p)| !p.is_others && p.amount > 0.0).map(|(id, p)| {
            let sou = Some(i64::from(*id)) == eu;
            let power = if sou { meu } else { None }.or((p.combat_power > 0).then_some(p.combat_power));
            json!({"id": id, "nome": p.nickname, "classe": p.job, "power": power, "gs": (p.gear_score > 0).then_some(p.gear_score), "dps": p.dps.round(), "dano": p.amount.round(), "ult": ult.get(id), "mortes": mortes.iter().filter(|m| m.0 == *id || Some(i64::from(m.0)) == eu && sou || (!m.1.is_empty() && m.1.trim() == p.nickname.trim())).map(|m| json!([m.2, m.3])).collect::<Vec<_>>(), "eu": sou, "pt": pt.contains_key(p.nickname.trim())})
        }).collect();
        // O chefe que voces estao batendo, com a vida que o jogo informa.
        let chefe = d.detail_target_ids.iter().rev().find_map(|&t| {
            let cod = arm.mob_code(t)?;
            let (total, resta) = (arm.get_mob_hp(t).filter(|&h| h > 0)?, arm.get_mob_current_hp(t)?);
            (npc.is_boss(cod) && !npc.is_training_dummy(cod) && resta > 0 && !arm.is_dead(t)).then(|| json!({"nome": npc.get_npc_name(cod), "vida": resta, "total": total}))
        });
        // Recarga (percentual) e niveis das suas skills, quando o jogo ja informou.
        if let Some((s, f)) = arm.own_stats_since(ficha) {
            ficha = s;
            if f.whole {
                let v = |k: u16| f64::from(f.values.get(&k).copied().unwrap_or(0));
                escrever(&json!({"rec": [{"t": "reducao", "v": (v(215) - v(385)) / 100.0}]}));
            }
        }
        if let Some((s, _, k)) = arm.skills_since(niveis) {
            niveis = s;
            escrever(&json!({"rec": [{"t": "niveis", "l": k.levels.iter().map(|l| json!([l.skill, l.level])).collect::<Vec<_>>()}]}));
        }
        if volta % 3 == 1 || !jogo {
            janela = if jogo { platform::window_detector::game_client_rect() } else { None };
        }
        // A sala da masmorra: quem esta nela, quem esta pronto e quem pediu para entrar.
        let sala = {
            let s = arm.sala.lock();
            let (nome, dbid) = (arm.local_character_name(), arm.local_dbid());
            let ficha = |n: &str, m: &a2tools_dps_meter_lib::combat::data_storage::PartyMember| json!({"nome": n, "classe": m.job.map(|j| j.class_name()), "servidor": m.server_id, "gs": m.gear_score, "power": m.combat_power, "pronto": m.ready, "lider": m.dbid == s.lider,
                "eu": Some(m.dbid) == dbid || nome.as_deref().is_some_and(|x| x.trim() == n)});
            s.chave.map(|k| json!({"chave": k, "masmorra": s.masmorra, "membros": s.membros.iter().map(|(n, m)| ficha(n, m)).collect::<Vec<_>>(),
                "candidatos": s.candidatos.iter().map(|c| { let mut f = ficha(&c.nome, &c.ficha); f["em"] = json!(c.em); f }).collect::<Vec<_>>()}))
        };
        escrever(&json!({
            "sala": sala,
            "janela": janela.filter(|j| !j.1).map(|j| j.0), "minimizado": janela.is_some_and(|j| j.1),
            "tamanhoPt": pt.len(), "npcap": npcap, "capturando": cap.is_running(), "jogo": jogo, "conectado": porta.current_port().is_some(),
            "agora": agora, "eu": {"nome": arm.local_character_name(), "power": meu},
            "luta": {"alvo": d.target_name, "alvoId": if d.target_mode == "allTargets" { 0 } else { d.target_id }, "tempo": d.battle_time, "jogadores": jogadores},
            "alvo": alvo, "chefe": chefe,
            // Totais do jogo: pontos da semana e Kinah ganho no dia. O app mede a diferenca desde a entrada.
            "pa": arm.abyss_points_at(agora).map(|p| p.0), "paLimite": arm.abyss_points_at(agora).map(|p| p.1), "kinah": arm.kinah_today_at(agora),
        }));
        // Dez leituras por segundo; menos se a conta pesar (muitos alvos no Abismo),
        // para o motor nunca passar de um quinto de um nucleo.
        let passos = (conta.elapsed().as_millis() as u32 * 5 / 50).clamp(2, 16);
        // Os seus golpes ja dados, em lotes curtos, para as marcas de costas e frente.
        for _ in 0..passos {
            tokio::time::sleep(Duration::from_millis(50)).await;
            // O mouse solto (menu, Alt) libera os paineis para arrastar; jogando, eles nao atrapalham.
            let solto = platform::window_detector::cursor_shown().unwrap_or(true);
            if solto != mouse {
                mouse = solto;
                escrever(&json!({"mouse": mouse}));
            }
            // O que entrou na mochila, os drops a vista e os monstros que voce matou.
            let bolsa = arm.take_own_bag();
            let (mut cai, mut abates) = (Vec::new(), 0);
            if let Some((s, l)) = arm.loot_since(saques) {
                saques = s;
                for e in l {
                    match e {
                        LootEvent::Drops { drops, .. } => cai.extend(drops.iter().map(|d| json!([d.item, d.count, d.owner]))),
                        LootEvent::Kill { by_you: true, .. } => abates += 1,
                        _ => {}
                    }
                }
            }
            if !bolsa.is_empty() || !cai.is_empty() || abates > 0 {
                escrever(&json!({"saque": {"bolsa": bolsa, "cai": cai, "abates": abates}}));
            }
            let r = arm.take_own_feed();
            if !r.is_empty() {
                escrever(&json!({"rec": r}));
            }
            let g: Vec<Value> = arm.take_own_hits().iter().filter(|h| !h.incoming && !h.heal).map(|h| {
                let mut nome = nomes.lookup_skill_name(h.skill);
                if nome.is_empty() {
                    nome = nomes.lookup_skill_name(h.skill / 10_000 * 10_000);
                }
                json!({"em": h.at, "nome": nome, "dano": h.damage, "costas": h.back, "frente": h.front, "critico": h.crit, "perfeito": h.perfect, "errou": h.miss, "tempo": h.dot, "jogador": arm.is_known_player(h.target)})
            }).collect();
            if !g.is_empty() {
                escrever(&json!({"golpes": g}));
            }
        }
    }
}
/// Uma luta inventada, para testar o app sem o jogo (`--simular`).
mod simulacao {
    use super::*;
    use a2tools_dps_meter_lib::combat::{data_storage::PartyMember, death_recap::Profile};
    use a2tools_dps_meter_lib::entity::{damage_packet::ParsedDamagePacket, job_class::JobClass, special_damage::SpecialDamage};
    /// `--sala`: uma sala real (do exemplo do projeto) e pedidos no mesmo formato, lidos como se viessem do jogo.
    fn sala(arm: Arc<DataStorage>) {
        use a2tools_dps_meter_lib::capture::stream_processor::StreamProcessor;
        const SALA: &str = "0297a5f908000b3835304b20e8bf9ee588b70563280900000385 4b01000000f6031f020005\
            0c01854b01000000f6030fe4b99de5b79ee4be9de784b6e59ca80600000032000000071700 00f603f6030438390d0000000000000101\
            000200000000000000000000000000000000000000000000040000000000000000000000 00\
            000300000000000000000000000000000000000000000000040000000000000000000000 00\
            000400000000000000000000000000000000000000000000040000000000000000000000 00\
            0e05626401000000f603024d370e000000320000005e160000f603f603046a030d0000000000000101020e0036";
        let bytes: Vec<u8> = { let h: Vec<u8> = SALA.bytes().filter(|b| !b.is_ascii_whitespace()).collect(); h.chunks(2).map(|c| u8::from_str_radix(std::str::from_utf8(c).unwrap(), 16).unwrap()).collect() };
        let ficha = |nome: &str, mundo: u64, id: u64, classe: u32, gs: u32, power: u64| {
            let mut b = (mundo << 48 | id).to_le_bytes().to_vec();
            b.push(nome.len() as u8); b.extend(nome.as_bytes());
            for v in [classe, 45, gs] { b.extend(v.to_le_bytes()); }
            for _ in 0..2 { b.extend((mundo as u16).to_le_bytes()); }
            b.push(4); b.extend(power.to_le_bytes()); b.extend([1, 1]);
            b
        };
        arm.set_local_identity_from_game(101, Some("M7".into()));
        std::thread::spawn(move || {
            let mut p = StreamProcessor::new(arm.clone(), Arc::new(SkillLookup::new()), Arc::new(NpcLookup::new()));
            let mut manda = |corpo: Vec<u8>, espera: u64| {
                let (mut v, mut q) = (corpo.len() + 4, Vec::new());
                while v > 127 { q.push(v as u8 | 128); v >>= 7; }
                q.push(v as u8); q.extend(corpo);
                p.consume_stream(&q);
                std::thread::sleep(Duration::from_millis(espera));
            };
            let com = |ini: &[u8], f: Vec<u8>| { let mut b = ini.to_vec(); b.extend(f); b };
            manda(bytes, 1000);
            manda(com(&[0x21, 0x97, 9, 0, 0, 0], ficha("Nephisss", 2303, 77, 6, 2796, 195_600)), 500);
            manda(com(&[0x30, 0x97], ficha("メSmメ", 1004, 78, 26, 2673, 144_900)), 1000);
            // Outra familia, com a chave da sala, nivel antes da classe e sem o mundo repetido.
            manda(com(&[0x44, 0x92], { let mut b = 588_197u32.to_le_bytes().to_vec(); b.extend((1001u64 << 48 | 90).to_le_bytes()); b.push(7); b.extend(b"JalamEx"); for v in [45u32, 10, 2100] { b.extend(v.to_le_bytes()); } b.extend(114_200u64.to_le_bytes()); b.push(1); b }), 500);
            // Do grupo, mas com a ficha apertada em bytes: fica so o nome e o que nao deixa duvida.
            manda(com(&[0x52, 0x97, 1, 0], { let mut b = (1004u64 << 48 | 91).to_le_bytes().to_vec(); b.push(5); b.extend(b"Astra"); b.extend([29, 45, 0xec, 3]); b.extend(156_800u64.to_le_bytes()); b.push(1); b }), 500);
            // Classe logo depois do nome, sem GS; alguem ja visto por perto; e um pedido respondido.
            manda(com(&[0x52, 0x97, 1, 0], { let mut b = (1001u64 << 48 | 92).to_le_bytes().to_vec(); b.push(6); b.extend(b"Azurea"); b.extend(29u32.to_le_bytes()); b.extend([7, 0, 9]); b.extend(162_400u64.to_le_bytes()); b }), 100);
            arm.note_player_profile(700, Profile { name: Some("Visto".into()), class: Some(JobClass::Chanter), gear_score: Some(2650), ..Default::default() });
            manda(com(&[0x52, 0x97, 1, 0], { let mut b = (1001u64 << 48 | 93).to_le_bytes().to_vec(); b.push(5); b.extend(b"Visto"); b.extend([7, 0, 9, 0]); b.extend(150_400u64.to_le_bytes()); b }), 1100);
            manda(com(&[0x53, 0x97], (1001u64 << 48 | 92).to_le_bytes().to_vec()), 300);
            // Alguem que passou perto: ficha igual, mas nada da sala.
            manda(com(&[0x45, 0x36], ficha("Estranho", 1004, 99, 26, 2673, 144_900)), 500);
            manda(com(&[0x0B, 0x97, 0x0C, 2], ficha("Nephisss", 2303, 77, 6, 2796, 195_600)), 500);
            manda(com(&[0x16, 0x97], { let mut b = (2303u64 << 48 | 77).to_le_bytes().to_vec(); b.push(1); b }), 1000);
            manda(vec![0x1D, 0x97, 0, 0], 0);
        });
    }
    pub fn comecar(arm: Arc<DataStorage>) {
        if std::env::args().any(|a| a == "--sala") { return sala(arm); }
        let g = [(101, "Kinho", JobClass::Assassin, 219_500, 3050, 5200, 11), (102, "Mellina", JobClass::Cleric, 225_100, 3110, 1900, 17),
                 (103, "Agamemnon", JobClass::Gladiator, 231_000, 3180, 4300, 12), (104, "Sintheus", JobClass::Ranger, 214_300, 2990, 4700, 14)];
        // Como quando o app abre com o personagem ja logado: o nome nao chegou.
        let sem_nome = std::env::args().any(|a| a == "--sem-nome");
        if !sem_nome { arm.set_local_identity_from_game(101, Some("Kinho".into())); }
        arm.note_own_combat_power(219_500);
        arm.set_party_roster(g.iter().enumerate().map(|(i, x)| (x.1.to_string(), PartyMember { slot: i as u8 + 1, level: 45, gear_score: x.4, combat_power: x.3, server_id: 1001, dbid: 1000 + i as u64, job: Some(x.2), ready: false })).collect(), true);
        for x in &g { arm.append_nickname_authoritative(x.0, x.1); }
        arm.note_player_profile(900, Profile { name: Some("Kale".into()), class: Some(JobClass::Gladiator), level: Some(45), gear_score: Some(3293), combat_power: Some(241_500), ..Default::default() });
        std::thread::spawn(move || {
            let (mut pa, mut k) = (3966u64, 1_250_000u64);
            for n in 0u64.. {
                let t = clock::now_ms();
                for x in &g {
                    let mut p = ParsedDamagePacket::new();
                    p.set_actor_id(x.0); p.set_target_id(5000); p.set_damage(x.5 + (n % 7) as i32 * 90); p.set_skill_code(x.6 * 1_000_000 + 10_000); p.set_timestamp(t);
                    arm.append_damage(p);
                }
                // Golpes no jogador inimigo: abertura pelas costas, depois de frente.
                arm.append_nickname_authoritative(900, "Kale");
                let (cod, base) = [(13_350_000, 1500), (13_010_000, 420), (13_300_000, 2100), (13_130_000, 1800)][(n % 4) as usize];
                let mut p = ParsedDamagePacket::new();
                p.set_actor_id(101); p.set_target_id(900); p.set_damage(base + (n % 5) as i32 * 37); p.set_skill_code(cod); p.set_timestamp(t);
                let mut e = vec![if n % 10 < 6 { SpecialDamage::Back } else { SpecialDamage::Frontal }];
                if n % 3 == 0 { e.push(SpecialDamage::Critical); }
                p.set_specials(e);
                arm.append_damage(p);
                if n % 12 == 0 { pa += 105; k += 8_400; arm.set_abyss_points(pa, 60_000, t); arm.set_kinah_today(k, t, false); }
                // `--sala`: a sala da expedicao antes da luta (os golpes so depois).
                if n == 6 { arm.note_target(900); }
                // Mellina cai e levanta; Sintheus cai e fica no chao.
                match n { 0 => for i in 101..105 { arm.note_hp(i, 20_000) }, 8 => arm.note_hp(102, 0), 13 => arm.note_hp(102, 9_000), 15 => arm.note_hp(104, 0), _ => {} }
                // As suas skills e buffs, com os bytes que o jogo manda.
                let quadro = |corpo: Vec<u8>| { let mut q = vec![(corpo.len() + 4) as u8]; q.extend(corpo); q };
                let usos = [13_350_050u32, 13_300_050, 13_130_050, 13_070_000, 13_260_000, 13_310_000];
                if n % 5 == 0 {
                    let mut c = vec![0x02, 0x38, 101, 0];
                    c.extend(usos[(n / 5 % 6) as usize].to_le_bytes());
                    c.extend([(n % 256) as u8, 0, 101, 0, 0, 0, 0, 0x90, 0x4E, 1, 0]);
                    arm.note_own_feed(t, &quadro(c));
                }
                if n % 16 < 3 {
                    let mut c = vec![0x2A, 0x38, 101, 1, 0, (n % 100) as u8];
                    c.extend(130_000_021u32.to_le_bytes());
                    c.extend(6_000i64.to_le_bytes());
                    c.extend((t + 3_600_000 + 6_000).to_le_bytes());
                    c.extend([101, 1]);
                    c.extend([0u8; 13]);
                    arm.note_own_feed(t, &quadro(c));
                }
                // Mochila: Kinah vinculado, pedra de aprimoramento e, as vezes, um item dourado.
                let mut item = |muda: u8, inst: u32, item: u32, total: u64| {
                    let mut c = vec![0x1B, 0x56, 1, muda, 0];
                    c.extend(inst.to_le_bytes()); c.extend([0, 5, 0, 0]); c.extend(item.to_le_bytes()); c.extend(total.to_le_bytes()); c.push(1); c.extend([0u8; 16]);
                    arm.note_own_bag(&quadro(c));
                };
                if n % 3 == 0 { item(1, 77, 930_100_001, 500_000 + n / 3 * 1007); }
                if n % 8 == 0 { item(1, 78, 930_100_023, 900 + n / 8); }
                if n % 20 == 10 { item(0, 5000 + n as u32, 110_130_007, 1); }
                if n == 12 { arm.note_own_combat_power(221_040); } // trocou de equipamento
                std::thread::sleep(Duration::from_millis(400));
            }
        });
    }
}
