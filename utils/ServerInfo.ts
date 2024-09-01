import { randomBytes } from "crypto"
import { platform } from "os"
import * as pidusage from "pidusage"
import * as os from "node:os"

import Config from "../Config.json"
import Package from "../package.json"

interface ServerUser {
    ipAddress: String,
    userId: String
}

class ServerInfo {
    private server: String
    private version: String
    private currentUsers: Number
    private status: String
    private userList: ServerUser[]

    constructor() {
        const serverId = randomBytes(4).toString("hex")

        this.server = `eu-${serverId}-${platform().includes("win") ? "win" : "linux"}`
        this.version = `${Config.Server.serverType === "blue" ? "Blue" : "Green"} ${Package.version}`
        this.currentUsers = 0
        this.status = "OK"
        this.userList = []
    }

    getInfo() {
        let cpuUsage = "N/A"
        let ramUsage = "N/A"

        pidusage.default(process.pid, (error, stats) => {
            if (error) {
                cpuUsage = "N/A"
                ramUsage = "N/A"
            } else {
                cpuUsage = stats.cpu.toFixed(2).toString() + "%"
                ramUsage = (stats.memory / 1024 / 1024).toFixed(2).toString() + " MB"
            }
        })

        const usedMemory = (process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2) + " MB";
        const totalMemory = (os.totalmem() / 1024 / 1024).toFixed(2) + " MB";
        const freeMemory = (os.freemem() / 1024 / 1024).toFixed(2) + " MB";

        return {
            server: this.server,
            version: this.version,
            currentUsers: this.currentUsers,
            status: this.status,
            userList: this.userList,
            ramUsage: usedMemory + " / " + totalMemory + " (Free: " + freeMemory + ")",
        }
    }
}

export default ServerInfo;