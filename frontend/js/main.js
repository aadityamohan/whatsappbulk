// Main application initialization
const API_URL = "http://localhost:3000/api";

// Application state
const appState = {
  contacts: [],
  messages: [],
  currentPage: 1,
  isLoading: false,
  sendingInProgress: false,
  isInitializing: false, // Prevent multiple initializations
};

// Preserve console logs
const originalLog = console.log;
const originalError = console.error;
const originalWarn = console.warn;

console.log = function(...args) {
  originalLog.apply(console, args);
  // Store logs to prevent clearing
  if (!window.consoleLogs) window.consoleLogs = [];
  window.consoleLogs.push({ type: 'log', args, time: Date.now() });
};

console.error = function(...args) {
  originalError.apply(console, args);
  if (!window.consoleLogs) window.consoleLogs = [];
  window.consoleLogs.push({ type: 'error', args, time: Date.now() });
};

console.warn = function(...args) {
  originalWarn.apply(console, args);
  if (!window.consoleLogs) window.consoleLogs = [];
  window.consoleLogs.push({ type: 'warn', args, time: Date.now() });
};

// Global error handler to prevent reloads
window.addEventListener("error", (e) => {
  // Only log actual errors, ignore benign errors
  if (e.error && e.error.message) {
    const errorMsg = e.error.message;
    // Ignore common benign errors
    if (!errorMsg.includes("favicon") && 
        !errorMsg.includes("ResizeObserver") &&
        !errorMsg.includes("Non-Error promise rejection")) {
      console.error("Global error caught:", errorMsg);
    }
  }
  e.preventDefault();
  e.stopPropagation();
  return false;
}, true);

window.addEventListener("unhandledrejection", (e) => {
  // Only log actual errors, ignore benign rejections
  const reason = e.reason;
  if (reason && typeof reason === 'object' && reason.message) {
    const errorMsg = reason.message;
    if (!errorMsg.includes("favicon") && 
        !errorMsg.includes("ResizeObserver")) {
      console.error("Unhandled promise rejection:", errorMsg);
    }
  } else if (reason && typeof reason === 'string') {
    if (!reason.includes("favicon")) {
      console.error("Unhandled promise rejection:", reason);
    }
  }
  e.preventDefault();
  e.stopPropagation();
  return false;
}, true);

// Prevent any location changes
const originalLocationAssign = window.location.assign;
const originalLocationReplace = window.location.replace;
const originalLocationReload = window.location.reload;

window.location.assign = function(url) {
  if (window.preventNav) {
    console.warn("location.assign prevented during upload:", url);
    return;
  }
  return originalLocationAssign.call(window.location, url);
};

window.location.replace = function(url) {
  if (window.preventNav) {
    console.warn("location.replace prevented during upload:", url);
    return;
  }
  return originalLocationReplace.call(window.location, url);
};

window.location.reload = function() {
  if (window.preventNav) {
    console.warn("location.reload prevented during upload");
    return;
  }
  return originalLocationReload.call(window.location);
};

// Prevent any navigation
window.preventNav = false;
const originalPushState = history.pushState;
const originalReplaceState = history.replaceState;

history.pushState = function(...args) {
  if (window.preventNav) {
    console.warn("Navigation prevented during upload");
    return;
  }
  return originalPushState.apply(history, args);
};

history.replaceState = function(...args) {
  if (window.preventNav) {
    console.warn("Navigation prevented during upload");
    return;
  }
  return originalReplaceState.apply(history, args);
};

// Initialize application
document.addEventListener("DOMContentLoaded", () => {
  console.log("WhatsApp Bulk Sender - Educational Version");
  console.log("⚠️ This is for educational purposes only!");

  initializeApp();
  loadContacts();
  setupEventListeners();
});

function initializeApp() {
  // Prevent multiple simultaneous initializations
  if (appState.isInitializing) {
    console.log("App initialization already in progress, skipping...");
    return;
  }
  
  console.log("🚀 Starting app initialization...");
  appState.isInitializing = true;
  
  const app = document.getElementById("app");
  app.innerHTML = `
        <div class="container">
            <div class="header">
                <h1>📱 WhatsApp Bulk Sender - Educational</h1>
                <p>Learn how bulk messaging systems work</p>
            </div>
            
            <div class="warning-banner">
                ⚠️ EDUCATIONAL DEMO - Do not use for actual bulk messaging
            </div>
            
            <div class="main-grid">
                <div class="card">
                    <div class="card-header">
                        <h2 class="card-title">📋 Contacts</h2>
                    </div>
                    <div id="contactsSection"></div>
                </div>
                
                <div class="card">
                    <div class="card-header">
                        <h2 class="card-title">✉️ Messages</h2>
                    </div>
                    <div id="messagesSection"></div>
                </div>
            </div>
            
            <div class="card" style="margin-top: 20px;">
                <div class="card-header">
                    <h2 class="card-title">📊 Statistics</h2>
                </div>
                <div id="statsSection"></div>
            </div>
        </div>
    `;

  // Initialize sections
  console.log("Initializing sections...");
  initContactsSection();
  initMessagesSection();
  initStatsSection();
  
  // Mark initialization as complete
  appState.isInitializing = false;
  console.log("✅ App initialization complete");
}

function setupEventListeners() {
  // Global event listeners
  document.addEventListener("dragover", (e) => e.preventDefault());
  document.addEventListener("drop", (e) => e.preventDefault());
  
  // Prevent page reload during image upload
  let isUploadingImage = false;
  
  // Store original state
  window.addEventListener("beforeunload", (e) => {
    if (isUploadingImage) {
      e.preventDefault();
      e.returnValue = "Image upload in progress. Are you sure you want to leave?";
      return e.returnValue;
    }
  });
  
  // Expose upload state
  window.setImageUploading = (uploading) => {
    isUploadingImage = uploading;
  };
}

async function makeAPICall(endpoint, options = {}) {
  try {
    const response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
      redirect: "manual", // Prevent automatic redirects
    });

    if (!response.ok) {
      // Don't throw for image upload endpoint - let it handle its own errors
      if (endpoint.includes("upload-image")) {
        return response;
      }
      throw new Error(`API Error: ${response.statusText}`);
    }

    return await response.json();
  } catch (error) {
    // Don't show notification for image upload errors - they handle their own
    if (!endpoint.includes("upload-image")) {
      console.error("API Call Failed:", error);
      showNotification("API Error: " + error.message, "error");
    }
    throw error;
  }
}

function showNotification(message, type = "info") {
  const notification = document.createElement("div");
  notification.className = `notification notification-${type}`;
  notification.textContent = message;
  notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 15px 20px;
        background: ${
          type === "error"
            ? "#dc3545"
            : type === "success"
            ? "#28a745"
            : "#17a2b8"
        };
        color: white;
        border-radius: 8px;
        box-shadow: 0 2px 10px rgba(0,0,0,0.2);
        z-index: 1000;
        animation: slideIn 0.3s ease;
    `;

  document.body.appendChild(notification);

  setTimeout(() => {
    notification.remove();
  }, 5000);
}

// Export for use in other modules
window.app = {
  state: appState,
  makeAPICall,
  showNotification,
};
