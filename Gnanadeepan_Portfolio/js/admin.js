
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

import {
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
} from "./supabase-config.js";

// Initialize Supabase
const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

// Get HTML elements
const loginForm = document.getElementById("admin-login-form");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const loginButton = document.getElementById("login-button");
const loginMessage = document.getElementById("login-message");

// Handle admin login
loginForm.addEventListener("submit", async (event) => {

  event.preventDefault();

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  loginMessage.textContent = "Signing in...";
  loginButton.disabled = true;
  loginButton.textContent = "Please wait...";

  try {

    // Authenticate user with Supabase
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email,
      password: password
    });

    if (error) {
      throw error;
    }

    if (!data.session) {
      throw new Error("Login session could not be created.");
    }

    loginMessage.textContent = "Login successful. Verifying access...";

    // Redirect to dashboard
    window.location.href = "./dashboard.html";

  } catch (error) {

    loginMessage.textContent = error.message;
    loginMessage.style.color = "#dc2626";

    loginButton.disabled = false;
    loginButton.textContent = "Sign In";

  }

});
