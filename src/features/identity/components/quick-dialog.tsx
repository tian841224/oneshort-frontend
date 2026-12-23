import { useId, useEffect, useRef, type ReactNode } from 'react';
import { Button } from '../../../shared/ui/button';
import { ResponsiveDialog } from '../../../shared/ui/dialog';
import { discordCopy, guestCopy, identityCopy, quickCopy as copy } from '../copy';
import type { useIdentityFlow } from '../hooks/use-identity-flow';
import { useGuestForm } from '../hooks/use-guest-form';
import { useQuickForm } from '../hooks/use-quick-form';
import { DiscordGlyph } from './discord-glyph';
import { GuestForm } from './guest-dialog';
import { control, Field, hint, MemberFields, pinControl } from './profile-fields';

type Form = ReturnType<typeof useQuickForm>;

function Credentials({ id, form }: { id: string; form: Form }) {
  const { fields, registering, busy, accountError, pinError } = form;
  return (
    <>
      <Field
        id={id + '-account'}
        label={copy.account}
        error={accountError}
        hintText={registering ? copy.accountHint : undefined}
      >
        <input
          className={control}
          required
          {...fields.accountName}
          {...hint(id + '-account', accountError, registering ? id + '-account-hint' : undefined)}
          placeholder={copy.accountPlaceholder}
          autoComplete="username"
          autoCapitalize="characters"
          spellCheck={false}
          readOnly={busy}
        />
      </Field>
      <Field
        id={id + '-pin'}
        label={copy.pin}
        error={pinError}
        hintText={registering ? copy.pinHint : undefined}
      >
        <input
          type="password"
          inputMode="numeric"
          className={pinControl}
          required
          {...fields.pin}
          {...hint(id + '-pin', pinError, registering ? id + '-pin-hint' : undefined)}
          placeholder={copy.pinPlaceholder}
          autoComplete={registering ? 'new-password' : 'current-password'}
          readOnly={busy}
        />
      </Field>
    </>
  );
}

function Tabs({ form, id }: { form: Form; id: string }) {
  const active = useRef<HTMLButtonElement>(null);
  const previous = useRef(form.intent);
  useEffect(() => {
    if (previous.current !== form.intent) active.current?.focus({ preventScroll: true });
    previous.current = form.intent;
  }, [form.intent]);
  return (
    <div
      role="tablist"
      aria-label={copy.tabs}
      className="mb-4 grid grid-cols-2 gap-2 rounded-row bg-nav px-1 py-0.5 text-md font-bold"
      onKeyDown={(event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const first = event.key === 'Home' || (event.key !== 'End' && form.registering);
        form.changeIntent(first ? 'login' : 'register');
      }}
    >
      {(['login', 'register'] as const).map((intent) => {
        const selected = form.intent === intent;
        return (
          <button
            type="button"
            role="tab"
            key={intent}
            ref={selected ? active : null}
            id={id + '-' + intent}
            aria-controls={id + '-panel'}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            className="min-h-11 rounded-tab border-y-2 border-transparent bg-clip-padding text-muted aria-selected:bg-tab-selected aria-selected:text-tab"
            disabled={form.busy}
            onClick={() => {
              form.changeIntent(intent);
            }}
          >
            {intent === 'login' ? identityCopy.login : copy.register}
          </button>
        );
      })}
    </div>
  );
}

function LoginActions({
  form,
  showGuest,
  children,
}: {
  form: Form;
  showGuest: boolean;
  children: ReactNode;
}) {
  return (
    <div className="mt-5.25 grid gap-2.5 border-t border-divider pt-3.5">
      <div className="grid grid-cols-2 gap-2.5">{children}</div>
      <div className="flex items-center justify-center gap-1 text-xs leading-5 text-muted">
        <span className="h-px flex-1 bg-divider" />
        <span className="w-8 text-center">{copy.or}</span>
        <span className="h-px flex-1 bg-divider" />
      </div>
      <button
        type="button"
        disabled={!form.canUseDiscord}
        className="flex min-h-13.5 items-center justify-center gap-2.5 rounded-full bg-discord text-prominent font-bold text-white enabled:hover:bg-discord-hover disabled:opacity-60"
        onClick={form.openDiscord}
      >
        <DiscordGlyph />
        <span className="min-w-34.5">
          {form.discordSeconds ? guestCopy.retryIn(form.discordSeconds) : identityCopy.discord}
        </span>
      </button>
      {showGuest && (
        <button
          type="button"
          className="min-h-13.5 rounded-action bg-secondary text-lg font-bold text-action enabled:hover:text-title disabled:text-inactive"
          disabled={form.busy}
          onClick={form.enterGuest}
        >
          {identityCopy.guest}
        </button>
      )}
    </div>
  );
}

