const { Client, LocalAuth, MessageMedia } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");
const fs = require("fs");
const path = require("path");

class WhatsAppSender {
  constructor() {
    this.client = null;
    this.isReady = false;
    this.isInitializing = false;
    this.initializeClient();
  }

  initializeClient() {
    if (this.isInitializing) {
      console.log("⚠️ Already initializing, skipping...");
      return;
    }

    this.isInitializing = true;
    console.log("Initializing WhatsApp client...");

    // Clean up old client if exists
    if (this.client) {
      try {
        this.client.removeAllListeners();
        this.client.destroy().catch(() => {});
      } catch (e) {
        // Ignore cleanup errors
      }
    }

    // Create client with optimized settings to avoid context destruction
    this.client = new Client({
      authStrategy: new LocalAuth({
        dataPath: path.join(__dirname, "../../.wwebjs_auth"),
        clientId: "whatsapp-bulk-sender",
      }),
      puppeteer: {
        headless: true,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-accelerated-2d-canvas",
          "--no-first-run",
          "--no-zygote",
          "--single-process",
          "--disable-gpu",
          "--disable-web-security",
          "--disable-features=IsolateOrigins,site-per-process",
          "--disable-blink-features=AutomationControlled",
        ],
        timeout: 0,
      },
      // Disable webVersionCache to prevent loading issues
      webVersionCache: {
        type: "none",
      },
      authTimeoutMs: 0,
    });

    // Set up event handlers
    this.setupEventHandlers();

