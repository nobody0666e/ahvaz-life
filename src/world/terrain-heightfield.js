// Convert a regular DEM height grid into a Three.js-ready terrain mesh.
// Heights are source elevation samples (normally metres), stored row-major from
// north/west to south/east according to the caller's chosen local coordinate axes.
// No elevation is invented here: callers must provide real raster samples.
function validateGrid(grid) {
  if (!grid || !Number.isInteger(grid.columns) || grid.columns < 2 ||
      !Number.isInteger(grid.rows) || grid.rows < 2) {
    throw new TypeError('A height grid needs at least 2 columns and 2 rows.');
  }
  if (!Array.isArray(grid.heights) && !ArrayBuffer.isView(grid.heights)) {
    throw new TypeError('Height samples must be an array or typed array.');
  }
  if (grid.heights.length !== grid.columns * grid.rows) {
    throw new RangeError('Height sample count must equal columns multiplied by rows.');
  }
  for (const value of grid.heights) {
    if (!Number.isFinite(value)) throw new TypeError('Every DEM height sample must be finite.');
  }
  const spacingX = grid.spacingX ?? 1;
  const spacingZ = grid.spacingZ ?? 1;
  const verticalScale = grid.verticalScale ?? 1;
  const originX = grid.originX ?? 0;
  const originZ = grid.originZ ?? 0;
  const verticalOffset = grid.verticalOffset ?? 0;
  if (![spacingX, spacingZ, verticalScale].every(v => Number.isFinite(v) && v > 0)) {
    throw new RangeError('Grid spacing and vertical scale must be finite positive numbers.');
  }
  if (![originX, originZ, verticalOffset].every(Number.isFinite)) {
    throw new TypeError('Grid origins and vertical offset must be finite numbers.');
  }
  return { spacingX, spacingZ, verticalScale, originX, originZ, verticalOffset };
}

export function buildTerrainHeightfieldGeometry(grid) {
  const config = validateGrid(grid);
  const { columns, rows, heights } = grid;
  const { spacingX, spacingZ, verticalScale, originX, originZ, verticalOffset } = config;
  const vertices = [];
  const uvs = [];
  const indices = [];
  let minHeight = Infinity;
  let maxHeight = -Infinity;

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const sourceHeight = heights[row * columns + column];
      const y = sourceHeight * verticalScale + verticalOffset;
      minHeight = Math.min(minHeight, y);
      maxHeight = Math.max(maxHeight, y);
      vertices.push(originX + column * spacingX, y, originZ + row * spacingZ);
      uvs.push(column / (columns - 1), row / (rows - 1));
    }
  }

  for (let row = 0; row < rows - 1; row++) {
    for (let column = 0; column < columns - 1; column++) {
      const a = row * columns + column;
      const b = a + 1;
      const c = a + columns;
      const d = c + 1;
      // Counter-clockwise when viewed from above, for upward-facing normals.
      indices.push(a, c, b, b, c, d);
    }
  }

  return {
    vertices,
    uvs,
    indices,
    rows,
    columns,
    minHeight,
    maxHeight,
    bounds: {
      minX: originX,
      maxX: originX + (columns - 1) * spacingX,
      minZ: originZ,
      maxZ: originZ + (rows - 1) * spacingZ
    }
  };
}

// Bilinear height query in the same local X/Z coordinate system as the mesh.
// Returns null outside the raster extent rather than silently extrapolating.
export function sampleTerrainHeight(grid, x, z) {
  const config = validateGrid(grid);
  if (!Number.isFinite(x) || !Number.isFinite(z)) {
    throw new TypeError('Sample coordinates must be finite.');
  }
  const { columns, rows, heights } = grid;
  const { spacingX, spacingZ, verticalScale, originX, originZ, verticalOffset } = config;
  const gx = (x - originX) / spacingX;
  const gz = (z - originZ) / spacingZ;
  if (gx < 0 || gz < 0 || gx > columns - 1 || gz > rows - 1) return null;

  const x0 = Math.floor(gx), z0 = Math.floor(gz);
  const x1 = Math.min(columns - 1, x0 + 1);
  const z1 = Math.min(rows - 1, z0 + 1);
  const tx = gx - x0, tz = gz - z0;
  const h00 = heights[z0 * columns + x0];
  const h10 = heights[z0 * columns + x1];
  const h01 = heights[z1 * columns + x0];
  const h11 = heights[z1 * columns + x1];
  const north = h00 + (h10 - h00) * tx;
  const south = h01 + (h11 - h01) * tx;
  return (north + (south - north) * tz) * verticalScale + verticalOffset;
}


