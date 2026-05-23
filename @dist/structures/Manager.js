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
exports.Manager = exports.REQUIRED_PAYLOAD_KEYS = exports.REQUIRED_KEYS = void 0;
const Utils_1 = require("./Utils");
const collection_1 = require("@discordjs/collection");
const events_1 = require("events");
const __1 = require("..");
const Database_1 = require("../utils/Database");
const ManagerCheck_1 = __importDefault(require("../utils/ManagerCheck"));
exports.REQUIRED_KEYS = ["event", "guild_id", "op", "sessionId"];
exports.REQUIRED_PAYLOAD_KEYS = exports.REQUIRED_KEYS;
class Manager extends events_1.EventEmitter {
    get leastUsedNodes() {
        return this.nodes.filter((node) => node.connected && !node.unhealthy).sort((a, b) => a.stats.playingPlayers - b.stats.playingPlayers);
    }
    get leastLoadNodes() {
        return this.nodes
            .filter((node) => node.connected && !node.unhealthy)
            .sort((a, b) => {
            const aload = a.stats.cpu && a.stats.cpu.cores ? (a.stats.cpu.lavalinkLoad / a.stats.cpu.cores) * 100 : 0;
            const bload = b.stats.cpu && b.stats.cpu.cores ? (b.stats.cpu.lavalinkLoad / b.stats.cpu.cores) * 100 : 0;
            return aload - bload;
        });
    }
    get idealNodes() {
        return this.nodes
            .filter((node) => node.connected && !node.unhealthy)
            .sort((a, b) => {
            const aLoad = a.stats.cpu && a.stats.cpu.cores ? (a.stats.cpu.lavalinkLoad / a.stats.cpu.cores) * 100 : 0;
            const bLoad = b.stats.cpu && b.stats.cpu.cores ? (b.stats.cpu.lavalinkLoad / b.stats.cpu.cores) * 100 : 0;
            const aPenalty = a.stats.playingPlayers * 10 + a.penalty + aLoad;
            const bPenalty = b.stats.playingPlayers * 10 + b.penalty + bLoad;
            return aPenalty - bPenalty;
        });
    }
    constructor(options) {
        super();
        this.players = new collection_1.Collection();
        this.nodes = new collection_1.Collection();
        this.db = null;
        this.initiated = false;
        (0, ManagerCheck_1.default)(options);
        Utils_1.Structure.get("Player").init(this);
        Utils_1.Structure.get("Node").init(this);
        Utils_1.TrackUtils.init(this);
        if (options.trackPartial) {
            Utils_1.TrackUtils.setTrackPartial(options.trackPartial);
            delete options.trackPartial;
        }
        this.options = Object.assign({ plugins: [], nodes: [], autoPlay: true, clientName: `Kawalink/${__1.version} (https://github.com/x2super/kawalink)`, defaultSearchPlatform: "youtube music", autoMove: true, autoResume: true, shards: 0 }, options);
        if (this.options.plugins) {
            for (const [index, plugin] of this.options.plugins.entries()) {
                if (!(plugin instanceof Utils_1.Plugin))
                    throw new RangeError(`Plugin at index ${index} does not extend Plugin.`);
                plugin.load(this);
            }
        }
        if (this.options.nodes) {
            for (const nodeOptions of this.options.nodes)
                new (Utils_1.Structure.get("Node"))(nodeOptions);
        }
    }
    init(clientId) {
        var _a;
        if (this.initiated)
            return this;
        if (typeof clientId !== "undefined")
            this.options.clientId = clientId;
        if (typeof this.options.clientId !== "string")
            throw new Error('"clientId" set is not type of "string"');
        if (!this.options.clientId)
            throw new Error('"clientId" is not set. Pass it in Manager#init() or as a option in the constructor.');
        this.db = new Database_1.Database(this.options.clientId, ((_a = this.options.shards) !== null && _a !== void 0 ? _a : 0));
        for (const node of this.nodes.values()) {
            try {
                node.connect();
            }
            catch (err) {
                this.emit("nodeError", node, err);
            }
        }
        this.initiated = true;
        return this;
    }
    search(query, requester) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c, _d;
            const searchNodes = this.idealNodes.filter((node) => node.options.search);
            const node = searchNodes.size > 0 ? searchNodes.first() : this.idealNodes.first();
            if (!node)
                throw new Error("No available nodes.");
            const _query = typeof query === "string" ? { query } : query;
            const _source = (_b = Manager.DEFAULT_SOURCES[(_a = _query.source) !== null && _a !== void 0 ? _a : this.options.defaultSearchPlatform]) !== null && _b !== void 0 ? _b : _query.source;
            let search = _query.query;
            if (!/^https?:\/\//.test(search))
                search = `${_source}:${search}`;
            try {
                const res = (yield node.rest.get(`/${node.options.version}/loadtracks?identifier=${encodeURIComponent(search)}`));
                if (!res) {
                    throw new Error("Query not found.");
                }
                let searchData = [];
                let playlistData;
                switch (res.loadType) {
                    case "search":
                        searchData = Array.isArray(res.data) ? res.data : [];
                        break;
                    case "track":
                        searchData = [res.data];
                        break;
                    case "playlist":
                        playlistData = res.data;
                        searchData = playlistData.tracks;
                        break;
                }
                const tracks = searchData.map((track) => Utils_1.TrackUtils.build(track, requester));
                const playlist = res.loadType === "playlist"
                    ? {
                        name: playlistData.info.name,
                        tracks: playlistData.tracks.map((track) => Utils_1.TrackUtils.build(track, requester)),
                        duration: playlistData.tracks.reduce((acc, cur) => acc + (cur.info.length || 0), 0),
                        url: (_d = (_c = playlistData.pluginInfo) === null || _c === void 0 ? void 0 : _c.url) !== null && _d !== void 0 ? _d : null,
                    }
                    : null;
                return {
                    loadType: res.loadType,
                    tracks,
                    playlist,
                };
            }
            catch (err) {
                throw err instanceof Error ? err : new Error(String(err));
            }
        });
    }
    decodeTracks(tracks) {
        return __awaiter(this, void 0, void 0, function* () {
            const searchNodes = this.idealNodes.filter((node) => node.options.search);
            const node = searchNodes.size > 0 ? searchNodes.first() : this.idealNodes.first();
            if (!node)
                throw new Error("No available nodes.");
            const res = (yield node.rest.post(`/${node.options.version}/decodetracks`, tracks));
            if (!res)
                throw new Error("No data returned from query.");
            return res;
        });
    }
    decodeTrack(track) {
        return __awaiter(this, void 0, void 0, function* () {
            const res = yield this.decodeTracks([track]);
            return res[0];
        });
    }
    create(options) {
        if (this.players.has(options.guild))
            return this.players.get(options.guild);
        return new (Utils_1.Structure.get("Player"))(options);
    }
    get(guild) {
        return this.players.get(guild);
    }
    destroy(guild) {
        this.players.delete(guild);
    }
    createNode(options) {
        if (this.nodes.has(options.identifier || options.host)) {
            return this.nodes.get(options.identifier || options.host);
        }
        return new (Utils_1.Structure.get("Node"))(options);
    }
    destroyNode(identifier) {
        const node = this.nodes.get(identifier);
        if (!node)
            return;
        node.destroy();
    }
    updateVoiceState(data) {
        return __awaiter(this, void 0, void 0, function* () {
            if ("t" in data && !["VOICE_STATE_UPDATE", "VOICE_SERVER_UPDATE"].includes(data.t))
                return;
            const voiceState = "d" in data ? data.d : data;
            if (!voiceState || (!("token" in voiceState) && !("session_id" in voiceState)))
                return;
            const player = this.players.get(voiceState.guild_id);
            if (!player)
                return;
            if ("token" in voiceState) {
                player.voiceState.event = voiceState;
                yield this.sendVoiceUpdate(player);
            }
            else {
                if (voiceState.user_id !== this.options.clientId)
                    return;
                if (voiceState.channel_id) {
                    if (player.voiceChannel !== voiceState.channel_id)
                        this.emit("playerMove", player, player.voiceChannel, voiceState.channel_id);
                    player.voiceState.sessionId = voiceState.session_id;
                    player.voiceChannel = voiceState.channel_id;
                    yield this.sendVoiceUpdate(player);
                }
                else {
                    this.emit("playerDisconnect", player, player.voiceChannel);
                    player.voiceChannel = null;
                    player.voiceState = Object.assign({});
                    player.destroy();
                }
            }
        });
    }
    sendVoiceUpdate(player) {
        return __awaiter(this, void 0, void 0, function* () {
            const event = player.voiceState.event;
            const sessionId = player.voiceState.sessionId;
            if (!(event === null || event === void 0 ? void 0 : event.token) || !event.endpoint || !sessionId || !player.voiceChannel)
                return;
            yield player.node.rest.updatePlayer({
                guildId: player.guild,
                data: {
                    voice: {
                        token: event.token,
                        endpoint: event.endpoint,
                        sessionId,
                        channelId: player.voiceChannel,
                    },
                },
            });
        });
    }
}
exports.Manager = Manager;
Manager.DEFAULT_SOURCES = {
    "youtube music": "ytmsearch",
    youtube: "ytsearch",
    soundcloud: "scsearch",
    deezer: "dzsearch",
    spotify: "spotify"
};
//# sourceMappingURL=Manager.js.map