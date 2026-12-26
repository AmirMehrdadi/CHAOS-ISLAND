// A result can arrive in the same update as the final elimination.
export function playerFeedback(previous, current) {
  if (!previous) return [];
  const events = [];
  if (typeof previous.jumpSeq === 'number' && typeof current.jumpSeq === 'number') {
    if (current.jumpSeq > previous.jumpSeq) {
      events.push('jump');
      if (current.coyoteJump) events.push('edgeJump');
    }
  } else if (previous.grounded && !current.grounded && current.y > 0) events.push('jump');
  if (!previous.grounded && current.grounded) events.push('land');
  if (typeof previous.bumpSeq === 'number' && typeof current.bumpSeq === 'number' && current.bumpSeq > previous.bumpSeq) events.push('bump');
  if (previous.alive && !current.alive) events.push('eliminated');
  return events;
}

export function playTone(muted, play) {
  if (!muted) play();
}
