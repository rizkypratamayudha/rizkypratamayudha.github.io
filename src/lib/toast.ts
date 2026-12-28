/**
 * Lightweight VS Code-style toast notifications.
 */

export type ToastKind = 'info' | 'success' | 'warning' | 'error';

const ICON_MAP: Record<ToastKind, string> = {
  info: 'ℹ',
  success: '✓',
  warning: '⚠',
  error: '✕',
};

export function showToast(message: string, kind: ToastKind = 'info', durationMs = 2800): void {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `vscode-toast vscode-toast-${kind}`;
  toast.setAttribute('role', 'status');

  const icon = document.createElement('span');
  icon.className = 'vscode-toast-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = ICON_MAP[kind];

  const text = document.createElement('span');
  text.className = 'vscode-toast-text';
  text.textContent = message;

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'vscode-toast-close';
  close.setAttribute('aria-label', 'Dismiss notification');
  close.textContent = '×';

  let timer = 0;
  const dismiss = () => {
    window.clearTimeout(timer);
    toast.classList.add('vscode-toast-leaving');
    window.setTimeout(() => toast.remove(), 200);
  };

  close.addEventListener('click', dismiss);

  toast.append(icon, text, close);
  container.appendChild(toast);

  // Keep toast stack compact
  while (container.children.length > 4) {
    container.firstElementChild?.remove();
  }

  timer = window.setTimeout(dismiss, durationMs);
}
