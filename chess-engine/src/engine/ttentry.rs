use crate::board::cell::Piece::{Bishop, Knight, Queen, Rook};
use crate::board::moves::move_structs::{Move, MoveType};
use std::num::NonZeroU16;

// 15-bit move encoding: from[0..5] | to[6..11] | promo[12..14]
pub type CompactMove = NonZeroU16;

#[inline]
pub fn encode_move(mv: &Move) -> CompactMove {
    let from = mv.origin.row as u16 * 8 + mv.origin.col as u16;
    let to = mv.dest.row as u16 * 8 + mv.dest.col as u16;
    let promo: u16 = match mv.move_type {
        MoveType::Promotion(Queen) => 1,
        MoveType::Promotion(Rook) => 2,
        MoveType::Promotion(Bishop) => 3,
        MoveType::Promotion(Knight) => 4,
        _ => 0,
    };
    unsafe { NonZeroU16::new_unchecked(from | (to << 6) | (promo << 12)) }
}

#[inline]
pub fn move_matches(cm: CompactMove, mv: &Move) -> bool {
    let from = mv.origin.row as u16 * 8 + mv.origin.col as u16;
    let to = mv.dest.row as u16 * 8 + mv.dest.col as u16;
    let promo: u16 = match mv.move_type {
        MoveType::Promotion(Queen) => 1,
        MoveType::Promotion(Rook) => 2,
        MoveType::Promotion(Bishop) => 3,
        MoveType::Promotion(Knight) => 4,
        _ => 0,
    };
    cm.get() == from | (to << 6) | (promo << 12)
}

#[derive(Clone, Copy, Default)]
pub struct TtEntry {
    pub key: u64,
    pub score: i32,
    pub best_move: Option<CompactMove>,
    pub depth: u8,
    pub generation: u8,
    pub flag: TtFlag,
}

#[derive(Clone, Copy, PartialEq, Default)]
pub enum TtFlag {
    Exact,
    LowerBound,
    #[default]
    UpperBound,
}
