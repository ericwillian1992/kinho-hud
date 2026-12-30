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
    if let Some(pid) = valor("--pid").and_then(|p| p.parse().ok()) {
        platform::window_detector::choose_game(pid);
    }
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
    let listar = || {
        let (l, p, c) = platform::window_detector::open_games();
        a2tools_dps_meter_lib::capture::dono::definir(l.iter().map(|g| g.pid).collect(), p);
        (l.iter().map(|g| json!({"pid": g.pid, "area": g.rect, "frente": g.front})).collect::<Vec<_>>(), p, c)
    };
    // Antes do primeiro pacote: de qual jogo ele e.
    let (mut jogos, mut pid, mut coberto) = listar();
    if simular && std::env::args().any(|a| a == "--dois") {
        simulacao::dois(tx.clone());
    }
    let cap = PcapCapturer::new(tx, porta.clone());
    let mut desp = CaptureDispatcher::new(arm.clone(), hab, npc.clone(), porta.clone(), ping);
    desp.set_dot_skill_ids(dots.iter().copied().collect());
    tokio::spawn(async move { desp.run(rx).await });
    if simular {
        simulacao::comecar(arm.clone());
    }

    let (mut ficha, mut niveis, mut saques) = (0, 0, 0);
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
            escrever(&json!({"diag": {"janelas": platform::window_detector::describe_candidates(), "processo": platform::window_detector::game_running_for_meter_visibility(), "telaCheia": jogo && platform::window_detector::exclusive_full_screen(), "admin": platform::admin::is_admin(), "porta": porta.current_port(), "rede": porta.current_device(), "lido": porta.last_parsed_at_ms(), "meuNome": arm.local_character_name(), "aions": jogos, "aion": pid, "donos": a2tools_dps_meter_lib::capture::dono::resumo(), "grupo": arm.sala.lock().sobras.iter().map(|(t, h)| json!([t, h])).collect::<Vec<_>>()}}));
        }
        volta = volta.wrapping_add(1);
        let conta = std::time::Instant::now();
        let agora = clock::now_ms();
        // So o que o app mostra: quem e o inimigo e a forca dele.
        let alvo = arm.enemy_now(agora).map(|e| json!({"nome": e["name"], "classe": e["class"], "nivel": e["level"], "gs": e["gearScore"], "power": e["combatPower"], "legiao": e["legion"], "lado": "enemy"}));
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
        if volta % 3 == 1 {
            // Com mais de um AION aberto, o app mostra a lista e cada um tem o seu motor.
            (jogos, pid, coberto) = listar();
        }
        if volta % 3 == 1 || !jogo {
            janela = if jogo { platform::window_detector::game_client_rect() } else { None };
        }
        // A sala da masmorra: quem esta nela, quem esta pronto e quem pediu para entrar.
        let sala = {
            let mut s = arm.sala.lock();
            s.passar(agora);
            let s = &*s;
            let (nome, dbid) = (arm.local_character_name(), arm.local_dbid());
            let ficha = |n: &str, m: &a2tools_dps_meter_lib::combat::data_storage::PartyMember| json!({"nome": n, "classe": m.job.map(|j| j.class_name()), "servidor": m.server_id, "gs": m.gear_score, "power": m.combat_power, "pronto": m.ready, "lider": m.dbid == s.lider,
                "eu": Some(m.dbid) == s.eu || Some(m.dbid) == dbid || nome.as_deref().is_some_and(|x| x.trim() == n)});
            s.chave.map(|k| json!({"chave": k, "masmorra": s.masmorra, "membros": s.membros.iter().map(|(n, m)| ficha(n, m)).collect::<Vec<_>>(),
                "candidatos": s.candidatos.iter().enumerate().map(|(i, c)| { let mut f = ficha(&c.nome, &c.ficha); f["em"] = json!(c.em); f["resta"] = json!((i == 0).then(|| s.resta(agora) / 1000)); f }).collect::<Vec<_>>()}))
        };
        escrever(&json!({
            "sala": sala, "jogos": jogos, "pid": pid, "coberto": coberto,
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
    fn bytes_da_sala() -> Vec<u8> {
        const SALA: &str = "0297a5f908000b3835304b20e8bf9ee588b70563280900000385 4b01000000f6031f020005\
            0c01854b01000000f6030fe4b99de5b79ee4be9de784b6e59ca80600000032000000071700 00f603f6030438390d0000000000000101\
            000200000000000000000000000000000000000000000000040000000000000000000000 00\
            000300000000000000000000000000000000000000000000040000000000000000000000 00\
            000400000000000000000000000000000000000000000000040000000000000000000000 00\
            0e05626401000000f603024d370e000000320000005e160000f603f603046a030d0000000000000101020e0036";
        { let h: Vec<u8> = SALA.bytes().filter(|b| !b.is_ascii_whitespace()).collect(); h.chunks(2).map(|c| u8::from_str_radix(std::str::from_utf8(c).unwrap(), 16).unwrap()).collect() }
    }
    /// `--sala`: uma sala real (do exemplo do projeto) e pedidos no mesmo formato, lidos como se viessem do jogo.
    fn sala(arm: Arc<DataStorage>) {
        use a2tools_dps_meter_lib::capture::stream_processor::StreamProcessor;
        let bytes = bytes_da_sala();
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
            manda(bytes, 1000);
            // Pedidos como o jogo os manda (26/12/2026), com nomes inventados: sem o tamanho e a chave.
            const PEDIDOS: [&str; 3] = [
                "1111110000006109080000002d000000f4090000055465737465610900000000b94302000000000001d614d7b3a2010000",
                "2222220000006609240000002d000000220a00000c43616e64696461746f446f696609000000006b75020000000000013038d7b3a2010000",
                "3333330000006409140000002d000000b40d0000074578656d706c6f640900000000ca37040000000000015243d7b3a2010000"];
            let hex = |h: &str| h.as_bytes().chunks(2).map(|c| u8::from_str_radix(std::str::from_utf8(c).unwrap(), 16).unwrap()).collect::<Vec<u8>>();
            for p in PEDIDOS {
                manda([vec![0x07, 0x97], 588_197u32.to_le_bytes().to_vec(), hex(p)].concat(), 700);
            }
            std::thread::sleep(Duration::from_millis(19_000)); // o primeiro vence sozinho
            manda(vec![0x09, 0x97, 0, 0], 1000); // o segundo, rejeitado
            manda(vec![0x09, 0x97, 0, 0], 50); // o terceiro, aceito, e entra na sala
            manda(hex("0b970c023333330000006409074578656d706c6f140000002d000000b40d0000006409640904ca370400000000000101"), 1000);
            manda(vec![0x1D, 0x97, 0, 0], 0);
        });
    }
    /// `--dois`: dois jogos ao mesmo tempo, pela mesma porta do servidor. As portas de cada um vem de
    /// `--portas a,b`.
    pub fn dois(tx: tokio::sync::mpsc::Sender<CapturedPayload>) {
        let a: Vec<String> = std::env::args().collect();
        let portas: Vec<u16> = a.iter().position(|x| x == "--portas").and_then(|i| a.get(i + 1)).map(|p| p.split(',').filter_map(|x| x.parse().ok()).collect()).unwrap_or_default();
        std::thread::spawn(move || {
            for n in 0u32.. {
                for (i, &porta) in portas.iter().enumerate() {
                    // A sala de cada um: outra chave e outro nome no lugar de "M7".
                    let mut c = bytes_da_sala();
                    c[2] = 0x10 + i as u8;
                    if let Some(k) = c.windows(3).position(|w| w == b"\x02M7") { c[k + 1..k + 3].copy_from_slice(&[b'J', b'1' + i as u8]); }
                    let (mut v, mut q) = (c.len() + 4, Vec::new());
                    while v > 127 { q.push(v as u8 | 128); v >>= 7; }
                    q.push(v as u8); q.extend(c);
                    q.extend([0x0E, 0x00, 0x36, 0, 0, 0, 0, 0, 0, 0, 0]);
                    let pac = CapturedPayload { src_port: 56500, dst_port: porta, data: q, device_name: Some("Adapter for loopback traffic capture".into()), captured_at_ms: 0, src_ip: None, dst_ip: None, tcp_seq: 0, tcp_ack: n };
                    if tx.blocking_send(pac).is_err() { return; }
                }
                std::thread::sleep(Duration::from_millis(50));
            }
        });
    }
    pub fn comecar(arm: Arc<DataStorage>) {
        if std::env::args().any(|a| a == "--dois") { return; }
        if std::env::args().any(|a| a == "--sala") { return sala(arm); }
        let g = [(101, "Kinho", JobClass::Assassin, 219_500, 3050, 5200, 11), (102, "Mellina", JobClass::Cleric, 225_100, 3110, 1900, 17),
                 (103, "Agamemnon", JobClass::Gladiator, 231_000, 3180, 4300, 12), (104, "Sintheus", JobClass::Ranger, 214_300, 2990, 4700, 14)];
        // Como quando o app abre com o personagem ja logado: o nome nao chegou.
        let sem_nome = std::env::args().any(|a| a == "--sem-nome");
        if !sem_nome { arm.set_local_identity_from_game(101, Some("Kinho".into())); }
        arm.note_own_combat_power(219_500);
        arm.set_party_roster(g.iter().enumerate().map(|(i, x)| (x.1.to_string(), PartyMember { slot: i as u8 + 1, level: 45, gear_score: x.4, combat_power: x.3, server_id: 1001, dbid: 1000 + i as u64, job: Some(x.2), ready: false })).collect(), true);
        for x in &g { arm.append_nickname_authoritative(x.0, x.1); }
        // `--arena`: o inimigo e do seu proprio lado, a ficha chega depois de
        // selecionado, e o jogo perde o alvo no meio da luta.
        let arena = std::env::args().any(|a| a == "--arena");
        let ficha_kale = Profile { name: Some("Kale".into()), class: Some(JobClass::Gladiator), level: Some(45), gear_score: Some(3293), combat_power: Some(241_500), server_id: Some(1001), ..Default::default() };
        if !arena { arm.note_player_profile(900, Profile { name: Some("Kale".into()), class: Some(JobClass::Gladiator), level: Some(45), gear_score: Some(3293), combat_power: Some(241_500), ..Default::default() }); }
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
                if !arena || (8..30).contains(&n) { arm.append_damage(p); }
                if arena { match n { 4 => arm.note_player_profile(900, ficha_kale.clone()), 2 => arm.note_target(900), 12 => arm.note_left_view(900), 18 => arm.note_target(5000), 40 => arm.note_map_load(500_001), _ => {} } }
                // O inimigo bate de volta, muitas vezes: a leitura nao pode travar com isso.
                if arena && (8..30).contains(&n) {
                    for k in 0..20_000 { let mut p = ParsedDamagePacket::new(); p.set_actor_id(900); p.set_target_id(101); p.set_damage(300 + k % 50); p.set_skill_code(12_010_000); p.set_timestamp(t); arm.append_damage(p); }
                }
                if n % 12 == 0 { pa += 105; k += 8_400; arm.set_abyss_points(pa, 60_000, t); arm.set_kinah_today(k, t, false); }
                // `--sala`: a sala da expedicao antes da luta (os golpes so depois).
                if n == 6 && !arena { arm.note_target(900); }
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
