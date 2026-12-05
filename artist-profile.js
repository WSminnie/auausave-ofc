/* Shared Personal profile rules for admin previews and every public artist. */
(function (root) {
  const personalFields = [
    ['zodiac','zodiac','Zodiac sign'], ['chinese_zodiac','chineseZodiac','Chinese zodiac'],
    ['blood_type','bloodType','Blood type'], ['education','education','Education'],
  ];
  const sizingFields = [
    ['height','height','Height'], ['weight','weight','Weight'], ['bust','bust','Bust'],
    ['waist','waist','Waist'], ['shirt','shirtTops','Shirt/Tops'], ['shoe','shoe','Shoe'], ['wrist','wristSize','Wrist'],
  ];
  const groups = ['personal','sizing','more_about','favorites','motto'];
  const cardWidths = { 'full': 12, 'two-thirds': 8, 'half': 6, 'one-third': 4 };
  const defaultCards = [
    { key: 'personal', width: 'one-third' },
    { key: 'sizing', width: 'two-thirds' },
    { key: 'more_about', width: 'full' },
    { key: 'favorites', width: 'full' },
  ];
  const fingerFields = [['T','Thumb'],['I','Index'],['M','Middle'],['R','Ring'],['L','Little']];
  const text = value => value == null ? '' : String(value).trim();
  const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  function normalizeVisibility(value) {
    value = object(value);
    return { ...value,
      groups: { ...Object.fromEntries(groups.map(key => [key,true])), ...object(value.groups) },
      fields: { ...Object.fromEntries([...personalFields,...sizingFields,['finger_size']].map(([key]) => [key,true])), ...object(value.fields) },
    };
  }
  function parseMoreAbout(value) {
    const blocks = []; let current = { heading:null, lines:[] };
    function flush() {
      while (current.lines.length && !text(current.lines[0])) current.lines.shift();
      while (current.lines.length && !text(current.lines.at(-1))) current.lines.pop();
      if (current.lines.some(line => text(line))) blocks.push(current);
    }
    for (const line of String(value ?? '').split(/\r\n|\n|\r/)) {
      const match = /^\s*##\s+(.+?)\s*$/.exec(line);
      if (match) { flush(); current = { heading:match[1], lines:[] }; }
      else current.lines.push(line);
    }
    flush(); return blocks;
  }
  function renderLinkedLine(value, heading) {
    const line = String(value).replace(/^\s*(?:[•-]\s*)?(.+?)\s*:\s*(?=@[\w.]+\s*$)/, '$1 · ');
    const platform = /tiktok/i.test(heading || '') ? 'https://tiktok.com/@' : /\b(x|twitter)\b/i.test(heading || '') ? 'https://x.com/' : 'https://instagram.com/';
    const pattern = /https?:\/\/[^\s<>"']+|(?<![\w@])@[A-Za-z0-9_](?:[A-Za-z0-9_.]{0,28}[A-Za-z0-9_])?/g;
    let result = '', cursor = 0;
    for (const match of line.matchAll(pattern)) {
      result += escape(line.slice(cursor,match.index));
      const raw = match[0], token = raw.startsWith('@') ? raw : raw.replace(/[.,;!?)]+$/, '');
      const href = token.startsWith('@') ? platform + token.slice(1) : token;
      result += `<a href="${escape(href)}" target="_blank" rel="noopener noreferrer">${escape(token)}</a>${escape(raw.slice(token.length))}`;
      cursor = match.index + raw.length;
    }
    return result + escape(line.slice(cursor));
  }
  function renderMoreAbout(value) {
    const blocks = Array.isArray(value) ? value : parseMoreAbout(value);
    if (!blocks.length) return '';
    return `<div class="personal-more-grid" data-block-count="${blocks.length}">${blocks.map(block => `<div class="personal-more-detail">${block.heading ? `<span>${escape(block.heading)}</span>` : ''}<p>${block.lines.map(line => renderLinkedLine(line,block.heading)).join('\n')}</p></div>`).join('')}</div>`;
  }
  function parseFavorites(value) {
    return String(value ?? '').split(/\r?\n/).map(line => {
      const parts = line.split('|'); return {label:text(parts.shift()),value:text(parts.join('|'))};
    }).filter(row => row.label && row.value);
  }
  const range = value => String(value ?? '').replace(/(\d[\d.]*)\s*[-–]\s*(?=\d)/g,'$1–').trim();
  function profileValues(info = {}) {
    const values = { ...info }, legacy = Object.fromEntries(parseFavorites(info.sizing).map(row => [row.label.toLowerCase(),row.value]));
    for (const [,key,label] of sizingFields) {
      if (!text(values[key]) && !info.sizingStructured) values[key] = legacy[label.toLowerCase()] || (key === 'wristSize' ? legacy['wrist size'] : '') || '';
    }
    return values;
  }
  function visibleProfile(artist = {}, original = {}, options = {}) {
    const info = profileValues(original), mask = normalizeVisibility(artist.profileVisibility || artist.profile_visibility);
    const enabled = key => mask.groups[key] !== false, field = key => mask.fields[key] !== false;
    const personal = enabled('personal') ? personalFields.filter(([flag,key]) => field(flag) && text(info[key])).map(([flag,key,label]) => ({flag,label,value:text(info[key])})) : [];
    const birth = (options.formatBirth || text)(artist.birthDate || artist.birth || info.birthday || '');
    if (enabled('personal') && birth) personal.unshift({ flag:'birthday',label:'Birthday',value:birth });
    const sizing = enabled('sizing') ? sizingFields.filter(([flag,key]) => field(flag) && text(info[key])).map(([flag,key,label]) => ({flag,label,value:range(info[key])})) : [];
    let fingers = enabled('sizing') && field('finger_size') ? fingerFields.map(([code,label]) => ({label,left:range(info['fingerLeft'+code]),right:range(info['fingerRight'+code])})) : [];
    if (!fingers.some(row => row.left || row.right)) fingers = [];
    const moreAbout = enabled('more_about') ? parseMoreAbout(info.moreAbout) : [];
    const favorites = enabled('favorites') ? parseFavorites(info.favorites) : [];
    const motto = enabled('motto') ? text(info.motto) : '';
    return { mask,personal,sizing,fingers,moreAbout,favorites,motto, groups:{personal:!!personal.length,sizing:!!(sizing.length || fingers.length),more_about:!!moreAbout.length,favorites:!!favorites.length,motto:!!motto} };
  }
  function hasVisibleProfile(artist, info, options) { return Object.values(visibleProfile(artist,info,options).groups).some(Boolean); }

  function normalizeCardLayout(value) {
    const cards = new Map();
    for (const card of Array.isArray(value) ? value : []) {
      const defaults = defaultCards.find(item => item.key === card?.key);
      if (!defaults || cards.has(card.key)) continue;
      const width = Object.hasOwn(cardWidths, card.width) ? card.width : defaults.width;
      cards.set(card.key, { key: defaults.key, width });
    }
    for (const card of defaultCards) {
      if (!cards.has(card.key)) cards.set(card.key, { ...card });
    }
    return [...cards.values()];
  }

  function profileCardRows(profile, layout) {
    const visible = normalizeCardLayout(layout).filter(({ key }) =>
      profile.groups[key] || (key === 'favorites' && profile.groups.motto)
    );
    const rows = [];
    for (let index = 0; index < visible.length; index++) {
      const first = visible[index], next = visible[index + 1];
      const span = cardWidths[first.width];
      if (next && span + cardWidths[next.width] === 12) {
        rows.push([{ key: first.key, span }, { key: next.key, span: cardWidths[next.width] }]);
        index++;
      } else {
        rows.push([{ key: first.key, span: 12 }]);
      }
    }
    return rows;
  }

  function renderSizing(values, fingers) {
    const metrics = values.filter(row => row.flag === 'height' || row.flag === 'weight');
    const sizes = values.filter(row => ['bust', 'waist', 'shirt', 'shoe'].includes(row.flag));
    const wrist = values.find(row => row.flag === 'wrist');
    const field = (row, label = row.label) =>
      `<span>${escape(label)}</span><strong>${escape(row.value)}</strong>`;
    const fields = rows => rows.map(row => `<div>${field(row)}</div>`).join('');
    return [
      metrics.length ? `<div class="sizing-metrics">${fields(metrics)}</div>` : '',
      sizes.length ? `<div class="sizing-box-grid">${fields(sizes)}</div>` : '',
      wrist ? `<div class="wrist-size">${field(wrist, 'Wrist Size')}</div>` : '',
      fingers,
    ].join('');
  }

  function renderPersonalProfile(artist = {}, info = {}, options = {}) {
    const profile = visibleProfile(artist,info,options);
    if (!Object.values(profile.groups).some(Boolean)) return '';
    const name = escape(options.name || artist.name || artist.nickname || artist.id || 'Artist');
    const custom = Array.isArray(info.cardLayout) && info.cardLayout.length > 0;
    const cardOrder = profileCardRows(profile, info.cardLayout).flat();
    const spans = new Map(cardOrder.map(card => [card.key, card.span]));
    const attrs = key => `data-profile-card="${key}"${custom ? ` style="--profile-card-span:${spans.get(key)}"` : ''}`;
    const rows = values => values.map(row => `<div class="personal-row"><span>${escape(row.label)}</span><strong>${escape(row.value)}</strong></div>`).join('');
    const education = profile.personal.find(row => row.flag === 'education');
    const personal = profile.groups.personal ? `<article class="personal-profile-card personal-basics" ${attrs('personal')}><h3>Personal Information</h3>${rows(profile.personal.filter(row => row.flag !== 'education'))}${education ? `<div class="personal-copy"><span>${escape(education.label)}</span><p>${escape(education.value)}</p></div>` : ''}</article>` : '';
    const fingers = profile.fingers.length ? `<div class="finger-size-heading"><span>FINGER SIZE</span><span>Unit: cm</span></div><div class="finger-table"><table aria-label="Finger size in centimeters"><thead><tr><th scope="col">Hand</th>${profile.fingers.map(row => `<th scope="col">${row.label}</th>`).join('')}</tr></thead><tbody>${[['Left','left'],['Right','right']].map(([hand,key]) => `<tr><th scope="row">${hand}</th>${profile.fingers.map(row => `<td>${escape(row[key])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '';
    const sizing = profile.groups.sizing ? `<article class="personal-profile-card personal-sizing" ${attrs('sizing')}><h3>Sizing</h3>${renderSizing(profile.sizing, fingers)}</article>` : '';
    const more = profile.groups.more_about ? `<article class="personal-profile-card personal-more-about" ${attrs('more_about')}><h3>More About ${name}</h3>${renderMoreAbout(profile.moreAbout)}</article>` : '';
    const favorites = profile.groups.favorites || profile.groups.motto ? `<article class="personal-profile-card personal-favorites" ${attrs('favorites')}>${profile.groups.favorites ? `<h3>Favorites</h3>${rows(profile.favorites)}` : ''}${profile.motto ? `<blockquote><small>MOTTO</small>${escape(profile.motto)}</blockquote>` : ''}</article>` : '';
    const updated = /^\d{4}-\d{2}-\d{2}$/.test(info.updatedDate || '') ? (options.formatUpdated || text)(info.updatedDate) : '';
    const cards = { personal, sizing, more_about: more, favorites };
    const mode = custom ? 'custom' : personal && sizing ? 'paired' : 'single';
    return `<section class="section personal-profile-section"><div class="container"><div class="personal-profile-heading"><div class="personal-profile-title"><h2>${name}’s Profile</h2>${updated ? `<small class="personal-profile-updated">Profile info last updated on <time datetime="${escape(info.updatedDate)}">${escape(updated)}</time></small>` : ''}</div></div><div class="personal-profile-layout personal-profile-layout--${mode}">${cardOrder.map(({ key }) => cards[key]).join('')}</div></div></section>`;
  }
  const api = { personalFields,sizingFields,fingerFields,groups,cardWidths,normalizeCardLayout,profileCardRows,normalizeVisibility,parseMoreAbout,renderMoreAbout,parseFavorites,range,profileValues,visibleProfile,hasVisibleProfile,renderPersonalProfile,escape };
  root.ArtistProfile = api; root.parseMoreAbout = parseMoreAbout;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
