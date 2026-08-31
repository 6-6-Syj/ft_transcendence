#[cfg(target_arch = "wasm32")]
fn main() {}

#[cfg(not(target_arch = "wasm32"))]
fn main() {
    use chess_engine::board::Board;
    use chess_engine::board::fen::FenInfo;
    use chess_engine::engine::minimax::find_best_move;
    use chess_engine::engine::search_context::{SearchContext, SearchParams};
    use std::collections::HashMap;
    use std::time::{Duration, Instant};

    let fen = "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1";
    let depth: u8 = std::env::var("FLAMEGRAPH_DEPTH")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(7);
    let target_secs: u64 = std::env::var("FLAMEGRAPH_SECS")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(10);

    println!("profiling depth={depth} for {target_secs}s ...");

    let guard = pprof::ProfilerGuard::new(1000).unwrap();

    let mut ctx = SearchContext::new();
    let history = HashMap::new();
    let deadline = Instant::now() + Duration::from_secs(target_secs);
    let mut iters: u64 = 0;
    while Instant::now() < deadline {
        let FenInfo {
            mut board,
            active_color,
            ..
        } = Board::board_from_fen(fen);
        board.sync_hash(active_color);

        ctx.reset_game_context();
        let mut params = SearchParams::new(&mut ctx, &history, 0);
        find_best_move(
            &mut board,
            active_color,
            depth,
            i32::MIN,
            i32::MAX,
            &mut params,
        );
        iters += 1;
    }
    println!("{iters} iterations done");

    let report = guard.report().build().unwrap();
    let file = std::fs::File::create("flamegraph.svg").unwrap();
    report.flamegraph(file).unwrap();

    let path = std::fs::canonicalize("flamegraph.svg").unwrap();
    let url = format!("file://{}", path.display());
    let opened = std::process::Command::new("google-chrome")
        .arg(&url)
        .spawn()
        .is_ok();
    let label = if opened {
        "flamegraph.svg opened in google-chrome"
    } else {
        "flamegraph.svg written (google-chrome not found — click to open)"
    };
    println!("\x1b]8;;{url}\x1b\\{label}\x1b]8;;\x1b\\");
}
