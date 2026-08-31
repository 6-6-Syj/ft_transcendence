pub const MAX_SEARCH_DEPTH: usize = 128;

#[derive(Clone)]
pub struct SearchStats {
    pub depth: usize,
    pub nodes: u64,
    pub cutoffs: usize,
    pub interior_nodes: usize,
    pub leafs: usize,
    pub cutoffs_per_depth: [usize; MAX_SEARCH_DEPTH],
    pub nodes_per_depth: [usize; MAX_SEARCH_DEPTH],
    pub total_node_depth: usize,
    pub total_cutoffs_depth: usize,
    pub max_nodes: u64,
    pub deadline: f64,
    pub aborted: bool,
    pub tt_hits: usize,
    pub tt_stores: usize,
    pub quiescence_nodes: u64,
    pub depth_results: Vec<(u8, i32, u64, u64)>,
    pub cumulative_nodes: u64,
}

impl Default for SearchStats {
    fn default() -> Self {
        Self::new()
    }
}

impl SearchStats {
    pub fn new() -> Self {
        Self {
            depth: 0,
            nodes: 0,
            cutoffs: 0,
            interior_nodes: 0,
            leafs: 0,
            cutoffs_per_depth: [0; MAX_SEARCH_DEPTH],
            nodes_per_depth: [0; MAX_SEARCH_DEPTH],
            total_node_depth: 0,
            total_cutoffs_depth: 0,
            max_nodes: 0,
            deadline: 0.0,
            aborted: false,
            tt_hits: 0,
            tt_stores: 0,
            quiescence_nodes: 0,
            depth_results: Vec::new(),
            cumulative_nodes: 0,
        }
    }

    pub fn reset(&mut self) {
        self.nodes = 0;
        self.quiescence_nodes = 0;
        self.aborted = false;
        #[cfg(feature = "debug-stats")]
        {
            self.depth = 0;
            self.cutoffs = 0;
            self.interior_nodes = 0;
            self.leafs = 0;
            self.cutoffs_per_depth = [0; MAX_SEARCH_DEPTH];
            self.nodes_per_depth = [0; MAX_SEARCH_DEPTH];
            self.total_node_depth = 0;
            self.total_cutoffs_depth = 0;
            self.tt_hits = 0;
            self.tt_stores = 0;
        }
    }

    #[inline]
    pub fn enter_depth(&mut self) {
        #[cfg(feature = "debug-stats")]
        {
            self.depth += 1;
        }
    }

    #[inline]
    pub fn leave_depth(&mut self) {
        #[cfg(feature = "debug-stats")]
        {
            self.depth -= 1;
        }
    }

    #[inline]
    pub fn record_leaf(&mut self) {
        #[cfg(feature = "debug-stats")]
        {
            self.leafs += 1;
        }
    }

    #[inline]
    pub fn record_interior_node(&mut self) {
        #[cfg(feature = "debug-stats")]
        {
            self.interior_nodes += 1;
        }
    }

    #[inline]
    pub fn record_cutoff(&mut self) {
        #[cfg(feature = "debug-stats")]
        {
            self.cutoffs += 1;
            self.cutoffs_per_depth[self.depth] += 1;
            self.total_cutoffs_depth += self.depth;
        }
    }

    #[inline]
    pub fn record_tt_cutoff(&mut self) {
        #[cfg(feature = "debug-stats")]
        {
            self.cutoffs += 1;
            self.cutoffs_per_depth[self.depth] += 1;
            self.total_cutoffs_depth += self.depth;
            self.tt_hits += 1;
        }
    }

    #[inline]
    pub fn record_tt_store(&mut self) {
        #[cfg(feature = "debug-stats")]
        {
            self.tt_stores += 1;
        }
    }
}
