import * as spotify from "spotify-api.js"
import Config from "../Config.json"
import Messages from "../Messages.json"
import { Console, Sessions, SessionStates, YouTube } from "../Index"
import { throwErrorResponse } from "../utils/Error"
import Session from "../utils/Session"
import axios from "axios"

class Spotify {
    private Spotify: spotify.Client | undefined
    private suspended: boolean
    private suspendInfo: { reason: string, valid: boolean }

    constructor() {
        this.Spotify

        this.suspended = false
        this.suspendInfo = { reason: "", valid: false }
    }

    suspend(reason: string, valid: boolean) {
        this.suspended = true
        this.suspendInfo = { reason: reason, valid: valid }
        return { reason: reason, valid: valid }
    }

    unsuspend() {
        this.suspended = false
    }

    getSuspend() {
        return this.suspended ? this.suspendInfo : { reason: "", valid: false }
    }

    async createSession() {
        await spotify.Client.create({
            token: {
                clientID: Config.Spotify.clientId,
                clientSecret: Config.Spotify.clientSecret
            },
            refreshToken: true,
            onRefresh() {
                SessionStates.set("Spotify", true)
                Console.log(`Credentials updated`, `Spotify`, Config.Colors.Spotify, Config.Server.serverType === "green")
            }
        }).then((client) => {
            SessionStates.set("Spotify", true)
            this.Spotify = client
            Console.log(`Successfully logged in`, `Spotify`, Config.Colors.Spotify, Config.Server.serverType === "green")
        }).catch(e => {
            SessionStates.set("Spotify", false)
            Console.log(`Authentication error: ${e.stack}`, `Spotify`, Config.Colors.Spotify, Config.Server.serverType === "green")
        })
    }

    async getTrack(trackId: string, currentSessionKey: string) {
        try {
            const info = await this.Spotify?.tracks.get(trackId)

            const session = Sessions.get(currentSessionKey)

            if (info?.isLocal) {
                return {
                    error: Messages.Spotify.LOCAL_FILE
                }
            }

            if (info?.type === "episode" || info?.type === "show") {
                return {
                    error: Messages.Spotify.UNSUPPORTED_TYPE
                }
            }

            YouTube.findVideoFormats(`${info?.artists.map(a => a.name).join(", ")} - ${info?.name}`, {
                title: info?.name,
                author: info?.artists.map(a => a.name).join(", "),
                trackId: info?.id,
                imageUrl: info?.album?.images[0].url,
            }, session)

            return {
                response: {
                    imageUrl: info?.album?.images[0].url,
                    title: info?.name,
                    author: {
                        name: info?.artists.map(a => a.name).join(", ")
                    },
                    trackId: info?.id
                },
                key: "",
                platform: "SpotifyTrack"
            }

        } catch (e) {
            return {
                error: Messages.Spotify.UNAVAILABLE_TRACK
            }
        }
    }

    async downloadTrack(key: string) {
        async function getChunk(url: string, start: number, end: number, session: any) {
            try {
                const chunk = await axios.get(url, {
                    headers: {
                        Range: `bytes=${start}-${end}`,
                        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
                        "X-Client-Data": "CIu2yQEIorbJAQipncoBCOnmygEIlaHLAQid/swBCIWgzQEI9qbNAQjc/M0BCPOIzgEI547OAQjFnc4BCLGezgEIgaHOAQinos4BCOKlzgEI2qfOAQiaqM4BGNfrzQEYoZ3OAQ=="
                    },
                    responseType: "arraybuffer"
                })

                return chunk.data
            } catch (e) {
                if (e) {
                    throwErrorResponse(Messages.Spotify.DOWNLOAD_BROKE, session?.response)
                }
            }
        }

        try {
            const session = Sessions.get(key)
            const sessionInfo = session?.sessionInfo

            if (session) {
                axios.head(sessionInfo.formats.url).then(async head => {
                    const totalSize = parseInt(head.headers["content-length"], 10)
                    const chunkSize = 10 * 1024 * 1024; // 10MB
                    const chunks = [];

                    if (!sessionInfo.formats.url) {
                        if (session) {
                            throwErrorResponse(Messages.YouTube.STREAM_NOT_FOUND, session.response)
                        }
                        return
                    }

                    for (let start = 0; start < totalSize; start += chunkSize) {
                        const end = Math.min(start + chunkSize - 1, totalSize - 1);
                        chunks.push(getChunk(sessionInfo.formats.url, start, end, session));
                    }

                    const buffers = await Promise.all(chunks);
                    const buffer = Buffer.concat(buffers)

                    session?.response.send(buffer)
                })
            }
        } catch (e) {
            console.log(e)
            return {
                error: Messages.Spotify.DOWNLOAD_ERROR
            }
        }
    }
}

export default Spotify;