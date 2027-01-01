/* eslint-disable no-case-declarations */
import { PlayerEvent, PlayerEvents, Structure, TrackEndEvent, TrackExceptionEvent, TrackStartEvent, TrackStuckEvent, TrackUtils, WebSocketClosedEvent } from "./Utils";
import { Manager, SearchResult } from "./Manager";
import { Player, Track, UnresolvedTrack } from "./Player";
import NodeCheck from "../utils/NodeCheck";
import WebSocket from "ws";
import { V4RestHandler } from "./rest/V4RestHandler";
import { V3RestHandler } from "./rest/V3RestHandler";

/**
 * Represents a Lavalink node.
 */
export class Node {
	/**
	 * The REST client for the node.
	 */
	public readonly rest: V4RestHandler | V3RestHandler;

	/**
	 * The manager instance of the node.
	 */
	private static _manager: Manager;

	/**
	 * The WebSocket connection to the node.
	 */
	public socket: WebSocket | null = null;

	/**
	 * The number of calls made to the node.
	 */
	public calls = 0;

	/**
	 * The stats of the node.
	 */
	public stats: NodeStats;

	/**
	 * The manager instance.
	 */
	public manager: Manager;

	/**
	 * The session ID of the node.
	 */
	public sessionId: string | null;

	/**
	 * The timeout for reconnecting to the node.
	 */
	private reconnectTimeout?: NodeJS.Timeout;

	private healthCheckInterval?: NodeJS.Timeout;

	/**
	 * The number of reconnect attempts made to the node.
	 */
	private reconnectAttempts = 1;

	private advancingPlayers = new Set<string>();

	/**
	 * The timestamp of the last message sent to the node.
	 */
	private lastWSMessage: number = 0;

	public unhealthy = false;

	/**
	 * Indicates whether the node is connected.
	 */
	public get connected(): boolean {
		if (!this.socket) return false;
		return this.socket.readyState === WebSocket.OPEN;
	}

	public get penalty(): number {
		const cpuPenalty = this.stats.cpu && this.stats.cpu.cores ? (this.stats.cpu.lavalinkLoad / this.stats.cpu.cores) * 100 : 0;
		const framePenalty = this.stats.frameStats ? (this.stats.frameStats.deficit ?? 0) + (this.stats.frameStats.nulled ?? 0) : 0;
		return cpuPenalty + framePenalty;
	}

	/**
	 * The address of the node.
	 */
	public get address(): string {
		return `${this.options.host}:${this.options.port}`;
	}

	/**
	 * Initializes the manager instance for the node.
	 * @param manager The manager instance.
	 */
	public static init(manager: Manager): void {
		this._manager = manager;
	}

	/**
	 * Creates a new Node instance.
	 * @param options The options for the node.
	 */
	constructor(public options: NodeOptions) {
		if (!this.manager) this.manager = Structure.get("Node")._manager;
		if (!this.manager) throw new RangeError("Manager has not been initiated.");

		// Check if a node with the same identifier or host already exists
		if (this.manager.nodes.has(options.identifier || options.host)) return this.manager.nodes.get(options.identifier || options.host);

		// Validate the options
		NodeCheck(options);

		// Set default values for the options
		this.options = {
			port: 2333,
			password: "youshallnotpass",
			secure: false,
			retryAmount: Infinity,
			retryDelay: 1000,
			requestRetryAmount: 1,
			requestRetryDelay: 250,
			requestTimeout: 10000,
			search: true,
			playback: true,
			version: "v4",
			...options,
		};

		// Set the port to 443 if secure is true
		if (this.options.secure) this.options.port = 443;

		// Set the identifier to the host if it is not provided
		this.options.identifier = options.identifier || options.host;

		// Initialize the stats object
		this.stats = {
			players: 0,
			playingPlayers: 0,
			uptime: 0,
			memory: { free: 0, used: 0, allocated: 0, reservable: 0 },
			cpu: { cores: 0, systemLoad: 0, lavalinkLoad: 0 },
			frameStats: { sent: 0, nulled: 0, deficit: 0 },
		};

		// Add the node to the manager's nodes collection and emit the nodeCreate event
		this.manager.nodes.set(this.options.identifier, this);
		this.manager.emit("nodeCreate", this);

		// Create a new REST client for the node
		if (this.options.version === "v4") this.rest = new V4RestHandler(this);
		else this.rest = new V3RestHandler(this);

		this.healthCheckInterval = setInterval(() => {
			if (this.connected && this.lastWSMessage + 300000 < Date.now()) {
				this.destroy();
				this.manager.createNode(this.options).connect();
			}
		}, 12000);
	}

