import { ClientType, Innertube, UniversalCache } from "youtubei.js"
import { Console, Sessions, SessionStates } from "../Index"
import Config from "../Config.json"
import Messages from "../Messages.json"
import axios from "axios"
import { throwErrorResponse } from "../utils/Error"

class YouTubeMusic {
    private YouTube: Innertube | undefined
    private suspended: boolean
    private suspendInfo: { reason: string, valid: boolean }

    constructor() {
        this.YouTube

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
        this.YouTube = await Innertube.create({ cache: new UniversalCache(true) })

        this.YouTube.session.on("auth-pending", ({ verification_url, user_code }) => {
            SessionStates.set("YouTubeMusic", false)
            Console.log(`Visit ${Console.wrapText(Config.Colors.YouTube, verification_url)} and use code ${Console.wrapText(Config.Colors.YouTube, user_code)}`, `YouTubeMusic`, Config.Colors.YouTube, Config.Server.serverType === "green")
        })

        this.YouTube.session.on("auth-error", (err) => {
            SessionStates.set("YouTubeMusic", false)
            Console.log(`Authentication error: ${Console.wrapText(Config.Colors.YouTube, `${err}`)}`, `YouTubeMusic`, Config.Colors.YouTube, Config.Server.serverType === "green")
        })

        this.YouTube.session.on("auth", async ({ credentials }) => {
            if (!credentials.access_token || !credentials.refresh_token) {
                SessionStates.set("YouTubeMusic", false)
                Console.log(`Error: ${Console.wrapText(Config.Colors.YouTube, `No access token or refresh token received from the server`)}`, `YouTubeMusic`, Config.Colors.YouTube, Config.Server.serverType === "green")
                return
            }

            SessionStates.set("YouTubeMusic", true)
            Console.log(`Successfully authenticated`, `YouTubeMusic`, Config.Colors.YouTube, Config.Server.serverType === "green")

            await this.YouTube?.session.oauth.cacheCredentials().catch(e => {
                if (e) {
                    Console.log(`Couldn't cache credentials: ${e}`, `YouTube`, Config.Colors.YouTube, Config.Server.serverType === "green")
                }
            })
        })

        this.YouTube.session.on("update-credentials", async () => {
            await this.YouTube?.session.oauth.cacheCredentials().catch(e => {
                if (e) {
                    SessionStates.set("YouTubeMusic", false)
                    Console.log(`Couldn't cache credentials: ${e}`, `YouTubeMusic`, Config.Colors.YouTube, Config.Server.serverType === "green")
                }
            })
            SessionStates.set("YouTubeMusic", true)
            Console.log(`Credentials updated`, `YouTubeMusic`, Config.Colors.YouTube, Config.Server.serverType === "green")
        })

        await this.YouTube?.session.signIn().then(() => {
            SessionStates.set("YouTubeMusic", true)
            Console.log(`Successfully logged in`, `YouTubeMusic`, Config.Colors.YouTube, Config.Server.serverType === "green")
        }).catch(e => {
            if (e) {
                SessionStates.set("YouTubeMusic", false)
                Console.log(`Sign In error: ${e}`, `YouTubeMusic`, Config.Colors.YouTube, Config.Server.serverType === "green")
            }
        })
    }

    async getUser() {
        const info = await this.YouTube?.account.getInfo()
        return {
            logged: info === undefined
        }
    }

    async getVideo(videoId: string, currentSessionKey: string) {
        try {
            const info = await this.YouTube?.getInfo(videoId, ClientType.ANDROID_MUSIC)

            const session = Sessions.get(currentSessionKey)

            if (info?.basic_info.is_live) {
                return {
                    error: Messages.YouTube.LIVE_STREAMS_UNSUPPORTED
                }
            }

            if (info?.basic_info.is_private) {
                return {
                    error: Messages.YouTube.PRIVATE_VIDEO
                }
            }

            if (info?.basic_info.is_upcoming) {
                return {
                    error: Messages.YouTube.LIVE_STREAMS_UNSUPPORTED
                }
            }

            const formats = info?.streaming_data?.adaptive_formats

            session?.setSessionInfo({
                title: info?.basic_info.title?.trim(),
                author: info?.basic_info.author?.replace(" - Topic", "").trim(),
                videoId: info?.basic_info.id,
                imageUrl: info?.basic_info.thumbnail ? info?.basic_info.thumbnail[0].url : "",
                formats: formats?.filter(format => format.has_audio).map((format) => ({
                    mimeType: "mp3",
                    audio: format.has_audio,
                    audioBitrate: format.has_audio ? Math.floor(format.bitrate / 1024) : "N/A",
                    url: format.decipher(this.YouTube?.session.player)
                }))
            })

            interface Format {
                label: string,
                container: string,
                audio: boolean,
                video: boolean,
                audioBitrate: string | number,
            }

            const availableFormats: Format[] = []

            formats?.forEach(format => {
                if (format.has_audio) {
                    availableFormats.push({
                        container: format.mime_type.includes("audio") ? 'mp3' : format.mime_type.replace("video/", "").split(";")[0],
                        audio: format.has_audio,
                        video: false,
                        label: "unknown",
                        audioBitrate: format.has_audio ? Math.floor(format.bitrate / 1024) : "N/A",
                    })
                }
            })

            let authorLength = info?.basic_info.author?.length || 0
            let titleLength = info?.basic_info.title?.length || 0

            let lyrics = await this.YouTube?.music.getLyrics(videoId).catch(e => {
                if (e) return
            })

            return {
                response: {
                    imageUrl: info?.basic_info.thumbnail ? info?.basic_info.thumbnail[0].url : "",
                    title: titleLength > 100 ? info?.basic_info.title?.trim().substring(0, 100) + "..." : info?.basic_info.title?.trim(),
                    author: {
                        name: authorLength > 100 ? info?.basic_info.author?.replace(" - Topic", "").trim().substring(0, 100) + "..." : info?.basic_info.author?.replace(" - Topic", "").trim(),
                    },
                    viewCount: info?.basic_info.view_count,
                    videoId: info?.basic_info.id,
                    qualities: availableFormats,
                    lyrics: lyrics?.description.text?.replace("\r", "\u200b").split("\n") || "N/A"
                },
                key: "",
                platform: "YouTubeMusicVideo"
            }
        } catch (e) {
            console.log(e)
            return {
                error: Messages.YouTube.UNAVAILABLE_VIDEO
            }
        }
    }

