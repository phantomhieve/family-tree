/**
 * Family Tree Application logic
 * Refactored for modularity and maintainability
 */

// --- Configuration & State ---
const CONFIG = {
  ZOOM_STEP: 0.1,
  MIN_ZOOM: 0.2,
  MAX_ZOOM: 3.0,
  API: {
    LIST: '/api/members/',
    ADD: '/api/members/add/',
    EDIT: (id) => `/api/members/${id}/edit/`,
    DELETE: (id) => `/api/members/${id}/delete/`
  }
};

const state = {
  zoom: window.innerWidth < 768 ? 0.7 : 1,
  panX: 0,
  panY: 0,
  isDragging: false,
  startX: 0,
  startY: 0,
  lastTouchDistance: null
};

// --- Utilities ---
const Utils = {
  getCsrfToken() {
    return document.querySelector('[name=csrfmiddlewaretoken]')?.value || '';
  },

  formatDate(dateStr, deathDateStr = null) {
    if (!dateStr) return '';
    const startYear = new Date(dateStr).getFullYear();
    if (deathDateStr) {
      const endYear = new Date(deathDateStr).getFullYear();
      return `${startYear} - ${endYear}`;
    }
    return `${startYear} - Present`;
  },

  getDistance(t1, t2) {
    const dx = t1.pageX - t2.pageX;
    const dy = t1.pageY - t2.pageY;
    return Math.sqrt(dx * dx + dy * dy);
  }
};

