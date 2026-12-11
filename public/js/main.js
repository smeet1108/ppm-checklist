import { SignaturePad } from './signature-pad.js';

// Initialize Signature Pad
const canvas = document.getElementById('signatureCanvas');
const hint = document.getElementById('signatureHint');
const signaturePad = new SignaturePad(canvas, hint);

// Handle Clear Button
document.getElementById('clearSignature').addEventListener('click', () => {
  signaturePad.clear();
});

// Handle Form Submit
document.getElementById('ppmForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  
  if (signaturePad.isEmpty()) {
    alert("Please provide a signature before submitting.");
    return;
  }

  const signatureBlob = await signaturePad.toBlob();
  console.log("Signature Blob ready for Firebase:", signatureBlob);
  alert("Form submitted! Check the console for the signature Blob.");
});