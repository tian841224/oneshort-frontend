---
description: party 模組的定位、契約範圍、共用狀態與技術限制；實作大廳、建房、席位、申請審核、房內操作或個人行事曆前先讀（業務規則見 docs/flows/party-*.md、personal-calendar.md）
covers:
  - src/features/party/
doc_type: module
---

# `features/party` — 隊伍與個人行事曆

## Responsibility

- 負責：大廳房間列表與篩選、房間卡預覽、跨房快速加入、建立與編輯房間、空位條件、招募開關、密碼驗證、看房／進房／離房、申請與審核、成員管理、閒置確認、隱藏與關團、我的隊伍／申請／參與歷史、個人行事曆。
- 不負責：聊天收發與私訊面板（由 `messaging` 的公開元件提供）。
- 業務規則：[party-join](../flows/party-join.md)、[party-room](../flows/party-room.md)、[personal-calendar](../flows/personal-calendar.md)。

## Entrypoints

| 類型 | 項目 | 備註 |
|---|---|---|
| 路由 | `/`、`/parties/$partyId`、`/me/applications`、`/me/parties`、`/calendar` | `/me/parties?view=history` 是參與紀錄，不認得的 `view` 當成我的隊伍 |
| 列表與詳情 | `GET`／`POST /parties`、`GET`／`PATCH`／`PUT`／`DELETE /parties/{partyId}`、`GET /activity/recent` | `GET /parties` 支援 `mine`、`status`、`time_scope` 等參數 |
| 跨房快速加入 | `POST /parties/quick-join`（`partyQuickJoin`） | `PartyLobbyFilters` → `PartyQuickJoinResult` |
| 席位 | `POST /parties/{partyId}/slots`、`PATCH`／`DELETE /parties/{partyId}/slots/{slotId}` | — |
| 密碼與看房 | `POST /parties/{partyId}/password-checks`、`PUT`／`DELETE /parties/{partyId}/visitors/me` | 進房的 operationId 仍為 `partyEnterQuickParty`，適用範圍見 [party-join](../flows/party-join.md) |
| 申請與成員 | `GET`／`POST /parties/{partyId}/applications`、`PATCH`／`DELETE /parties/{partyId}/applications/{applicationId}`、`POST /parties/{partyId}/members`、`DELETE /parties/{partyId}/members/me`、`DELETE /parties/{partyId}/members/{memberId}` | — |
| 狀態與個人 | `POST /parties/{partyId}/liveness`、`GET /me/applications`、`GET /me/party-history` | — |
| 通知 | `GET /me/notifications` | 只用來找閒置提醒，和[通知中心](messaging.md)的清單分開讀取 |
| 對其他模組 | 帳號在隊的房間 `useJoinedParties` | 由 `index.ts` 匯出，`src/routes/-community.tsx` 用來顯示各隊伍的聊天 |
| 對其他模組 | 確認能否進房 `useCheckParty`、前往房間頁 `useEnterParty` | 由 `index.ts` 匯出，`src/routes/-notifications.tsx` 用來從通知進房，大廳、「我的隊伍」與公會行事曆也用後者 |
| 對其他模組 | 公會頁的隊伍 `GuildRooms`、查詢鍵 `partyKeys`、房間縮圖 `RoomThumbnail` | 由 `index.ts` 匯出，`features/guild` 用來顯示、建立與進入公會隊伍，以及顯示公會行事曆的場次 |
| 即時事件 | `parties.changed`、`party.updated`、`party.status_changed`、`party.closed`、`party.member_joined`、`party.member_left`、`party.application_created`、`party.application_cancelled`、`party.idle_warning`、`notification.created`、`character.updated`、`subscription.revoked` | 訂閱 `parties:public`、`party:{id}`、公會房間的 `guild:{id}`、`account:{id}`（自動） |

## Flow

