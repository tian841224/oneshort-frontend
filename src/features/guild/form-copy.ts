import type { JoinMode } from './api';

export const joinChoices = {
  OPEN: '開放',
  PASSWORD: '密碼',
  APPROVAL: '審核',
} satisfies Record<JoinMode, string>;

export const formCopy = {
  create: '建立公會',
  settings: '公會設定',
  save: '儲存',
  close: '關閉',
  cancel: '取消',
  back: '返回',
  sending: '處理中…',
  icon: '公會圖示',
  choose: '選擇圖示',
  picker: '選擇公會圖示',
  shield: '預設盾徽',
  numberedIcon: (index: number) => `公會圖示 ${String(index)}`,
  iconFailure: '無法讀取公會圖示，請重試。',
  name: '公會名稱',
  nameRequired: '請填寫公會名稱。',
  nameTooLong: '公會名稱最多 64 字。',
  description: '公會介紹',
  optional: '選填',
  descriptionTooLong: '公會介紹最多 2000 字。',
  mode: '加入方式',
  password: '公會密碼',
  passwordRequired: '請填寫公會密碼。',
  passwordTooLong: '公會密碼最多 20 字。',
  keepPassword: '留空沿用原本的密碼',
  disband: '解散公會',
  disbandWarning: '所有成員都會離會，公會的隊伍也會關閉，而且無法復原。',
  count: (members: number) => `${String(members)} 位`,
  verify: '核對結果',
  unknown: '尚未收到結果，請核對這次操作是否成功。',
};