	/**
	 * Connects to the Lavalink node.
	 */
	public connect(): void {
		// If already connected, return
		if (this.connected) return;
		this.unhealthy = false;

		// Set up the headers for the WebSocket connection
		const headers = Object.assign({
			Authorization: this.options.password,
			"Num-Shards": String(this.manager.options.shards),
			"User-Id": this.manager.options.clientId,
			"Client-Name": this.manager.options.clientName,
		});

		// If resume status is enabled, set the session ID in the headers
		const sessionId = this.manager.db.get(`sessionId.${this.options.identifier ?? this.options.host.replace(/\./g, "-")}`);
		if (this.manager.options.autoResume && sessionId) headers["Session-Id"] = sessionId;

		// Create a new WebSocket connection
		this.socket = new WebSocket(`ws${this.options.secure ? "s" : ""}://${this.address}/${this.options.version}/websocket`, { headers });

		// Set up event listeners for the WebSocket connection
		this.socket.on("open", this.open.bind(this));
		this.socket.on("close", this.close.bind(this));
		this.socket.on("message", this.message.bind(this));
		this.socket.on("error", this.error.bind(this));
	}

	/**
	 * Destroys the Lavalink node.
	 */
	public destroy(): void {
		// Get all players connected to this node
		const players = this.manager.players.filter((p) => p.node == this);

		// Destroy all players connected to this node
		if (players.size) {
			players.map((p) => {
				if (this.manager.options.autoMove) p.moveNode();
				else p.destroy();
			});
		}

		// Close the WebSocket connection
		this.socket?.close(1000, "destroy");

		// Remove all event listeners from the WebSocket connection
		this.socket?.removeAllListeners();

		// Set the WebSocket connection to null
		this.socket = null;

		// Reset the reconnect attempts
		this.reconnectAttempts = 1;

		// Clear the reconnect timeout
		clearTimeout(this.reconnectTimeout);
		clearInterval(this.healthCheckInterval);

		// Emit events and remove the node from the manager's nodes collection
		this.manager.emit("nodeDestroy", this);
		this.manager.nodes.delete(this.options.identifier);
	}

	public async getInfo(): Promise<LavalinkInfo> {
		return (await this.rest.getInfo()) as LavalinkInfo;
	}

	public async fetchStats(): Promise<NodeStats> {
		const stats = (await this.rest.getStats()) as Partial<NodeStats> | null;
		if (stats && typeof stats === "object") this.stats = { ...this.stats, ...stats };
		return this.stats;
	}

	public async getRoutePlannerStatus(): Promise<RoutePlannerStatus> {
		return (await this.rest.getRoutePlannerStatus()) as RoutePlannerStatus;
	}

	public async freeRoutePlannerAddress(address: string): Promise<void> {
		await this.rest.freeRoutePlannerAddress(address);
	}

	public async freeAllRoutePlannerAddresses(): Promise<void> {
		await this.rest.freeAllRoutePlannerAddresses();
	}

	public async loadLyrics(track: string | Track | UnresolvedTrack, lang?: string): Promise<LyricsResponse> {
		const encodedTrack = typeof track === "string" ? track : track?.track;
		if (typeof encodedTrack !== "string" || !encodedTrack.trim()) throw new TypeError("track must be an encoded track string or a resolved track.");
		return (await this.rest.loadLyrics(encodedTrack, lang)) as LyricsResponse;
	}

