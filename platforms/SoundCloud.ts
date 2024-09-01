import axios from "axios"
import { Console, Sessions, SessionStates } from "../Index"
import Config from "../Config.json"
import Messages from "../Messages.json"

class SoundCloud {
    public SoundCloud: string
    public SoundCloudVersion: string
    public clientId: string
    private suspended: boolean
    private suspendInfo: { reason: string, valid: boolean }

    constructor() {
        this.SoundCloud = ""
        this.SoundCloudVersion = ""
        this.clientId = ""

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
        try {
            axios.get("https://soundcloud.com/").then(response => {
                this.SoundCloud = response.data
                this.SoundCloudVersion = String(response.data.match(/<script>window\.__sc_version="[0-9]{10}"<\/script>/)[0].match(/[0-9]{10}/));

                let scripts = response.data.match(/<script.+src="(.+)">/g)
                for (let script of scripts) {
                    let url = script.split('"')[1]

                    if (!url.startsWith('https://a-v2.sndcdn.com/')) {
                        return;
                    }

                    axios.get(url).then(r => {
                        if (r.data.match(/\("client_id=[A-Za-z0-9]{32}"\)/) && typeof r.data.match(/\("client_id=[A-Za-z0-9]{32}"\)/)[0] === 'string') {
                            this.clientId = r.data.match(/\("client_id=[A-Za-z0-9]{32}"\)/)[0].match(/[A-Za-z0-9]{32}/)[0]
                            SessionStates.set("SoundCloud", true)
                            Console.log(`Version: ${Console.wrapText(Config.Colors.SoundCloud, `${this.SoundCloudVersion}, ${this.clientId}`)}`, `SoundCloud`, Config.Colors.SoundCloud, Config.Server.serverType === "green")
                        }
                    })
                }
            })
        } catch (e) {
            if (e) {
                SessionStates.set("SoundCloud", false)
                Console.log(`Error: ${Console.wrapText(Config.Colors.SoundCloud, `${e}`)}`, `SoundCloud`, Config.Colors.SoundCloud, Config.Server.serverType === "green")
            }
        }
    }

    async getTrack(trackUrl: string, currentSessionKey: string) {
        if (trackUrl.includes("on.soundcloud.com")) {
            let url = trackUrl.split("com/")[1].split("?")[0].split("&")[0]

            const link = await axios.get("https://on.soundcloud.com/" + url, { maxRedirects: 0, validateStatus: (status) => { return status >= 200 && status <= 400 } })
            if (link.status === 302) {
                const finalLink = link.headers ? Object(link.headers).get("location") : ""

                if (finalLink === "") {
                    return {
                        error: Messages.SoundCloud.LINK_NOT_FOUND
                    }
                }

                const info = await axios.get(`https://api-v2.soundcloud.com/resolve?url=${finalLink}&client_id=${this.clientId}`)
                const json = info.data

                const session = Sessions.get(currentSessionKey)

                const format = json.media.transcodings[0]
                if (!format.url) {
                    return {
                        error: Messages.SoundCloud.LINK_NOT_FOUND
                    }
                }

                session?.setSessionInfo({
                    title: json?.title,
                    author: json?.user.username,
                    trackId: json?.id,
                    imageUrl: json?.artwork_url ? json?.artwork_url : "",
                    formats: {
                        url: `${format.url}${format.url.includes("?") ? "&" : "?"}client_id=${this.clientId}&track_authorization=${json.track_authorization}`
                    },
                    trackAuthorization: json?.track_authorization
                })

                return {
                    response: {
                        imageUrl: json?.artwork_url ? json?.artwork_url.replace("large", "t500x500") : json?.user.avatar_url.replace("large", "t500x500"),
                        title: json?.title.trim(),
                        author: {
                            name: json?.user.username.trim(),
                            thumbnail: json?.user.avatar_url ? json.user.avatar_url : ""
                        },
                        likeCount: json?.likes_count,
                        trackId: json?.id,
                    },
                    key: "",
                    platform: "SoundCloudTrack"
                }
            } else {
                return {
                    error: Messages.SoundCloud.REQUEST_FAILED
                }
            }
        }
    }

    async getTrackPremium(trackUrl: string, currentSessionKey: string) {
        if (trackUrl.includes("on.soundcloud.com")) {
            let url = trackUrl.split("com/")[1].split("?")[0].split("&")[0]

            const link = await axios.get("https://on.soundcloud.com/" + url, { maxRedirects: 0, validateStatus: (status) => { return status >= 200 && status <= 400 } })
            if (link.status === 302) {
                const finalLink = link.headers ? Object(link.headers).get("location") : ""

                if (finalLink === "") {
                    return {
                        error: Messages.SoundCloud.LINK_NOT_FOUND
                    }
                }

                const info = await axios.get(`https://api-v2.soundcloud.com/resolve?url=${finalLink}&client_id=${this.clientId}`)
                const json = info.data

                const session = Sessions.get(currentSessionKey)

                const format = json.media.transcodings[0]
                if (!format.url) {
                    return {
                        error: Messages.SoundCloud.LINK_NOT_FOUND
                    }
                }

                session?.setSessionInfo({
                    title: json?.title,
                    author: json?.user.username,
                    trackId: json?.id,
                    imageUrl: json?.artwork_url ? json?.artwork_url : "",
                    formats: {
                        url: `${format.url}${format.url.includes("?") ? "&" : "?"}client_id=${this.clientId}&track_authorization=${json.track_authorization}`
                    },
                    trackAuthorization: json?.track_authorization
                })

                return {
                    response: {
                        imageUrl: json?.artwork_url ? json?.artwork_url.replace("large", "t500x500") : json?.user.avatar_url.replace("large", "t500x500"),
                        title: json?.title.trim(),
                        author: {
                            name: json?.user.username.trim(),
                            thumbnail: json?.user.avatar_url ? json.user.avatar_url : ""
                        },
                        playbackCount: json?.playback_count,
                        likeCount: json?.likes_count,
                        trackId: json?.id,
                    },
                    key: "",
                    platform: "SoundCloudTrack"
                }
            } else {
                return {
                    error: Messages.SoundCloud.REQUEST_FAILED
                }
            }
        }
    }

    async downloadTrack(currentSessionKey: string) {
        async function getChunk(chunkUrl: string) {
            const chunk = await axios.get(chunkUrl, { responseType: "arraybuffer" })

            return chunk.data
        }

        const session = Sessions.get(currentSessionKey)

        if (!session?.sessionInfo.formats.url.startsWith("https://api-v2.soundcloud.com/media/soundcloud:tracks:")) {
            return {
                error: Messages.SoundCloud.LINK_INVALID
            }
        }

        const url = session.sessionInfo.formats.url
        const list = await axios.get(url, { responseType: "json" })
        const m3u8 = await axios.get(list.data.url)
        const m3u: any[] = m3u8.data.split("\n").filter((line: string) => !line.startsWith("#"))
        const chunks: any[] = []

        for (const link of m3u) {
            chunks.push(getChunk(link))
        }

        const buffers = await Promise.all(chunks)
        const buffer = Buffer.concat(buffers)

        session?.response.send(buffer)
    }
}

export default SoundCloud;