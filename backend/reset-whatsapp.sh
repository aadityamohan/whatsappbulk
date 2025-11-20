#!/bin/bash

echo "🔄 Resetting WhatsApp Connection..."

# Stop any running node processes
echo "Stopping running processes..."
pkill -f "node.*server.js" || true

# Clear WhatsApp Web.js auth folder
echo "Clearing WhatsApp Web.js session..."
rm -rf .wwebjs_auth
rm -rf .wwebjs_cache

# Clear Baileys auth folder
echo "Clearing Baileys session..."
rm -rf baileys_auth

# Clear uploads and QR code
echo "Clearing QR codes..."
rm -rf ../uploads/qr.txt

# Clear node modules cache (optional)
echo "Clearing node cache..."
rm -rf node_modules/.cache

echo "✅ Reset complete! You can now restart the server."
echo "Run: npm start"




