import { createContext, useContext } from 'react';

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

export type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>;

export const ConfirmContext = createContext<ConfirmFn>(async (opts) =>
  window.confirm(`${opts.title}${opts.message ? `\n\n${opts.message}` : ''}`)
);

export const useConfirm = () => useContext(ConfirmContext);
