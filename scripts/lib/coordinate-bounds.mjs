// Offline preparation only. The product bundles numeric ranges, not polygons.
export const COORDINATE_PRECISION = 8;
const SCALE = 10 ** COORDINATE_PRECISION;
const METRES_PER_DEGREE = 111320;

function inRing([x, y], ring) {
  let inside = false;
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index++) {
    const [ax, ay] = ring[index], [bx, by] = ring[previous];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}
function inPolygon(point, polygon) { return inRing(point, polygon[0]) && !polygon.slice(1).some(ring => inRing(point, ring)); }
export function rectangleCorners(bounds) {
  const { latitude: { min: south, max: north }, longitude: { min: west, max: east } } = bounds;
  return [[west, south], [east, south], [east, north], [west, north]];
}
function segmentTouchesRectangle(a, b, bounds) {
  let enter = 0, leave = 1;
  for (const [axis, { min, max }] of [[0, bounds.longitude], [1, bounds.latitude]]) {
    const start = a[axis], delta = b[axis] - start;
    if (delta === 0) { if (start < min || start > max) return false; continue; }
    const first = (min - start) / delta, second = (max - start) / delta;
    enter = Math.max(enter, Math.min(first, second)); leave = Math.min(leave, Math.max(first, second));
    if (enter > leave) return false;
  }
  return true;
}
export function rectangleInsidePolygon(bounds, polygon) {
  if (!rectangleCorners(bounds).every(point => inPolygon(point, polygon))) return false;
  // Corners alone miss concave coastlines and holes wholly inside the box.
  // No source boundary may enter or touch the generated rectangle.
  for (const ring of polygon) for (let index = 0; index < ring.length - 1; index++) {
    const a = ring[index], b = ring[index + 1];
    if (Math.max(a[0], b[0]) < bounds.longitude.min || Math.min(a[0], b[0]) > bounds.longitude.max ||
        Math.max(a[1], b[1]) < bounds.latitude.min || Math.min(a[1], b[1]) > bounds.latitude.max) continue;
    if (segmentTouchesRectangle(a, b, bounds)) return false;
  }
  return true;
}

/** Prepare a nondegenerate rectangle strictly inside one country/urban polygon. */
export function prepareCityBounds({ anchor, seeds, countries, urban }) {
  const cosine = Math.max(0.01, Math.cos(anchor[1] * Math.PI / 180));
  const radius = urban.length ? 499 : 7.9;
  const maximumHalfSide = urban.length ? 250 : 5;
  const candidate = (seed, metres) => {
    const dy = metres / METRES_PER_DEGREE, dx = dy / cosine;
    // Round inwards so quantization cannot enlarge a certified rectangle.
    return { latitude: { min: Math.ceil((seed.latitude - dy) * SCALE) / SCALE, max: Math.floor((seed.latitude + dy) * SCALE) / SCALE },
      longitude: { min: Math.ceil((seed.longitude - dx) * SCALE) / SCALE, max: Math.floor((seed.longitude + dx) * SCALE) / SCALE } };
  };
  const valid = bounds => {
    if (bounds.latitude.min >= bounds.latitude.max || bounds.longitude.min >= bounds.longitude.max ||
        bounds.latitude.min < -90 || bounds.latitude.max > 90 || bounds.longitude.min < -180 || bounds.longitude.max > 180) return false;
    if (!rectangleCorners(bounds).every(([x, y]) => Math.hypot((x - anchor[0]) * METRES_PER_DEGREE * cosine, (y - anchor[1]) * METRES_PER_DEGREE) < radius)) return false;
    return countries.some(polygon => rectangleInsidePolygon(bounds, polygon)) &&
      (!urban.length || urban.some(polygon => rectangleInsidePolygon(bounds, polygon)));
  };
  let selected = null, selectedArea = 0;
  for (const seed of seeds) {
    let lower = 0, upper = maximumHalfSide;
    for (let iteration = 0; iteration < 24; iteration++) {
      const middle = (lower + upper) / 2;
      if (valid(candidate(seed, middle))) lower = middle; else upper = middle;
    }
    const bounds = candidate(seed, lower);
    if (!valid(bounds)) continue;
    const area = (bounds.latitude.max - bounds.latitude.min) * (bounds.longitude.max - bounds.longitude.min);
    if (area > selectedArea) { selected = bounds; selectedArea = area; }
  }
  if (!selected) throw Error('No safe coordinate intervals around the city anchor');
  return selected;
}