// --- Modal Controller ---
const ModalController = {
  elements: {
    modal: document.getElementById('member-modal'),
    overlay: document.getElementById('modal-overlay'),
    form: document.getElementById('member-form'),
    title: document.getElementById('modal-title'),
    idInput: document.getElementById('member-id'),
    genderSelect: document.getElementById('gender-select'),
    spouseGroup: document.getElementById('spouse-group'),
    fatherSelect: document.getElementById('father-select'),
    deleteModal: document.getElementById('delete-modal'),
    closeBtns: document.querySelectorAll('.close-modal'),
  },

  croppedBlob: null,
  cropper: null,

  init() {
    // Member Modal Close
    this.elements.closeBtns.forEach(btn => btn.addEventListener('click', () => this.close()));
    if (this.elements.overlay) this.elements.overlay.addEventListener('click', () => this.close());

    // Gender Logic
    if (this.elements.genderSelect) {
      this.elements.genderSelect.addEventListener('change', (e) => this.handleGenderChange(e));
    }

    // Photo Logic
    const photoInput = document.getElementById('photo-input');
    const btnCrop = document.getElementById('btn-crop');
    const btnCancelCrop = document.getElementById('btn-cancel-crop');

    if (photoInput) photoInput.addEventListener('change', (e) => this.handleFileSelect(e));
    if (btnCrop) btnCrop.addEventListener('click', () => this.handleCrop());
    if (btnCancelCrop) btnCancelCrop.addEventListener('click', () => this.handleCancelCrop());

    // Delete Modal Setup
    if (this.elements.deleteModal) {
      const cancelBtn = document.getElementById('cancel-delete');
      const closeDelBtn = this.elements.deleteModal.querySelector('.close-modal-delete');
      if (cancelBtn) cancelBtn.onclick = () => this.closeDelete();
      if (closeDelBtn) closeDelBtn.onclick = () => this.closeDelete();
    }
  },

  handleFileSelect(e) {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 4 * 1024 * 1024) { // 4MB Limit
        alert('File size exceeds 4MB limit.');
        e.target.value = ''; // Clear input
        return;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = document.getElementById('image-to-crop');
        img.src = e.target.result;
        document.getElementById('img-container').style.display = 'block';
        document.getElementById('crop-actions').style.display = 'flex';

        if (this.cropper) {
          this.cropper.destroy();
        }
        this.cropper = new Cropper(img, {
          aspectRatio: 1,
          viewMode: 1,
        });
      };
      reader.readAsDataURL(file);
    }
  },

  handleCrop() {
    if (!this.cropper) return;
    const canvas = this.cropper.getCroppedCanvas({ width: 300, height: 300 });

    canvas.toBlob((blob) => {
      this.croppedBlob = blob;

      // Show Preview
      const preview = document.getElementById('photo-preview');
      preview.style.backgroundImage = `url('${canvas.toDataURL()}')`;
      document.getElementById('preview-container').style.display = 'block';

      // Hide Cropper
      this.handleCancelCrop(false);
    });
  },

  handleCancelCrop(clearInput = true) {
    if (this.cropper) {
      this.cropper.destroy();
      this.cropper = null;
    }
    document.getElementById('img-container').style.display = 'none';
    document.getElementById('crop-actions').style.display = 'none';
    if (clearInput) {
      document.getElementById('photo-input').value = '';
    }
  },

  handleGenderChange(e) {
    if (this.elements.genderSelect.disabled) return; // Ignore if locked

    // Show spouse for both M and F (User Request)
    const gender = e.target.value;
    if (gender === 'M' || gender === 'F') {
      this.elements.spouseGroup.style.display = 'block';
      const input = this.elements.spouseGroup.querySelector('input');
      if (input) input.placeholder = gender === 'M' ? "Wife's Name" : "Husband's Name";
    } else {
      this.elements.spouseGroup.style.display = 'none';
      if (this.elements.form.spouse_name) this.elements.form.spouse_name.value = '';
    }
  },

  openAdd(parent = null, isRoot = false) {
    this.resetForm();
    this.elements.title.textContent = 'Add Member';
    this.elements.idInput.value = '';

    // Normal Add Mode
    this.elements.genderSelect.disabled = false;
    this.elements.spouseGroup.style.display = 'none';

    if (parent && !isRoot) {
      // Pre-select father
      if (this.elements.fatherSelect) this.elements.fatherSelect.value = parent.id;
    }

    // Attach Handler
    this.elements.form.onsubmit = (e) => App.handleFormSubmit(e);

    this.show();
  },

  openEdit(member) {
    this.resetForm();
    this.elements.title.textContent = 'Edit Member';
    this.elements.idInput.value = member.id;
    this.elements.genderSelect.disabled = false;

    // Populate
    const f = this.elements.form;
    f.first_name.value = member.first_name;
    f.last_name.value = member.last_name;
    f.birth_date.value = member.birth_date || '';
    f.death_date.value = member.death_date || '';
    f.gender.value = member.gender;
    if (f.spouse_name) f.spouse_name.value = member.spouse_name || '';
    if (this.elements.fatherSelect) this.elements.fatherSelect.value = member.father_id || '';

    // Logic for spouse field
    if (member.gender === 'M' || member.gender === 'F') {
      this.elements.spouseGroup.style.display = 'block';
      const input = this.elements.spouseGroup.querySelector('input');
      if (input) input.placeholder = member.gender === 'M' ? "Wife's Name" : "Husband's Name";
    } else {
      this.elements.spouseGroup.style.display = 'none';
    }

    // Preview Existing Photo
    if (member.photo_url) {
      const preview = document.getElementById('photo-preview');
      preview.style.backgroundImage = `url('${member.photo_url}')`;
      document.getElementById('preview-container').style.display = 'block';
    } else {
      document.getElementById('preview-container').style.display = 'none';
    }

    // Attach Handler
    this.elements.form.onsubmit = (e) => App.handleFormSubmit(e);

    this.show();
  },

  openAddParent(childMember) {
    this.resetForm();
    this.elements.title.textContent = 'Add Father';

    // Parent Mode: Force Male
    this.elements.genderSelect.value = 'M';
    this.elements.genderSelect.disabled = true;
    this.elements.spouseGroup.style.display = 'block';

    // Attach Specialized Handler
    this.elements.form.onsubmit = (e) => App.handleAddParentSubmit(e, childMember);

    this.show();
  },

  openDelete(id) {
    App.memberToDeleteId = id;
    this.elements.deleteModal.classList.remove('hidden');
    this.elements.overlay.classList.remove('hidden');
  },

  closeDelete() {
    this.elements.deleteModal.classList.add('hidden');
    // Only close overlay if member key modal is not open? 
    // Actually our overlay is shared. 
    // If member modal is active, keep overlay? 
    // Simplified: Delete confirmation usually on top of everything. 
    // But currently structure implies one overlay.
    // If we are deleting, we usually came from the tree, not the edit modal (deleted from card).
    // So close everything.
    this.elements.overlay.classList.add('hidden');
    App.memberToDeleteId = null;
  },

  resetForm() {
    this.elements.form.reset();
    this.handleCancelCrop();
    this.croppedBlob = null;
    document.getElementById('preview-container').style.display = 'none';
    document.getElementById('photo-preview').style.backgroundImage = '';
  },

  show() {
    this.elements.modal.classList.remove('hidden');
    this.elements.overlay.classList.remove('hidden');
  },

  close() {
    this.elements.modal.classList.add('hidden');
    this.elements.overlay.classList.add('hidden');
    // Reset state on close to be safe
    this.elements.genderSelect.disabled = false;
  }
};

