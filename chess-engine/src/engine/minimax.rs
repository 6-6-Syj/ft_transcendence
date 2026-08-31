use crate::Board;
use crate::board::cell::Cell::*;
use crate::board::cell::Color;
use crate::board::cell::Piece::*;
use crate::board::is_king_exposed::is_king_exposed;
use crate::board::moves::move_gen::generate_moves;
use crate::board::moves::move_structs::Move;
use crate::board::moves::move_structs::MoveList;
use crate::board::moves::move_structs::MoveType::Promotion;
use crate::engine::evaluator::{
    BISHOP_VALUE, KNIGHT_VALUE, PAWN_VALUE, QUEEN_VALUE, ROOK_VALUE, evaluate,
};
use crate::engine::move_ordering::move_order_score;
use crate::engine::search_context::{SearchContext, SearchParams, TT_SIZE};
use crate::engine::ttentry::{CompactMove, TtEntry, TtFlag, encode_move};
use crate::engine::zobrist::zobrist;

#[cfg(target_arch = "wasm32")]
fn now_ms() -> f64 {
    js_sys::Date::now()
}

#[cfg(not(target_arch = "wasm32"))]
fn now_ms() -> f64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs_f64() * 1000.0)
        .unwrap_or(0.0)
}

const MATE_SCORE: i32 = 1_000_000;
const MATE_THRESHOLD: i32 = 990_000;

fn pick_best(moves: &mut [Move], scores: &mut [i32]) {
    let mut best = 0;
    for j in 1..moves.len() {
        if scores[j] > scores[best] {
            best = j;
        }
    }
    moves.swap(0, best);
    scores.swap(0, best);
}

