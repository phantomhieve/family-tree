// Zoom & Pan State
let currentZoom = 1;
const ZOOM_STEP = 0.1;
const MIN_ZOOM = 0.2;
const MAX_ZOOM = 3.0;

let panX = 0;
let panY = 0;

document.addEventListener('DOMContentLoaded', () => {


  // Zoom Controls
  document.getElementById('zoom-in')?.addEventListener('click', () => zoom(ZOOM_STEP));
  document.getElementById('zoom-out')?.addEventListener('click', () => zoom(-ZOOM_STEP));

  // Add Member Navbar Button
  const navAddBtn = document.getElementById('nav-add-member');
  if (navAddBtn) {
    navAddBtn.addEventListener('click', (e) => {
      e.preventDefault();
      openAddModal(null, true);
    });
  }

  // Mouse Wheel Zoom
  const container = document.getElementById('tree-container');
  container?.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP;
      zoom(delta);
    }
  });

  // Expose helpers globally for inline onclicks
  window.openEditModal = openEditModal;
  window.openAddModal = openAddModal;
  window.confirmDelete = confirmDelete;

  // Initial Load
  fetchMembers();
  setupModal();
  setupDeleteModal();
  enablePanning();
});

// --- Zoom & Pan Logic ---

function zoom(delta) {
  const canvas = document.getElementById('tree-canvas');
  if (!canvas) return;

  currentZoom += delta;
  currentZoom = Math.max(MIN_ZOOM, Math.min(currentZoom, MAX_ZOOM));

  updateCanvasTransform();
}

function updateCanvasTransform() {
  const canvas = document.getElementById('tree-canvas');
  if (canvas) {
    canvas.style.transform = `translate(${panX}px, ${panY}px) scale(${currentZoom})`;
  }
}

function enablePanning() {
  const container = document.getElementById('tree-container');
  if (!container) return;

  // Mouse Pan Variables
  let isDown = false;
  let startX, startY;

  // Touch Zoom/Pan Variables
  let lastTouchDistance = null;

  // --- Mouse Events ---
  container.addEventListener('mousedown', (e) => {
    if (e.target.closest('.member-card') || e.target.closest('.modal') || e.target.closest('.zoom-controls')) return;
    isDown = true;
    container.style.cursor = 'grabbing';
    startX = e.pageX - panX;
    startY = e.pageY - panY;
  });

  window.addEventListener('mouseup', () => {
    isDown = false;
    container.style.cursor = 'grab';
  });

  window.addEventListener('mousemove', (e) => {
    if (!isDown) return;
    e.preventDefault();
    panX = e.pageX - startX;
    panY = e.pageY - startY;
    updateCanvasTransform();
  });

  // --- Touch Events ---
  container.addEventListener('touchstart', (e) => {
    // Check for 2 fingers (Zoom) or 1 finger (Pan)
    // We also check if we are touching a card/modal/control to allow clicking them
    if (e.target.closest('.modal') || e.target.closest('.zoom-controls')) return;
    // For cards, we might want to allow panning if it's a drag, but clicks should work. 
    // Usually touchstart on a card shouldn't block panning unless we preventDefault immediately

    if (e.touches.length === 2) {
      lastTouchDistance = getDistance(e.touches[0], e.touches[1]);
    } else if (e.touches.length === 1) {
      // Panning
      if (!e.target.closest('.member-card')) {
        startX = e.touches[0].pageX - panX;
        startY = e.touches[0].pageY - panY;
      }
    }
  }, { passive: false });

  container.addEventListener('touchmove', (e) => {
    // If browsing the tree, prevent default to stop page scrolling
    if (e.target.closest('.modal')) return; // Allow scroll in modal

    e.preventDefault();

    if (e.touches.length === 2 && lastTouchDistance) {
      // Pinch Zoom
      const dist = getDistance(e.touches[0], e.touches[1]);
      const delta = dist - lastTouchDistance;
      // Sensitivity factor
      zoom(delta * 0.005);
      lastTouchDistance = dist;
    } else if (e.touches.length === 1 && startX !== undefined) {
      // Pan
      panX = e.touches[0].pageX - startX;
      panY = e.touches[0].pageY - startY;
      updateCanvasTransform();
    }
  }, { passive: false });

  container.addEventListener('touchend', (e) => {
    if (e.touches.length < 2) {
      lastTouchDistance = null;
    }
    if (e.touches.length === 0) {
      startX = undefined;
    }
  });
}

