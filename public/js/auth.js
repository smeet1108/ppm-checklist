import { auth } from './firebase-config.js';
import { signInWithEmailAndPassword, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";

// If already logged in, go to index.html
onAuthStateChanged(auth, (user) => {
  if (user) window.location.href = "index.html";
});

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('email').value;
  const password = document.getElementById('password').value;
  const btn = document.getElementById('loginBtn');
  const errBox = document.getElementById('errorBox');

  btn.disabled = true;
  btn.textContent = "Logging in...";
  errBox.style.display = "none";

  try {
    await signInWithEmailAndPassword(auth, email, password);
    // onAuthStateChanged will redirect automatically
  } catch (error) {
    errBox.textContent = error.message;
    errBox.style.display = "block";
    btn.disabled = false;
    btn.textContent = "Log In";
  }
});