pub fn minimax(
    board: &mut Board,
    depth: u8,
    active_player: Color,
    mut alpha: i32,
    mut beta: i32,
    ply: u8,
    params: &mut SearchParams,
) -> i32 {
    params.ctx.incremente_node();

    if params.ctx.stats.max_nodes > 0 && params.ctx.stats.nodes >= params.ctx.stats.max_nodes {
        params.ctx.stats.aborted = true;
        return 0;
    }

    if params.ctx.stats.deadline > 0.0
        && params.ctx.stats.nodes & 2047 == 0
        && now_ms() >= params.ctx.stats.deadline
    {
        params.ctx.stats.aborted = true;
        return 0;
    }

    if params.game_history.get(&board.hash).copied().unwrap_or(0) >= 2 {
        return 0;
    }

    if params.fifty_count >= 100 {
        return 0;
    }

    if depth == 0 {
        params.ctx.stats.record_leaf();
        return quiescence_minimax(board, alpha, beta, active_player, params.ctx, ply + 1);
    }

    params.ctx.stats.record_interior_node();

    let orig_alpha = alpha;
    let orig_beta = beta;

    let mut tt_move: Option<CompactMove> = None;
    {
        let idx = (board.hash as usize) & (TT_SIZE - 1);
        let entry = params.ctx.tt[idx];
        if entry.key == board.hash {
            tt_move = entry.best_move;
            if entry.generation == params.ctx.tt_generation && entry.depth >= depth {
                match entry.flag {
                    TtFlag::Exact => {
                        params.ctx.stats.record_tt_cutoff();
                        let score = score_from_tt(entry.score, ply as i32);
                        return score;
                    }
                    TtFlag::LowerBound => alpha = alpha.max(entry.score),
                    TtFlag::UpperBound => beta = beta.min(entry.score),
                }
                if alpha >= beta {
                    params.ctx.stats.record_tt_cutoff();
                    let score = score_from_tt(entry.score, ply as i32);
                    return score;
                }
            }
        }
    }

    let mut move_list = MoveList::new();
    generate_moves(board, &active_player, &mut move_list, false);
    let moves = &mut move_list.moves[..move_list.count];

    if moves.is_empty() {
        return if is_king_exposed(board, &active_player) {
            is_mate_or_pat(active_player, ply)
        } else {
            let stalemate: i32 = 50;
            if board.score > 300 {
                -stalemate
            } else if board.score < -300 {
                stalemate
            } else {
                0
            }
        };
    }

    let opponent = match active_player {
        Color::White => Color::Black,
        Color::Black => Color::White,
    };

    let [killer1, killer2] = params.ctx.killers.get(depth as usize);

    let original_null = params.null_move_allowed;
    let original_fifty = params.fifty_count;

    if params.null_move_allowed
        && depth >= 3
        && !is_king_exposed(board, &active_player)
        && has_non_pawn_material(board, active_player)
        && has_non_pawn_material(board, opponent)
    {
        let zt = zobrist();
        let prev_ep = board.en_passant;
        let prev_hash = board.hash;
        board.hash ^= zt.side_to_move;
        if let Some(ep) = prev_ep {
            board.hash ^= zt.en_passant[ep.col as usize];
        }
        board.en_passant = None;
        params.null_move_allowed = false;
        if active_player == Color::White {
            let null_score = minimax(
                board,
                depth - 3,
                opponent,
                beta.saturating_sub(1),
                beta,
                ply + 1,
                params,
            );
            board.en_passant = prev_ep;
            board.hash = prev_hash;
            params.null_move_allowed = original_null;
            if null_score >= beta {
                params.ctx.stats.record_cutoff();
                return beta;
            }
        } else {
            let null_score = minimax(
                board,
                depth - 3,
                opponent,
                alpha,
                alpha.saturating_add(1),
                ply + 1,
                params,
            );
            board.en_passant = prev_ep;
            board.hash = prev_hash;
            params.null_move_allowed = original_null;
            if null_score <= alpha {
                params.ctx.stats.record_cutoff();
                return alpha;
            }
        }
    }

    params.null_move_allowed = true;

    let moves_n = moves.len();
    let mut scores = [0; 256];
    for (j, mv) in moves.iter().enumerate() {
        scores[j] = move_order_score(
            mv,
            board[(mv.origin.row as usize, mv.origin.col as usize)].get_piece(),
            killer1,
            killer2,
            &params.ctx.history,
            tt_move,
        );
    }

    if active_player == Color::White {
        let mut max_eval = i32::MIN;
        let mut best_move_found: Option<Move> = None;
        for i in 0..moves_n {
            pick_best(&mut moves[i..], &mut scores[i..moves_n]);
            let m = moves[i];
            if depth == 1
                && m.capture == Free
                && !matches!(m.move_type, Promotion(_))
                && m.check.is_none()
                && board.score + QUEEN_VALUE < alpha
            {
                continue;
            }
            params.fifty_count = update_fifty_count(board, &m, original_fifty);
            board.apply_move(&m, active_player);
            let gives_check = is_king_exposed(board, &opponent);

            let ext: u8 = u8::from(gives_check && depth == 1);
            params.ctx.stats.enter_depth();
            let score = if i == 0 {
                minimax(
                    board,
                    depth - 1 + ext,
                    opponent,
                    alpha,
                    beta,
                    ply + 1,
                    params,
                )
            } else {
                let is_quiet = m.capture == Free
                    && !matches!(m.move_type, Promotion(_))
                    && m.check.is_none()
                    && killer1 != Some(m)
                    && killer2 != Some(m);

                let r: u8 = if is_quiet && !gives_check && depth >= 3 && i >= 3 {
                    if i >= 6 { 2 } else { 1 }
                } else {
                    0
                };
                let scout = minimax(
                    board,
                    (depth - 1 + ext).saturating_sub(r),
                    opponent,
                    alpha,
                    alpha.saturating_add(1),
                    ply + 1,
                    params,
                );
                if scout > alpha && (r > 0 || scout < beta) {
                    minimax(
                        board,
                        depth - 1 + ext,
                        opponent,
                        alpha,
                        beta,
                        ply + 1,
                        params,
                    )
                } else {
                    scout
                }
            };
            params.ctx.stats.leave_depth();
            params.fifty_count = original_fifty;
            board.undo_move(m, active_player);
            if params.ctx.stats.aborted {
                break;
            }

            if score > max_eval {
                max_eval = score;
                best_move_found = Some(m);
            }
            alpha = alpha.max(score);
            if alpha >= beta {
                if m.capture == Free {
                    params.ctx.killers.update(depth as usize, m);
                    let from = m.origin.row as usize * 8 + m.origin.col as usize;
                    let to = m.dest.row as usize * 8 + m.dest.col as usize;
                    params.ctx.history.update(from, to, depth);
                }
                params.ctx.stats.record_cutoff();
                break;
            }
        }
        let flag = if max_eval <= orig_alpha {
            TtFlag::UpperBound
        } else if max_eval >= orig_beta {
            TtFlag::LowerBound
        } else {
            TtFlag::Exact
        };
        if max_eval != i32::MIN {
            let idx = (board.hash as usize) & (TT_SIZE - 1);
            let slot = &params.ctx.tt[idx];
            if slot.key == 0 || slot.generation != params.ctx.tt_generation || depth >= slot.depth {
                params.ctx.tt[idx] = TtEntry {
                    key: board.hash,
                    score: score_to_tt(max_eval, ply as i32),
                    depth,
                    generation: params.ctx.tt_generation,
                    flag,
                    best_move: best_move_found.map(|m| encode_move(&m)),
                };
                params.ctx.stats.record_tt_store();
            }
        }
        params.null_move_allowed = original_null;
        max_eval
    } else {
        let mut min_eval = i32::MAX;
        let mut best_move_found: Option<Move> = None;
        for i in 0..moves_n {
            pick_best(&mut moves[i..], &mut scores[i..moves_n]);
            let m = moves[i];
            if depth == 1
                && m.capture == Free
                && !matches!(m.move_type, Promotion(_))
                && m.check.is_none()
                && board.score - QUEEN_VALUE > beta
            {
                continue;
            }
            params.fifty_count = update_fifty_count(board, &m, original_fifty);
            board.apply_move(&m, active_player);
            let gives_check = is_king_exposed(board, &opponent);
            let ext: u8 = u8::from(gives_check && depth == 1);
            params.ctx.stats.enter_depth();
            let score = if i == 0 {
                minimax(
                    board,
                    depth - 1 + ext,
                    opponent,
                    alpha,
                    beta,
                    ply + 1,
                    params,
                )
            } else {
                let is_quiet = m.capture == Free
                    && !matches!(m.move_type, Promotion(_))
                    && m.check.is_none()
                    && killer1 != Some(m)
                    && killer2 != Some(m);
                let r: u8 = if is_quiet && !gives_check && depth >= 3 && i >= 3 {
                    if i >= 6 { 2 } else { 1 }
                } else {
                    0
                };
                let scout = minimax(
                    board,
                    (depth - 1 + ext).saturating_sub(r),
                    opponent,
                    beta.saturating_sub(1),
                    beta,
                    ply + 1,
                    params,
                );
                if scout < beta && (r > 0 || scout > alpha) {
                    minimax(
                        board,
                        depth - 1 + ext,
                        opponent,
                        alpha,
                        beta,
                        ply + 1,
                        params,
                    )
                } else {
                    scout
                }
            };
            params.ctx.stats.leave_depth();
            params.fifty_count = original_fifty;
            board.undo_move(m, active_player);
            if params.ctx.stats.aborted {
                break;
            }

            if score < min_eval {
                min_eval = score;
                best_move_found = Some(m);
            }
            beta = beta.min(score);
            if alpha >= beta {
                if m.capture == Free {
                    params.ctx.killers.update(depth as usize, m);
                    let from = m.origin.row as usize * 8 + m.origin.col as usize;
                    let to = m.dest.row as usize * 8 + m.dest.col as usize;
                    params.ctx.history.update(from, to, depth);
                }
                params.ctx.stats.record_cutoff();
                break;
            }
        }
        let flag = if min_eval <= orig_alpha {
            TtFlag::UpperBound
        } else if min_eval >= orig_beta {
            TtFlag::LowerBound
        } else {
            TtFlag::Exact
        };
        if min_eval != i32::MAX {
            let idx = (board.hash as usize) & (TT_SIZE - 1);
            let slot = &params.ctx.tt[idx];
            if slot.key == 0 || slot.generation != params.ctx.tt_generation || depth >= slot.depth {
                params.ctx.tt[idx] = TtEntry {
                    key: board.hash,
                    score: score_to_tt(min_eval, ply as i32),
                    depth,
                    generation: params.ctx.tt_generation,
                    flag,
                    best_move: best_move_found.map(|m| encode_move(&m)),
                };
                params.ctx.stats.record_tt_store();
            }
        }
        params.null_move_allowed = original_null;
        min_eval
    }
}

