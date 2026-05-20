/**
 * Math utilities for GelWarp (PAGE Gel Analyzer)
 * Includes: Bezier curve calculations, Linear Regression, and Natural Cubic Spline Interpolation.
 */

// --- BEZIER CURVE UTILITIES ---

/**
 * Calculates a point along a quadratic Bezier curve.
 * @param {Object} p0 Start point {x, y}
 * @param {Object} p1 Control point {x, y}
 * @param {Object} p2 End point {x, y}
 * @param {number} t Parametric coordinate [0, 1]
 * @returns {Object} Point {x, y}
 */
function getBezierPoint(p0, p1, p2, t) {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y
  };
}

/**
 * Calculates the first derivative B'(t) of a quadratic Bezier curve.
 * @param {Object} p0 Start point {x, y}
 * @param {Object} p1 Control point {x, y}
 * @param {Object} p2 End point {x, y}
 * @param {number} t Parametric coordinate [0, 1]
 * @returns {Object} Derivative vector {dx, dy}
 */
function getBezierDerivative(p0, p1, p2, t) {
  return {
    dx: 2 * (1 - t) * (p1.x - p0.x) + 2 * t * (p2.x - p1.x),
    dy: 2 * (1 - t) * (p1.y - p0.y) + 2 * t * (p2.y - p1.y)
  };
}

/**
 * Approximates the arc length of a quadratic Bezier curve from t = 0 to t = tEnd.
 * @param {Object} p0 Start point {x, y}
 * @param {Object} p1 Control point {x, y}
 * @param {Object} p2 End point {x, y}
 * @param {number} tEnd End coordinate (defaults to 1.0)
 * @param {number} segments Numerical integration steps
 * @returns {number} The arc length
 */
function getBezierLength(p0, p1, p2, tEnd = 1.0, segments = 100) {
  if (tEnd <= 0) return 0;
  let len = 0;
  let prev = p0;
  for (let i = 1; i <= segments; i++) {
    const t = (i / segments) * tEnd;
    const curr = getBezierPoint(p0, p1, p2, t);
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    len += Math.sqrt(dx * dx + dy * dy);
    prev = curr;
  }
  return len;
}

/**
 * Finds the parameter t on a quadratic Bezier curve closest to a clicked target point.
 * Uses a coarse scan followed by golden section / binary search.
 * @param {Object} p0 Start point {x, y}
 * @param {Object} p1 Control point {x, y}
 * @param {Object} p2 End point {x, y}
 * @param {Object} target Clicked point {x, y}
 * @param {number} segments Initial coarse scan count
 * @returns {number} The parameter t in [0, 1]
 */
function findClosestT(p0, p1, p2, target, segments = 100) {
  let bestT = 0;
  let minDist = Infinity;

  // 1. Coarse scan
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pt = getBezierPoint(p0, p1, p2, t);
    const dx = pt.x - target.x;
    const dy = pt.y - target.y;
    const dist = dx * dx + dy * dy;
    if (dist < minDist) {
      minDist = dist;
      bestT = t;
    }
  }

  // 2. Fine tune via binary search around bestT
  let left = Math.max(0, bestT - 1 / segments);
  let right = Math.min(1, bestT + 1 / segments);
  
  for (let step = 0; step < 10; step++) {
    const t1 = left + (right - left) / 3;
    const t2 = right - (right - left) / 3;
    const pt1 = getBezierPoint(p0, p1, p2, t1);
    const pt2 = getBezierPoint(p0, p1, p2, t2);
    
    const dist1 = Math.pow(pt1.x - target.x, 2) + Math.pow(pt1.y - target.y, 2);
    const dist2 = Math.pow(pt2.x - target.x, 2) + Math.pow(pt2.y - target.y, 2);
    
    if (dist1 < dist2) {
      right = t2;
    } else {
      left = t1;
    }
  }

  return (left + right) / 2;
}


// --- LINEAR REGRESSION ---

/**
 * Fits a line y = m * x + b where x = Rf and y = log10(MW)
 * @param {Array} points Array of {x: Rf, y: log10(MW)}
 * @returns {Object} { m, b, r2 } coefficients and determination coefficient
 */
