#!/bin/bash

echo "🔄 WhatsApp Implementation Switcher"
echo "===================================="
echo ""
echo "Choose implementation:"
echo "1) Baileys (No Puppeteer) ⭐ RECOMMENDED - Currently working!"
echo "2) WPPConnect (Better Puppeteer) - Needs installation"
echo "3) whatsapp-web.js (Original) - Has execution context errors"
echo ""
read -p "Enter choice [1-3]: " choice

case $choice in
  1)
    echo "✅ Switching to Baileys..."
    sed -i '' 's/require(".*\/utils\/whatsappSender[^"]*")/require("..\/utils\/whatsappSenderBaileys")/g' controllers/messageController.js
    echo "✅ Updated to Baileys"
    ;;
  2)
    echo "📦 Checking if WPPConnect is installed..."
    if ! npm list @wppconnect-team/wppconnect >/dev/null 2>&1; then
      echo "📦 Installing WPPConnect..."
      npm install @wppconnect-team/wppconnect
    fi
    echo "✅ Switching to WPPConnect..."
    sed -i '' 's/require(".*\/utils\/whatsappSender[^"]*")/require("..\/utils\/whatsappSenderWPP")/g' controllers/messageController.js
    echo "✅ Updated to WPPConnect"
    ;;
  3)
    echo "⚠️  Switching to whatsapp-web.js (may have errors)..."
    sed -i '' 's/require(".*\/utils\/whatsappSender[^"]*")/require("..\/utils\/whatsappSender")/g' controllers/messageController.js
    echo "✅ Updated to whatsapp-web.js"
    ;;
  *)
    echo "❌ Invalid choice"
    exit 1
    ;;
esac

echo ""
echo "🔄 Resetting sessions..."
./reset-whatsapp.sh

echo ""
echo "🚀 Starting server..."
npm start