fn update_fifty_count(board: &Board, m: &Move, fifty_count: u32) -> u32 {
    let is_pawn = board[(m.origin.row as usize, m.origin.col as usize)].get_piece() == Some(&Pawn);
    if m.capture != Free || is_pawn {
        0
    } else {
        fifty_count + 1
    }
}

fn has_non_pawn_material(board: &Board, color: Color) -> bool {
    for row in 0..8usize {
        for col in 0..8usize {
            if let Occupied(piece, c) = board[(row, col)]
                && c == color
                && !matches!(piece, Pawn | King)
            {
                return true;
            }
        }
    }
    false
}

fn is_mate_or_pat(active_player: Color, ply: u8) -> i32 {
    if active_player == Color::White {
        -MATE_SCORE + ply as i32
    } else {
        MATE_SCORE - ply as i32
    }
}

pub fn find_best_move(
    board: &mut Board,
    active_player: Color,
    depth: u8,
    alpha: i32,
    beta: i32,
    params: &mut SearchParams,
) -> (Option<Move>, i32) {
    let mut move_list = MoveList::new();
    generate_moves(board, &active_player, &mut move_list, false);
    let moves = &mut move_list.moves[..move_list.count];

    if moves.is_empty() {
        return (None, 0);
    }

    let opponent = match active_player {
        Color::White => Color::Black,
        Color::Black => Color::White,
    };

    let tt_move: Option<CompactMove> = {
        let idx = (board.hash as usize) & (TT_SIZE - 1);
        let e = params.ctx.tt[idx];
        if e.key == board.hash {
            e.best_move
        } else {
            None
        }
    };
    let mut best_move = None;
    let mut best_score;
    let [killer1, killer2] = params.ctx.killers.get(depth as usize);
    let original_fifty = params.fifty_count;
    params.null_move_allowed = true;

    let moves_n = moves.len();
    let mut scores = [0i32; 256];
    for (j, mv) in moves.iter().enumerate() {
        scores[j] = move_order_score(
            mv,
            board[(mv.origin.row as usize, mv.origin.col as usize)].get_piece(),
            killer1,
            killer2,
            &params.ctx.history,
            tt_move,
        );
    }

    if active_player == Color::White {
        best_score = i32::MIN;
        let mut alpha = alpha;
        for i in 0..moves_n {
            pick_best(&mut moves[i..], &mut scores[i..moves_n]);
            let m = moves[i];
            params.fifty_count = update_fifty_count(board, &m, original_fifty);
            board.apply_move(&m, active_player);
            let gives_check = is_king_exposed(board, &opponent);
            let ext: u8 = u8::from(gives_check && depth == 1);
            params.ctx.stats.enter_depth();
            let score = if i == 0 {
                minimax(board, depth - 1 + ext, opponent, alpha, beta, 0, params)
            } else {
                let scout = minimax(
                    board,
                    depth - 1 + ext,
                    opponent,
                    alpha,
                    alpha.saturating_add(1),
                    0,
                    params,
                );
                if scout > alpha {
                    minimax(board, depth - 1 + ext, opponent, alpha, beta, 0, params)
                } else {
                    scout
                }
            };
            params.ctx.stats.leave_depth();
            params.fifty_count = original_fifty;
            board.undo_move(m, active_player);
            if params.ctx.stats.aborted {
                break;
            }
            if score > best_score {
                best_score = score;
                alpha = score;
                best_move = Some(m);
            }
        }
    } else {
        best_score = i32::MAX;
        let mut beta = beta;
        for i in 0..moves_n {
            pick_best(&mut moves[i..], &mut scores[i..moves_n]);
            let m = moves[i];
            params.fifty_count = update_fifty_count(board, &m, original_fifty);
            board.apply_move(&m, active_player);
            let gives_check = is_king_exposed(board, &opponent);
            let ext: u8 = u8::from(gives_check && depth == 1);
            params.ctx.stats.enter_depth();
            let score = if i == 0 {
                minimax(board, depth - 1 + ext, opponent, alpha, beta, 0, params)
            } else {
                let scout = minimax(
                    board,
                    depth - 1 + ext,
                    opponent,
                    beta.saturating_sub(1),
                    beta,
                    0,
                    params,
                );
                if scout < beta {
                    minimax(board, depth - 1 + ext, opponent, alpha, beta, 0, params)
                } else {
                    scout
                }
            };
            params.ctx.stats.leave_depth();
            params.fifty_count = original_fifty;
            board.undo_move(m, active_player);
            if params.ctx.stats.aborted {
                break;
            }
            if score < best_score {
                best_score = score;
                beta = score;
                best_move = Some(m);
            }
        }
    }

    (best_move, best_score)
}

