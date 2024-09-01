import mongoose from "mongoose"
import { Console } from "../Index";
import Config from "../Config.json"

const UserSchema = new mongoose.Schema({
    name: String,
    key: String,
    role: String,
    suspended: Boolean
})

class Database {
    private Mongo: void | mongoose.Mongoose | undefined;

    constructor() {
        this.Mongo
    }

    async createSession() {
       mongoose.connect("mongodb+srv://honzawashere:aHMh5iEzDfnFxYrT@download-bohnice-wtf.irpyjgl.mongodb.net/web").catch(e => {
        if(e) {
            Console.log(`Cannot connect: ${Console.wrapText(Config.Colors.Mongo, e)}`, `MongoDB`, Config.Colors.Mongo, Config.Server.serverType === "green")
        }
       }).then((mongo) => {
        this.Mongo = mongo
        Console.log(`Connected!`, `MongoDB`, Config.Colors.Mongo, Config.Server.serverType === "green")
       })
    }

    async createUser(name: String, key: String, role: String, suspended: Boolean) {
        const userModel = mongoose.model("User", UserSchema)
        const user = await userModel.create({ name, key, role, suspended, downloads: 0 })
        return user.save()
    }

    async getUser(key: string) {
        const userModel = mongoose.model("User", UserSchema)
        return await userModel.findOne({ key })
    }

    async getUserByUsername(name: string) {
        const userModel = mongoose.model("User", UserSchema)
        return await userModel.findOne({ name })
    }

    async updateUser(key: string, update: any) {
        const userModel = mongoose.model("User", UserSchema)
        return await userModel.findOneAndUpdate({ key }, update, { new: true })
    }

    async deleteUser(key: string) {
        const userModel = mongoose.model("User", UserSchema)
        return await userModel.findOneAndDelete({ key })
    }
}

export default Database;