	public async getLyrics(track: string | Track | UnresolvedTrack, lang?: string): Promise<LyricsResponse> {
		return this.loadLyrics(track, lang);
	}

	/**
	 * Reconnects to the Lavalink node after a delay.
	 */
	private reconnect(): void {
		// Set a timeout to reconnect after the specified delay
		this.reconnectTimeout = setTimeout(() => {
			// If the maximum number of reconnect attempts has been reached, emit an error and destroy the node
			if (this.reconnectAttempts >= this.options.retryAmount) {
				const error = new Error(`Unable to connect after ${this.options.retryAmount} attempts.`);
				this.manager.emit("nodeError", this, error);
				return this.destroy();
			}

			// Remove all event listeners from the WebSocket connection
			this.socket?.removeAllListeners();

			// Set the WebSocket connection to null
			this.socket = null;

			// Emit an event and attempt to reconnect
			this.manager.emit("nodeReconnect", this);
			this.connect();

			// Increment the reconnect attempts
			this.reconnectAttempts++;
		}, this.options.retryDelay);
	}

	/**
	 * Event handler for the WebSocket "open" event.
	 */
	protected open(): void {
		// If a reconnect timeout is set, clear it
		if (this.reconnectTimeout) clearTimeout(this.reconnectTimeout);
		this.unhealthy = false;
		this.reconnectAttempts = 1;

		// Emit an event
		this.manager.emit("nodeConnect", this);
	}

	/**
	 * Event handler for the WebSocket "close" event.
	 * @param code - The WebSocket close code.
	 * @param reason - The WebSocket close reason.
	 */
	protected close(code: number, reason: Buffer | string): void {
		const closeReason = reason.toString();
		this.unhealthy = true;

		// Emit an event
		this.manager.emit("nodeDisconnect", this, { code, reason: closeReason });

		// If the close code is not 1000 (normal closure) or the reason is not "destroy", attempt to reconnect
		if (code !== 1000 || closeReason !== "destroy") this.reconnect();

		// Move all players connected to this node to another node
		this.manager.players
			.filter((p) => p.node.options.identifier === this.options.identifier)
			.forEach((p) => {
				if (!this.manager.options.autoMove) return (p.playing = false);
				p.moveNode().catch((error) => {
					p.playing = false;
					this.manager.emit("nodeError", this, error instanceof Error ? error : new Error("Failed to move player to another node."));
				});
			});
	}

