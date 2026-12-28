import type { VizKind } from '../types';

/**
 * Which concept visualizers show the authored `worked.predictions` as a gated predict quiz
 * (the stage-by-stage pipeline, where each prediction must be answered before its stage is revealed).
 * A Record, so adding a new VizKind forces a decision here. Kept free of React so tests can import it.
 */
export const VIZ_SHOWS_PREDICTIONS: Record<VizKind, boolean> = {
  pipeline: true,
  recursive: true,
  isolation: true,
  index: true,
  plan: true,
};

/** Viz kinds whose main visual (B-tree lab, EXPLAIN plans) stays hidden until the worked-example predictions are done. */
export const VIZ_LAB_AFTER_PREDICTIONS: readonly VizKind[] = ['index', 'plan'];
