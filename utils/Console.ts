class Console {
    constructor() {}

    log(message: String, prefixTitle: String, color: Number, isGreenServer: boolean) {
        console.log(`[${this.wrapText(isGreenServer ? 82 : 69, "LOG")}] [${this.wrapText(color, prefixTitle)}] ${message}`)
    }

    wrapText(color: Number, text: String) {
        return `\x1b[38;5;${color}m${text}\x1b[0m`
    }
}

export default Console;