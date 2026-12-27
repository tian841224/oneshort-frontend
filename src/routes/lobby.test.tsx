import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { base, guest, pendingResponse, problem } from '../features/identity/fixtures';
import { jobs, room, vacancy } from '../features/party/fixtures';
import { FakeSocket } from '../mocks/fake-socket';
import { server } from '../mocks/server';
import { routeTree } from '../routeTree.gen';
import { createQueryClient } from '../shared/api';

type Room = ReturnType<typeof room>;

const zakum = room(1, '炎魔速刷，缺一主教', { requires_approval: true }, [vacancy(6, [232], 120)]);
const mushroom = room(
  2,
  '菇菇練等，歡迎新手',
  { type: 'TRAINING', target_name: '大菇菇', channel: '16' },
  [vacancy(4), vacancy(5), vacancy(6)],
);

beforeEach(() => {
  // jsdom 沒有排版。給定捲動容器的高度，虛擬捲動才會算出可見的房間。
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800);
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  server.use(
    http.get(base + '/me', () => problem(401, 'ACCESS_SESSION_REQUIRED')),
    http.get(base + '/catalog/job-classes', () =>
      HttpResponse.json({ items: jobs, next_cursor: null }),
    ),
    http.get(base + '/catalog/raid-targets', () =>
      HttpResponse.json({
        items: [
          { id: 'a', kind: 'BOSS', name: '殘暴炎魔', sort_order: 1 },
          { id: 'b', kind: 'GROUP', name: '月妙組隊任務', sort_order: 2 },
        ],
        next_cursor: null,
      }),
    ),
    http.get(base + '/catalog/maps', () =>
      HttpResponse.json({
        items: [{ id: 1001, code: '01001', name: '大菇菇', region: '楓之島' }],
        next_cursor: null,
      }),
    ),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  setWidth(1024);
});

function setWidth(width: number) {
  act(() => {
    window.innerWidth = width;
    window.dispatchEvent(new Event('resize'));
  });
}

/** 回傳每次讀取列表的查詢條件。 */
function serve(respond: (query: URLSearchParams) => Room[] | Response) {
  const reads: string[] = [];
  server.use(
    http.get(base + '/parties', ({ request }) => {
      const query = new URL(request.url).searchParams;
      query.delete('limit');
      reads.push(decodeURIComponent(query.toString()));
      const result = respond(query);
      return Array.isArray(result)
        ? HttpResponse.json({ items: result, next_cursor: null })
        : result;
    }),
  );
  return reads;
}

async function open(path = '/') {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await router.load();
  const view = render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, ...view };
}

function card(title: string) {
  return screen.findByRole('button', { name: new RegExp(title) });
}

function button(name: string) {
  return screen.getByRole('button', { name });
}

function advance(ms: number) {
  return act(() => vi.advanceTimersByTimeAsync(ms));
}