pub fn find_move_weighted(
    board: &mut Board,
    active_player: Color,
    depth: u8,
    temperature: f64,
    seed: u32,
    params: &mut SearchParams,
) -> Option<Move> {
    let mut move_list = MoveList::new();
    generate_moves(board, &active_player, &mut move_list, false);
    let moves = &move_list.moves[..move_list.count];
    if moves.is_empty() {
        return None;
    }

    let opponent = match active_player {
        Color::White => Color::Black,
        Color::Black => Color::White,
    };
    let original_fifty = params.fifty_count;
    params.null_move_allowed = true;

    let n = moves.len();
    let child_depth = depth.max(1) - 1;
    let mut scores = [0; 256];
    let mut best = i32::MIN;
    for (i, &m) in moves.iter().enumerate() {
        params.fifty_count = update_fifty_count(board, &m, original_fifty);
        board.apply_move(&m, active_player);
        let score = minimax(board, child_depth, opponent, i32::MIN, i32::MAX, 0, params);
        params.fifty_count = original_fifty;
        board.undo_move(m, active_player);
        scores[i] = if active_player == Color::White {
            score
        } else {
            -score
        };
        best = best.max(scores[i]);
    }

    let mut weights = [0.0; 256];
    let mut total = 0.0;
    for i in 0..n {
        weights[i] = ((scores[i] as f64 - best as f64) / temperature).exp();
        total += weights[i];
    }

    let mut x = seed | 1;
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    let r = (x as f64 / u32::MAX as f64) * total;
    let mut acc = 0.0;
    for i in 0..n {
        acc += weights[i];
        if r <= acc {
            return Some(moves[i]);
        }
    }
    Some(moves[n - 1])
}

