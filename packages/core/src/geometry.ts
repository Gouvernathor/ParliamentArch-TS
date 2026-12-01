// default angle, in degrees, coming from the rightmost seats through the center to the leftmost seats
const DEFAULT_SPAN_ANGLE = 180;

/**
 * Returns the thickness of a row in the same unit as the coordinates.
 * It is equal to the diameter of a single seat.
 *
 * If you divide the half-disk of the hemicycle into one half-disk of half the radius and one half-annulus outside of it,
 * the innermost row lies on the border between the two, and the outermost row lies entirely inside the half-annulus.
 * So, looking at a vertical line cutting the diagram in half,
 * that line's length is 1,
 * the innermost row crosses the line in its middle,
 * and all the rows minus half of the innermost are higher than this middle point.
 * So, 1 = (nRows - .5) *2 *rowThickness
 * 1 = (2*nRows - 1) *rowThickness
 * rowThickness = 1 / (2*nRows -1)
 */
function getRowThickness(nRows: number): number {
    return 1 / (2*nRows - 1);
}

function getMaxSeatRadius(nRows: number): number {
    return getRowThickness(nRows) / 2;
}

/**
 * This returns the maximal number of seats for a given row of the provided radius and thickness.
 *
 * Supposing the row is filled 100% and neighboring seats touch one another.
 * Take the segment from the center of the diagram to the contact point between two seats,
 * the segment from the center of the diagram to the center of one of the seats,
 * and the radius segment of the seat from its center to the contact point,
 * they make a right triangle whose right angle is the contact point.
 * The seat's radius is a known value,
 * and the segment to the center of the seat is the row arc radius.
 * The arcsine of their ratio is half of the angle the seat takes, as seen from the center.
 * The span angle divided by that angle, and rounded down to the closest integer,
 * is the number of seats fitting in the row.
 */
function getNSeats(rowArcRadius: number, maxSeatRadius: number, radianSpanAngle: number): number {
    const radianSeatAngle = 2 * Math.asin(maxSeatRadius / rowArcRadius);
    return Math.floor(radianSpanAngle / radianSeatAngle);
}

/**
 * @param rowIdx the index of the row, starting from 0 from the inner out,
 * and counting the rows that may be empty due to the filling strategy
 * @param rowThickness as returned by getRowThickness
 * @returns the radius of the circle crossing the center of each seat in the row
 */
function getRowArcRadius(rowIdx: number, rowThickness: number) {
    return .5 + rowIdx * rowThickness;
}

/**
 * This indicates the maximal number of seats for each row for a given number of rows.
 * @param spanAngle if provided, it is the angle in degrees that the hemicycle, as an annulus arc, covers.
 * @returns an array of number of seats per row, from inner to outer.
 * The length of the array is nRows.
 */
function getRowsFromNRows(nRows: number, spanAngle = DEFAULT_SPAN_ANGLE): number[] {
    const thic = getRowThickness(nRows);
    const maxSeatRadius = thic / 2;
    const radianSpanAngle = Math.PI * spanAngle / 180;
    return Array.from({ length: nRows }, (_, r) => {
        const rowArcRadius = getRowArcRadius(r, thic);
        return getNSeats(rowArcRadius, maxSeatRadius, radianSpanAngle);
    });
}

/**
 * Returns the minimal number of rows necessary to contain nSeats seats.
 */
function getNRowsFromNSeats(nSeats: number, spanAngle = DEFAULT_SPAN_ANGLE): number {
    let nRows = 1;
    while (getRowsFromNRows(nRows, spanAngle).reduce((a, b) => a + b, 0) < nSeats) {
        nRows++;
    }
    return nRows;
}

// legacy exports
export {
    getRowThickness,
    getMaxSeatRadius,
    getRowArcRadius,
    getRowsFromNRows,
    getNRowsFromNSeats,
};

/**
 * @deprecated formerly an enum, prefer using the strings directly
 */
