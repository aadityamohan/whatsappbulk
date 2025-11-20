// Messages management module
function initMessagesSection() {
  // Prevent re-initialization if already initialized
  if (window.messagesSectionInitialized) {
    console.log("Messages section already initialized, skipping...");
    return;
  }
  
  console.log("Initializing messages section...");
  const section = document.getElementById("messagesSection");
  section.innerHTML = `
        <div class="form-group">
            <label class="form-label">Message Template</label>
            <select class="form-control" id="templateSelect" onchange="loadTemplate()">
                <option value="">Custom Message</option>
            </select>
        </div>
        
        <div class="form-group">
            <label class="form-label">Message Content</label>
            <textarea class="form-control" id="messageContent" rows="6" 
                placeholder="Type your message here...&#10;&#10;Variables:&#10;{{name}} - Contact name&#10;{{phone}} - Phone number"></textarea>
            <div style="text-align: right; color: #666; font-size: 12px; margin-top: 5px;">
                <span id="charCount">0</span> / 4096 characters
            </div>
        </div>
        
        <div class="form-group">
            <label class="form-label">Attach Image (Optional)</label>
            <div style="display: flex; gap: 10px; align-items: center;" id="imageUploadContainer">
                <input type="file" id="imageInput" accept="image/*" style="display: none;" form="">
                <button type="button" class="btn btn-secondary" id="chooseImageBtn">
                    📷 Choose Image
                </button>
                <button type="button" class="btn btn-danger" id="removeImageBtn" style="display: none;">
                    ❌ Remove Image
                </button>
            </div>
            <div id="imagePreview" style="margin-top: 10px; display: none;">
                <img id="previewImg" src="" alt="Preview" style="max-width: 300px; max-height: 200px; border-radius: 8px; border: 2px solid #ddd;">
                <div style="margin-top: 5px; color: #666; font-size: 12px;" id="imageName"></div>
            </div>
        </div>
        
        <div class="form-group">
            <label class="form-label">Send Delay (seconds)</label>
            <input type="number" class="form-control" id="sendDelay" value="10" min="5" max="60">
        </div>
        
        <div style="display: flex; gap: 10px;">
            <button class="btn btn-primary" onclick="validateMessage()">Validate</button>
            <button class="btn btn-success" onclick="sendBulkMessages()">Send to All Valid</button>
            <button class="btn btn-danger" onclick="stopSending()">Stop</button>
        </div>
        
        <div class="progress" id="progressBar" style="display: none; margin-top: 20px;">
            <div class="progress-bar" id="progressFill" style="width: 0%">0%</div>
        </div>
        
        <div id="messageLog" style="margin-top: 20px;">
            <!-- Message log will appear here -->
        </div>
    `;

  loadTemplates();
  setupMessageHandlers();
  
  // Mark as initialized
  window.messagesSectionInitialized = true;
  console.log("Messages section initialized");
}

// Store selected image
let selectedImageUrl = null;
let isUploading = false;

function setupMessageHandlers() {
  const messageContent = document.getElementById("messageContent");
  messageContent.addEventListener("input", () => {
    document.getElementById("charCount").textContent =
      messageContent.value.length;
  });

  // Setup image upload handlers
  const imageInput = document.getElementById("imageInput");
  const chooseImageBtn = document.getElementById("chooseImageBtn");
  const removeImageBtn = document.getElementById("removeImageBtn");
  const imageUploadContainer = document.getElementById("imageUploadContainer");

  // Prevent any form submission on the container
  if (imageUploadContainer) {
    imageUploadContainer.addEventListener("submit", (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      return false;
    }, true);
  }

  if (imageInput && chooseImageBtn) {
    // Ensure input is NOT in any form
    const checkForm = () => {
      let parent = imageInput.parentElement;
      while (parent) {
        if (parent.tagName === "FORM") {
          console.warn("⚠️ File input is inside a form! Removing form association...");
          imageInput.setAttribute("form", "");
          break;
        }
        parent = parent.parentElement;
      }
    };
    checkForm();
    
    // Check periodically (in case DOM changes)
    setInterval(checkForm, 1000);
    // Button click handler
    chooseImageBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      imageInput.click();
      return false;
    }, false);

    // File input change handler - completely isolated
    const handleFileChange = (e) => {
      console.log("📁 File input change event");
      
      // Prevent ALL default behaviors
      if (e) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
      
      // Clear any form association
      if (imageInput.form) {
        imageInput.form = null;
      }
      
      // Wrap in requestIdleCallback or setTimeout to ensure it's async
      if (window.requestIdleCallback) {
        window.requestIdleCallback(() => {
          handleImageSelect(e);
        });
      } else {
        setTimeout(() => {
          handleImageSelect(e);
        }, 0);
      }
      
      return false;
    };
    
    // Add listener with capture and once options
    imageInput.addEventListener("change", handleFileChange, { 
      capture: true, 
      passive: false,
      once: false 
    });
    
    // Prevent any form-related events
    imageInput.addEventListener("submit", (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      return false;
    }, true);
    
    // Ensure input is not part of any form
    if (imageInput.form) {
      imageInput.removeAttribute("form");
    }
  }

  if (removeImageBtn) {
    removeImageBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      removeImage();
    });
  }
}

