import express from "express";
import { routes } from "./routes";
import fs from "fs";
import { errorHandling } from "./middlewares/errorHandling";
import { UPLOAD_CONFIG } from "@/configs/upload";
import cors from "cors";

const app = express();

app.use(express.json());

app.use(
  cors({
    origin: ["http://localhost:5173"],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

app.use("/files", express.static(UPLOAD_CONFIG.UPLOADS_FOLDER));
app.use(routes);
app.use(errorHandling);

export { app };