describe('房間列表', () => {
  it('顯示目標、時間、加入方式與人數，不顯示缺額，只有後端提供頻道時才顯示頻道', async () => {
    const both = room(3, '龍王首推', { requires_approval: true, target_name: '闇黑龍王' }, [
      vacancy(5, [232], 140),
      vacancy(6, [112, 312], 130),
    ]);
    const locked = room(4, '天空組隊', { type: 'GROUP', requires_password: true });
    const full = room(5, '雪地長練團', { status: 'ACTIVE', type: 'TRAINING' }, []);
    const closed = room(6, '自己人', { status: 'ACTIVE', member_count: 3 }, []);
    serve(() => [zakum, mushroom, both, locked, full, closed]);
    await open();

    const first = await card('炎魔速刷');
    expect(first.textContent).toContain('殘暴炎魔');
    expect(first.textContent).toContain('即時');
    expect(first.textContent).toContain('需審核');
    expect(first.textContent).toContain('5 / 6');
    expect(first.textContent).not.toContain('頻');
    const second = (await card('菇菇練等')).textContent;
    expect(second).toContain('16 頻');
    expect(second).toContain('開放');
    expect((await card('龍王首推')).textContent).toContain('闇黑龍王');
    // 空位的條件只在預覽逐席列出。
    for (const { textContent } of screen.getAllByRole('listitem')) {
      expect(textContent).not.toMatch(/Lv|不限|空位|主教 1/);
    }
    expect((await card('天空組隊')).textContent).toContain('需密碼');
    const filled = (await card('雪地長練團')).textContent;
    expect(filled).toContain('已滿');
    expect(filled).toContain('6 / 6');
    const reserved = (await card('自己人')).textContent;
    expect(reserved).toContain('3 / 6');
    expect(reserved).not.toContain('已滿');
  });

  it('預約房間顯示臺灣時間', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T08:00:00Z') });
    serve(() => [
      room(1, '晚上打王', { timing: 'SCHEDULED', scheduled_at: '2026-12-24T13:30:00Z' }),
    ]);
    await open();
    const text = (await card('晚上打王')).textContent;
    expect(text).toContain('今天 21:30');
    expect(text).not.toContain('即時');
  });

  it('沒有房間時顯示空狀態', async () => {
    await open();
    expect(await screen.findByText('目前沒有房間')).toBeTruthy();
    expect(screen.getByRole('heading', { name: '所有房間' })).toBeTruthy();
  });

  it('連線失敗時說明原因，重新載入後恢復', async () => {
    let healthy = false;
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serve(() => (healthy ? [zakum] : HttpResponse.error()));
    await open();
    await advance(10_000);
    expect(await screen.findByRole('heading', { name: '暫時無法連線' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe('無法取得最新房間。');
    healthy = true;
    fireEvent.click(button('重新載入'));
    expect(await card('炎魔速刷')).toBeTruthy();
    expect(screen.getByRole('heading', { name: '所有房間' })).toBeTruthy();
  });

  it('離線時說明原因並停用重新載入，恢復連線後自動載入', async () => {
    const state = Object.getOwnPropertyDescriptor(navigator, 'onLine');
    try {
      Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
      serve(() => [zakum]);
      await open();
      act(() => {
        window.dispatchEvent(new Event('offline'));
      });
      expect((await screen.findByRole('alert')).textContent).toBe('無法取得最新房間。');
      expect(screen.getByRole<HTMLButtonElement>('button', { name: '重新載入' }).disabled).toBe(
        true,
      );
      Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
      act(() => {
        window.dispatchEvent(new Event('online'));
      });
      expect(await card('炎魔速刷')).toBeTruthy();
    } finally {
      if (state) Object.defineProperty(navigator, 'onLine', state);
      else Reflect.deleteProperty(navigator, 'onLine');
    }
  });

  it('被限流時倒數結束才能重新載入，期間不自動重讀', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const reads = serve(() => {
      const limited = problem(429, 'REQUEST_RATE_LIMITED');
      limited.headers.set('Retry-After', '20');
      return limited;
    });
    await open();
    expect((await screen.findByRole('alert')).textContent).toBe('操作太頻繁，請稍後再試');
    const retry = screen.getByRole<HTMLButtonElement>('button', { name: /秒後可重試/ });
    expect(retry.disabled).toBe(true);
    act(() => {
      FakeSocket.last.accept();
      FakeSocket.last.emit('parties.changed', {}, 'parties:public');
    });
    await advance(5000);
    expect(reads).toHaveLength(1);
    serve(() => [zakum]);
    await advance(16_000);
    fireEvent.click(button('重新載入'));
    expect(await card('炎魔速刷')).toBeTruthy();
  });

  it('後端新增前端還不認得的房間類型時，仍能顯示列表與預覽', async () => {
    serve(() => [room(1, '新活動', { type: 'EVENT' as string as Room['type'] }), mushroom]);
    await open();
    fireEvent.focus(await card('新活動'));
    expect(await screen.findByRole('region', { name: '隊伍詳情' })).toBeTruthy();
    expect(await card('菇菇練等')).toBeTruthy();
  });

  it('沒有符合的房間時更新被限流，說明原因並倒數，之後可以重新載入', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let limited = false;
    serve(() => {
      if (!limited) return [];
      const response = problem(429, 'REQUEST_RATE_LIMITED');
      response.headers.set('Retry-After', '20');
      return response;
    });
    await open('/?level=156');
    await screen.findByRole('heading', { name: '沒有符合的房間' });
    limited = true;
    act(() => {
      FakeSocket.last.accept();
      FakeSocket.last.emit('parties.changed', {}, 'parties:public');
    });
    expect((await screen.findByRole('alert')).textContent).toBe('操作太頻繁，請稍後再試');
    expect(screen.queryByRole('heading', { name: '沒有符合的房間' })).toBeNull();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: /秒後可重試/ }).disabled).toBe(
      true,
    );
    limited = false;
    await advance(21_000);
    fireEvent.click(button('重新載入'));
    expect(await screen.findByRole('heading', { name: '沒有符合的房間' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('更新失敗時保留已有的房間並提示，可以重新載入', async () => {
    let status = 200;
    serve(() => (status === 200 ? [zakum] : problem(status, 'REQUEST_VALIDATION_FAILED')));
    await open();
    await card('炎魔速刷');
    status = 400;
    act(() => {
      FakeSocket.last.accept();
      FakeSocket.last.emit('parties.changed', {}, 'parties:public');
    });
    expect((await screen.findByRole('alert')).textContent).toContain('無法取得最新房間。');
    expect(await card('炎魔速刷')).toBeTruthy();
    status = 200;
    fireEvent.click(button('重新載入'));
    await waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull();
    });
  });

  it('接近底部時以游標讀取下一頁，失敗後不自動重送，按下才重試', async () => {
    let failing = true;
    const cursors: (string | null)[] = [];
    server.use(
      http.get(base + '/parties', ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor');
        cursors.push(cursor);
        if (!cursor) return HttpResponse.json({ items: [zakum], next_cursor: 'a+b=/' });
        if (failing) return problem(400, 'REQUEST_VALIDATION_FAILED');
        return HttpResponse.json({ items: [mushroom], next_cursor: null });
      }),
    );
    await open();
    expect((await screen.findByRole('alert')).textContent).toBe('無法載入更多房間。');
    expect(await card('炎魔速刷')).toBeTruthy();
    expect(cursors).toEqual([null, 'a+b=/']);
    failing = false;
    fireEvent.click(button('重新載入'));
    expect(await card('菇菇練等')).toBeTruthy();
    expect(cursors).toEqual([null, 'a+b=/', 'a+b=/']);
  });

  it('下一頁讀取失敗後，列表重讀期間維持原本的說明，重讀成功後再試一次', async () => {
    let failing = true;
    const gate = pendingResponse();
    const cursors: (string | null)[] = [];
    server.use(
      http.get(base + '/parties', ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor');
        cursors.push(cursor);
        if (!cursor) {
          if (cursors.length > 1) return gate.promise;
          return HttpResponse.json({ items: [zakum], next_cursor: 'next' });
        }
        if (failing) return problem(400, 'REQUEST_VALIDATION_FAILED');
        return HttpResponse.json({ items: [mushroom], next_cursor: null });
      }),
    );
    await open();
    await screen.findByText('無法載入更多房間。');
    failing = false;
    act(() => {
      FakeSocket.last.accept();
      FakeSocket.last.emit('parties.changed', {}, 'parties:public');
    });
    await waitFor(() => {
      expect(cursors).toEqual([null, 'next', null]);
    });
    expect(screen.getAllByRole('alert').map(({ textContent }) => textContent)).toEqual([
      '無法載入更多房間。',
    ]);
    gate.resolve(HttpResponse.json({ items: [zakum], next_cursor: 'next' }));
    expect(await card('菇菇練等')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(cursors).toEqual([null, 'next', null, 'next']);
  });

  it('下一頁讀取失敗後，列表重讀也失敗時改為說明列表的失敗', async () => {
    let status = 200;
    server.use(
      http.get(base + '/parties', ({ request }) => {
        if (new URL(request.url).searchParams.has('cursor') || status !== 200) {
          return problem(400, 'REQUEST_VALIDATION_FAILED');
        }
        return HttpResponse.json({ items: [zakum], next_cursor: 'next' });
      }),
    );
    await open();
    await screen.findByText('無法載入更多房間。');
    status = 400;
    act(() => {
      FakeSocket.last.accept();
      FakeSocket.last.emit('parties.changed', {}, 'parties:public');
    });
    expect(await screen.findByText('無法取得最新房間。')).toBeTruthy();
    expect(screen.queryByText('無法載入更多房間。')).toBeNull();
    expect(await card('炎魔速刷')).toBeTruthy();
  });

  it('房間很多時只渲染看得到的部分', async () => {
    serve(() => Array.from({ length: 80 }, (_, index) => room(index, `房間${String(index)}號`)));
    await open();
    await card('房間0號');
    expect(screen.getAllByRole('listitem').length).toBeLessThan(20);
  });
});

