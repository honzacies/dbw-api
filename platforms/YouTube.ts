import { ClientType, Innertube, UniversalCache } from "youtubei.js"
import { Console, SessionPreviews, Sessions, SessionStates } from "../Index"
import Config from "../Config.json"
import { Readable } from 'node:stream';
import Messages from "../Messages.json"
import axios from "axios"
import { throwErrorResponse } from "../utils/Error"
import Session from "../utils/Session"
import { randomBytes } from "node:crypto"
import { pipe } from "../utils/Stream";

class YouTube {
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
        this.suspendInfo = { reason: "", valid: false }
    }

    getSuspend() {
        return this.suspended ? this.suspendInfo : { reason: "", valid: false }
    }

    async createSession() {
        this.YouTube = await Innertube.create({ cache: new UniversalCache(true) })

        this.YouTube.session.on("auth-pending", ({ verification_url, user_code }) => {
            SessionStates.set("YouTube", false)
            Console.log(`Visit ${Console.wrapText(Config.Colors.YouTube, verification_url)} and use code ${Console.wrapText(Config.Colors.YouTube, user_code)}`, `YouTube`, Config.Colors.YouTube, Config.Server.serverType === "green")
        })

        this.YouTube.session.on("auth-error", (err) => {
            SessionStates.set("YouTube", false)
            Console.log(`Authentication error: ${Console.wrapText(Config.Colors.YouTube, `${err}`)}`, `YouTube`, Config.Colors.YouTube, Config.Server.serverType === "green")
        })

        this.YouTube.session.on("auth", async ({ credentials }) => {
            if (!credentials.access_token || !credentials.refresh_token) {
                SessionStates.set("YouTube", false)
                Console.log(`Error: ${Console.wrapText(Config.Colors.YouTube, `No access token or refresh token received from the server`)}`, `YouTube`, Config.Colors.YouTube, Config.Server.serverType === "green")
                return
            }

            SessionStates.set("YouTube", true)
            Console.log(`Successfully authenticated`, `YouTube`, Config.Colors.YouTube, Config.Server.serverType === "green")

            await this.YouTube?.session.oauth.cacheCredentials().catch(e => {
                if (e) {
                    Console.log(`Couldn't cache credentials: ${e}`, `YouTube`, Config.Colors.YouTube, Config.Server.serverType === "green")
                }
            })
        })

        this.YouTube.session.on("update-credentials", async ({ credentials }) => {
            await this.YouTube?.session.oauth.cacheCredentials().catch(e => {
                if (e) {
                    SessionStates.set("YouTube", false)
                    Console.log(`Couldn't cache credentials: ${e}`, `YouTube`, Config.Colors.YouTube, Config.Server.serverType === "green")
                }
            })
            SessionStates.set("YouTube", true)
            Console.log(`Credentials updated`, `YouTube`, Config.Colors.YouTube, Config.Server.serverType === "green")
        })

        await this.YouTube?.session.signIn().then(() => {
            SessionStates.set("YouTube", true)
            Console.log(`Successfully logged in`, `YouTube`, Config.Colors.YouTube, Config.Server.serverType === "green")
        }).catch(e => {
            if (e) {
                SessionStates.set("YouTube", false)
                Console.log(`Sign In error: ${e}`, `YouTube`, Config.Colors.YouTube, Config.Server.serverType === "green")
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
            const info = await this.YouTube?.getInfo(videoId, ClientType.ANDROID)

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
                formats: formats?.map((format) => ({
                    label: format.quality_label,
                    mimeType: format.mime_type.includes("audio") ? "mp3" : format.mime_type,
                    video: format.has_video,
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
            const alreadySeen = new Map()

            formats?.forEach(format => {
                if (!alreadySeen.get(`${format.mime_type}-${format.quality_label}`)) {
                    availableFormats.push({
                        label: format.quality_label || 'unknown',
                        container: format.mime_type.includes("audio") ? 'mp3' : format.mime_type.replace("video/", "").split(";")[0],
                        audio: format.has_audio,
                        video: format.has_video,
                        audioBitrate: format.has_audio ? Math.floor(format.bitrate / 1024) : "N/A",
                    })
                    alreadySeen.set(`${format.mime_type}-${format.quality_label}`, true)
                }
            })

            let authorLength = info?.secondary_info?.owner?.author.name?.length || 0
            let titleLength = info?.basic_info.title?.length || 0

            return {
                response: {
                    imageUrl: info?.basic_info.thumbnail ? info?.basic_info.thumbnail[0].url : "",
                    title: titleLength > 100 ? info?.basic_info.title?.trim().substring(0, 100) + "..." : info?.basic_info.title?.trim(),
                    author: {
                        name: authorLength > 100 ? info?.secondary_info?.owner?.author.name.replace(" - Topic", "").trim().substring(0, 100) + "..." : info?.secondary_info?.owner?.author.name.replace(" - Topic", "").trim(),
                        thumbnail: info?.secondary_info?.owner?.author.thumbnails[0].url
                    },
                    viewCount: info?.primary_info?.short_view_count,
                    published: info?.primary_info?.relative_date,
                    videoId: info?.basic_info.id,
                    qualities: availableFormats.length === 0 ? { error: Messages.YouTube.PAID_CONTENT } : availableFormats
                },
                key: "",
                platform: "YouTubeVideo"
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
            const info = await this.YouTube?.getInfo(videoId, ClientType.ANDROID)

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

            const firstKey = randomBytes(16).toString("hex")
            const secondKey = randomBytes(16).toString("hex")

            if (session) {
                SessionPreviews.set(firstKey, session)
                SessionPreviews.set(secondKey, session)
            }

            session?.setSessionInfo({
                title: info?.basic_info.title?.trim(),
                author: info?.basic_info.author?.replace(" - Topic", "").trim(),
                videoId: info?.basic_info.id,
                imageUrl: info?.basic_info.thumbnail ? info?.basic_info.thumbnail[0].url : "",
                formats: formats?.map((format) => ({
                    label: format.quality_label,
                    mimeType: format.mime_type.includes("audio") ? "mp3" : format.mime_type,
                    video: format.has_video,
                    audio: format.has_audio,
                    audioBitrate: format.has_audio ? Math.floor(format.bitrate / 1024) : "N/A",
                    url: format.decipher(this.YouTube?.session.player)
                })),
                previews: [
                    {
                        url: formats?.filter(format => format.has_video && format.mime_type.includes("mp4"))[0].decipher(this.YouTube?.session.player),
                        key: firstKey,
                        type: "video"
                    },
                    {
                        url: formats?.filter(format => format.has_audio)[0].decipher(this.YouTube?.session.player),
                        key: secondKey,
                        type: "audio"
                    }
                ]
            })

            interface Format {
                label: string,
                container: string,
                audio: boolean,
                video: boolean,
                audioBitrate: string | number,
            }

            const availableFormats: Format[] = []
            const alreadySeen = new Map()

            formats?.forEach(format => {
                if (!alreadySeen.get(`${format.mime_type}-${format.quality_label}`)) {
                    availableFormats.push({
                        label: format.quality_label || 'unknown',
                        container: format.mime_type.includes("audio") ? 'mp3' : format.mime_type.replace("video/", "").split(";")[0],
                        audio: format.has_audio,
                        video: format.has_video,
                        audioBitrate: format.has_audio ? Math.floor(format.bitrate / 1024) : "N/A",
                    })
                    alreadySeen.set(`${format.mime_type}-${format.quality_label}`, true)
                }
            })

            const comments = (await this.YouTube?.getComments(videoId, "TOP_COMMENTS"))?.contents as any

            return {
                response: {
                    imageUrl: info?.basic_info.thumbnail ? info?.basic_info.thumbnail[0].url : "",
                    title: info?.basic_info.title?.trim(),
                    author: {
                        name: info?.secondary_info?.owner?.author.name.replace(" - Topic", "").trim(),
                        thumbnail: info?.secondary_info?.owner?.author.thumbnails[0].url,
                        channelId: info?.secondary_info?.owner?.author.id,
                        subscribers: info?.secondary_info?.owner?.subscriber_count.text
                    },
                    comments: comments?.map((comment: { comment: { author: { name: any; thumbnails: { url: any }[]; id: any }; author_is_channel_owner: any; type: string; like_count: any; published_time: any; reply_count: any; content: { text: any }; is_disliked: any; is_hearted: any; is_liked: any; is_member: any; is_pinned: any } }) => ({
                        user: {
                            name: comment.comment?.author?.name,
                            thumbnail: comment.comment?.author?.thumbnails[0].url,
                            channelId: comment.comment?.author?.id,
                        },
                        info: {
                            channelOwner: comment.comment?.author_is_channel_owner,
                            likes: comment.comment?.type === "CommentView" ? comment?.comment.like_count : "0",
                            published: comment.comment?.type === "CommentView" ? comment?.comment.published_time : "",
                            replies: comment.comment?.type === "CommentView" ? comment?.comment.reply_count : "0 replies"
                        },
                        content: comment.comment?.content?.text,
                        isDisliked: comment.comment?.is_disliked,
                        isHearted: comment.comment?.is_hearted,
                        isLiked: comment.comment?.is_liked,
                        isMember: comment.comment?.is_member,
                        isPinned: comment.comment?.is_pinned
                    })),
                    viewCount: info?.primary_info?.short_view_count,
                    published: info?.primary_info?.relative_date,
                    description: info?.basic_info.short_description?.split("\n"),
                    videoId: info?.basic_info.id,
                    qualities: availableFormats.length === 0 ? { error: Messages.YouTube.PAID_CONTENT } : availableFormats,
                    videoEmbed: `https://www.youtube.com/embed/${info?.basic_info.id}`,
                    videoPreviews: session?.sessionInfo.previews.map((preview: { key: any }) => ({ key: preview.key }))
                },
                key: "",
                platform: "YouTubePremiumVideo"
            }
        } catch (e) {
            console.log(e)
            return {
                error: Messages.YouTube.UNAVAILABLE_VIDEO
            }
        }
    }

    async downloadVideo(data: any, currentSessionKey: string, video_session: boolean) {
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

                axios.head(videoUrl[0].url, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36" } }).then(async head => {
                    const totalSize = parseInt(head.headers["content-length"], 10)
                    session?.response.setHeader("Content-Length", totalSize)
                    session?.response.setHeader("Content-Type", head.headers["content-type"])
                    session?.response.status(head.status)

                    async function* getChunks(url: string, size: number) {
                        let read = BigInt(0)
                        let chunkSize = BigInt(1e6)
                        let totalSize = BigInt(size)
                        let maxChunks = 5
                        let chunks = []

                        while (read < totalSize) {
                            const chunkPromises = [];
                            for (let i = 0; i < maxChunks && read < totalSize; i++) {
                                const start = read;
                                const end = BigInt(Math.min(Number(start + chunkSize), Number(totalSize) - 1));

                                chunkPromises.push(axios.get(url, {
                                    headers: {
                                        Range: `bytes=${start}-${end}`,
                                        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
                                        "X-Client-Data": "CIu2yQEIorbJAQipncoBCOnmygEIlaHLAQid/swBCIWgzQEI9qbNAQjc/M0BCPOIzgEI547OAQjFnc4BCLGezgEIgaHOAQinos4BCOKlzgEI2qfOAQiaqM4BGNfrzQEYoZ3OAQ=="
                                    },
                                    responseType: "arraybuffer",
                                    timeout: 10000
                                }));

                                read = end + BigInt(1);
                            }

                            chunks = await Promise.all(chunkPromises);

                            for (const chunk of chunks) {
                                const received = BigInt(chunk.headers['content-length']);
                                yield chunk.data;
                                console.log(`Just got ${received} bytes`);
                            }
                        }
                    }

                    const generator = getChunks(videoUrl[0].url, totalSize)
                    const stream = Readable.from(generator)
                    pipe(stream, session?.response)
                }).catch(e => {
                    if (e) {
                        if (session) {
                            throwErrorResponse(Messages.YouTube.HEAD_BROKE.replace("{error}", e), session.response)
                        }
                    }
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
                    axios.head(audioUrl[0].url, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36" } }).then(async head => {
                        const totalSize = parseInt(head.headers["content-length"], 10)
                        session?.response.setHeader("Content-Length", totalSize)
                        session?.response.status(head.status)

                        async function* getChunks(url: string, size: number) {
                            let read = BigInt(0)
                            let chunkSize = BigInt(1e6)
                            let totalSize = BigInt(size)
                            let maxChunks = 5
                            let chunks = []
    
                            while (read < totalSize) {
                                const chunkPromises = [];
                                for (let i = 0; i < maxChunks && read < totalSize; i++) {
                                    const start = read;
                                    const end = BigInt(Math.min(Number(start + chunkSize), Number(totalSize) - 1));
    
                                    chunkPromises.push(axios.get(url, {
                                        headers: {
                                            Range: `bytes=${start}-${end}`,
                                            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
                                            "X-Client-Data": "CIu2yQEIorbJAQipncoBCOnmygEIlaHLAQid/swBCIWgzQEI9qbNAQjc/M0BCPOIzgEI547OAQjFnc4BCLGezgEIgaHOAQinos4BCOKlzgEI2qfOAQiaqM4BGNfrzQEYoZ3OAQ=="
                                        },
                                        responseType: "arraybuffer",
                                        timeout: 10000
                                    }));
    
                                    read = end + BigInt(1);
                                }
    
                                chunks = await Promise.all(chunkPromises);
    
                                for (const chunk of chunks) {
                                    const received = BigInt(chunk.headers['content-length']);
                                    yield chunk.data;
                                    console.log(`Just got ${received} bytes`);
                                }
                            }
                        }

                        const generator = getChunks(audioUrl[0].url, totalSize)
                        const stream = Readable.from(generator)
                        pipe(stream, session?.response)
                    }).catch(e => {
                        if (e) {
                            if (session) {
                                throwErrorResponse(Messages.YouTube.HEAD_BROKE.replace("{error}", e), session.response)
                            }
                        }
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
                        axios.head(audioUrl[0].url, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36" } }).then(async head => {
                            const totalSize = parseInt(head.headers["content-length"], 10)
                            session?.response.setHeader("Content-Length", totalSize)
                            session?.response.status(head.status)

                            async function* getChunks(url: string, size: number) {
                                let read = BigInt(0)
                                let chunkSize = BigInt(1e6)
                                let totalSize = BigInt(size)
                                let maxChunks = 5
                                let chunks = []
        
                                while (read < totalSize) {
                                    const chunkPromises = [];
                                    for (let i = 0; i < maxChunks && read < totalSize; i++) {
                                        const start = read;
                                        const end = BigInt(Math.min(Number(start + chunkSize), Number(totalSize) - 1));
        
                                        chunkPromises.push(axios.get(url, {
                                            headers: {
                                                Range: `bytes=${start}-${end}`,
                                                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
                                                "X-Client-Data": "CIu2yQEIorbJAQipncoBCOnmygEIlaHLAQid/swBCIWgzQEI9qbNAQjc/M0BCPOIzgEI547OAQjFnc4BCLGezgEIgaHOAQinos4BCOKlzgEI2qfOAQiaqM4BGNfrzQEYoZ3OAQ=="
                                            },
                                            responseType: "arraybuffer",
                                            timeout: 10000
                                        }));
        
                                        read = end + BigInt(1);
                                    }
        
                                    chunks = await Promise.all(chunkPromises);
        
                                    for (const chunk of chunks) {
                                        const received = BigInt(chunk.headers['content-length']);
                                        yield chunk.data;
                                        console.log(`Just got ${received} bytes`);
                                    }
                                }
                            }

                            const generator = getChunks(audioUrl[0].url, totalSize)
                            const stream = Readable.from(generator)
                            pipe(stream, session?.response)
                        }).catch(e => {
                            if (e) {
                                if (session) {
                                    throwErrorResponse(Messages.YouTube.HEAD_BROKE.replace("{error}", e), session.response)
                                }
                            }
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
                    axios.head(audioUrl[0].url, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36" } }).then(async head => {
                        const totalSize = parseInt(head.headers["content-length"], 10)
                        session?.response.setHeader("Content-Length", totalSize)
                        session?.response.status(head.status)

                        async function* getChunks(url: string, size: number) {
                            let read = BigInt(0)
                            let chunkSize = BigInt(1e6)
                            let totalSize = BigInt(size)
                            let maxChunks = 5
                            let chunks = []
    
                            while (read < totalSize) {
                                const chunkPromises = [];
                                for (let i = 0; i < maxChunks && read < totalSize; i++) {
                                    const start = read;
                                    const end = BigInt(Math.min(Number(start + chunkSize), Number(totalSize) - 1));
    
                                    chunkPromises.push(axios.get(url, {
                                        headers: {
                                            Range: `bytes=${start}-${end}`,
                                            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
                                            "X-Client-Data": "CIu2yQEIorbJAQipncoBCOnmygEIlaHLAQid/swBCIWgzQEI9qbNAQjc/M0BCPOIzgEI547OAQjFnc4BCLGezgEIgaHOAQinos4BCOKlzgEI2qfOAQiaqM4BGNfrzQEYoZ3OAQ=="
                                        },
                                        responseType: "arraybuffer",
                                        timeout: 10000
                                    }));
    
                                    read = end + BigInt(1);
                                }
    
                                chunks = await Promise.all(chunkPromises);
    
                                for (const chunk of chunks) {
                                    const received = BigInt(chunk.headers['content-length']);
                                    yield chunk.data;
                                    console.log(`Just got ${received} bytes`);
                                }
                            }
                        }

                        const generator = getChunks(audioUrl[0].url, totalSize)
                        const stream = Readable.from(generator)
                        pipe(stream, session?.response)
                    }).catch(e => {
                        if (e) {
                            if (session) {
                                throwErrorResponse(Messages.YouTube.HEAD_BROKE.replace("{error}", e), session.response)
                            }
                        }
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

    async findVideoFormats(query: string, json: any, session: Session | undefined) {
        try {
            this.YouTube?.search(query).then(async (results) => {
                const video = results.videos[0] as any
                const videoId = video.id

                const info = await this.YouTube?.getInfo(videoId)
                const formats = info?.streaming_data?.adaptive_formats

                if (session) {
                    session.setSessionInfo({
                        title: json?.name,
                        author: json?.author,
                        trackId: json?.trackId,
                        imageUrl: json?.imageUrl,
                        formats: formats?.filter(format => !format.has_video).map((format) => ({
                            label: format.quality_label || "unknown",
                            mimeType: "mp3",
                            audio: format.has_audio,
                            audioBitrate: format.has_audio ? Math.floor(format.bitrate / 1024) : 0,
                            url: format.decipher(this.YouTube?.session.player)
                        })).sort((a, b) => b.audioBitrate - a.audioBitrate)[0]
                    })
                }

                console.log(session?.sessionInfo)
            })
        } catch (e) {
            if (e) {
                if (session) {
                    throwErrorResponse("Unknown error occurred", session.response)
                    return
                }
            }
        }
    }

    async obtainStreamPremium(url: string, session: Session) {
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
                    if (!session.request.closed) {
                        throwErrorResponse(Messages.YouTube.DOWNLOAD_BROKE, session?.response)
                    }
                }
            }
        }

        axios.head(url).then(async head => {
            const totalSize = parseInt(head.headers["content-length"], 10)
            session?.response.setHeader(`Content-Type`, head.headers["content-type"])
            const chunkSize = 10 * 1024 * 1024; // 10MB
            const chunks = [];

            for (let start = 0; start < totalSize; start += chunkSize) {
                const end = Math.min(start + chunkSize - 1, totalSize - 1);
                chunks.push(getChunk(url, start, end, session));
            }

            const buffers = await Promise.all(chunks);
            const buffer = Buffer.concat(buffers)

            session?.response.send(buffer)
        }).catch(e => {
            if (e) {
                if (session) {
                    if (!session.request.closed) {
                        throwErrorResponse(Messages.YouTube.HEAD_BROKE.replace("{error}", e), session?.response)
                    }
                }
            }
        })
    }
}

export default YouTube;