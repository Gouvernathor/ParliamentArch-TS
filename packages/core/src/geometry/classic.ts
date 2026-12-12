import { DEFAULT_SPAN_ANGLE, type PartialSeatLayout, type Row, type SeatLayout } from "./base.js";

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
// TODO remove the export after removing the geometry export
export function getRowThickness(nRows: number): number {
    return 1 / (2 * nRows - 1);
}

/** @deprecated will be removed */
export function getMaxSeatRadius(nRows: number): number {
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
// TODO remove the export after removing the geometry export
export function getRowArcRadius(rowIdx: number, rowThickness: number) {
    return .5 + rowIdx * rowThickness;
}

/**
 * This indicates the maximal number of seats for each row for a given number of rows.
 * @param spanAngle if provided, it is the angle in degrees that the hemicycle, as an annulus arc, covers.
 * @returns an array of number of seats per row, from inner to outer.
 * The length of the array is nRows.
 */
// TODO remove the export after removing the geometry export
export function getRowsFromNRows(nRows: number, spanAngle = DEFAULT_SPAN_ANGLE): number[] {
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
 * @deprecated will be removed
 */
export function getNRowsFromNSeats(nSeats: number, spanAngle = DEFAULT_SPAN_ANGLE): number {
    let nRows = 1;
    while (getRowsFromNRows(nRows, spanAngle).reduce((a, b) => a + b, 0) < nSeats) {
        nRows++;
    }
    return nRows;
}

export type ClassicFillingStrategy =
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

export interface ClassicOptions {
    minNRows: number;
    fillingStrategy: ClassicFillingStrategy;
    spanAngle: number;
}

export function getClassicLayout(
    nSeats: number,
    {
        minNRows,
        spanAngle = DEFAULT_SPAN_ANGLE,
        fillingStrategy = "default",
    }: Partial<Readonly<ClassicOptions>>,
): SeatLayout {
    const maxedRows = getMaxedRows(nSeats, minNRows, spanAngle);
    const layout = getActualRows(nSeats, maxedRows, fillingStrategy);
    return { ...layout, spanAngle };
}

function getMaxedRows(
    nSeats: number,
    minNRows: number|undefined,
    spanAngle: number,
): readonly number[] {
    let nRows = minNRows || 1;
    let rows = getRowsFromNRows(nRows, spanAngle);
    while (rows.reduce((a, b) => a + b, 0) < nSeats) {
        rows = getRowsFromNRows(++nRows, spanAngle);
    }
    return rows;
}

function getActualRows(
    nSeats: number,
    maxedRows: readonly number[],
    fillingStrategy: ClassicFillingStrategy,
): PartialSeatLayout {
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
            nSeatsThisRow = Math.round((nSeats - attributedSeats) * maxedRows[rowIdx]! / maxedRows.slice(rowIdx).reduce((a, b) => a + b, 0));
        }

        const rowArcRadius = getRowArcRadius(rowIdx, rowThicc);

        rows.push({ idx: rowIdx, radius: rowArcRadius, nSeats: nSeatsThisRow });
        attributedSeats += nSeatsThisRow;
    }
    return {
        rows,
        maxSeatRadius: rowThicc/2,
    };
}
