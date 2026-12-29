import type { JoinMode } from './api';

export const joinButtons = {
  OPEN: '直接加入',
  PASSWORD: '輸入密碼',
  APPROVAL: '申請加入',
} satisfies Record<JoinMode, string>;

export const joinActionCopy = {
  submit: '加入公會',
  waiting: '待審核',
};
