/* Official accounts are saved independently of the artist's other profile fields. */
(function (root) {
  const states = new Map();
  const platforms = new Map([
    ['X', ['X', 'black']], ['Instagram', ['IG', 'instagram']], ['TikTok', ['TT', 'black']],
    ['Weibo', ['WB', 'weibo']], ['Douyin', ['DY', 'black']], ['RedNote', ['RN', 'rednote']],
    ['YouTube', ['YT', 'youtube']], ['Facebook', ['FB', 'facebook']], ['Threads', ['TH', 'black']],
    ['Bilibili', ['BI', 'bilibili']], ['Line', ['LN', 'line']], ['Other', ['', 'other']],
  ]);
  const quickAdd = ['YouTube', 'Facebook', 'Threads', 'Bilibili', 'Line', 'Other'];
  const escape = value => root.ArtistProfile.escape(value);
  const grip = '<svg viewBox="0 0 16 20" fill="currentColor" aria-hidden="true"><circle cx="5" cy="4" r="1.4"/><circle cx="11" cy="4" r="1.4"/><circle cx="5" cy="10" r="1.4"/><circle cx="11" cy="10" r="1.4"/><circle cx="5" cy="16" r="1.4"/><circle cx="11" cy="16" r="1.4"/></svg>';
  const external = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M10 5H5v15h15v-5"/></svg>';
  const more = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>';
  const isAccount = link => link && typeof link === 'object' && !Array.isArray(link);
  const accounts = links => Array.isArray(links) ? links.filter(isAccount) : [];
  const active = link => link.active !== false;
  const fieldText = value => typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  const position = link => Number(fieldText(link.order)) > 0 ? Number(fieldText(link.order)) : Infinity;
  const platformName = value => {
    const name = fieldText(value).trim() || 'Other';
    return name.toLowerCase() === 'xiaohongshu' ? 'RedNote' : name;
  };
  const label = value => platformName(value) === 'Other' ? 'Other link' : platformName(value);

  function safeUrl(value) {
    const url = fieldText(value).trim();
    if (!/^https?:\/\/[^/\s\\]/i.test(url) || /[\s\\]/.test(url)) return '';
    try { return new URL(url).hostname ? url : ''; } catch { return ''; }
  }

  function getState(artist) {
    let state = states.get(artist.id);
    if (!state || (!state.pending && state.source !== artist.socialLinks)) {
      const sorted = accounts(artist.socialLinks).sort((a, b) => position(a) - position(b));
      state = { source: artist.socialLinks, rows: sorted.map((link, key) => ({ key, link })), nextKey: sorted.length };
      states.set(artist.id, state);
    }
    state.artist = artist;
    return state;
  }

  function badge(platform) {
    const [initial, color] = platforms.get(platformName(platform)) || platforms.get('Other');
    return `<span class="as-badge as-badge-${color}" aria-hidden="true">${color === 'other' ? external : initial}</span>`;
  }

  function preview(state) {
    let rows = state.pending?.rows || state.rows;
    if (state.edit && !state.retry && !state.pending) {
      const draft = state.edit.row;
      rows = state.edit.add ? [...rows, draft] : rows.map(row => row.key === draft.key ? draft : row);
    }
    const links = rows.filter(({ link }) => active(link) && safeUrl(link.url));
    return links.length ? `<section class="as-public-row" aria-label="Official socials preview"><h4>Official socials</h4><div class="as-public-links">${links.map(({ link }) => `<a href="${escape(safeUrl(link.url))}" target="_blank" rel="noopener noreferrer">${badge(link.platform)}<span>${escape(label(link.platform))}</span></a>`).join('')}</div></section>` : '<p class="as-preview-empty">The website hides this row when there are no active accounts with a valid link.</p>';
  }

  function statusOptions(link) {
    return `<option value="true"${active(link) ? ' selected' : ''}>Active</option><option value="false"${active(link) ? '' : ' selected'}>Inactive</option>`;
  }

  function orderControl(row, index, locked) {
    const name = escape(label(row.link.platform));
    return `<div class="as-order"><button type="button" class="as-grip" draggable="${!locked}" aria-label="Reorder ${name}" aria-describedby="as-order-help" data-social-focus="grip-${row.key}"${locked ? ' disabled' : ''}>${grip}</button><input class="as-position" type="text" inputmode="numeric" pattern="[0-9]+" value="${index + 1}" aria-label="Position for ${name}" aria-describedby="as-order-help" data-social-focus="position-${row.key}"${locked ? ' disabled' : ''}></div>`;
  }

  function editor(state, index) {
    const { row, add } = state.edit;
    const { key, link } = row;
    const platform = platformName(link.platform);
    const names = platforms.has(platform) ? [...platforms.keys()] : [platform, ...platforms.keys()];
    const url = safeUrl(link.url);
    const disabled = state.pending ? ' disabled' : '';
    const warning = state.edit.invalid ? ' aria-invalid="true"' : '';
    return `<li class="as-account as-editing" data-social-key="${key}">
      <form data-social-form novalidate>
        <header class="as-edit-head">${add ? '' : orderControl(row, index, true)}<span data-social-edit-badge>${badge(platform)}</span><h3>${add ? 'Add account' : 'Editing'} <span aria-hidden="true">·</span> <span data-social-edit-name>${escape(label(platform))}</span></h3>
          <div class="as-actions"><button class="btn outline" type="button" data-social-action="cancel-edit"${disabled}>Cancel</button><button class="btn" type="submit"${disabled}>${state.pending ? 'Saving…' : 'Done'}</button></div>
        </header>
        <div class="as-fields">
          <label><span>Platform</span><select name="platform"${disabled}>${names.map(name => `<option value="${escape(name)}"${name === platform ? ' selected' : ''}>${escape(label(name))}</option>`).join('')}</select></label>
          <label><span>Username</span><input name="username" value="${escape(fieldText(link.username))}" autocomplete="off" placeholder="@username"${disabled}></label>
          <label><span>Profile link</span><span class="as-url-control"><input name="url" type="url" value="${escape(fieldText(link.url))}" placeholder="https://" aria-describedby="as-url-feedback" data-social-focus="url-${key}"${warning}${disabled}><a class="btn outline as-icon-btn" data-social-open-url ${url ? `href="${escape(url)}"` : 'aria-disabled="true"'} target="_blank" rel="noopener noreferrer" aria-label="Open profile link">${external}</a></span></label>
          <label><span>Status</span><select name="active"${disabled}>${statusOptions(link)}</select></label>
        </div>
        <p id="as-url-feedback" class="as-url-feedback" data-state="${url ? 'valid' : state.edit.invalid ? 'invalid' : 'empty'}" role="status">${urlFeedback(state)}</p>
      </form>
    </li>`;
  }

  function urlFeedback(state) {
    if (safeUrl(state.edit.row.link.url)) return 'Link looks valid.';
    if (state.edit.invalid || state.edit.row.link.url) return 'Enter a complete link starting with https:// or http://.';
    return 'Use the full profile address.';
  }

  function rowMarkup(state, row, index) {
    const { key, link } = row;
    if (state.edit?.row.key === key) return editor(state, index);
    const name = escape(label(link.platform));
    const url = safeUrl(link.url);
    const locked = Boolean(state.edit || state.pending || state.remove !== undefined);
    const disabled = locked ? ' disabled' : '';
    return `<li class="as-account" data-social-key="${key}">
      <div class="as-account-main">${orderControl(row, index, locked)}
        <div class="as-identity">${badge(link.platform)}<div><b>${name}</b>${fieldText(link.username) ? `<span>${escape(fieldText(link.username))}</span>` : ''}</div></div>
        <div class="as-profile-link">${url ? `<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(url.replace(/^https?:\/\//i, ''))}</a>` : `<span>${link.url ? 'Invalid profile link' : 'No profile link'}</span>`}</div>
        <div class="as-actions">
          <label class="as-status${active(link) ? ' is-active' : ''}"><select data-social-status data-social-focus="status-${key}" aria-label="Status for ${name}"${disabled}>${statusOptions(link)}</select></label>
          <button type="button" class="btn outline" data-social-action="edit" data-social-focus="edit-${key}" aria-label="Edit ${name}"${disabled}>Edit</button>
          ${locked ? `<button class="btn outline as-icon-btn" type="button" aria-label="More actions for ${name}" disabled>${more}</button>` : `<details class="as-menu"><summary class="btn outline as-icon-btn" aria-label="More actions for ${name}" data-social-focus="menu-${key}">${more}</summary><div class="as-menu-panel"><button type="button" data-social-action="up"${index === 0 ? ' disabled' : ''}>Move up</button><button type="button" data-social-action="down"${index === state.rows.length - 1 ? ' disabled' : ''}>Move down</button><button type="button" data-social-action="remove" class="as-danger">Remove account</button></div></details>`}
        </div>
      </div>
      ${state.remove === key ? `<div class="as-confirm"><p>Remove the ${name} account?</p><div class="as-actions"><button type="button" class="btn outline" data-social-action="cancel-remove" data-social-focus="cancel-remove-${key}">Cancel</button><button type="button" class="btn as-remove" data-social-action="confirm-remove">Remove</button></div></div>` : ''}
    </li>`;
  }

  function feedback(state) {
    return `<p data-social-message role="status" tabindex="-1" data-social-focus="message"${state.retry ? ' class="as-danger"' : ''}>${escape(state.pending ? 'Saving socials…' : state.message || '')}</p>${state.retry ? '<button type="button" class="btn outline" data-social-action="retry" data-social-focus="retry">Retry</button>' : ''}`;
  }

  function content(state) {
    const locked = state.edit || state.pending || state.remove !== undefined;
    return `<header class="as-heading"><h2 id="as-heading">Official socials</h2><p id="as-order-help">Drag the grip or enter a new position. You can also focus the grip and press ↑ or ↓.</p></header>
      <div class="as-feedback" data-social-feedback>${feedback(state)}</div>
      <div class="as-layout"><div class="as-list-pane">
        <ol class="as-list" aria-label="Official accounts"${state.pending ? ' aria-busy="true"' : ''}>${state.rows.map((row, index) => rowMarkup(state, row, index)).join('')}${state.edit?.add ? editor(state, state.rows.length) : ''}</ol>
        <section class="as-add" aria-labelledby="as-add-title"><h3 id="as-add-title">Add account</h3><div>${quickAdd.map(platform => `<button type="button" class="btn outline" data-social-action="add" data-platform="${platform}" data-social-focus="add-${platform}"${locked ? ' disabled' : ''}>+ ${label(platform)}</button>`).join('')}</div></section>
      </div><aside class="ap-card as-preview" aria-labelledby="as-preview-heading"><h3 id="as-preview-heading">On the website</h3><p>Under the artist name, in this order</p><div data-social-preview>${preview(state)}</div><p>Inactive accounts stay here and are hidden on the website.</p></aside></div>`;
  }

  function focus(state, key, scroll = false) {
    if (!key) return;
    [...state.host.querySelectorAll('[data-social-focus]')].find(node => node.dataset.socialFocus === key)?.focus({ preventScroll: !scroll });
  }

  function paint(state, key, scroll) {
    if (!state.host?.isConnected) return;
    state.host.innerHTML = content(state);
    const count = state.host.closest('.artist-manager')?.querySelector('[data-artist-social-count]');
    if (count) count.textContent = state.rows.length;
    focus(state, key, scroll);
  }

  function nextLinks(source, rows) {
    const ordered = rows.map(({ link }, index) => ({ ...link, order: index + 1 }));
    let index = 0;
    // Round-trip opaque legacy values in the JSON array while editing its account records.
    const previous = Array.isArray(source) ? source : [];
    const merged = previous.flatMap(link => {
      if (!isAccount(link)) return [link];
      return index < ordered.length ? [ordered[index++]] : [];
    });
    return [...merged, ...ordered.slice(index)];
  }

  async function persist(state, action) {
    const artist = state.artist;
    state.pending = action;
    state.retry = undefined;
    state.remove = undefined;
    paint(state, 'message');
    let saved;
    try {
      saved = await root.auausaveDB.saveArtistSocialLinks(artist.id, nextLinks(state.source, action.rows));
      if (!Array.isArray(saved)) throw new Error('Invalid save response');
    } catch {
      state.pending = undefined;
      state.retry = action;
      state.message = 'Unable to save socials. Try again.';
      paint(state, 'retry');
      return;
    }
    artist.socialLinks = saved;
    state.source = saved;
    state.rows = accounts(saved).map((link, index) => ({ ...action.rows[index], link }));
    state.edit = undefined;
    state.pending = undefined;
    state.message = action.message;
    if (typeof save === 'function') save(false);
    paint(state, action.focus);
  }

  function move(state, key, target, focusKey) {
    const rows = [...state.rows];
    const from = rows.findIndex(row => row.key === key);
    if (from === -1 || target === from || target < 0 || target >= rows.length) return;
    const [row] = rows.splice(from, 1);
    rows.splice(target, 0, row);
    persist(state, { rows, focus: focusKey, message: `${label(row.link.platform)} moved to position ${target + 1}.` });
  }

  function rowKey(element) {
    return Number(element.closest('[data-social-key]')?.dataset.socialKey);
  }

  function clearFeedback(state) {
    state.retry = undefined;
    state.message = '';
    state.host.querySelector('[data-social-feedback]').innerHTML = feedback(state);
  }

  function updateDraft(state, input) {
    const { link } = state.edit.row;
    if (input.name === 'platform' && input.value !== platformName(link.platform)) link.platform = input.value;
    if (input.name === 'url' || input.name === 'username') link[input.name] = input.value;
    if (input.name === 'active') link.active = input.value === 'true';
    if (state.retry) clearFeedback(state);
    const url = safeUrl(link.url);
    state.edit.invalid = Boolean(link.url && !url);
    const form = input.form;
    const open = form.querySelector('[data-social-open-url]');
    if (url) { open.setAttribute('href', url); open.removeAttribute('aria-disabled'); }
    else { open.removeAttribute('href'); open.setAttribute('aria-disabled', 'true'); }
    if (state.edit.invalid) form.elements.url.setAttribute('aria-invalid', 'true');
    else form.elements.url.removeAttribute('aria-invalid');
    form.querySelector('[data-social-edit-name]').textContent = label(link.platform);
    form.querySelector('[data-social-edit-badge]').innerHTML = badge(link.platform);
    const validation = form.querySelector('.as-url-feedback');
    validation.dataset.state = url ? 'valid' : state.edit.invalid ? 'invalid' : 'empty';
    if (validation.textContent !== urlFeedback(state)) validation.textContent = urlFeedback(state);
    const target = state.host.querySelector('[data-social-preview]');
    const html = preview(state);
    if (target.dataset.html !== html) { target.innerHTML = html; target.dataset.html = html; }
  }

  function commitPosition(state, input) {
    if (state.pending || state.edit || !input.isConnected) return;
    const key = rowKey(input);
    const current = state.rows.findIndex(row => row.key === key);
    const next = input.value.trim();
    if (!/^\d+$/.test(next) || Number(next) < 1 || Number(next) > state.rows.length) {
      input.value = current + 1;
      state.host.querySelector('[data-social-message]').textContent = `Enter a position from 1 to ${state.rows.length}.`;
      return;
    }
    input.value = current + 1;
    move(state, key, Number(next) - 1, `position-${key}`);
  }

  function click(state, event) {
    const button = event.target.closest('[data-social-action]');
    const openMenu = state.host.querySelector('.as-menu[open]');
    if (openMenu && !openMenu.contains(event.target)) openMenu.open = false;
    if (!button || state.pending) return;
    const action = button.dataset.socialAction;
    const key = rowKey(button);
    const index = state.rows.findIndex(row => row.key === key);
    if (action === 'retry') return persist(state, state.retry);
    clearFeedback(state);
    if (action === 'edit' || action === 'add') {
      const add = action === 'add';
      const row = add ? { key: state.nextKey++, link: { platform: button.dataset.platform, active: true } } : state.rows[index];
      state.edit = { row: { ...row, link: { ...row.link } }, add, invalid: Boolean(row.link.url && !safeUrl(row.link.url)), returnFocus: button.dataset.socialFocus };
      paint(state, `url-${row.key}`, add);
    } else if (action === 'cancel-edit') {
      const returnFocus = state.edit.returnFocus;
      state.edit = undefined;
      paint(state, returnFocus);
    } else if (action === 'remove') {
      state.remove = key;
      paint(state, `cancel-remove-${key}`);
    } else if (action === 'cancel-remove') {
      state.remove = undefined;
      paint(state, `menu-${key}`);
    } else if (action === 'confirm-remove') {
      const rows = state.rows.filter(row => row.key !== key);
      const next = rows[Math.min(index, rows.length - 1)];
      persist(state, { rows, focus: next ? `menu-${next.key}` : 'add-YouTube', message: `${label(state.rows[index].link.platform)} removed.` });
    } else if (action === 'up' || action === 'down') {
      move(state, key, index + (action === 'up' ? -1 : 1), `menu-${key}`);
    }
  }

  function mount(artist) {
    const host = document.querySelector('[data-artist-socials]');
    if (!host) return;
    const state = getState(artist);
    state.host = host;
    if (host.dataset.mounted) return;
    host.dataset.mounted = 'true';
    host.addEventListener('click', event => click(state, event));
    host.addEventListener('input', ({ target }) => {
      if (target.closest('[data-social-form]')) updateDraft(state, target);
    });
    host.addEventListener('change', ({ target }) => {
      if (target.matches('.as-position')) return setTimeout(() => commitPosition(state, target), 0);
      if (!target.matches('[data-social-status]') || state.pending) return;
      const key = rowKey(target);
      const rows = state.rows.map(row => row.key === key ? { ...row, link: { ...row.link, active: target.value === 'true' } } : row);
      persist(state, { rows, focus: `status-${key}`, message: 'Account status saved.' });
    });
    host.addEventListener('submit', event => {
      event.preventDefault();
      if (state.pending || !state.edit) return;
      const { row, add } = state.edit;
      const url = safeUrl(row.link.url);
      if (!url) {
        const input = event.target.elements.url;
        state.edit.invalid = true;
        input.setAttribute('aria-invalid', 'true');
        const validation = event.target.querySelector('.as-url-feedback');
        validation.dataset.state = 'invalid';
        validation.textContent = urlFeedback(state);
        input.focus();
        return;
      }
      const savedRow = { ...row, link: { ...row.link, url, username: fieldText(row.link.username).trim() } };
      const rows = add ? [...state.rows, savedRow] : state.rows.map(item => item.key === row.key ? savedRow : item);
      persist(state, { rows, focus: `edit-${row.key}`, message: `${label(row.link.platform)} ${add ? 'added' : 'saved'}.` });
    });
    host.addEventListener('keydown', event => {
      const target = event.target;
      if (event.key === 'Escape') {
        const menu = target.closest('.as-menu[open]');
        if (menu) { menu.open = false; menu.querySelector('summary').focus(); }
        else target.closest('[data-social-key]')?.querySelector('[data-social-action^="cancel-"]')?.click();
      }
      if (event.key === 'Enter' && target.matches('.as-position')) {
        event.preventDefault();
        commitPosition(state, target);
      }
      if (target.matches('.as-grip') && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
        event.preventDefault();
        const key = rowKey(target);
        move(state, key, state.rows.findIndex(row => row.key === key) + (event.key === 'ArrowUp' ? -1 : 1), `grip-${key}`);
      }
    });
    host.addEventListener('focusin', ({ target }) => {
      if (target.matches('.as-position')) target.select();
      const menu = host.querySelector('.as-menu[open]');
      if (menu && !menu.contains(target)) menu.open = false;
    });
    host.addEventListener('dragstart', event => {
      if (!event.target.matches('.as-grip[draggable="true"]')) { event.preventDefault(); return; }
      state.drag = rowKey(event.target);
      event.dataTransfer.setData('text/plain', String(state.drag));
      event.dataTransfer.effectAllowed = 'move';
    });
    function clearDrop() {
      host.querySelector('[data-drop]')?.removeAttribute('data-drop');
    }
    host.addEventListener('dragover', event => {
      if (state.drag === undefined) return;
      clearDrop();
      const row = event.target.closest('[data-social-key]');
      if (!row || rowKey(row) === state.drag) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      const from = state.rows.findIndex(item => item.key === state.drag);
      const to = state.rows.findIndex(item => item.key === rowKey(row));
      row.dataset.drop = from < to ? 'after' : 'before';
    });
    host.addEventListener('drop', event => {
      if (state.drag === undefined) return;
      event.preventDefault();
      const key = state.drag;
      state.drag = undefined;
      clearDrop();
      move(state, key, state.rows.findIndex(row => row.key === rowKey(event.target)), `grip-${key}`);
    });
    host.addEventListener('dragend', () => { state.drag = undefined; clearDrop(); });
  }

  root.ArtistSocialsAdmin = {
    count: artist => accounts(artist.socialLinks).length,
    render: artist => `<section class="as-socials" data-artist-socials aria-labelledby="as-heading">${content(getState(artist))}</section>`,
    mount,
    hasDraft: artistId => Boolean(states.get(artistId)?.edit || states.get(artistId)?.retry),
    discard(artistId) { if (!states.get(artistId)?.pending) states.delete(artistId); },
  };
})(window);
