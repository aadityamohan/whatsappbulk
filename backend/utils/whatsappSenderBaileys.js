const {
  makeWASocket,
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
} = require("@whiskeysockets/baileys");
const P = require("pino");
const path = require("path");
const fs = require("fs");
const qrcode = require("qrcode-terminal");

class BaileysWhatsAppSender {
  constructor() {
    this.sock = null;
    this.isReady = false;
    this.initializeConnection();
  }

  async initializeConnection() {
    const authFolder = path.join(__dirname, "../../baileys_auth");

    // Create auth folder if it doesn't exist
    if (!fs.existsSync(authFolder)) {
      fs.mkdirSync(authFolder, { recursive: true });
    }

    const { state, saveCreds } = await useMultiFileAuthState(authFolder);
    const { version } = await fetchLatestBaileysVersion();

    this.sock = makeWASocket({
      version,
      auth: state,
      logger: P({ level: "warn" }),
      printQRInTerminal: false,
      browser: ["WhatsApp Bulk Sender", "Chrome", "1.0.0"],
    });

    this.sock.ev.on("connection.update", (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        console.log("\n📱 SCAN THIS QR CODE WITH WHATSAPP:");
        console.log(
          "Open WhatsApp > Settings > Linked Devices > Link a Device\n"
        );
        qrcode.generate(qr, { small: true });
      }

      if (connection === "close") {
        const shouldReconnect =
          lastDisconnect?.error?.output?.statusCode !==
          DisconnectReason.loggedOut;
        console.log(
          "Connection closed due to",
          lastDisconnect?.error,
          ", reconnecting:",
          shouldReconnect
        );

        if (shouldReconnect) {
          setTimeout(() => this.initializeConnection(), 5000);
        }
      } else if (connection === "open") {
        console.log("✅ Connected to WhatsApp Web!");
        this.isReady = true;
      }
    });

    this.sock.ev.on("creds.update", saveCreds);
  }

  async sendMessage(phone, message, mediaUrl = null) {
    try {
      if (!this.isReady) {
        console.log("⏳ Waiting for WhatsApp to be ready...");
        const ready = await this.waitForReady();
        if (!ready) {
          throw new Error("WhatsApp not connected. Please scan QR code first.");
        }
      }

      // Format phone for Baileys
      let formattedPhone = phone.replace(/[^\d]/g, "");
      if (!formattedPhone.includes("@")) {
        formattedPhone = formattedPhone + "@s.whatsapp.net";
      }

      console.log(`📤 Sending message to ${formattedPhone}`);

      // Check if number is registered on WhatsApp
      const isRegistered = await this.checkNumber(phone);
      if (!isRegistered) {
        console.log(`❌ Number ${phone} is not on WhatsApp`);
        return {
          success: false,
          error: "Number not registered on WhatsApp",
          timestamp: new Date(),
        };
      }

      let result;

      if (mediaUrl) {
        // Send with media
        const fs = require("fs");
        const mediaBuffer = fs.readFileSync(mediaUrl);
        const mimeType = this.getMimeType(mediaUrl);

        if (mimeType.startsWith("image/")) {
          result = await this.sock.sendMessage(formattedPhone, {
            image: mediaBuffer,
            caption: message,
          });
        } else if (mimeType.startsWith("video/")) {
          result = await this.sock.sendMessage(formattedPhone, {
            video: mediaBuffer,
            caption: message,
          });
        } else {
          result = await this.sock.sendMessage(formattedPhone, {
            document: mediaBuffer,
            caption: message,
            fileName: path.basename(mediaUrl),
          });
        }
      } else {
        // Send text only
        result = await this.sock.sendMessage(formattedPhone, {
          text: message,
        });
      }

      console.log(`✅ Message sent to ${phone}`);

      return {
        success: true,
        messageId: result.key.id,
        timestamp: new Date(result.messageTimestamp * 1000),
        status: "sent",
      };
    } catch (error) {
      console.error(`❌ Error sending message to ${phone}:`, error.message);
      return {
        success: false,
        error: error.message,
        timestamp: new Date(),
      };
    }
  }

  getMimeType(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const mimeTypes = {
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
      ".gif": "image/gif",
      ".mp4": "video/mp4",
      ".pdf": "application/pdf",
    };
    return mimeTypes[ext] || "application/octet-stream";
  }

  async checkNumber(phone) {
    try {
      if (!this.isReady) return false;

      let formattedPhone = phone.replace(/[^\d]/g, "");
      const [result] = await this.sock.onWhatsApp(formattedPhone);

      return result?.exists || false;
    } catch (error) {
      console.error("Error checking number:", error);
      return false;
    }
  }

  async waitForReady(timeout = 30000) {
    const startTime = Date.now();
    while (!this.isReady && Date.now() - startTime < timeout) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    return this.isReady;
  }

  async getStatus() {
    return {
      connected: this.isReady,
      status: this.isReady ? "ready" : "disconnected",
      timestamp: new Date(),
    };
  }

  async disconnect() {
    if (this.sock) {
      try {
        await this.sock.logout();
        this.isReady = false;
        console.log("✅ Disconnected from WhatsApp");
      } catch (error) {
        console.error("Error disconnecting:", error);
      }
    }
  }
}

module.exports = new BaileysWhatsAppSender();
