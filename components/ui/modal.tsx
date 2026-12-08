'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  wide = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-[2px] data-[state=open]:animate-fade-up" />
        <Dialog.Content
          className={`fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[24px] border border-line bg-surface p-5 shadow-lift sm:p-7 ${wide ? 'max-w-3xl' : 'max-w-lg'}`}
        >
          <div className="mb-5 flex items-start justify-between gap-6">
            <div>
              <Dialog.Title className="font-display text-2xl font-semibold tracking-tight">{title}</Dialog.Title>
              {description ? <Dialog.Description className="mt-1.5 text-sm leading-relaxed text-muted">{description}</Dialog.Description> : null}
            </div>
            <Dialog.Close className="rounded-full p-2 text-muted transition-colors hover:bg-warm hover:text-ink" aria-label="Close dialog">
              <X size={18} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
