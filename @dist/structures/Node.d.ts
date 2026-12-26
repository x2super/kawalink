import { PlayerEvent, PlayerEvents, TrackEndEvent, TrackExceptionEvent, TrackStartEvent, TrackStuckEvent, WebSocketClosedEvent } from "./Utils";
import { Manager } from "./Manager";
import { Player, Track, UnresolvedTrack } from "./Player";
import WebSocket from "ws";
import { V4RestHandler } from "./rest/V4RestHandler";
import { V3RestHandler } from "./rest/V3RestHandler";
export declare class Node {
    options: NodeOptions;
    readonly rest: V4RestHandler | V3RestHandler;
    private static _manager;
    socket: WebSocket | null;
    calls: number;
    stats: NodeStats;
    manager: Manager;
    sessionId: string | null;
    private reconnectTimeout?;
    private healthCheckInterval?;
    private reconnectAttempts;
    private advancingPlayers;
    private lastWSMessage;
    unhealthy: boolean;
    get connected(): boolean;
    get penalty(): number;
    get address(): string;
    static init(manager: Manager): void;
    constructor(options: NodeOptions);
    connect(): void;
    destroy(): void;
    getInfo(): Promise<LavalinkInfo>;
    fetchStats(): Promise<NodeStats>;
    getRoutePlannerStatus(): Promise<RoutePlannerStatus>;
    freeRoutePlannerAddress(address: string): Promise<void>;
    freeAllRoutePlannerAddresses(): Promise<void>;
    loadLyrics(track: string | Track | UnresolvedTrack, lang?: string): Promise<LyricsResponse>;
    getLyrics(track: string | Track | UnresolvedTrack, lang?: string): Promise<LyricsResponse>;
    private reconnect;
    protected open(): void;
    protected close(code: number, reason: Buffer | string): void;
    protected error(error: Error): void;
    protected message(d: Buffer | string): Promise<void>;
    protected handleEvent(payload: PlayerEvent & PlayerEvents): void;
    protected trackStart(player: Player, track: Track, payload: TrackStartEvent): void;
    protected trackEnd(player: Player, track: Track, payload: TrackEndEvent): Promise<void>;
    private playNext;
    protected queueEnd(player: Player, track: Track, payload: TrackEndEvent): Promise<void>;
    protected trackStuck(player: Player, track: Track, payload: TrackStuckEvent): void;
    protected trackError(player: Player, track: Track | UnresolvedTrack, payload: TrackExceptionEvent): void;
    protected socketClosed(player: Player, payload: WebSocketClosedEvent): void;
    private handleAutoplay;
}
export interface NodeOptions {
    host: string;
    port?: number;
    password?: string;
    secure?: boolean;
    identifier?: string;
    retryAmount?: number;
    retryDelay?: number;
    requestTimeout?: number;
    requestRetryAmount?: number;
    requestRetryDelay?: number;
    search?: boolean;
    playback?: boolean;
    version?: "v4" | "v3";
}
export interface NodeStats {
    players: number;
    playingPlayers: number;
    uptime: number;
    memory: MemoryStats;
    cpu: CPUStats;
    frameStats: FrameStats;
}
export interface MemoryStats {
    free: number;
    used: number;
    allocated: number;
    reservable: number;
}
export interface CPUStats {
    cores: number;
    systemLoad: number;
    lavalinkLoad: number;
}
export interface FrameStats {
    sent?: number;
    nulled?: number;
    deficit?: number;
}
export interface LavalinkInfo {
    version: {
        semver: string;
        major: number;
        minor: number;
        patch: number;
        preRelease?: string;
        build?: string;
    };
    buildTime: number;
    git: {
        branch: string;
        commit: string;
        commitTime: number;
    };
    jvm: string;
    lavaplayer: string;
    sourceManagers: string[];
    filters: string[];
    plugins: Array<{
        name: string;
        version: string;
    }>;
    [key: string]: unknown;
}
export interface RoutePlannerStatus {
    class?: string | null;
    details?: {
        ipBlock?: {
            type: string;
            size: string;
        };
        failingAddresses?: Array<{
            failingAddress: string;
            failingTimestamp: number;
            failingTime: string;
        }>;
        blockIndex?: string;
        currentAddressIndex?: string;
    } | null;
    [key: string]: unknown;
}
export interface LyricsLine {
    text: string;
    time: number | null;
    duration: number | null;
    [key: string]: unknown;
}
export interface LyricsData {
    synced: boolean;
    lang?: string;
    source?: string;
    lines: LyricsLine[];
    [key: string]: unknown;
}
export interface LyricsResponse {
    loadType: "lyrics" | "empty" | string;
    data: LyricsData | Record<string, unknown>;
    [key: string]: unknown;
}
//# sourceMappingURL=Node.d.ts.map