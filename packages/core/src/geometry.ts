import { type SeatLayout, type Row } from "./geometry/base.js";
import { getClassicLayout, type ClassicFillingStrategy, type ClassicOptions } from "./geometry/classic.js";
import { getIsotropicLayout, type IsotropicOptions } from "./geometry/isotropic.js";

// legacy exports
export {
    /** @deprecated only applies to the classic strategies, will be removed */
    getRowThickness,
    /** @deprecated only applies to the classic strategies, will be removed */
    getMaxSeatRadius,
    /** @deprecated only applies to the classic strategies, will be removed */
    getRowArcRadius,
    /** @deprecated only applies to the classic strategies, will be removed */
    getRowsFromNRows,
    /** @deprecated only applies to the classic strategies, will be removed */
    getNRowsFromNSeats,
} from "./geometry/classic.js";

/**
 * @deprecated formerly an enum, prefer using the strings directly
 */
export const FillingStrategy = {
    DEFAULT: "default" as const,
    EMPTY_INNER: "empty_inner" as const,
    OUTER_PRIORITY: "outer_priority" as const,
};
export type FillingStrategy =
    | ClassicFillingStrategy
    /**
     * Spaces the rows about as far apart as neighboring seats in a row.
     * Chooses its own number of rows, row radii and seat radius.
     */
    | "isotropic"
;

export interface GetSeatCentersOptions extends Omit<ClassicOptions, "fillingStrategy">, IsotropicOptions {
    fillingStrategy: FillingStrategy;
}
type PartialGetSeatCentersOptions =
    | Partial<ClassicOptions>
    | Partial<IsotropicOptions> & {
        fillingStrategy: "isotropic";
    }
;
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
 * The isotropic strategy chooses its own number of rows and ignores this parameter.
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
    options: Readonly<PartialGetSeatCentersOptions> = {},
): Map<[number, number], SeatInfo> {
    return getSeatCentersFromLayout(getSeatLayout(nSeats, options));
}

/**
 * Computes the rows the seats will be placed on.
 * See {@link getSeatCenters} for the parameters.
 * @returns the rows with their radius and number of seats, and the maximal seat radius,
 * to be passed to {@link getSeatCentersFromLayout}.
 */
export function getSeatLayout(
    nSeats: number,
    options: Readonly<PartialGetSeatCentersOptions> = {},
): SeatLayout {
    if (options.fillingStrategy === "isotropic") {
        return getIsotropicLayout(nSeats, options.spanAngle);
    }
    return getClassicLayout(nSeats, options);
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
