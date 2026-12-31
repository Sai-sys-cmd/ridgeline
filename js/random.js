// Repeatable randomness, so trees and clouds stay put when the page redraws.
export function seeded(seed) {
  let state = (seed * 7919 + 17) % 2147483647;
  const next = () => (state = (state * 16807) % 2147483647) / 2147483647;
  next();
  return next;
}
