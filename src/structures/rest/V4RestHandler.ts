import { Node } from "../Node";
import axios, { AxiosError, AxiosRequestConfig } from "axios";

/**
 * This class handles all the HTTP requests to the Lavalink node.
 */
export class V4RestHandler {
	/**
	 * The Lavalink node that created this instance.
	 */
	private node: Node;

	/**
	 * The session id of the Lavalink node.
	 */
	private sessionId: string;

	/**
	 * The password for the Lavalink node.
	 */
	private readonly password: string;

	/**
	 * The base URL of the Lavalink node.
	 */
	private readonly url: string;

	/**
	 * Constructs a new Rest instance.
	 * @param node - The Lavalink node that created this instance.
	 */
	constructor(node: Node) {
		this.node = node;
		this.url = `http${node.options.secure ? "s" : ""}://${node.options.host}:${node.options.port}`;
		this.sessionId = node.sessionId;
		this.password = node.options.password;
	}

	/**
	 * Sets the session id of the Lavalink node.
	 * @param sessionId - The new session id.
	 * @returns The new session id.
	 */
	public setSessionId(sessionId: string): string {
		this.sessionId = sessionId;
		return this.sessionId;
	}

	/**
	 * Gets all the players of the Lavalink node.
	 * @returns The response of the Lavalink node.
	 */
	public async getAllPlayers(): Promise<unknown> {
		return await this.get(`/v4/sessions/${this.sessionId}/players`);
	}

	/**
	 * Updates a player of the Lavalink node.
	 * @param options - The options to update the player.
	 * @returns The response of the Lavalink node.
	 */
	public async updatePlayer(options: {
		guildId: string;
		data: {
			encodedTrack?: string | null;
			identifier?: string;
			startTime?: number;
			endTime?: number;
			volume?: number;
			position?: number;
			paused?: boolean;
			filters?: object;
			voice?: {
				token: string;
				sessionId: string;
				endpoint: string;
				channelId?: string | null;
			};
			noReplace?: boolean;
		};
	}): Promise<unknown> {
		const { noReplace, ...data } = options.data;
		return await this.patch(`/v4/sessions/${this.sessionId}/players/${options.guildId}?noReplace=${Boolean(noReplace)}`, data);
	}

	/**
	 * Destroys a player of the Lavalink node.
	 * @param guildId - The id of the guild to destroy the player of.
	 * @returns The response of the Lavalink node.
	 */
	public async destroyPlayer(guildId: string): Promise<unknown> {
		return await this.delete(`/v4/sessions/${this.sessionId}/players/${guildId}`);
	}

	public async getInfo(): Promise<unknown> {
		return await this.get(`/v4/info`);
	}

	public async getStats(): Promise<unknown> {
		return await this.get(`/v4/stats`);
	}

	public async getRoutePlannerStatus(): Promise<unknown> {
		return await this.get(`/v4/routeplanner/status`);
	}

	public async freeRoutePlannerAddress(address: string): Promise<void> {
		if (typeof address !== "string" || !address.trim()) throw new TypeError("address must be a non-empty string.");
		await this.post(`/v4/routeplanner/free/address`, { address: address.trim() });
	}

	public async freeAllRoutePlannerAddresses(): Promise<void> {
		await this.post(`/v4/routeplanner/free/all`);
	}

	public async loadLyrics(encodedTrack: string, lang?: string): Promise<unknown> {
		if (typeof encodedTrack !== "string" || !encodedTrack.trim()) throw new TypeError("encodedTrack must be a non-empty string.");
		const params = new URLSearchParams({ encodedTrack: encodedTrack.trim() });
		if (typeof lang === "string" && lang.trim()) params.set("lang", lang.trim());
		return await this.get(`/v4/loadlyrics?${params.toString()}`);
	}

	/**
	 * Makes a request to the Lavalink node.
	 * @param method - The method of the request.
	 * @param endpoint - The endpoint of the request.
	 * @param body - The body of the request.
	 * @returns The response of the Lavalink node.
	 */
	private async request(method: string, endpoint: string, body?: object | unknown): Promise<unknown> {
		const retryAmount = this.node.options.requestRetryAmount ?? 1;
		let lastError: unknown;

		for (let attempt = 0; attempt <= retryAmount; attempt++) {
			try {
				const response = await axios({
					method,
					data: body,
					cache: false,
					url: this.url + endpoint,
					timeout: this.node.options.requestTimeout ?? 10000,
					headers: {
						"Content-Type": "application/json",
						Authorization: this.password,
					},
				} as AxiosRequestConfig);

				return response.data;
			} catch (error) {
				lastError = error;
				if (attempt < retryAmount) await new Promise((resolve) => setTimeout(resolve, this.node.options.requestRetryDelay ?? 250));
			}
		}

		throw this.createRequestError(method, endpoint, lastError);
	}

	private createRequestError(method: string, endpoint: string, error: unknown): Error {
		if (axios.isAxiosError(error)) {
			const axiosError = error as AxiosError;
			const status = axiosError.response?.status;
			const message = status ? `Lavalink REST ${method} ${endpoint} failed with status ${status}.` : `Lavalink REST ${method} ${endpoint} failed: ${axiosError.message}`;
			return new Error(message);
		}

		return error instanceof Error ? error : new Error(`Lavalink REST ${method} ${endpoint} failed.`);
	}

	/**
	 * Makes a GET request to the Lavalink node.
	 * @param endpoint - The endpoint of the request.
	 * @returns The response of the Lavalink node.
	 */
	public async get(endpoint: string): Promise<unknown> {
		return await this.request("GET", endpoint);
	}

	/**
	 * Makes a PATCH request to the Lavalink node.
	 * @param endpoint - The endpoint of the request.
	 * @param body - The body of the request.
	 * @returns The response of the Lavalink node.
	 */
	public async patch(endpoint: string, body: unknown): Promise<unknown> {
		return await this.request("PATCH", endpoint, body);
	}

	/**
	 * Makes a POST request to the Lavalink node.
	 * @param endpoint - The endpoint of the request.
	 * @param body - The body of the request.
	 * @returns The response of the Lavalink node.
	 */
	public async post(endpoint: string, body?: unknown): Promise<unknown> {
		return await this.request("POST", endpoint, body);
	}

	/**
	 * Makes a DELETE request to the Lavalink node.
	 * @param endpoint - The endpoint of the request.
	 * @returns The response of the Lavalink node.
	 */
	public async delete(endpoint: string): Promise<unknown> {
		return await this.request("DELETE", endpoint);
	}
}
