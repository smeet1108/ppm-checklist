// public/js/main.js
import { SignaturePad } from './signature-pad.js';
import { getVal, getRadioVal, getToday, getNowTime, getSpareParts } from './utils.js';

// 1. Initialize defaults
document.getElementById('date').value = getToday();
document.getElementById('time').value = getNowTime();
document.getElementById('startTime').value = getNowTime();

// 2. Initialize Signatures
const techPad = new SignaturePad('techSignatureCanvas', 'techSignatureHint');
const supPad = new SignaturePad('supSignatureCanvas', 'supSignatureHint');

// 3. Clear Buttons
document.getElementById('clearTechBtn').addEventListener('click', () => techPad.clear());
document.getElementById('clearSupBtn').addEventListener('click', () => supPad.clear());

// 4. Form Submission
document.getElementById('ppmForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  // Validation
  if (techPad.isEmpty()) {
    alert("Technician signature is required.");
    return;
  }

  const btn = document.getElementById('submitBtn');
  btn.disabled = true;
  btn.textContent = "Processing...";

  try {
    // Collect all data using our utility functions
    const formData = {
      header: {
        taskId: getVal('taskId'),
        date: getVal('date'),
        client: getVal('client'),
        time: getVal('time'),
        location: getVal('location'),
        reportedBy: getVal('reportedBy'),
        area: getVal('area'),
        discipline: getVal('discipline'),
        serviceType: getRadioVal('serviceType'),
        assetDetails: getVal('assetDetails'),
      },
      action: {
        actionTaken: getVal('actionTaken'),
        startTime: getVal('startTime'),
        endTime: getVal('endTime'),
        furtherAction: getVal('furtherAction'),
      },
      spareParts: {
        foc: getSpareParts('focTable'),
        chargeable: getSpareParts('chgTable'),
      },
      signatures: {
        techName: getVal('techName'),
        supName: getVal('supName'),
        techBlob: await techPad.toBlob(),
        supBlob: supPad.isEmpty() ? null : await supPad.toBlob(),
      }
    };

    console.log("=== FORM DATA EXTRACTED ===");
    console.log(formData);
    
    // Demonstrate that the Blobs are real files
    console.log("Tech Signature File Size:", formData.signatures.techBlob.size, "bytes");

    alert("Data collected successfully! Check the browser console (F12) to see the extracted JSON.");
    
  } catch (error) {
    console.error("Error processing form:", error);
    alert("An error occurred. Check the console.");
  } finally {
    btn.disabled = false;
    btn.textContent = "Submit Job Card";
  }
});