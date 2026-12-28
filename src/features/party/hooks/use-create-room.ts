import { useState } from 'react';
import { useMe } from '../../identity';
import type CreateRoomForm from '../components/create-room';

/** 「建立房間」視窗的狀態，搭配 CreateButton 與 CreateDialog 使用。 */
export function useCreateRoom() {
  const { data: me } = useMe();
  const account = me?.account.id;
  /** 關閉後為 false，保留填過的內容。還沒開啟過，或換帳號、登出後為 undefined。 */
  const [creating, setCreating] = useState<boolean>();
  const [Form, setForm] = useState<typeof CreateRoomForm>();
  const [seen, setSeen] = useState(account);
  if (seen !== account) {
    setSeen(account);
    // 剛登入時接著開啟視窗，會比畫面更早取得新的帳號，不能清除。
    if (seen) setCreating(undefined);
  }

  return {
    creating,
    Form,
    /**
     * 多數人只瀏覽列表，視窗等開啟時才下載。
     * 開著的分頁在網站更新後會找不到舊的檔案，不能讓下載失敗中斷整個畫面。
     */
    open: async () => {
      setCreating(true);
      try {
        const { default: form } = await import('../components/create-room');
        setForm(() => form);
      } catch (error) {
        setCreating(undefined);
        throw error;
      }
    },
    close: () => {
      setCreating(false);
    },
  };
}