describe('即時更新', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  function change(place = 'parties:public') {
    act(() => {
      FakeSocket.last.emit('parties.changed', { party_id: zakum.id, revision: 2 }, place);
    });
  }

  it('列表讀完後才訂閱成功時補讀一次', async () => {
    let rooms = [zakum];
    const reads = serve(() => rooms);
    await open();
    await card('炎魔速刷');
    rooms = [zakum, mushroom];
    act(() => {
      FakeSocket.last.accept();
    });
    await advance(3000);
    expect(reads).toHaveLength(1);
    act(() => {
      FakeSocket.last.receive({ op: 'ack', ref: FakeSocket.last.sent[0]?.ref });
    });
    expect(await card('菇菇練等')).toBeTruthy();
    await advance(5000);
    expect(reads).toHaveLength(2);
  });

  it('訂閱公開房間，連續變動時立即重讀一次，之後最多每 2 秒一次', async () => {
    const reads = serve(() => [zakum]);
    await open();
    await card('炎魔速刷');
    act(() => {
      FakeSocket.last.accept();
    });
    expect(FakeSocket.last.partyRooms).toEqual(['parties:public']);
    change();
    await advance(100);
    expect(reads).toHaveLength(2);
    for (let count = 0; count < 15; count++) {
      change();
      await advance(100);
    }
    expect(reads).toHaveLength(2);
    await advance(500);
    expect(reads).toHaveLength(3);
    await advance(10_000);
    expect(reads).toHaveLength(3);
  });

  it('讀取時間超過 2 秒時不取消重來，讀完後補讀期間的變動', async () => {
    const pending: (() => void)[] = [];
    const aborted = vi.fn();
    let slow = false;
    server.use(
      http.get(base + '/parties', async ({ request }) => {
        if (slow) {
          request.signal.addEventListener('abort', aborted);
          await new Promise<void>((resolve) => pending.push(resolve));
        }
        return HttpResponse.json({ items: [zakum], next_cursor: null });
      }),
    );
    await open();
    await card('炎魔速刷');
    act(() => {
      FakeSocket.last.accept();
    });
    slow = true;
    change();
    await advance(1000);
    change();
    await advance(5000);
    expect(pending).toHaveLength(1);
    expect(aborted).not.toHaveBeenCalled();
    pending[0]?.();
    await advance(2100);
    expect(pending).toHaveLength(2);
  });

  it('其他房間的事件不重讀，分頁在背景時也不重讀', async () => {
    const reads = serve(() => [zakum]);
    await open();
    await card('炎魔速刷');
    act(() => {
      FakeSocket.last.accept();
    });
    change('guild:1');
    await advance(3000);
    expect(reads).toHaveLength(1);
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    change();
    await advance(3000);
    expect(reads).toHaveLength(1);
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    await advance(100);
    expect(reads).toHaveLength(2);
  });
});

