import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { expect, it, vi } from 'vitest';
// API client 建立時就取用 fetch，必須先啟動攔截。
import '../../../mocks/server';
import { createQueryClient } from '../../../shared/api';
import { limited, pendingResponse, problem, roles, serveMember } from '../fixtures';
import { IdentityEntry, IdentityProvider } from '../index';

const { hoshino, aoi, amane, shimo } = roles;
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const input = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const fill = (name: string, value: string) => fireEvent.change(input(name), { target: { value } });
const trigger = () => screen.getByRole('button', { expanded: true });
const uuid: unknown = expect.stringMatching(/^[0-9a-f-]{36}$/);

/** 選單由上到下的角色列，含右側的操作與下方的錯誤。 */
function rows() {
  const menu = document.getElementById(trigger().getAttribute('aria-controls') ?? '');
  if (!menu) throw new Error('選單應已展開');
  const add = within(menu).getByRole('button', { name: /^(新增|建立)角色$/ });
  return Array.from(add.parentElement?.children ?? [])
    .slice(0, -1)
    .map((row) => row.textContent);
}

async function openMenu(name: string | RegExp = /星野凜/) {
  const client = createQueryClient();
  render(
    <QueryClientProvider client={client}>
      <IdentityProvider>
        <IdentityEntry />
        <button type="button">其他操作</button>
      </IdentityProvider>
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name }));
  return client;
}

async function open(options?: Parameters<typeof serveMember>[0]) {
  const backend = serveMember(options);
  const client = await openMenu(options?.current === null ? '會員' : undefined);
  await waitFor(() => {
    expect(screen.queryByText('正在載入角色…')).toBeNull();
    expect(screen.queryAllByText(/ · Lv\. /).map((item) => item.textContent)).not.toContainEqual(
      expect.stringMatching(/^\d/),
    );
  });
  return { ...backend, client };
}

async function edit(name: string) {
  fireEvent.click(button(new RegExp('^編輯' + name)));
  await screen.findByRole('option', { name: '主教' });
  return within(screen.getByRole('dialog'));
}

async function press(name: string) {
  await waitFor(() => {
    expect(button(name).disabled).toBe(false);
  });
  fireEvent.click(button(name));
}