async function handleImageSelect(event) {
  console.log("🖼️ Image select handler called");
  
  // Prevent any default behavior
  if (event) {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  }
  
  // Prevent multiple simultaneous uploads
  if (isUploading) {
    console.log("Upload already in progress, ignoring...");
    return false;
  }
  
  // Prevent re-initialization during upload
  if (window.app && window.app.state && window.app.state.isInitializing) {
    console.log("App is initializing, waiting...");
    setTimeout(() => handleImageSelect(event), 100);
    return false;
  }
  
  const fileInput = event ? event.target : document.getElementById("imageInput");
  if (!fileInput) {
    console.error("File input not found");
    return false;
  }
  
  const file = fileInput.files[0];
  
  if (!file) {
    console.log("No file selected");
    return false;
  }

  // Validate file size (10MB max)
  if (file.size > 10 * 1024 * 1024) {
    window.app.showNotification("Image size must be less than 10MB", "error");
    fileInput.value = ""; // Clear the input
    return false;
  }

  // Set uploading flag
  isUploading = true;
  if (window.setImageUploading) {
    window.setImageUploading(true);
  }
  
  // Prevent navigation globally - set BEFORE anything else
  window.preventNav = true;
  console.log("🔒 Navigation locked during upload");
  
  console.log("Starting image upload:", file.name);
  
  // Prevent any navigation with multiple handlers
  const preventNavHandler = (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    e.returnValue = "Image upload in progress";
    return "Image upload in progress";
  };
  
  const preventUnloadHandler = (e) => {
    if (isUploading) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    }
  };
  
  // Store handlers for later removal
  window._preventNavHandler = preventNavHandler;
  window._preventUnloadHandler = preventUnloadHandler;
  
  window.addEventListener("beforeunload", preventNavHandler, { capture: true });
  window.addEventListener("unload", preventUnloadHandler, { capture: true });

  // Show loading state
  const previewDiv = document.getElementById("imagePreview");
  const previewImg = document.getElementById("previewImg");
  const imageName = document.getElementById("imageName");
  const removeBtn = document.getElementById("removeImageBtn");
  
  previewDiv.style.display = "block";
  previewImg.src = "";
  imageName.textContent = "Uploading...";
  removeBtn.style.display = "none";

  // Show preview
  const reader = new FileReader();
  reader.onload = (e) => {
    previewImg.src = e.target.result;
    imageName.textContent = file.name;
    removeBtn.style.display = "inline-block";
  };
  reader.readAsDataURL(file);

  // Upload image to server - completely isolated to prevent any side effects
  try {
    const formData = new FormData();
    formData.append("image", file);

    // Use fetch with explicit options to prevent any navigation or side effects
    console.log("📤 Sending fetch request...");
    const response = await fetch(`${API_URL}/messages/upload-image`, {
      method: "POST",
      body: formData,
      redirect: "manual", // Prevent automatic redirects
      credentials: "same-origin", // Don't send credentials that might trigger auth
      cache: "no-store", // Don't cache
      // Don't set Content-Type header - let browser set it with boundary
    });
    
    console.log("📥 Response received:", response.status, response.type);
    
    // Check for redirect
    if (response.type === "opaqueredirect" || response.redirected) {
      console.error("❌ Response caused redirect! This should not happen.");
      throw new Error("Server response caused redirect");
    }

    // Check response type silently
    const contentType = response.headers.get("content-type");
    const isJson = contentType && contentType.includes("application/json");

    // Check if response is ok before parsing
    if (!response.ok) {
      let errorMessage = "Failed to upload image";
      if (isJson) {
        try {
          const errorJson = await response.json();
          errorMessage = errorJson.error || errorMessage;
        } catch (e) {
          // Ignore JSON parse errors
        }
      } else {
        const errorText = await response.text();
        errorMessage = errorText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    // Parse JSON response only if content type is correct
    let result;
    if (isJson) {
      result = await response.json();
    } else {
      // Fallback: try to parse anyway
      try {
        result = await response.json();
      } catch (e) {
        throw new Error("Invalid response format");
      }
    }
    
    // Success - update state without triggering any other operations
    console.log("✅ Image upload successful:", result.imageUrl);
    
    // Store the result immediately
    selectedImageUrl = result.imageUrl;
    
    // Update UI elements directly without triggering any events
    // Use a microtask to ensure this happens after current execution
    Promise.resolve().then(() => {
      try {
        // Double-check we're not initializing
        if (window.app && window.app.state && window.app.state.isInitializing) {
          console.log("App is initializing, skipping UI update");
          isUploading = false;
          return;
        }
        
        // Get elements fresh to avoid stale references
        const currentImageName = document.getElementById("imageName");
        const currentRemoveBtn = document.getElementById("removeImageBtn");
        
        if (currentImageName) {
          currentImageName.textContent = file.name + " ✓";
        }
        if (currentRemoveBtn) {
          currentRemoveBtn.style.display = "inline-block";
        }
        
        // Show notification without triggering any side effects
        // Delay notification to ensure it doesn't trigger navigation
        setTimeout(() => {
          try {
            if (window.app && window.app.showNotification) {
              window.app.showNotification("Image uploaded successfully", "success");
            }
          } catch (notifError) {
            console.error("Notification error:", notifError);
          }
        }, 100);
        
        // Reset flags after a delay to ensure everything is complete
        setTimeout(() => {
          isUploading = false;
          if (window.setImageUploading) {
            window.setImageUploading(false);
          }
          window.preventNav = false;
          console.log("🔓 Navigation unlocked after upload");
          
          // Remove all navigation prevention handlers
          if (window._preventNavHandler) {
            window.removeEventListener("beforeunload", window._preventNavHandler, { capture: true });
          }
          if (window._preventUnloadHandler) {
            window.removeEventListener("unload", window._preventUnloadHandler, { capture: true });
          }
          window.removeEventListener("beforeunload", preventNavigation, { capture: true });
        }, 1000); // Increased delay to ensure no navigation happens
        
        console.log("✅ Image upload complete, UI updated");
      } catch (uiError) {
        console.error("UI update error (non-critical):", uiError);
        isUploading = false;
        if (window.setImageUploading) {
          window.setImageUploading(false);
        }
        window.removeEventListener("beforeunload", preventNavigation, { capture: true });
      }
    });
    
  } catch (error) {
    // Handle errors completely isolated
    console.error("Image upload error:", error);
    isUploading = false;
    if (window.setImageUploading) {
      window.setImageUploading(false);
    }
    // Delay unlocking navigation on error too
    setTimeout(() => {
      window.preventNav = false;
      console.log("🔓 Navigation unlocked after error");
      
      // Remove all navigation prevention handlers
      if (window._preventNavHandler) {
        window.removeEventListener("beforeunload", window._preventNavHandler, { capture: true });
      }
      if (window._preventUnloadHandler) {
        window.removeEventListener("unload", window._preventUnloadHandler, { capture: true });
      }
      window.removeEventListener("beforeunload", preventNavigation, { capture: true });
    }, 1000);
    
    // Show error notification without triggering reloads
    Promise.resolve().then(() => {
      try {
        if (window.app && window.app.showNotification) {
          window.app.showNotification("Failed to upload image: " + (error.message || "Unknown error"), "error");
        }
        removeImage();
      } catch (notifError) {
        console.error("Notification error (non-critical):", notifError);
        removeImage();
      }
    });
  }
  
  // Prevent any default behavior - return false explicitly
  return false;
}

// Prevent navigation function
function preventNavigation(e) {
  if (isUploading) {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    return false;
  }
}

function removeImage() {
  selectedImageUrl = null;
  isUploading = false;
  const imageInput = document.getElementById("imageInput");
  const previewDiv = document.getElementById("imagePreview");
  const removeBtn = document.getElementById("removeImageBtn");
  const previewImg = document.getElementById("previewImg");
  const imageName = document.getElementById("imageName");
  
  if (imageInput) imageInput.value = "";
  if (previewDiv) previewDiv.style.display = "none";
  if (removeBtn) removeBtn.style.display = "none";
  if (previewImg) previewImg.src = "";
  if (imageName) imageName.textContent = "";
}

async function loadTemplates() {
  // Prevent multiple simultaneous template loads
  if (window.templatesLoading) {
    console.log("Templates already loading, skipping...");
    return;
  }
  
  window.templatesLoading = true;
  console.log("Loading templates...");
  
  try {
    const templates = await window.app.makeAPICall("/messages/templates");
    const select = document.getElementById("templateSelect");

    templates.forEach((template) => {
      const option = document.createElement("option");
      option.value = template.id;
      option.textContent = template.name;
      option.dataset.content = template.content;
      select.appendChild(option);
    });
    console.log("Templates loaded successfully");
  } catch (error) {
    console.error("Failed to load templates:", error);
  } finally {
    window.templatesLoading = false;
  }
}

function loadTemplate() {
  const select = document.getElementById("templateSelect");
  const selected = select.options[select.selectedIndex];

  if (selected.dataset.content) {
    document.getElementById("messageContent").value = selected.dataset.content;
    document.getElementById("charCount").textContent =
      selected.dataset.content.length;
  } else {
    // Clear message when selecting "Custom Message"
    document.getElementById("messageContent").value = "";
    document.getElementById("charCount").textContent = "0";
  }
}

function validateMessage() {
  const message = document.getElementById("messageContent").value;

  if (!message) {
    window.app.showNotification("Please enter a message", "error");
    return;
  }

  const validContacts = window.app.state.contacts.filter(
    (c) => c.status === "valid"
  );

  if (validContacts.length === 0) {
    window.app.showNotification("No valid contacts available", "error");
    return;
  }

  window.app.showNotification(
    `Message validated! Ready to send to ${validContacts.length} contacts`,
    "success"
  );
}

async function sendBulkMessages() {
  const message = document.getElementById("messageContent").value;
  const delay = document.getElementById("sendDelay").value;

  if (!message && !selectedImageUrl) {
    window.app.showNotification("Please enter a message or attach an image", "error");
    return;
  }

  const validContacts = window.app.state.contacts.filter(
    (c) => c.status === "valid" && c.isWhatsAppValid === true
  );

  if (validContacts.length === 0) {
    window.app.showNotification("No valid contacts available", "error");
    return;
  }

  const imageText = selectedImageUrl ? " with image" : "";
  if (!confirm(`Send message${imageText} to ${validContacts.length} contacts?`)) {
    return;
  }

  try {
    window.app.state.sendingInProgress = true;
    document.getElementById("progressBar").style.display = "block";

    const contactIds = validContacts.map((c) => c._id);

    const response = await window.app.makeAPICall("/messages/send-bulk", {
      method: "POST",
      body: JSON.stringify({
        message: message || "", // Allow empty message if only image
        contactIds,
        delay: parseInt(delay),
        mediaUrl: selectedImageUrl || null,
      }),
    });

    window.app.showNotification(response.message, "success");
    simulateProgress(validContacts.length, delay);
  } catch (error) {
    window.app.state.sendingInProgress = false;
    window.app.showNotification("Failed to send messages", "error");
  }
}

function simulateProgress(total, delay) {
  let sent = 0;
  const progressFill = document.getElementById("progressFill");

  const interval = setInterval(() => {
    if (!window.app.state.sendingInProgress || sent >= total) {
      clearInterval(interval);
      window.app.state.sendingInProgress = false;

      if (sent >= total) {
        window.app.showNotification(
          `Completed! ${sent} messages sent`,
          "success"
        );
      }
      return;
    }

    sent++;
    const progress = (sent / total) * 100;
    progressFill.style.width = progress + "%";
    progressFill.textContent = Math.round(progress) + "%";
  }, delay * 1000);
}

function stopSending() {
  window.app.state.sendingInProgress = false;
  window.app.showNotification("Sending stopped", "warning");
}