    // Initialize with error handling
    console.log("🔄 Starting WhatsApp client initialization...");
    this.client
      .initialize()
      .then(() => {
        console.log("✅ Client initialization started successfully");
        console.log("⏳ Waiting for QR code or authentication...");
        this.isInitializing = false;
      })
      .catch((err) => {
        console.error("❌ Failed to initialize client:", err.message);
        console.error("Error details:", err);
        this.isInitializing = false;
        // Retry after delay
        setTimeout(() => {
          console.log("🔄 Retrying initialization in 10 seconds...");
          this.initializeClient();
        }, 10000);
      });
  }

  setupEventHandlers() {
    // QR Code generation
    this.client.on("qr", (qr) => {
      console.log("\n" + "=".repeat(50));
      console.log("📱 SCAN THIS QR CODE WITH WHATSAPP:");
      console.log("Open WhatsApp → Settings → Linked Devices → Link a Device");
      console.log("=".repeat(50) + "\n");
      
      // Generate QR code in terminal
      try {
        qrcode.generate(qr, { small: true });
        console.log("\n" + "=".repeat(50));
        console.log("QR Code displayed above ↑");
        console.log("=".repeat(50) + "\n");
      } catch (qrError) {
        console.error("Failed to generate QR in terminal:", qrError.message);
        console.log("QR String:", qr.substring(0, 50) + "...");
      }

      // Save QR for web display
      try {
        const qrPath = path.join(__dirname, "../../uploads/qr.txt");
        fs.mkdirSync(path.dirname(qrPath), { recursive: true });
        fs.writeFileSync(qrPath, qr);
        console.log("✅ QR code saved to:", qrPath);
      } catch (e) {
        console.error("❌ Failed to save QR:", e.message);
      }
    });

    // Client ready
    this.client.on("ready", () => {
      console.log("✅ WhatsApp client is ready!");
      this.isReady = true;
      this.isInitializing = false;
    });

    // Authentication successful
    this.client.on("authenticated", () => {
      console.log("✅ Authentication successful");
    });

    // Authentication failure
    this.client.on("auth_failure", (msg) => {
      console.error("❌ Authentication failed:", msg);
      this.isReady = false;
      this.isInitializing = false;
    });

    // Disconnection - DON'T auto-retry if logged out
    this.client.on("disconnected", (reason) => {
      console.log("❌ Client disconnected:", reason);
      this.isReady = false;
      this.isInitializing = false;

      // Only reconnect if not logged out
      if (reason !== "LOGOUT" && reason !== "NAVIGATION") {
        console.log("🔄 Reconnecting in 10 seconds...");
        setTimeout(() => this.initializeClient(), 10000);
      } else {
        console.log(
          "⚠️ Logged out or navigation error. Please restart server and scan QR again."
        );
      }
    });

    // Loading screen
    this.client.on("loading_screen", (percent, message) => {
      console.log(`⏳ Loading: ${percent}% - ${message}`);
    });

    // Authentication state change
    this.client.on("authenticated", () => {
      console.log("\n✅ Authentication successful!");
      console.log("✅ WhatsApp is ready - No QR code needed\n");
    });

    // Message received (optional logging)
    this.client.on("message", (msg) => {
      if (msg.body && msg.body.length > 0) {
        console.log(
          `📩 Message from ${msg.from}: ${msg.body.substring(0, 30)}...`
        );
      }
    });
  }

  async waitForReady(timeout = 60000) {
    const startTime = Date.now();
    while (!this.isReady && Date.now() - startTime < timeout) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    return this.isReady;
  }

  async retryOperation(operation, maxRetries = 3, delay = 3000) {
    for (let i = 0; i < maxRetries; i++) {
      try {
        return await operation();
      } catch (error) {
        const isRecoverableError =
          error.message.includes("Execution context was destroyed") ||
          error.message.includes("Target closed") ||
          error.message.includes("Session closed") ||
          error.message.includes("Protocol error");

        if (isRecoverableError && i < maxRetries - 1) {
          console.log(
            `⚠️ Recoverable error, retrying (${i + 1}/${maxRetries})...`
          );
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }
        throw error;
      }
    }
  }

  async sendMessage(phone, message, mediaUrl = null) {
    try {
      if (!this.isReady) {
        console.log("⏳ Waiting for WhatsApp to be ready...");
        const ready = await this.waitForReady();
        if (!ready) {
          throw new Error("WhatsApp client is not ready. Please scan QR code.");
        }
      }

      // Format phone number
      let formattedPhone = phone.replace(/[^\d]/g, "");
      if (!formattedPhone.endsWith("@c.us")) {
        formattedPhone = formattedPhone + "@c.us";
      }

      console.log(`📤 Sending message to ${phone}`);

      // Check if number is registered with retry
      const isRegistered = await this.retryOperation(async () => {
        return await this.client.isRegisteredUser(formattedPhone);
      });

      if (!isRegistered) {
        console.log(`❌ Number ${phone} is not registered on WhatsApp`);
        return {
          success: false,
          error: "Number not registered on WhatsApp",
          timestamp: new Date(),
        };
      }

      // Send message with retry
      const messageResult = await this.retryOperation(async () => {
        if (mediaUrl && fs.existsSync(mediaUrl)) {
          const media = MessageMedia.fromFilePath(mediaUrl);
          return await this.client.sendMessage(formattedPhone, media, {
            caption: message,
          });
        } else {
          return await this.client.sendMessage(formattedPhone, message);
        }
      });

      console.log(`✅ Message sent successfully to ${phone}`);

      return {
        success: true,
        messageId: messageResult.id._serialized,
        timestamp: messageResult.timestamp
          ? new Date(messageResult.timestamp * 1000)
          : new Date(),
        status: "sent",
      };
    } catch (error) {
      console.error(`❌ Error sending to ${phone}:`, error.message);
      return {
        success: false,
        error: error.message,
        timestamp: new Date(),
      };
    }
  }

  async checkNumber(phoneNumber) {
    try {
      if (!this.isReady) {
        await this.waitForReady(10000);
        if (!this.isReady) return false;
      }

      let formattedPhone = phoneNumber.replace(/[^\d]/g, "");
      if (!formattedPhone.endsWith("@c.us")) {
        formattedPhone = formattedPhone + "@c.us";
      }

      const isRegistered = await this.retryOperation(async () => {
        return await this.client.isRegisteredUser(formattedPhone);
      });

      return isRegistered;
    } catch (error) {
      console.error("Error checking number:", error.message);
      return false;
    }
  }

  async getStatus() {
    return {
      connected: this.isReady,
      status: this.isReady ? "ready" : "disconnected",
      initializing: this.isInitializing,
      timestamp: new Date(),
    };
  }

  async disconnect() {
    if (this.client) {
      try {
        await this.client.destroy();
        this.isReady = false;
        this.isInitializing = false;
        console.log("✅ Client disconnected");
      } catch (error) {
        console.error("Error disconnecting:", error.message);
      }
    }
  }
}

module.exports = new WhatsAppSender();
