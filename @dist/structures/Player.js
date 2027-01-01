"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Player = void 0;
const Filters_1 = require("./Filters");
const Utils_1 = require("./Utils");
const PlayerCheck_1 = __importDefault(require("../utils/PlayerCheck"));
class Player {
    set(key, value) {
        this.data[key] = value;
    }
    get(key) {
        return this.data[key];
    }
    static init(manager) {
        this._manager = manager;
    }
    constructor(options) {
        var _a, _b;
        this.options = options;
        this.queue = new (Utils_1.Structure.get("Queue"))();
        this.trackRepeat = false;
        this.queueRepeat = false;
        this.dynamicRepeat = false;
        this.position = 0;
        this.playing = false;
        this.paused = false;
        this.isAutoplay = false;
        this.voiceChannel = null;
        this.textChannel = null;
        this.state = "DISCONNECTED";
        this.bands = new Array(15).fill(0.0);
        this.data = {};
        if (!this.manager)
            this.manager = Utils_1.Structure.get("Player")._manager;
        if (!this.manager)
            throw new RangeError("Manager has not been initiated.");
        if (this.manager.players.has(options.guild))
            return this.manager.players.get(options.guild);
        (0, PlayerCheck_1.default)(options);
        this.guild = options.guild;
        this.data = (_a = options.data) !== null && _a !== void 0 ? _a : {};
        this.voiceState = Object.assign({
            op: "voiceUpdate",
            guild_id: options.guild,
        });
        if (options.voiceChannel)
            this.voiceChannel = options.voiceChannel;
        if (options.textChannel)
            this.textChannel = options.textChannel;
        const node = this.manager.nodes.get(options.node);
        this.node = node || this.manager.leastLoadNodes.filter((node) => node.options.playback).first();
        if (!this.node)
            throw new RangeError("No available nodes.");
        this.manager.players.set(options.guild, this);
        this.manager.emit("playerCreate", this);
        this.volume = (_b = options.volume) !== null && _b !== void 0 ? _b : 80;
        this.filters = new Filters_1.Filters(this);
    }
    search(query, requester) {
        return this.manager.search(query, requester);
    }
    getLyrics(lang) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.queue.current)
                throw new RangeError("No track is currently playing.");
            return this.node.loadLyrics(this.queue.current, lang);
        });
    }
    connect() {
        if (!this.voiceChannel)
            throw new RangeError("No voice channel has been set.");
        this.state = "CONNECTING";
        this.manager.options.send(this.guild, {
            op: 4,
            d: {
                guild_id: this.guild,
                channel_id: this.voiceChannel,
                self_mute: this.options.selfMute || false,
                self_deaf: this.options.selfDeafen || false,
            },
        });
        this.state = "CONNECTED";
        return this;
    }
    disconnect() {
        if (this.voiceChannel === null)
            return this;
        this.state = "DISCONNECTING";
        this.manager.options.send(this.guild, {
            op: 4,
            d: {
                guild_id: this.guild,
                channel_id: null,
                self_mute: false,
                self_deaf: false,
            },
        });
        this.voiceChannel = null;
        this.state = "DISCONNECTED";
        return this;
    }
    destroy(disconnect = true) {
        var _a;
        this.state = "DESTROYING";
        if (disconnect)
            this.disconnect();
        if (this.dynamicLoopInterval)
            clearInterval(this.dynamicLoopInterval);
        this.node.rest.destroyPlayer(this.guild);
        this.manager.emit("playerDestroy", this);
        this.manager.players.delete(this.guild);
        (_a = this.manager.db) === null || _a === void 0 ? void 0 : _a.delete(`players.${this.guild}`);
    }
    setVoiceChannel(channel) {
        if (typeof channel !== "string")
            throw new TypeError("Channel must be a non-empty string.");
        this.voiceChannel = channel;
        this.connect();
        return this;
    }
    changeVoiceState(data) {
        var _a, _b, _c, _d, _e;
        if (data.voiceChannel && this.voiceChannel === data.voiceChannel)
            throw new RangeError("New channel can't be equal to the old channel.");
        const voiceChannel = (_a = data.voiceChannel) !== null && _a !== void 0 ? _a : this.voiceChannel;
        if (!voiceChannel)
            throw new RangeError("No voice channel has been set.");
        const selfMute = (_c = (_b = data.selfMute) !== null && _b !== void 0 ? _b : this.options.selfMute) !== null && _c !== void 0 ? _c : false;
        const selfDeafen = (_e = (_d = data.selfDeafen) !== null && _d !== void 0 ? _d : this.options.selfDeafen) !== null && _e !== void 0 ? _e : false;
        this.manager.options.send(this.guild, {
            op: 4,
            d: {
                guild_id: this.guild,
                channel_id: voiceChannel,
                self_mute: selfMute,
                self_deaf: selfDeafen,
            },
        });
        this.voiceChannel = voiceChannel;
        this.options.voiceChannel = voiceChannel;
        this.options.selfMute = selfMute;
        this.options.selfDeafen = selfDeafen;
        this.state = "CONNECTED";
        return this;
    }
    setTextChannel(channel) {
        if (typeof channel !== "string")
            throw new TypeError("Channel must be a non-empty string.");
        this.textChannel = channel;
        return this;
    }
    moveNode(node) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c, _d, _e, _f;
            node = node !== null && node !== void 0 ? node : (_a = this.manager.idealNodes.filter((node) => node.options.playback && node.options.identifier !== this.node.options.identifier).first()) === null || _a === void 0 ? void 0 : _a.options.identifier;
            if (!node || !this.manager.nodes.has(node)) {
                if (!this.node.connected)
                    this.playing = false;
                throw new RangeError("No nodes available.");
            }
            if (this.node.options.identifier === node)
                return this;
            const currentNode = this.node;
            const destinationNode = this.manager.nodes.get(node);
            if (!destinationNode)
                throw new RangeError("No nodes available.");
            const voiceEvent = (_b = this.voiceState) === null || _b === void 0 ? void 0 : _b.event;
            const sessionId = (_c = this.voiceState) === null || _c === void 0 ? void 0 : _c.sessionId;
            if (!(voiceEvent === null || voiceEvent === void 0 ? void 0 : voiceEvent.token) || !voiceEvent.endpoint || !sessionId || !this.voiceChannel) {
                if (!currentNode.connected)
                    this.playing = false;
                throw new RangeError("Voice state is not ready.");
            }
            let position = this.position;
            if (currentNode.connected) {
                try {
                    const fetchedPlayer = yield currentNode.rest.get(`/${currentNode.options.version}/sessions/${currentNode.sessionId}/players/${this.guild}`);
                    position = (_e = (_d = fetchedPlayer === null || fetchedPlayer === void 0 ? void 0 : fetchedPlayer.state) === null || _d === void 0 ? void 0 : _d.position) !== null && _e !== void 0 ? _e : this.position;
                }
                catch (_g) {
                    position = this.position;
                }
            }
            this.state = "MOVING";
            try {
                yield destinationNode.rest.updatePlayer({
                    guildId: this.guild,
                    data: {
                        encodedTrack: (_f = this.queue.current) === null || _f === void 0 ? void 0 : _f.track,
                        position: position,
                        volume: this.volume,
                        paused: this.paused,
                        filters: {
                            channelMix: this.filters.channelMix,
                            distortion: this.filters.distortion,
                            equalizer: this.filters.equalizer,
                            karaoke: this.filters.karaoke,
                            lowPass: this.filters.lowPass,
                            rotation: this.filters.rotation,
                            timescale: this.filters.timescale,
                            tremolo: this.filters.tremolo,
                            vibrato: this.filters.vibrato,
                            volume: this.filters.volume,
                        },
                        voice: {
                            token: voiceEvent.token,
                            endpoint: voiceEvent.endpoint,
                            sessionId: sessionId,
                            channelId: this.voiceChannel,
                        },
                    },
                });
            }
            catch (error) {
                this.state = currentNode.connected ? "CONNECTED" : "DISCONNECTED";
                if (!currentNode.connected)
                    this.playing = false;
                throw error;
            }
            this.node = destinationNode;
            setTimeout(() => (this.state = "CONNECTED"), 5000);
            if (currentNode.connected) {
                try {
                    yield currentNode.rest.destroyPlayer(this.guild);
                }
                catch (error) {
                    this.manager.emit("nodeError", currentNode, error instanceof Error ? error : new Error("Failed to destroy player on the previous node."));
                }
            }
            return this;
        });
    }
    setNowPlayingMessage(message) {
        if (!message) {
            throw new TypeError("You must provide the message of the now playing message.");
        }
        return (this.nowPlayingMessage = message);
    }
    play(optionsOrTrack, playOptions) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const hasTrack = typeof optionsOrTrack !== "undefined" && Utils_1.TrackUtils.validate(optionsOrTrack);
            if (hasTrack) {
                if (this.queue.current)
                    this.queue.previous = this.queue.current;
                this.queue.current = optionsOrTrack;
            }
            if (!this.queue.current)
                throw new RangeError("No current track.");
            const finalOptions = playOptions !== null && playOptions !== void 0 ? playOptions : (!hasTrack && optionsOrTrack && typeof optionsOrTrack === "object" ? optionsOrTrack : {});
            if (Utils_1.TrackUtils.isUnresolvedTrack(this.queue.current)) {
                try {
                    this.queue.current = yield Utils_1.TrackUtils.getClosestTrack(this.queue.current);
                }
                catch (error) {
                    this.manager.emit("trackError", this, this.queue.current, error);
                    const next = this.queue.shift();
                    if (next)
                        return this.play(next);
                    return;
                }
            }
            yield this.node.rest.updatePlayer({
                guildId: this.guild,
                data: Object.assign({ encodedTrack: (_a = this.queue.current) === null || _a === void 0 ? void 0 : _a.track, volume: this.volume }, finalOptions),
            });
            Object.assign(this, { position: 0, playing: true, paused: false });
            this.save();
        });
    }
    enqueue(track, offset) {
        this.queue.add(track, offset);
        this.manager.emit("queueUpdate", this);
        this.save();
        return this;
    }
    setVolume(volume) {
        if (isNaN(volume))
            throw new TypeError("Volume must be a number.");
        volume = Math.max(0, Math.min(Number(volume), 1000));
        this.node.rest.updatePlayer({
            guildId: this.options.guild,
            data: {
                volume,
            },
        });
        this.volume = volume;
        this.manager.emit("playerVolumeChange", this, volume);
        this.save();
        return this;
    }
    setAutoplay(state) {
        if (typeof state !== "boolean") {
            throw new TypeError('state must be a "true" or "false".');
        }
        this.isAutoplay = state;
        return this;
    }
    setTrackRepeat(repeat) {
        if (typeof repeat !== "boolean")
            throw new TypeError('Repeat can only be "true" or "false".');
        if (repeat) {
            this.trackRepeat = true;
            this.queueRepeat = false;
            this.dynamicRepeat = false;
        }
        else {
            this.trackRepeat = false;
            this.queueRepeat = false;
            this.dynamicRepeat = false;
        }
        return this;
    }
    setQueueRepeat(repeat) {
        if (typeof repeat !== "boolean")
            throw new TypeError('Repeat can only be "true" or "false".');
        if (repeat) {
            this.trackRepeat = false;
            this.queueRepeat = true;
            this.dynamicRepeat = false;
        }
        else {
            this.trackRepeat = false;
            this.queueRepeat = false;
            this.dynamicRepeat = false;
        }
        return this;
    }
    setDynamicRepeat(repeat, ms) {
        if (typeof repeat !== "boolean") {
            throw new TypeError('Repeat can only be "true" or "false".');
        }
        if (this.queue.size <= 1) {
            throw new RangeError("The queue size must be greater than 1.");
        }
        if (repeat) {
            if (this.dynamicLoopInterval)
                clearInterval(this.dynamicLoopInterval);
            this.trackRepeat = false;
            this.queueRepeat = false;
            this.dynamicRepeat = true;
            this.dynamicLoopInterval = setInterval(() => {
                if (!this.dynamicRepeat)
                    return;
                this.queue.shuffle();
                this.manager.emit("queueUpdate", this);
            }, ms);
        }
        else {
            if (this.dynamicLoopInterval)
                clearInterval(this.dynamicLoopInterval);
            this.trackRepeat = false;
            this.queueRepeat = false;
            this.dynamicRepeat = false;
        }
        return this;
    }
    restart() {
        var _a, _b;
        if (!((_a = this.queue.current) === null || _a === void 0 ? void 0 : _a.track)) {
            if (this.queue.length)
                this.play();
            return;
        }
        this.node.rest.updatePlayer({
            guildId: this.guild,
            data: {
                position: 0,
                encodedTrack: (_b = this.queue.current) === null || _b === void 0 ? void 0 : _b.track,
            },
        });
    }
    stop(amount) {
        if (typeof amount === "number" && amount > 1) {
            if (amount > this.queue.length)
                throw new RangeError("Cannot skip more than the queue length.");
            this.queue.splice(0, amount - 1);
        }
        this.node.rest.updatePlayer({
            guildId: this.guild,
            data: {
                encodedTrack: null,
            },
        });
        this.playing = false;
        this.paused = false;
        return this;
    }
    skip(amount = 1) {
        if (!Number.isInteger(amount) || amount < 1)
            throw new RangeError("Amount must be a positive integer.");
        return this.stop(amount);
    }
    skipTo(index) {
        const next = this.queue.skipTo(index);
        this.manager.emit("queueUpdate", this);
        this.play(next);
        return this;
    }
    moveQueue(from, to) {
        this.queue.move(from, to);
        this.manager.emit("queueUpdate", this);
        this.save();
        return this;
    }
    removeDuplicates() {
        const removed = this.queue.removeDuplicates();
        if (removed > 0) {
            this.manager.emit("queueUpdate", this);
            this.save();
        }
        return removed;
    }
    pause(pause) {
        if (typeof pause !== "boolean")
            throw new RangeError('Pause can only be "true" or "false".');
        if (this.paused === pause || !this.queue.totalSize)
            return this;
        this.playing = !pause;
        this.paused = pause;
        this.node.rest.updatePlayer({
            guildId: this.guild,
            data: {
                paused: pause,
            },
        });
        this.manager.emit("playerPause", this, pause);
        this.save();
        return this;
    }
    previous() {
        if (!this.queue.previous)
            throw new RangeError("No previous track.");
        this.queue.unshift(this.queue.previous);
        this.stop();
        return this;
    }
    seek(position) {
        if (!this.queue.current)
            return this;
        position = Number(position);
        if (isNaN(position)) {
            throw new RangeError("Position must be a number.");
        }
        if (position < 0 || position > this.queue.current.duration)
            position = Math.max(Math.min(position, this.queue.current.duration), 0);
        this.position = position;
        this.node.rest.updatePlayer({
            guildId: this.guild,
            data: {
                position: position,
            },
        });
        return this;
    }
    save() {
        if (!this.manager.options.autoResume || !this.manager.db)
            return;
        this.manager.db.set(`players.${this.guild}`, {
            guild: this.guild,
            voiceChannel: this.voiceChannel,
            textChannel: this.textChannel,
            volume: this.volume,
            data: this.data,
            selfDeafen: this.options.selfDeafen,
            selfMute: this.options.selfMute,
            isAutoplay: this.isAutoplay,
            current: this.queue.current ? this.queue.current.track : null,
            queue: this.queue.map((track) => track.track),
            position: this.position,
        });
    }
}
exports.Player = Player;
//# sourceMappingURL=Player.js.map