it('選單先列目前角色，啟用中的角色可切換，停用的排在最後並可啟用，已刪除的不顯示', async () => {
  await open({
    items: [shimo, hoshino, { ...aoi, is_active: false, player_code: null }, amane],
  });
  expect(rows()).toEqual([
    expect.stringMatching(/星野凜#AB123456主教 · Lv\. 156目前$/),
    expect.stringMatching(/雨音箭神 · Lv\. 45切換$/),
    expect.stringMatching(/霜月#GH305912夜使者 · Lv\. 98啟用$/),
  ]);
  expect(screen.queryByText('青嵐')).toBeNull();
});

it('切換角色後頂列與選單都換成新角色，選單不收合，原角色可再切回', async () => {
  const { change } = await open();
  const gate = pendingResponse();
  const answer = change.getMockImplementation();
  change.mockImplementationOnce(async (id, key) => {
    await gate.promise;
    return answer?.(id, key) ?? HttpResponse.error();
  });
  fireEvent.click(button('切換青嵐'));
  await screen.findByRole('button', { name: '切換中…' });
  // 送出期間收合或改做其他操作，會看不到切換是否成功。
  for (const name of ['切換中…', '新增角色', '設定', '登出', /^編輯星野凜/, /^編輯青嵐/])
    expect(button(name).disabled).toBe(true);
  fireEvent.pointerDown(button('其他操作'));
  expect(trigger().textContent).toContain('星野凜');
  gate.resolve(HttpResponse.json({}));
  await waitFor(() => {
    expect(trigger().textContent).toContain('青嵐#XY987654');
  });
  expect(rows()).toEqual([
    expect.stringMatching(/青嵐.*目前$/),
    expect.stringMatching(/星野凜.*切換$/),
  ]);
  expect(document.activeElement).toBe(trigger());
  expect(change).toHaveBeenCalledExactlyOnceWith(aoi.id, uuid);
});

it('切換失敗保留原角色並在該列提示，重試同一角色沿用原鍵，改切其他角色換鍵', async () => {
  const { change } = await open({ items: [hoshino, aoi, { ...amane, player_code: 'QW456789' }] });
  change.mockImplementationOnce(() => HttpResponse.error());
  change.mockImplementationOnce(() => problem(503, 'SYSTEM_SHUTTING_DOWN'));
  change.mockImplementationOnce(() => HttpResponse.error());
  fireEvent.click(button('切換青嵐'));
  expect((await screen.findByRole('alert')).textContent).toBe('切換失敗，請再試一次。');
  expect(rows()[1]).toMatch(/青嵐.*切換切換失敗，請再試一次。$/);
  expect(trigger().textContent).toContain('星野凜');
  await press('切換青嵐');
  await waitFor(() => {
    expect(change).toHaveBeenCalledTimes(2);
  });
  await press('切換雨音');
  await waitFor(() => {
    expect(rows()[2]).toMatch(/雨音.*切換失敗，請再試一次。$/);
  });
  // 只留最近一次操作的結果。
  expect(screen.getAllByRole('alert')).toHaveLength(1);
  const keys = change.mock.calls.map(([, key]) => key);
  expect(keys[1]).toBe(keys[0]);
  expect(keys[2]).not.toBe(keys[0]);
  fireEvent.pointerDown(button('其他操作'));
  fireEvent.click(button(/星野凜/));
  await screen.findByRole('button', { name: '切換青嵐' });
  expect(screen.queryByRole('alert')).toBeNull();
});

it('切換的回應遺失但後端已完成時，頂列與選單更新成實際結果', async () => {
  const { change } = await open();
  const answer = change.getMockImplementation();
  change.mockImplementationOnce((id, key) => {
    void answer?.(id, key);
    return HttpResponse.error();
  });
  fireEvent.click(button('切換青嵐'));
  await waitFor(() => {
    expect(trigger().textContent).toContain('青嵐#XY987654');
  });
  await waitFor(() => {
    expect(rows()).toEqual([
      expect.stringMatching(/青嵐.*目前$/),
      expect.stringMatching(/星野凜.*切換$/),
    ]);
  });
  expect(screen.queryByRole('alert')).toBeNull();
  expect(change).toHaveBeenCalledOnce();
});

it('切換對象已在其他裝置停用時說明原因，並更新為可啟用', async () => {
  const { change, state } = await open();
  change.mockImplementationOnce(() => {
    state.items = [hoshino, { ...aoi, is_active: false }];
    return problem(409, 'IDENTITY_CHARACTER_UNAVAILABLE');
  });
  fireEvent.click(button('切換青嵐'));
  await screen.findByRole('button', { name: '啟用青嵐' });
  expect(screen.getByRole('alert').textContent).toBe('這個角色已停用，請先啟用。');
});

it('切換被限流時，倒數結束前不能再切換或啟用', async () => {
  const { change } = await open({ items: [hoshino, aoi, shimo] });
  change.mockImplementationOnce(() => limited());
  fireEvent.click(button('切換青嵐'));
  expect((await screen.findByRole('alert')).textContent).toBe('操作太頻繁，請稍後再試');
  expect(button('切換青嵐').disabled).toBe(true);
  expect(button('啟用霜月').disabled).toBe(true);
});

it('離線時不能切換或啟用，恢復連線後可以', async () => {
  const { change } = await open({ items: [hoshino, aoi, shimo] });
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  try {
    fireEvent(window, new Event('offline'));
    expect(button('切換青嵐').disabled).toBe(true);
    expect(button('啟用霜月').disabled).toBe(true);
    online.mockReturnValue(true);
    fireEvent(window, new Event('online'));
    await press('切換青嵐');
    await waitFor(() => {
      expect(trigger().textContent).toContain('青嵐');
    });
    expect(change).toHaveBeenCalledOnce();
  } finally {
    online.mockRestore();
    fireEvent(window, new Event('online'));
  }
});

it('切換到沒有代碼的角色時先補代碼，再以該角色為目前角色', async () => {
  const { change, update } = await open({ items: [hoshino, amane] });
  fireEvent.click(button('切換雨音'));
  const dialog = within(screen.getByRole('dialog', { name: '補上角色代碼' }));
  expect(dialog.getByText('雨音')).toBeTruthy();
  expect(change).not.toHaveBeenCalled();
  expect(button('切換').disabled).toBe(true);
  update.mockImplementationOnce(() => problem(409, 'IDENTITY_PLAYER_CODE_TAKEN'));
  fill('角色代碼', 'xy987654');
  await press('切換');
  await screen.findByText('這個角色代碼已被使用，請換一組。');
  expect(input('角色代碼').getAttribute('aria-invalid')).toBe('true');
  expect(change).not.toHaveBeenCalled();
  fill('角色代碼', ' qw456789 ');
  await press('切換');
  await waitFor(() => {
    expect(trigger().textContent).toContain('雨音#QW456789');
  });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(update).toHaveBeenLastCalledWith(amane.id, { player_code: 'QW456789' }, uuid);
  expect(change).toHaveBeenCalledExactlyOnceWith(amane.id, uuid);
});

it('補完代碼但切換失敗時保留代碼，回到選單提示並可直接重試', async () => {
  const { change, update } = await open({ items: [hoshino, amane] });
  change.mockImplementationOnce(() => HttpResponse.error());
  fireEvent.click(button('切換雨音'));
  fill('角色代碼', 'QW456789');
  await press('切換');
  await screen.findByText('切換失敗，請再試一次。');
  expect(rows()[1]).toMatch(/雨音#QW456789.*切換失敗，請再試一次。$/);
  await press('切換雨音');
  await waitFor(() => {
    expect(trigger().textContent).toContain('雨音');
  });
  expect(update).toHaveBeenCalledOnce();
});

it('還有目前角色時，啟用後不自動切換', async () => {
  const { change, update } = await open({ items: [hoshino, shimo] });
  fireEvent.click(button('啟用霜月'));
  await screen.findByRole('button', { name: '切換霜月' });
  expect(update).toHaveBeenCalledExactlyOnceWith(shimo.id, { is_active: true }, uuid);
  expect(change).not.toHaveBeenCalled();
  expect(trigger().textContent).toContain('星野凜');
});

it('啟用失敗時角色維持停用並在該列提示', async () => {
  const { update } = await open({ items: [hoshino, shimo] });
  update.mockImplementationOnce(() => HttpResponse.error());
  fireEvent.click(button('啟用霜月'));
  await screen.findByText('啟用失敗，請再試一次。');
  expect(button('啟用霜月').disabled).toBe(false);
});

it('沒有啟用中的角色時仍列出停用的角色，啟用後直接成為目前角色', async () => {
  const { change, update } = await open({
    items: [{ ...hoshino, is_active: false, is_primary: false }, shimo],
    current: null,
  });
  expect(rows()).toEqual([
    expect.stringMatching(/星野凜#AB123456.*啟用$/),
    expect.stringMatching(/霜月#GH305912.*啟用$/),
  ]);
  expect(button('新增角色')).toBeTruthy();
  expect(screen.queryByText('尚未建立角色')).toBeNull();
  fireEvent.click(button('啟用霜月'));
  await waitFor(() => {
    expect(trigger().textContent).toContain('霜月#GH305912');
  });
  expect(update).toHaveBeenCalledExactlyOnceWith(shimo.id, { is_active: true }, uuid);
  expect(change).toHaveBeenCalledExactlyOnceWith(shimo.id, uuid);
});

it('沒有目前角色時啟用成功但切換失敗，改為顯示切換供重試，不重送啟用', async () => {
  const { change, update } = await open({ items: [shimo], current: null });
  change.mockImplementationOnce(() => HttpResponse.error());
  fireEvent.click(button('啟用霜月'));
  await screen.findByText('切換失敗，請再試一次。');
  await press('切換霜月');
  await waitFor(() => {
    expect(trigger().textContent).toContain('霜月');
  });
  expect(update).toHaveBeenCalledOnce();
});

it('新增角色後關閉視窗並重新展開選單，目前角色不變', async () => {
  const { create, change } = await open({ items: [hoshino] });
  fireEvent.click(button('新增角色'));
  screen.getByRole('dialog', { name: '新增角色' });
  await screen.findByRole('option', { name: '英雄' });
  expect(button('新增').disabled).toBe(true);
  fill('角色名稱', '青嵐');
  fill('角色代碼', 'xy987654');
  fill('職業', '112');
  fill('等級', '178');
  create.mockImplementationOnce(() => problem(409, 'IDENTITY_PLAYER_CODE_TAKEN'));
  await press('新增');
  await screen.findByText('這個角色代碼已被使用，請換一組。');
  expect(input('角色名稱').value).toBe('青嵐');
  fill('角色代碼', 'XY987655');
  await press('新增');
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  await screen.findByRole('button', { name: '切換青嵐' });
  expect(trigger().textContent).toContain('星野凜');
  expect(create).toHaveBeenLastCalledWith(
    { name: '青嵐', player_code: 'XY987655', job_class_id: 112, level: 178 },
    uuid,
  );
  expect(change).not.toHaveBeenCalled();
});

it('沒有啟用中的角色時，新增的角色直接成為目前角色', async () => {
  const { change } = await open({ items: [shimo], current: null });
  fireEvent.click(button('新增角色'));
  await screen.findByRole('option', { name: '英雄' });
  fill('角色名稱', '青嵐');
  fill('角色代碼', 'XY987654');
  fill('職業', '112');
  fill('等級', '178');
  await press('新增');
  await waitFor(() => {
    expect(trigger().textContent).toContain('青嵐');
  });
  expect(rows()).toEqual([
    expect.stringMatching(/青嵐.*目前$/),
    expect.stringMatching(/霜月.*啟用$/),
  ]);
  expect(change).not.toHaveBeenCalled();
});

it.each([
  ['已建立', true],
  ['未建立', false],
])('新增角色沒收到結果，重讀清單確認%s才決定完成或重試', async (_, done) => {
  const { create, state } = await open({ items: [hoshino] });
  const answer = create.getMockImplementation();
  create.mockImplementationOnce((body, key) => {
    if (done) void answer?.(body, key);
    return HttpResponse.error();
  });
  fireEvent.click(button('新增角色'));
  await screen.findByRole('option', { name: '英雄' });
  fill('角色名稱', '青嵐');
  fill('角色代碼', 'XY987654');
  fill('職業', '112');
  fill('等級', '178');
  await press('新增');
  if (!done) {
    await screen.findByText('無法連線到伺服器，請確認網路後再試');
    await press('新增');
  }
  await screen.findByRole('button', { name: '切換青嵐' });
  expect(state.items).toHaveLength(2);
  const keys = create.mock.calls.map(([, key]) => key);
  expect(keys).toEqual(done ? [keys[0]] : [keys[0], keys[0]]);
});

it('編輯其他角色可修改代碼，儲存後回到選單顯示新資料', async () => {
  const { update } = await open();
  await edit('青嵐');
  expect(['角色名稱', '角色代碼', '職業', '等級'].map((name) => input(name).value)).toEqual([
    '青嵐',
    'XY987654',
    '112',
    '178',
  ]);
  fill('等級', '179');
  fill('角色代碼', 'xy987655');
  await press('儲存');
  await screen.findByText('英雄 · Lv. 179');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(rows()[1]).toContain('青嵐#XY987655');
  expect(update).toHaveBeenCalledExactlyOnceWith(
    aoi.id,
    { name: '青嵐', player_code: 'XY987655', job_class_id: 112, level: 179 },
    uuid,
  );
});

it('編輯目前角色後頂列同步更新，還有其他啟用角色時不能停用或刪除', async () => {
  await open();
  const dialog = await edit('星野凜');
  await dialog.findByText('要停用或刪除這個角色，請先切換到其他角色。');
  expect(dialog.queryByRole('button', { name: /停用角色|刪除角色/ })).toBeNull();
  fill('角色代碼', 'AB654321');
  await press('儲存');
  await waitFor(() => {
    expect(trigger().textContent).toContain('星野凜#AB654321');
  });
});

it('儲存失敗保留輸入並說明原因，取消後不送出也不留修改', async () => {
  const { update } = await open();
  update.mockImplementationOnce(() => HttpResponse.error());
  await edit('青嵐');
  fill('角色名稱', '青嵐二');
  await press('儲存');
  await screen.findByText('無法連線到伺服器，請確認網路後再試');
  expect(input('角色名稱').value).toBe('青嵐二');
  fireEvent.click(button('取消'));
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(button(/星野凜/));
  await edit('青嵐');
  expect(input('角色名稱').value).toBe('青嵐');
  expect(update).toHaveBeenCalledOnce();
});

it('還有其他啟用角色時直接停用，選單改為可啟用', async () => {
  const { update } = await open();
  await edit('青嵐');
  await press('停用角色');
  await screen.findByRole('button', { name: '啟用青嵐' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(update).toHaveBeenCalledExactlyOnceWith(aoi.id, { is_active: false }, uuid);
});

it('停用最後一個啟用角色前先說明後果，取消回到編輯並保留輸入', async () => {
  const { update } = await open({ items: [hoshino, shimo] });
  await edit('星野凜');
  fill('等級', '157');
  await press('停用角色');
  const confirm = within(screen.getByRole('dialog', { name: '停用星野凜？' }));
  confirm.getByText('這是最後一個啟用中的角色，停用後會離開所有私訊。');
  confirm.getByText('之後重新啟用，也無法和原本的對象繼續私訊。');
  fireEvent.click(button('取消'));
  screen.getByRole('dialog', { name: '編輯角色' });
  expect(input('等級').value).toBe('157');
  expect(update).not.toHaveBeenCalled();
  await press('停用角色');
  await press('停用角色');
  await waitFor(() => {
    expect(trigger().textContent).toBe('會員');
  });
  expect(rows()).toEqual([
    expect.stringMatching(/星野凜.*啟用$/),
    expect.stringMatching(/霜月.*啟用$/),
  ]);
  expect(update).toHaveBeenCalledExactlyOnceWith(hoshino.id, { is_active: false }, uuid);
});

it('刪除前先確認代碼會釋出，刪除後從選單移除', async () => {
  const { remove } = await open();
  await edit('青嵐');
  await press('刪除角色');
  const confirm = within(screen.getByRole('dialog', { name: '刪除青嵐？' }));
  confirm.getByText('刪除後無法復原，角色代碼 XY987654 也會開放給其他人使用。');
  expect(confirm.queryByText(/私訊/)).toBeNull();
  expect(remove).not.toHaveBeenCalled();
  remove.mockImplementationOnce(() => HttpResponse.error());
  await press('刪除角色');
  await screen.findByText('無法連線到伺服器，請確認網路後再試');
  await press('刪除角色');
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(rows()).toEqual([expect.stringMatching(/星野凜.*目前$/)]);
  expect(remove).toHaveBeenCalledTimes(2);
  expect(remove.mock.calls[1]).toEqual(remove.mock.calls[0]);
  expect(remove.mock.calls[0]?.[0]).toBe(aoi.id);
});

it('刪除的回應遺失但後端已完成時，關閉視窗後頂列與選單更新成實際結果', async () => {
  const { remove } = await open({ items: [hoshino] });
  const answer = remove.getMockImplementation();
  remove.mockImplementationOnce((id, key) => {
    void answer?.(id, key);
    return HttpResponse.error();
  });
  await edit('星野凜');
  await press('刪除角色');
  await press('刪除角色');
  await screen.findByText('無法連線到伺服器，請確認網路後再試');
  await press('關閉');
  fireEvent.click(await screen.findByRole('button', { name: '會員' }));
  await screen.findByText('尚未建立角色');
  expect(remove).toHaveBeenCalledOnce();
});

it('刪除最後一個啟用角色另外說明會離開私訊，刪除後回到尚未建立角色', async () => {
  await open({ items: [hoshino] });
  await edit('星野凜');
  await press('刪除角色');
  screen.getByText('這是最後一個啟用中的角色，刪除後會離開所有私訊。');
  await press('刪除角色');
  await screen.findByText('尚未建立角色');
  expect(trigger().textContent).toBe('會員');
  expect(button('建立角色')).toBeTruthy();
});

it('刪除最後一個角色後重新建立，角色清單不列出已刪除的角色', async () => {
  await open({ items: [hoshino] });
  await edit('星野凜');
  await press('刪除角色');
  await press('刪除角色');
  await screen.findByText('尚未建立角色');
  fireEvent.click(button('建立角色'));
  await screen.findByRole('option', { name: '英雄' });
  fill('角色名稱', '青嵐');
  fill('角色代碼', 'XY987654');
  fill('職業', '112');
  fill('等級', '178');
  await press('建立角色');
  const dialog = within(await screen.findByRole('dialog', { name: '角色清單' }));
  await dialog.findByText('青嵐');
  expect(dialog.getAllByRole('listitem')).toHaveLength(1);
});

it('沒有代碼的角色只能刪除，不能停用', async () => {
  await open({ items: [hoshino, amane] });
  const dialog = await edit('雨音');
  await dialog.findByRole('button', { name: '刪除角色' });
  expect(dialog.queryByRole('button', { name: '停用角色' })).toBeNull();
  await press('刪除角色');
  screen.getByText('刪除後無法復原。');
});

it('停用的角色可在編輯視窗啟用，結果顯示在選單', async () => {
  const { update } = await open({ items: [hoshino, shimo] });
  const dialog = await edit('霜月');
  await dialog.findByRole('button', { name: '啟用角色' });
  expect(dialog.queryByRole('button', { name: '停用角色' })).toBeNull();
  update.mockImplementationOnce(() => HttpResponse.error());
  await press('啟用角色');
  await screen.findByText('啟用失敗，請再試一次。');
  expect(screen.queryByRole('dialog')).toBeNull();
  await press('啟用霜月');
  await screen.findByRole('button', { name: '切換霜月' });
});

it('啟用的回應遺失但後端已完成時，改為可切換且不顯示失敗，停用後再啟用視為新的操作', async () => {
  const { update } = await open({ items: [hoshino, shimo] });
  const answer = update.getMockImplementation();
  update.mockImplementationOnce((id, body, key) => {
    void answer?.(id, body, key);
    return HttpResponse.error();
  });
  await press('啟用霜月');
  await screen.findByRole('button', { name: '切換霜月' });
  expect(screen.queryByRole('alert')).toBeNull();
  await edit('霜月');
  await press('停用角色');
  await press('啟用霜月');
  await screen.findByRole('button', { name: '切換霜月' });
  const [first, , again] = update.mock.calls;
  expect(again?.slice(0, 2)).toEqual([shimo.id, { is_active: true }]);
  // 沿用原鍵時，後端只會重放第一次的結果，不會再啟用。
  expect(again?.[2]).not.toBe(first?.[2]);
});

it('其他裝置已把它設為主角色時，停用被拒絕並說明要先切換', async () => {
  const { update, state } = await open();
  update.mockImplementationOnce(() => {
    state.items = [
      { ...hoshino, is_primary: false },
      { ...aoi, is_primary: true },
    ];
    return problem(409, 'IDENTITY_PRIMARY_CHARACTER_PROTECTED');
  });
  const dialog = await edit('青嵐');
  await press('停用角色');
  // 目前角色是另一個，只說「切換到其他角色」無法照做。
  await dialog.findByText('這是主角色。要停用或刪除，請先切換到這個角色，再切換到其他角色。');
  expect(dialog.queryByRole('button', { name: '停用角色' })).toBeNull();
  expect(dialog.queryByText('要停用或刪除這個角色，請先切換到其他角色。')).toBeNull();
});

it('其他裝置已把它設為主角色時，刪除被拒絕後留在確認視窗說明，取消後不自行跳回', async () => {
  const { remove, update, list, state } = await open();
  const reread = pendingResponse();
  remove.mockImplementationOnce(() => {
    state.items = [
      { ...hoshino, is_primary: false },
      { ...aoi, is_primary: true },
    ];
    list.mockImplementationOnce(() => reread.promise);
    return problem(409, 'IDENTITY_PRIMARY_CHARACTER_PROTECTED');
  });
  await edit('青嵐');
  await press('刪除角色');
  const confirm = within(screen.getByRole('dialog', { name: '刪除青嵐？' }));
  await press('刪除角色');
  // 清單重讀完成前先說明被拒絕的原因。
  await confirm.findByText('要停用或刪除這個角色，請先切換到其他角色。');
  reread.resolve(HttpResponse.json({ items: state.items, next_cursor: null }));
  const reason = '這是主角色。要停用或刪除，請先切換到這個角色，再切換到其他角色。';
  await confirm.findByText(reason);
  expect(confirm.queryByRole('alert')).toBeNull();
  expect(button('刪除角色').disabled).toBe(true);
  await press('取消');
  const dialog = within(screen.getByRole('dialog', { name: '編輯角色' }));
  dialog.getByText(reason);
  expect(dialog.queryByRole('button', { name: '刪除角色' })).toBeNull();
  // 儲存失敗後重讀清單，發現其他裝置又切換過，也停在編輯視窗。
  update.mockImplementationOnce(() => {
    state.items = [hoshino, aoi];
    return problem(409, 'IDENTITY_PLAYER_CODE_TAKEN');
  });
  await press('儲存');
  await dialog.findByRole('button', { name: '刪除角色' });
  screen.getByRole('dialog', { name: '編輯角色' });
});

/** 其他裝置啟用霜月並切換過去。後端只保護主角色，仍會接受停用或刪除這裡的目前角色。 */
const switchedElsewhere = [
  { ...hoshino, is_primary: false },
  { ...shimo, is_active: true, is_primary: true },
];

it.each(['停用角色', '刪除角色'])(
  '確認「%s」時清單更新，目前角色已不是最後一個啟用角色，就說明要先切換且不能送出',
  async (action) => {
    const { list, state, client } = await open({ items: [hoshino, shimo] });
    await edit('星野凜');
    await press(action);
    const confirm = within(await screen.findByRole('dialog', { name: /^(停用|刪除)星野凜？$/ }));
    confirm.getByText(/^這是最後一個啟用中的角色/);
    state.items = switchedElsewhere;
    await act(() => client.invalidateQueries({ queryKey: ['identity', 'characters'] }));
    await confirm.findByText('要停用或刪除這個角色，請先切換到其他角色。');
    expect(confirm.queryByText(/最後一個啟用中的角色|無法復原/)).toBeNull();
    expect(button(action).disabled).toBe(true);
    // 之後重讀失敗也不能重新開放送出。
    list.mockImplementationOnce(() => problem(400, 'REQUEST_VALIDATION_FAILED'));
    const reads = list.mock.calls.length;
    await act(() => client.invalidateQueries({ queryKey: ['identity', 'characters'] }));
    expect(list).toHaveBeenCalledTimes(reads + 1);
    confirm.getByText('要停用或刪除這個角色，請先切換到其他角色。');
    expect(button(action).disabled).toBe(true);
  },
);

it('確認停用時清單更新，已不是最後一個啟用角色且不受限制，就不再說明會離開私訊', async () => {
  const { state, client } = await open({ items: [hoshino, shimo], current: null });
  await edit('星野凜');
  await press('停用角色');
  const confirm = within(await screen.findByRole('dialog', { name: '停用星野凜？' }));
  confirm.getByText(/^這是最後一個啟用中的角色/);
  state.items = switchedElsewhere;
  await act(() => client.invalidateQueries({ queryKey: ['identity', 'characters'] }));
  await waitFor(() => {
    expect(confirm.queryByText(/最後一個啟用中的角色|繼續私訊/)).toBeNull();
  });
  expect(button('停用角色').disabled).toBe(false);
});

it('刪除送出後清單才更新，仍等待結果，沒收到結果時在原處提示', async () => {
  const { remove, state, client } = await open({ items: [hoshino, shimo] });
  const gate = pendingResponse();
  remove.mockImplementationOnce(() => gate.promise);
  await edit('星野凜');
  await press('刪除角色');
  await press('刪除角色');
  const confirm = within(screen.getByRole('dialog', { name: '刪除星野凜？' }));
  await confirm.findByRole('button', { name: '刪除中…' });
  state.items = switchedElsewhere;
  await act(() => client.invalidateQueries({ queryKey: ['identity', 'characters'] }));
  confirm.getByRole('button', { name: '刪除中…' });
  expect(confirm.queryByText('要停用或刪除這個角色，請先切換到其他角色。')).toBeNull();
  gate.resolve(HttpResponse.error());
  expect((await confirm.findByRole('alert')).textContent).toBe(
    '無法連線到伺服器，請確認網路後再試',
  );
  confirm.getByText('要停用或刪除這個角色，請先切換到其他角色。');
  expect(button('刪除角色').disabled).toBe(true);
});

it.each([
  ['停用角色', '停用中…'],
  ['儲存', '儲存中…'],
])('「%s」送出後清單才更新，編輯視窗維持原畫面，有結果才說明', async (action, sending) => {
  const { update, state, client } = await open();
  const gate = pendingResponse();
  update.mockImplementationOnce(() => gate.promise);
  const dialog = await edit('青嵐');
  await press(action);
  await dialog.findByRole('button', { name: sending });
  // 其他裝置切換到青嵐，這裡的目前角色不變。
  state.items = [
    { ...hoshino, is_primary: false },
    { ...aoi, is_primary: true },
  ];
  await act(() => client.invalidateQueries({ queryKey: ['identity', 'characters'] }));
  dialog.getByRole('button', { name: sending });
  dialog.getByRole('button', { name: '刪除角色' });
  expect(dialog.queryByText(/^這是主角色。/)).toBeNull();
  gate.resolve(HttpResponse.error());
  await dialog.findByText('無法連線到伺服器，請確認網路後再試');
  dialog.getByText(/^這是主角色。/);
  expect(dialog.queryByRole('button', { name: '刪除角色' })).toBeNull();
});

it('停用送出後在另一個分頁切換到同一個角色，仍顯示停用中，有結果才說明', async () => {
  const { change, update, client } = await open();
  const gate = pendingResponse();
  update.mockImplementationOnce(() => gate.promise);
  const dialog = await edit('青嵐');
  await press('停用角色');
  await dialog.findByRole('button', { name: '停用中…' });
  // 同一個瀏覽器的分頁共用登入狀態，這裡的目前角色也會換成青嵐。
  void change(aoi.id, null);
  await act(() => client.invalidateQueries({ queryKey: ['identity', 'me'] }));
  await act(() => client.invalidateQueries({ queryKey: ['identity', 'characters'] }));
  await screen.findByRole('button', { name: /青嵐.*XY987654/, hidden: true });
  dialog.getByRole('button', { name: '停用中…' });
  expect(dialog.queryByText(/請先切換/)).toBeNull();
  gate.resolve(HttpResponse.error());
  await dialog.findByText('無法連線到伺服器，請確認網路後再試');
  dialog.getByText('要停用或刪除這個角色，請先切換到其他角色。');
  expect(dialog.queryByRole('button', { name: '停用角色' })).toBeNull();
});

it('角色清單還沒載入就儲存，等待結果期間仍顯示載入中，有結果才更新', async () => {
  const { list, update, state } = serveMember();
  const loading = pendingResponse();
  const gate = pendingResponse();
  list.mockImplementationOnce(() => loading.promise);
  update.mockImplementationOnce(() => gate.promise);
  const client = await openMenu();
  const dialog = await edit('星野凜');
  dialog.getByText('正在載入角色…');
  await press('儲存');
  await dialog.findByRole('button', { name: '儲存中…' });
  loading.resolve(HttpResponse.json({ items: state.items, next_cursor: null }));
  await waitFor(() => {
    expect(client.isFetching({ queryKey: ['identity', 'characters'] })).toBe(0);
  });
  dialog.getByText('正在載入角色…');
  gate.resolve(HttpResponse.error());
  await dialog.findByText('無法連線到伺服器，請確認網路後再試');
  dialog.getByText('要停用或刪除這個角色，請先切換到其他角色。');
  expect(dialog.queryByText('正在載入角色…')).toBeNull();
});

it('停用沒收到結果，清單更新後仍保留連線失敗的提示', async () => {
  const { update, state, client } = await open();
  update.mockImplementationOnce(() => HttpResponse.error());
  const dialog = await edit('青嵐');
  await press('停用角色');
  await dialog.findByText('無法連線到伺服器，請確認網路後再試');
  state.items = [
    { ...hoshino, is_primary: false },
    { ...aoi, is_primary: true },
  ];
  await act(() => client.invalidateQueries({ queryKey: ['identity', 'characters'] }));
  await dialog.findByText(/^這是主角色。/);
  dialog.getByText('無法連線到伺服器，請確認網路後再試');
});

it('送出期間不能關閉視窗或改做其他操作', async () => {
  const { update } = await open();
  const gate = pendingResponse();
  update.mockImplementationOnce(() => gate.promise);
  await edit('青嵐');
  await press('儲存');
  await screen.findByRole('button', { name: '儲存中…' });
  for (const name of ['儲存中…', '取消', '關閉', '停用角色', '刪除角色'])
    expect(button(name).disabled).toBe(true);
  gate.resolve(HttpResponse.json({ ...aoi, level: 200 }));
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
