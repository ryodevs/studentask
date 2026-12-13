let timeout;
export function showToast(message) {
  let root = document.querySelector("#toast-root");
  if (!root) {
    root = document.createElement("div");
    root.id = "toast-root";
    document.body.append(root);
  }
  root.innerHTML = `<div class="toast"><span class="toast-dot"></span>${message}</div>`;
  clearTimeout(timeout);
  timeout = setTimeout(() => { root.innerHTML = ""; }, 3200);
}
