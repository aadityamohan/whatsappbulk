const wppconnect = require("@wppconnect-team/wppconnect");
const path = require("path");
const fs = require("fs");

class WPPWhatsAppSender {
  constructor() {
    this.client = null;
    this.isReady = false;
    this.initializeClient();
  }

  async initializeClient() {
    console.log("Initializing WPPConnect client...");

    try {
      this.client = await wppconnect.create({
        session: "whatsapp-bulk-sender",
        catchQR: (base64Qr, asciiQR) => {
          console.log("\n📱 SCAN THIS QR CODE WITH WHATSAPP:");
          console.log(
            "Open WhatsApp → Settings → Linked Devices → Link a Device\n"
          );
          console.log(asciiQR);

          // Save QR for web display
          try {
            const qrPath = path.join(__dirname, "../../uploads/qr.txt");
            fs.mkdirSync(path.dirname(qrPath), { recursive: true });
            fs.writeFileSync(qrPath, base64Qr);
          } catch (e) {
            console.error("Failed to save QR:", e.message);
          }
        },
        statusFind: (statusSession, session) => {
          console.log("Status Session:", statusSession);
          console.log("Session name:", session);
        },
        headless: true,
        devtools: false,
        useChrome: false,
        debug: false,
        logQR: true,
        browserArgs: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-gpu",
          "--single-process",
        ],
        disableWelcome: true,
        updatesLog: false,
      });

      this.isReady = true;
      console.log("✅ WPPConnect client is ready!");

      // Set up event listeners
      this.client.onStateChange((state) => {
        console.log("State changed:", state);
        if (state === "CONNECTED") {
          this.isReady = true;
        } else {
          this.isReady = false;
        }
      });
    } catch (error) {
      console.error("❌ Failed to initialize WPPConnect:", error.message);
      this.isReady = false;

      // Retry after delay
      setTimeout(() => {
        console.log("🔄 Retrying initialization...");
        this.initializeClient();
      }, 10000);
    }
  }

  async waitForReady(timeout = 60000) {
    const startTime = Date.now();
    while (!this.isReady && Date.now() - startTime < timeout) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    return this.isReady;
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
      if (!formattedPhone.includes("@")) {
        formattedPhone = formattedPhone + "@c.us";
      }

      console.log(`📤 Sending message to ${phone}`);

      // Check if number is valid
      const isValid = await this.client.checkNumberStatus(formattedPhone);
      if (!isValid || !isValid.canReceiveMessage) {
        console.log(`❌ Number ${phone} cannot receive messages`);
        return {
          success: false,
          error: "Number cannot receive messages",
          timestamp: new Date(),
        };
      }

      let result;

      if (mediaUrl && fs.existsSync(mediaUrl)) {
        // Send with media
        result = await this.client.sendFile(
          formattedPhone,
          mediaUrl,
          path.basename(mediaUrl),
          message
        );
      } else {
        // Send text only
        result = await this.client.sendText(formattedPhone, message);
      }

      console.log(`✅ Message sent successfully to ${phone}`);

      return {
        success: true,
        messageId: result.id,
        timestamp: new Date(),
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
      if (!formattedPhone.includes("@")) {
        formattedPhone = formattedPhone + "@c.us";
      }

      const status = await this.client.checkNumberStatus(formattedPhone);
      return status && status.canReceiveMessage;
    } catch (error) {
      console.error("Error checking number:", error.message);
      return false;
    }
  }

  async getStatus() {
    return {
      connected: this.isReady,
      status: this.isReady ? "ready" : "disconnected",
      timestamp: new Date(),
    };
  }

  async disconnect() {
    if (this.client) {
      try {
        await this.client.close();
        this.isReady = false;
        console.log("✅ Client disconnected");
      } catch (error) {
        console.error("Error disconnecting:", error.message);
      }
    }
  }
}

module.exports = new WPPWhatsAppSender();