function linearRegression(points) {
  const n = points.length;
  if (n < 2) return { m: 0, b: 0, r2: 0 };

  let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0, sumYY = 0;
  for (const pt of points) {
    sumX += pt.x;
    sumY += pt.y;
    sumXY += pt.x * pt.y;
    sumXX += pt.x * pt.x;
    sumYY += pt.y * pt.y;
  }

  const denom = n * sumXX - sumX * sumX;
  if (Math.abs(denom) < 1e-12) {
    return { m: 0, b: sumY / n, r2: 0 }; // horizontal line
  }

  const m = (n * sumXY - sumX * sumY) / denom;
  const b = (sumY - m * sumX) / n;

  // Calculate R^2
  const meanY = sumY / n;
  let ssTot = 0;
  let ssRes = 0;
  for (const pt of points) {
    const predY = m * pt.x + b;
    ssTot += Math.pow(pt.y - meanY, 2);
    ssRes += Math.pow(pt.y - predY, 2);
  }

  const r2 = ssTot === 0 ? 1 : 1 - ssRes / ssTot;

  return { m, b, r2 };
}


// --- NATURAL CUBIC SPLINE INTERPOLATION ---

/**
 * Generates natural cubic spline coefficients for interpolating points.
 * Points must be sorted by x coordinate in strictly increasing order.
 * @param {Array} points Array of {x, y} where x = Rf and y = log10(MW)
 * @returns {Function} An interpolator function(x) returning interpolated y
 */
function createCubicSpline(points) {
  // Sort points to be absolutely sure
  const pts = [...points].sort((a, b) => a.x - b.x);
  const n = pts.length;
  if (n < 2) {
    return (x) => (n === 1 ? pts[0].y : 0);
  }
  
  if (n === 2) {
    // Standard linear fallback
    const { m, b } = linearRegression(pts);
    return (x) => m * x + b;
  }

  const a = pts.map(p => p.y);
  const h = [];
  for (let i = 0; i < n - 1; i++) {
    h[i] = pts[i + 1].x - pts[i].x;
  }

  // Set up tridiagonal system for second derivatives (c coefficients)
  // A * c = B
  const alpha = [0]; // 1-indexed for convenience in calculations
  for (let i = 1; i < n - 1; i++) {
    alpha[i] = (3 / h[i]) * (a[i + 1] - a[i]) - (3 / h[i - 1]) * (a[i] - a[i - 1]);
  }

  const l = [1];
  const mu = [0];
  const z = [0];

  for (let i = 1; i < n - 1; i++) {
    l[i] = 2 * (pts[i + 1].x - pts[i - 1].x) - h[i - 1] * mu[i - 1];
    mu[i] = h[i] / l[i];
    z[i] = (alpha[i] - h[i - 1] * z[i - 1]) / l[i];
  }

  l[n - 1] = 1;
  z[n - 1] = 0;
  
  const c = new Array(n).fill(0);
  const b = new Array(n - 1).fill(0);
  const d = new Array(n - 1).fill(0);

  // Backward substitution
  for (let j = n - 2; j >= 0; j--) {
    c[j] = z[j] - mu[j] * c[j + 1];
    b[j] = (a[j + 1] - a[j]) / h[j] - h[j] * (c[j + 1] + 2 * c[j]) / 3;
    d[j] = (c[j + 1] - c[j]) / (3 * h[j]);
  }

  // Return the evaluation function
  return (x) => {
    // Handle extrapolation outside the interval boundaries
    if (x <= pts[0].x) {
      // Extrapolate linearly using the slope at the start boundary
      const dx = x - pts[0].x;
      const slope = b[0];
      return a[0] + slope * dx;
    }
    if (x >= pts[n - 1].x) {
      // Extrapolate linearly using the slope at the end boundary
      const lastIdx = n - 2;
      const hLast = h[lastIdx];
      const dx = x - pts[n - 1].x;
      // Slope at end is S'_last(x_last) = b_last + 2*c_last*h_last + 3*d_last*h_last^2
      const slope = b[lastIdx] + 2 * c[lastIdx] * hLast + 3 * d[lastIdx] * hLast * hLast;
      return a[n - 1] + slope * dx;
    }

    // Binary search to find the correct interval [x_i, x_{i+1}]
    let low = 0;
    let high = n - 2;
    let i = 0;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      if (x >= pts[mid].x && x <= pts[mid + 1].x) {
        i = mid;
        break;
      } else if (x < pts[mid].x) {
        high = mid - 1;
      } else {
        low = mid + 1;
      }
    }

    const dx = x - pts[i].x;
    return a[i] + b[i] * dx + c[i] * dx * dx + d[i] * dx * dx * dx;
  };
}

// Expose utilities to global scope for local execution
window.getBezierPoint = getBezierPoint;
window.getBezierDerivative = getBezierDerivative;
window.getBezierLength = getBezierLength;
window.findClosestT = findClosestT;
window.linearRegression = linearRegression;
window.createCubicSpline = createCubicSpline;
