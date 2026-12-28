import type { paths } from '../../contract/openapi.gen';
import { isLevelText } from '../party';

type OnlineQuery = NonNullable<paths['/stats/online-characters']['get']['parameters']['query']>;
export type OnlineFilters = Omit<OnlineQuery, 'cursor' | 'limit'>;

/** 搜尋欄位的內容，職業為編號。沒有限制的欄位為空字串。 */
export interface OnlineFields {
  q: string;
  job: string;
  min: string;
  max: string;
}

/** 查詢條件。等級不正確或上下限顛倒時不能查詢，改為回傳原因。 */
export function onlineFilters({
  q,
  job,
  min,
  max,
}: OnlineFields): OnlineFilters | 'invalidLevel' | 'reversedLevels' {
  const [keyword, from, to] = [q.trim(), min.trim(), max.trim()];
  if ([from, to].some((level) => level && !isLevelText(level))) return 'invalidLevel';
  if (from && to && Number(from) > Number(to)) return 'reversedLevels';
  return {
    ...(keyword && { q: keyword }),
    ...(job && { job_class_id: Number(job) }),
    ...(from && { min_level: Number(from) }),
    ...(to && { max_level: Number(to) }),
  };
}
