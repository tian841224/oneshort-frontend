import type { ReactNode } from 'react';
import { useOnline } from '../../../shared/ui/connectivity';
import { guestCopy as copy } from '../copy';
import type { useGuestForm } from '../hooks/use-guest-form';
import { ProfileFields } from './profile-fields';

export function GuestForm({
  id,
  form,
  children,
}: {
  id: string;
  form: ReturnType<typeof useGuestForm>;
  children: ReactNode;
}) {
  const online = useOnline();
  return (
    <form
      id={id}
      className="grid gap-5 pt-0.5 pb-5.5"
      autoComplete="off"
      noValidate
      onSubmit={(event) => {
        void form.submit(event);
      }}
    >
      <ProfileFields id={id} form={form} submitting={form.submitting} />
      {form.submitError && (
        <p role="alert" className="text-sm text-danger">
          {form.submitError}
        </p>
      )}
      {form.retrySeconds > 0 && (
        <p role="status" className="text-sm text-notice">
          {copy.retryIn(form.retrySeconds)}
        </p>
      )}
      {!online ? <p role="status">{copy.offline}</p> : children}
    </form>
  );
}