// Subdivide a world-space path and place every point on the supplied DEM.
// This is intended for roads, paths, shorelines and other ribbon geometries.
// The function fails if any point falls outside the DEM instead of flattening
// or guessing an elevation.
export function drapePolylineOnTerrain(points, grid, options = {}) {
  if (!Array.isArray(points) || points.length < 2) {
    throw new TypeError('A terrain path needs at least two points.');
  }
  const maxSegmentLength = options.maxSegmentLength ?? 8;
  const clearance = options.clearance ?? 0.03;
  if (!Number.isFinite(maxSegmentLength) || maxSegmentLength <= 0) {
    throw new RangeError('Maximum segment length must be a finite positive number.');
  }
  if (!Number.isFinite(clearance) || clearance < 0) {
    throw new RangeError('Path clearance must be a finite non-negative number.');
  }

  const result = [];
  const append = (x, z) => {
    const y = sampleTerrainHeight(grid, x, z);
    if (y === null) throw new RangeError('Terrain path extends outside the DEM bounds.');
    const previous = result[result.length - 1];
    if (previous && Math.hypot(previous.x - x, previous.z - z) < 1e-8) return;
    result.push({ x, y: y + clearance, z });
  };

  for (let segment = 0; segment < points.length - 1; segment++) {
    const a = points[segment], b = points[segment + 1];
    if (!a || !b || !Number.isFinite(a.x) || !Number.isFinite(a.z) ||
        !Number.isFinite(b.x) || !Number.isFinite(b.z)) {
      throw new TypeError('Every path point must contain finite x and z coordinates.');
    }
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(length / maxSegmentLength));
    for (let step = 0; step <= steps; step++) {
      if (segment > 0 && step === 0) continue;
      const t = step / steps;
      append(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
    }
  }
  return result;
}


// Sample a set of ribbon vertices against a DEM. Returns null when any point
// is outside the raster, so renderers can skip incomplete quads without
// inventing flat elevations.
export function sampleTerrainRibbonHeights(grid, points, elevation = 0) {
  if (!Array.isArray(points) || points.length === 0) {
    throw new TypeError('Ribbon vertices must be a non-empty array.');
  }
  if (!Number.isFinite(elevation)) {
    throw new TypeError('Ribbon elevation must be finite.');
  }
  const heights = [];
  for (const point of points) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z)) {
      throw new TypeError('Every ribbon vertex must contain finite x and z coordinates.');
    }
    const height = sampleTerrainHeight(grid, point.x, point.z);
    if (height === null) return null;
    heights.push(height + elevation);
  }
  return heights;
}


// Conform a flat XYZ vertex buffer (for example, a park or mapped water-area
// surface) to a DEM. Returns null if any vertex is outside the raster, rather
// than leaving part of the polygon at an invented elevation.
export function conformFlatVerticesToTerrain(vertices, grid, elevation = 0) {
  if ((!Array.isArray(vertices) && !ArrayBuffer.isView(vertices)) ||
      vertices.length === 0 || vertices.length % 3 !== 0) {
    throw new TypeError('Flat geometry positions must be a non-empty XYZ sequence.');
  }
  if (!Number.isFinite(elevation)) {
    throw new TypeError('Geometry elevation must be finite.');
  }
  const conformed = Array.from(vertices);
  for (let index = 0; index < conformed.length; index += 3) {
    const x = conformed[index], z = conformed[index + 2];
    if (!Number.isFinite(x) || !Number.isFinite(z)) {
      throw new TypeError('Every flat geometry vertex must have finite X and Z coordinates.');
    }
    const height = sampleTerrainHeight(grid, x, z);
    if (height === null) return null;
    conformed[index + 1] = height + elevation;
  }
  return conformed;
}
