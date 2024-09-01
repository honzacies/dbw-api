import * as express from "express"

const throwErrorResponse = (ErrorMessage: String, Response: express.Response) => {
    Response.json({
        error: ErrorMessage,
        emoji: "https://download.bohnice.wtf/img/sad-kitty.png",
        status: 400
    })
}

const throwPremiumRequest = (Response: express.Response) => {
    Response.json({
        error: `PremiumFeatureError`
    })
}

export {
    throwErrorResponse as throwErrorResponse,
    throwPremiumRequest as throwPremiumRequest
}
