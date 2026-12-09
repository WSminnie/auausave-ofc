/* Project presentation only. Data, sheet readers and persistence belong to app.js. */
window.installProjectPresentation = function () {
  'use strict';
  if (window.ProjectPresentation) return;
  const esc = value => escapePageText(String(value ?? ''));
  const money = value => projectSummaryMoney(value);
  const statusText = { active: 'Open', upcoming: 'Coming soon', closed: 'Closed' };
  const thaiStatus = { active: 'กำลังเปิดรับ', upcoming: 'เร็ว ๆ นี้', closed: 'ปิดแล้ว' };
  const typeText = p => p.projectType === 'personalSupportQueue' ? 'Personal Support Queue' : p.projectType === 'foodSupportQueue' ? 'Donation + Personal Support Queue' : 'Donation';
  const q = (s, root = document) => root.querySelector(s);
  const qa = (s, root = document) => [...root.querySelectorAll(s)];
  const element = (tag, cls, html = '') => { const n = document.createElement(tag); n.className = cls; n.innerHTML = html; return n; };
  const image = p => p.cardImage ? `<img src="${esc(p.cardImage)}" alt="${esc(p.title)}" loading="lazy">` : `<span class="pr-image-fallback">${esc(p.title?.slice(0, 2))}</span>`;
  const back = '<a class="pr-back" href="#projects">← Our Projects</a>';
  const artwork = p => p.banner ? `<div class="pr-artwork"><img src="${esc(p.banner)}" alt="${esc(p.title)}"></div>` : '';
  const bilingual = (en, th) => `${en}<small class="pr-thai">${th}</small>`;
  const disclaimer = () => `<p class="pr-disclaimer">${bilingual('Amount shown before international transfer fees.', 'ยอดแสดงก่อนหักค่าธรรมเนียมการโอนต่างประเทศ')}</p>`;
  const badge = p => `<span class="pr-badge is-${esc(p.status)}">${statusText[p.status] || esc(p.status)}</span>`;
  const publicItems = () => { const s = db.siteSettings.projects; return s.items.filter(p => p.visible !== false && s.sections.some(g => g.id === p.sectionId)); };
  let hubFilter;
  let adminFilter = 'all';

  function card(p, filter) {
    const closed = p.status === 'closed', soon = p.status === 'upcoming', queue = p.projectType === 'personalSupportQueue', combined = p.projectType === 'foodSupportQueue';
    const action = soon ? 'View details' : closed ? 'View summary' : queue ? 'Join queue' : 'Donate now';
    let amount = '';
    if (closed) amount = p.finalDonationAmount != null && p.finalDonationAmount !== '' ? 'Final ' + money(p.finalDonationAmount) : 'Goal ' + money(p.goal);
    else if (soon) amount = `Goal ${money(p.goal)}${p.openingBalance != null && p.openingBalance !== '' ? ' · Carry-over ' + money(p.openingBalance) : ''}`;
    else if (queue) amount = `<span data-personal-project-card-count="${esc(p.id)}">${p.sheetUrl ? '<span class="pr-skeleton" aria-label="Loading queue count"></span>' : '0 / 0 คิว'}</span>`;
    else if (combined) amount = `<span data-food-project-card-total="${esc(p.id)}">${money(p.openingBalance || 0)}</span><span data-food-project-card-queue="${esc(p.id)}">${p.sheetUrl ? 'Loading…' : '0 / 0 คิว'}</span>`;
    else amount = `<strong data-project-card-total="${esc(p.id)}">${p.sheetUrl ? '<span class="pr-skeleton" aria-label="Loading donations"></span>' : money(p.openingBalance || 0)}</strong><span class="pr-card-goal"> / ${money(p.goal)}</span>`;
    const donationProgress = !closed && !soon && !queue && !combined;
    const metric = `<div class="pr-card-metric"><div class="pr-card-amount${donationProgress ? ' has-progress' : ''}">${donationProgress ? `<span class="pr-card-funds">${amount}</span><b data-card-percent>${p.sheetUrl ? '…' : ''}</b>` : amount}</div>${donationProgress ? '<div class="pr-card-progress" role="progressbar" aria-label="Donation progress" aria-valuemin="0" aria-valuemax="100"><i></i></div>' : ''}</div>`;
    return `<article class="pr-hub-card is-${esc(p.status)} ${filter === 'upcoming' ? 'pr-coming-card' : ''} ${filter === 'closed' ? 'pr-compact-card' : ''}"><a class="pr-card-image" href="#project/${esc(p.slug)}" aria-label="${esc(p.title)}">${image(p)}${badge(p)}</a><div class="pr-card-copy"><span class="pr-type">${typeText(p)}</span><h2><span>${esc(p.title)}</span></h2>${metric}${filter === 'upcoming' ? '<p class="pr-coming-note">Payment details will appear once the project opens.</p>' : ''}<a class="pr-card-action ${closed || soon ? 'is-outline' : ''}" href="#project/${esc(p.slug)}">${action}</a></div></article>`;
  }
  projectHubPage = function (filter) {
    ensureProjectSettings();
    const items = publicItems();
    const tabs = ['all', 'active', 'upcoming', 'closed'].filter(s => s === 'all' || items.some(p => p.status === s));
    // First entry defaults to Open. A chosen filter is only local display state.
    if (!q('.pr-hub')) hubFilter = filter || (tabs.includes('active') ? 'active' : 'all');
    else hubFilter = filter || hubFilter;
    if (!tabs.includes(hubFilter)) hubFilter = tabs.includes('active') ? 'active' : 'all';
    const selected = items.filter(p => hubFilter === 'all' || p.status === hubFilter);
    const groups = db.siteSettings.projects.sections.map(s => {
      const children = selected.filter(p => p.sectionId === s.id);
      return children.length ? `<section class="pr-hub-group presenter-group"><h2>${esc(s.title)}</h2><div class="presenter-grid pr-hub-grid">${children.map(p => card(p, hubFilter)).join('')}</div></section>` : '';
    }).join('');
    app.innerHTML = nav('projects') + `<main class="pr-hub"><section class="page-hero"><div class="container"><h1>OUR PROJECTS</h1><p>Every donation drive and food support project, all in one place.</p></div></section><section class="section pr-hub-content" style="padding-top:25px"><div class="container"><div class="pr-tabs" role="tablist" aria-label="Project status">${tabs.map(s => `<button type="button" role="tab" aria-selected="${s === hubFilter}" data-filter="${s}">${s === 'all' ? 'All' : statusText[s]}</button>`).join('')}</div>${groups || '<p class="pr-empty">No projects yet</p>'}</div></section></main>` + footer();
    qa('[data-filter]', q('.pr-tabs')).forEach((b,index,buttons) => {
      b.onclick = () => { projectHubPage(b.dataset.filter); q(`[data-filter="${b.dataset.filter}"]`, q('.pr-tabs')).focus(); };
      b.onkeydown = event => {
        const key=event.key;
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(key))return;
        event.preventDefault();
        const next=key==='Home'?0:key==='End'?buttons.length-1:(index+(key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;
        buttons[next].click();
      };
    });
    selected.filter(p => p.status === 'active').forEach(p => {
      if (p.projectType === 'personalSupportQueue') refreshPersonalProjectCardCount(p);
      else if (p.projectType === 'foodSupportQueue') refreshFoodProjectCardTotal(p);
      else if (p.sheetUrl) refreshProjectCardTotal(p);
      else window.ProjectPresentation.cardTotal(p, Math.max(0, Number(p.openingBalance) || 0));
    });
  };

  const originalDetail = projectDetailPage;
  projectDetailPage = function (slug) {
    ensureProjectSettings();
    const p = db.siteSettings.projects.items.find(p => p.slug === slug && p.visible !== false);
    if (!p) return originalDetail(slug);
    if (p.status === 'upcoming' && p.projectType !== 'personalSupportQueue' && p.projectType !== 'foodSupportQueue') {
      app.innerHTML = nav('projects') + `<main class="pr-detail pr-upcoming"><div class="container">${back}${artwork(p)}<section class="pr-dark pr-coming-message"><span class="pr-kicker">● COMING SOON · ยังไม่เปิดรับ</span><h1>${esc(p.title)}</h1><p>${bilingual('This project is not open for donations yet. Please wait for the announcement before transferring.', 'โปรเจกต์นี้ยังไม่เปิดรับยอดโดเนท กรุณารอประกาศเปิดรับก่อนโอนนะคะ')}</p></section><div class="pr-goal-grid"><article class="pr-white"><span class="pr-kicker">${bilingual('PROJECT GOAL', 'เป้าหมาย')}</span><strong class="pr-big-number">${money(p.goal)}</strong></article><article class="pr-white"><span class="pr-kicker">${bilingual('CARRY-OVER', 'ยอดยกมา')}</span><strong class="pr-big-number">${money(p.openingBalance || 0)}</strong><p class="pr-muted">${bilingual('Leftover from the previous project, added once this project opens.', 'ยอดคงเหลือจากโปรเจกต์ก่อนหน้า นับรวมเมื่อเปิดรับ')}</p></article></div><div class="pr-locked"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/></svg><p><b>Payment details, the donation form and live updates appear once the project opens.</b><small class="pr-thai">ช่องทางการโอน, QR Code, ฟอร์มแจ้งยอด และยอดอัปเดตสด จะแสดงในหน้านี้เมื่อเปิดรับ</small></p></div></div></main>` + footer();
      return;
    }
    if (p.status === 'closed' && p.projectType === 'personalSupportQueue') {
      foodSupportQueuePage(p);
      styleQueue(p);
      return;
    }
    originalDetail(slug);
    if (p.status === 'closed') styleClosed(p);
    else if (['personalSupportQueue', 'foodSupportQueue'].includes(p.projectType)) styleQueue(p);
    else styleDonation(p);
  };

  function styleDonation(p) {
    const main = q('main');
    if (!main) return;
    main.className = 'pr-detail pr-donation';
    const container = q('.project-media-section .container');
    container.insertAdjacentHTML('afterbegin', back);
    const payment = q('.project-payment-grid'), callout = q('.project-form-callout');
    const how = element('section', 'pr-how', '<h2>How to donate</h2><div class="pr-how-grid"></div>');
    payment.before(how);
    const transfer = element('article', 'pr-white pr-transfer', `<span class="pr-kicker">${bilingual('STEP 01 · TRANSFER', 'โอนเงิน')}</span><div class="pr-transfer-content"></div>`);
    q('.pr-transfer-content', transfer).append(q('.project-qr-placeholder'), q('.project-account-card'));
    const account = q('.project-account-card', transfer);
    qa(':scope > span,:scope > h2,:scope > small', account).forEach(n => n.remove());
    const labels = [['Bank', 'ธนาคาร'], ['Account number', 'เลขที่บัญชี'], ['Account name', 'ชื่อบัญชี']];
    qa('dt', account).forEach((n, i) => n.innerHTML = `${labels[i][0]} <span>· ${labels[i][1]}</span>`);
    const transferActions = element('div', 'pr-transfer-actions');
    const copy = element('button', 'pr-button', 'Copy account number');
    const saveQr = element('button', 'pr-button', 'Save QR');
    copy.type = saveQr.type = 'button';
    copy.setAttribute('aria-live', 'polite');
    const accountNumber = () => q('dl > div:nth-child(2) dd', account)?.textContent.trim() || '';
    copy.disabled = !accountNumber() || accountNumber() === '—';
    saveQr.disabled = !q('.project-qr-placeholder img', transfer);
    let copiedTimer;
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(accountNumber());
        clearTimeout(copiedTimer);
        copy.textContent = 'Copied';
        copiedTimer = setTimeout(() => { copy.textContent = 'Copy account number'; }, 2000);
      } catch {
        toast('Unable to copy the account number. Please copy it manually.');
      }
    };
    saveQr.onclick = async () => {
      const qr = q('.project-qr-placeholder img', transfer);
      if (!qr) return;
      saveQr.disabled = true;
      try {
        const response = await fetch(qr.currentSrc || qr.src);
        if (!response.ok) throw new Error('QR image download failed');
        const blob = await response.blob();
        const extension = ({'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/svg+xml':'svg','image/gif':'gif','image/avif':'avif'})[blob.type] || 'png';
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `qr-code.${extension}`;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch {
        toast('Unable to download the QR image. Please try again.');
      } finally {
        saveQr.disabled = false;
      }
    };
    transferActions.append(copy, saveQr);
    transfer.append(transferActions);
    transfer.insertAdjacentHTML('beforeend', `<p class="pr-muted pr-verify">${bilingual('Please verify the account name before transferring.', 'กรุณาตรวจสอบชื่อบัญชีก่อนทำรายการทุกครั้ง')}</p>`);
    const originalButton = q('.project-form-cta', callout);
    const formCard = element('article', 'pr-submit', `<span class="pr-kicker">${bilingual('STEP 02 · SUBMIT THE FORM', 'กรอกฟอร์มแจ้งยอด')}</span><h3>Submit the donation form to show your contribution</h3><p class="pr-muted">กรอกฟอร์มแจ้งยอดเพื่อให้ยอดขึ้นบนเว็บไซต์</p><p class="pr-muted">${bilingual("Only form submissions are shown on the website. Don't forget to attach your transfer slip.", 'ระบบจะแสดงยอดจากคำตอบในฟอร์มเท่านั้น อย่าลืมแนบหลักฐานการโอนให้ครบถ้วน')}</p>`);
    originalButton.className = 'pr-button pr-red';
    originalButton.textContent = 'Open Google Form';
    formCard.append(originalButton);
    q('.pr-how-grid', how).append(transfer, formCard);
    payment.remove(); callout.remove();
    const live = q('.donation-live .container');
    const kpis = q('.donation-kpi-grid');
    const dark = element('section', 'pr-dark pr-live', `<div class="pr-live-heading"><span><b class="pr-live-label">● LIVE UPDATE</b><small data-donation-status>${p.sheetUrl ? 'Loading…' : 'Google Sheet is not connected'}</small></span><b class="pr-open-label">NOW OPEN · กำลังเปิดรับ</b></div><h1>${esc(p.title)}</h1>`);
    const total = q('[data-donation-total]'), remaining = q('[data-donation-remaining]'), percent = q('[data-donation-percent]'), progress = q('.donation-progress');
    const numbers = element('div', 'pr-live-numbers', `<div><b>${bilingual('Total raised', 'ยอดโดเนทปัจจุบัน')}</b></div><div class="pr-remaining"><b>${bilingual('Remaining', 'ยอดที่เหลือ')}</b></div>`);
    numbers.children[0].append(total);
    numbers.children[0].insertAdjacentHTML('beforeend', `<p>${bilingual('Includes carry-over ' + money(p.openingBalance || 0), 'รวมยอดยกมาแล้ว')}</p>`);
    numbers.children[1].append(remaining);
    numbers.children[1].insertAdjacentHTML('beforeend', `<p>${bilingual('To reach our goal', 'ก่อนถึงเป้าหมายของโปรเจกต์')}</p><p class="pr-goal-thanks" hidden>Thank you for all your support.<small class="pr-thai">ขอบคุณทุกแรงสนับสนุน</small></p>`);
    dark.append(numbers, progress);
    const meta = element('div', 'pr-progress-meta', `<span>Goal <b>${money(p.goal)}</b> · เป้าหมาย</span>`);
    meta.prepend(percent); dark.append(meta);
    live.prepend(dark);
    q('.donation-live-head').remove(); kpis.remove();
    styleLedger(p);
    goalState();
  }
  function goalState() {
    const live = q('.pr-live');
    if (!live) return;
    const remaining = q('[data-donation-remaining]', live);
    const reached = remaining && Number(remaining.textContent.replace(/[^\d.-]/g, '')) === 0;
    live.classList.toggle('is-reached', Boolean(reached));
    const label = q('.pr-remaining > b', live);
    if (label) label.innerHTML = reached ? bilingual('Goal reached ✓', 'ยอดถึงเป้าหมายแล้ว') : bilingual('Remaining', 'ยอดที่เหลือ');
    const thanks = q('.pr-goal-thanks', live);
    if (thanks) thanks.hidden = !reached;
    const bar = q('.donation-progress', live), percentage = q('[data-donation-percent]', live);
    if (bar && percentage) bar.setAttribute('aria-valuenow', percentage.textContent.replace('%', ''));
  }
  function styleClosed(p) {
    const main = q('main'); main.classList.add('pr-detail', 'pr-closed');
    const hero = q('.completed-project-hero'); hero.classList.add('pr-dark');
    q(':scope > span', hero).textContent = '● PROJECT CLOSED · ปิดโปรเจกต์แล้ว';
    q('p', hero).innerHTML = bilingual('Thank you for all your support and for being a part of this journey with us.', 'ขอบคุณที่มาร่วมเป็นส่วนหนึ่งของโปรเจกต์นี้ไปด้วยกันนะคะ');
    const report = q('.completed-report-link'); if (report) report.textContent = 'View project summary';
    q('.completed-section-head h2').textContent = 'Final summary';
    const total = q('.completed-total-raised'); total.classList.add('pr-white');
    q('.completed-total-head > span').innerHTML = bilingual('Total funds', 'ยอดรวมทั้งหมด');
    const goal = q(':scope > small', total); goal.innerHTML = `Goal <b>${money(p.goal)}</b> · เป้าหมาย`;
    const badgeNode = q('.completed-total-head em'); if (badgeNode?.textContent === 'Project closed') badgeNode.hidden = true;
    const groups = element('div', 'pr-closing-grid');
    const funds = q('.completed-summary-group'), closing = q('.completed-closing-group');
    funds.before(groups); groups.append(funds, closing);
    q('h3', funds).innerHTML = bilingual('Funds received', 'ยอดที่ได้รับ');
    q('h3', closing).innerHTML = bilingual('Project closing', 'ปิดยอด');
    const note = q('.completed-expense-note'); if (note) note.innerHTML = bilingual('Any expenses exceeding the total donations were fully covered by the fanbase.', 'ค่าใช้จ่ายส่วนที่เกินจากยอดโดเนท ทางบ้านเป็นผู้ออกค่าใช้จ่ายเองทั้งหมด');
    styleLedger(p);
  }
  function styleLedger(p) {
    const ledger = q('.donation-ledger'); if (!ledger) return;
    ledger.classList.add('pr-ledger');
    const title = q('.donation-card-head h3', ledger); title.textContent = p.status === 'closed' ? 'Donation summary' : 'Latest donations';
    const kicker = q('.donation-card-head span', ledger); if (kicker && p.status !== 'closed') kicker.remove();
    qa('.donation-ledger-head span', ledger).forEach((n, i) => n.textContent = ['DATE', 'TIME', 'AMOUNT'][i]);
    const auto = q('.donation-card-head > b', ledger); if (auto) auto.textContent = '● AUTO UPDATE';
    qa('.donation-disclaimer').forEach(n => n.remove());
    ledger.insertAdjacentHTML('beforeend', disclaimer());
    const list = q('[data-donation-list]', ledger);
    if (!p.sheetUrl) {
      const opening = Math.max(0, Number(p.openingBalance) || 0);
      list.innerHTML = `${opening ? `<div class="donation-carry-over-row"><span>Carry-over</span><time>—</time><strong>${money(opening)}</strong></div>` : ''}<div class="pr-empty">${bilingual('No donations yet', 'ยังไม่มียอดโดเนท')}</div>`;
    }
    ledgerDisclosure();
    if (p.status === 'closed' && !p.sheetUrl) {
      const total = element('div','pr-ledger-total',`<span>Total funds</span><time>—</time><strong>${money(p.finalDonationAmount)}</strong>`);
      q('.pr-disclaimer',ledger).before(total);
    }
  }
  function ledgerDisclosure(settled = false) {
    const list = q('.pr-ledger [data-donation-list]'); if (!list) return;
    const rows = qa(':scope > div', list).filter(n => !n.matches('.donation-carry-over-row,.donation-anonymous-row,.donation-total-row,.empty,.pr-empty'));
    let empty = q('.empty,.pr-empty',list);
    if (!rows.length && settled && !empty) { empty=element('div','pr-empty');list.append(empty); }
    if (empty) empty.innerHTML = !settled && /กำลัง|Loading/.test(empty.textContent) ? bilingual('Loading donations…','กำลังโหลดรายการ') : bilingual('No donations yet','ยังไม่มียอดโดเนท');
    const ledger = list.closest('.pr-ledger');
    let button = q('.pr-ledger-toggle', ledger);
    if (!button) { button = element('button', 'pr-button pr-ledger-toggle'); button.type = 'button'; list.after(button); }
    const sync = () => {
      rows.forEach((r, i) => r.hidden = i >= 10 && !list.classList.contains('show-all'));
      button.hidden = rows.length <= 10;
      button.textContent = list.classList.contains('show-all') ? 'Show less' : `View all ${rows.length} records`;
      button.setAttribute('aria-expanded', String(list.classList.contains('show-all')));
    };
    button.onclick = () => { list.classList.toggle('show-all'); sync(); };
    const total = q('.donation-total-row', list);
    if (total) { total.classList.add('pr-ledger-total'); button.after(total); }
    sync();
  }
  const originalRefreshDonations = refreshProjectDonations;
  refreshProjectDonations = async function (...args) {
    const origin = q('main');
    await originalRefreshDonations(...args);
    if (!origin?.isConnected) return;
    // Only decorate the current project, never a page reached while a sheet was pending.
    ledgerDisclosure(true); goalState();
    const status = q('.pr-live [data-donation-status]');
    if (status?.textContent.startsWith('Updated from Google Form')) {
      const time = status.textContent.split(' · ').at(-1);
      status.innerHTML = `<span class="pr-live-full">Updated from Google Form · </span>${esc(time)}`;
    }
    if (status && !status.textContent.startsWith('Updated')) {
      const error = /ไม่สำเร็จ/.test(status.textContent);
      if (error) {
        status.textContent = 'Unable to update. Please try again.';
        const empty = q('.pr-ledger .empty'); if (empty) empty.textContent = 'Unable to load donations. Please try again.';
      }
    }
  };
  function styleQueue(p) {
    const main = q('main'); main.classList.add('pr-detail', 'pr-queue');
    // Combined legacy projects retain both their existing donation and queue surfaces.
    if (p.projectType !== 'personalSupportQueue') return;
    const summary = q('.queue-summary'), top = element('section', 'pr-white pr-queue-hero');
    const description = q('.project-detail-description');
    const announcement = q('.food-project-media-section .project-banner-placeholder');
    const info = element('div', 'pr-queue-info', `<div class="pr-queue-title-line"><span class="pr-type">PERSONAL SUPPORT QUEUE</span>${badge(p)}</div><h1>${esc(p.title)}</h1><p class="pr-queue-intro">${bilingual('Self-delivered food support queue', 'ลงคิวจัดส่ง Food Support ด้วยตัวเอง')}</p>`);
    if (description?.textContent.trim()) info.append(description);
    const nums = q('.food-queue-numbers', summary);
    qa('p > span', nums).forEach((n, i) => n.innerHTML = bilingual(i ? 'Remaining' : 'Registered', i ? 'คิวคงเหลือ' : 'คิวที่ลงทะเบียน'));
    info.append(nums);
    const action = q('.food-support-cta', summary); action.innerHTML = bilingual('Register queue', 'ลงทะเบียนคิว'); info.append(action);
    if (p.status !== 'active' || !p.personalQueueEnabled) action.hidden = true;
    top.innerHTML = `<div class="pr-queue-image">${image(p)}</div>`; top.append(info);
    const root = q('.food-support-content > .container'); root.prepend(top);
    if (announcement && p.banner !== p.cardImage) top.before(announcement);
    q('.food-summary-grid').remove();
    q('.project-detail-hero').remove(); q('.food-project-media-section').remove();
    root.insertAdjacentHTML('afterbegin', back);
    const list = q('.queue-live');
    q('header small', list).textContent = 'QUEUE LIST'; q('header h2', list).textContent = 'Self-delivery list';
    list.insertAdjacentHTML('beforeend', `<div class="pr-queue-legend"><span><i class="is-completed"></i><b>Completed</b> <span class="pr-legend-long">Delivered</span></span><span><i class="is-unavailable"></i><b>Not available</b> <span class="pr-legend-long">Unable to deliver this round</span><span class="pr-legend-short">Skipped</span></span><span><i class="is-registered"></i><b>Registered</b> <span class="pr-legend-long">Waiting for their turn</span><span class="pr-legend-short">Waiting</span></span></div>`);
    if (!p.sheetUrl) {
      q('.food-empty',list).textContent='Google Sheet is not connected.';
      q('[data-food-queue-time]',list).textContent='Unable to update';
    }
  }
  const originalQueueRefresh = refreshFoodSupportProject;
  refreshFoodSupportProject = async function (...args) {
    const origin = q('main');
    await originalQueueRefresh(...args);
    if (!origin?.isConnected) return;
    if (!q('.pr-queue')) return;
    const list = q('[data-food-queue-list]'); if (!list) return;
    qa('.food-queue-row em', list).forEach(n => {
      const en = q('small', n)?.textContent;
      if (en) { n.textContent = en === 'Not Available' || en === 'Unavailable' ? 'Not available' : en; }
    });
    const time = q('[data-food-queue-time]');
    if (time) time.textContent = time.textContent.includes('ไม่สำเร็จ') ? 'Unable to update. Please try again.' : `Last updated ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date())} · ${new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date())}`;
    const button = q('[data-food-view-all]');
    if (button) { button.hidden = qa('.food-queue-row', list).length <= 10; queueDisclosure(button); }
    const empty = q('.food-empty', list); if (empty) empty.textContent = /ไม่ได้|ไม่สำเร็จ|ไม่สามารถ/.test(empty.textContent) ? 'Unable to load queues. Please try again.' : 'No queues yet';
  };
  function queueDisclosure(button) {
    const list = q('[data-food-queue-list]');
    button.textContent = list.classList.contains('show-all') ? 'Show less' : `View all ${qa('.food-queue-row', list).length} queues`;
    button.setAttribute('aria-expanded', String(list.classList.contains('show-all')));
  }
  const originalToggleQueue = toggleFoodQueueAll;
  toggleFoodQueueAll = function (button) { originalToggleQueue(button); queueDisclosure(button); };
  window.ProjectPresentation = {
    cardTotal(p, total) {
      const target = q(`[data-project-card-total="${CSS.escape(p.id)}"]`);
      if (!target) return;
      const percent = Number(p.goal) > 0 ? Math.min((total / Number(p.goal)) * 100, 100) : 0;
      const container = target.closest('.pr-card-metric'); if (!container) return;
      const bar = q('.pr-card-progress', container); if (bar) { q('i', bar).style.width = `${percent}%`; bar.setAttribute('aria-valuenow', String(percent)); }
      const label = q('[data-card-percent]', container); if (label) label.textContent = `${percent.toFixed(2)}%`;
    }
  };
  const originalPersonalCardCount = refreshPersonalProjectCardCount;
  refreshPersonalProjectCardCount = async function (project) {
    const target=q(`[data-personal-project-card-count="${CSS.escape(project.id)}"]`);
    await originalPersonalCardCount(project);
    if(!target?.isConnected)return;
    const existingCount=target.textContent.match(/^(\d+)\s*\//)?.[1];
    if(existingCount!==undefined)target.textContent=`${existingCount} queues left`;
  };
  const originalCardTotal = refreshProjectCardTotal;
  refreshProjectCardTotal = async function (project) {
    const target=q(`[data-project-card-total="${CSS.escape(project.id)}"]`);
    await originalCardTotal(project);
    if(target?.isConnected && /ยังอัปเดตยอดไม่ได้/.test(target.textContent))target.textContent='Unable to update';
  };

  // Admin enhancements below reuse the original row controls and handlers.
  const originalAdmin = projectsAdmin;
  projectsAdmin = function () { originalAdmin(); styleAdmin(); };
  function styleAdmin() {
    const root = q('.project-admin-list'); if (!root) return;
    root.closest('.admin').classList.add('pr-admin');
    const items = db.siteSettings.projects.items;
    const top = q('.admin-top');
    const tools = element('div', 'pr-admin-toolbar', '<p>ลากที่ ⋮⋮ เพื่อเรียงลำดับโปรเจกต์และ Section</p><div class="pr-admin-filters" role="group" aria-label="กรองโปรเจกต์"></div>');
    root.before(tools);
    [['all','ทั้งหมด'],['active','กำลังเปิดรับ'],['upcoming','เร็ว ๆ นี้'],['closed','ปิดแล้ว'],['hidden','ซ่อนอยู่']].forEach(([key,label]) => {
      const count = items.filter(p => key === 'all' || (key === 'hidden' ? p.visible === false : p.status === key)).length;
      const b = element('button', '', `${label} <span>${count}</span>`); b.type = 'button'; b.dataset.adminFilter = key;
      b.onclick = () => { adminFilter = key; filterAdmin(); }; q('.pr-admin-filters', tools).append(b);
    });
    qa('.project-admin-item', root).forEach(row => {
      const edit = q('[onclick^="openProjectForm"]', row), id = edit?.getAttribute('onclick')?.match(/'([^']+)'/)?.[1], p = items.find(x => x.id === id);
      if (!p) return;
      row.dataset.projectId = p.id; row.dataset.status = p.status; row.dataset.visible = String(p.visible !== false);
      const copy = q('.project-admin-copy', row); qa(':scope > div', copy).forEach(n => n.remove());
      const status = element('div', 'pr-admin-status', `<span class="pr-badge is-${esc(p.status)}">${thaiStatus[p.status] || esc(p.status)}</span>`);
      const metric = element('div', 'pr-admin-metric', p.projectType === 'personalSupportQueue' ? '<b>ระบบคิว</b><small>ไม่มีเป้ายอดเงิน</small>' : `<b>${money(p.goal)}</b><small>เป้าหมาย</small>`);
      const actions = q('.project-admin-actions', row), visibility = q('.timeline-visibility-switch', actions);
      visibility.classList.add('pr-switch'); q('span', visibility).textContent = p.visible === false ? 'ซ่อน' : 'แสดง';
      qa('[onclick^="moveProjectOrder"]', actions).forEach(n => n.remove());
      const more = element('details', 'pr-row-menu', '<summary aria-label="เมนูโปรเจกต์">⋯</summary><div class="pr-menu-panel"></div>');
      const panel = q('.pr-menu-panel', more);
      const web = q('a', actions), del = q('[onclick^="removeProject"]', actions), queue = q('[onclick^="openFoodQueueAdmin"]', actions);
      edit.className = 'btn pr-edit';
      if (queue) queue.classList.add('pr-manage-queue');
      const editCopy = edit.cloneNode(true); editCopy.textContent = 'แก้ไขโปรเจกต์'; panel.append(editCopy);
      if (web) {
        const direct = web.cloneNode(true);direct.className='btn outline pr-view-web';direct.setAttribute('aria-label','ดูหน้าเว็บ');direct.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M14 3h7v7M21 3 11 13M10 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/></svg>';actions.append(direct);
        web.textContent = 'ดูหน้าเว็บ'; panel.append(web);
      }
      const visCopy = visibility.cloneNode(true); q('span', visCopy).textContent = p.visible === false ? 'แสดงบนหน้าเว็บ' : 'ซ่อนจากหน้าเว็บ'; panel.append(visCopy);
      const move = edit.cloneNode(true); move.textContent = 'ย้ายไป Section อื่น';
      move.onclick=()=>{openProjectForm(p.id);q('[data-editor-tab="info"]',q('#modal'))?.click();q('[name="sectionId"]',q('#modal'))?.focus();};panel.append(move);
      if (queue) panel.append(queue.cloneNode(true));
      if (del) { del.textContent = 'ลบโปรเจกต์'; panel.append(del); }
      actions.append(more);
      row.insertBefore(status, actions); row.insertBefore(metric, actions); row.insertBefore(visibility, actions);
      row.prepend(dragHandle('project', p.id));
    });
    qa('.project-admin-section', root).forEach(section => {
      const rows = qa('.project-admin-item', section), firstId = rows[0]?.dataset.projectId;
      const groupId = items.find(p => p.id === firstId)?.sectionId || '';
      // Empty sections have their identity in the incumbent rename handler.
      const rename = q('[onclick^="renameProjectSection"]', section);
      const sectionId = rename?.getAttribute('onclick')?.match(/'([^']+)'/)?.[1] || groupId;
      section.dataset.sectionId = sectionId;
      const header = q(':scope > header', section), title = q('h2', header);
      title.insertAdjacentHTML('beforeend', `<small> · ${rows.length} โปรเจกต์</small>`);
      qa('[onclick^="moveProjectSection"]', header).forEach(n => n.remove());
      if (sectionId) header.prepend(dragHandle('section', sectionId));
      const controls = q('.project-section-actions', header);
      if (controls) {
        const del = q('[onclick^="removeProjectSection"]', controls), menu = element('details', 'pr-row-menu', '<summary aria-label="เมนู Section">⋯</summary><div class="pr-menu-panel"></div>');
        if (rename) q('.pr-menu-panel', menu).append(rename.cloneNode(true));
        if (del) { del.textContent = 'ลบ Section'; q('.pr-menu-panel', menu).append(del); }
        controls.append(menu);
      }
      if (sectionId) header.insertAdjacentHTML('afterend', '<div class="pr-admin-columns"><span>โปรเจกต์</span><span>สถานะ</span><span>เป้าหมาย</span><span>หน้าเว็บ</span><span></span></div>');
    });
    const add = q('[onclick="openProjectForm()"]', top); if (add) add.classList.add('pr-add-project');
    filterAdmin();
  }
  function filterAdmin() {
    qa('[data-admin-filter]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.adminFilter === adminFilter)));
    qa('.pr-admin .project-admin-item').forEach(row => row.hidden = !(adminFilter === 'all' || (adminFilter === 'hidden' ? row.dataset.visible === 'false' : row.dataset.status === adminFilter)));
    qa('.pr-admin .project-admin-section').forEach(s => s.hidden = adminFilter !== 'all' && !qa('.project-admin-item', s).some(r => !r.hidden));
  }
  function dragHandle(kind, id) {
    const handle = element('button', 'pr-drag-handle', '<svg viewBox="0 0 16 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="6" r="1.5"/><circle cx="11" cy="6" r="1.5"/><circle cx="5" cy="12" r="1.5"/><circle cx="11" cy="12" r="1.5"/><circle cx="5" cy="18" r="1.5"/><circle cx="11" cy="18" r="1.5"/></svg>');
    handle.type = 'button'; handle.setAttribute('aria-label', 'ลากเพื่อเรียงลำดับ');
    handle.onpointerdown = event => {
      if (event.button !== 0) return;
      event.preventDefault(); handle.setPointerCapture(event.pointerId);
      const selector = kind === 'project' ? '.project-admin-item' : '.project-admin-section';
      const source = handle.closest(selector); source.classList.add('pr-dragging');
      let target;
      const move = e => {
        if (e.clientY < 100) window.scrollBy(0, -18);
        if (e.clientY > innerHeight - 100) window.scrollBy(0, 18);
        const candidate = document.elementFromPoint(e.clientX, e.clientY)?.closest(selector);
        qa('.pr-drop-target').forEach(n => n.classList.remove('pr-drop-target'));
        const sameGroup = kind === 'section' ? candidate?.dataset.sectionId : candidate?.closest('.project-admin-section') === source.closest('.project-admin-section');
        target = candidate !== source && sameGroup ? candidate : null;
        target?.classList.add('pr-drop-target');
      };
      const end = () => {
        handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', end); handle.removeEventListener('pointercancel', cancel);
        qa('.pr-dragging,.pr-drop-target').forEach(n => n.classList.remove('pr-dragging','pr-drop-target'));
        if (!target) return;
        const settings = db.siteSettings.projects;
        const ordered = kind === 'section' ? settings.sections : settings.items.filter(p => (p.sectionId || '') === (settings.items.find(p => p.id === id)?.sectionId || ''));
        const targetId = kind === 'section' ? target.dataset.sectionId : target.dataset.projectId;
        const from = ordered.findIndex(p => p.id === id), to = ordered.findIndex(p => p.id === targetId);
        if (from < 0 || to < 0) return;
        for (let step = 0; step < Math.abs(to - from); step++) {
          if (kind === 'section') moveProjectSection(id, Math.sign(to - from));
          else moveProjectOrder(id, Math.sign(to - from));
        }
        q(`[${kind === 'section' ? 'data-section-id' : 'data-project-id'}="${CSS.escape(id)}"] .pr-drag-handle`)?.focus();
      };
      const cancel = () => { target = null; end(); };
      handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', cancel);
    };
    handle.onkeydown = e => {
      if (e.altKey && ['ArrowUp','ArrowDown'].includes(e.key)) { e.preventDefault(); (kind === 'project' ? moveProjectOrder : moveProjectSection)(id, e.key === 'ArrowUp' ? -1 : 1); }
    };
    return handle;
  }

  const originalForm = openProjectForm;
  openProjectForm = function (id = '') {
    originalForm(id);
    const modal = q('#modal .project-admin-modal'), form = q('form', modal); if (!form) return;
    modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label',id?'แก้ไขโปรเจกต์':'เพิ่มโปรเจกต์');
    modal.classList.add('pr-editor'); modal.closest('.modal-backdrop').classList.add('pr-modal-backdrop');
    const p = db.siteSettings.projects.items.find(p => p.id === id) || {};
    const heading = q('.modal-head h2', modal); heading.innerHTML = `${id ? 'แก้ไข' : 'เพิ่ม'}โปรเจกต์${p.title ? ` <span>· ${esc(p.title)}</span>` : ''}`;
    const oldGrid = q(':scope > .form-grid', form), fields = qa('.field', oldGrid);
    const getField = name => q(`[name="${name}"]`, form)?.closest('.field');
    const sections = new Map();
    function group(key, title, names) {
      const section = element('section', 'pr-form-card', `<h3>${title}</h3><div class="form-grid"></div>`); section.id = `pr-form-${key}`; section.dataset.formGroup = key;
      names.forEach(name => { const field = getField(name); if (field) q('.form-grid', section).append(field); });
      sections.set(key, section); return section;
    }
    const body = element('div', 'pr-editor-body'), sidebar = element('nav', 'pr-editor-nav'); sidebar.setAttribute('aria-label', 'ส่วนแก้ไขโปรเจกต์');
    const content = element('div', 'pr-editor-content');
    const status = group('status','สถานะโปรเจกต์',['status']);
    const choices = element('div','pr-status-choices'); choices.setAttribute('role','radiogroup'); choices.setAttribute('aria-label','สถานะโปรเจกต์');
    const select = q('select',status); select.closest('.field').classList.add('pr-original-status');
    [['active','กำลังเปิดรับ'],['upcoming','เร็ว ๆ นี้'],['closed','ปิดโปรเจกต์']].forEach(([value,label]) => {
      const button = element('button', `pr-status-choice is-${value}`, `<i></i><div><b>${label}</b><small></small></div>`); button.type = 'button'; button.dataset.statusValue = value; button.setAttribute('role','radio');
      button.onclick = () => { select.value = value; select.dispatchEvent(new Event('change',{bubbles:true})); };
      choices.append(button);
    });
    status.append(choices);
    const soon = element('aside','pr-form-coming','<h4>ช่วง “เร็ว ๆ นี้”</h4><p>หน้าเว็บจะซ่อนบัญชี, QR, ฟอร์มแจ้งยอด และ Live update ไว้จนกว่าจะเปลี่ยนเป็น “กำลังเปิดรับ”</p>'); status.append(soon);
    const closing = group('closing','สรุปปิดโปรเจกต์',['finalDonationAmount','actualExpense','remainingAmount','closedAt','summaryReportUrl','showExpenseCoverageNote']); status.append(closing);
    group('info','ข้อมูลโปรเจกต์',['title','projectType','sectionId','slug']);
    group('images','รูปภาพ',['cardImage','banner']);
    group('finance','ยอดโดเนท',['goal','openingBalance','startDate']);
    group('bank','ข้อมูลบัญชีโดเนท',['bankName','accountNumber','accountName','qrCode']);
    group('forms','Google Form / Sheet',['formUrl','googleFormMainUrl','donationFormUrl','personalSupportFormUrl','sheetUrl','sheetName','maximumQueue','donationLiveEnabled','personalQueueEnabled']);
    group('display','การแสดงผล',['visible']);
    // Any legacy field survives regrouping, including fields absent from references.
    const infoGrid = q('.form-grid', sections.get('info'));
    fields.filter(f => !f.closest('.pr-form-card')).forEach(f => infoGrid.append(f));
    sections.forEach((section,key) => { if (key !== 'closing') content.append(section); });
    body.append(sidebar,content); oldGrid.replaceWith(body);
    const labels = {slug:'ลิงก์ (slug)',projectType:'ประเภทโปรเจกต์',sectionId:'Section บนหน้า Projects',banner:'อาร์ตเวิร์กประกาศโปรเจกต์',cardImage:'รูปการ์ด (1:1)',qrCode:'QR Code สำหรับโอน',finalDonationAmount:'ยอดโดเนทสุดท้าย (บาท)',actualExpense:'ค่าใช้จ่ายจริง (บาท)',remainingAmount:'ยอดคงเหลือ (บาท)',closedAt:'วันที่ปิด',summaryReportUrl:'ลิงก์รายงานสรุป'};
    Object.entries(labels).forEach(([name,text]) => { const label = q(':scope > label',getField(name)); if (label) label.textContent = text; });
    q('label span',getField('visible')).textContent = 'แสดงบนหน้าบ้าน (เมนู Projects)';
    qa('.field small',form).forEach(n => n.textContent = n.textContent.replaceAll('บริจาค','โดเนท'));
    qa('.image-upload-field',form).forEach(field => {
      const file = q('input[type="file"]',field), name = q('input[type="hidden"]',field)?.name;
      if (!file) return;
      file.id ||= `pr-upload-${name}`;
      const upload = element('label','pr-button pr-upload-button',q('input[type="hidden"]',field).value ? 'เปลี่ยนรูป' : 'อัปโหลดรูป'); upload.htmlFor = file.id;
      file.after(upload); file.classList.add('pr-file-control');
      let remove = q('.remove-image',field);
      if (!remove) { remove=element('button','remove-image','ลบ');remove.type='button';remove.onclick=()=>removeUploadedImage(name);q('.image-uploader>div:last-child',field).append(remove); }
      remove.textContent='ลบ';
      const syncUpload=()=>{const has=Boolean(q('input[type="hidden"]',field).value);upload.textContent=has?'เปลี่ยนรูป':'อัปโหลดรูป';remove.hidden=!has;};
      new MutationObserver(syncUpload).observe(q('.upload-preview',field),{childList:true,subtree:true});syncUpload();
      if (name === 'banner') q('p',field).textContent = 'แสดงด้านบนสุดของหน้าโปรเจกต์ · ไม่จำกัดสัดส่วน · ไฟล์ไม่เกิน 8 MB';
      else if (name === 'cardImage') q('p',field).textContent = 'JPG, PNG, WebP · ย่ออัตโนมัติ';
    });
    const actions = q('.form-actions',form); actions.classList.add('pr-editor-actions');
    if(id) {
      const extra = element('div','pr-editor-extra',`<button type="button" class="btn pr-delete" onclick="removeProject('${esc(id)}')">ลบโปรเจกต์</button><a class="btn outline" href="#project/${esc(p.slug)}" target="_blank" rel="noopener">เปิดดูหน้าเว็บ</a>`); actions.prepend(extra);
      q('.pr-delete',extra).onclick = () => {
        removeProject(id);
        if (!db.siteSettings.projects.items.some(item => item.id === id)) closeModal();
      };
    }
    let activeTab = 'status';
    const showTab = key => {
      activeTab = key;
      modal.dataset.tab = key;
      qa('[data-editor-tab]',modal).forEach(b => b.setAttribute('aria-selected',String(b.dataset.editorTab === key)));
      const target = sections.get(key);
      if (innerWidth >= 640 && target) content.scrollTo({top:content.scrollTop + target.getBoundingClientRect().top - content.getBoundingClientRect().top,behavior:'smooth'});
    };
    let revealingInvalid=false;
    form.addEventListener('invalid',event=>{
      event.preventDefault();
      if(revealingInvalid)return;
      revealingInvalid=true;
      const group=event.target.closest('[data-form-group]')?.dataset.formGroup;
      showTab(({images:'info',display:'info',bank:'finance',closing:'status'})[group]||group||'info');
      requestAnimationFrame(()=>{event.target.focus();revealingInvalid=false;});
    },true);
    const sync = () => {
      const queue = form.elements.projectType.value === 'personalSupportQueue', closed = select.value === 'closed';
      modal.classList.toggle('pr-queue-editor',queue);
      qa('.pr-status-choice',choices).forEach(b => {
        b.setAttribute('aria-checked',String(b.dataset.statusValue === select.value));
        q('small',b).textContent = queue ? {active:'เปิดให้ลงคิวผ่านฟอร์ม แสดงรายชื่อคิว',upcoming:'ยังไม่เปิดลงคิว',closed:'ปิดรับคิว แสดงรายชื่อคิวเดิม'}[b.dataset.statusValue] : {active:'แสดงเลขบัญชี, QR, ฟอร์ม และยอดสะสมแบบเรียลไทม์',upcoming:'ยังไม่เปิดรับ ซ่อนบัญชี, QR และฟอร์ม',closed:'แสดงยอดสุดท้าย ค่าใช้จ่าย และรายงานสรุป'}[b.dataset.statusValue];
      });
      soon.hidden = queue || select.value !== 'upcoming';
      closing.hidden = queue || !closed;
      sections.get('finance').hidden = queue; sections.get('bank').hidden = queue;
      q('h3',sections.get('forms')).textContent = queue ? 'ฟอร์มลงคิว' : 'Google Form / Sheet';
      const tabs = queue ? [['status','สถานะ'],['info','ข้อมูล'],['forms','ฟอร์มลงคิว']] : [['status','สถานะ'],['info','ข้อมูล'],['finance','การเงิน'],['forms','ฟอร์ม']];
      sidebar.innerHTML = '';
      const desktopNames = {status:'สถานะ',info:'ข้อมูลโปรเจกต์',images:'รูปภาพ',finance:'ยอดโดเนท',bank:'ข้อมูลบัญชีโดเนท',forms:queue?'ฟอร์มลงคิว':'Google Form / Sheet',display:'การแสดงผล'};
      Object.entries(desktopNames).forEach(([key,label]) => {
        if(queue&&['finance','bank'].includes(key))return;
        const button = element('button',tabs.some(t=>t[0]===key)?'':'pr-desktop-tab',`<span class="pr-tab-long">${label}</span><span class="pr-tab-short">${tabs.find(t=>t[0]===key)?.[1]||label}</span>`);
        button.type='button';button.dataset.editorTab=key;button.setAttribute('role','tab');button.onclick=()=>showTab(key);sidebar.append(button);
      }); sidebar.setAttribute('role','tablist');
      if(queue&&['finance','bank'].includes(activeTab))activeTab='status';
      showTab(activeTab);
    };
    select.addEventListener('change',sync);form.elements.projectType.addEventListener('change',sync);sync();
  };
  const originalQueueAdmin = openFoodQueueAdmin;
  openFoodQueueAdmin = function (id) {
    originalQueueAdmin(id);
    const modal = q('#modal .project-admin-modal'); if(!modal)return;
    modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label','จัดการสถานะคิว');
    modal.classList.add('pr-queue-admin');modal.closest('.modal-backdrop').classList.add('pr-modal-backdrop');
    const p=db.siteSettings.projects.items.find(p=>p.id===id);q('h2',modal).innerHTML=`จัดการสถานะคิว <span>· ${esc(p?.title)}</span>`;
    const list=q('[data-food-admin-list]',modal);
    const decorate=()=>qa('select',list).forEach(select=>{
      select.className=`pr-queue-select ${foodStatusClass(select.value)}`;
      select.setAttribute('aria-label',`สถานะคิว ${q('b',select.parentElement)?.textContent}`);
      if(!select.dataset.styled){select.dataset.styled='1';select.addEventListener('change',()=>select.className=`pr-queue-select ${foodStatusClass(select.value)}`);}
    });
    const observer=new MutationObserver(()=>{if(!modal.isConnected){observer.disconnect();return;}decorate();});
    observer.observe(list,{childList:true});decorate();
  };
};