	/**
	 * Event handler for the WebSocket "error" event.
	 * @param error - The error that occurred.
	 */
	protected error(error: Error): void {
		// If no error occurred, return
		if (!error) return;

		// Emit an event
		this.manager.emit("nodeError", this, error);
	}
	/**
	 * Event handler for incoming WebSocket messages.
	 * @param d - The message data.
	 */
	protected async message(d: Buffer | string): Promise<void> {
		// Convert the data to a Buffer if necessary
		if (Array.isArray(d)) d = Buffer.concat(d);
		else if (d instanceof ArrayBuffer) d = Buffer.from(d);

		// Parse the payload
		let payload: any;
		try {
			payload = JSON.parse(d.toString());
		} catch (error) {
			this.manager.emit("nodeError", this, error instanceof Error ? error : new Error("Invalid websocket payload."));
			return;
		}

		// If the payload is missing an operation code, return
		if (!payload.op) return;

		// Emit the "nodeRaw" event
		this.manager.emit("nodeRaw", payload);

		this.lastWSMessage = Date.now();

		switch (payload.op) {
			case "stats":
				// Update the Node's stats
				delete payload.op;
				this.stats = { ...payload } as unknown as NodeStats;
				this.manager.emit("nodeStats", this, this.stats);
				break;
			case "playerUpdate":
				// Update the player's position
				const player = this.manager.players.get(payload.guildId);
				if (player) {
					player.position = payload.state.position || 0;
					this.manager.emit("playerUpdate", player, payload.state);
				}
				break;
			case "event":
				// Handle the event
				this.handleEvent(payload);
				break;
			case "ready":
				// Set the session ID
				this.rest.setSessionId(payload.sessionId);
				this.sessionId = payload.sessionId;

				// Store the session ID in the database
				const identifier = this.options.identifier ?? this.options.host.replace(/\./g, "-");
				this.manager.db.set(`sessionId.${identifier}`, this.sessionId);

				if (!this.manager.options.autoResume) {
					this.manager.emit("nodeResume", this, 0);
					return;
				}

				// Resume the session
				await this.rest.patch(`/${this.options.version}/sessions/${this.sessionId}`, {
					resuming: true,
					timeout: 360,
				});

				// Get all players that were resumed
				const resumedPlayers = <any[]>await this.rest.getAllPlayers();
				let resumedCount = 0;

				// Resume each player
				for (const resumedPlayer of resumedPlayers) {
					// If the player is already active, skip it
					if (this.manager.players.get(resumedPlayer.guildId)) continue;

					// Get previous player information from the database
					const previousInfosPlayer: any = this.manager.db.get(`players.${resumedPlayer.guildId}`) || {};

					// If the previous player information is missing required data, delete it from the database and skip it
					if (!previousInfosPlayer.guild || !previousInfosPlayer.voiceChannel || !previousInfosPlayer.textChannel) {
						this.manager.db.delete(`players.${resumedPlayer.guildId}`);
						continue;
					}

					// Create a new player with the previous player information
					const player = this.manager.create({
						guild: previousInfosPlayer.guild,
						voiceChannel: previousInfosPlayer.voiceChannel,
						textChannel: previousInfosPlayer.textChannel,
						volume: previousInfosPlayer.volume,
						selfDeafen: previousInfosPlayer.selfDeafen,
						selfMute: previousInfosPlayer.selfMute,
						data: previousInfosPlayer.data ?? {},
						node: this.options.identifier,
					});

					// If the player was not playing anything, skip it
					if (!previousInfosPlayer.current) continue;

					// Set the player's state to resuming
					player.state = "RESUMING";

					// Decode the tracks that were previously in the player's queue
					let decoded = await this.manager.decodeTracks(previousInfosPlayer.queue.map((e: string) => e).concat(previousInfosPlayer.current));

					const currentTrack = decoded.find((t) => t.encoded === previousInfosPlayer.current);
					const queueTracks = decoded.filter((t) => t.encoded !== previousInfosPlayer.current);

					// Add the current track to the player's queue
					if (currentTrack) player.queue.add(TrackUtils.build(currentTrack));

					// Add the remaining tracks to the player's queue
					if (queueTracks.length > 0) {
						player.queue.add(queueTracks.map((trackData) => TrackUtils.build(trackData)));
					}

					// Set the player's filters to the resumed player's filters
					player.filters.distortion = resumedPlayer.filters.distortion;
					player.filters.equalizer = resumedPlayer.filters.equalizer;
					player.filters.karaoke = resumedPlayer.filters.karaoke;
					player.filters.rotation = resumedPlayer.filters.rotation;
					player.filters.timescale = resumedPlayer.filters.timescale;
					player.filters.vibrato = resumedPlayer.filters.vibrato;
					player.filters.volume = resumedPlayer.filters.volume;

					// Set the player's volume to the resumed player's volume
					player.volume = resumedPlayer.volume;

					// Set the player's position to the resumed player's position
					player.position = resumedPlayer.state.position;

					// Connect the player to the voice channel
					player.connect();

					// Update the player on the Lavalink node with the resumed player's information
					await player.node.rest.updatePlayer({
						guildId: player.guild,
						data: {
							encodedTrack: player.queue.current?.track,
							volume: player.volume,
							position: resumedPlayer.state.position,
							paused: player.paused,
							filters: {
								distortion: player.filters.distortion,
								equalizer: player.filters.equalizer,
								karaoke: player.filters.karaoke,
								rotation: player.filters.rotation,
								timescale: player.filters.timescale,
								vibrato: player.filters.vibrato,
								volume: player.filters.volume,
							},
						},
					});
					resumedCount++;
				}
				this.manager.emit("nodeResume", this, resumedCount);
				break;
			default:
				// Emit an error if the payload has an unknown operation code
				this.manager.emit("nodeError", this, new Error(`Unexpected op "${payload.op}" with data: ${payload.message}`));
				return;
		}
	}

