import { useMutation } from '@tanstack/react-query';
import { useRef } from 'react';

/** 密碼、PIN、授權碼等內容不放進 mutation variables。離線時直接失敗，不等到重連後才送出。 */
export function useSecretMutation<Body, Result>(
  send: (body: Body) => Promise<Result>,
  mutationKey?: readonly string[],
) {
  const draft = useRef<Body | null>(null);
  const { mutateAsync, reset } = useMutation({
    ...(mutationKey && { mutationKey }),
    gcTime: 0,
    networkMode: 'always',
    mutationFn: () => {
      const body = draft.current;
      draft.current = null;
      if (!body) throw new Error('缺少要送出的資料');
      return send(body);
    },
  });
  return async (body: Body) => {
    draft.current = body;
    try {
      return await mutateAsync();
    } finally {
      draft.current = null;
      reset();
    }
  };
}
