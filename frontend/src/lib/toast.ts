export type ToastType = "success" | "error";

const TOAST_DURATION_MS = 4000;

const TOAST_STYLES: Record<ToastType, string> = {
  success: "bg-tavern-success border-tavern-success-light",
  error: "bg-tavern-danger border-tavern-danger-light",
};

function getToastContainer(): HTMLElement {
  const existing = document.getElementById("toast-container");
  if (existing) return existing;

  const container = document.createElement("div");
  container.id = "toast-container";
  container.className =
    "fixed top-4 left-1/2 -translate-x-1/2 z-[9999] flex flex-col items-center gap-2";
  document.body.appendChild(container);
  return container;
}

export function showToast(message: string, type: ToastType = "error") {
  const container = getToastContainer();

  const toast = document.createElement("div");
  toast.textContent = message;
  toast.className = `${TOAST_STYLES[type]} text-tavern-cream px-6 py-3 rounded-lg shadow-2xl border animate-pulse`;

  container.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, TOAST_DURATION_MS);
}
