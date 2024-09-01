import bodyParser from "body-parser"
import * as express from "express"
import * as cors from "cors"
import Console from "./utils/Console"
import Config from "./Config.json"
import Discord from "./utils/Discord"
import ServerInfo from "./utils/ServerInfo"
import YouTube from "./platforms/YouTube"
import YouTubeMusic from "./platforms/YouTubeMusic"
import Session from "./utils/Session"
import { throwErrorResponse } from "./utils/Error"
import Messages from "./Messages.json"
import SoundCloud from "./platforms/SoundCloud"
import Database from "./utils/Database"
import Spotify from "./platforms/Spotify"

const server = express.default()
const console = new Console()
const discord = new Discord()
const youtube = new YouTube()
const youtubeMusic = new YouTubeMusic()
const serverInfo = new ServerInfo()
const soundCloud = new SoundCloud()
const database = new Database()
const spotify = new Spotify()

type Sessions = Map<string, Session>
type SessionIds = Map<string, Session>
type SessionVideoIds = Map<string, Session>
type SessionStates = Map<string, boolean>
type SessionPreviews = Map<string, Session>

const sessions: Sessions = new Map()
const sessionIds: SessionIds = new Map()
const sessionVideoIds: SessionVideoIds = new Map()
const sessionStates: SessionStates = new Map()
const sessionPreviews: SessionPreviews = new Map()

server.use(bodyParser.json())
server.use(cors.default())

server.listen(Config.Server.defaultPort, () => {
    console.log(`Server is listening on ${console.wrapText(Config.Server.serverType === "blue" ? Config.Colors.BlueServer : Config.Colors.GreenServer, Config.Server.defaultPort)}!`, `Server`, Config.Server.serverType === "blue" ? Config.Colors.BlueServer : Config.Colors.GreenServer, Config.Server.serverType === "green")

    youtube.createSession()
    youtubeMusic.createSession()
    soundCloud.createSession()
    database.createSession()
    spotify.createSession()

    discord.login()
})

server.get("/server-info", (Request: express.Request, Response: express.Response) => {
    Response.send(serverInfo.getInfo())
})

server.get("/yt-user", async (Request: express.Request, Response: express.Response) => {
    const info = await youtube.getUser()
    Response.send(info)
})

server.post("/identify", async (Request: express.Request, Response: express.Response) => {
    try {
        const info = await database.getUser(Request.body.key)
        if (info) {
            if (info.suspended) {
                throwErrorResponse(Messages.Global.KEY_SUSPENDED, Response)
                return
            }

            Response.send({
                name: info.name,
                role: info.role,
                suspended: info.suspended
            })
            return
        } else {
            throwErrorResponse(Messages.Global.USER_NOT_FOUND, Response)
            return
        }
    } catch (e) {
        if (e) {
            return throwErrorResponse(Messages.Global.USER_NOT_FOUND, Response)
        }
    }
})

server.post("/check-identity", async (Request: express.Request, Response: express.Response) => {
    try {
        const info = await database.getUser(Request.body.key)
        if (info && !info.suspended) {
            Response.send("OK")
            return
        } else {
            Response.send("Error")
            return
        }
    } catch (e) {
        if (e) {
            return Response.send("Error")
        }
    }
})

server.post("/stream-data", async (Request: express.Request, Response: express.Response) => {
    const body = Request.body

    if (!body.url || body.url === "" || body.url.length === 0) {
        throwErrorResponse("Invalid url", Response)
        return
    }

    const session = new Session(body, Request, Response)
    sessions.set(session.key, session)
    sessionIds.set(session.id, session)
    sessionVideoIds.set(session.videoId, session)

    session.getContentInfo()

    setTimeout(() => {
        session.close()
    }, 1800 * 1000)
})

server.get("/preview-stream/:key", async (Request: express.Request, Response: express.Response) => {
    if (!Request.params.key) {
        throwErrorResponse(Messages.Global.INVALID_PARAMETERS, Response)
    }
    const session = sessionPreviews.get(Request.params.key)

    if (session) {
        const previews: any = session.getPreviews()

        session?.getPreviewStream(previews.filter((preview: { key: string | undefined }) => preview.key === Request.params.key?.toString())[0], Request, Response, false)
    } else {
        throwErrorResponse(Messages.Global.INVALID_ID, Response)
    }
})

server.post("/get-stream", async (Request: express.Request, Response: express.Response) => {
    interface StreamGetData {
        key: string
    }

    const body = Request.body
    const data: StreamGetData = {
        key: body.key
    }

    const session = sessions.get(data.key)

    if (!session?.id) {
        throwErrorResponse(Messages.Global.INVALID_KEY, Response)
        return
    }

    session.setBody(Request, Response)
})

server.get("/stream/:id", async (Request: express.Request, Response: express.Response) => {
    if (!Request.params.id) {
        throwErrorResponse(Messages.Global.INVALID_ID, Response)
    }
    const session = sessionIds.get(Request.params.id)
    const video_session = sessionVideoIds.get(Request.params.id)

    if (session) {
        session?.confirmDownload(Request, Response, false)
        return
    }
    if (video_session) {
        video_session?.confirmDownload(Request, Response, true)
        return
    }
    
    throwErrorResponse(Messages.Global.INVALID_ID, Response)
})

export {
    console as Console,
    server as Server,
    discord as Discord,
    serverInfo as ServerInfo,
    youtube as YouTube,
    youtubeMusic as YouTubeMusic,
    sessions as Sessions,
    soundCloud as SoundCloud,
    database as Database,
    spotify as Spotify,
    sessionStates as SessionStates,
    sessionPreviews as SessionPreviews
}