export const FillingStrategy = {
    DEFAULT: "default" as const,
    EMPTY_INNER: "empty_inner" as const,
    OUTER_PRIORITY: "outer_priority" as const,
};
export type FillingStrategy =
    /**
     * The seats are distributed among all the rows,
     * proportionally to the maximal number of seats each row can contain.
     */
    | "default"

    /**
     * Selects as few outermost rows as necessary, then distributes the seats among them,
     * proportionally to the maximal number of seats each row can contain.
     */
    | "empty_inner"

    /**
     * Fills up the rows as much as possible, starting from the outermost ones.
     */
    | "outer_priority"

    /**
     * Spaces the rows about as far apart as neighboring seats in a row.
     * Chooses its own number of rows, row radii and seat radius.
     */
    | "isotropic"
;

export interface GetSeatCentersOptions {
    minNRows: number;
    fillingStrategy: FillingStrategy;
    spanAngle: number;
}
export interface SeatInfo {
    /**
     * The angle in radian, from 0 to π,
     * trigonometrically positive (the rightmost seats have the smallest angle).
     */
    angle: number;

    /**
     * This is 0-indexed, starting from the innermost row,
     * even if that row is completely empty due to the filling strategy or any other option.
     */
    rowIdx: number;
}

/**
 * Computes the coordinates of the centers of the seats, with (as a bonus) the angle of each seat in the hemicycle.
 * The canvas is assumed to be 2 in width and 1 in height, with the x axis pointing right and the y axis pointing up.
 * The angle is calculated from the [1, 0] center of the hemicycle, in radians and in trigonometric positive direction,
 * tending to 0 for the rightmost seats, 90° or PI/2 for the center, and 180° or PI for the leftmost seats.
 *
 * Same as `getSeatCentersFromLayout(getSeatLayout(nSeats, options))`,
 * see {@link getSeatLayout} and {@link getSeatCentersFromLayout}.
 *
 * @param minNRows The minimal number of rows required to contain `nSeats` seats will be computed automatically.
 * If `minNRows` is greater, then that will be the number of rows, otherwise the parameter is ignored.
 * Passing a higher number of rows will make the diagram sparser,
 * for which non-default filling strategies are more adapted.
 * @param fillingStrategy determines how the seats are distributed among the rows, see the `FillingStrategy` enum.
 * @param spanAngle is the angle from the side of the rightmost seats,
 * through the center, to the side of the leftmost seats.
 * It takes a value in degrees and defaults to 180 to make a true hemicycle.
 * Values above 180 are not supported.
 *
 * @returns a map whose keys are the seat centers as [x, y] coordinates.
 * The values of the map contain pre-computed metadata about the seats, useful to sort or categorize them.
 * The returned order of the seats is unspecified.
 */
export function getSeatCenters(
    nSeats: number,
    options: Partial<Readonly<GetSeatCentersOptions>> = {},
): Map<[number, number], SeatInfo> {
    return getSeatCentersFromLayout(getSeatLayout(nSeats, options));
}

interface Row {
    readonly idx: number;
    readonly radius: number;
    readonly nSeats: number;
}
interface SeatLayout {
    /**
     * The rows from inner to outer.
     * Their `idx` field takes into account the empty rows, but the array itself does not.
     */
    readonly rows: readonly Row[];

    /**
     * The maximal radius of the seats,
     * at which neighboring seats of the same row, or seats of adjacent rows, may touch.
     */
    readonly maxSeatRadius: number;

    /**
     * In degrees, as passed or defaulted.
     */
    readonly spanAngle: number;
}

/**
 * Computes the rows the seats will be placed on.
 * See {@link getSeatCenters} for the parameters.
 * @returns the rows with their radius and number of seats, and the maximal seat radius,
 * to be passed to {@link getSeatCentersFromLayout}.
 */
export function getSeatLayout(
    nSeats: number,
    {
        minNRows = 0,
        fillingStrategy = "default",
        spanAngle = DEFAULT_SPAN_ANGLE,
    }: Partial<Readonly<GetSeatCentersOptions>> = {},
): SeatLayout {
    if (fillingStrategy === "isotropic") {
        return getIsotropicLayout(nSeats, minNRows, spanAngle);
    }
    const maxedRows = getMaxedRows(minNRows, nSeats, spanAngle);
    const [ maxSeatRadius, rows ] = getActualRows(nSeats, maxedRows, fillingStrategy);
    return { rows, maxSeatRadius, spanAngle };
}

