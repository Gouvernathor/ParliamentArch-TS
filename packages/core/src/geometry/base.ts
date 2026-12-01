
export interface Row {
    readonly idx: number;
    readonly radius: number;
    readonly nSeats: number;
}
export interface SeatLayout {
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
