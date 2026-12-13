// The interactive lessons replace article HTML. Preserve only its links, keyed
// by the original article ID because OLL numbering differs from source order.
(() => {
  'use strict';
  const sources = new Map();
  const authors = new Map([
    ['IasVqtCHoj0', 'Феликс Земдегс'], ['HWIQdX8vHcE', 'Феликс Земдегс'],
    ['47JfJxU7EjM', 'J Perm'], ['t3KcPrjmJJ4', 'J Perm'], ['0P_uLdvKRbI', 'J Perm'],
    ['W-8n_E1YASU', 'J Perm'], ['nBMCuMiSFIg', 'J Perm'], ['JvqGU0UZPcE', 'Дилан Ванг'],
    ['9Brr8Z2rqCw', 'Vdkst'], ['_ZqL3XwyoDE', 'Антон Розов'], ['ICMhcSF54OM', 'Максим Чечнев']
  ]);

  function capture(catalog) {
    sources.clear();
    const template = document.createElement('template');
    for (const phase of catalog.phases) {
      if (phase.id !== 'PLL' && phase.id !== 'OLL') continue;
      for (const item of phase.items) {
        template.innerHTML = item.html || '';
        const links = Array.from(template.content.querySelectorAll('a[href]'), a => a.getAttribute('href'));
        sources.set(item.id, {videoId: item.videoId, links});
      }
    }
  }

  function append(item, layout, normalizeInternalLink) {
    const source = sources.get(item.id);
    if (!source) return;
    const details = document.createElement('details');
    details.className = 'lesson-links';
    const summary = document.createElement('summary');
    summary.textContent = 'Видео и ссылки из RG2 · RubicsGuide';
    const list = document.createElement('ul');
    details.append(summary, list);
    const rows = new Map();
    function add(key, title, label, link) {
      if (!rows.has(key)) {
        const row = document.createElement('li');
        const heading = document.createElement('span');
        heading.textContent = title;
        row.append(heading);
        list.append(row);
        rows.set(key, row);
      }
      const a = document.createElement('a');
      a.textContent = label;
      if (link.internal) {
        a.href = a.dataset.rg2Link = link.internal;
      } else {
        a.href = link.external;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        if (link.video) a.dataset.video = 'true';
        a.setAttribute('aria-label', title + ' · ' + label);
      }
      rows.get(key).append(' ', a);
    }
    if (/^[\w-]{11}$/.test(source.videoId)) {
      const full = normalizeInternalLink('rg2://ytplay?link=' + source.videoId);
      if (full?.external) add(source.videoId, 'Видеоурок', 'С начала', full);
    }
    for (const href of source.links) {
      const link = normalizeInternalLink(href);
      if (link?.video) {
        const params = new URL(href).searchParams;
        const id = params.get('link');
        add(id, authors.get(id) || 'Дополнительное видео', params.get('time') || '0:00', link);
      } else if (link?.internal) {
        add('practice', 'Практика', href === 'rg2://plltest' ? 'Тренажёр PLL' : 'Перейти к уроку', link);
      } else if (link?.external) {
        add('more', 'Другие материалы', new URL(link.external).hostname, link);
      }
    }
    if (rows.size) layout.append(details);
  }

  window.TwistForgeLinks = {capture, append};
})();
