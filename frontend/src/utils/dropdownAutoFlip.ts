/**
 * Evita que menus/dropdowns (absolute/fixed z-40/z-50) fiquem cortados no fim da
 * tela: se o menu passa do rodapé, abre para cima (absolute) ou sobe (fixed) e,
 * se ainda não couber, ganha rolagem própria. Também libera o overflow dos pais
 * próximos que cortariam um menu absolute. Roda uma única vez por página.
 */
declare global {
  interface Window {
    __ssmediaDropdownAutoFlipV2?: boolean;
  }
}

function adjustDropdowns(): void {
  const vh = window.innerHeight || document.documentElement.clientHeight;
  const els = document.querySelectorAll<HTMLElement>('.absolute.z-50, .absolute.z-40, .fixed.z-50, .fixed.z-40');
  els.forEach((el) => {
    if (!el.offsetParent && el.offsetHeight === 0 && getComputedStyle(el).position !== 'fixed') return;
    // Barra lateral, overlays e afins não são dropdowns.
    if (el.matches('aside[data-sidebar], [data-no-flip]')) return;
    if (el.dataset.ssFlipChecked === '2') return;
    el.dataset.ssFlipChecked = '2';
    const cs = getComputedStyle(el);
    if (cs.position === 'absolute') {
      let p = el.parentElement;
      for (let k = 0; k < 6 && p && p !== document.body; k++) {
        const pcs = getComputedStyle(p);
        if (pcs.overflowX !== 'visible' || pcs.overflowY !== 'visible') {
          if (p.tagName !== 'MAIN' && !pcs.overflowY.includes('scroll')) {
            p.style.overflow = 'visible';
          }
        }
        p = p.parentElement;
      }
    }
    const r = el.getBoundingClientRect();
    if (r.height > 40 && r.bottom > vh - 12) {
      if (cs.position === 'fixed') {
        el.style.top = `${Math.max(12, vh - r.height - 12)}px`;
      } else {
        el.style.top = 'auto';
        el.style.bottom = '100%';
        el.style.marginBottom = '6px';
      }
      const r2 = el.getBoundingClientRect();
      if (r2.height > vh - 24 || r2.top < 12) {
        el.style.maxHeight = `${Math.max(180, vh - 24)}px`;
        el.style.overflowY = 'auto';
      }
    }
  });
}

export function installDropdownAutoFlip(): void {
  if (typeof window === 'undefined' || window.__ssmediaDropdownAutoFlipV2) return;
  window.__ssmediaDropdownAutoFlipV2 = true;
  const obs = new MutationObserver(() => requestAnimationFrame(adjustDropdowns));
  obs.observe(document.documentElement, { childList: true, subtree: true });
}
