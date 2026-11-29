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