- 讀取：元件 > `queries.ts` 或 `page-queries.ts` > `api.ts` > `src/shared/api`。房間與我的隊伍專用查詢及事件放在 `page-queries.ts`、`page-events.ts`，隨頁面下載。
- 網址含 `{partyId}` 的 API，不論讀取、寫入或隊聊歷史，只由 `room-calls.ts` 的 `callRoom` 送出。`api.ts` 將它們集中在 `roomApi`，鍵為契約的 operationId，不個別匯出。`lostByRefusal` 判斷 401、403、404 代表本人失去哪一項資格，`lostBySuccess` 判斷操作成功後本人失去什麼，例如送出申請後失去看房資格。拒絕說明的是操作對象或加入條件時列在 `unrelated`，不收起房間。分不出來時先收起，由接著的重讀確認。`ACCESS_SESSION_REQUIRED`、`ACCESS_MEMBER_REQUIRED` 與 `IDENTITY_ACCOUNT_BANNED` 說明的是登入或帳號狀態，也先收起，不列入 `unrelated`，理由見[進房](../flows/party-join.md)。登入視窗由 `src/shared/api` 的 session 事件開啟，不受影響。新增這類 API 時加入 `roomApi`，`room-calls.test.ts` 會比對契約，沒有列入就失敗。
- `access.ts` 定義查詢鍵、進房操作的取消方式與失權時的清除範圍。`events.ts` 的 `useIdleEvents` 常駐接收撤銷。公會的主動操作、會籍清單與詳情也透過 `revokeGuildParties` 通知隊伍模組，降職則透過 `loseGuildRole`。後端對一次降職會送出幹部房撤銷與兩則職務變動，因此 `loseGuildRole` 依帳號記下已處理的公會，只在第一次收起本人管理的房間。這份紀錄不依賴會籍清單是否已載入。`regainGuildRole` 在收到復職通知、清單或公會詳情確認仍是幹部，以及重新連線時清除紀錄，之後再降職仍會收起。失權時依帳號和範圍先取消受影響內容的查詢，再清除內容，最後依讀取期限重讀，避免取消時復原舊資料。後續相同的清單沒有發現受影響的內容就不重讀，避免中斷合法的進房操作。
- 失權前送出、之後才收到回覆的讀取，送出時還不知道內容屬於哪個公會，因此不事先取消。詳情、在隊、申請與參與紀錄都經 `src/shared/api` 的 `readCurrent` 或 `readCurrentItems` 讀取。失權時以 `outdateReads` 記下失去的資格，收到回覆後才比對內容，含有失去的資格就不採用並重讀。在隊與申請清單先去除受影響的項目，其餘照常顯示。參與紀錄沒有公會欄位，得知失去公會時整份重讀。
- 失去房間的任一項資格（會籍、在隊、管理或看房）時，`access.ts` 的 `loseRooms` 收起整間詳情、作廢較早送出的讀取，並依讀取期限重讀。重讀後照後端的回覆顯示，不自行推斷還能看什麼。`callRoom` 收到的回覆、推播撤銷、訂閱遭拒、會籍撤銷（`revokeGuildParties`）與降職（`loseGuildRole`）都呼叫它，新增入口時不另外處理。詳情已沒有失去的那項資格時不收起，例如看房者申請後，詳情已是待審才收到原本看房身分的撤銷。待審清單遭拒時保留該查詢的錯誤，重讀後仍有管理權也不會反覆送出。收起時保留 `dataUpdatedAt`，才能分辨是不是看過這間房，只有換人時歸零。
- `usePartyWrites` 在等待核對身分前登記操作，送出前再次檢查是否已作廢。失去管理權時，取消正在等候核對的踢人、審核、房間設定與席位更新，並丟出 `NotSent`。送出後不再中斷，`onSend` 讓 `use-party-entry.ts` 在等待回覆期間忽略撤銷通知，照後端的結果導頁或說明。後端重放編輯類操作的結果前會先核對目前的管理權，因此帶 `Idempotent-Replayed` 的拒絕屬於前一次送出，不當成現在失去資格。
- 房間頁的操作視窗與結果由 `hooks/use-operation.ts` 的 `useOperation` 保存，一次一個。視窗還開著時結果顯示在視窗，已隨房間收起就由房間頁說明，成功與失敗都一樣。新增視窗時只提供內容與送出的函式，不自行保存送出狀態。
- `usePartyOptions` 是房間詳情唯一的查詢，供房間、進房、閒置、單席儲存前與關房後的核對使用。成功的詳情交給 `acceptParty`：確認已不在隊或房間已關閉時立即撤下隊聊，不等在隊清單重讀。若在隊清單在詳情讀取期間已重新確認（`roomsVersion`），分不出先後，只重讀清單。操作前的核對使用 `useReadParty`，只接受這次實際完成的讀取。讀取被其他重讀取消時等取代它的那一次，不使用先前的內容。
- `useCloseParty` 遇到 404 時，房間已由 `callRoom` 收起並重讀，由同一次重讀決定結果。找不到或已關閉就當成關閉成功。仍可管理或讀不到時丟出 `CloseUnconfirmed`，由房間頁說明無法確認，不當成失去房主資格或寫入限流。
- `confirmedMe` 排除背景核對失敗後仍留在查詢中的舊身分。私人讀取在請求前後透過 `useConfirmAccount` 核對帳號。`useEnterParty` 以 `enteringParty` 標記本站進房時剛核對的那次查詢狀態，房間頁只用一次。查詢狀態改變、超過五秒或直接重開受保護的房間時都須重讀。
- `PartySubscription` 處理單房及隊聊的訂閱回覆。重連或重新同步時，`useRealtimeReset` 只重建訂閱元件，不重新掛載房間與聊天視窗。訂閱遭拒時依原帳號和房間編號撤下內容，再經查詢核對資格。公會房間頁指定 `guild` 改為訂閱 `guild:{id}`，遭拒時由 `revokeGuildParties` 收起該公會的房間。
- `read-limit.ts` 的 `readWithLimit` 按帳號和資源另存回應狀態、錯誤碼與到期時間，進房、詳情、閒置與關房核對共用同一間房的期限。期限屆滿時，`rereadAfterLimit` 將仍在使用而讀取失敗的查詢自動補讀一次，補讀又受限就由使用者重試。
- 即時：`parties:public` 第一次訂閱成功、`parties.changed` > 節流讓列表失效，最多每 2 秒一次；`party.*`、`parties.changed` > 依 `revision` 判斷是否讓詳情失效；`party.application_created`、`party.application_cancelled` 只讓管理者的待審申請失效，與列表相同，最多每 2 秒一次；`notification.created` 由 `outcome.ts` 解析，屬於這間房時說明原因並重讀；`character.updated` 比照 `parties.changed` 讓列表失效，席位上有這個角色時重讀詳情
- 進房、入席與申請：大廳與房間頁共用 `hooks/use-party-entry.ts`，負責重讀房間、要求密碼與選角。寫入經 `queries.ts` 的 `usePartyWrites()`，離隊、移除分身、踢出、取消申請與審核也使用它。不論成敗都重讀詳情，並讓列表與申請失效
- 席位上的操作：離隊、移除分身、踢出與取消申請共用 `components/member-dialog.tsx` 的確認視窗，審核使用 `components/review-dialog.tsx`。操作結果與進房共用房間頁的同一則說明，只顯示最近一次
- 建房：同樣由 `use-party-entry.ts` 確認身分與目前角色，再開啟 `components/create-room.tsx`。視窗在開啟時才下載，避免增加首頁的 JavaScript。不使用 `React.lazy`，下載失敗時才能留在原畫面說明原因並再試一次。送出內容由 `draft.ts` 的 `createRequest()` 組成
- 編輯：`components/room-editor.tsx` 包含編輯房間、單席條件與整隊編輯三種視窗，和建房視窗一樣在開啟時才下載，下載失敗時留在房間頁說明。下載期間不停用按鈕，否則瀏覽器會移走焦點，視窗關閉後無法回到原本的按鈕。期間改按其他操作時，下載完成後不再開啟。欄位、席位列表與條件視窗和建房共用 `basics-fields.tsx`、`seat-row.tsx`、`condition-dialog.tsx`。送出內容由 `draft.ts` 的 `updateRequest()`、`conditionRequest()` 與 `replaceRequest()` 組成
- 我的隊伍、我的申請與參與紀錄：三個網址由 `src/routes/_mine.tsx` 共用 `components/my-parties.tsx`，切換分頁時不重新掛載，以保留焦點。進房前以 `useCheckParty({ allowClosed: true })` 確認看得到房間，因為已關閉的房間也能查看。即時更新在 `page-events.ts` 的 `useMyPartyEvents()` 與 `useMyHistoryEvents()`。隱藏期間的變動只通知房內，因此另外訂閱每一間隱藏中的在隊房間 `party:{id}`
- 建房按鈕與視窗：大廳、隊伍頁與公會頁共用 `components/create-entry.tsx` 與 `hooks/use-create-room.ts`
- 公會隊伍：`components/guild-rooms.tsx` 提供公會頁的建立按鈕、房間卡與進房視窗，流程和大廳相同。`GuildTarget` 指定公會，其中的 `create` 由[公會模組](guild.md)在送出前核對會籍
- 閒置確認：`components/idle-prompt.tsx` 掛在根版面，不論在哪個頁面都能跳出。`idle.ts` 從個人通知取出每間房最新的提醒，`useIdleWarnings()` 再讀取房間，只留下仍因閒置而隱藏的。視窗開著時訂閱 `party:{id}`，與房間頁共用 `usePartyChanges()` 判斷要不要重讀
- 快速加入：同樣由 `use-party-entry.ts` 提供，與進房共用送出中狀態與失敗原因（快速加入的失敗不屬於任何房間）。由後端挑選房間，因此不論成敗都讓 `['party', ...]` 全部失效，進入房間頁時重讀詳情

