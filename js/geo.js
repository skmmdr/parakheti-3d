// Single source of truth for coordinate projection — must match CONTRACT.md and tools/process_world.py

export const LON0 = 43.3378;
export const LAT0 = 42.5498;
const LAT0_RAD = (LAT0 * Math.PI) / 180;

export const DEG_LON_M =
  111412.84 * Math.cos(LAT0_RAD) - 93.5 * Math.cos(3 * LAT0_RAD);
export const DEG_LAT_M =
  111132.92 - 559.82 * Math.cos(2 * LAT0_RAD) + 1.175 * Math.cos(4 * LAT0_RAD);

export const TILE_SIZE = 200;

/** Convert geographic [lon, lat] into local metres { x: east, z: south }. */
export function ll(lon, lat) {
  return {
    x: (lon - LON0) * DEG_LON_M,
    z: -(lat - LAT0) * DEG_LAT_M,
  };
}

/** Convert local metres (x east, z south) back into { lon, lat }. */
export function xzToLL(x, z) {
  return {
    lon: LON0 + x / DEG_LON_M,
    lat: LAT0 - z / DEG_LAT_M,
  };
}

/** Compass heading in degrees (0=North -z, 90=East +x) -> unit direction { dx, dz }. */
export function headingToDir(headingDeg) {
  const rad = (headingDeg * Math.PI) / 180;
  return {
    dx: Math.sin(rad),
    dz: -Math.cos(rad),
  };
}

/** Direction vector (dx, dz) -> compass heading degrees [0, 360). */
export function dirToHeading(dx, dz) {
  return ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
}

/** Tile indices for world coordinates. */
export function tileCoords(x, z) {
  return {
    tx: Math.floor(x / TILE_SIZE),
    tz: Math.floor(z / TILE_SIZE),
  };
}

/** Parse ?at=lon,lat,heading from window.location.search. */
export function parseStartFromURL(defaultStart = { lon: LON0, lat: LAT0, heading: 0 }) {
  try {
    const params = new URLSearchParams(window.location.search);
    const at = params.get('at');
    if (!at) return { ...defaultStart, fromUrl: false };
    const parts = at.split(',').map(Number);
    if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      const heading = parts.length >= 3 && Number.isFinite(parts[2]) ? parts[2] : 0;
      return {
        lon: parts[0],
        lat: parts[1],
        heading: ((heading % 360) + 360) % 360,
        fromUrl: true,
      };
    }
  } catch {
    // ignore malformed URL
  }
  return { ...defaultStart, fromUrl: false };
}
