import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import multer from "multer";
import Database from "better-sqlite3";
import jwt from "jsonwebtoken";
import argon2 from "argon2";
import * as QRCode from "qrcode";
import cron from "node-cron";
import os from "os";
import https from "https";
import selfsigned from "selfsigned";
import { fileURLToPath } from "url";
import { dirname } from "path";
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const baseDataPath = process.env.USER_DATA_PATH || __dirname;
if (process.env.USER_DATA_PATH) {
    if (!fs.existsSync(baseDataPath)) {
        fs.mkdirSync(baseDataPath, { recursive: true });
    }
}
const dbPath = path.resolve(baseDataPath, "imagetran.db");
const db = new Database(dbPath);
const logDir = path.resolve(baseDataPath, "logs");
if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
}
function getLocalIp() {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        const networkInterface = interfaces[name];
        if (!networkInterface)
            continue;
        for (const iface of networkInterface) {
            if (iface.family === "IPv4" && !iface.internal) {
                return iface.address;
            }
        }
    }
    return "127.0.0.1";
}
// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS api_keys (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    storage_path TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    level TEXT NOT NULL,
    message TEXT NOT NULL,
    timestamp INTEGER NOT NULL
  );
`);
// Default config
const setConfig = (key, value) => {
    db.prepare("INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)").run(key, value);
};
const getConfig = (key) => {
    const row = db.prepare("SELECT value FROM config WHERE key = ?").get(key);
    return row ? row.value : null;
};
// Initialize default values
if (!getConfig("admin_password_hash")) {
    argon2.hash("admin").then(hash => setConfig("admin_password_hash", hash));
}
if (!getConfig("jwt_secret")) {
    setConfig("jwt_secret", Math.random().toString(36).substring(2, 15));
}
if (!getConfig("server_port")) {
    setConfig("server_port", "3000");
}
if (!getConfig("restart_schedule")) {
    // Default: empty (no schedule)
    setConfig("restart_schedule", JSON.stringify({ enabled: false, time: "04:00", days: [] }));
}
if (!getConfig("use_https")) {
    setConfig("use_https", "true");
}
const log = (level, message) => {
    console.log(`[${level}] ${message}`);
    db.prepare("INSERT INTO logs (level, message, timestamp) VALUES (?, ?, ?)").run(level, message, Date.now());
};
async function startServer() {
    const app = express();
    const PORT = parseInt(getConfig("server_port") || "3000", 10);
    log("INFO", `Starting server in ${process.env.NODE_ENV || 'development'} mode`);
    log("INFO", `Current working directory: ${process.cwd()}`);
    log("INFO", `Database path: ${dbPath}`);
    app.use(express.json());
    // Auth Middleware
    const auth = (req, res, next) => {
        const token = req.headers.authorization?.split(" ")[1];
        if (!token)
            return res.status(401).json({ message: "Unauthorized" });
        try {
            const secret = getConfig("jwt_secret");
            jwt.verify(token, secret);
            next();
        }
        catch (e) {
            res.status(401).json({ message: "Invalid token" });
        }
    };
    // --- API Routes ---
    // Auth
    app.post("/api/auth/login", async (req, res) => {
        const { password } = req.body;
        const hash = getConfig("admin_password_hash");
        if (!hash)
            return res.status(500).json({ message: "Server not initialized" });
        if (await argon2.verify(hash, password)) {
            const secret = getConfig("jwt_secret");
            const token = jwt.sign({ admin: true }, secret, { expiresIn: "24h" });
            res.json({ token });
        }
        else {
            res.status(401).json({ message: "Invalid password" });
        }
    });
    // API Keys
    app.get("/api/keys", auth, (req, res) => {
        const keys = db.prepare("SELECT * FROM api_keys ORDER BY created_at DESC").all();
        res.json(keys);
    });
    app.post("/api/keys", auth, (req, res) => {
        const { label, storage_path } = req.body;
        const id = Math.random().toString(36).substring(2, 15);
        db.prepare("INSERT INTO api_keys (id, label, storage_path, created_at) VALUES (?, ?, ?, ?)").run(id, label, storage_path, Date.now());
        log("INFO", `Created API Key: ${label} (${id})`);
        res.json({ id, label, storage_path });
    });
    app.delete("/api/keys/:id", auth, (req, res) => {
        try {
            const result = db.prepare("DELETE FROM api_keys WHERE id = ?").run(req.params.id);
            if (result.changes > 0) {
                log("INFO", `Deleted API Key: ${req.params.id}`);
                res.json({ success: true });
            }
            else {
                log("WARN", `Delete failed: API Key ${req.params.id} not found`);
                res.status(404).json({ message: "找不到該 API Key" });
            }
        }
        catch (err) {
            log("ERROR", `Delete API Key failed: ${err}`);
            res.status(500).json({ message: "伺服器內部錯誤" });
        }
    });
    // Upload
    const storage = multer.diskStorage({
        destination: (req, file, cb) => {
            const key = req.query.key;
            const apiKey = db.prepare("SELECT storage_path FROM api_keys WHERE id = ?").get(key);
            if (!apiKey)
                return cb(new Error("Invalid API Key"), "");
            const uploadDir = apiKey.storage_path;
            if (!fs.existsSync(uploadDir)) {
                fs.mkdirSync(uploadDir, { recursive: true });
            }
            cb(null, uploadDir);
        },
        filename: (req, file, cb) => {
            const ext = path.extname(file.originalname);
            cb(null, `img_${Date.now()}${ext}`);
        }
    });
    const upload = multer({ storage });
    app.post("/api/upload", upload.single("file"), (req, res) => {
        const key = req.query.key;
        log("INFO", `Image uploaded via key: ${key}`);
        res.json({ success: true, filename: req.file?.filename });
    });
    // Status & Logs
    app.get("/api/status", auth, (req, res) => {
        try {
            const restartSchedule = JSON.parse(getConfig("restart_schedule") || "{}");
            const dbSize = fs.existsSync(dbPath) ? fs.statSync(dbPath).size : 0;
            res.json({
                status: "running",
                uptime: process.uptime(),
                db_size: dbSize,
                platform: process.platform,
                port: getConfig("server_port") || PORT.toString(),
                use_https: getConfig("use_https") === "true",
                restart_schedule: restartSchedule
            });
        }
        catch (err) {
            log("ERROR", `Status API failed: ${err}`);
            res.status(500).json({ message: "Internal Server Error" });
        }
    });
    // Settings APIs
    app.post("/api/settings/password", auth, async (req, res) => {
        const { oldPassword, newPassword } = req.body;
        const hash = getConfig("admin_password_hash");
        if (await argon2.verify(hash, oldPassword)) {
            const newHash = await argon2.hash(newPassword);
            setConfig("admin_password_hash", newHash);
            log("INFO", "Admin password updated");
            res.json({ success: true });
        }
        else {
            res.status(401).json({ message: "舊密碼錯誤" });
        }
    });
    app.post("/api/settings/port", auth, (req, res) => {
        const { port } = req.body;
        if (port < 1024 || port > 65535) {
            return res.status(400).json({ message: "無效的連接埠 (1024-65535)" });
        }
        setConfig("server_port", port.toString());
        log("INFO", `Server port updated to ${port}. Restart required to apply.`);
        res.json({ success: true, message: "連接埠已更新，請手動重啟服務以套用變更。" });
    });
    app.post("/api/settings/restart-schedule", auth, (req, res) => {
        const { enabled, time, days } = req.body;
        const schedule = { enabled, time, days };
        setConfig("restart_schedule", JSON.stringify(schedule));
        setupRestartJob(schedule);
        log("INFO", `Restart schedule updated: ${enabled ? "Enabled at " + time : "Disabled"}`);
        res.json({ success: true });
    });
    app.post("/api/settings/https", auth, (req, res) => {
        const { enabled } = req.body;
        setConfig("use_https", enabled ? "true" : "false");
        log("INFO", `HTTPS setting updated: ${enabled ? "Enabled" : "Disabled"}. Restart required.`);
        res.json({ success: true, message: "HTTPS 設定已更新，請重啟服務以套用。" });
    });
    let restartJob = null;
    const setupRestartJob = (schedule) => {
        if (restartJob)
            restartJob.stop();
        if (!schedule.enabled)
            return;
        const [hour, minute] = schedule.time.split(":");
        const dayString = schedule.days.length > 0 ? schedule.days.join(",") : "*";
        const cronExpression = `${minute} ${hour} * * ${dayString}`;
        restartJob = cron.schedule(cronExpression, () => {
            log("WARN", "Scheduled restart triggered...");
            process.exit(0); // Assuming process manager will restart it
        });
    };
    // Initial setup
    setupRestartJob(JSON.parse(getConfig("restart_schedule") || '{"enabled":false}'));
    app.get("/api/logs", auth, (req, res) => {
        const logs = db.prepare("SELECT * FROM logs ORDER BY timestamp DESC LIMIT 100").all();
        res.json(logs);
    });
    // QR Code
    app.get("/api/qr/:id", async (req, res) => {
        const id = req.params.id;
        const localIp = getLocalIp();
        const useHttps = getConfig("use_https") === "true";
        const protocol = useHttps ? "https" : "http";
        const appUrl = process.env.APP_URL || `${protocol}://${localIp}:${getConfig("server_port")}`;
        const uploadUrl = `${appUrl}/?key=${id}`;
        try {
            const qrDataUrl = await QRCode.toDataURL(uploadUrl);
            res.json({ qr_data_url: qrDataUrl, upload_url: uploadUrl });
        }
        catch (err) {
            log("ERROR", `QR Generation failed: ${err}`);
            res.status(500).json({ message: "QR Generation failed" });
        }
    });
    // Catch-all for API routes
    app.use("/api", (req, res) => {
        res.status(404).json({ message: "API route not found" });
    });
    // --- Vite / Static Files ---
    if (process.env.NODE_ENV !== "production") {
        const vite = await createViteServer({
            server: { middlewareMode: true },
            appType: "spa",
        });
        app.use(vite.middlewares);
    }
    else {
        app.use(express.static(path.join(__dirname, "dist")));
        app.get("*", (req, res) => {
            res.sendFile(path.join(__dirname, "dist", "index.html"));
        });
    }
    const useHttps = getConfig("use_https") === "true";
    const localIp = getLocalIp();
    if (useHttps && !process.env.APP_URL) {
        const certPath = path.resolve(__dirname, "cert.pem");
        const keyPath = path.resolve(__dirname, "key.pem");
        let certs;
        if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
            certs = {
                key: fs.readFileSync(keyPath),
                cert: fs.readFileSync(certPath)
            };
        }
        else {
            log("INFO", "Generating self-signed certificate...");
            const attrs = [{ name: 'commonName', value: localIp }];
            // Use any to bypass type issues with different selfsigned versions
            const pems = await selfsigned.generate(attrs, { days: 365 });
            fs.writeFileSync(keyPath, pems.private);
            fs.writeFileSync(certPath, pems.cert);
            certs = {
                key: pems.private,
                cert: pems.cert
            };
        }
        https.createServer(certs, app).listen(PORT, "0.0.0.0", () => {
            log("INFO", `ImageTran Secure Server running on https://localhost:${PORT}`);
            log("INFO", `Local network access: https://${localIp}:${PORT}`);
            log("WARN", "Note: You will see a browser warning because this is a self-signed certificate. Please click 'Advanced' and 'Proceed'.");
        });
    }
    else {
        app.listen(PORT, "0.0.0.0", () => {
            log("INFO", `ImageTran Server running on http://localhost:${PORT}`);
            log("INFO", `Local network access: http://${localIp}:${PORT}`);
        });
    }
}
startServer().catch(err => {
    console.error("Failed to start server:", err);
});