// --- Search Controller ---
const SearchController = {
  elements: {
    input: document.getElementById('member-search'),
    results: document.getElementById('search-results'),
    clearBtn: document.getElementById('search-clear'),
  },
  members: [],

  init(members) {
    this.members = members;
    if (!this.elements.input) return;

    this.elements.input.addEventListener('input', (e) => this.handleInput(e));
    this.elements.clearBtn.addEventListener('click', () => this.clear());

    // Close results when clicking outside
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.search-container')) {
        this.hideResults();
      }
    });
  },

  handleInput(e) {
    const query = e.target.value.toLowerCase().trim();
    if (query.length === 0) {
      this.hideResults();
      this.elements.clearBtn.classList.add('hidden');
      return;
    }

    this.elements.clearBtn.classList.remove('hidden');
    const matches = this.members.filter(m => {
      const fullName = `${m.first_name} ${m.last_name}`.toLowerCase();
      // Also match spouse? User request: "impelemnet a seach functionality"
      // Let's stick to member names first.
      return fullName.includes(query);
    });

    this.renderResults(matches);
  },

  renderResults(matches) {
    this.elements.results.innerHTML = '';
    if (matches.length === 0) {
      this.elements.results.innerHTML = '<li class="search-result-item" style="cursor:default; color:var(--md-sys-color-on-surface-variant);">No results found</li>';
    } else {
      matches.slice(0, 10).forEach(m => { // Limit to 10
        const li = document.createElement('li');
        li.className = 'search-result-item';

        // Avatar
        let avatarHTML = '';
        if (m.photo_url) {
          avatarHTML = `<div class="search-avatar" style="background-image: url('${m.photo_url}')"></div>`;
        } else {
          const initials = (m.first_name?.[0] || '') + (m.last_name?.[0] || '');
          avatarHTML = `<div class="search-avatar-placeholder">${initials}</div>`;
        }

        li.innerHTML = `
          ${avatarHTML}
          <div class="search-info">
            <span class="search-name">${m.first_name} ${m.last_name}</span>
            <span class="search-meta">${m.gender === 'M' ? 'Male' : 'Female'} • ${Utils.formatDate(m.birth_date)}</span>
          </div>
        `;

        li.onclick = () => {
          App.focusMember(m.id);
          this.hideResults();
          // Optional: clear input? 
          // this.clear(); 
          // Or keep it? Usually nice to clear.
        };
        this.elements.results.appendChild(li);
      });
    }
    this.elements.results.classList.remove('hidden');
  },

  hideResults() {
    this.elements.results.classList.add('hidden');
  },

  clear() {
    this.elements.input.value = '';
    this.elements.clearBtn.classList.add('hidden');
    this.hideResults();
    this.elements.input.focus();
  }
};

