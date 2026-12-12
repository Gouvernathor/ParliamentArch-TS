// default angle, in degrees, coming from the rightmost seats through the center to the leftmost seats
export const DEFAULT_SPAN_ANGLE = 180;

export interface Row {
    /**
     * The value must be unique for each row in the array,
     * must be positive or 0,
     * and should be increasing with radius.
     * In classic strategies, that takes the empty rows into account.
     */
    readonly idx: number;
    readonly radius: number;
    readonly nSeats: number;
}
export interface PartialSeatLayout {
    /**
     * The rows from inner to outer, not including empty rows.
     */
    readonly rows: readonly Row[];

    /**
     * The maximal radius of the seats,
     * at which neighboring seats of the same row, or seats of adjacent rows, may touch.
     */
    readonly maxSeatRadius: number;
}
export interface SeatLayout extends PartialSeatLayout {
    /**
     * In degrees, as passed or defaulted.
     */
    readonly spanAngle: number;
}
