import * as React from 'react';
import { cn } from '@/lib/utils';
export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => <div className={cn('min-w-0 rounded-xl border border-border bg-card p-4', className)} {...p} />;
export const CardTitle = ({ className, ...p }: React.HTMLAttributes<HTMLHeadingElement>) => <h2 className={cn('mb-3 text-[15px] font-semibold', className)} {...p} />;