function getDistance(t1, t2) {
  const dx = t1.pageX - t2.pageX;
  const dy = t1.pageY - t2.pageY;
  return Math.sqrt(dx * dx + dy * dy);
}

// --- Data & Rendering ---

async function fetchMembers() {
  try {
    const response = await fetch('/api/members/');
    const data = await response.json();
    renderTree(data.members);
    populateParentSelects(data.members);
  } catch (error) {
    console.error('Error fetching members:', error);
    document.getElementById('tree-canvas').innerHTML = '<p class="error-text">Failed to load family tree.</p>';
  }
}

function renderTree(members) {
  const container = document.getElementById('tree-canvas');
  if (!container) return;
  container.innerHTML = '';

  // Index members by ID
  const membersById = {};
  members.forEach(m => membersById[m.id] = m);

  // Group by children - STRICTLY by FATHER
  const childrenMap = {};
  members.forEach(m => {
    // Only father_id matters for structure now
    let parentId = m.father_id;

    if (parentId) {
      if (!childrenMap[parentId]) childrenMap[parentId] = [];
      childrenMap[parentId].push(m);
    }
  });

  // Find roots - those with no father
  const roots = members.filter(m => !m.father_id && m.gender === 'M');

  if (roots.length === 0 && members.length > 0) {
    // Fallback: look for any member without a father
    members.filter(m => !m.father_id).forEach(m => roots.push(m));
  }

  if (roots.length === 0 && members.length > 0) {
    container.innerHTML = '<p>No root members found.</p>';
    return;
  }

  if (members.length === 0) {
    container.innerHTML = '<div class="empty-state"><p>No family members yet. Add one!</p></div>';
    return;
  }

  const treeUl = document.createElement('ul');
  treeUl.className = 'tree-list';

  roots.forEach(root => {
    const rootNode = createNode(root, childrenMap, membersById);
    treeUl.appendChild(rootNode);
  });

  const treeWrapper = document.createElement('div');
  treeWrapper.className = 'tree';
  treeWrapper.appendChild(treeUl);

  container.appendChild(treeWrapper);
}

function createNode(member, childrenMap, membersById) {
  const li = document.createElement('li');

  // Primary Member Card (No tuple container)
  const memberCard = createCard(member);
  li.appendChild(memberCard);

  // Children
  const children = childrenMap[member.id];
  if (children && children.length > 0) {
    const ul = document.createElement('ul');
    children.forEach(child => {
      const childNode = createNode(child, childrenMap, membersById);
      ul.appendChild(childNode);
    });
    li.appendChild(ul);
  }

  return li;
}