    async getVideoPremium(videoId: string, currentSessionKey: string) {
        try {
            const info = await this.YouTube?.getInfo(videoId, ClientType.WEB)

            const session = Sessions.get(currentSessionKey)

            if (info?.basic_info.is_live) {
                return {
                    error: Messages.YouTube.LIVE_STREAMS_UNSUPPORTED
                }
            }

            if (info?.basic_info.is_private) {
                return {
                    error: Messages.YouTube.PRIVATE_VIDEO
                }
            }

            if (info?.basic_info.is_upcoming) {
                return {
                    error: Messages.YouTube.LIVE_STREAMS_UNSUPPORTED
                }
            }

            const formats = info?.streaming_data?.adaptive_formats

            session?.setSessionInfo({
                title: info?.basic_info.title?.trim(),
                author: {
                    name: info?.basic_info.author?.replace(" - Topic", "").trim(),
                    channelId: info?.basic_info.channel_id
                },
                videoId: info?.basic_info.id,
                imageUrl: info?.basic_info.thumbnail ? info?.basic_info.thumbnail[0].url : "",
                formats: formats?.filter(format => format.has_audio).map((format) => ({
                    mimeType: "mp3",
                    audio: format.has_audio,
                    audioBitrate: format.has_audio ? Math.floor(format.bitrate / 1024) : "N/A",
                    url: format.decipher(this.YouTube?.session.player)
                })),
                viewCount: info?.basic_info.view_count,
                tags: info?.basic_info.tags,
                isPrivate: info?.basic_info.is_private,
            })

            interface Format {
                label: string,
                container: string,
                audio: boolean,
                video: boolean,
                audioBitrate: string | number,
            }

            const availableFormats: Format[] = []

            formats?.forEach(format => {
                if (format.has_audio) {
                    availableFormats.push({
                        container: format.mime_type.includes("audio") ? 'mp3' : format.mime_type.replace("video/", "").split(";")[0],
                        audio: format.has_audio,
                        video: false,
                        label: "unknown",
                        audioBitrate: format.has_audio ? Math.floor(format.bitrate / 1024) : "N/A",
                    })
                }
            })

            let lyrics = await this.YouTube?.music.getLyrics(videoId).catch(e => {
                if (e) return
            })

            const currentVideoFormats = formats?.map((format) => ({
                mimeType: format.mime_type,
                label: format.quality_label,
                audio: format.has_audio,
                video: format.has_video,
                audioBitrate: format.has_audio ? Math.floor(format.bitrate / 1024) : Math.floor(format.bitrate / 1024),
                url: format.decipher(this.YouTube?.session.player)
            }))

            return {
                response: {
                    title: info?.basic_info.title?.trim(),
                    author: {
                        name: info?.basic_info.author?.replace(" - Topic", "").trim(),
                        channelId: info?.basic_info.channel_id,
                        thumbnail: info?.secondary_info?.owner?.author.best_thumbnail?.url,
                        subscribers: info?.secondary_info?.owner?.subscriber_count.text
                    },
                    videoId: info?.basic_info.id,
                    qualities: availableFormats.length === 0 ? { error: Messages.YouTube.PAID_CONTENT } : availableFormats,
                    viewCount: info?.basic_info.view_count,
                    imageUrl: info?.basic_info.thumbnail ? info?.basic_info.thumbnail[0].url : "",
                    description: info?.basic_info.short_description?.split("\n"),
                    lyrics: lyrics?.description.text?.replace("\r", "\u200b").split("\n") || "N/A",
                    videoEmbed: info?.basic_info.embed?.iframe_url,
                    urls: {
                        video: currentVideoFormats?.filter(f => f.label === "480p" || f.label === "360p" || f.label === "240p" || f.label === "144p" && f.video)[0].url,
                        audio: currentVideoFormats?.filter(f => f.audio)[0].url
                    }
                },
                key: "",
                platform: "YouTubeMusicPremiumVideo"
            }
        } catch (e) {
            console.log(e)
            return {
                error: Messages.YouTube.UNAVAILABLE_VIDEO
            }
        }
    }