	/**
	 * Event handler for player events.
	 * @param payload - The event payload.
	 */
	protected handleEvent(payload: PlayerEvent & PlayerEvents): void {
		// If the guild ID is missing, return
		if (!payload.guildId) return;

		// Get the player for the guild
		const player = this.manager.players.get(payload.guildId);
		if (!player) return;

		const track = player.queue.current;
		const type = payload.type;
		switch (type) {
			case "TrackStartEvent":
				// Handle the track start event
				this.trackStart(player, track as Track, payload);
				break;
			case "TrackEndEvent":
				// Handle the track end event
				if (player?.nowPlayingMessage && !player?.nowPlayingMessage?.deleted) {
					player.nowPlayingMessage.delete().catch(() => { });
				}

				player.save();
				void this.trackEnd(player, track as Track, payload);
				break;
			case "TrackStuckEvent":
				// Handle the track stuck event
				this.trackStuck(player, track as Track, payload);
				break;
			case "TrackExceptionEvent":
				// Handle the track exception event
				this.trackError(player, track, payload);
				break;
			case "WebSocketClosedEvent":
				// Handle the WebSocket closed event
				this.socketClosed(player, payload);
				break;
			default:
				// Emit an error if the event type is unknown
				const error = new Error(`Node#event unknown event '${type}'.`);
				this.manager.emit("nodeError", this, error);
				break;
		}
	}

	/**
	 * Handles the track start event.
	 * @param player - The player for the guild.
	 * @param track - The track that started.
	 * @param payload - The payload of the event.
	 */
	protected trackStart(player: Player, track: Track, payload: TrackStartEvent): void {
		player.playing = true;
		player.paused = false;
		this.manager.emit("trackStart", player, track, payload);
	}

	/**
	 * Handles the track end event.
	 * @param player - The player for the guild.
	 * @param track - The track that ended.
	 * @param payload - The payload of the event.
	 */
	protected async trackEnd(player: Player, track: Track, payload: TrackEndEvent): Promise<void> {
		if (player.state === "MOVING" || player.state === "RESUMING") return;
		if (this.advancingPlayers.has(player.guild)) return;

		const { reason } = payload;
		const emitQueueUpdate = () => this.manager.emit("queueUpdate", player);

		this.advancingPlayers.add(player.guild);

		try {
		if (["loadFailed", "cleanup"].includes(reason)) {
			player.queue.previous = player.queue.current;
			if (player.queue.previous) player.queue.history.push(player.queue.previous);
			player.queue.current = player.queue.shift();
			emitQueueUpdate();

			if (!player.queue.current) {
				await this.queueEnd(player, track, payload);
				return;
			}

			this.manager.emit("trackEnd", player, track, payload);
			if (this.manager.options.autoPlay) await this.playNext(player, track);
		} else if (reason === "replaced") {
			this.manager.emit("trackEnd", player, track, payload);
			player.queue.previous = player.queue.current;
			if (player.queue.previous) player.queue.history.push(player.queue.previous);
		} else if (track && (player.trackRepeat || player.queueRepeat)) {
			const { queue, trackRepeat, queueRepeat } = player;
			const { autoPlay } = this.manager.options;

			if (trackRepeat) {
				queue.unshift(queue.current);
			} else if (queueRepeat) {
				queue.add(queue.current);
			}

			queue.previous = queue.current;
			if (queue.previous) queue.history.push(queue.previous);
			queue.current = queue.shift();
			emitQueueUpdate();

			this.manager.emit("trackEnd", player, track, payload);

			if (payload.reason === "stopped" && !(queue.current = queue.shift())) {
				await this.queueEnd(player, track, payload);
				return;
			}

			if (autoPlay) await this.playNext(player, track);
		} else if (player.queue.length) {
			player.queue.previous = player.queue.current;
			if (player.queue.previous) player.queue.history.push(player.queue.previous);
			player.queue.current = player.queue.shift();
			emitQueueUpdate();

			this.manager.emit("trackEnd", player, track, payload);
			if (this.manager.options.autoPlay) await this.playNext(player, track);
		} else await this.queueEnd(player, track, payload);
		} finally {
			this.advancingPlayers.delete(player.guild);
		}
	}

