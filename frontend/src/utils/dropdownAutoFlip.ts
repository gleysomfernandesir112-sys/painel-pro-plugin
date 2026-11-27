/**
 * Padrão único de menus suspensos do painel.
 *
 * Todo menu `absolute` com z-40/z-50 (ex.: o "⋯" das linhas das tabelas, popovers de
 * filtro) vira um menu flutuante: passa a `position: fixed`, ancorado no elemento pai
 * (o wrapper `relative` do botão). Assim ele nunca é cortado por tabelas com rolagem
 * (`overflow-x-auto`, `overflow-y-auto`) nem pelo fim da tela:
 *  - mantém o alinhamento original (direita ou esquerda do botão);
 *  - abre para cima quando não cabe embaixo;
 *  - se não couber em nenhum lado, ganha rolagem própria;
 *  - acompanha a âncora ao rolar a página ou a tabela e ao redimensionar.
 *
 * Elementos que não são menus podem sair com `data-no-flip`.
 */
declare global {
  interface Window {
    __ssmediaDropdownAutoFlipV3?: boolean;
  }
}

const GAP = 6;
const MARGIN = 8;
const SELECTOR = '.absolute.z-50, .absolute.z-40, [data-float-menu]';

type Floating = {
  el: HTMLElement;
  anchor: HTMLElement;
  alignRight: boolean;
};

const floating = new Set<Floating>();

/** Ancestral que vira bloco de contenção de um `fixed` (transform, filter etc.). */
function fixedContainer(el: HTMLElement): HTMLElement | null {
  let p = el.parentElement;
  while (p && p !== document.documentElement) {
    const cs = getComputedStyle(p);
    if (
      (cs.transform && cs.transform !== 'none') ||
      (cs.filter && cs.filter !== 'none') ||
      (cs.perspective && cs.perspective !== 'none') ||
      /paint|layout|strict|content/.test(cs.contain || '') ||
      (cs as any).backdropFilter && (cs as any).backdropFilter !== 'none'
    ) {
      return p;
    }
    p = p.parentElement;
  }
  return null;
}

function place(f: Floating): void {
  const { el, anchor, alignRight } = f;
  const vw = window.innerWidth || document.documentElement.clientWidth;
  const vh = window.innerHeight || document.documentElement.clientHeight;
  const a = anchor.getBoundingClientRect();

  // Âncora fora da tela (rolou para longe): esconde até voltar.
  if (a.bottom < 0 || a.top > vh || a.width === 0) {
    el.style.visibility = 'hidden';
    return;
  }
  el.style.visibility = '';
  el.style.maxHeight = '';
  el.style.overflowY = '';

  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const below = vh - a.bottom - GAP - MARGIN;
  const above = a.top - GAP - MARGIN;

  let top: number;
  if (h <= below || below >= above) {
    top = a.bottom + GAP;
    if (h > below) {
      el.style.maxHeight = `${Math.max(160, below)}px`;
      el.style.overflowY = 'auto';
    }
  } else {
    if (h > above) {
      el.style.maxHeight = `${Math.max(160, above)}px`;
      el.style.overflowY = 'auto';
    }
    top = a.top - GAP - Math.min(h, el.offsetHeight);
  }

  let left = alignRight ? a.right - w : a.left;
  left = Math.min(Math.max(MARGIN, left), Math.max(MARGIN, vw - w - MARGIN));
  top = Math.max(MARGIN, top);

  const cb = fixedContainer(el);
  const o = cb ? cb.getBoundingClientRect() : { top: 0, left: 0 };
  el.style.top = `${top - o.top}px`;
  el.style.left = `${left - o.left}px`;
}

function adopt(el: HTMLElement): void {
  if (el.dataset.ssFloat === '1') return;
  if (el.matches('aside[data-sidebar], [data-no-flip], .inset-0')) return;
  const anchor = el.parentElement;
  if (!anchor) return;
  const cs = getComputedStyle(el);
  if (cs.position !== 'absolute' && !el.hasAttribute('data-float-menu')) return;
  if (cs.display === 'none') return;
  el.dataset.ssFloat = '1';

  const alignRight = cs.right !== 'auto' && (cs.left === 'auto' || el.classList.contains('right-0'));
  el.style.position = 'fixed';
  el.style.right = 'auto';
  el.style.bottom = 'auto';
  el.style.marginTop = '0';
  el.style.marginBottom = '0';
  const f: Floating = { el, anchor, alignRight };
  floating.add(f);
  place(f);
}

function scan(): void {
  floating.forEach((f) => {
    if (!f.el.isConnected) floating.delete(f);
  });
  document.querySelectorAll<HTMLElement>(SELECTOR).forEach(adopt);
}

let raf = 0;
function repositionAll(): void {
  if (raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    floating.forEach((f) => (f.el.isConnected ? place(f) : floating.delete(f)));
  });
}

export function installDropdownAutoFlip(): void {
  if (typeof window === 'undefined' || window.__ssmediaDropdownAutoFlipV3) return;
  window.__ssmediaDropdownAutoFlipV3 = true;
  const obs = new MutationObserver(() => requestAnimationFrame(scan));
  obs.observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('scroll', repositionAll, true);
  window.addEventListener('resize', repositionAll);
}
