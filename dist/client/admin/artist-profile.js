/* Inline Overview and Personal profile. Drafts stay separate from saved/public state. */
(function (root) {
  const model = root.ArtistProfile, e = model.escape, arg = value => e(JSON.stringify(value));
  const drafts = new Map(); let saving = false, draggedCard = null;
  const labels = {personal:'Personal information',sizing:'Sizing',more_about:'More about',favorites:'Favorites',motto:'Motto'};
  const widthLabels = { full: 'Full width', 'two-thirds': '2/3', half: '1/2', 'one-third': '1/3' };
  const eye = shown => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>${shown?'':'<path d="m3 3 18 18"/>'}</svg>`;
  const external = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M10 5H5v15h15v-5"/></svg>';
  const href = artist => artistProfileHref(artist.id);
  const clone = value => structuredClone(value);
  function draft(id = artistManagerArtistId) {
    const artist = artistById(id); if (!artist) return null;
    if (!drafts.has(id)) {
      const info = {...model.profileValues(db.siteSettings.personalProfiles?.[id] || {}),sizingStructured:true};
      const overview = Object.fromEntries(['name','initial','realName','nameEN','role','image'].map(key => [key,artist[key] || '']));
      overview.birth = legacyBirthToDateInput(artist.birth || '');
      overview.published = db.siteSettings.artistPublication?.[id] !== false;
      const personal = {info,mask:model.normalizeVisibility(artist.profileVisibility)};
      drafts.set(id,{overview,personal,initial:clone({overview,personal}),open:Object.fromEntries(model.groups.map(key => [key, personal.mask.groups[key] !== false && (!matchMedia("(max-width:767px)").matches || key === "sizing")])),error:''});
    }
    return drafts.get(id);
  }
  function countChanges(a,b) {
    if (a && typeof a === 'object' && b && typeof b === 'object') return new Set([...Object.keys(a),...Object.keys(b)]).size ? [...new Set([...Object.keys(a),...Object.keys(b)])].reduce((sum,key)=>sum+countChanges(a[key],b[key]),0) : 0;
    return JSON.stringify(a) === JSON.stringify(b) ? 0 : 1;
  }
  const dirty = (state,tab) => countChanges(state[tab],state.initial[tab]);
  const anyDirty = () => [...drafts.values()].some(state => dirty(state,'overview') || dirty(state,'personal')) || root.ArtistSocialsAdmin?.hasDraft?.(artistManagerArtistId);
  const clearDrafts = () => { drafts.clear(); root.ArtistSocialsAdmin?.discard?.(artistManagerArtistId); };
  function groupName(key,artist) { return key === 'more_about' ? 'More about '+personalProfileName(artist,artist.id) : labels[key]; }
  function switchButton(on, action, label) {
    return `<button type="button" class="ap-switch" data-ap-focus="${e(label)}-switch" role="switch" aria-checked="${on}" aria-label="${e(label)}" onclick="${action}" ${saving?'disabled':''}><span></span></button>`;
  }
  function input(key,label,value,{type='text',required=false,area=false,help='',flag='',hidden=false}={}) {
    const control = area ? `<textarea name="${key}" id="ap-${key}" oninput="ArtistProfileAdmin.input(event)" ${required?'required':''}>${e(value)}</textarea>` : `<input type="${type}" name="${key}" id="ap-${key}" value="${e(value)}" oninput="ArtistProfileAdmin.input(event)" ${required?'required':''}>`;
    return `<div class="ap-field${area?' ap-field-wide':''}${hidden?' ap-field-hidden':''}"><div class="ap-field-label"><label for="ap-${key}">${e(label)}${required?' *':''}${hidden?' <span class="ap-hidden-tag">Hidden</span>':''}</label>${flag ? `<button type="button" class="ap-eye" data-ap-focus="field-${flag}" aria-pressed="${hidden}" aria-label="${hidden?'Show':'Hide'} ${e(label)}" onclick="ArtistProfileAdmin.field(${arg(flag)})">${eye(!hidden)}</button>`:''}</div>${control}${help?`<small>${e(help)}</small>`:''}</div>`;
  }
  function header(artist) {
    const role = String(artist.role || 'Artist').split(/[,|·]/)[0].trim(), published = db.siteSettings.artistPublication?.[artist.id] !== false;
    return `<div class="ap-breadcrumb"><a href="/admin/?tab=artists" onclick="ArtistProfileAdmin.back(event)">Artists</a><span>/</span><b>${e(artist.name)}</b></div><header class="ap-identity ap-card"><div class="ap-avatar">${artist.image?`<img src="${e(artist.image)}" alt="${e(artist.name)}">`:e(artist.initial || artist.name.slice(0,2))}</div><div><small>${e(artist.id)} · ${e(role).toUpperCase()}</small><div class="ap-identity-title"><h1>${e(artist.name)}</h1><span class="artist-publish-state${published?' is-live':''}">${published?'Published':'Draft'}</span></div><p>${e([artist.nameEN,artist.realName].filter(Boolean).join(' · '))}</p></div><a class="btn outline" aria-label="View on website ${e(artist.name)}" href="${e(href(artist))}" target="_blank" rel="noopener">${external}<span>View on website</span></a></header>`;
  }
  artistManagerTabs = artist => `<nav class="artist-manager-tabs ap-tabs" aria-label="Artist management">${[['data','Overview'],['personal','Personal profile'],['layout','Page layout'],['socials','Socials']].map(([key,label])=>`<a href="/admin/?tab=artists&artist=${encodeURIComponent(artist.id)}&view=${key}" ${artistManagerTab===key?'aria-current="page" class="active"':''} onclick="event.preventDefault();openArtistManager(${arg(artist.id)},${arg(key)})">${label}${key==='socials'?`<span class="ap-tab-count" data-artist-social-count>${root.ArtistSocialsAdmin.count(artist)}</span>`:''}</a>`).join('')}</nav>`;
  function counts(artist,state) {
    const info=state.personal.info, mask=state.personal.mask;
    const personal = model.personalFields.filter(([,key])=>String(info[key]||'').trim());
    const sizing = model.sizingFields.filter(([,key])=>String(info[key]||'').trim());
    const fingers = model.fingerFields.some(([code])=>info['fingerLeft'+code] || info['fingerRight'+code]);
    return {
      personal:{total:4,shown:personal.filter(([flag])=>mask.fields[flag]!==false).length},
      sizing:{total:8,shown:sizing.filter(([flag])=>mask.fields[flag]!==false).length + (fingers && mask.fields.finger_size!==false ? 1:0)},
      more_about:{total:parseMoreAbout(info.moreAbout).length,shown:parseMoreAbout(info.moreAbout).length},
      favorites:{total:model.parseFavorites(info.favorites).length,shown:model.parseFavorites(info.favorites).length},
      motto:{total:1,shown:String(info.motto||'').trim()?1:0},
    };
  }
  function overview(artist,state) {
    const value=state.overview, stats=counts(artist,state), filled=Object.values(stats).reduce((sum,x)=>sum+x.shown,0);
    const photo=`<div class="ap-photo-drop" ondragover="event.preventDefault();this.classList.add('is-over')" ondragleave="this.classList.remove('is-over')" ondrop="ArtistProfileAdmin.dropPhoto(event)"><div class="ap-photo">${value.image?`<img src="${e(value.image)}" alt="Artist photo">`:'<span>No photo</span>'}</div><div><b>Artist photo</b><p>Square 1:1 · JPG, PNG or WebP · drop a file here</p><div class="ap-photo-actions"><button type="button" class="btn outline" onclick="document.getElementById('ap-photo-input').click()">Replace…</button><input type="file" id="ap-photo-input" accept="image/jpeg,image/png,image/webp" onchange="ArtistProfileAdmin.photo(this.files[0],this)" hidden><button class="btn outline ap-danger" type="button" onclick="ArtistProfileAdmin.removePhoto()">Remove</button></div></div></div>`;
    return `<form class="ap-overview-form" data-artist-overview onsubmit="ArtistProfileAdmin.submit(event,'overview')"><div class="ap-workspace"><div class="ap-main"><section class="ap-card"><h2>Photo</h2>${photo}</section><section class="ap-card"><div class="ap-card-heading"><h2>Artist info</h2><small>ID ${e(artist.id)}</small></div><div class="ap-info-grid">${input('name','Nickname',value.name,{required:true})}${input('initial','Initial',value.initial,{required:true,help:'For the coloured tile'})}${input('realName','Name TH',value.realName,{required:true})}${input('nameEN','Name EN',value.nameEN,{required:true})}${input('birth','Birth date',value.birth,{type:'date',help:'Leave empty to hide'})}${input('role','Role',value.role,{required:true,help:'e.g. ACTOR · SOLO ARTIST · DEXX'})}</div></section></div><aside class="ap-side"><section class="ap-card ap-publish"><div><h2>Published</h2><p>Visible on the website</p></div>${switchButton(value.published,'ArtistProfileAdmin.published()','Publish artist')}</section><section class="ap-card"><small class="ap-kicker">PREVIEW</small><div class="ap-preview"><div class="ap-preview-avatar" data-ap-preview-photo>${value.image?`<img src="${e(value.image)}" alt="">`:e(value.initial)}</div><h2 data-ap-preview-name>${e(value.name)}</h2><p data-ap-preview-role>${e([value.nameEN,value.role].filter(Boolean).join(' · '))}</p></div></section><section class="ap-card ap-stats"><button type="button" onclick="openArtistManager(${arg(artist.id)},'personal')"><b>${filled}</b><span>profile fields</span></button><button type="button" onclick="ArtistProfileAdmin.socials()"><b>${root.ArtistSocialsAdmin.count(artist)}</b><span>socials</span></button><button type="button" onclick="openArtistManager(${arg(artist.id)},'layout')"><b>${artistBuilderSections(artist.id).length}</b><span>page sections</span></button></section></aside></div>${footer(state,'overview')}</form>`;
  }
  function group(key,artist,state) {
    const {info,mask}=state.personal, shown=mask.groups[key]!==false, expanded=state.open[key], stats=counts(artist,state)[key];
    let fields='';
    if (key==='personal' || key==='sizing') {
      const definition=key==='personal'?model.personalFields:model.sizingFields;
      fields=`<div class="ap-field-grid">${definition.map(([flag,field,label])=>input(field,label,info[field]||'',{area:field==='education',flag,hidden:mask.fields[flag]===false})).join('')}</div>`;
      if(key==='sizing') fields+=`<div class="ap-finger-heading"><b>Finger size <small>· unit: cm</small></b><button type="button" class="ap-eye" data-ap-focus="field-finger_size" aria-pressed="${mask.fields.finger_size===false}" aria-label="${mask.fields.finger_size===false?'Show':'Hide'} Finger size" onclick="ArtistProfileAdmin.field('finger_size')">${eye(mask.fields.finger_size!==false)}</button></div><div class="ap-finger-grid${mask.fields.finger_size===false?' ap-field-hidden':''}">${['Left','Right'].map(hand=>`<fieldset><legend>${hand}</legend><div>${model.fingerFields.map(([code,label])=>input('finger'+hand+code,label,info['finger'+hand+code]||'')).join('')}</div></fieldset>`).join('')}</div>`;
    } else if(key==='more_about') {
      fields=input('moreAbout','More details',info.moreAbout||'',{area:true})+`<div class="ap-block-badges" data-ap-blocks></div><div class="ap-writing-rules"><b>Writing rules</b><p>Start every heading with <code>## </code> on its own line, e.g. <code>## Pets</code>. Each heading becomes a block in the same card.</p><p><code>Name : @handle</code> becomes “Name · @handle”. Links follow the platform in the heading (Instagram, X/Twitter, TikTok); Instagram is used when none is named.</p><p>Blocks appear in the order you write them. Text before the first heading is a block without a heading.</p></div>`;
    } else fields=input(key,key==='favorites'?'Favorites':'Motto',info[key]||'',{area:true,help:key==='favorites'?'One item per line, format: Topic | Detail':''});
    return `<section class="ap-card ap-group${shown?'':' is-hidden'}" data-ap-group="${key}"><header><div><h2>${e(groupName(key,artist))}</h2><p data-ap-group-count="${key}">${shown?`${stats.shown} of ${stats.total} fields shown`:'Hidden on website · data is kept'}</p></div><div class="ap-group-controls"><span>${shown?'Shown':'Hidden'}</span>${switchButton(shown,`ArtistProfileAdmin.group(${arg(key)})`,groupName(key,artist))}<button type="button" class="ap-fold" data-ap-focus="fold-${key}" aria-label="${expanded?'Collapse':'Expand'} ${e(groupName(key,artist))}" aria-expanded="${expanded}" aria-controls="ap-group-body-${key}" onclick="ArtistProfileAdmin.fold(${arg(key)})">${expanded?'⌄':'›'}</button></div></header><div class="ap-group-body" id="ap-group-body-${key}" ${expanded?'':'hidden'}>${fields}</div></section>`;
  }
  function summary(artist,state) {
    const data=model.visibleProfile({...artist,profileVisibility:state.personal.mask},state.personal.info,{formatBirth:formatArtistBirthEnglish}), stats=counts(artist,state);
    return `<h2>${e(personalProfileName(artist,artist.id))}’s Profile tab</h2><ul>${model.groups.map(key=>`<li class="${data.groups[key]?'':'is-invisible'}"><i aria-hidden="true"></i><span>${e(groupName(key,artist))}</span><small>${state.personal.mask.groups[key]===false?'off':stats[key].shown}</small></li>`).join('')}</ul><p>Empty fields hide automatically. If every group is off, the Profile tab is removed from the artist page.</p><a class="btn outline" href="${e(href(artist))}" target="_blank" rel="noopener">${eye(true)} Preview profile</a>`;
  }
  function cardName(key, artist) {
    return key === 'favorites' ? 'Favorites & motto' : groupName(key, artist);
  }

  function cardLayoutEditor(artist, state) {
    const saved = state.personal.info.cardLayout;
    const cards = model.normalizeCardLayout(saved);
    return `<details class="ap-card ap-card-arrangement" data-profile-card-editor ${state.cardsOpen ? 'open' : ''}
        ontoggle="ArtistProfileAdmin.cardEditorToggle(this)">
      <summary>Profile card layout</summary>
      <p>Drag or use the arrows to reorder cards. Choose widths that add up to a full row to put two cards side by side. Mobile shows one card per row.</p>
      <ol class="ap-card-order">
        ${cards.map(({ key, width }, index) => {
          const name = e(cardName(key, artist)), id = arg(key);
          return `<li class="ap-card-order-row" data-card-order-key="${key}"
              ondragover="ArtistProfileAdmin.cardDragOver(event)"
              ondragleave="ArtistProfileAdmin.cardDragLeave(event)"
              ondrop="ArtistProfileAdmin.cardDrop(event,${index})">
            <span class="ap-card-order-grip" draggable="${!saving}" aria-hidden="true"
                ondragstart="ArtistProfileAdmin.cardDragStart(event,${id})" ondragend="ArtistProfileAdmin.cardDragEnd()">⠿</span>
            <div class="ap-card-order-name"><b>${name}</b><small data-card-availability="${key}"></small></div>
            <select aria-label="Width for ${name}" data-ap-focus="card-width-${key}"
                onchange="ArtistProfileAdmin.cardWidth(${id},this.value)">
              ${Object.entries(widthLabels).map(([value, label]) =>
                `<option value="${value}"${value === width ? ' selected' : ''}>${label}</option>`).join('')}
            </select>
            <div class="ap-card-order-arrows">
              ${[-1, 1].map(direction => {
                const target = index + direction;
                const disabled = saving || target < 0 || target >= cards.length;
                return `<button type="button" class="btn outline" aria-disabled="${disabled}"
                    aria-label="Move ${name} ${direction < 0 ? 'up' : 'down'}" data-ap-focus="card-${key}-${direction}"
                    onclick="ArtistProfileAdmin.moveCard(${id},${target})">${direction < 0 ? '↑' : '↓'}</button>`;
              }).join('')}
            </div>
          </li>`;
        }).join('')}
      </ol>
      <div class="ap-card-layout-preview-head">
        <b id="ap-card-layout-preview-title">Desktop preview</b>
        <button type="button" class="btn outline" data-ap-focus="card-reset" aria-disabled="${saving || !saved?.length}"
            onclick="ArtistProfileAdmin.resetCards()">Reset layout</button>
      </div>
      <div class="ap-card-layout-preview" data-card-layout-preview aria-labelledby="ap-card-layout-preview-title"></div>
    </details>`;
  }

  function updateCardPreview(artist, state) {
    const target = document.querySelector('[data-card-layout-preview]');
    if (!target) return;
    const { info, mask } = state.personal;
    const profile = model.visibleProfile({ ...artist, profileVisibility: mask }, info, { formatBirth: formatArtistBirthEnglish });
    const rows = model.profileCardRows(profile, info.cardLayout);
    const visible = new Set(rows.flat().map(card => card.key));
    target.innerHTML = rows.length ? rows.flat().map(({ key, span }) =>
      `<div data-preview-card="${key}" style="--profile-card-span:${span}">${e(cardName(key, artist))}</div>`
    ).join('') : '<p>No visible profile cards.</p>';
    document.querySelectorAll('[data-card-availability]').forEach(node => {
      const key = node.dataset.cardAvailability;
      if (visible.has(key)) node.textContent = 'Shown';
      else if (mask.groups[key] === false && (key !== 'favorites' || mask.groups.motto === false)) node.textContent = 'Hidden';
      else node.textContent = 'No visible content';
    });
  }

  function changeCardLayout(change) {
    if (saving) return;
    const state = draft();
    const layout = model.normalizeCardLayout(state.personal.info.cardLayout);
    if (!change(layout)) return;
    state.personal.info.cardLayout = layout;
    state.error = '';
    artistDetailAdmin();
  }

  function personal(artist,state) {
    return `<form data-artist-personal onsubmit="ArtistProfileAdmin.submit(event,'personal')"><div class="ap-workspace ap-personal-workspace"><div class="ap-main"><div class="ap-notice">Switch a group off to hide it on the website. Use the eye to hide a single field. Data is never deleted.</div>${cardLayoutEditor(artist,state)}${model.groups.map(key=>group(key,artist,state)).join('')}</div><aside class="ap-side"><section class="ap-card"><small class="ap-kicker">ON THE WEBSITE</small><div data-ap-summary>${summary(artist,state)}</div></section><section class="ap-card">${input('updatedDate','Profile last updated',state.personal.info.updatedDate||'',{type:'date',help:'Shown as “Profile info last updated on…”'})}</section><section class="ap-card"><small class="ap-kicker">LIVE PREVIEW · WEBSITE</small><div class="ap-more-preview" data-ap-more-preview></div></section></aside></div>${footer(state,'personal')}</form>`;
  }
  function footer(state,tab) {
    return `<div class="ap-savebar${tab==='personal'?' ap-savebar-floating':''}"><span role="status" aria-live="polite" data-ap-status>${state.error?e(state.error):saving?'Saving…':`${dirty(state,tab)} unsaved changes`}</span><div><button type="button" class="btn outline" onclick="ArtistProfileAdmin.discard(${arg(tab)})" ${saving?'disabled':''}>Discard</button><button type="submit" class="btn" ${saving?'disabled':''}>${saving?'Saving…':tab==='personal'?'Save profile':'Save changes'}</button></div></div>`;
  }
  function updateLive() {
    const artist=artistById(artistManagerArtistId), state=draft(); if(!artist||!state)return;
    const tab=artistManagerTab==='personal'?'personal':'overview';
    const status=document.querySelector('[data-ap-status]'); if(status)status.textContent=state.error || (saving?'Saving…':`${dirty(state,tab)} unsaved changes`);
    const name=document.querySelector('[data-ap-preview-name]'); if(name)name.textContent=state.overview.name;
    const role=document.querySelector('[data-ap-preview-role]'); if(role)role.textContent=[state.overview.nameEN,state.overview.role].filter(Boolean).join(' · ');
    const target=document.querySelector('[data-ap-summary]'); if(target)target.innerHTML=summary(artist,state);
    const preview=document.querySelector('[data-ap-more-preview]'); if(preview)preview.innerHTML=model.renderMoreAbout(state.personal.info.moreAbout) || '<p>No content to show.</p>';
    const blocks=parseMoreAbout(state.personal.info.moreAbout), badges=document.querySelector('[data-ap-blocks]');
    if(badges)badges.innerHTML=blocks.map(block=>`<span>${e(block.heading||'Introduction')}</span>`).join('');
    const stats=counts(artist,state);
    for(const key of model.groups){ const node=document.querySelector(`[data-ap-group-count="${key}"]`); if(node&&state.personal.mask.groups[key]!==false)node.textContent=`${stats[key].shown} of ${stats[key].total} fields shown`; }
    updateCardPreview(artist, state);
  }
  const previousDetail=artistDetailAdmin;
  artistDetailAdmin=function(){
    const focused=document.activeElement, focusKey=focused?.dataset.apFocus, focusId=focused?.id;
    const artist=artistById(artistManagerArtistId);
    if(!artist)return previousDetail();
    const state=draft(artist.id);

    artistManagerShell(`${header(artist)}${artistManagerTabs(artist)}${artistManagerTab==='personal'?personal(artist,state):artistManagerTab==='data'?overview(artist,state):artistManagerTab==='socials'?root.ArtistSocialsAdmin.render(artist):root.ArtistLayout.render(artist)}`);
    document.querySelector('.artist-manager')?.classList.add('artist-profile-manager');
    document.querySelectorAll('[data-artist-overview],[data-artist-personal]').forEach(form=>{
      form.setAttribute('aria-busy',String(saving));
      if(saving)form.querySelectorAll('input,textarea,select,button').forEach(control=>control.disabled=true);
    });
    updateLive();
    if (artistManagerTab === 'socials') root.ArtistSocialsAdmin.mount?.(artist);

    const tabs = document.querySelector('.ap-tabs');
    const activeTab = tabs?.querySelector('[aria-current=page]');
    if (activeTab && tabs.scrollWidth > tabs.clientWidth) {
      const tabBox = activeTab.getBoundingClientRect(), navBox = tabs.getBoundingClientRect();
      tabs.scrollLeft += Math.max(0, tabBox.right - navBox.right) + Math.min(0, tabBox.left - navBox.left);
    }
    const nextFocus=focusKey?[...document.querySelectorAll('[data-ap-focus]')].find(node=>node.dataset.apFocus===focusKey):focusId?document.getElementById(focusId):null;
    nextFocus?.focus({preventScroll:true});
  };
  openArtistManager=function(id,tab='data'){
    if(saving)return;
    if(artistManagerArtistId && artistManagerArtistId!==canonicalArtistId(id) && anyDirty()){
      if(!confirm('Discard unsaved artist changes?'))return;
      clearDrafts();
    }
    artistManagerArtistId=canonicalArtistId(id); artistManagerTab=tab; adminTab='artists';
    const url=new URL(location.href);url.pathname='/admin/';url.hash='';url.searchParams.set('tab','artists');url.searchParams.set('artist',artistManagerArtistId);url.searchParams.set('view',tab);
    history.pushState(null,'',url);artistDetailAdmin();
  };
  const api={
    cardEditorToggle(control) {
      if (control.isConnected) draft().cardsOpen = control.open;
    },
    cardWidth(key, width) {
      if (!Object.hasOwn(model.cardWidths, width)) return;
      changeCardLayout(cards => {
        const card = cards.find(item => item.key === key);
        if (!card || card.width === width) return false;
        card.width = width;
        return true;
      });
    },
    moveCard(key, target) {
      changeCardLayout(cards => {
        const index = cards.findIndex(item => item.key === key);
        if (index < 0 || target < 0 || target >= cards.length || target === index) return false;
        cards.splice(target, 0, cards.splice(index, 1)[0]);
        return true;
      });
    },
    resetCards() {
      const state = draft();
      if (saving || !state.personal.info.cardLayout?.length) return;
      state.personal.info.cardLayout = null;
      state.error = '';
      artistDetailAdmin();
    },
    cardDragStart(event, key) {
      if (saving) { event.preventDefault(); return; }
      draggedCard = { artistId: artistManagerArtistId, key };
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', key);
    },
    cardDragOver(event) {
      if (saving || draggedCard?.artistId !== artistManagerArtistId) return;
      event.preventDefault();
      event.currentTarget.classList.add('is-drop-target');
    },
    cardDragLeave(event) {
      if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.classList.remove('is-drop-target');
    },
    cardDragEnd() {
      draggedCard = null;
      document.querySelectorAll('.ap-card-order-row.is-drop-target')
        .forEach(row => row.classList.remove('is-drop-target'));
    },
    cardDrop(event, index) {
      event.preventDefault();
      const source = draggedCard;
      api.cardDragEnd();
      if (source?.artistId === artistManagerArtistId) api.moveCard(source.key, index);
    },
    input(event){const state=draft();if(!state||saving)return;const key=event.target.name;state.error='';if(event.target.closest('[data-artist-overview]'))state.overview[key]=event.target.value;else state.personal.info[key]=event.target.value;updateLive();},
    group(key){if(saving)return;const state=draft();state.personal.mask.groups[key]=state.personal.mask.groups[key]===false;state.open[key]=state.personal.mask.groups[key];artistDetailAdmin();},
    field(key){if(saving)return;const state=draft();state.personal.mask.fields[key]=state.personal.mask.fields[key]===false;artistDetailAdmin();},
    fold(key){const state=draft();state.open[key]=!state.open[key];artistDetailAdmin();},
    published(){if(saving)return;const state=draft();state.overview.published=!state.overview.published;artistDetailAdmin();},
    discard(tab){if(saving)return;const state=draft();state[tab]=clone(state.initial[tab]);state.error='';artistDetailAdmin();},
    back(event){event?.preventDefault();if(saving || (anyDirty()&&!confirm('Discard unsaved artist changes?')))return;clearDrafts();artistManagerArtistId='';const url=new URL('/admin/?tab=artists',location.origin);history.pushState(null,'',url);artistDirectoryAdmin();},
    async submit(event,tab){
      event.preventDefault();if(saving || !event.currentTarget.reportValidity())return;
      const artist=artistById(artistManagerArtistId), state=draft(), id=artist.id;
      const previous=clone({artist,info:db.siteSettings.personalProfiles[id],publication:db.siteSettings.artistPublication});
      saving=true;state.error='';artistDetailAdmin();
      try{
        if(!root.auausaveDB || !(await root.auausaveDB.session())?.data?.session)throw new Error('Sign in to save your changes.');
        if(tab==='overview'){
          const {published,...values}=state.overview;Object.assign(artist,values);
          db.siteSettings.artistPublication={...(db.siteSettings.artistPublication||{}),[id]:published};
        }else{
          db.siteSettings.personalProfiles[id]={...db.siteSettings.personalProfiles[id],...state.personal.info,sizingStructured:true};
          artist.profileVisibility=clone(state.personal.mask);
        }
        save(false);if(await syncDatabaseInBackground()!==true)throw new Error('Unable to save. Your draft is kept. Please try again.');
        const next=tab==='overview'?{...state.overview,image:artist.image}:clone(state.personal);
        state[tab]=next;state.initial[tab]=clone(next);save(false);toast(tab==='personal'?'Profile saved':'Artist saved');
      }catch(error){Object.assign(artist,previous.artist);if(!Object.hasOwn(previous.artist,'profileVisibility'))delete artist.profileVisibility;db.siteSettings.personalProfiles[id]=previous.info;db.siteSettings.artistPublication=previous.publication;save(false);state.error=error.message;}
      finally{saving=false;if(adminTab==='artists' && artistManagerArtistId===id)artistDetailAdmin();}
    },
    removePhoto(){if(saving)return;draft().overview.image='';artistDetailAdmin();},
    dropPhoto(event){event.preventDefault();event.currentTarget.classList.remove('is-over');api.photo(event.dataTransfer.files[0],document.getElementById('ap-photo-input'));},
    photo(file,input){
      if(!file||saving)return;
      if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024){toast('Choose a JPG, PNG or WebP image no larger than 8 MB.');return;}
      const form=input.closest('form'),reader=new FileReader();
      reader.onload=()=>{const image=new Image();image.onload=()=>{if(form.isConnected)openCropImage(input,'image',image,{canChoose:false,orientation:'square',ratio:1,shape:'artist',outputWidth:1000});};image.onerror=()=>toast('Could not read this image.');image.src=reader.result;};
      reader.onerror=()=>toast('Could not read this image.');reader.readAsDataURL(file);
    },
    socials(){ if(!saving) openArtistManager(artistManagerArtistId,'socials'); },
    isDirty:anyDirty,
  };
  root.ArtistProfileAdmin=api;
  const previousCrop=applyCroppedImage;
  applyCroppedImage=function(){
    if(!cropImageState?.input?.closest('[data-artist-overview]'))return previousCrop();
    const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=1000;drawCropState(canvas.getContext('2d'),1000,1000,cropImageState);
    draft().overview.image=canvas.toDataURL('image/jpeg',0.88);closeCropImage();artistDetailAdmin();
  };
  const previousOpenForm=openForm;
  openForm = function (type, id, ...rest) {
    if (type === 'artists' && id) return openArtistManager(id, 'data');
    previousOpenForm(type, id, ...rest);
    if (type === 'artists') {
      document.querySelector('#modal [name="color"]')?.closest('.field')?.remove();
      document.querySelector('#modal .artist-social-editor')?.remove();
    }
  };
  openPersonalProfileForm=function(id){openArtistManager(id,'personal');};
  root.addEventListener('beforeunload',event=>{if(anyDirty()){event.preventDefault();event.returnValue='';}});
  root.addEventListener('click',event=>{
    const link=event.target.closest('a[href]');if(!link || link.target==='_blank' || link.closest('.ap-tabs,.ap-breadcrumb'))return;
    if(saving && document.querySelector('.artist-profile-manager')){event.preventDefault();event.stopImmediatePropagation();return;}
    if(anyDirty() && !confirm('Discard unsaved artist changes?')){event.preventDefault();event.stopImmediatePropagation();}
    else if(anyDirty())clearDrafts();
  },true);
  const previousAdmin=admin;
  admin=function(){
    const url=new URL(location.href),id=url.searchParams.get('artist');
    if(adminAuthenticated && adminTab==='artists' && id && artistById(id)){
      artistManagerArtistId=canonicalArtistId(id);artistManagerTab=['personal','layout','socials'].includes(url.searchParams.get('view'))?url.searchParams.get('view'):'data';
    } else if(adminAuthenticated && adminTab==='artists') artistManagerArtistId='';
    previousAdmin();
  };
  if(adminAuthenticated && adminTab==='artists' && artistManagerArtistId)artistDetailAdmin();
})(window);
