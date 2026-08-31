#[cfg(test)]
mod bench_tests {
    use std::collections::HashMap;
    use std::time::Instant;

    use super::super::tests::perft;
    use crate::Board;
    use crate::board::cell::Color::White;
    use crate::engine::minimax::find_best_move;
    use crate::engine::search_context::{SearchContext, SearchParams};

    const POSITIONS: &[(&str, &str)] = &[
        (
            "start",
            "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        ),
        (
            "kiwipete",
            "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",
        ),
    ];

    fn fmt_num(n: u64) -> String {
        let s = n.to_string();
        let mut out = String::with_capacity(s.len() + s.len() / 3);
        for (i, c) in s.chars().rev().enumerate() {
            if i > 0 && i % 3 == 0 {
                out.push(' ');
            }
            out.push(c);
        }
        out.chars().rev().collect()
    }

    fn fmt_compact(n: u64) -> String {
        if n >= 1_000_000 {
            format!("{:.1}M", n as f64 / 1_000_000.0)
        } else {
            fmt_num(n)
        }
    }

    #[test]
    #[ignore]
    fn bench_find_best_move() {
        let max_depth: u8 = std::env::var("BENCH_MAX_DEPTH")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(12);

        for (label, fen) in POSITIONS {
            let fi = Board::board_from_fen(fen);
            println!("\n[bench] {label}  (max depth = {max_depth})");
            println!(
                "  {:>7}  {:>10}  {:>34}  {:>14}  {:>6}  {:>6}",
                "depth", "ms", "nodes total (normal/q)", "nps", "EBF", "cut%"
            );

            let mut ctx = SearchContext::new();
            let history = HashMap::new();
            let mut prev_nodes: u64 = 0;
            for depth in 1..=max_depth {
                let mut board = fi.board.clone();
                let color = fi.active_color;
                board.sync_hash(color);

                ctx.stats.reset();
                let mut params = SearchParams::new(&mut ctx, &history, 0);

                let start = Instant::now();
                find_best_move(&mut board, color, depth, i32::MIN, i32::MAX, &mut params);
                let ms = start.elapsed().as_millis().max(1) as u64;

                let nodes = ctx.stats.nodes;
                let q_nodes = ctx.stats.quiescence_nodes;
                let total_nodes = nodes + q_nodes;
                let nps = total_nodes * 1000 / ms;
                let ebf = if prev_nodes > 0 {
                    nodes as f64 / prev_nodes as f64
                } else {
                    0.0
                };
                let cut_pct = if ctx.stats.interior_nodes > 0 {
                    ctx.stats.cutoffs as f64 * 100.0 / ctx.stats.interior_nodes as f64
                } else {
                    0.0
                };

                let node_str = format!(
                    "{} ({}/{})",
                    fmt_num(total_nodes),
                    fmt_compact(nodes),
                    fmt_compact(q_nodes)
                );
                println!(
                    "  {:>7}  {:>10}  {:>34}  {:>14}  {:>6.2}  {:>5.1}%",
                    depth,
                    fmt_num(ms),
                    node_str,
                    fmt_num(nps),
                    ebf,
                    cut_pct
                );
                prev_nodes = nodes;
            }
        }
    }

    const PERFT_REFERENCE: [u64; 6] = [20, 400, 8902, 197281, 4865609, 119060324];

    #[test]
    #[ignore]
    fn bench_perft() {
        let max_depth: u8 = std::env::var("BENCH_PERFT_DEPTH")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(5);

        const GREEN: &str = "\x1b[32m";
        const RED: &str = "\x1b[31m";
        const RESET: &str = "\x1b[0m";

        println!();
        let mut mismatches = Vec::new();
        for depth in 1..=max_depth {
            let mut board = Board::init_board();
            let start = Instant::now();
            let nodes = perft(&mut board, White, depth);
            let ms = start.elapsed().as_millis().max(1);

            let check = match PERFT_REFERENCE.get(depth as usize - 1) {
                Some(&expected) if nodes == expected => format!("{GREEN}OK{RESET}"),
                Some(&expected) => {
                    mismatches.push((depth, expected, nodes));
                    format!("{RED}KO (expected {expected}){RESET}")
                }
                None => "?".to_string(),
            };

            println!(
                "[bench] perft d{depth:<2}: {:>8}ms | {:>14} nodes | {:>14} nps  {check}",
                fmt_num(ms as u64),
                fmt_num(nodes),
                fmt_num(nodes * 1000 / ms as u64),
            );
        }
        assert!(
            mismatches.is_empty(),
            "perft node count regression(s): {mismatches:?} (depth, expected, got)"
        );
    }
}