## Shared state

- 大廳的篩選條件放在 `/` 的搜尋參數，欄位名稱與契約相同，由 `rules.ts` 的 `lobbySearch` 驗證。手機開啟中的預覽以瀏覽紀錄的 `partyPreview` 記錄房間 ID，不放網址。從大廳進入房間時以 `lobby` 記錄篩選條件，「回到大廳」有這個值就用瀏覽器返回。從參與紀錄進入房間時同樣以 `partyHistory` 記錄，「回到紀錄」有這個值就用瀏覽器返回。看不到房間而退回大廳時，以 `partyBlocked` 記錄房間 ID 與原因：`closed`、`removed`（本人被踢出或移出）與 `private`（需要密碼，但使用者沒有登入，也不是剛直接開啟網址）由大廳顯示通知，`locked`（還沒驗證）與 `expired`（曾經看得到）由大廳等身分讀完後接著要求輸入密碼。大廳掛載後就取出並從瀏覽紀錄清除，後續由 `useBlockedRoom()` 處理，每次退回只處理一次，並等使用者在大廳的操作結束。從登入頁或 Discord 返回時以 `fromLogin` 記錄，房間頁同樣取出後清除，據此判斷不是剛直接開啟網址。退回大廳後的失敗原因不記在房間上，游標移到房間卡時仍保留。
- 查詢鍵 `['party', 'list', filters]`、`['party', 'list', 'guild', guildId, joinedAt, accountId]`（公會隊伍，失去會籍時由 `revokeGuildParties` 清除）、`['party', 'detail', partyId, accountId]`、`['party', 'applications', partyId, accountId]`（本人送出的）、`['party', 'applications', partyId, 'queue', accountId]`（管理者要審核的）、`['party', 'idle-warnings', accountId]`（閒置提醒）、`['party', 'mine', 'rooms' | 'applications' | 'history', accountId]`（帳號自己的房間、待審申請與參與紀錄）。詳情含本人的資格，依帳號分開保存：未登入時 `accountId` 為 `null`；身分未知（`/me` 讀取中或失敗）時為 `'unknown'`，沒有畫面使用後立即丟棄（`gcTime: 0`），身分確認後不沿用。詳情、閒置提醒、`mine` 的三種資料與兩種待審申請在送出讀取前與收到回應後，都先等到身分變動的通知都已送達，且 `/me` 沒有進行中的重讀（含暫停或被新的重讀取代），再確認目前身分仍是 `accountId`。帳號不同，或等待後又收到新的換人通知，就丟棄結果，錯誤回應也一樣，因此離開畫面後才完成的重讀也不會存到別人的鍵。已知限制：契約沒有標明回應屬於哪個帳號，分頁沒收到換人通知，而且在 `/me` 讀完後才換人或 `/me` 重讀失敗時，無法辨識換人，後端仍依實際登入的帳號授權。讓詳情失效時省略 `accountId`；`guild` 生成配對後讓 `['party', ...]` 失效。
- 寫入的限流期限記在 QueryClient，分成一般寫入（`['party', 'write-retry-at']`）與送出密碼（`['party', 'password-retry-at']`），關閉視窗或換頁後仍保留。元件以 `usePartyLimits()` 讀取剩餘秒數，停用範圍見 [party-join](../flows/party-join.md)。
- 帳號在隊的房間（`joined.ts`）在寫入後重讀。離隊成功或後端回覆角色已不在隊時，一律先移除該房，還有其他角色在隊就由重讀恢復。不以畫面上的角色判斷，因為確認視窗開著時其他角色可能已被移出。另外依核准通知、`revision` 較新的房間變動（`useRoomChanged()`）與 `subscription.revoked` 更新。失去隊聊時在快取中標記該房（`revoked`），`useJoinedParties` 立即排除並合併重讀。房間關閉時也會撤銷訂閱，因此公開房間只標記而不從快取移除，「我的隊伍」才會一直顯示到重讀完成，再改列在「最近關閉」。其他房間失去在隊資格時直接移除。同時撤銷多支隊伍時，畫面還沒更新就會收到下一則，因此以快取的內容計算。後端會一併列出 72 小時內關閉的房間，快取保留全部，我的隊伍列在「最近關閉」，`useJoinedParties` 以 `select` 排除。
- `useJoinedParties` 由右欄的聊天在每一頁掛載，在隊的房間因此已經依事件重讀，`useMyPartyEvents()` 只補上本人的角色資料改變與訂閱成功時的重讀。
- 待審申請取消成功後立即從快取移除，重讀失敗時也不會留著。

