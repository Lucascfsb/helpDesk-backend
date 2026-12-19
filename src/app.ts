import express from "express";
import { routes } from "./routes";
import fs from "fs";
import { errorHandling } from "./middlewares/errorHandling";
import { UPLOAD_CONFIG } from "@/configs/upload";
import cors from "cors";

const app = express();

app.use(express.json());

const allowedOrigins = [
  "http://localhost:5173",
  ...(process.env.FRONTEND_URL
    ? process.env.FRONTEND_URL.split(",").map((s) => s.trim())
    : []),
];

app.use(
  cors({
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

app.use("/files", express.static(UPLOAD_CONFIG.UPLOADS_FOLDER));
app.use(routes);
app.use(errorHandling);

export { app };