fn aspiration_search(
    board: &mut Board,
    active_player: Color,
    depth: u8,
    prev_score: i32,
    params: &mut SearchParams,
) -> (Option<Move>, i32) {
    let mut delta = 50;
    let mut alpha = prev_score.saturating_sub(delta);
    let mut beta = prev_score.saturating_add(delta);

    loop {
        params.ctx.stats.reset();
        let (mv, score) = find_best_move(board, active_player, depth, alpha, beta, params);

        if params.ctx.stats.aborted {
            return (mv, score);
        }

        if score <= alpha {
            alpha = score.saturating_sub(delta);
            delta = delta.saturating_mul(2);
        } else if score >= beta {
            beta = score.saturating_add(delta);
            delta = delta.saturating_mul(2);
        } else {
            return (mv, score);
        }

        if delta >= MATE_SCORE {
            params.ctx.stats.reset();
            return find_best_move(board, active_player, depth, i32::MIN, i32::MAX, params);
        }
    }
}

pub fn search_one_depth(
    board: &mut Board,
    active_player: Color,
    depth: u8,
    prev_score: i32,
    params: &mut SearchParams,
) -> (Option<Move>, i32) {
    if depth <= 2 {
        params.ctx.stats.reset();
        find_best_move(board, active_player, depth, i32::MIN, i32::MAX, params)
    } else {
        aspiration_search(board, active_player, depth, prev_score, params)
    }
}

pub fn should_continue(depth_results: &[(u8, i32, u64, u64)], elapsed: f64, timeout: f64) -> bool {
    if timeout <= 0.0 {
        return true;
    }
    if elapsed >= timeout {
        return false;
    }
    let n = depth_results.len();
    if n >= 2 {
        let t_curr = depth_results[n - 1].2 as f64;
        let t_prev = depth_results[n - 2].2 as f64;
        let t_before = if n >= 3 {
            depth_results[n - 3].2 as f64
        } else {
            0.0
        };
        let per_curr = t_curr - t_prev;
        let per_prev = t_prev - t_before;
        let remaining = timeout - elapsed;
        if per_curr >= 1.0 && per_prev >= 1.0 && remaining < per_curr * 2.0 {
            let ratio = (per_curr / per_prev).clamp(1.0, 5.0);
            if per_curr * ratio > remaining {
                return false;
            }
        }
    }
    true
}

pub struct IterState {
    pub board: Board,
    pub active_player: Color,
    pub max_depth: u8,
    pub timeout: f64,
    pub step_budget: f64,
    pub start: f64,
    pub fifty_count: u32,
    pub next_depth: u8,
    pub prev_score: i32,
    pub best_move: Option<Move>,
    pub reached_depth: u8,
    pub done: bool,
}