function createCard(member) {
  const card = document.createElement('div');
  // FORCE Gender for Spouse if strictly visual. 
  // If we assumed member.gender is correct, but member.spouse_name implies female.
  const genderClass = member.gender ? member.gender.toLowerCase() : 'f';
  card.className = `member-card ${genderClass}`;

  // Tooltip for Spouse
  if (member.spouse_name) {
    card.setAttribute('data-spouse', member.spouse_name);
    const tooltip = document.createElement('div');
    tooltip.className = 'spouse-tooltip';
    tooltip.innerHTML = `<span>w/</span> ${member.spouse_name}`;
    card.appendChild(tooltip);
  }

  // Photo
  if (member.photo_url) {
    const img = document.createElement('img');
    img.src = member.photo_url;
    img.alt = member.first_name;
    img.className = 'member-photo';
    card.appendChild(img);
  } else {
    const placeholder = document.createElement('div');
    placeholder.className = 'member-photo-placeholder';
    placeholder.textContent = member.first_name ? member.first_name[0] : '?';
    card.appendChild(placeholder);
  }

  const info = document.createElement('div');
  info.className = 'member-info';

  // Name handling
  const displayName = member.last_name ? `${member.first_name} ${member.last_name}` : member.first_name;

  info.innerHTML = `
        <h3 class="member-name">${displayName}</h3>
        <div class="member-dates">${formatDate(member.birth_date, member.death_date)}</div>
    `;
  card.appendChild(info);

  // Actions (Edit/Delete) - Only on primary members
  if (document.getElementById('nav-add-member')) {
    const actions = document.createElement('div');
    actions.className = 'member-actions';

    const editBtn = document.createElement('button');
    editBtn.className = 'btn-icon edit';
    editBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>`;
    editBtn.onclick = (e) => { e.stopPropagation(); openEditModal(member); };

    const delBtn = document.createElement('button');
    delBtn.className = 'btn-icon delete';
    delBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>`;
    delBtn.onclick = (e) => { e.stopPropagation(); confirmDelete(member.id); };

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);
    card.appendChild(actions);

    // Add child button - Only for MALES
    if (member.gender === 'M') {
      const addChildBtn = document.createElement('button');
      addChildBtn.className = 'btn-add-child';
      addChildBtn.title = 'Add Child';
      addChildBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>';
      addChildBtn.onclick = (e) => { e.stopPropagation(); openAddModal(member); };
      card.appendChild(addChildBtn);
    }
  }

  return card;
}

function formatDate(dateStr, deathDateStr = null) {
  if (!dateStr) return '';
  const startYear = new Date(dateStr).getFullYear();
  if (deathDateStr) {
    const endYear = new Date(deathDateStr).getFullYear();
    return `${startYear} - ${endYear}`;
  }
  return `${startYear} - Present`;
}

// --- Modal Logic ---

const modal = document.getElementById('member-modal');
const overlay = document.getElementById('modal-overlay');
const memberForm = document.getElementById('member-form');

function setupModal() {
  const closeBtn = document.querySelector('.close-modal');
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  if (overlay) overlay.addEventListener('click', closeModal);

  if (memberForm) memberForm.addEventListener('submit', handleFormSubmit);

  // Gender change listener to toggle spouse field
  const genderSelect = document.getElementById('gender-select');
  const spouseGroup = document.getElementById('spouse-group');
  if (genderSelect && spouseGroup) {
    genderSelect.addEventListener('change', (e) => {
      if (e.target.value === 'M') {
        spouseGroup.style.display = 'block';
      } else {
        spouseGroup.style.display = 'none';
        memberForm.spouse_name.value = ''; // Clear if blocked
      }
    });
  }
}

function openAddModal(parent = null, isRoot = false) {
  if (!modal) return;
  document.getElementById('modal-title').textContent = 'Add Member';
  document.getElementById('member-id').value = '';
  memberForm.reset();

  // Hide spouse field by default until male selected
  const spouseGroup = document.getElementById('spouse-group');
  if (spouseGroup) spouseGroup.style.display = 'none';

  if (parent && !isRoot) {
    const fatherSelect = document.getElementById('father-select');
    // Only link to father (or parent if male)
    // If strict patrilineal, we only add children to MEN.
    // If parent is passed, it is the father.
    if (fatherSelect) fatherSelect.value = parent.id;
  }

  modal.classList.remove('hidden');
  overlay.classList.remove('hidden');
}