    async downloadVideo(data: any, currentSessionKey: string, video_session: boolean) {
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
                    throwErrorResponse(Messages.YouTube.DOWNLOAD_BROKE, session?.response)
                }
            }
        }

        try {
            const session = Sessions.get(currentSessionKey)
            const sessionInfo = session?.sessionInfo

            if (video_session) {
                let videoFormats = sessionInfo.formats.map((format: any) => (
                    {
                        label: format.label,
                        video: format.video,
                        mimeType: format.mimeType.split(";")[0].replace("video/", ""),
                        url: format.url
                    }
                ))
                let videoUrl = videoFormats.filter((format: any) => format.label === data.quality && format.mimeType === data.format)

                if (!videoUrl[0].url) {
                    if (session) {
                        throwErrorResponse(Messages.YouTube.STREAM_NOT_FOUND, session.response)
                    }
                    return
                }

                axios.head(videoUrl[0].url).then(async head => {
                    const totalSize = parseInt(head.headers["content-length"], 10)
                    const chunkSize = 10 * 1024 * 1024; // 10MB
                    const chunks = [];

                    for (let start = 0; start < totalSize; start += chunkSize) {
                        const end = Math.min(start + chunkSize - 1, totalSize - 1);
                        chunks.push(getChunk(videoUrl[0].url, start, end, session));
                    }

                    const buffers = await Promise.all(chunks);
                    const buffer = Buffer.concat(buffers)

                    session?.response.send(buffer)
                })
            }

            if (!video_session) {
                if (data.quality && data.format !== "mp3") {
                    let audioFormats = sessionInfo.formats.map((format: any) => (
                        {
                            label: format.label,
                            video: format.video,
                            mimeType: format.mimeType.split(";")[0].replace("video/", ""),
                            url: format.url
                        }
                    ))
                    let audioUrl = audioFormats.filter((format: any) => !format.video)
                    axios.head(audioUrl[0].url).then(async head => {
                        const totalSize = parseInt(head.headers["content-length"], 10)
                        const chunkSize = 10 * 1024 * 1024; // 10MB
                        const chunks = [];

                        for (let start = 0; start < totalSize; start += chunkSize) {
                            const end = Math.min(start + chunkSize - 1, totalSize - 1);
                            chunks.push(getChunk(audioUrl[0].url, start, end, session));
                        }

                        const buffers = await Promise.all(chunks);
                        const buffer = Buffer.concat(buffers)

                        session?.response.send(buffer)
                    })
                } else {
                    if (!data.quality) {
                        let audioFormats = sessionInfo.formats.map((format: any) => (
                            {
                                audioBitrate: format.audioBitrate,
                                video: format.video,
                                url: format.url
                            }
                        ))
                        let audioUrl = audioFormats.filter((format: any) => !format.video)
                        axios.head(audioUrl[0].url).then(async head => {
                            const totalSize = parseInt(head.headers["content-length"], 10)
                            const chunkSize = 10 * 1024 * 1024; // 10MB
                            const chunks = [];

                            for (let start = 0; start < totalSize; start += chunkSize) {
                                const end = Math.min(start + chunkSize - 1, totalSize - 1);
                                chunks.push(getChunk(audioUrl[0].url, start, end, session));
                            }

                            const buffers = await Promise.all(chunks);
                            const buffer = Buffer.concat(buffers)

                            session?.response.send(buffer)
                        })
                        return
                    }

                    let audioFormats = sessionInfo.formats.map((format: any) => (
                        {
                            audioBitrate: format.audioBitrate,
                            video: format.video,
                            url: format.url
                        }
                    ))
                    let audioUrl = audioFormats.filter((format: any) => !format.video && format.audioBitrate === data.quality)
                    axios.head(audioUrl[0].url).then(async head => {
                        const totalSize = parseInt(head.headers["content-length"], 10)
                        const chunkSize = 10 * 1024 * 1024; // 10MB
                        const chunks = [];

                        for (let start = 0; start < totalSize; start += chunkSize) {
                            const end = Math.min(start + chunkSize - 1, totalSize - 1);
                            chunks.push(getChunk(audioUrl[0].url, start, end, session));
                        }

                        const buffers = await Promise.all(chunks);
                        const buffer = Buffer.concat(buffers)

                        session?.response.send(buffer)
                    })
                }
            }
        } catch (e) {
            console.log(e)
            return {
                error: Messages.YouTube.DOWNLOAD_ERROR
            }
        }
    }
}

export default YouTubeMusic;