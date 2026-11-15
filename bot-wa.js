const { createServer } = require("node:http");
const { timingSafeEqual } = require("node:crypto");
const path = require("node:path");

const PORT = Number(process.env.WA_BOT_PORT || 3001);
const HOST = "127.0.0.1";
const TOKEN = process.env.WA_BOT_TOKEN;
const AUTH_DIR = process.env.WA_AUTH_DIR || path.join(__dirname, ".baileys-auth");
const MAX_BODY_BYTES = 8 * 1024;

if (!TOKEN) {
  console.error("WA_BOT_TOKEN wajib diatur sebelum bot dijalankan.");
  process.exit(1);
}

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  console.error("WA_BOT_PORT harus berupa nomor port yang valid.");
  process.exit(1);
}

function isAuthorized(request) {
  const authorization = request.headers.authorization || "";
  const supplied = Buffer.from(authorization.replace(/^Bearer\s+/i, ""));
  const expected = Buffer.from(TOKEN);

  return (
    /^Bearer\s+/i.test(authorization) &&
    supplied.length === expected.length &&
    timingSafeEqual(supplied, expected)
  );
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    let size = 0;
    let tooLarge = false;

    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      if (tooLarge) return;
      size += Buffer.byteLength(chunk);
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        reject(Object.assign(new Error("Ukuran permintaan terlalu besar."), { status: 413 }));
        return;
      }
      body += chunk;
    });
    request.on("end", () => {
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(Object.assign(new Error("Body harus berupa JSON yang valid."), { status: 400 }));
      }
    });
    request.on("error", reject);
  });
}

function normalizeWhatsAppNumber(value) {
  if (typeof value !== "string") return null;

  const digits = value.replace(/\D/g, "");
  const normalized = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  return /^62\d{8,13}$/.test(normalized) ? normalized : null;
}

async function main() {
  const [{ default: makeWASocket, useMultiFileAuthState, DisconnectReason, Browsers }, pino, qr] =
    await Promise.all([
      import("@whiskeysockets/baileys"),
      import("pino"),
      import("qrcode-terminal"),
    ]);

  const logger = pino.default({ level: "silent" });
  let socket;
  let connected = false;
  let reconnecting = false;
  let stopping = false;

  async function connect() {
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    socket = makeWASocket({
      auth: state,
      browser: Browsers.ubuntu("Rossy Laundry"),
      logger,
      markOnlineOnConnect: false,
      syncFullHistory: false,
    });

    socket.ev.on("creds.update", saveCreds);
    socket.ev.on("connection.update", async ({ connection, lastDisconnect, qr: qrCode }) => {
      if (qrCode) {
        console.log("Pindai QR ini lewat WhatsApp > Perangkat tertaut:");
        qr.default.generate(qrCode, { small: true });
      }

      if (connection === "open") {
        connected = true;
        console.log("WhatsApp terhubung.");
      }

      if (connection === "close") {
        connected = false;
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        if (stopping || statusCode === DisconnectReason.loggedOut) {
          console.error(
            statusCode === DisconnectReason.loggedOut
              ? "Sesi WhatsApp logout. Hapus sesi lalu pindai QR kembali."
              : "Bot dihentikan."
          );
          return;
        }

        if (!reconnecting) {
          reconnecting = true;
          console.warn("Koneksi terputus; mencoba menyambungkan kembali...");
          try {
            await connect();
          } catch (error) {
            console.error("Gagal menyambungkan kembali:", error);
            setTimeout(() => {
              reconnecting = false;
              connect().catch((retryError) => {
                console.error("Gagal memulai ulang koneksi WhatsApp:", retryError);
              });
            }, 5000);
            return;
          }
          reconnecting = false;
        }
      }
    });
  }

  const server = createServer(async (request, response) => {
    response.setHeader("Content-Type", "application/json; charset=utf-8");

    if (request.method === "GET" && request.url === "/health") {
      response.writeHead(200);
      response.end(JSON.stringify({ connected }));
      return;
    }

    if (request.method !== "POST" || request.url !== "/send") {
      response.writeHead(404);
      response.end(JSON.stringify({ error: "Endpoint tidak ditemukan." }));
      return;
    }

    if (!isAuthorized(request)) {
      response.writeHead(401);
      response.end(JSON.stringify({ error: "Token tidak valid." }));
      return;
    }

    if (!connected || !socket) {
      response.writeHead(503);
      response.end(JSON.stringify({ error: "WhatsApp belum terhubung." }));
      return;
    }

    try {
      const body = await readJson(request);
      const to = normalizeWhatsAppNumber(body?.to);
      const text = typeof body?.text === "string" ? body.text.trim() : "";

      if (!to || !text || text.length > 2000) {
        response.writeHead(400);
        response.end(
          JSON.stringify({ error: "Isi nomor WhatsApp valid dan pesan (maksimal 2000 karakter)." })
        );
        return;
      }

      await socket.sendMessage(`${to}@s.whatsapp.net`, { text });
      response.writeHead(200);
      response.end(JSON.stringify({ sent: true }));
    } catch (error) {
      const status = Number.isInteger(error?.status) ? error.status : 502;
      console.error("Gagal mengirim pesan WhatsApp:", error);
      response.writeHead(status);
      response.end(
        JSON.stringify({
          error: status === 400 || status === 413 ? error.message : "Gagal mengirim pesan.",
        })
      );
    }
  });

  server.listen(PORT, HOST, () => {
    console.log(`Endpoint bot berjalan di http://${HOST}:${PORT}`);
  });
  server.on("error", (error) => {
    console.error("Server bot gagal:", error);
    process.exitCode = 1;
  });

  process.once("SIGINT", () => {
    stopping = true;
    connected = false;
    server.close();
    socket?.end(undefined);
  });
  process.once("SIGTERM", () => {
    stopping = true;
    connected = false;
    server.close();
    socket?.end(undefined);
  });

  await connect();
}

main().catch((error) => {
  console.error("Bot WhatsApp gagal dijalankan:", error);
  process.exitCode = 1;
});
