import { DEFAULT_SPAN_ANGLE, type PartialSeatLayout, type SeatLayout } from "./base.js";

/*
 * θ       the span angle, in radians
 * k       the whole seat increment, the whole number closest to θ when θ is close to a whole number
 * i       a row's index, 0 for the innermost row
 * rᵢ      row i's radius, in row spacings
 * sᵢ      row i's number of seats
 * eᵢ      row i's entitlement, a fractional number of seats, when there is no k
 *
 * getIsotropicLayout                            chooses one of the candidate layouts
 * ├─ generateCandidateLayouts                   one layout per number of rows
 * │  └─ layOutRows                              radii and maxSeatRadius, from the row plan
 * │     ├─ getWholeSeatIncrement                k, or null if θ is not close to a whole number
 * │     ├─ planRowsWithWholeSeatIncrement       row plan (seats per row, inner radius), with increment k
 * │     └─ planRowsWithFractionalSeatIncrement  row plan (seats per row, inner radius), with increment θ
 * │        └─ apportionQuotaCappedWebster
 * └─ distanceToTargetInnerRadius                ranks the candidates
 */

/**
 * The preferred radius of the innermost row, measured to seat centers.
 */
const TARGET_INNER_ROW_RADIUS = .5;

export interface IsotropicOptions {
    spanAngle: number;

    /**
     * When the span angle in radians is within this relative distance of a whole number k,
     * each row (except at most one) has k more seats than the row inside it.
     */
    seatIncrementSnapTolerance: number;

    /**
     * The minimum distance from the center to the inner edge of the innermost seats.
     * Matters only for small diagrams with large seats, where the well could get cramped.
     */
    minInnerEdgeRadius: number;
}

/**
 * Lays out the seats in each possible number of rows, and keeps the layout whose innermost
 * row is closest to TARGET_INNER_ROW_RADIUS, among those that respect MIN_INNER_EDGE_RADIUS.
 */
export function getIsotropicLayout(
    nSeats: number,
    {
        spanAngle = DEFAULT_SPAN_ANGLE,
        seatIncrementSnapTolerance = 0.1,
        minInnerEdgeRadius = 0.15,
    }: Partial<Readonly<IsotropicOptions>>,
): SeatLayout {
    const radianSpanAngle = Math.PI * spanAngle / 180;
    const wholeSeatIncrement = getWholeSeatIncrement(radianSpanAngle, seatIncrementSnapTolerance);
    const candidateLayouts = Array.from(generateCandidateLayouts(nSeats, wholeSeatIncrement, radianSpanAngle));
    // if every number of rows is cramped, choose among all of them
    const uncrampedLayouts = candidateLayouts.filter(layout =>
        layout.rows[0]!.radius - layout.maxSeatRadius >= minInnerEdgeRadius);
    const chosenLayout = (uncrampedLayouts.length ? uncrampedLayouts : candidateLayouts)
        .reduce((best, layout) => distanceToTargetInnerRadius(layout) < distanceToTargetInnerRadius(best) ? layout : best);

    return {
        ...chosenLayout,
        spanAngle,
    };
}

/**
 * Row i has about θrᵢ seats one row spacing apart, so each row has about θ more seats than the
 * row inside it. A whole number can give (almost) every row a constant number of seats more
 * than the row inside it, so "snap" to a whole number if θ is close to a whole number.
 * @returns the whole number closest to θ if within seatIncrementSnapTolerance,
 * otherwise null.
 */
function getWholeSeatIncrement(
    radianSpanAngle: number,
    seatIncrementSnapTolerance: number,
): number|null {
    const nearestWhole = Math.round(radianSpanAngle);
    return nearestWhole >= 1 && Math.abs(radianSpanAngle / nearestWhole - 1) <= seatIncrementSnapTolerance ?
        nearestWhole :
        null;
}

/**
 * Layouts for 1, 2, … rows, until the innermost row would have fewer than two seats.
 */
function *generateCandidateLayouts(
    nSeats: number,
    wholeSeatIncrement: number|null,
    radianSpanAngle: number,
) {
    for (let nRows = 1; ; nRows++) {
        const layout = layOutRows(nSeats, nRows, wholeSeatIncrement, radianSpanAngle);
        if (layout === null) return;
        yield layout;
    }
}

/**
 * Lays out nRows rows, all lengths being proportional to rowSpacing, the distance between
 * neighboring rows. With r₀ and sᵢ from the row plan:
 *
 * - row i has radius rowSpacing · rᵢ, where rᵢ = r₀ + i
 * - the seats are as large as fits both between rows and within each row:
 *   maxSeatRadius = rowSpacing · min(1/2, minᵢ rᵢ · sin(θ / 2sᵢ))
 * - the outermost row's seats extend half a row spacing beyond it, to radius 1:
 *   rowSpacing = 1 / (r₀ + nRows - 1/2)
 *
 * The row plan's arc budget only sets the radii, and slightly underestimates the ends:
 * clearing half a row spacing at the end of row i takes rᵢ · asin(1 / 2rᵢ) of arc,
 * a little more than 1/2. But the seats are placed by rowToSeats using maxSeatRadius,
 * whose bound is exact, so the end seats touch the edges of the span and neighboring
 * seats never overlap.
 * @returns null if there are several rows and the innermost would have fewer than two seats.
 */