pub fn begin_iter(
    board: Board,
    active_player: Color,
    max_depth: u8,
    timeout: f64,
    step_budget: f64,
    fifty_count: u32,
    params: &mut SearchParams,
) -> IterState {
    params.ctx.stats.depth_results.clear();
    params.ctx.stats.cumulative_nodes = 0;
    let start = now_ms();
    params.ctx.stats.deadline = if timeout > 0.0 { start + timeout } else { 0.0 };
    IterState {
        board,
        active_player,
        max_depth,
        timeout,
        step_budget,
        start,
        fifty_count,
        next_depth: 1,
        prev_score: 0,
        best_move: None,
        reached_depth: 0,
        done: false,
    }
}

pub fn step_iter(state: &mut IterState, params: &mut SearchParams) {
    if state.done {
        return;
    }
    let depth = state.next_depth;
    params.fifty_count = state.fifty_count;
    if state.step_budget > 0.0 {
        params.ctx.stats.deadline = now_ms() + state.step_budget;
    }
    let (candidate, score) = search_one_depth(
        &mut state.board,
        state.active_player,
        depth,
        state.prev_score,
        params,
    );
    if params.ctx.stats.aborted {
        if state.best_move.is_none() {
            state.best_move = candidate;
        }
        state.done = true;
        return;
    }
    if candidate.is_some() {
        state.reached_depth = depth;
        state.best_move = candidate;
        state.prev_score = score;
        let elapsed = (now_ms() - state.start) as u64;
        let nodes = params.ctx.stats.cumulative_nodes;
        params
            .ctx
            .stats
            .depth_results
            .push((depth, score, elapsed, nodes));
    }
    state.next_depth = depth + 1;
    let elapsed = now_ms() - state.start;
    if state.next_depth > state.max_depth
        || !should_continue(&params.ctx.stats.depth_results, elapsed, state.timeout)
    {
        state.done = true;
    }
}

