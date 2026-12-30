import { useLayoutEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { ApiError, errorMessage, keepsIdempotencyKey, useIntentKey } from '../../../shared/api';
import { useMemberWrite } from '../../identity';
import { guildHtml, guildText } from '../../../shared/text';
import type { CreateGuild, GuildDetail, JoinMode, UpdateGuild } from '../api';
import { guildChanged } from '../copy';
import { formCopy as copy } from '../form-copy';
import { guildIcon } from '../icons';
import {
  useCreateGuild,
  useDisbandGuild,
  useGuildLimits,
  useGuildWriteAccess,
  useReadGuildIcon,
  useUpdateGuild,
} from '../queries';
import { isDescription, isGuildName, isGuildPassword } from '../rules';

export type GuildFormProps = {
  accountId: string;
  onClose: () => void;
  disabled?: boolean;
} & (
  | { guild?: never; onCreated: (id: string) => void }
  | { guild: GuildDetail; onDisbanded: () => void }
);

interface Fields {
  name: string;
  description: string;
  mode: JoinMode;
  password: string;
}
type View = 'form' | 'picker' | 'disband';

function fieldOf(name: string) {
  switch (name) {
    case 'name':
      return 'name';
    case 'description_html':
      return 'description';
    case 'password':
      return 'password';
    case 'join_mode':
      return 'mode';
  }
}

export function useGuildForm(props: GuildFormProps) {
  const { guild, accountId, disabled, onClose } = props;
  const [saved] = useState(guild);
  const [initial] = useState<Fields>(() => ({
    name: saved?.name ?? '',
    description: guildText(saved?.description_html ?? null),
    mode: saved?.join_mode ?? 'OPEN',
    password: '',
  }));
  const form = useForm<Fields>({ defaultValues: initial, mode: 'onChange' });
  const {
    control,
    formState: { errors },
    setError,
  } = form;
  const [name, description, mode, password] = useWatch({
    control,
    name: ['name', 'description', 'mode', 'password'],
  });
  const [version, setVersion] = useState(saved?.icon_version ?? null);
  const selectedImage = useRef<{ src: string; base64: string } | null>(null);
  const [view, show] = useState<View>('form');
  const [failure, setFailure] = useState<string>();
  const [pending, setPending] = useState(false);
  const [verify, setVerify] = useState(false);
  const [passwordId, changePassword] = useState('');
  const write = useMemberWrite();
  const confirmed = useGuildWriteAccess(saved?.id ?? '', accountId);
  const readIcon = useReadGuildIcon();
  const create = useCreateGuild();
  const update = useUpdateGuild(saved?.id ?? '', accountId);
  const keyed = useIntentKey();
  const seconds = useGuildLimits();
  const unavailable = (!!guild && guild.my_role !== 'LEADER') || !!disabled;
  const state = useRef<'ready' | 'disabled' | 'closed'>('closed');
  const sending = useRef(false);
  useLayoutEffect(() => {
    state.current = unavailable ? 'disabled' : 'ready';
    return () => {
      state.current = 'closed';
    };
  }, [unavailable]);
  const disband = useDisbandGuild(saved?.id ?? '', accountId, () => {
    if (props.guild) props.onDisbanded();
  });

  const keep = initial.mode === 'PASSWORD';
  const secret = mode === 'PASSWORD' ? password : '';
  const icon = guildIcon(version);
  const changed = version !== (saved?.icon_version ?? null);
  const dirty =
    !saved ||
    name !== initial.name ||
    description !== initial.description ||
    mode !== initial.mode ||
    !!secret ||
    changed;
  function isValidDescription(value: string) {
    return value === initial.description || isDescription(value);
  }
  const valid =
    isGuildName(name) &&
    isValidDescription(description) &&
    (mode !== 'PASSWORD' || isGuildPassword(password, keep));
  const ready = !unavailable && dirty && valid && Object.keys(errors).length === 0;
  const locked = unavailable || pending || verify;

  function report(reason: unknown) {
    let marked = false;
    if (reason instanceof ApiError) {
      for (const { field, message } of reason.errors) {
        const target = fieldOf(field);
        if (!target || (target === 'password' && mode !== 'PASSWORD')) continue;
        setError(target, { type: 'server', message: message ?? errorMessage(reason) });
        marked = true;
      }
    }
    if (!marked) setFailure(errorMessage(reason));
  }

  async function send() {
    const deleting = view === 'disband' && saved !== undefined;
    if (sending.current || unavailable || seconds || (!deleting && !ready)) return;
    sending.current = true;
    setPending(true);
    setFailure(undefined);
    try {
      let image: string | null = null;
      if (!deleting && changed && version !== null) {
        try {
          if (selectedImage.current?.src !== icon.src) {
            selectedImage.current = { src: icon.src, base64: await readIcon(icon.src) };
          }
          image = selectedImage.current.base64;
        } catch {
          setFailure(copy.iconFailure);
          return;
        }
      }
      await write(accountId, async () => {
        if (!canSend()) {
          if (saved && state.current !== 'closed') setFailure(guildChanged);
          return;
        }

        if (deleting && props.guild) {
          await keyed('disband', (key) => disband({ key }));
          return;
        }

        const html = guildHtml(description);
        const extras = {
          ...(secret && { password: secret }),
          ...(changed && { icon_base64: image }),
        };
        const intent = JSON.stringify([name, description, mode, version, secret && passwordId]);
        if (props.guild) {
          const body: UpdateGuild = {
            ...extras,
            ...(name !== initial.name && { name }),
            ...(description !== initial.description && { description_html: html || null }),
            ...(mode !== initial.mode && { join_mode: mode }),
          };
          await keyed(intent, (key) => update({ body, key }));
          if (state.current !== 'closed') onClose();
        } else {
          const body: CreateGuild = {
            ...extras,
            name,
            join_mode: mode,
            ...(html && { description_html: html }),
          };
          const result = await keyed(intent, (key) => create({ body, key }));
          if (state.current !== 'closed') props.onCreated(result.id);
        }
      });
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 0) {
        setFailure(errorMessage(reason));
        return;
      }
      const limited = reason instanceof ApiError && reason.status === 429;
      const unknown =
        keepsIdempotencyKey(reason) &&
        !(reason instanceof ApiError && reason.status === 401) &&
        (!limited || verify);
      setVerify(unknown);
      if (unknown && !limited) setFailure(copy.unknown);
      else report(reason);
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  function canSend() {
    return state.current === 'ready' && (!saved || confirmed());
  }

  return {
    form,
    isValidDescription,
    errors,
    mode,
    keep,
    ready,
    locked,
    pending,
    error: failure,
    seconds,
    verify,
    icon,
    view,
    send: () => void send(),
    pick: () => {
      show('picker');
    },
    choose: (selected: string | null) => {
      setVersion(selected);
      show('form');
    },
    back: () => {
      show('form');
      setFailure(undefined);
    },
    ask: () => {
      show('disband');
      setFailure(undefined);
    },
    changePassword: () => {
      changePassword(crypto.randomUUID());
    },
  };
}