	private async playNext(player: Player, track: Track | UnresolvedTrack): Promise<void> {
		try {
			await player.play();
		} catch (error) {
			this.manager.emit("trackError", player, track, error);
			if (player.queue.length) {
				player.queue.previous = player.queue.current;
				player.queue.current = player.queue.shift();
				this.manager.emit("queueUpdate", player);
				return this.playNext(player, player.queue.previous ?? track);
			}
			player.playing = false;
			player.paused = false;
		}
	}

	/**
	 * Handles the queue end event.
	 * @param player - The player for the guild.
	 * @param track - The last track in the queue.
	 * @param payload - The payload of the event.
	 */
	protected async queueEnd(player: Player, track: Track, payload: TrackEndEvent): Promise<void> {
		player.queue.current = null;
		player.playing = player.isAutoplay;
		this.manager.emit("queueUpdate", player);

		if (player.isAutoplay) {
			try {
				return await this.handleAutoplay(player, track);
			} catch (error) {
				player.playing = false;
				player.paused = false;
				this.manager.emit("trackError", player, track, error);
				this.manager.emit("queueEnd", player, track, payload);
				return;
			}
		}

		this.manager.emit("queueEnd", player, track, payload);
	}

	/**
	 * Handles the track stuck event.
	 * @param player - The player for the guild.
	 * @param track - The track that got stuck.
	 * @param payload - The payload of the event.
	 */
	protected trackStuck(player: Player, track: Track, payload: TrackStuckEvent): void {
		this.manager.emit("trackStuck", player, track, payload);
	}

	/**
	 * Handles the track exception event.
	 * @param player - The player for the guild.
	 * @param track - The track that caused the exception.
	 * @param payload - The payload of the event.
	 */
	protected trackError(player: Player, track: Track | UnresolvedTrack, payload: TrackExceptionEvent): void {
		this.manager.emit("trackError", player, track, payload);
	}

	/**
	 * Handles the WebSocket closed event.
	 * @param player - The player for the guild.
	 * @param payload - The payload of the event.
	 */
	protected socketClosed(player: Player, payload: WebSocketClosedEvent): void {
		this.manager.emit("socketClosed", player, payload);
	}