function fieldsTitle(form: Form) {
  if (form.confirming === 'discord') return discordCopy.remindTitle;
  if (form.confirming) return copy.confirmTitle;
  if (form.editingRole) return copy.confirmProfile;
  if (form.upgrading) return copy.upgrade;
  return form.registering ? copy.create : identityCopy.quick;
}

function submitLabel(form: Form) {
  if (form.seconds) return guestCopy.retryIn(form.seconds);
  if (form.confirming === 'discord') return discordCopy.proceed;
  if (form.busy)
    return form.editingRole ? copy.upgrading : form.registering ? copy.registering : copy.signingIn;
  if (form.confirming) return copy.confirm;
  if (form.editingRole) return copy.confirmUpgrade;
  if (form.upgrading) return identityCopy.next;
  return form.registering ? copy.create : identityCopy.login;
}

export function QuickDialog({
  flow,
  children,
}: {
  flow: ReturnType<typeof useIdentityFlow>;
  children: ReactNode;
}) {
  const form = useQuickForm(flow);
  const guest = useGuestForm(flow);
  const id = useId();
  const { busy, confirming, editingRole, registering } = form;
  const joining = flow.step === 'guest';
  const login = !joining && !registering && !confirming;
  const actions = joining ? (
    <>
      <Button variant="secondary" className="enabled:text-action" onClick={flow.cancel}>
        {identityCopy.cancel}
      </Button>
      <Button type="submit" form={id} disabled={!guest.canSubmit}>
        {guest.submitting ? guestCopy.sending : guestCopy.title}
      </Button>
    </>
  ) : (
    <>
      <Button
        variant="secondary"
        className="enabled:text-action"
        disabled={busy}
        onClick={editingRole ? form.back : form.cancel}
      >
        {editingRole ? identityCopy.back : identityCopy.cancel}
      </Button>
      <Button type="submit" form={id} disabled={!form.canSubmit}>
        {submitLabel(form)}
      </Button>
    </>
  );
  return (
    <ResponsiveDialog
      open
      mode="compact"
      busy={!joining && busy}
      title={joining ? guestCopy.title : fieldsTitle(form)}
      subtitle={form.upgrading ? (editingRole ? '2 / 2' : '1 / 2') : undefined}
      onClose={joining ? flow.cancel : form.cancel}
      footer={login ? null : actions}
    >
      {joining ? (
        <GuestForm id={id} form={guest}>
          {children}
        </GuestForm>
      ) : (
        <form id={id} autoComplete="off" noValidate onSubmit={form.submit}>
          {confirming ? (
            <p
              className={
                'max-w-[18em] text-lg leading-6.5 ' +
                (confirming === 'discord' ? 'py-1' : 'min-h-18.5 py-1.5')
              }
            >
              {confirming === 'discord' ? discordCopy.remind : copy.warning}
            </p>
          ) : editingRole ? (
            <MemberFields id={id} form={form.role} submitting={busy} />
          ) : (
            <>
              {form.notice && (
                <p role="alert" className="mb-3.5 text-md leading-5.5 font-bold text-danger">
                  {form.notice}
                </p>
              )}
              <Tabs id={id} form={form} />
              <div
                role="tabpanel"
                id={id + '-panel'}
                aria-labelledby={id + '-' + form.intent}
                className={
                  'grid gap-4 ' +
                  (registering ? 'pb-1.5' : form.accountError || form.pinError ? 'pb-1' : '')
                }
              >
                <Credentials id={id} form={form} />
              </div>
            </>
          )}
          {form.failure && (
            <p role="alert" className="mt-3 text-sm text-danger">
              {form.failure}
            </p>
          )}
          {!form.online ? <p role="status">{guestCopy.offline}</p> : children}
          {login && (
            <LoginActions form={form} showGuest={!flow.guest}>
              {actions}
            </LoginActions>
          )}
        </form>
      )}
    </ResponsiveDialog>
  );
}
