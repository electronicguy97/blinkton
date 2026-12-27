// Lets a picture go once along a way on the road. It stands where it ends already, so whoever wants no movement sees it there.
import { K } from './parts.mjs';

// points: [[x, y]] in cells, the last one is where the node stands. pace: ms for a cell, most: ms for all of it.
// It looks to the left while it goes there. Calls done when it has arrived.
export function walk(node, points, { pace, most }, done = () => {}) {
  const far = [0];
  for (let i = 1; i < points.length; i += 1) far.push(far[i - 1] + Math.abs(points[i][0] - points[i - 1][0]) + Math.abs(points[i][1] - points[i - 1][1]));
  const all = far.at(-1);
  if (!all) { done(); return; }
  const [endX, endY] = points.at(-1);
  const frames = [];
  let side = 1;
  for (let i = 1; i < points.length; i += 1) {
    if (points[i][0] !== points[i - 1][0]) side = points[i][0] < points[i - 1][0] ? -1 : 1;
    for (const n of [i - 1, i]) frames.push({ offset: far[n] / all, transform: `translate(${(points[n][0] - endX) * K}px, ${(points[n][1] - endY) * K}px) scaleX(${side})` });
  }
  node.animate(frames, { duration: Math.min(most, all * pace), easing: 'linear' }).finished.then(done, done); // or it was stopped on its way
}
