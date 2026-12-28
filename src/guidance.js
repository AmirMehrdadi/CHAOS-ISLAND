import { BAR, duelSurge, rotorActive, sweepAngle, sweepOffset } from './round.js';

// The HUD should never ask a rider to leave the center and move inward at the
// same time. These helpers select one local warning from the public snapshot,
// preferring terrain that is still solid and reachable over global hazard text.
const JUMP_REACH = 4.8;
const STEP = 0.05;

function tileUnder(tiles, x, z, status) {
  return tiles.find(tile => tile.status === status &&
    Math.abs(tile.x - x) <= 1 && Math.abs(tile.z - z) <= 1);
}

function reachableSafe(tiles, x, z, zone) {
  return tiles.filter(tile => tile.status === 'solid' &&
    Math.hypot(tile.x, tile.z) < zone - 0.02 &&
    Math.hypot(tile.x - x, tile.z - z) <= JUMP_REACH);
}

function barImminent(local, elapsed, zone) {
  if (!local.grounded) return false;
  // Look ahead about 0.3 seconds using the same rotor clock as the server.
  for (let lead = 0; lead <= 6; lead++) {
    const time = elapsed + lead * STEP;
    if (!rotorActive(time)) continue;
    const angle = sweepAngle(time);
    const across = local.z * Math.cos(angle) - local.x * Math.sin(angle) - sweepOffset(time);
    const along = local.x * Math.cos(angle) + local.z * Math.sin(angle);
    if (Math.abs(across) < BAR.halfWidth + 0.34 &&
        Math.abs(along) < Math.min(BAR.halfLength, zone)) return true;
  }
  return false;
}

export function finalGuidance(state, local, fractureById = new Map()) {
  if (!state?.finalIslandCollapseStarted || state.phase !== 'playing' || !local?.alive) return '';
  const { tiles, elapsed, zone } = state;
  const warning = tiles.find(tile => tile.status === 'warning' &&
    tile.deadline > elapsed + 1e-8 &&
    Math.abs(tile.x - local.x) <= 1 && Math.abs(tile.z - local.z) <= 1);
  const safe = reachableSafe(tiles, local.x, local.z, zone);
  if (warning) {
    const seconds = Math.max(0, Math.ceil(warning.deadline - elapsed));
    if (!safe.length) return 'LAST TILE SINKING · ' + seconds + 's';
    const section = warning.section ? fractureById.get(warning.section) : null;
    if (section && section.tiles.length > 1) {
      return 'LANDMASS FRACTURE · ' + section.tiles.length + ' TILES · SINK IN ' + seconds + 's';
    }
    return 'CRACK UNDER YOU · MOVE IN ' + seconds + 's';
  }
  const center = Math.abs(local.x) <= 1 && Math.abs(local.z) <= 1;
  const surge = duelSurge(elapsed);
  const outerSafe = safe.filter(tile => Math.hypot(tile.x, tile.z) > 1.5);
  if (center && outerSafe.length && (surge.warning || surge.active)) {
    return surge.active
      ? 'PIVOT SURGE · MOVE OFF CENTER'
      : 'PIVOT SURGE · LEAVE CENTER IN ' + Math.max(0, Math.ceil(surge.remaining)) + 's';
  }
  if (barImminent(local, elapsed, zone)) return 'JUMP THE RED BAR';
  const edge = zone - Math.hypot(local.x, local.z);
  if (edge < 0.65 && (tileUnder(tiles, local.x, local.z, 'solid') ||
      (!local.grounded && safe.length))) return 'RING EDGE · MOVE INWARD';
  return '';
}
