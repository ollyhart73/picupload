/* ==========================================================
   PicUpload – frontend logic
   ========================================================== */

(function () {
  'use strict';

  // ── DOM references ──────────────────────────────────────────
  const form           = document.getElementById('uploadForm');
  const nameInput      = document.getElementById('name');
  const emailInput     = document.getElementById('email');
  const descInput      = document.getElementById('description');
  const rightsCheck    = document.getElementById('rights');
  const rightsLabel    = document.getElementById('rightsLabel');
  const fileInput      = document.getElementById('fileInput');
  const dropZone       = document.getElementById('dropZone');
  const previewGrid    = document.getElementById('previewGrid');
  const submitBtn      = document.getElementById('submitBtn');
  const btnText        = submitBtn.querySelector('.btn-text');
  const btnSpinner     = submitBtn.querySelector('.btn-spinner');
  const successOverlay = document.getElementById('successOverlay');
  const resetBtn       = document.getElementById('resetBtn');
  const errorToast     = document.getElementById('errorToast');
  const charCount      = document.getElementById('charCount');

  // Year in footer
  document.getElementById('currentYear').textContent = new Date().getFullYear();

  // ── File list (preserves order, allows removal) ─────────────
  let selectedFiles = [];

  // ── Character counter ────────────────────────────────────────
  descInput.addEventListener('input', () => {
    const len = descInput.value.length;
    charCount.textContent = `${len} / 1000 Zeichen`;
    if (len > 1000) {
      charCount.style.color = 'var(--red)';
    } else {
      charCount.style.color = '';
    }
  });

  // ── Drop zone ────────────────────────────────────────────────
  dropZone.addEventListener('click', () => fileInput.click());

  dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });

  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    addFiles(Array.from(e.dataTransfer.files));
  });

  fileInput.addEventListener('change', () => {
    addFiles(Array.from(fileInput.files));
    // Reset input so same file can be re-added after removal
    fileInput.value = '';
  });

  // ── File handling ────────────────────────────────────────────
  const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/tiff'];
  const MAX_SIZE_MB   = 20;
  const MAX_FILES     = 10;

  function addFiles(incoming) {
    const errors = [];

    for (const file of incoming) {
      if (selectedFiles.length >= MAX_FILES) {
        errors.push(`Maximal ${MAX_FILES} Bilder erlaubt.`);
        break;
      }
      if (!ALLOWED_TYPES.includes(file.type)) {
        errors.push(`"${file.name}": Dateityp nicht erlaubt.`);
        continue;
      }
      if (file.size > MAX_SIZE_MB * 1024 * 1024) {
        errors.push(`"${file.name}": Datei zu groß (max. ${MAX_SIZE_MB} MB).`);
        continue;
      }
      // Avoid exact duplicates (name + size + lastModified)
      const isDuplicate = selectedFiles.some(
        f => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified
      );
      if (!isDuplicate) {
        selectedFiles.push(file);
      }
    }

    if (errors.length) showToast(errors.join('\n'));
    renderPreviews();
    clearError('fileError');
  }

  function removeFile(index) {
    selectedFiles.splice(index, 1);
    renderPreviews();
  }

  function renderPreviews() {
    previewGrid.innerHTML = '';

    if (selectedFiles.length === 0) {
      previewGrid.hidden = true;
      return;
    }

    previewGrid.hidden = false;

    selectedFiles.forEach((file, idx) => {
      const item = document.createElement('div');
      item.className = 'preview-item';

      const img = document.createElement('img');
      img.alt = file.name;
      img.src = URL.createObjectURL(file);
      img.onload = () => URL.revokeObjectURL(img.src);

      const nameEl = document.createElement('span');
      nameEl.className = 'preview-name';
      nameEl.textContent = file.name;

      const removeBtn = document.createElement('button');
      removeBtn.className = 'preview-remove';
      removeBtn.setAttribute('aria-label', `${file.name} entfernen`);
      removeBtn.innerHTML = '&times;';
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeFile(idx);
      });

      item.appendChild(img);
      item.appendChild(nameEl);
      item.appendChild(removeBtn);
      previewGrid.appendChild(item);
    });
  }

  // ── Validation ───────────────────────────────────────────────
  function setError(fieldId, message) {
    const el = document.getElementById(fieldId);
    if (el) el.textContent = message;
  }

  function clearError(fieldId) {
    const el = document.getElementById(fieldId);
    if (el) el.textContent = '';
  }

  function markInvalid(input, invalid) {
    if (invalid) {
      input.classList.add('invalid');
    } else {
      input.classList.remove('invalid');
    }
  }

  function validateForm() {
    let valid = true;

    // Name
    if (!nameInput.value.trim()) {
      setError('nameError', 'Bitte geben Sie Ihren Namen ein.');
      markInvalid(nameInput, true);
      valid = false;
    } else {
      clearError('nameError');
      markInvalid(nameInput, false);
    }

    // Email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailInput.value.trim()) {
      setError('emailError', 'Bitte geben Sie Ihre E-Mail-Adresse ein.');
      markInvalid(emailInput, true);
      valid = false;
    } else if (!emailRegex.test(emailInput.value.trim())) {
      setError('emailError', 'Bitte geben Sie eine gültige E-Mail-Adresse ein.');
      markInvalid(emailInput, true);
      valid = false;
    } else {
      clearError('emailError');
      markInvalid(emailInput, false);
    }

    // Description
    if (!descInput.value.trim()) {
      setError('descriptionError', 'Bitte geben Sie eine Bildbeschreibung ein.');
      markInvalid(descInput, true);
      valid = false;
    } else if (descInput.value.length > 1000) {
      setError('descriptionError', 'Die Beschreibung darf maximal 1000 Zeichen lang sein.');
      markInvalid(descInput, true);
      valid = false;
    } else {
      clearError('descriptionError');
      markInvalid(descInput, false);
    }

    // Files
    if (selectedFiles.length === 0) {
      setError('fileError', 'Bitte laden Sie mindestens ein Bild hoch.');
      valid = false;
    } else {
      clearError('fileError');
    }

    // Rights
    if (!rightsCheck.checked) {
      setError('rightsError', 'Bitte bestätigen Sie die Rechteabtretung.');
      rightsLabel.classList.add('invalid');
      valid = false;
    } else {
      clearError('rightsError');
      rightsLabel.classList.remove('invalid');
    }

    return valid;
  }

  // Live validation on blur
  nameInput.addEventListener('blur', () => {
    if (!nameInput.value.trim()) {
      setError('nameError', 'Bitte geben Sie Ihren Namen ein.');
      markInvalid(nameInput, true);
    } else {
      clearError('nameError');
      markInvalid(nameInput, false);
    }
  });

  emailInput.addEventListener('blur', () => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailInput.value.trim()) {
      setError('emailError', 'Bitte geben Sie Ihre E-Mail-Adresse ein.');
      markInvalid(emailInput, true);
    } else if (!emailRegex.test(emailInput.value.trim())) {
      setError('emailError', 'Ungültige E-Mail-Adresse.');
      markInvalid(emailInput, true);
    } else {
      clearError('emailError');
      markInvalid(emailInput, false);
    }
  });

  // ── Form submit ───────────────────────────────────────────────
  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (!validateForm()) return;

    setLoading(true);

    const formData = new FormData();
    formData.append('name',        nameInput.value.trim());
    formData.append('email',       emailInput.value.trim());
    formData.append('description', descInput.value.trim());
    formData.append('rights',      rightsCheck.checked ? 'true' : 'false');
    selectedFiles.forEach(f => formData.append('images', f));

    try {
      const res  = await fetch('/upload', { method: 'POST', body: formData });
      const data = await res.json();

      if (res.ok && data.success) {
        showSuccess();
      } else {
        showToast(data.error || 'Ein Fehler ist aufgetreten.');
      }
    } catch (_) {
      showToast('Netzwerkfehler. Bitte überprüfen Sie Ihre Internetverbindung.');
    } finally {
      setLoading(false);
    }
  });

  // ── UI helpers ────────────────────────────────────────────────
  function setLoading(loading) {
    submitBtn.disabled = loading;
    btnText.hidden     = loading;
    btnSpinner.hidden  = !loading;
  }

  function showSuccess() {
    successOverlay.hidden = false;
    successOverlay.focus();
  }

  resetBtn.addEventListener('click', () => {
    successOverlay.hidden = true;
    form.reset();
    selectedFiles = [];
    renderPreviews();
    charCount.textContent = '0 / 1000 Zeichen';
    // Clear all errors & invalid states
    ['nameError','emailError','descriptionError','fileError','rightsError'].forEach(clearError);
    [nameInput, emailInput, descInput].forEach(el => markInvalid(el, false));
    rightsLabel.classList.remove('invalid');
  });

  let toastTimer;
  function showToast(msg) {
    errorToast.textContent = msg;
    errorToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => errorToast.classList.remove('show'), 4500);
  }

})();