// --- View Controller (Zoom/Pan) ---
const ViewController = {
  container: document.getElementById('tree-container'),
  canvas: document.getElementById('tree-canvas'),
  ticking: false,

  init() {
    if (!this.container || !this.canvas) return;
    this.setupMouseEvents();
    this.setupTouchEvents();
    this.setupZoomControls();
    // Apply initial zoom
    this.requestUpdate();
  },

  updateTransform() {
    this.canvas.style.transform = `translate3d(${state.panX}px, ${state.panY}px, 0) scale(${state.zoom})`;
    this.ticking = false;
  },

  requestUpdate() {
    if (!this.ticking) {
      requestAnimationFrame(() => this.updateTransform());
      this.ticking = true;
    }
  },

  zoom(delta) {
    state.zoom += delta;
    state.zoom = Math.max(CONFIG.MIN_ZOOM, Math.min(state.zoom, CONFIG.MAX_ZOOM));
    this.requestUpdate();
  },

  setupZoomControls() {
    document.getElementById('zoom-in')?.addEventListener('click', () => this.zoom(CONFIG.ZOOM_STEP));
    document.getElementById('zoom-out')?.addEventListener('click', () => this.zoom(-CONFIG.ZOOM_STEP));

    this.container.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = e.deltaY > 0 ? -CONFIG.ZOOM_STEP : CONFIG.ZOOM_STEP;
        this.zoom(delta);
      }
    });
  },

  setupMouseEvents() {
    this.container.addEventListener('mousedown', (e) => {
      if (this.shouldIgnoreEvent(e)) return;
      state.isDragging = true;
      this.container.style.cursor = 'grabbing';
      state.startX = e.pageX - state.panX;
      state.startY = e.pageY - state.panY;
    });

    window.addEventListener('mouseup', () => {
      state.isDragging = false;
      this.container.style.cursor = 'grab';
    });

    window.addEventListener('mousemove', (e) => {
      if (!state.isDragging) return;
      e.preventDefault();
      state.panX = e.pageX - state.startX;
      state.panY = e.pageY - state.startY;
      this.requestUpdate();
    });
  },

  setupTouchEvents() {
    this.container.addEventListener('touchstart', (e) => {
      if (this.shouldIgnoreEvent(e)) return;

      if (e.touches.length === 2) {
        state.lastTouchDistance = Utils.getDistance(e.touches[0], e.touches[1]);
      } else if (e.touches.length === 1) {
        state.startX = e.touches[0].pageX - state.panX;
        state.startY = e.touches[0].pageY - state.panY;
      }
    }, { passive: false });

    this.container.addEventListener('touchmove', (e) => {
      if (e.target.closest('.modal')) return;
      e.preventDefault();

      if (e.touches.length === 2 && state.lastTouchDistance) {
        const dist = Utils.getDistance(e.touches[0], e.touches[1]);
        this.zoom((dist - state.lastTouchDistance) * 0.005);
        state.lastTouchDistance = dist;
      } else if (e.touches.length === 1 && state.startX !== undefined) {
        state.panX = e.touches[0].pageX - state.startX;
        state.panY = e.touches[0].pageY - state.startY;
        this.requestUpdate();
      }
    }, { passive: false });

    this.container.addEventListener('touchend', (e) => {
      if (e.touches.length < 2) state.lastTouchDistance = null;
      if (e.touches.length === 1) {
        const touch = e.touches[0];
        state.startX = touch.pageX - state.panX;
        state.startY = touch.pageY - state.panY;
      }
      if (e.touches.length === 0) state.startX = undefined;
    });

    // Prevent Safari Native Zoom
    this.container.addEventListener('gesturestart', (e) => e.preventDefault());
    this.container.addEventListener('gesturechange', (e) => e.preventDefault());
    this.container.addEventListener('gestureend', (e) => e.preventDefault());
  },

  shouldIgnoreEvent(e) {
    return e.target.closest('.modal') ||
      e.target.closest('.zoom-controls') ||
      e.target.closest('.btn-add-parent') ||
      e.target.closest('.member-card'); // Prevent dragging OF the card itself? 
    // Wait, previous code allowed dragging STARTING on card but prevented click prop?
    // Previous: if (closest card) return.
    // This implies you COULD NOT pan if you started on a card. 
    // But I fixed mobile panning to ALLOW it? 
    // Let's re-read line 80: if (closest member-card) return;
    // So desktop mouse panning does NOT work if starting on card. 
    // Mobile was different.
    // Let's stick to original behavior (block on card) to avoid bugs.
  }
};