function getMaxedRows(minNRows: number, nSeats: number, spanAngle = DEFAULT_SPAN_ANGLE): readonly number[] {
    let nRows = Math.max(minNRows, 1);
    let rows = getRowsFromNRows(nRows, spanAngle);
    while (rows.reduce((a, b) => a + b, 0) < nSeats) {
        rows = getRowsFromNRows(++nRows, spanAngle);
    }
    return rows;
}

function getActualRows(
    nSeats: number,
    maxedRows: readonly number[],
    fillingStrategy: FillingStrategy,
): readonly [ maxSeatRadius: number, readonly Row[] ] {
    let startingRow, seatsOnStartingRow;
    switch (fillingStrategy) {
        case "default":
            startingRow = 0;
            break;

        case "empty_inner":
            {
                const rows = maxedRows.slice();
                while (rows.slice(1).reduce((a, b) => a + b, 0) >= nSeats) {
                    rows.shift();
                }
                // here, rows represents the rows which are enough to contain nSeats,
                // and their number of seats.

                // this row will be the first one to contain seats
                // the innermost ones are empty
                startingRow = maxedRows.length - rows.length;
            }
            break;

        case "outer_priority":
            {
                const rows = maxedRows.slice();
                while (rows.reduce((a, b) => a + b, 0) > nSeats) {
                    rows.shift();
                }
                // here, rows represents the rows which will be fully filled,
                // and their number of seats.

                // this row will be only one to be partially filled
                // the innermore ones are empty, the outermost ones are fully filled
                startingRow = maxedRows.length - rows.length - 1;
                seatsOnStartingRow = nSeats - rows.reduce((a, b) => a + b, 0);
            }
            break;

        default:
            throw new Error(`Invalid filling strategy: ${fillingStrategy}`);
    }

    const rowThicc = getRowThickness(maxedRows.length);

    let attributedSeats = 0;
    const rows: Row[] = [];
    for (let rowIdx = startingRow; rowIdx < maxedRows.length; rowIdx++) {
        let nSeatsThisRow: number;
        if (rowIdx === maxedRows.length - 1) { // if it's the last, outermost row
            // fit all the remaining seats
            nSeatsThisRow = nSeats - attributedSeats;
        } else if (fillingStrategy === "outer_priority") {
            if (rowIdx === startingRow) {
                nSeatsThisRow = seatsOnStartingRow!;
            } else {
                nSeatsThisRow = maxedRows[rowIdx]!;
            }
        } else {
            // avoid rounding errors to accumulate too much
            nSeatsThisRow = Math.round((nSeats-attributedSeats) * maxedRows[rowIdx]! / maxedRows.slice(rowIdx).reduce((a, b) => a + b, 0));
        }

        const rowArcRadius = getRowArcRadius(rowIdx, rowThicc);

        rows.push({ idx: rowIdx, radius: rowArcRadius, nSeats: nSeatsThisRow });
        attributedSeats += nSeatsThisRow;
    }
    return [ rowThicc/2, rows ];
}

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
interface IsotropicRows {
    readonly radii: readonly number[];
    readonly nSeats: readonly number[];
    readonly maxSeatRadius: number;
}

/**
 * Builds the rows for each number of rows, and keeps the one whose innermost
 * row is closest to ISOTROPIC_TARGET_INNER_ROW_RADIUS, among those that
 * respect ISOTROPIC_MIN_INNER_EDGE_RADIUS.
 */