function layOutRows(
    nSeats: number,
    nRows: number,
    wholeSeatIncrement: number|null,
    radianSpanAngle: number,
): PartialSeatLayout|null {
    const { nSeatsPerRow, innerRadiusInRowSpacings } = wholeSeatIncrement === null ?
        planRowsWithFractionalSeatIncrement(nSeats, nRows, radianSpanAngle) :
        planRowsWithWholeSeatIncrement(nSeats, nRows, wholeSeatIncrement, radianSpanAngle);
    if (nRows > 1 && nSeatsPerRow[0]! < 2) {
        return null;
    }

    const rowSpacing = 1 / (innerRadiusInRowSpacings + nRows - .5);
    // measuring lengths in row spacings, rowToSeats puts the sᵢ seats of row i,
    // of radius maxSeatRadius, an angle (θ - 2α) / (sᵢ-1) apart, with α = asin(maxSeatRadius / rᵢ),
    // so they don't overlap if rᵢ sin((θ - 2α) / (2(sᵢ-1))) ≥ maxSeatRadius,
    // that is if maxSeatRadius ≤ rᵢ sin(θ / 2sᵢ)
    let maxSeatRadiusInRowSpacings = .5;
    const rows = nSeatsPerRow.map((nSeats, idx) => {
        const radiusInRowSpacings = innerRadiusInRowSpacings + idx;
        const bound = nSeats > 1 ?
            radiusInRowSpacings * Math.sin(radianSpanAngle / (2*nSeats)) :
            radiusInRowSpacings;
        if (bound < maxSeatRadiusInRowSpacings) maxSeatRadiusInRowSpacings = bound;
        return {
            nSeats,
            idx,
            radius: radiusInRowSpacings * rowSpacing,
        };
    });

    return {
        rows,
        maxSeatRadius: rowSpacing * maxSeatRadiusInRowSpacings,
    };
}

/**
 * The number of seats of each row from inner to outer, and the innermost row's radius in row
 * spacings. A row plan budgets each row's arc in row spacings: a fixed spacing between
 * neighboring seats, plus half a row spacing at each end.
 */
interface RowPlan {
    readonly nSeatsPerRow: readonly number[];
    readonly innerRadiusInRowSpacings: number;
}

/**
 * With a whole seat increment k, row i has s₀ + k·i seats, or one more for the outermost rows
 * which get any leftover seats. Row i gets an arc of about s₀ + k·i row spacings (exactly
 * (s₀ + k·i - 1) · θ/k + 1), so one more row spacing of radius makes room for k more seats.
 * The innermost row never gets a leftover seat, so r₀ = (s₀ - 1) / k + 1/θ. The rows with
 * a leftover seat are a little tighter, which maxSeatRadius accounts for.
 */
function planRowsWithWholeSeatIncrement(
    nSeats: number,
    nRows: number,
    wholeSeatIncrement: number,
    radianSpanAngle: number,
): RowPlan {
    const nSeatsFromIncrements = wholeSeatIncrement * nRows * (nRows - 1) / 2;
    const nInnerRowSeats = Math.floor((nSeats - nSeatsFromIncrements) / nRows);
    const nLeftOverSeats = nSeats - nSeatsFromIncrements - nRows * nInnerRowSeats;
    const firstRowWithLeftOverSeats = nRows - nLeftOverSeats;
    const nSeatsPerRow = Array.from({ length: nRows }, (_, i) =>
        nInnerRowSeats + wholeSeatIncrement * i + +(i >= firstRowWithLeftOverSeats));

    const innerRadiusInRowSpacings = (nInnerRowSeats - 1) / wholeSeatIncrement + 1 / radianSpanAngle;
    return {
        nSeatsPerRow,
        innerRadiusInRowSpacings,
    };
}

/**
 * Without a whole seat increment, row i is entitled to eᵢ = e₀ + θ·i seats, the entitlements
 * summing to nSeats. Row i gets an arc of eᵢ row spacings, so one more row spacing of radius
 * makes room for θ more seats, and r₀ = e₀ / θ, so the radii don't depend on the rounding.
 * Each row's number of seats is its entitlement rounded down or up, and the rows rounded up
 * are a little tighter, which maxSeatRadius accounts for.
 */
function planRowsWithFractionalSeatIncrement(
    nSeats: number,
    nRows: number,
    radianSpanAngle: number,
): RowPlan {
    const innerEntitlement = nSeats / nRows - radianSpanAngle * (nRows - 1) / 2;
    const entitlements = Array.from({ length: nRows }, (_, i) =>
        innerEntitlement + radianSpanAngle * i);
    const nSeatsPerRow = apportionQuotaCappedWebster(nSeats, entitlements);

    const innerRadiusInRowSpacings = innerEntitlement / radianSpanAngle;
    return {
        nSeatsPerRow,
        innerRadiusInRowSpacings,
    };
}

/**
 * Each row gets its entitlement rounded down, and the leftover seats go one each to the rows
 * maximizing the Webster quotient, eᵢ / (2⌊eᵢ⌋ + 1).
 * @param entitlements the sum must be equal to nSeats
 * (otherwise the floor operation is incorrect)
 */
function apportionQuotaCappedWebster(
    nSeats: number,
    entitlements: readonly number[],
): number[] {
    const counts = entitlements.map(Math.floor);
    const nLeftOverSeats = nSeats - counts.reduce((a, b) => a + b, 0);
    entitlements.map((e, i) => [i, e / (2*counts[i]! + 1)] as const)
        .sort(([, wa], [, wb]) => wb - wa)
        .slice(0, nLeftOverSeats)
        .forEach(([i]) => counts[i]!++);
    return counts;
}

function distanceToTargetInnerRadius({ rows }: PartialSeatLayout) {
    return Math.abs(rows[0]!.radius - TARGET_INNER_ROW_RADIUS);
}
