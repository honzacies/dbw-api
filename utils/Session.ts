import { randomBytes } from "node:crypto"
import config from "../Config.json"
import * as express from "express"
import { throwErrorResponse, throwPremiumRequest } from "./Error"
import Messages from "../Messages.json"
import { Sessions, YouTube, YouTubeMusic, SoundCloud, Database, Spotify } from "../Index"

interface StreamRequestData {
    url: String,
    userKey: string | undefined
}

interface PreviewInfo {
    key: string,
    url: string,
    type: "audio" | "video"
}

interface StreamGetData {
    audioOnly: boolean,
    videoOnly: boolean,
    quality: string,
    format: string
}

class Session {
    public request: express.Request
    public response: express.Response
    private body: StreamRequestData
    public id: string
    public videoId: string
    private platform: string
    public key: string
    public sessionInfo: any
    public settings: any
    public locked: boolean
    public videoLocked: boolean

    constructor(data: StreamRequestData, Request: express.Request, Response: express.Response) {
        this.body = data
        this.key = randomBytes(16).toString("hex")
        this.id = randomBytes(32).toString("hex")
        this.videoId = randomBytes(32).toString("hex")
        this.sessionInfo = {}
        this.platform = ""
        this.request = Request
        this.response = Response
        this.settings
        this.locked = false
        this.videoLocked = false
    }

    getUrl() {
        return `/stream?id=${this.id}`
    }

    getVideoUrl() {
        return `/stream?id=${this.videoId}`
    }

    getPreviews() {
        return this.sessionInfo.previews
    }

    setSessionInfo(info: object) {
        this.sessionInfo = info
    }

    close() {
        Sessions.delete(this.key)
    }

    async getContentInfo() {
        const requestInfo = async (platform: string) => {
            if (platform === "YouTubeVideo") {
                if (this.body.userKey) {
                    const user = await Database.getUser(this.body.userKey)

                    if (!user) {
                        throwErrorResponse(Messages.Global.INVALID_USER_KEY, this.response)
                        this.close()
                        return
                    }
                    if (user.suspended) {
                        throwErrorResponse(Messages.Global.KEY_SUSPENDED, this.response)
                        this.close()
                        return
                    }

                    const videoId = this.body.url.includes("youtu.be") ? this.body.url.replace("http://", "").replace("https://", "").split("/")[1].split("?")[0].split("&")[0] : this.body.url.split("?v=")[1].split("&")[0]

                    if (videoId.length === 0) {
                        throwErrorResponse(Messages.YouTube.VIDEO_ID_MISSING, this.response)
                        return
                    }

                    if (YouTube.getSuspend().valid === true) {
                        throwErrorResponse(Messages.Global.PLATFORM_TEMP_DISABLED.replace("{reason}", YouTube.getSuspend().reason), this.response)
                        return
                    }

                    const info = await YouTube.getVideoPremium(videoId, this.key)
                    if (info?.error) {
                        throwErrorResponse(info?.error, this.response)
                        return
                    } else {
                        info.key = this.key
                        this.response.json(info)
                    }
                } else {
                    const videoId = this.body.url.includes("youtu.be") ? this.body.url.replace("http://", "").replace("https://", "").split("/")[1].split("?")[0].split("&")[0] : this.body.url.split("?v=")[1].split("&")[0]

                    if (videoId.length === 0) {
                        throwErrorResponse(Messages.YouTube.VIDEO_ID_MISSING, this.response)
                        return
                    }

                    if (YouTube.getSuspend().valid === true) {
                        throwErrorResponse(Messages.Global.PLATFORM_TEMP_DISABLED.replace("{reason}", YouTube.getSuspend().reason), this.response)
                        return
                    }

                    const info = await YouTube.getVideo(videoId, this.key)
                    if (info?.error) {
                        throwErrorResponse(info?.error, this.response)
                        return
                    } else {
                        info.key = this.key
                        this.response.json(info)
                    }
                }
            }
            if (platform === "YouTubeMusicVideo") {
                if (this.body.userKey) {
                    const user = await Database.getUser(this.body.userKey)

                    if (!user) {
                        throwErrorResponse(Messages.Global.INVALID_USER_KEY, this.response)
                        this.close()
                        return
                    }
                    if (user.suspended) {
                        throwErrorResponse(Messages.Global.KEY_SUSPENDED, this.response)
                        this.close()
                        return
                    }

                    const videoId = this.body.url.replace("http://", "").replace("https://", "").split("?v=")[1].split("&")[0]

                    if (videoId.length === 0) {
                        throwErrorResponse(Messages.YouTube.VIDEO_ID_MISSING, this.response)
                        return
                    }

                    if (YouTubeMusic.getSuspend().valid === true) {
                        throwErrorResponse(Messages.Global.PLATFORM_TEMP_DISABLED.replace("{reason}", YouTube.getSuspend().reason), this.response)
                        return
                    }

                    const info = await YouTubeMusic.getVideoPremium(videoId, this.key)
                    if (info?.error) {
                        throwErrorResponse(info?.error, this.response)
                        return
                    } else {
                        info.key = this.key
                        this.response.json(info)
                    }
                } else {
                    const videoId = this.body.url.replace("http://", "").replace("https://", "").split("?v=")[1].split("&")[0]

                    if (videoId.length === 0) {
                        throwErrorResponse(Messages.YouTube.VIDEO_ID_MISSING, this.response)
                        return
                    }

                    if (YouTubeMusic.getSuspend().valid === true) {
                        throwErrorResponse(Messages.Global.PLATFORM_TEMP_DISABLED.replace("{reason}", YouTube.getSuspend().reason), this.response)
                        return
                    }

                    const info = await YouTubeMusic.getVideo(videoId, this.key)
                    if (info?.error) {
                        throwErrorResponse(info?.error, this.response)
                        return
                    } else {
                        info.key = this.key
                        this.response.json(info)
                    }
                }
            }
            if (platform === "YouTubePlaylist") {
                if (this.body.userKey) {
                    const user = await Database.getUser(this.body.userKey)

                    if (!user) {
                        throwErrorResponse(Messages.Global.INVALID_USER_KEY, this.response)
                        this.close()
                        return
                    }
                    if (user.suspended) {
                        throwErrorResponse(Messages.Global.KEY_SUSPENDED, this.response)
                        this.close()
                        return
                    }
                } else {
                    throwPremiumRequest(this.response)
                }
            }
            if (platform === "SoundCloudTrack") {
                const trackUrl = this.body.url.replace("http://", "").replace("https://", "")

                if (trackUrl.split("/")[1].length === 0) {
                    throwErrorResponse(Messages.SoundCloud.TRACK_ID_MISSING, this.response)
                    return
                }

                const info = await SoundCloud.getTrack(trackUrl, this.key)
                if (info?.error) {
                    throwErrorResponse(info?.error, this.response)
                    return
                } else {
                    if (info) {
                        info.key = this.key
                    }
                    this.response.json(info)
                }
            }
            if (platform === "SpotifyTrack") {
                const trackUrl = this.body.url.replace("http://", "").replace("https://", "").split("/track/")[1]

                if (trackUrl.length === 0) {
                    throwErrorResponse(Messages.Spotify.TRACK_ID_MISSING, this.response)
                    return
                }

                const info = await Spotify.getTrack(trackUrl, this.key)
                if (info?.error) {
                    throwErrorResponse(info?.error, this.response)
                    return
                } else {
                    if (info) {
                        info.key = this.key
                    }
                    this.response.json(info)
                }
            }
        }

        const validPlatforms = config.Platforms
        const url = this.body.url.replace("https://", "").replace("http://", "").replace("www.", "").split("?")[0]
        if (url in validPlatforms) {
            const platform = validPlatforms[url as keyof typeof validPlatforms]
            this.platform = platform
            requestInfo(platform)
        } else {
            const platform = validPlatforms[url.split("/")[0] as keyof typeof validPlatforms]
            if (platform) {
                this.platform = platform
                requestInfo(platform)
            } else {
                if (url.includes("spotify")) {
                    const spotify = validPlatforms[`${url.split("/")[0]}/${url.split("/")[1]}` as keyof typeof validPlatforms]
                    if (spotify) {
                        this.platform = spotify
                        requestInfo(spotify)
                    } else {
                        throwErrorResponse(Messages.Global.INVALID_URL, this.response)
                        this.close()
                    }
                    return
                }
                throwErrorResponse(Messages.Global.INVALID_URL, this.response)
                this.close()
            }
        }
    }