function openEditModal(member) {
  if (!modal) return;
  document.getElementById('modal-title').textContent = 'Edit Member';
  document.getElementById('member-id').value = member.id;

  // Populate form
  memberForm.first_name.value = member.first_name;
  memberForm.last_name.value = member.last_name;
  memberForm.birth_date.value = member.birth_date || '';
  memberForm.death_date.value = member.death_date || '';
  memberForm.gender.value = member.gender;

  if (memberForm.spouse_name) {
    memberForm.spouse_name.value = member.spouse_name || '';
  }

  const spouseGroup = document.getElementById('spouse-group');
  if (spouseGroup) {
    if (member.gender === 'M') {
      spouseGroup.style.display = 'block';
    } else {
      spouseGroup.style.display = 'none';
    }
  }

  document.getElementById('father-select').value = member.father_id || '';

  modal.classList.remove('hidden');
  overlay.classList.remove('hidden');
}

function closeModal() {
  if (!modal) return;
  modal.classList.add('hidden');
  overlay.classList.add('hidden');
}

function populateParentSelects(members) {
  const fatherSelect = document.getElementById('father-select');

  if (!fatherSelect) return;

  const populate = (select, gender) => {
    const currentVal = select.value;
    select.innerHTML = '<option value="">Unknown</option>';
    members.filter(m => m.gender === gender || gender === null)
      .forEach(m => {
        const option = document.createElement('option');
        option.value = m.id;
        option.textContent = `${m.first_name} ${m.last_name}`;
        select.appendChild(option);
      });
    select.value = currentVal;
  };

  populate(fatherSelect, 'M');
}

async function handleFormSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('member-id').value;
  const formData = new FormData(memberForm);
  const data = Object.fromEntries(formData.entries());

  for (let key in data) {
    if (data[key] === '') data[key] = null;
  }

  const url = id ? `/api/members/${id}/edit/` : '/api/members/add/';
  const method = id ? 'PUT' : 'POST';

  try {
    const csrfToken = document.querySelector('[name=csrfmiddlewaretoken]').value;
    const response = await fetch(url, {
      method: method,
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': csrfToken
      },
      body: JSON.stringify(data)
    });

    const result = await response.json();
    if (result.status === 'success') {
      closeModal();
      fetchMembers();
    } else {
      alert('Error: ' + result.message);
    }
  } catch (error) {
    console.error('Error saving:', error);
    alert('Failed to save.');
  }
}

// --- Delete Modal Logic ---

let memberToDeleteId = null;

function confirmDelete(id) {
  memberToDeleteId = id;
  const deleteModal = document.getElementById('delete-modal');
  if (deleteModal) {
    deleteModal.classList.remove('hidden');
    document.getElementById('modal-overlay').classList.remove('hidden');
  }
}

function setupDeleteModal() {
  const deleteModal = document.getElementById('delete-modal');
  if (!deleteModal) return;

  const closeBtn = deleteModal.querySelector('.close-modal-delete');
  const cancelBtn = document.getElementById('cancel-delete');
  const confirmBtn = document.getElementById('confirm-delete-btn');

  // Check if handlers already attached? No, this function called once.

  const hide = () => {
    deleteModal.classList.add('hidden');
    const memberModal = document.getElementById('member-modal');
    if (!memberModal || memberModal.classList.contains('hidden')) {
      document.getElementById('modal-overlay').classList.add('hidden');
    }
    memberToDeleteId = null;
  };

  if (closeBtn) closeBtn.onclick = hide;
  if (cancelBtn) cancelBtn.onclick = hide;

  // We use onclick here to prevent duplicate listeners if setup called multiple times
  if (confirmBtn) confirmBtn.onclick = async () => {
    console.log('Confirm delete clicked for', memberToDeleteId);
    if (!memberToDeleteId) return;

    try {
      const csrfToken = document.querySelector('[name=csrfmiddlewaretoken]').value;
      const response = await fetch(`/api/members/${memberToDeleteId}/delete/`, {
        method: 'DELETE',
        headers: { 'X-CSRFToken': csrfToken }
      });
      const result = await response.json();

      if (result.status === 'success') {
        fetchMembers(); // Refresh
        hide();
      } else {
        alert('Error deleting: ' + (result.message || 'Unknown'));
      }
    } catch (error) {
      console.error('Error deleting:', error);
      alert('Failed to delete member.');
    }
  };
}
