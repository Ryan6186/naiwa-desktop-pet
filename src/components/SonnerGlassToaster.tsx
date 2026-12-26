import { Toaster, toast as sonnerToast } from 'sonner';
import type { DesktopThemeMode } from '../lib/desktopBridge';

export type GlassToastTone = 'info' | 'success' | 'error' | 'warning';

export interface GlassToastOptions {
  description?: string;
  duration?: number;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export function notifyGlassToast(
  message: string,
  tone: GlassToastTone = 'info',
  options?: GlassToastOptions,
): string | number {
  const toastOpts = {
    description: options?.description,
    duration: options?.duration ?? (tone === 'error' ? 4200 : 2800),
    action: options?.action,
  };
  if (tone === 'success') return sonnerToast.success(message, toastOpts);
  if (tone === 'error') return sonnerToast.error(message, toastOpts);
  if (tone === 'warning') return sonnerToast.warning(message, toastOpts);
  return sonnerToast(message, toastOpts);
}

export { sonnerToast };

export interface SonnerGlassToasterProps {
  theme: DesktopThemeMode;
}

export function SonnerGlassToaster({ theme }: SonnerGlassToasterProps) {
  return (
    <Toaster
      theme={theme === 'dark' ? 'dark' : 'light'}
      position="top-center"
      offset={18}
      visibleToasts={4}
      closeButton
      richColors={false}
      gap={8}
      toastOptions={{
        classNames: {
          toast:
            'ds-liquid-glass-surface pointer-events-auto !bg-[var(--ds-liquid-glass-modal-bg)] !rounded-[18px] !border !border-[var(--ds-liquid-glass-border)] !text-[var(--color-foreground)] !shadow-[var(--ds-liquid-glass-shadow)] !px-3.5 !py-2.5 !text-[12.5px] !font-medium',
          title: '!text-[12.5px] !font-semibold !text-[var(--color-foreground)]',
          description: '!text-[11.5px] !text-[var(--color-muted-foreground)]',
          actionButton:
            '!rounded-full !bg-[var(--color-primary)] !px-2.5 !py-1 !text-[11px] !font-semibold !text-[var(--color-on-primary)]',
          cancelButton:
            '!rounded-full !bg-[var(--color-muted)] !px-2.5 !py-1 !text-[11px] !font-medium !text-[var(--color-foreground)]',
          closeButton:
            '!border-[var(--ds-hairline)] !bg-[var(--color-card)] !text-[var(--color-muted-foreground)] hover:!text-[var(--color-foreground)]',
          success: '!border-emerald-500/30',
          error: '!border-rose-500/35',
          warning: '!border-amber-500/35',
        },
      }}
    />
  );
}
