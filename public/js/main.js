import { auth } from './firebase-config.js';
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";
import { SignaturePad } from './signature-pad.js';

// 1. AUTHENTICATION GUARD
const logoutBtn = document.getElementById('logoutBtn');
const userEmailDisplay = document.getElementById('userEmailDisplay');

onAuthStateChanged(auth, (user) => {
  if (!user) {
    // Not logged in -> redirect to login page
    window.location.href = "login.html";
  } else {
    // Logged in
    userEmailDisplay.textContent = `Logged in as: ${user.email}`;
    logoutBtn.style.display = "block";
  }
});

logoutBtn.addEventListener('click', () => {
  signOut(auth);
});

// 2. INITIALIZE SIGNATURE PADS
const techPad = new SignaturePad(
  document.getElementById('techSignatureCanvas'),
  document.getElementById('techSignatureHint')
);

const supPad = new SignaturePad(
  document.getElementById('supSignatureCanvas'),
  document.getElementById('supSignatureHint')
);

// 3. FORM SUBMISSION
document.getElementById('ppmForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  if (techPad.isEmpty()) {
    alert("Technician signature is required.");
    return;
  }

  const btn = document.getElementById('submitBtn');
  btn.disabled = true;
  btn.textContent = "Submitting...";

  // Collect Data (We will send this to Firestore later)
  const formData = {
    taskId: document.getElementById('taskId').value,
    client: document.getElementById('client').value,
    // ... collect other fields as needed
    technicianSignatureBlob: await techPad.toBlob(),
    supervisorSignatureBlob: await supPad.toBlob(),
    submittedBy: auth.currentUser.email
  };

  console.log("Ready to upload:", formData);
  alert("Form validated! Check console for data. Firebase Firestore upload comes next.");
  
  btn.disabled = false;
  btn.textContent = "Submit Job Card";
});