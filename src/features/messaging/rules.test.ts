import { describe, expect, it } from 'vitest';
import { said } from './fixtures';
import {
  addMessage,
  type ChatMessage,
  type Draft,
  editDraft,
  isBlank,
  isListed,
  isTooLong,
  mergeHistory,
  receiveMessage,
  returnDraft,
  tagSender,
} from './rules';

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

  const id = '01a23ecd-aaaa-7000-8000-000000000001';
  const lobby = { room: 'lobby', client_msg_id: id, sender_character_id: id };
  /** 其他欄位最長的情況：在隊伍聊天 tag 對方。 */
  const party = { ...lobby, room: `party:${id}:chat`, mention_character_id: id };
  const guild = { ...lobby, room: `guild:${id}` };

  it('公會發言依清洗後的 HTML 和可見文字檢查，換行與跳脫字元不重複計字', () => {
    expect(isTooLong(guild)).toBe(false);
    expect(isTooLong({ ...guild, body_html: '😀'.repeat(10000) })).toBe(false);
    expect(isTooLong({ ...guild, body_html: '😀'.repeat(10001) })).toBe(true);
    expect(isTooLong({ ...guild, body_html: '字'.repeat(9999) + '<br>&amp;' })).toBe(false);
    expect(isTooLong({ ...guild, body_html: '&amp;'.repeat(4000) })).toBe(false);
    expect(isTooLong({ ...guild, body_html: '&amp;'.repeat(4000) + '字' })).toBe(true);
  });

  it('公會的較大訊框上限只適用公會房，不能用 body_html 放寬其他房間', () => {
    for (const room of ['lobby', party.room, 'guild:' + id + ':officers']) {
      expect(isTooLong({ ...guild, room, body_html: '字'.repeat(3000) })).toBe(true);
    }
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
    expect(isTooLong({ ...lobby, body })).toBe(expected);
  });

  it('隊伍聊天的其他欄位較長，整個訊框不能超過 8 KiB', () => {
    expect(isTooLong({ ...party, body: '😀'.repeat(1900) })).toBe(false);
    expect(isTooLong({ ...party, body: '😀'.repeat(2000) })).toBe(true);
    const longest = { ...party, body: '😀'.repeat(1976) };
    expect(isTooLong(longest)).toBe(false);
    const frame = JSON.stringify({ op: 'chat.send', ...longest, ref: '999999' });
    expect(new TextEncoder().encode(frame).length).toBeLessThanOrEqual(8192);
  });
});

describe('tag 發言人', () => {
  const peach = said(1, '有人要一起解天空之城嗎？');
  const berry = said(2, '我剛下班', {
    sender: { ...peach.sender, id: '01a23ecd-aaaa-7000-8000-000000000002', name: '小莓果' },
  });
  const empty: Draft = { text: '', tag: null };
  const tagged = tagSender(empty, peach);

  it('在輸入框帶入「@名稱」，記住點選的訊息與發言者', () => {
    expect(tagged).toEqual({
      text: '@白桃氣泡 ',
      tag: { id: peach.sender.id, name: '白桃氣泡', message_id: '1' },
    });
  });

  it('已經輸入的文字接在後面', () => {
    expect(tagSender({ text: '我可以一起！', tag: null }, peach).text).toBe(
      '@白桃氣泡 我可以一起！',
    );
  });

  it.each([
    ['開頭', '@白桃氣泡 我可以', '@小莓果 我可以'],
    ['中間', '我可以 @白桃氣泡 一起', '@小莓果 我可以 一起'],
    ['後面沒有空白', '我可以@白桃氣泡', '@小莓果 我可以'],
  ])('一次只 tag 一人，改點其他人時取代在%s的「@名稱」', (_, text, expected) => {
    const next = tagSender({ ...tagged, text }, berry);
    expect(next.text).toBe(expected);
    expect(next.tag?.name).toBe('小莓果');
  });

  it.each([
    ['接著輸入', '@白桃氣泡 我可以', true],
    ['移到後面', '我可以 @白桃氣泡', true],
    ['刪掉一個字', '@白桃氣 我可以', false],
    ['全部刪除', '', false],
  ])('%s後是否仍 tag 對方', (_, text, kept) => {
    expect(editDraft(tagged, text)).toEqual({ text, tag: kept ? tagged.tag : null });
  });

  it('自己輸入「@名稱」不算 tag', () => {
    expect(editDraft(empty, '@白桃氣泡 嗨')).toEqual({ text: '@白桃氣泡 嗨', tag: null });
  });

  it('退回的訊息放在正在輸入的文字前面，保留 tag 的對象，正在輸入的優先', () => {
    const returned = { ...tagged, text: '@白桃氣泡 我可以' };
    expect(returnDraft(empty, returned)).toEqual(returned);
    expect(returnDraft({ text: '在嗎', tag: null }, returned)).toEqual({
      text: '@白桃氣泡 我可以 在嗎',
      tag: tagged.tag,
    });
    const typing = tagSender(empty, berry);
    expect(returnDraft(typing, returned).tag).toEqual(typing.tag);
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

  it('保留的較舊訊息，改用紀錄中同一個角色的資料', () => {
    const hoshino = { id: 'h', name: '星野凜', player_code: 'AB', job_class_id: 232, level: 159 };
    const renamed = { ...hoshino, name: '星野澪', level: 160 };
    const aoi = { ...hoshino, id: 'a', name: '青嵐' };
    const tag = ({ id, name }: typeof hoshino) => ({ mention: { id, name } });
    const before = [
      said(1, '一', { sender: hoshino }),
      said(2, '二', tag(hoshino)),
      said(3, '三', { sender: aoi, ...tag(aoi) }),
      said(4, '四', { sender: hoshino }),
    ];
    const older = (...history: ChatMessage[]) => mergeHistory(history, before, before).slice(0, 3);
    expect(older(said(4, '四', { sender: renamed }))).toEqual([
      said(1, '一', { sender: renamed }),
      said(2, '二', tag(renamed)),
      before[2],
    ]);
    // tag 只有名稱，其他資料維持原狀。
    expect(older(said(4, '四', tag(renamed)))).toEqual([
      said(1, '一', { sender: { ...hoshino, name: '星野澪' } }),
      said(2, '二', tag(renamed)),
      before[2],
    ]);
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

  it('公會回傳的引號實體與待確認原文相同，字面實體及其他內容仍各自顯示', () => {
    const received = said(10, '', { body_html: 'Let&#39;s &#34;go&#34;<br>集合' });
    const pending = { sender: received.sender, after: '9', body: '', html: 'Let\'s "go"<br>集合' };
    expect(isListed([received], pending)).toBe(true);
    expect(isListed([received], { ...pending, html: 'Let&amp;#39;s "go"<br>集合' })).toBe(false);
    expect(isListed([received], { ...pending, after: '10' })).toBe(false);
    expect(isListed([received], { ...pending, html: 'Let\'s "go"集合' })).toBe(false);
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
