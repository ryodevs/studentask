import { icons } from "./icons.js";

export function openModal({ title, eyebrow = "", bodyHtml, onMount }) {
  closeModal();
  const backdrop = document.createElement("div");
  backdrop.className = "tm-modal-backdrop";
  backdrop.id = "tm-modal-root";
  backdrop.innerHTML = `
    <div class="tm-modal" role="dialog" aria-modal="true" aria-label="${title}">
      <div class="tm-modal-header">
        <div>
          ${eyebrow ? `<div class="eyebrow">${eyebrow}</div>` : ""}
          <h2>${title}</h2>
        </div>
        <button class="tm-close" type="button" data-close-modal aria-label="Tutup">${icons.close(14)}</button>
      </div>
      <div id="tm-modal-body">${bodyHtml}</div>
    </div>
  `;
  document.body.append(backdrop);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop || e.target.closest("[data-close-modal]")) closeModal();
  });
  if (onMount) onMount(backdrop.querySelector("#tm-modal-body"), closeModal);
}

export function closeModal() {
  document.querySelector("#tm-modal-root")?.remove();
}
