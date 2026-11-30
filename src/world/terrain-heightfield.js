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
