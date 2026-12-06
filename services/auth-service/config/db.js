import mongoose from "mongoose";
import env from "./env.js";

const connectToMongoDB = async () => {
  await mongoose.connect(env.mongoUri);
  console.log("[auth-service] Connected to MongoDB");
};

export default connectToMongoDB;