pub fn quiescence_minimax(
    board: &mut Board,
    mut alpha: i32,
    mut beta: i32,
    active_player: Color,
    ctx: &mut SearchContext,
    ply: u8,
) -> i32 {
    ctx.stats.quiescence_nodes += 1;
    ctx.stats.cumulative_nodes += 1;

    if ctx.stats.deadline > 0.0
        && ctx.stats.quiescence_nodes & 2047 == 0
        && now_ms() >= ctx.stats.deadline
    {
        ctx.stats.aborted = true;
        return alpha;
    }

    let orig_alpha = alpha;
    let orig_beta = beta;

    {
        let idx = (board.hash as usize) & (TT_SIZE - 1);
        let entry = ctx.tt[idx];
        if entry.key == board.hash && entry.generation == ctx.tt_generation && entry.depth == 0 {
            let s = score_from_tt(entry.score, ply as i32);
            match entry.flag {
                TtFlag::Exact => return s,
                TtFlag::LowerBound => alpha = alpha.max(s),
                TtFlag::UpperBound => beta = beta.min(s),
            }
            if alpha >= beta {
                return s;
            }
        }
    }

    let stand_pat = evaluate(board);
    let mut best_move_found: Option<Move> = None;

    if active_player == Color::White {
        if stand_pat >= beta {
            {
                let idx = (board.hash as usize) & (TT_SIZE - 1);
                let slot = &ctx.tt[idx];
                if slot.key == 0 || slot.generation != ctx.tt_generation {
                    ctx.tt[idx] = TtEntry {
                        key: board.hash,
                        score: score_to_tt(stand_pat, ply as i32),
                        depth: 0,
                        generation: ctx.tt_generation,
                        flag: TtFlag::LowerBound,
                        best_move: None,
                    };
                }
            }
            return beta;
        }
        if stand_pat > alpha {
            alpha = stand_pat;
        }
    } else {
        if stand_pat <= alpha {
            {
                let idx = (board.hash as usize) & (TT_SIZE - 1);
                let slot = &ctx.tt[idx];
                if slot.key == 0 || slot.generation != ctx.tt_generation {
                    ctx.tt[idx] = TtEntry {
                        key: board.hash,
                        score: score_to_tt(stand_pat, ply as i32),
                        depth: 0,
                        generation: ctx.tt_generation,
                        flag: TtFlag::UpperBound,
                        best_move: None,
                    };
                }
            }
            return alpha;
        }
        if stand_pat < beta {
            beta = stand_pat;
        }
    }

    let mut move_list = MoveList::new();
    generate_moves(board, &active_player, &mut move_list, true);
    let opponent = if active_player == Color::White {
        Color::Black
    } else {
        Color::White
    };

    let moves = &mut move_list.moves[..move_list.count];
    moves.sort_unstable_by_key(|m| {
        std::cmp::Reverse(match m.capture {
            Occupied(piece, _) => match piece {
                Queen => QUEEN_VALUE,
                Rook => ROOK_VALUE,
                Bishop => BISHOP_VALUE,
                Knight => KNIGHT_VALUE,
                Pawn => PAWN_VALUE,
                King => 0,
            },
            Free => 0,
        })
    });

    for &m in moves.iter() {
        let capture_value = match m.capture {
            Occupied(piece, _) => match piece {
                Pawn => PAWN_VALUE,
                Knight => KNIGHT_VALUE,
                Bishop => BISHOP_VALUE,
                Rook => ROOK_VALUE,
                Queen => QUEEN_VALUE,
                King => 0,
            },
            Free => 0,
        };
        let delta = 200;
        if active_player == Color::White && stand_pat + capture_value + delta < alpha {
            continue;
        }
        if active_player == Color::Black && stand_pat - capture_value - delta > beta {
            continue;
        }

        board.apply_move(&m, active_player);
        let score = quiescence_minimax(board, alpha, beta, opponent, ctx, ply + 1);
        board.undo_move(m, active_player);
        if ctx.stats.aborted {
            break;
        }

        if active_player == Color::White {
            if score > alpha {
                alpha = score;
                best_move_found = Some(m);
            }
            if alpha >= beta {
                {
                    let idx = (board.hash as usize) & (TT_SIZE - 1);
                    let slot = &ctx.tt[idx];
                    if slot.key == 0 || slot.generation != ctx.tt_generation {
                        ctx.tt[idx] = TtEntry {
                            key: board.hash,
                            score: score_to_tt(alpha, ply as i32),
                            depth: 0,
                            generation: ctx.tt_generation,
                            flag: TtFlag::LowerBound,
                            best_move: best_move_found.map(|m| encode_move(&m)),
                        };
                    }
                }
                return beta;
            }
        } else {
            if score < beta {
                beta = score;
                best_move_found = Some(m);
            }
            if alpha >= beta {
                {
                    let idx = (board.hash as usize) & (TT_SIZE - 1);
                    let slot = &ctx.tt[idx];
                    if slot.key == 0 || slot.generation != ctx.tt_generation {
                        ctx.tt[idx] = TtEntry {
                            key: board.hash,
                            score: score_to_tt(beta, ply as i32),
                            depth: 0,
                            generation: ctx.tt_generation,
                            flag: TtFlag::UpperBound,
                            best_move: best_move_found.map(|m| encode_move(&m)),
                        };
                    }
                }
                return alpha;
            }
        }
    }

    let result = if active_player == Color::White {
        alpha
    } else {
        beta
    };
    let flag = if result <= orig_alpha {
        TtFlag::UpperBound
    } else if result >= orig_beta {
        TtFlag::LowerBound
    } else {
        TtFlag::Exact
    };
    {
        let idx = (board.hash as usize) & (TT_SIZE - 1);
        let slot = &ctx.tt[idx];
        if slot.key == 0 || slot.generation != ctx.tt_generation || slot.depth == 0 {
            ctx.tt[idx] = TtEntry {
                key: board.hash,
                score: score_to_tt(result, ply as i32),
                depth: 0,
                generation: ctx.tt_generation,
                flag,
                best_move: best_move_found.map(|m| encode_move(&m)),
            };
        }
    }
    result
}

fn score_to_tt(score: i32, ply: i32) -> i32 {
    if score > MATE_THRESHOLD {
        score.saturating_add(ply)
    } else if score < -MATE_THRESHOLD {
        score.saturating_sub(ply)
    } else {
        score
    }
}

fn score_from_tt(score: i32, ply: i32) -> i32 {
    if score > MATE_THRESHOLD {
        score.saturating_sub(ply)
    } else if score < -MATE_THRESHOLD {
        score.saturating_add(ply)
    } else {
        score
    }
}