function getIsotropicLayout(nSeats: number, minNRows: number, spanAngle: number): SeatLayout {
    if (nSeats === 0) {
        return { rows: [{ idx: 0, radius: ISOTROPIC_TARGET_INNER_ROW_RADIUS, nSeats: 0 }], maxSeatRadius: .5, spanAngle };
    }
    const radianSpanAngle = Math.PI * spanAngle / 180;
    const seatStep = getSeatStep(radianSpanAngle);

    const candidateRows: IsotropicRows[] = [];
    for (let nRows = 1; ; nRows++) {
        const rows = getIsotropicRows(nSeats, nRows, seatStep, radianSpanAngle);
        if (rows === null) {
            break;
        }
        candidateRows.push(rows);
    }
    // if minNRows is more rows than the seats can fill, use the most rows they can
    const allowedRows = candidateRows.slice(Math.min(Math.max(minNRows, 1), candidateRows.length) - 1);
    // if every allowed number of rows is cramped, choose among all of them
    const uncrampedRows = allowedRows.filter(rows => rows.radii[0]! - rows.maxSeatRadius >= ISOTROPIC_MIN_INNER_EDGE_RADIUS);
    const distanceToTarget = ({ radii }: IsotropicRows) => Math.abs(radii[0]! - ISOTROPIC_TARGET_INNER_ROW_RADIUS);
    const chosenRows = (uncrampedRows.length ? uncrampedRows : allowedRows)
        .reduce((best, rows) => distanceToTarget(rows) < distanceToTarget(best) ? rows : best);

    return {
        rows: chosenRows.radii.map((radius, idx) => ({ idx, radius, nSeats: chosenRows.nSeats[idx]! })),
        maxSeatRadius: chosenRows.maxSeatRadius,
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
        wholeStep : radianSpanAngle;
}

/**
 * Row i gets a share s0 + seatStep*i of the seats, the shares summing to nSeats.
 * The rows are one gap apart, the outermost at 1 - gap/2.
 * A row with share b has radius gap * ((b-1)/seatStep + 1/θ), which puts b seats about θ/seatStep gaps apart.
 * With a whole seat step, the radii follow from the whole part of s0,
 * and the leftover seats are squeezed into the outermost rows.
 * @returns null if there are several rows and the innermost would hold fewer than two seats.
 */
function getIsotropicRows(nSeats: number, nRows: number, seatStep: number, radianSpanAngle: number): IsotropicRows|null {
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
        nSeatsPerRow[i]! > 1 ? radius * Math.sin(radianSpanAngle / (2 * nSeatsPerRow[i]!)) : radius));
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

/**
 * @param layout as returned by {@link getSeatLayout}
 * @returns see {@link getSeatCenters}'s return value.
 */
export function getSeatCentersFromLayout({
    rows,
    maxSeatRadius,
    spanAngle,
}: SeatLayout): Map<[number, number], SeatInfo> {
    const spanAngleMargin = (1 - spanAngle / 180) * Math.PI / 2;
    return new Map(rows.flatMap(r => rowToSeats(r, maxSeatRadius, spanAngleMargin)));
}

function rowToSeats(
    {
        idx: rowIdx,
        radius: rowArcRadius,
        nSeats: nSeatsThisRow,
    }: Row,
    maxSeatRadius: number,
    spanAngleMargin: number,
): readonly (readonly [[number, number], SeatInfo])[] {
    if (nSeatsThisRow === 0) {
        return [];
    }

    if (nSeatsThisRow === 1) {
        return [
            [ [1, rowArcRadius], { rowIdx, angle: Math.PI / 2 } ],
        ];
    }

    // the angle necessary in this row to put the first (and last) seats fully on the canvas
    const angleMargin = Math.asin(maxSeatRadius / rowArcRadius)
        // add the margin to make up the side angle
        + spanAngleMargin;
    // alternatively, allow the centers of the seats by the side to reach the angle's limits
    // const angleMargin = Math.max(angleMargin, spanAngleMargin);

    // the angle separating two seats on that row
    const angleStep = (Math.PI - 2 * angleMargin) / (nSeatsThisRow - 1);
    // a fraction of the remaining space, keeping in mind that the same elevation
    // on start and end limits that remaining space to less than 2PI

    return Array.from({ length: nSeatsThisRow }, (_, s) => {
        const angle = angleMargin + s * angleStep;
        // an oriented angle, so it goes trig positive (counterclockwise)
        return [
            [ 1 + rowArcRadius*Math.cos(angle), rowArcRadius*Math.sin(angle) ],
            { rowIdx, angle },
        ];
    });
}