	/**
	 * Handles autoplay for a given player by searching for a mix of the previous track and adding it to the player's queue.
	 * If the mix search fails, a default mix will be used.
	 *
	 * @param {Player} player - The player to handle autoplay for.
	 * @return {Promise<void>} A promise that resolves when the autoplay is handled.
	 */
	private async handleAutoplay(player: Player, track: Track | UnresolvedTrack): Promise<void> {
		const base = "https://www.youtube.com/watch?v=H58vbez_m4E";
		const getMixUrl = (identifier: string) => `https://www.youtube.com/watch?v=${identifier}&list=RD${identifier}`;
		const findMix = async (): Promise<SearchResult> => {
			let mixUrl: string;
			let response: SearchResult;
			let base_response: SearchResult;

			const previousTrack = player.queue.previous || track;

			base_response = await player.search(
				{
					query: `${previousTrack.title} - ${previousTrack.author}`,
					source: "youtube",
				},
				previousTrack.requester
			);

			mixUrl = getMixUrl(previousTrack.sourceName! === "youtube" ? previousTrack.identifier! : base_response.tracks[0].identifier);

			response = await player.search(mixUrl, previousTrack.requester);

			if (response.loadType === "error" || response.loadType === "empty") {
				base_response = await player.search(base, previousTrack.requester);
				mixUrl = getMixUrl(base_response.tracks[0].identifier);
				response = await player.search(mixUrl, previousTrack.requester);
			}

			return response;
		};

		const response = await findMix();
		const tracks = (response.playlist?.tracks ?? response.tracks).filter((t) => t.uri !== track.uri);
		const replacement = tracks[Math.floor(Math.random() * tracks.length)];
		if (!replacement) throw new Error("Autoplay could not find a replacement track.");

		player.queue.add(replacement);
		this.manager.emit("queueUpdate", player);
		await player.play();
	}
}

/**
 * The options for a Node.
 */
export interface NodeOptions {
	/**
	 * The host of the Node.
	 */
	host: string;

	/**
	 * The port of the Node.
	 */
	port?: number;

	/**
	 * The password of the Node.
	 */
	password?: string;

	/**
	 * Whether to use SSL for the WebSocket connection.
	 */
	secure?: boolean;

	/**
	 * The identifier of the Node.
	 */
	identifier?: string;

	/**
	 * The number of times to retry connecting to the Node.
	 */
	retryAmount?: number;

	/**
	 * The delay between retrying connections to the Node.
	 */
	retryDelay?: number;

	/**
	 * The timeout for WebSocket requests.
	 */
	requestTimeout?: number;

	/**
	 * The number of times to retry failed REST requests.
	 */
	requestRetryAmount?: number;

	/**
	 * The delay between REST request retries.
	 */
	requestRetryDelay?: number;

	/**
	 * Whether to enable the search functionality.
	 */
	search?: boolean;

	/**
	 * Whether to enable the playback.
	 */
	playback?: boolean;

	/**
	 * The version of the Node.
	 */
	version?: "v4" | "v3";
}

/**
 * The statistics of a Node.
 */
export interface NodeStats {
	/**
	 * The number of players on the Node.
	 */
	players: number;

	/**
	 * The number of playing players on the Node.
	 */
	playingPlayers: number;

	/**
	 * The uptime of the Node.
	 */
	uptime: number;

	/**
	 * The memory statistics of the Node.
	 */
	memory: MemoryStats;

	/**
	 * The CPU statistics of the Node.
	 */
	cpu: CPUStats;

	/**
	 * The frame statistics of the Node.
	 */
	frameStats: FrameStats;
}

/**
 * The memory statistics of a Node.
 */
export interface MemoryStats {
	/**
	 * The free memory of the Node.
	 */
	free: number;

	/**
	 * The used memory of the Node.
	 */
	used: number;

	/**
	 * The allocated memory of the Node.
	 */
	allocated: number;

	/**
	 * The reservable memory of the Node.
	 */
	reservable: number;
}

/**
 * The CPU statistics of a Node.
 */
export interface CPUStats {
	/**
	 * The number of CPU cores of the Node.
	 */
	cores: number;

	/**
	 * The system load of the Node.
	 */
	systemLoad: number;

	/**
	 * The Lavalink load of the Node.
	 */
	lavalinkLoad: number;
}

/**
 * The frame statistics of a Node.
 */
export interface FrameStats {
	/**
	 * The number of sent frames.
	 */
	sent?: number;

	/**
	 * The number of null frames.
	 */
	nulled?: number;

	/**
	 * The deficit of frames.
	 */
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
