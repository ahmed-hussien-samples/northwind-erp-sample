import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { cn } from '@/lib/utils';
export const Dialog = DialogPrimitive.Root;
export const DialogTitle = ({ className, ...p }: React.ComponentProps<typeof DialogPrimitive.Title>) => <DialogPrimitive.Title className={cn('mb-3 text-lg font-bold', className)} {...p} />;
export const DialogDescription = ({ className, ...p }: React.ComponentProps<typeof DialogPrimitive.Description>) => <DialogPrimitive.Description className={cn('mb-3 text-sm text-muted-foreground', className)} {...p} />;
export const DialogContent = ({ className, children, wide, ...p }: React.ComponentProps<typeof DialogPrimitive.Content> & { wide?: boolean }) => (
  <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50" />
    <DialogPrimitive.Content
      data-print
      className={cn('fixed bottom-0 start-0 end-0 z-50 max-h-[92vh] overflow-auto rounded-t-2xl bg-card p-4 text-foreground md:bottom-auto md:start-1/2 md:end-auto md:top-1/2 md:w-full md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl rtl:md:translate-x-1/2', wide ? 'md:max-w-3xl' : 'md:max-w-xl', className)}
      {...p}
    >
      {children}
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
);
