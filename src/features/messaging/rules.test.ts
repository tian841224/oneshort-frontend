import { describe, expect, it } from 'vitest';
import { said } from './fixtures';
import { addMessage, isBlank, isListed, isTooLong, mergeHistory, receiveMessage } from './rules';

describe('送出前的檢查', () => {
  it.each([
    ['', true],
    ['   ', true],
    ['\t\n', true],
    [' 嗨 ', false],
    ['嗨', false],
  ])('%j 是否只有空白：%s', (body, expected) => {
    expect(isBlank(body)).toBe(expected);
  });

  it.each([
    ['2000 個中文字', '字'.repeat(2000), false],
    ['2001 個中文字', '字'.repeat(2001), true],
    ['前後空白不計入字數', ' ' + '字'.repeat(2000) + ' ', false],
    ['2000 個表情符號以字元計算', '😀'.repeat(2000), false],
    ['2001 個表情符號', '😀'.repeat(2001), true],
    // 每個引號在訊框中占兩個位元組，兩千個以內不會超過 8 KiB。
    ['2000 個引號', '"'.repeat(2000), false],
    // 前後空白不計入字數，但仍占用訊框的大小。
    ['文字很短但前面有 9000 個空白', ' '.repeat(9000) + '嗨', true],
  ])('%s', (_, body, expected) => {
    expect(isTooLong(body)).toBe(expected);
  });
});

describe('合併訊息', () => {
  const ids = (list: { message_id: string }[]) => list.map(({ message_id }) => message_id);

  it('新訊息接在最後，同一則不重複加入', () => {
    const list = [said(1, '一'), said(2, '二')];
    expect(ids(addMessage(list, said(3, '三')))).toEqual(['1', '2', '3']);
    expect(addMessage(list, said(2, '二'))).toBe(list);
  });

  it('最多保留最新的 300 則', () => {
    const list = Array.from({ length: 300 }, (_, index) => said(index, '嗨'));
    const next = addMessage(list, said(300, '嗨'));
    expect(next).toHaveLength(300);
    expect(next[0]?.message_id).toBe('1');
    expect(next.at(-1)?.message_id).toBe('300');
  });

  it('即時事件的內容取代先以 ack 加入的同一則，位置不變', () => {
    const list = [said(1, '一'), said(2, '二'), said(3, '三')];
    const event = said(2, '二', { sender: { ...said(2, '').sender, name: '青嵐' } });
    expect(receiveMessage(list, event)).toEqual([list[0], event, list[2]]);
    expect(ids(receiveMessage(list, said(4, '四')))).toEqual(['1', '2', '3', '4']);
  });

  it('重讀後保留仍相連的較舊訊息，以及讀取期間抵達的訊息', () => {
    const before = [said(1, '一'), said(2, '二')];
    const current = [...before, said(3, '三'), said(4, '四')];
    expect(ids(mergeHistory([said(2, '二'), said(3, '三')], before, current))).toEqual([
      '1',
      '2',
      '3',
      '4',
    ]);
    expect(ids(mergeHistory([said(1, '一')], undefined, undefined))).toEqual(['1']);
    expect(ids(mergeHistory([], undefined, [said(5, '五')]))).toEqual(['5']);
  });

  it('重讀的紀錄和先前的內容不相連時整份取代，避免中間缺少訊息卻看不出來', () => {
    const before = [said(1, '一'), said(2, '二')];
    expect(ids(mergeHistory([said(8, '八'), said(9, '九')], before, before))).toEqual(['8', '9']);
  });

  it('保留較舊的訊息後，仍最多 300 則', () => {
    const before = Array.from({ length: 300 }, (_, index) => said(index, '嗨'));
    const history = Array.from({ length: 100 }, (_, index) => said(index + 250, '嗨'));
    const merged = mergeHistory(history, before, before);
    expect(merged).toHaveLength(300);
    expect(merged[0]?.message_id).toBe('50');
    expect(merged.at(-1)?.message_id).toBe('349');
  });

  it('以送出之後的發言者與內容判斷訊息是否已在列表', () => {
    const { sender } = said(1, '');
    const list = [said(9, '嗨'), said(10, '嗨')];
    expect(isListed(list, { body: '嗨', sender, after: '9' })).toBe(true);
    expect(isListed(list, { body: '嗨', sender, after: '10' })).toBe(false);
    expect(isListed(list, { body: '嗨', sender, after: undefined })).toBe(true);
    expect(isListed(list, { body: '在嗎', sender, after: '9' })).toBe(false);
    expect(isListed(list, { body: '嗨', sender: { ...sender, id: '2' }, after: '9' })).toBe(false);
  });
});
