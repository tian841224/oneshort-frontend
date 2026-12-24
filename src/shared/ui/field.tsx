import type { ReactNode } from 'react';

export const fieldStyle =
  'min-h-11 w-full rounded-md border border-divider bg-nav px-2.75 text-title placeholder:text-md placeholder:text-muted aria-invalid:border-danger max-lg:focus:text-base';
export const control = fieldStyle + ' text-md';

export function hint(id: string, message: string | undefined, description?: string) {
  return {
    id,
    'aria-invalid': Boolean(message),
    'aria-describedby':
      [description, message && id + '-error'].filter(Boolean).join(' ') || undefined,
  };
}

/** 並排的欄位放不下錯誤訊息時，單獨放在整列下方。 */
export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p
      id={id + '-error'}
      role="alert"
      className="col-span-full mt-1.25 pb-0.75 text-sm leading-5.5 text-danger"
    >
      {children}
    </p>
  );
}

export function Field({
  id,
  label,
  hintText,
  error,
  children,
}: {
  id: string;
  label: string;
  hintText?: string | undefined;
  error: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex flex-wrap items-center gap-x-1 leading-5">
        <label htmlFor={id} className="min-w-18 text-sm leading-5 font-bold">
          {label}
        </label>
        {hintText && (
          <span id={id + '-hint'} className="ml-auto text-xs leading-5 font-normal text-muted">
            {hintText}
          </span>
        )}
      </div>
      {children}
      {error && <FieldError id={id}>{error}</FieldError>}
    </div>
  );
}