## Invariants and gotchas

- `parties.changed` 只帶 `party_id` 與 `revision`，列表快取可能同時含多組篩選與游標分頁，因此以節流讓列表失效為主；詳情查詢的 `revision` 已不舊於事件時跳過重讀（[realtime-query-invalidation](../decisions/realtime-query-invalidation.md)）。
- 房間隱藏期間不送 `parties.changed`，加入與離隊可能只送 `party.member_joined` 或 `party.member_left`，沒有 `party.updated`。需要知道房間變動的地方一律使用 `events.ts` 的 `useRoomChanged()`，不各自列出事件。
- 個人行事曆沿用公會行事曆的週曆元件 `src/shared/ui/week-calendar.tsx`，不依賴 party 的資料型別。
- 契約依通知的 `type` 定義 `data`，`outcome.ts` 合併各類型用得到的欄位，格式不符的欄位當作沒有。
- 第一次讀取還沒完成時，TanStack Query 的失效只會沿用那次的結果。待審申請在訂閱成功、房間變動或收到個人通知時，以及帳號在隊的房間在寫入後，都以 `src/shared/api` 的 `restartQueries()` 先取消再重讀。收到申請事件則等讀完後的下一輪再重讀。
- 申請人可以一直申請再取消，因此申請事件合併重讀，申請的個人通知也不另外重讀，避免用完管理者的讀取額度。
- 被移出後看不到房間，和看房中密碼變更、房間關閉的回應相同，而且撤銷訂閱通常比踢出通知早到。隊員不需密碼，也看得到隱藏的房間，因此房間頁以「上次讀到時仍在隊，也不是自己離隊」判斷是被移出。管理者不會被移出，上次讀到時已關閉的房間也不算。已知限制：在其他分頁離隊、登入失效，或分頁在背景期間房間關閉且超過保留期限時，看不到房間也會說明為被移出。
- 刪除角色不會讓它離隊，因此以包含已刪除角色的 `useOwnCharacters()` 判斷席位是不是本人的，加入時才只取啟用中的角色。清單讀取失敗時只有目前角色，另外以 `useKnowsOwnCharacters()` 確認讀到了才顯示「踢出」。契約沒有標示席位是不是本人的，清單未列出的角色會當成其他人，待後端提供欄位（見 [Roadmap](../roadmap.md)）。
- `viewer.is_manager` 代表能管理房間，不代表是隊長。公開房間的管理者就是隊長，公會房間的管理者可能是公會幹部，因此是不是隊長一律用 `room.ts` 的 `isPartyLeader()` 判斷，由它從席位比對本人的角色。角色清單讀不到時無法比對，不提供直接放入角色，也不提供「離開隊伍」。
- 房間頁只在 `viewer` 是隊員、管理者或看房者時訂閱 `party:{id}`。其他人靠 `parties:public` 得知變動，公會房間則靠 `guild:{id}`，審核結果靠 `notification.created` 的 `party_id`。聊天室多半已經訂閱 `guild:{id}`，再次訂閱不會收到訂閱成功的通知，因此 `useParty()` 在進入房間頁後第一次讀到公會房間時補讀一次。收起後恢復的內容是剛讀到的，不再補讀。
- 收到 `subscription.revoked` 不一定代表看不到房間，例如離隊後恢復看房。先收起房間並重讀詳情，仍有資格就重新訂閱。本人的操作也會撤銷自己的訂閱：送出申請（包含回 201 `CANCELLED`）、離開看房、所有角色離隊與關房。公會的會長與幹部離隊時只撤銷隊聊，房間由離隊成功的結果收起。
- 列表的 `preview.vacancies` 沒有席位 ID，從預覽加入時先讀詳情，再以 `slot_order` 找到同一席。
- 密碼只留在視窗的狀態與送出的函式中，不放進 mutation variables、查詢快取或冪等鍵的比對內容。後端回給隊長與管理者的詳情含密碼明文，`api.ts` 移除 `password` 後才回傳，建立房間的回應只取房間編號。建房時，密碼只在視窗的表單中，隨視窗卸載清除。
- 讀詳情回 `PARTY_PASSWORD_REQUIRED` 或 `PARTY_NOT_FOUND` 時，`loseRooms` 清除快取中的詳情與相關申請，並將該房移出在隊與申請清單。`dataUpdatedAt` 用來判斷是否讀到過，以區分初次要求密碼與看房中驗證失效。`freelyVisible` 判斷身分不明時能否繼續顯示公開詳情。
- 進房、加入、申請與快速加入由 `use-party-entry.ts` 當成一次操作，每次等待結果後都確認操作仍有效。換人、登出、重新確認身分或離開畫面時，操作立即作廢，並清除密碼視窗、選角視窗與失敗原因，回到原帳號也要重新操作（[identity-session](../flows/identity-session.md)）。房間頁的內容以帳號為 `key`，換帳號時重新掛載。
- 建立房間與快速加入要從回應取得編號，不能像編輯房間與席位只看標頭。內容中斷、不完整或缺少編號時，`api.ts` 的 `written()` 轉成 `NetworkError`，冪等鍵才會沿用。不以錯誤種類判斷，因為內容不完整時 Chromium 丟出 `SyntaxError`，Safari 丟出 `DOMException`。其他錯誤會換新的鍵，房間已經建立時就會多一間。申請與審核也要讀取回應中的狀態，目前沒有這樣轉換，見[已知問題](../known-issues.md)。
- 建房視窗另外保留最後讀到的角色清單，讀到停用、刪除或改名就更新，關閉期間也一樣。`useKnowsOwnCharacters()` 為 false 時，`useOwnCharacters()` 缺少的角色不代表不能用，席位改以保留的清單顯示與送出。當成空位會改變送出的內容並換新的冪等鍵。可放入的分身仍只列出目前讀得到的。
- 建房視窗關閉後仍掛載，內容才會保留。換帳號、登出或離開大廳、隊伍頁與公會頁的「隊伍」分頁時清空，送出中的結果也不再使用。公會頁重新核對會籍期間以 `hidden` 收起，由 React 的 `Activity` 保留目前開著的視窗，設定到一半的席位條件才不會消失。
- 整隊編輯的修改以席位編號記錄在 `VacancyEdits`，和編輯所根據的名單分開保存。詳情的 `revision` 改變時以 `rebaseEdits()` 套用到新名單，結果確定前先不套用。三種編輯視窗共用 `useSave()`，沒收到結果時鎖住內容，只能重送或取消，因為送出內容是和開啟時的內容比對出來的，途中再改會誤判。重送的是第一次的內容，不重新驗證欄位。
- `PATCH /slots/{slotId}` 可以修改有人的席位的條件，回應不會指出剛有人加入，因此送出前先重讀詳情。重讀到送出之間仍可能有人加入，這時條件會照常儲存，不影響該成員。
- 驗證公會密碼房時會先送出一次進房，再送出 `password-checks`（[進房](../flows/party-join.md#公會隊伍)）。兩者的冪等鍵分開保存，否則重送時先試的進房會蓋掉驗證密碼的紀錄，換成新的鍵。進房被拒絕後會重讀詳情，送出 `password-checks` 前先取消這次讀取，否則較晚回覆的「需要密碼」會把剛進入的房間退回大廳。
- `draft.ts` 只由延後下載的視窗使用。首頁會用到的常數與函式放在 `room.ts`，避免增加首頁的 JavaScript。文案也一樣，大廳用到的放在 `copy.ts`，其餘放在 `page-copy.ts`，兩者不能合併。大廳的元件不能匯入 `page-copy.ts`，否則整個檔案都會計入首頁。
- 建房時固定保留六席的條件，縮減人數只改變送出與顯示的席數，加回來時恢復原本的條件。第一席是房主，送出空物件。
- 閒置提醒的通知在房間恢復或關閉後仍會留著，因此不能只看通知，要以詳情的 `status` 與 `hidden_reason` 判斷是否仍有效。通知只讀最新的 100 則，並略過比其中最新一則早 2 小時以上的提醒，因為房間最久閒置 2 小時就會關閉。不和裝置的時間比較，因為裝置的時間可能不準，快 2 小時以上時會完全不詢問。
- 按過「稍後」的提醒以通知編號記在 `IdlePrompt` 的狀態，不寫入瀏覽器儲存空間，重新整理後會再詢問。
- 閒置確認可能疊在其他視窗上，因此 `dialog.tsx` 關閉視窗時，還有其他視窗開著就保留背景的捲動鎖定。
- 已關閉的房間和開放中的房間使用同一個元件。若拆成兩個元件，房間在使用中關閉時會重新掛載，「房間已關閉，這次修改沒有送出。」等說明就會消失。
- 離開房主隱藏的房間後，重讀會收到 `PARTY_NOT_FOUND`，和房間關閉相同。因閒置而隱藏時，離隊會讓房間恢復公開，重讀讀得到。房間頁記下本人剛離隊，下一次讀取就看不到時直接回到大廳，讀得到就清除這個記錄。
- 關閉房間送出期間與成功後，房間頁不處理該房的即時事件，避免比關閉結果先收到 `party.closed`，把自己的操作當成房間被關閉。離開看房也一樣。撤銷通知可能讓重讀先回報看不到房間或房間已關閉，因此等待期間顯示載入畫面，操作有結果後才決定去向。
- `useQuickJoin`、離開看房和關房使用 `useAccountWrite`，在跨分頁鎖內核對帳號並送出單筆寫入。快速加入另比對原角色。`useOperation` 收到 `onSend` 才標示離頁操作已送出。成功後清單在背景更新，不持鎖等待，關房 404 的結果在鎖外核對。
- 大廳與房內替分身選角時，`usePartyEntry` 取得管理者詳情後才將選角登記為管理操作。`usePartyWrites` 的 `remove` 和 `leave` 共用離隊 API，只有移除分身在等待期間監聽管理權撤銷。
- 手機的預覽會讓主畫面設為 `inert`，密碼與選角視窗因此掛在 `document.body`。

- 列表和即時連線同時開始載入，訂閱成功前的變動收不到事件，因此第一次訂閱成功時補讀一次。
- 列表節流：第一個事件立即重讀，之後 2 秒內的事件合併成一次。上一次還沒讀完就等下一輪，不取消重來，否則慢速網路會一直讀不完。分頁在背景時只標記過期，回到前景再重讀。
- 重讀會依序重讀已載入的每一頁。每頁取契約上限 100 筆，減少請求次數，避免用完每分鐘 100 次的讀取額度。匿名使用者依 IP 共用額度，同一個 IP 開很多分頁時仍可能被限流，畫面會保留已有的房間並倒數。
- 下一頁讀取失敗時不立即重送。使用者按「重新載入」，或列表重讀成功（即時事件、回到前景、恢復連線）後再試一次。
- 房間卡高度固定（桌機 108 px、手機 88 px），虛擬捲動依此計算位置，改樣式時兩處要一起改。

## 開發內容與對照

| Roadmap | 內容 | YouTrack | 後端相依 |
|---|---|---|---|
| F3.1 | 大廳列表、篩選、預覽、`parties.changed` 節流、跨房快速加入 | `OS-1`、`OS-2`、`OS-22` | `OS-25`（已完成）、`OS-32`（已完成）、`OS-41`（已完成） |
| F3.2 | 詳情與 viewer 遮罩、密碼驗證、看房進房與離房、選角入席、送出申請、離隊 | `OS-5`、`OS-6` | `OS-30`（已實作）、`OS-31`（已實作） |
| F3.3 | 建房視窗（含設定空位、放入分身）、空位備註、關閉房間 | `OS-4` | `OS-29`（已完成）、`OS-31`（已實作） |
| F3.4 | 審核、取消申請與踢人 | `OS-7`～`OS-9` | `OS-33`（已實作）、`OS-40`（已完成） |
| F3.5 | 編輯房間、招募開關、單席／批次條件、整隊編輯與 409、房主的其他角色直接加入 | `OS-8`、`OS-10` | `OS-33`（已實作） |
| F3.6 | 閒置確認、隱藏與重新公開、已關閉的房間頁 | `OS-11`、`OS-13` | — |
| F3.7 | 隊聊整合（串接 `messaging`） | `OS-12` | `OS-30`（已實作） |
| F3.8 | 我的隊伍、我的申請、參與歷史 | `OS-7`、`OS-11` | 參與紀錄的 `status`（已實作） |
| F4.6 | 個人行事曆 | `OS-35` | — |

## Unverified

- 房間頁依契約顯示詳情回傳的 `channel`。後端已將詳情改為和大廳卡片相同的規則（`OS-74`），本機端對端測試使用較早的後端版本，尚未核對看房者看到的頻道。
