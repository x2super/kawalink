import { Track, UnresolvedTrack } from "./Player";
export declare class Queue extends Array<Track | UnresolvedTrack> {
    current: Track | UnresolvedTrack | null;
    previous: Track | UnresolvedTrack | null;
    history: (Track | UnresolvedTrack)[];
    get totalSize(): number;
    get size(): number;
    get duration(): number;
    add(track: (Track | UnresolvedTrack) | (Track | UnresolvedTrack)[], offset?: number): void;
    remove(position?: number): (Track | UnresolvedTrack)[];
    remove(start: number, end: number): (Track | UnresolvedTrack)[];
    clear(): void;
    shuffle(options?: ShuffleOptions): void;
    skipTo(index: number): Track | UnresolvedTrack;
    move(from: number, to: number): this;
    removeDuplicates(): number;
    clearHistory(): void;
    private getTrackKey;
}
export interface ShuffleOptions {
    keepCurrent?: boolean;
}
//# sourceMappingURL=Queue.d.ts.map