describe('篩選', () => {
  function dialog() {
    return within(screen.getByRole('dialog', { name: '篩選房間' }));
  }

  function fill(label: string, value: string) {
    fireEvent.change(dialog().getByLabelText(label), { target: { value } });
  }

  function value(label: string) {
    return dialog().getByLabelText<HTMLInputElement>(label).value;
  }

  it('切換房間類型時重讀，並標示目前的類型', async () => {
    const reads = serve((query) => (query.get('type') === 'TRAINING' ? [mushroom] : [zakum]));
    await open();
    await card('炎魔速刷');
    fireEvent.click(button('練功'));
    expect(await card('菇菇練等')).toBeTruthy();
    expect(button('練功').getAttribute('aria-pressed')).toBe('true');
    expect(button('全部').getAttribute('aria-pressed')).toBe('false');
    expect(reads).toEqual(['', 'type=TRAINING']);
  });

  it('套用後以條件讀取並顯示標籤，條件留在網址，清除後恢復全部', async () => {
    const reads = serve(() => [zakum]);
    const { router } = await open();
    await card('炎魔速刷');
    fireEvent.click(button('篩選'));
    fill('房間類型', 'BOSS');
    fill('挑戰目標', ' 殘暴炎魔 ');
    fill('職業', '232');
    fill('等級', '156');
    fireEvent.click(dialog().getByLabelText('只顯示現在出發的隊伍'));
    fireEvent.click(dialog().getByLabelText('只顯示招募中的房間'));
    fireEvent.click(dialog().getByRole('button', { name: '套用篩選' }));
    const labels = await screen.findByRole('list', { name: '篩選條件' });
    expect(
      within(labels)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['殘暴炎魔', '主教', 'Lv. 156', '即時']);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(router.state.location.search).toEqual({
      type: 'BOSS',
      target: '殘暴炎魔',
      job_class_id: 232,
      level: 156,
      time_scope: 'now',
      status: 'RECRUITING',
    });
    await waitFor(() => {
      expect([...new URLSearchParams(reads.at(-1))].sort()).toEqual([
        ['job_class_id', '232'],
        ['level', '156'],
        ['status', 'RECRUITING'],
        ['target', '殘暴炎魔'],
        ['time_scope', 'now'],
        ['type', 'BOSS'],
      ]);
    });
    fireEvent.click(await screen.findByRole('button', { name: '清除' }));
    expect(await screen.findByRole('button', { name: '全部' })).toBeTruthy();
    expect(router.state.location.search).toEqual({});
  });

  it('只篩選招募中時也顯示標籤', async () => {
    serve(() => [zakum]);
    await open('/?type=BOSS&status=RECRUITING');
    const labels = await screen.findByRole('list', { name: '篩選條件' });
    expect(
      within(labels)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['BOSS', '招募中']);
  });

  it('重新整理後沿用網址的條件，忽略無效值與不認得的參數', async () => {
    const reads = serve(() => [zakum]);
    await open('/?level=201&job_class_id=232&mine=true&guild_id=1');
    await card('炎魔速刷');
    expect(reads).toEqual(['job_class_id=232']);
  });

  it('等級超出範圍時說明原因且不能套用，其他欄位保留', async () => {
    const reads = serve(() => [zakum]);
    await open();
    await card('炎魔速刷');
    fireEvent.click(button('篩選'));
    fill('挑戰目標', '拉圖斯');
    fill('等級', '201');
    expect((await dialog().findByRole('alert')).textContent).toBe('等級請輸入 1 到 200 的整數。');
    const apply = dialog().getByRole<HTMLButtonElement>('button', { name: '套用篩選' });
    expect(apply.disabled).toBe(true);
    expect(value('挑戰目標')).toBe('拉圖斯');
    fill('等級', '200');
    await waitFor(() => {
      expect(apply.disabled).toBe(false);
    });
    fill('挑戰目標', '魔'.repeat(65));
    expect((await dialog().findByRole('alert')).textContent).toBe(
      '挑戰目標格式不正確，最多 64 個字。',
    );
    expect(apply.disabled).toBe(true);
    fireEvent.click(dialog().getByRole('button', { name: '取消' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(reads).toEqual(['']);
  });

  it('還沒套用條件時預填目前角色的職業與等級', async () => {
    server.use(
      http.get(base + '/me', () =>
        HttpResponse.json({
          ...guest,
          character: { ...guest.character, job_class_id: 232, level: 156 },
        }),
      ),
    );
    serve(() => [zakum]);
    await open('/?type=BOSS');
    await card('炎魔速刷');
    await screen.findByText('雨音');
    fireEvent.click(button('篩選'));
    expect(value('房間類型')).toBe('BOSS');
    expect(value('職業')).toBe('232');
    expect(value('等級')).toBe('156');
    expect(dialog().getByLabelText<HTMLInputElement>('只顯示招募中的房間').checked).toBe(false);
  });

  it('已套用其他條件時不預填角色的職業與等級', async () => {
    server.use(http.get(base + '/me', () => HttpResponse.json(guest)));
    serve(() => [zakum]);
    await open('/?target=' + encodeURIComponent('拉圖斯'));
    await card('炎魔速刷');
    await screen.findByText('雨音');
    fireEvent.click(button('篩選'));
    expect(value('挑戰目標')).toBe('拉圖斯');
    expect(value('職業')).toBe('');
    expect(value('等級')).toBe('');
  });

  it('未登入且沒有條件時，所有欄位留空', async () => {
    serve(() => [zakum]);
    await open();
    await card('炎魔速刷');
    fireEvent.click(button('篩選'));
    for (const label of ['房間類型', '挑戰目標', '職業', '等級']) expect(value(label)).toBe('');
  });

  it('練功改為全部時保留地圖目標，再改成 BOSS 才清除', async () => {
    serve(() => [zakum]);
    await open('/?type=TRAINING&target=' + encodeURIComponent('大菇菇'));
    await card('炎魔速刷');
    fireEvent.click(button('篩選'));
    await waitFor(() => {
      expect(document.querySelector('datalist option')?.getAttribute('value')).toBe('大菇菇');
    });
    fill('房間類型', '');
    expect(value('挑戰目標')).toBe('大菇菇');
    fill('房間類型', 'BOSS');
    expect(value('挑戰目標')).toBe('');
  });

  it('依房間類型提供目標建議，換類型時清掉不屬於它的目標', async () => {
    serve(() => [zakum]);
    await open();
    await card('炎魔速刷');
    fireEvent.click(button('篩選'));
    const target = dialog().getByLabelText<HTMLInputElement>('挑戰目標');
    function options() {
      const list = document.getElementById(target.getAttribute('list') ?? '');
      return Array.from(list?.querySelectorAll('option') ?? []).map((option) => option.value);
    }
    await waitFor(() => {
      expect(options()).toEqual(['殘暴炎魔', '月妙組隊任務']);
    });
    fill('房間類型', 'BOSS');
    expect(options()).toEqual(['殘暴炎魔']);
    fill('挑戰目標', '殘暴炎魔');
    fill('房間類型', 'TRAINING');
    await waitFor(() => {
      expect(options()).toEqual(['大菇菇']);
    });
    expect(target.value).toBe('');
    fill('挑戰目標', '自訂目標');
    fill('房間類型', 'GROUP');
    expect(target.value).toBe('自訂目標');
  });

  it('職業讀取失敗時可以重試，其他條件仍能套用', async () => {
    server.use(
      http.get(base + '/catalog/job-classes', () => problem(400, 'REQUEST_VALIDATION_FAILED')),
    );
    serve(() => [zakum]);
    await open();
    fireEvent.focus(await card('炎魔速刷'));
    expect(screen.getByRole('region', { name: '隊伍詳情' }).textContent).toContain(
      '指定職業 Lv.120+',
    );
    fireEvent.click(button('篩選'));
    expect(await dialog().findByRole('alert')).toBeTruthy();
    expect(dialog().getByLabelText<HTMLSelectElement>('職業').disabled).toBe(true);
    fill('等級', '156');
    server.use(
      http.get(base + '/catalog/job-classes', () =>
        HttpResponse.json({ items: jobs, next_cursor: null }),
      ),
    );
    fireEvent.click(dialog().getByRole('button', { name: '重新載入' }));
    expect(await dialog().findByRole('option', { name: '主教' })).toBeTruthy();
    expect(value('等級')).toBe('156');
  });

  it('職業讀取前開啟篩選，讀到後沿用已套用的職業', async () => {
    const gate = pendingResponse();
    server.use(http.get(base + '/catalog/job-classes', () => gate.promise));
    const reads = serve(() => [zakum]);
    await open('/?job_class_id=232');
    await card('炎魔速刷');
    fireEvent.click(button('篩選'));
    expect(dialog().getByText('載入中…')).toBeTruthy();
    fill('等級', '156');
    fireEvent.click(dialog().getByRole('button', { name: '套用篩選' }));
    await waitFor(() => {
      expect(reads.at(-1)).toBe('job_class_id=232&level=156');
    });
    fireEvent.click(await screen.findByRole('button', { name: '篩選' }));
    gate.resolve(HttpResponse.json({ items: jobs, next_cursor: null }));
    expect(await dialog().findByRole('option', { name: '主教' })).toBeTruthy();
    expect(value('職業')).toBe('232');
  });

  it('沒有符合的房間時，可以調整或清除條件', async () => {
    serve((query) => (query.has('level') ? [] : [zakum]));
    await open('/?job_class_id=232&level=156&time_scope=now');
    expect(await screen.findByRole('heading', { name: '沒有符合的房間' })).toBeTruthy();
    expect(await screen.findByText('主教 · Lv. 156 · 即時')).toBeTruthy();
    expect(screen.getByText('目前沒有同時符合條件的空位。')).toBeTruthy();
    fireEvent.click(button('調整篩選'));
    expect(value('等級')).toBe('156');
    expect(value('職業')).toBe('232');
    fireEvent.click(dialog().getByRole('button', { name: '取消' }));
    fireEvent.click(button('清除條件'));
    expect(await card('炎魔速刷')).toBeTruthy();
  });
});

describe('預覽', () => {
  function panel() {
    return screen.getByRole('complementary');
  }

  function preview() {
    return screen.queryByRole('region', { name: '隊伍詳情' });
  }

  it('桌機移到房間卡時，右欄顯示成員與每個空位的條件，移開後恢復聊天', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serve(() => [zakum, mushroom]);
    await open();
    await within(panel()).findByRole('heading', { name: '大廳聊天' });
    const first = await card('炎魔速刷');
    fireEvent.pointerEnter(first, { pointerType: 'mouse' });
    const text = preview()?.textContent;
    expect(text).toContain('即時出發 · 需審核');
    expect(text).toContain('空位主教 Lv.120+');
    expect(text).not.toMatch(/還缺|位置要求/);
    expect(text).toContain('5 / 6');
    expect(text).toContain('狐狸拿鐵隊長Lv. 161 英雄');
    expect(within(panel()).queryByRole('heading', { name: '大廳聊天' })).toBeNull();

    fireEvent.pointerLeave(first, { pointerType: 'mouse' });
    fireEvent.pointerEnter(await card('菇菇練等'), { pointerType: 'mouse' });
    await advance(1000);
    expect(preview()?.textContent).toContain('開放 · 16 頻');
    expect(preview()?.textContent.match(/空位職業與等級不限/g)).toHaveLength(3);

    fireEvent.pointerLeave(await card('菇菇練等'), { pointerType: 'mouse' });
    await advance(1000);
    expect(preview()).toBeNull();
    expect(within(panel()).getByRole('heading', { name: '大廳聊天' })).toBeTruthy();
  });

  it('移到右欄時預覽不消失，可以按收起', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serve(() => [zakum]);
    await open();
    const first = await card('炎魔速刷');
    fireEvent.pointerEnter(first, { pointerType: 'mouse' });
    fireEvent.pointerLeave(first, { pointerType: 'mouse' });
    const region = preview();
    if (!region) throw new Error('沒有顯示預覽');
    fireEvent.pointerEnter(region, { pointerType: 'mouse' });
    await advance(1000);
    fireEvent.click(within(region).getByRole('button', { name: '收起預覽' }));
    expect(preview()).toBeNull();
  });

  it('點過房間卡後，在右欄點預覽的文字不會收起', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serve(() => [zakum]);
    await open();
    const first = await card('炎魔速刷');
    fireEvent.pointerEnter(first, { pointerType: 'mouse' });
    act(() => {
      first.focus();
    });
    fireEvent.pointerLeave(first, { pointerType: 'mouse' });
    const region = preview();
    if (!region) throw new Error('沒有顯示預覽');
    fireEvent.pointerEnter(region, { pointerType: 'mouse' });
    // 瀏覽器點文字時，焦點移到最近一個可以聚焦的上層元素。
    const target = within(region).getByText('狐狸拿鐵').closest<HTMLElement>('[tabindex]');
    act(() => target?.focus());
    expect(document.activeElement).not.toBe(first);
    await advance(1000);
    expect(preview()).toBeTruthy();
    fireEvent.pointerLeave(region, { pointerType: 'mouse' });
    await advance(1000);
    expect(preview()).toBeNull();
  });

  it('鍵盤聚焦時顯示預覽，按 Esc 收起', async () => {
    serve(() => [zakum]);
    await open();
    fireEvent.focus(await card('炎魔速刷'));
    expect(preview()).toBeTruthy();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(preview()).toBeNull();
  });

  it('已滿員的房間不列出空位', async () => {
    serve(() => [room(5, '雪地長練團', { status: 'ACTIVE', channel: '8' }, [])]);
    await open();
    fireEvent.focus(await card('雪地長練團'));
    expect(preview()?.textContent).toContain('即時出發 · 已滿員 · 8 頻');
    expect(preview()?.textContent).toContain('6 / 6');
    expect(preview()?.textContent).not.toContain('空位');
  });

  it('預覽中的房間從列表消失時自動收起，重新出現也不再打開', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let rooms = [zakum, mushroom];
    serve(() => rooms);
    await open();
    act(() => {
      FakeSocket.last.accept();
    });
    fireEvent.pointerEnter(await card('炎魔速刷'), { pointerType: 'mouse' });
    expect(preview()).toBeTruthy();
    for (const next of [[mushroom], [zakum, mushroom]]) {
      rooms = next;
      act(() => {
        FakeSocket.last.emit('parties.changed', {}, 'parties:public');
      });
      await advance(2500);
      expect(preview()).toBeNull();
    }
    expect(await card('炎魔速刷')).toBeTruthy();
  });

  it('手機點選房間後開啟預覽，返回後保留篩選', async () => {
    setWidth(390);
    const reads = serve(() => [zakum]);
    const { router } = await open('/?type=BOSS');
    const first = await card('炎魔速刷');
    fireEvent.pointerEnter(first, { pointerType: 'touch' });
    expect(preview()).toBeNull();
    first.focus();
    fireEvent.click(first);
    expect(await screen.findByRole('region', { name: '隊伍詳情' })).toBeTruthy();
    expect(document.activeElement?.textContent).toBe('隊伍詳情');
    expect(screen.getByRole('main', { hidden: true }).hasAttribute('inert')).toBe(true);
    expect(router.state.location.search).toEqual({ type: 'BOSS' });
    fireEvent.click(button('回到大廳'));
    await waitFor(() => {
      expect(preview()).toBeNull();
    });
    expect(screen.getByRole('main').hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(first);
    expect(button('BOSS').getAttribute('aria-pressed')).toBe('true');
    expect(reads).toEqual(['type=BOSS']);
  });

  it('手機預覽中的房間從列表消失時回到列表，重新出現也不再打開', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setWidth(390);
    let rooms = [zakum, mushroom];
    serve(() => rooms);
    await open('/?type=BOSS');
    act(() => {
      FakeSocket.last.accept();
    });
    fireEvent.click(await card('炎魔速刷'));
    await screen.findByRole('region', { name: '隊伍詳情' });
    for (const next of [[mushroom], [zakum, mushroom]]) {
      rooms = next;
      act(() => {
        FakeSocket.last.emit('parties.changed', {}, 'parties:public');
      });
      await advance(2500);
      expect(preview()).toBeNull();
      expect(screen.getByRole('main').hasAttribute('inert')).toBe(false);
      expect(button('BOSS').getAttribute('aria-pressed')).toBe('true');
    }
    expect(await card('炎魔速刷')).toBeTruthy();
  });

  it('手機可以用瀏覽器返回關閉預覽，切到聊天時先顯示聊天，再按房間回到列表', async () => {
    setWidth(390);
    serve(() => [zakum]);
    const { router } = await open();
    fireEvent.click(await card('炎魔速刷'));
    await screen.findByRole('region', { name: '隊伍詳情' });
    act(() => {
      router.history.back();
    });
    await waitFor(() => {
      expect(preview()).toBeNull();
    });
    fireEvent.click(await card('炎魔速刷'));
    await screen.findByRole('region', { name: '隊伍詳情' });
    fireEvent.click(button('聊天'));
    expect(preview()).toBeNull();
    expect(await within(panel()).findByRole('heading', { name: '大廳聊天' })).toBeTruthy();
    fireEvent.click(button('房間'));
    await waitFor(() => {
      expect(preview()).toBeNull();
      expect(screen.getByRole('main').hasAttribute('inert')).toBe(false);
    });
  });
});
