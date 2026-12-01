import type { SeatLayout } from "./base.js";

/**
 * When the span angle in radians is within this relative distance of a whole number k,
 * each row tries to fit k more seats than the row inside it.
 */
const ISOTROPIC_STEP_SNAP_TOLERANCE = .1;

/**
 * The preferred radius of the innermost row, measured to seat centers.
 */
const ISOTROPIC_TARGET_INNER_ROW_RADIUS = .5;

/**
 * The minimum distance from the center to the inner edge of the innermost seats.
 * Matters only for small diagrams with large seats, where the well could get cramped.
 */
const ISOTROPIC_MIN_INNER_EDGE_RADIUS = .15;

/**
 * Rows from inner to outer, and the largest seat radius that fits.
 */
interface IsotropicLayout {
    readonly radii: readonly number[];
    readonly nSeats: readonly number[];
    readonly maxSeatRadius: number;
}

/**
 * Builds the rows for each number of rows, and keeps the one whose innermost
 * row is closest to ISOTROPIC_TARGET_INNER_ROW_RADIUS, among those that
 * respect ISOTROPIC_MIN_INNER_EDGE_RADIUS.
 */
export function getIsotropicLayout(
    nSeats: number,
    minNRows: number|undefined,
    spanAngle: number,
): SeatLayout {
    if (nSeats === 0) {
        return { rows: [{ idx: 0, radius: ISOTROPIC_TARGET_INNER_ROW_RADIUS, nSeats: 0 }], maxSeatRadius: .5, spanAngle };
    }
    const radianSpanAngle = Math.PI * spanAngle / 180;
    const seatStep = getSeatStep(radianSpanAngle);

    const candidateLayouts: readonly IsotropicLayout[] = Array.from(generateIsotropicLayouts(nSeats, seatStep, radianSpanAngle));
    // if minNRows is more rows than the seats can fill, use the most rows they can
    const allowedLayouts = minNRows ?
        candidateLayouts :
        candidateLayouts.slice(Math.min(minNRows || 1, candidateLayouts.length) - 1);
    // if every allowed number of rows is cramped, choose among all of them
    const uncrampedLayouts = allowedLayouts.filter(rows =>
        rows.radii[0]! - rows.maxSeatRadius >= ISOTROPIC_MIN_INNER_EDGE_RADIUS);
    const distanceToTarget = ({ radii }: IsotropicLayout) =>
        Math.abs(radii[0]! - ISOTROPIC_TARGET_INNER_ROW_RADIUS);
    const chosenLayout = (uncrampedLayouts.length ? uncrampedLayouts : allowedLayouts)
        .reduce((best, rows) => distanceToTarget(rows) < distanceToTarget(best) ? rows : best);

    return {
        rows: chosenLayout.radii.map((radius, idx) =>
            ({ idx, radius, nSeats: chosenLayout.nSeats[idx]! })),
        maxSeatRadius: chosenLayout.maxSeatRadius,
        spanAngle,
    };
}

/**
 * A row of radius R holds about θR / gap seats one gap apart, so with rows one
 * gap apart, each row holds about θ more seats than the row inside it.
 * Whole numbers give nice symmetry, so prefer them if θ is close.
 * @returns the closest whole number to the span angle in radians if within
 * ISOTROPIC_STEP_SNAP_TOLERANCE, otherwise the span angle in radians.
 */
function getSeatStep(radianSpanAngle: number): number {
    const wholeStep = Math.round(radianSpanAngle);
    return wholeStep >= 1 && Math.abs(radianSpanAngle / wholeStep - 1) <= ISOTROPIC_STEP_SNAP_TOLERANCE ?
        wholeStep :
        radianSpanAngle;
}

function *generateIsotropicLayouts(
    nSeats: number,
    seatStep: number,
    radianSpanAngle: number,
) {
    let nRows = 1;
    while (true) {
        const layout = generateIsotropicLayout(nSeats, nRows, seatStep, radianSpanAngle);
        if (layout === null) return;
        yield layout;
        nRows++;
    }
}

/**
 * Row i gets a share s0 + seatStep*i of the seats, the shares summing to nSeats.
 * The rows are one gap apart, the outermost at 1 - gap/2.
 * A row with share b has radius gap * ((b-1)/seatStep + 1/θ), which puts b seats about θ/seatStep gaps apart.
 * With a whole seat step, the radii follow from the whole part of s0,
 * and the leftover seats are squeezed into the outermost rows.
 * @returns null if there are several rows and the innermost would hold fewer than two seats.
 */
function generateIsotropicLayout(
    nSeats: number,
    nRows: number,
    seatStep: number,
    radianSpanAngle: number,
): IsotropicLayout|null {
    const innerShare = nSeats / nRows - seatStep * (nRows - 1) / 2;
    const innerRowShare = Number.isInteger(seatStep) ? Math.floor(innerShare) : innerShare;
    const innerRadiusOverGap = (innerRowShare - 1) / seatStep + 1 / radianSpanAngle;
    const gap = 1 / (nRows - .5 + innerRadiusOverGap);
    const radii = Array.from({ length: nRows }, (_, i) => gap * (i + innerRadiusOverGap));
    const shares = Array.from({ length: nRows }, (_, i) => innerShare + seatStep * i);
    const nSeatsPerRow = getLargestRemainders(nSeats, shares);
    if (nRows > 1 && nSeatsPerRow[0]! < 2) {
        return null;
    }
    // rowToSeats puts n seats of radius r on a row of radius R an angle (θ - 2α) / (n-1) apart, with α = asin(r/R),
    // so they don't overlap if R sin((θ - 2α) / (2(n-1))) ≥ R sin α, that is if r ≤ R sin(θ / 2n)
    const maxSeatRadius = Math.min(gap / 2, ...radii.map((radius, i) =>
        nSeatsPerRow[i]! > 1 ?
            radius * Math.sin(radianSpanAngle / (2 * nSeatsPerRow[i]!)) :
            radius));
    return { radii, nSeats: nSeatsPerRow, maxSeatRadius };
}

/**
 * Hamilton's method: each row gets the whole part of its share, the shares summing to nSeats,
 * and the leftover seats go to the rows with the largest fractional parts, outermost first on ties.
 */
function getLargestRemainders(nSeats: number, shares: readonly number[]): number[] {
    const counts = shares.map(Math.floor);
    const nLeftOver = nSeats - counts.reduce((a, b) => a + b, 0);
    // rounded so that floating-point noise doesn't break ties
    const remainders = shares.map(s => Math.round((s - Math.floor(s)) * 1e9));
    Array.from(counts.keys())
        .sort((a, b) => remainders[b]! - remainders[a]! || b - a)
        .slice(0, nLeftOver)
        .forEach(i => counts[i]!++);
    return counts;
}
