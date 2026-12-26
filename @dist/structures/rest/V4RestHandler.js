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
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.V4RestHandler = void 0;
const axios_1 = __importDefault(require("axios"));
class V4RestHandler {
    constructor(node) {
        this.node = node;
        this.url = `http${node.options.secure ? "s" : ""}://${node.options.host}:${node.options.port}`;
        this.sessionId = node.sessionId;
        this.password = node.options.password;
    }
    setSessionId(sessionId) {
        this.sessionId = sessionId;
        return this.sessionId;
    }
    getAllPlayers() {
        return __awaiter(this, void 0, void 0, function* () {
            return yield this.get(`/v4/sessions/${this.sessionId}/players`);
        });
    }
    updatePlayer(options) {
        return __awaiter(this, void 0, void 0, function* () {
            const _a = options.data, { noReplace } = _a, data = __rest(_a, ["noReplace"]);
            return yield this.patch(`/v4/sessions/${this.sessionId}/players/${options.guildId}?noReplace=${Boolean(noReplace)}`, data);
        });
    }
    destroyPlayer(guildId) {
        return __awaiter(this, void 0, void 0, function* () {
            return yield this.delete(`/v4/sessions/${this.sessionId}/players/${guildId}`);
        });
    }
    getInfo() {
        return __awaiter(this, void 0, void 0, function* () {
            return yield this.get(`/v4/info`);
        });
    }
    getStats() {
        return __awaiter(this, void 0, void 0, function* () {
            return yield this.get(`/v4/stats`);
        });
    }
    getRoutePlannerStatus() {
        return __awaiter(this, void 0, void 0, function* () {
            return yield this.get(`/v4/routeplanner/status`);
        });
    }
    freeRoutePlannerAddress(address) {
        return __awaiter(this, void 0, void 0, function* () {
            if (typeof address !== "string" || !address.trim())
                throw new TypeError("address must be a non-empty string.");
            yield this.post(`/v4/routeplanner/free/address`, { address: address.trim() });
        });
    }
    freeAllRoutePlannerAddresses() {
        return __awaiter(this, void 0, void 0, function* () {
            yield this.post(`/v4/routeplanner/free/all`);
        });
    }
    loadLyrics(encodedTrack, lang) {
        return __awaiter(this, void 0, void 0, function* () {
            if (typeof encodedTrack !== "string" || !encodedTrack.trim())
                throw new TypeError("encodedTrack must be a non-empty string.");
            const params = new URLSearchParams({ encodedTrack: encodedTrack.trim() });
            if (typeof lang === "string" && lang.trim())
                params.set("lang", lang.trim());
            return yield this.get(`/v4/loadlyrics?${params.toString()}`);
        });
    }
    request(method, endpoint, body) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            const retryAmount = (_a = this.node.options.requestRetryAmount) !== null && _a !== void 0 ? _a : 1;
            let lastError;
            for (let attempt = 0; attempt <= retryAmount; attempt++) {
                try {
                    const response = yield (0, axios_1.default)({
                        method,
                        data: body,
                        cache: false,
                        url: this.url + endpoint,
                        timeout: (_b = this.node.options.requestTimeout) !== null && _b !== void 0 ? _b : 10000,
                        headers: {
                            "Content-Type": "application/json",
                            Authorization: this.password,
                        },
                    });
                    return response.data;
                }
                catch (error) {
                    lastError = error;
                    if (attempt < retryAmount)
                        yield new Promise((resolve) => { var _a; return setTimeout(resolve, (_a = this.node.options.requestRetryDelay) !== null && _a !== void 0 ? _a : 250); });
                }
            }
            throw this.createRequestError(method, endpoint, lastError);
        });
    }
    createRequestError(method, endpoint, error) {
        var _a;
        if (axios_1.default.isAxiosError(error)) {
            const axiosError = error;
            const status = (_a = axiosError.response) === null || _a === void 0 ? void 0 : _a.status;
            const message = status ? `Lavalink REST ${method} ${endpoint} failed with status ${status}.` : `Lavalink REST ${method} ${endpoint} failed: ${axiosError.message}`;
            return new Error(message);
        }
        return error instanceof Error ? error : new Error(`Lavalink REST ${method} ${endpoint} failed.`);
    }
    get(endpoint) {
        return __awaiter(this, void 0, void 0, function* () {
            return yield this.request("GET", endpoint);
        });
    }
    patch(endpoint, body) {
        return __awaiter(this, void 0, void 0, function* () {
            return yield this.request("PATCH", endpoint, body);
        });
    }
    post(endpoint, body) {
        return __awaiter(this, void 0, void 0, function* () {
            return yield this.request("POST", endpoint, body);
        });
    }
    delete(endpoint) {
        return __awaiter(this, void 0, void 0, function* () {
            return yield this.request("DELETE", endpoint);
        });
    }
}
exports.V4RestHandler = V4RestHandler;
//# sourceMappingURL=V4RestHandler.js.map