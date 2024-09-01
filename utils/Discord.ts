import { ActivityType, ChannelType, Client, Embed, EmbedBuilder, IntentsBitField, TextChannel } from "discord.js"
import Config from "../Config.json"
import { Console, Database, ServerInfo, SessionStates, YouTube, YouTubeMusic } from "../Index"
import { randomBytes } from "node:crypto"

interface EmbedContent {
    title: string,
    hexColor: string,
    description: String[],
    footer: {
        text: string,
        imageURL: string | undefined,
    }
}

class Discord {
    private Bot: Client

    constructor() {
        this.Bot = new Client({ intents: [IntentsBitField.Flags.Guilds, IntentsBitField.Flags.GuildMessages, IntentsBitField.Flags.MessageContent] })

        this.Bot.on("ready", () => {
            this.Bot.user?.setActivity({ type: ActivityType.Watching, name: Config.Discord.status.text })
            Console.log(`Logged as ${this.Bot.user?.username} [${Console.wrapText(Config.Colors.Discord, `${this.Bot.user?.id}`)}]`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green")

            const serverInfo = ServerInfo.getInfo()

            this.sendEmbed({
                title: ":checkered_flag: Server started",
                hexColor: Config.EmbedColors.default,
                description: [
                    `**Server:** \`${serverInfo.server}\``,
                    `**Version:** \`${serverInfo.version}\``,
                    `**Current Users:** \`${serverInfo.currentUsers.toString()}\``,
                    `**Status:** \`${serverInfo.status}\``,
                    `**RAM Usage:** \`${serverInfo.ramUsage}\``,
                    `\u200b`,
                    `**Platforms:**`,
                    `**YouTube:** \`${SessionStates.get("YouTube") ? "Working" : "Not Working"}\``,
                    `**YouTube Music:** \`${SessionStates.get("YouTubeMusic") ? "Working" : "Not Working"}\``,
                    `**SoundCloud:** \`${SessionStates.get("SoundCloud") ? "Working" : "Not Working"}\``,
                    `**Spotify:** \`${SessionStates.get("Spotify") ? "Working" : "Not Working"}\``
                ],
                footer: { text: `Node.js ${process.version}`, imageURL: undefined }
            })
        })

        this.Bot.on("messageCreate", async (message) => {
            if (message.author.bot) return
            if (message.channel.type !== ChannelType.GuildText) return
            if (message.author.id !== Config.Discord.developerId) return

            if (message.content.startsWith(".create-user")) {
                const content = message.content.split(/[ +]/)
                const name = content[1]
                const role = content[2].toLowerCase()

                if (!name || !role) {
                    let embed = new EmbedBuilder()
                        .setTitle("Error")
                        .setDescription(`You must provide one of required fields: \`username\`, \`role\``)
                        .setColor("Red")
                    message.reply({ embeds: [embed] }).catch(e => { if (e) return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green") })
                    return
                } else {
                    if (role !== "owner" && role !== "premium" && role !== "friend") {
                        let embed = new EmbedBuilder()
                            .setTitle("Error")
                            .setDescription(`\`role\` must be \`owner\`, \`premium\`, \`friend\``)
                            .setColor("Red")
                        message.reply({ embeds: [embed] }).catch(e => { if (e) return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green") })
                        return
                    }

                    const key = randomBytes(38).toString("hex")
                    const user = await Database.createUser(name, key, role, false)
                    let embed = new EmbedBuilder()
                        .setTitle("User created")
                        .setDescription([
                            `**Username:**`,
                            "```" + user.name + "```",
                            `**Key:**`,
                            "```" + user.key + "```",
                            `**Role:**`,
                            "```" + `${user.role}` + "```"
                        ].join("\n"))
                        .setColor(`#${Config.EmbedColors.default}`)
                    message.reply({ embeds: [embed] }).catch(e => { if (e) return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green") })
                }
            }

            if (message.content.startsWith(".suspend-user")) {
                const content = message.content.split(/[ +]/)
                const key = content[1]
                if (!key) {
                    let embed = new EmbedBuilder()
                        .setTitle("Error")
                        .setDescription(`You must provide one of required fields: \`key | username\``)
                        .setColor("Red")
                    message.reply({ embeds: [embed] }).catch(e => { if (e) return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green") })
                    return
                } else {
                    const user = await Database.getUser(key)
                    if (!user) {
                        const username = await Database.getUserByUsername(key)
                        if (!username) {
                            let embed = new EmbedBuilder()
                                .setTitle("Error")
                                .setDescription(`User not found`)
                                .setColor("Red")
                            message.reply({ embeds: [embed] }).catch(e => { if (e) return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green") })
                            return
                        } else {
                            if (username.suspended) {
                                let embed = new EmbedBuilder()
                                    .setTitle("Error")
                                    .setDescription(`User already suspended`)
                                    .setColor("Red")
                                message.reply({ embeds: [embed] }).catch(e => { if (e) return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green") })
                                return
                            }

                            const update = await Database.updateUser(key, {
                                suspended: true
                            })
                            let embed = new EmbedBuilder()
                                .setTitle("Success")
                                .setDescription(`User suspended`)
                                .setColor("Red")
                            message.reply({ embeds: [embed] }).catch(e => { if (e) return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green") })
                            return
                        }
                    } else {
                        if (user.suspended) {
                            let embed = new EmbedBuilder()
                                .setTitle("Error")
                                .setDescription(`User already suspended`)
                                .setColor("Red")
                            message.reply({ embeds: [embed] }).catch(e => { if (e) return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green") })
                            return
                        }

                        const update = await Database.updateUser(key, {
                            suspended: true
                        })
                        let embed = new EmbedBuilder()
                            .setTitle("Success")
                            .setDescription(`User suspended`)
                            .setColor("Red")
                        message.reply({ embeds: [embed] }).catch(e => { if (e) return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green") })
                        return
                    }
                }
            }

            if (message.content.startsWith(".release-user")) {
                const content = message.content.split(/[ +]/)
                const key = content[1]
                if (!key) {
                    let embed = new EmbedBuilder()
                        .setTitle("Error")
                        .setDescription(`You must provide one of required fields: \`key | username\``)
                        .setColor("Red")
                    message.reply({ embeds: [embed] }).catch(e => { if (e) return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green") })
                    return
                } else {
                    const user = await Database.getUser(key)
                    if (!user) {
                        const username = await Database.getUserByUsername(key)
                        if (!username) {
                            let embed = new EmbedBuilder()
                                .setTitle("Error")
                                .setDescription(`User not found`)
                                .setColor("Red")
                            message.reply({ embeds: [embed] }).catch(e => { if (e) return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green") })
                            return
                        } else {
                            if (!username.suspended) {
                                let embed = new EmbedBuilder()
                                    .setTitle("Error")
                                    .setDescription(`User already released`)
                                    .setColor("Red")
                                message.reply({ embeds: [embed] }).catch(e => { if (e) return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green") })
                                return
                            }

                            await Database.updateUser(key, {
                                suspended: false
                            })
                            let embed = new EmbedBuilder()
                                .setTitle("Success")
                                .setDescription(`User released`)
                                .setColor("Red")
                            message.reply({ embeds: [embed] }).catch(e => { if (e) return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green") })
                            return
                        }
                    } else {
                        if (!user.suspended) {
                            let embed = new EmbedBuilder()
                                .setTitle("Error")
                                .setDescription(`User already released`)
                                .setColor("Red")
                            message.reply({ embeds: [embed] }).catch(e => { if (e) return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green") })
                            return
                        }

                        await Database.updateUser(key, {
                            suspended: false
                        })

                        let embed = new EmbedBuilder()
                            .setTitle("Success")
                            .setDescription(`User released`)
                            .setColor("Red")
                        message.reply({ embeds: [embed] }).catch(e => { if (e) return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green") })
                        return
                    }
                }
            }

            if (message.content.startsWith(".disable-platform")) {
                const content = message.content.split(/[ +]/)
                const platform = content[1]
                const reason = content.slice(2)

                if (platform) {
                    if (platform.toLowerCase() === "youtube" || platform.toLowerCase() === "youtubemusic" || platform.toLowerCase() === "spotify" || platform.toLowerCase() === "soundcloud") {
                        if (platform.toLowerCase() === "youtube") YouTube.suspend(reason.join(" "), true);
                        if (platform.toLowerCase() === "youtubemusic") YouTubeMusic.suspend(reason.join(" "), true);

                        let embed = new EmbedBuilder()
                            .setTitle("Platform disabled")
                            .setDescription([
                                `**Platform:**`,
                                "```" + platform + "```",
                                `**Reason:**`,
                                "```" + reason + "```",
                            ].join("\n"))
                            .setColor(`#${Config.EmbedColors.default}`)
                        message.reply({ embeds: [embed] }).catch(e => { if (e) return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green") })
                    } else {
                        let embed = new EmbedBuilder()
                            .setTitle("Error")
                            .setDescription(`Platform should be: \`youtube | youtubemusic | spotify | soundcloud\``)
                            .setColor("Red")
                        message.reply({ embeds: [embed] }).catch(e => { if (e) return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green") })
                        return
                    }
                } else {
                    let embed = new EmbedBuilder()
                        .setTitle("Error")
                        .setDescription(`Platform should be: \`youtube | youtubemusic | spotify | soundcloud\``)
                        .setColor("Red")
                    message.reply({ embeds: [embed] }).catch(e => { if (e) return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green") })
                    return
                }
            }

            if (message.content.startsWith(".enable-platform")) {
                const content = message.content.split(/[ +]/)
                const platform = content[1]
                const reason = content.slice(2)

                if (platform) {
                    if (platform.toLowerCase() === "youtube" || platform.toLowerCase() === "youtubemusic" || platform.toLowerCase() === "spotify" || platform.toLowerCase() === "soundcloud") {
                        if (platform.toLowerCase() === "youtube") YouTube.unsuspend();
                        if (platform.toLowerCase() === "youtubemusic") YouTubeMusic.unsuspend();

                        let embed = new EmbedBuilder()
                            .setTitle("Platform enabled")
                            .setDescription([
                                `**Platform:**`,
                                "```" + platform + "```"
                            ].join("\n"))
                            .setColor(`#${Config.EmbedColors.default}`)
                        message.reply({ embeds: [embed] }).catch(e => { if (e) return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green") })
                    }
                } else {
                    let embed = new EmbedBuilder()
                        .setTitle("Error")
                        .setDescription(`Platform should be: \`youtube | youtubemusic | spotify | soundcloud\``)
                        .setColor("Red")
                    message.reply({ embeds: [embed] }).catch(e => { if (e) return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green") })
                    return
                }
            }
        })
    }

    sendEmbed(EmbedContent: EmbedContent) {
        const embed = new EmbedBuilder()
            .setTitle(EmbedContent.title)
            .setColor(`#${EmbedContent.hexColor}`)
            .setDescription(EmbedContent.description.join("\n"))
            .setFooter({ text: EmbedContent.footer.text, iconURL: EmbedContent.footer.imageURL })
        const channel = this.Bot.channels.cache.get(Config.Discord.logChannelId) as TextChannel
        try {
            channel?.send({ embeds: [embed] })
        } catch (e) {
            if (e) {
                return Console.log(`Couldn't send message: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green")
            }
        }
    }

    login() {
        try {
            this.Bot.login(Config.Discord.clientToken)
        } catch (e) {
            if (e) {
                return Console.log(`Couldn't log in to Discord API: ${Console.wrapText(Config.Colors.Discord, `${e}`)}`, `Discord`, Config.Colors.Discord, Config.Server.serverType === "green")
            }
        }
    }
}

export default Discord;