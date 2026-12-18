import dotenv from "dotenv";
import mongoose from "mongoose";
import User from "./src/models/user.model.js";

dotenv.config({path: "./src/config/.env" })

async function run() {
await mongoose.connect(process.env.DB_CONNECTION_SECRET);

const filter={isEmailVerified:{$exists:true}}

const count =await User.collection.countDocuments(filter);

console.log(`Users to Update ${count}`)
if (process.argv.includes("--yes")){
    console.log(await User.collection.updateMany(filter, { $set: { isEmailVerified: false } }));
}
await mongoose.disconnect();
process.exit(0);
}

run().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect();
  process.exit(1);
});