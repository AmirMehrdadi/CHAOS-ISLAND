// A result can arrive in the same update as the final elimination.
export function playerFeedback(previous, current) {
  if (!previous) return [];
  const events = [];
  if (previous.grounded && !current.grounded && current.y > 0) events.push('jump');
  if (!previous.grounded && current.grounded) events.push('land');
  if (previous.alive && !current.alive) events.push('eliminated');
  return events;
}

export function playTone(muted, play) {
  if (!muted) play();
}
