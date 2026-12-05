/* Homepage artist order and responsive artist directory. */
(function (root) {
  function moveIds(ids, id, target) {
    const next = [...ids], from = next.indexOf(id);
    if (from < 0 || !Number.isInteger(target) || target < 0 || target >= next.length) return next;
    next.splice(target, 0, next.splice(from, 1)[0]);
    return next;
  }

  function createOrderSaver({ settings, cache, sync, notify }) {
    const states = {}, state = key => states[key] ||= { status: 'idle', retry: null };
    let busy = false;
    async function save(key, next) {
      if (busy) return false;
      busy = true;
      const previous = [...settings()[key]], current = state(key);
      current.retry = [...next]; current.status = 'saving';
      try {
        settings()[key] = [...next];
        settings().homeScheduleOrder = [...next]; // Compatibility mirror only.
        cache(); notify(key);
        if (await sync(next) !== true) throw new Error('Save failed');
        current.status = 'saved'; current.retry = null;
        cache();
        return true;
      } catch (_) {
        settings()[key] = previous;
        settings().homeScheduleOrder = [...previous];
        current.status = 'error';
        cache();
        return false;
      } finally {
        busy = false; notify(key);
      }
    }
    return { save, state, busy: () => busy, retry: key => state(key).retry ? save(key, state(key).retry) : Promise.resolve(false) };
  }
  const api = { moveIds, createOrderSaver };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.HomepageManagement = api;
  if (!root.document) return;

  const orderKey = 'homeArtistOrder';
  let sort = 'recent', dragged = null, publicationSaving = false;
  const escape = value => escapePageText(String(value ?? ''));
  const arg = value => escape(JSON.stringify(value));
  const publicHref = artist => {
    const path = '/' + artistPublicSlug(artist.id);
    return root.PublicRoutes?.resolve({ pathname: path, hash: '' }) ? path : '/artist/' + encodeURIComponent(artist.id);
  };
  const published = artist => db.siteSettings.artistPublication?.[artist.id] !== false;
  const externalIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M10 5H5v15h15v-5"/></svg>';
  const saver = createOrderSaver({ settings: () => db.siteSettings, cache: () => save(false),
    sync: async (ids) => {
      // The legacy sync helper treats a missing/expired session as success.
      // These controls must report a remote save only when a session exists.
      if (!root.auausaveDB || !(await root.auausaveDB.session())?.data?.session) return false;
      return await root.auausaveDB.saveHomepageArtistOrder(ids);
    }, notify: () => refreshOrdering() });
  const mutationBusy = () => saver.busy() || publicationSaving;


  function statusMarkup() {
    const { status } = saver.state(orderKey);
    return '<div class="home-order-status is-' + status + '" role="status"><span>' + ({
      idle: 'ลากหรือใช้ปุ่มขึ้น–ลง',
      saving: 'กำลังบันทึก…',
      saved: 'บันทึกแล้ว · เมื่อสักครู่',
      error: 'บันทึกไม่สำเร็จ',
    })[status] + '</span>' + (status === 'error' ? '<button type="button" data-order-focus="retry" onclick="HomepageManagement.retry()">ลองอีกครั้ง</button>' : '') + '</div>';
  }

  function portrait(artist, cls) {
    return '<span class="' + cls + '" style="background:' + escape(artist.color || '#eee') + '">' +
      (artist.image ? '<img src="' + escape(artist.image) + '" alt="">' : escape(artist.initial || artist.name.slice(0, 2))) + '</span>';
  }

  function arrow(artist, index, total, direction) {
    const edge = direction < 0 ? index === 0 : index === total - 1;
    const action = direction < 0 ? 'เลื่อนขึ้น' : 'เลื่อนลง';
    const title = edge ? (direction < 0 ? 'อยู่ลำดับแรกแล้ว' : 'อยู่ลำดับสุดท้ายแล้ว') : action;
    return '<button type="button" data-order-focus="' + escape(artist.id) + ':' + direction +
      '" title="' + title + '" aria-label="' + escape(action + ' ' + artist.name) +
      '" aria-disabled="' + (edge || mutationBusy()) + '" onclick="HomepageManagement.move(' +
      arg(artist.id) + ',' + direction + ')">' + (direction < 0 ? '↑' : '↓') + '</button>';
  }

  function orderContent() {
    const artists = homepageOrderedArtists();
    const preview = artists.filter(artist => published(artist) && db.siteSettings.homeArtistCards[artist.id]?.visible !== false).slice(0, 4);
    return '<div class="home-order-preview artists" aria-label="ตัวอย่างการ์ดบนหน้า Home">' + preview.map(artist =>
      '<div>' + portrait(artist, 'home-order-mini') + '<b>' + escape(artist.name) + '</b></div>'
    ).join('') + '</div><ol class="home-order-list">' + artists.map((artist, index) => {
      const id = arg(artist.id);
      return '<li data-order-id="' + escape(artist.id) + '" ondragover="HomepageManagement.dragOver(event)" ondragleave="HomepageManagement.dragLeave(event)" ondrop="HomepageManagement.drop(event,' + id + ')">' +
        '<span class="home-order-handle home-builder-position" draggable="true" ondragstart="HomepageManagement.dragStart(event,' + id + ')" ondragend="HomepageManagement.dragEnd()"><span aria-hidden="true">⠿</span>' + String(index + 1).padStart(2, '0') + '</span>' +
        portrait(artist, 'home-order-avatar') + '<div class="home-order-copy"><b>' + escape(artist.name) +
        '</b><small>' + escape(artist.role || '') + '</small></div><div class="home-order-arrows">' +
        arrow(artist, index, artists.length, -1) + arrow(artist, index, artists.length, 1) + '</div></li>';
    }).join('') + '</ol>';
  }

  function section() {
    return '<section class="home-order-workspace home-order-panel" id="homepage-artist-schedule-order" data-home-order="artists" aria-labelledby="home-order-title">' +
      '<header class="home-order-heading"><div><h2 id="home-order-title">จัดลำดับศิลปินบนหน้าแรก</h2><p>ลำดับนี้ใช้กับการ์ดศิลปินและตารางงานบนหน้า Home</p>' +
      '<small>เปลี่ยนแค่ว่าศิลปินคนไหนขึ้นก่อน ไม่เปลี่ยนวัน เวลา หรือลำดับงาน</small></div>' +
      '<a class="btn outline" href="/" target="_blank" rel="noopener">' + externalIcon + ' ดูหน้า Home</a></header>' +
      statusMarkup() + '<div data-order-content>' + orderContent() + '</div></section>';
  }

  function refreshOrdering() {
    const content = document.querySelector('[data-order-content]');
    if (!content) return;
    const focus = document.activeElement?.dataset.orderFocus;
    const status = content.parentElement.querySelector('.home-order-status');
    const update = document.createElement('template');
    update.innerHTML = statusMarkup();
    status.className = update.content.firstChild.className;
    status.replaceChildren(...update.content.firstChild.childNodes);
    content.innerHTML = orderContent();
    if (focus) {
      const controls = content.parentElement.querySelectorAll('[data-order-focus]');
      Array.from(controls).find(button => button.dataset.orderFocus === focus)?.focus({ preventScroll: true });
    }
  }

  api.move = (id, direction) => {
    if (mutationBusy()) return;
    homepageOrderedArtists();
    const ids = db.siteSettings[orderKey];
    return api.reorder(id, ids.indexOf(id) + direction);
  };
  api.reorder = (id, target) => {
    if (mutationBusy()) return;
    const ids = db.siteSettings[orderKey], next = moveIds(ids, id, target);
    if (ids.join() !== next.join()) return saver.save(orderKey, next);
  };
  api.retry = () => { if (!publicationSaving) return saver.retry(orderKey); };
  api.dragStart = (event, id) => {
    if (mutationBusy()) { event.preventDefault(); return; }
    dragged = id;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', id);
    event.currentTarget.closest('li').classList.add('is-dragging');
  };
  api.dragOver = event => {
    if (!dragged) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    event.currentTarget.classList.add('is-drop-target');
  };
  api.dragLeave = event => {
    if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.classList.remove('is-drop-target');
  };
  api.dragEnd = () => {
    dragged = null;
    document.querySelectorAll('.home-order-list .is-dragging,.home-order-list .is-drop-target').forEach(row =>
      row.classList.remove('is-dragging', 'is-drop-target'));
  };
  api.drop = (event, id) => {
    event.preventDefault();
    const source = dragged;
    api.dragEnd();
    if (source && source !== id) return api.reorder(source, db.siteSettings[orderKey].indexOf(id));
  };

  api.renderOrder = section;

  artistDirectoryFiltered = function () {
    const query = artistDirectoryQuery.trim().toLocaleLowerCase();
    const rows = db.artists.filter(artist => [artist.id, artist.name, artist.realName, artist.nameEN, artist.role].some(value => String(value || '').toLocaleLowerCase().includes(query)));
    if (sort === 'name') rows.sort((a,b) => a.name.localeCompare(b.name));
    else {
      const created = artist => {
        const date = Date.parse(artist.createdAt || artist.created_at || '');
        return Number.isFinite(date) ? date : /^a\d{10,}$/.test(artist.id) ? Number(artist.id.slice(1)) : 0;
      };
      rows.sort((a,b) => created(b) - created(a) || a.id.localeCompare(b.id, undefined, { numeric: true }));
    }
    return rows;
  };
  api.sort = value => { sort = value; renderArtistDirectoryGrid(); };
  artistDirectoryCard = function (artist) {
    const count = artistBuilderSections(artist.id).filter(section => section.visible !== false).length;
    const isPublished = published(artist), id = escape(artist.id);
    const role = String(artist.role || 'Artist').split(/[,·|/]/)[0].trim();
    return `<article class="artist-directory-card"><div class="artist-directory-portrait" style="background:${escape(artist.color || '#eee')}">${artist.image ? `<img src="${escape(artist.image)}" alt="${escape(artist.name)}">` : `<span>${escape(artist.initial || artist.name.slice(0, 2))}</span>`}</div><div class="artist-directory-copy"><div><small>${id} · ${escape(role).toUpperCase()}</small><span class="artist-publish-state ${isPublished ? 'is-live' : ''}">${isPublished ? 'Published' : 'Draft'}</span></div><h2>${escape(artist.name)}</h2><p>${escape(artist.realName || artist.nameEN || '')}</p><b>${count} sections</b></div><div class="artist-directory-actions"><button type="button" class="btn" onclick="openArtistManager(${arg(artist.id)},'data')">Manage profile</button><a class="btn outline" href="${escape(publicHref(artist))}" target="_blank" rel="noopener" aria-label="View profile ${escape(artist.name)}">${externalIcon}<span>View profile</span></a><details class="artist-directory-menu"><summary aria-label="More actions for ${escape(artist.name)}">•••</summary><div><button type="button" ${publicationSaving ? 'disabled' : ''} onclick="HomepageManagement.publish(${arg(artist.id)})">${isPublished ? 'Unpublish' : 'Publish'}</button><button type="button" onclick="HomepageManagement.remove(${arg(artist.id)})">Delete</button></div></details></div></article>`;
  };
  renderArtistDirectoryGrid = function () {
    const grid = document.querySelector('[data-artist-directory-grid]');
    if (!grid) return;
    const artists = artistDirectoryFiltered();
    grid.innerHTML = (artists.length ? artists.map(artistDirectoryCard).join('') : '<p class="artist-directory-empty" role="status">No artists found. Try another name or ID.</p>') + `<button type="button" class="artist-directory-add" onclick="openForm('artists')"><span>＋</span><div><b>Add artist</b><small>A standard profile page is created automatically</small></div></button>`;
  };
  artistDirectoryAdmin = function () {
    ensureArtistPageBuilders();
    artistManagerShell(`<header class="admin-top artist-directory-head"><div><h1>ARTIST MANAGEMENT</h1><p>${db.artists.length} artists · เพิ่ม แก้ไข และเปิดดูหน้าโปรไฟล์รายคน</p></div><button type="button" class="btn" onclick="openForm('artists')">＋ Add artist</button></header><section class="artist-directory-tools"><label><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/></svg><input type="text" value="${escape(artistDirectoryQuery)}" oninput="filterArtistDirectory(this.value)" aria-label="Search artists" placeholder="Search artists..."></label><select aria-label="Sort artists" onchange="HomepageManagement.sort(this.value)"><option value="recent" ${sort === 'recent' ? 'selected' : ''}>Latest</option><option value="name" ${sort === 'name' ? 'selected' : ''}>Name A–Z</option></select></section><section class="artist-directory-grid" data-artist-directory-grid></section><p class="artist-directory-home-note">ⓘ &nbsp; ลำดับศิลปินบนหน้าแรกจัดการได้ที่ <a href="/admin/?section=homepage" onclick="HomepageManagement.openHomepage(event)">Homepage</a> แล้ว</p>`);
    renderArtistDirectoryGrid();
  };
  api.openHomepage = event => { event?.preventDefault(); artistManagerArtistId = ''; adminTab = 'pagecontent'; admin(); document.getElementById('homepage-artist-schedule-order')?.scrollIntoView({ block: 'start' }); };
  api.publish = async id => {
    if (publicationSaving || saver.busy()) return;
    const artist = artistById(id); if (!artist) return;
    publicationSaving = true;
    const previous = { ...(db.siteSettings.artistPublication || {}) };
    db.siteSettings.artistPublication = { ...previous, [artist.id]: !published(artist) };
    renderArtistDirectoryGrid();
    save(false);
    try {
      if (!root.auausaveDB || !(await root.auausaveDB.session())?.data?.session || await syncDatabaseInBackground() !== true) throw new Error('Save failed');
      toast('Artist publication saved');
    } catch (_) { db.siteSettings.artistPublication = previous; save(false); toast('Unable to save. Please try again.'); }
    finally { publicationSaving = false; renderArtistDirectoryGrid(); refreshOrdering(); }
  };
  api.remove = id => {
    const artist = artistById(id);
    // Existing lifecycle owns its confirmation, database deletion and cleanup.
    if (artist) removeItem('artists', artist.id);
  };
  api.isPublished = published;
  api.render = section;
  api.orderState = () => saver.state(orderKey);

  // The retired page's copy stays in settings, but is no longer editable.
  const previousPageSettings = renderPageLanguageSettings;
  renderPageLanguageSettings = function (page = '') { return page === 'artists' ? '' : previousPageSettings(page); };
  const previousAdmin = admin;
  admin = function () {
    previousAdmin();
    if (adminAuthenticated && adminTab === 'artists') document.querySelectorAll('[data-page-content-settings="artists"]').forEach(node => node.remove());
  };
  const previousCards = artistCards;
  artistCards = function (...args) {
    // Reuse the public renderer and its images; publication only affects discovery.
    const template = document.createElement('template'); template.innerHTML = previousCards(...args);
    const artists = homepageOrderedArtists();
    template.content.querySelectorAll('.artist-card').forEach((card, index) => {
      const artist = artists[index];
      if (artist && (!published(artist) || db.siteSettings.homeArtistCards[artist.id]?.visible === false)) card.remove();
    });
    return template.innerHTML;
  };
  if (root.PublicRoutes?.resolve(root.location) === 'admin' && adminAuthenticated) admin();
  else if (root.PublicRoutes?.resolve(root.location) === 'home') router();
})(typeof window === 'undefined' ? globalThis : window);