    async setBody(Request: express.Request, Response: express.Response) {
        try {
            const body = Request.body
            const settings = body.settings

            if (settings) {
                this.settings = {
                    quality: settings.quality || undefined,
                    format: settings.format || undefined
                }
            }

            Response.json({
                url: this.getUrl(),
                videoUrl: this.platform !== "SoundCloudTrack" ? this.getVideoUrl() : ""
            })
        } catch (e) {
            throwErrorResponse(Messages.Global.INVALID_REQUEST, Response)
            return
        }
    }

    lock() {
        this.locked = true
    }

    lockVideo() {
        this.videoLocked = true
    }

    async confirmDownload(Request: express.Request, Response: express.Response, video_session: boolean) {
        const settings: StreamGetData = this.settings

        this.request = Request
        this.response = Response

        if (this.platform === "YouTubeVideo") {
            YouTube.downloadVideo(settings, this.key, video_session).then((message) => {
                if (message?.error) {
                    throwErrorResponse(message?.error, this.response)
                    return
                }
            })
        }
        if (this.platform === "YouTubeMusicVideo") {
            YouTubeMusic.downloadVideo(settings, this.key, video_session).then((message) => {
                if (message?.error) {
                    throwErrorResponse(message?.error, this.response)
                    return
                }
            })
        }
        if (this.platform === "SoundCloudTrack") {
            SoundCloud.downloadTrack(this.key).then((message) => {
                if (message?.error) {
                    throwErrorResponse(message?.error, this.response)
                    return
                }
            })
        }
        if (this.platform === "SpotifyTrack") {
            Spotify.downloadTrack(this.key).then((message) => {
                if (message?.error) {
                    throwErrorResponse(message?.error, this.response)
                }
            })
        }
    }

    async getPreviewStream(previewInfo: PreviewInfo, Request: express.Request, Response: express.Response, video_session: boolean) {
        const settings: StreamGetData = this.settings

        this.request = Request
        this.response = Response

        if(previewInfo.key === undefined) {
            throwErrorResponse(``, this.response)
        }

        if (this.platform === "YouTubeVideo") {
            YouTube.obtainStreamPremium(previewInfo.url, this)
        }
        if (this.platform === "YouTubeMusicVideo") {
            YouTubeMusic.downloadVideo(settings, this.key, video_session)
        }
        if (this.platform === "SoundCloudTrack") {
            SoundCloud.downloadTrack(this.key).then((message) => {
                if (message?.error) {
                    throwErrorResponse(message?.error, this.response)
                    return
                }
            })
        }
        if (this.platform === "SpotifyTrack") {
            Spotify.downloadTrack(this.key).then((message) => {
                if (message?.error) {
                    throwErrorResponse(message?.error, this.response)
                }
            })
        }
    }
}

export default Session;