// --- Application Logic ---
const App = {
  memberToDeleteId: null,

  init() {
    ViewController.init();
    ModalController.init();
    this.fetchMembers();
    this.setupGlobalExposure();

    // Navbar button
    const navAddBtn = document.getElementById('nav-add-member');
    if (navAddBtn) {
      navAddBtn.addEventListener('click', (e) => {
        e.preventDefault();
        ModalController.openAdd(null, true);
      });
    }

    // Delete confirm button
    const confirmBtn = document.getElementById('confirm-delete-btn');
    if (confirmBtn) confirmBtn.onclick = () => this.handleDeleteSubmit();
  },

  setupGlobalExposure() {
    // Legacy support for inline onclicks if any remained (refactored out, but safe to keep?)
    // Actually we assign onclick in createNode so we don't need 'window.openEditModal'.
    // Clean code = remove window pollution.
  },

  async fetchMembers() {
    try {
      const response = await fetch(CONFIG.API.LIST);
      const data = await response.json();

      // Navbar State
      const navAddBtn = document.getElementById('nav-add-member');
      if (navAddBtn) {
        navAddBtn.style.display = data.members.length === 0 ? 'flex' : 'none';
      }

      this.renderTree(data.members);
      this.populateParentSelects(data.members);
      SearchController.init(data.members);

    } catch (error) {
      console.error('Error fetching members:', error);
      document.getElementById('tree-canvas').innerHTML = '<p class="error-text">Failed to load family tree.</p>';
    }
  },

  populateParentSelects(members) {
    const select = document.getElementById('father-select');
    if (!select) return;

    const currentVal = select.value;
    select.innerHTML = '<option value="">Unknown</option>';
    members.filter(m => m.gender === 'M')
      .forEach(m => {
        const option = document.createElement('option');
        option.value = m.id;
        option.textContent = `${m.first_name} ${m.last_name}`;
        select.appendChild(option);
      });
    select.value = currentVal;
  },

  renderTree(members) {
    const container = document.getElementById('tree-canvas');
    if (!container) return;
    container.innerHTML = '';

    if (members.length === 0) {
      container.innerHTML = '<div class="empty-state"><p>Family tree is empty.</p><p>Click "Add Member" in the top bar to start.</p></div>';
      return;
    }

    // Process Hierarchy
    const childrenMap = {};
    const roots = [];

    // 1. Map children to fathers
    members.forEach(m => {
      if (m.father_id) {
        if (!childrenMap[m.father_id]) childrenMap[m.father_id] = [];
        childrenMap[m.father_id].push(m);
      }
    });

    // 2. Find roots (No father + Male, or fallback)
    members.forEach(m => {
      if (!m.father_id && m.gender === 'M') roots.push(m);
    });

    if (roots.length === 0 && members.length > 0) {
      // Fallback: any orphan
      members.filter(m => !m.father_id).forEach(m => roots.push(m));
    }

    if (roots.length === 0) {
      container.innerHTML = '<p>No root members found.</p>';
      return;
    }

    // Render
    const treeWrapper = document.createElement('div');
    treeWrapper.className = 'tree';
    const ul = document.createElement('ul');

    roots.forEach(root => {
      ul.appendChild(this.createNode(root, childrenMap, true));
    });

    treeWrapper.appendChild(ul);
    container.appendChild(treeWrapper);
  },

  createNode(member, childrenMap, isRoot = false) {
    const li = document.createElement('li');
    const nodeContainer = document.createElement('div');
    nodeContainer.className = 'node-container';

    // Card
    const card = this.createCard(member);
    nodeContainer.appendChild(card);

    // Add Parent Button (Root only)
    if (isRoot && window.isAuthenticated) {
      const btn = document.createElement('button');
      btn.className = 'btn-add-parent';
      btn.title = "Add Father";
      btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>';

      btn.onclick = (e) => {
        e.stopPropagation();
        e.preventDefault();
        ModalController.openAddParent(member);
      };
      // Prevent drag starts
      btn.addEventListener('mousedown', e => e.stopPropagation());
      btn.addEventListener('touchstart', e => e.stopPropagation());

      nodeContainer.appendChild(btn);
    }

    li.appendChild(nodeContainer);

    // Children
    const children = childrenMap[member.id] || [];
    if (children.length > 0) {
      const childUl = document.createElement('ul');
      children.forEach(child => {
        childUl.appendChild(this.createNode(child, childrenMap));
      });
      li.appendChild(childUl);
    }

    return li;
  },

  createCard(member) {
    const card = document.createElement('div');
    card.className = 'member-card';
    card.id = `card-${member.id}`; // Add ID for focus
    if (member.gender) card.classList.add(member.gender.toLowerCase());

    card.onclick = (e) => {
      e.stopPropagation();
      ModalController.openEdit(member);
    };

    // Spouse Tooltip
    if (member.spouse_name) {
      const tooltip = document.createElement('div');
      tooltip.className = 'spouse-tooltip';
      tooltip.innerHTML = `<span>w/</span>${member.spouse_name}`;
      card.appendChild(tooltip);
    }

    // Photo
    if (member.photo_url) {
      const img = document.createElement('div');
      img.className = 'member-photo';
      img.style.backgroundImage = `url('${member.photo_url}')`;
      card.appendChild(img);
    } else {
      const placeholder = document.createElement('div');
      placeholder.className = 'member-photo-placeholder';
      placeholder.innerText = (member.first_name?.[0] || '') + (member.last_name?.[0] || '');
      card.appendChild(placeholder);
    }

    // Info
    const info = document.createElement('div');
    info.className = 'member-info';
    info.innerHTML = `
        <h3 class="member-name">${member.first_name} ${member.last_name}</h3>
        <div class="member-dates">${Utils.formatDate(member.birth_date, member.death_date)}</div>
    `;
    card.appendChild(info);

    // Actions
    if (window.isAuthenticated) {
      this.appendActions(card, member);
    }

    return card;
  },

  appendActions(card, member) {
    const actions = document.createElement('div');
    actions.className = 'member-actions';

    // Edit
    const editBtn = document.createElement('button');
    editBtn.className = 'btn-icon edit';
    editBtn.innerHTML = this.getIcon('edit');
    editBtn.onclick = (e) => { e.stopPropagation(); ModalController.openEdit(member); };
    actions.appendChild(editBtn);

    // Delete
    const delBtn = document.createElement('button');
    delBtn.className = 'btn-icon delete';
    delBtn.innerHTML = this.getIcon('delete');
    delBtn.onclick = (e) => { e.stopPropagation(); ModalController.openDelete(member.id); };
    actions.appendChild(delBtn);

    card.appendChild(actions);

    // Add Child (Males only)
    if (member.gender === 'M') {
      const addChildBtn = document.createElement('button');
      addChildBtn.className = 'btn-add-child';
      addChildBtn.title = 'Add Child';
      addChildBtn.innerHTML = this.getIcon('plus');
      addChildBtn.onclick = (e) => { e.stopPropagation(); ModalController.openAdd(member); };
      card.appendChild(addChildBtn);
    }
  },

  getIcon(type) {
    const icons = {
      edit: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>',
      delete: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>',
      plus: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>'
    };
    return icons[type] || '';
  },

  async handleFormSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('member-id').value;
    const form = e.target;
    // Use FormData for file upload support
    const formData = new FormData(form);

    // Clean data (optional, but good for empty strings if backend expects null)
    // However, FormData sends empty strings. Backend handles it with `or None`.

    // Ensure gender if disabled
    if (!formData.get('gender') && document.getElementById('gender-select').disabled) {
      formData.append('gender', document.getElementById('gender-select').value);
    }

    // Append Cropped File if exists
    if (ModalController.croppedBlob) {
      formData.append('photo', ModalController.croppedBlob, 'profile_photo.png');
    }

    // Determine URL and Method
    // For File Uploads via Fetch, use POST for both Add and Edit (Edit uses POST to existing ID endpoint which Views must handle)
    // If backend only supports PUT for update, we might have issues with MultiPart.
    // We updated views.py to accept POST for updates.

    const url = id ? CONFIG.API.EDIT(id) : CONFIG.API.ADD;
    const method = 'POST'; // Always POST for multipart/form-data compatibility with Django

    try {
      const response = await fetch(url, {
        method: method,
        headers: {
          // 'Content-Type': 'multipart/form-data', // DO NOT SET THIS! Browser sets it with boundary.
          'X-CSRFToken': Utils.getCsrfToken()
        },
        body: formData
      });
      const result = await response.json();

      if (result.status === 'success') {
        ModalController.close();
        this.fetchMembers();
      } else {
        alert('Error: ' + result.message);
      }
    } catch (err) {
      console.error('Save error', err);
      alert('Failed to save');
    }
  },

  async handleAddParentSubmit(e, childMember) {
    e.preventDefault();
    const form = e.target;

    // 1. Create Father
    const fatherData = {
      first_name: form.first_name.value,
      last_name: form.last_name.value,
      birth_date: form.birth_date.value,
      death_date: form.death_date.value,
      gender: 'M',
      spouse_name: form.spouse_name.value || '',
      father: null
    };

    try {
      const createRes = await fetch(CONFIG.API.ADD, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': Utils.getCsrfToken() },
        body: JSON.stringify(fatherData)
      });

      if (!createRes.ok) throw new Error('Create failed');
      const createResult = await createRes.json();
      const newFatherId = createResult.member.id;

      // 2. Link Child
      const updateRes = await fetch(CONFIG.API.EDIT(childMember.id), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': Utils.getCsrfToken() },
        body: JSON.stringify({ father: newFatherId })
      });

      if (!updateRes.ok) throw new Error('Link failed');

      ModalController.close();
      this.fetchMembers();
    } catch (err) {
      console.error(err);
      alert('Failed to add parent');
    }
  },

  async handleDeleteSubmit() {
    if (!this.memberToDeleteId) return;

    try {
      const response = await fetch(CONFIG.API.DELETE(this.memberToDeleteId), {
        method: 'DELETE',
        headers: { 'X-CSRFToken': Utils.getCsrfToken() }
      });
      const result = await response.json();

      if (result.status === 'success') {
        ModalController.closeDelete();
        this.fetchMembers();
      } else {
        alert('Error: ' + result.message);
      }
    } catch (err) {
      console.error(err);
      alert('Delete failed');
    }
  },

  focusMember(memberId) {
    const card = document.getElementById(`card-${memberId}`);
    if (!card) return;

    // Calculate position
    // We need to move the canvas so that this card is in the center of the viewport.
    // 1. Get Card Center relative to Canvas (0,0) of the tree content
    //    Note: The card is inside .tree -> ul -> li -> .node-container
    //    The .tree is scaled by state.zoom and translated by panX/panY.
    //    BUT `element.getBoundingClientRect()` gives viewport relative coords.
    //    This makes it complicated because current transforms affect it.

    // Easier approach:
    // Reset pan to 0,0 temporarily? No, that jumps.

    // We want:
    // ViewportCenter = (CardPositionInCanvas * Zoom) + Pan
    // => Pan = ViewportCenter - (CardPositionInCanvas * Zoom)

    // How to get CardPositionInCanvas?
    // offsetLeft/Top are relative to offsetParent. 
    // .tree-canvas contains .tree.
    // Let's traverse up or use a relative calc.

    // Let's use getBoundingClientRect but compensate for current transform.
    // Current Transform: T_current = translate(panX, panY) scale(zoom)
    // Rect = T_current * LocalPos
    // LocalPos = T_current_inverse * Rect

    // Actually, simple algebra:
    // rect.x = (localX * zoom) + panX
    // localX = (rect.x - panX) / zoom

    const container = ViewController.container;
    const rect = card.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();

    // Card center relative to viewport
    const cardCenterX = rect.left + rect.width / 2;
    const cardCenterY = rect.top + rect.height / 2;

    // Card center relative to Container (Client) without pan/zoom?
    // No, we need "Local" coordinates inside the canvas div (before transform).
    // Current state values are reliable if we assume DOM hasn't drifted.

    // Calculate current visual offset from stored pan
    // Note: state.panX/Y are applied to .tree-canvas
    // So (rect.left - containerRect.left) is the visual X position in container.

    const visualX = cardCenterX - containerRect.left;
    const visualY = cardCenterY - containerRect.top;

    // To center it:
    // We want visualX_new = containerWidth / 2
    // We shift Pan by (visualX_new - visualX)

    const targetX = containerRect.width / 2;
    const targetY = containerRect.height / 2;

    const deltaX = targetX - visualX;
    const deltaY = targetY - visualY;

    // Apply
    state.panX += deltaX;
    state.panY += deltaY;

    ViewController.updateTransform();

    // Highlight
    // Remove highlight from others
    document.querySelectorAll('.member-card.highlight').forEach(el => el.classList.remove('highlight'));

    card.classList.add('highlight');
    setTimeout(() => {
      card.classList.remove('highlight');
    }, 2000);
  }
};

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
  App.init();
});
