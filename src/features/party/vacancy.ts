import type { components } from '../../contract/openapi.gen';
import { catalogName } from '../catalog';
import { vacancyCopy as copy } from './copy';

/** 職業主檔，還沒取得時為 undefined。 */
export type Jobs = components['schemas']['CatalogJobClassItem'][] | undefined;
type Condition = Pick<
  components['schemas']['PartyVacancy'],
  'job_class_ids' | 'min_level' | 'max_level'
>;

export function isLimited({ job_class_ids, min_level, max_level }: Condition) {
  return job_class_ids.length > 0 || min_level !== null || max_level !== null;
}

export function jobText(ids: number[], jobs: Jobs) {
  if (!ids.length) return copy.anyJob;
  if (!jobs) return copy.unknownJob;
  const names = ids.map((id) => catalogName(jobs, id));
  const last = names.pop() ?? '';
  return names.length ? `${names.join('、')}或${last}` : last;
}

/** 沒有等級條件時為空字串。 */
export function levelText({
  min_level: min,
  max_level: max,
}: Pick<Condition, 'min_level' | 'max_level'>) {
  if (min === null) return max === null ? '' : copy.atMost(max);
  if (max === null) return copy.atLeast(min);
  return copy.range(min === max ? String(min) : `${String(min)}–${String(max)}`);
}

/** 空位的職業與等級條件，例如「主教 Lv.140+」。 */
export function conditionText(condition: Condition, jobs: Jobs) {
  if (!isLimited(condition)) return copy.anyone;
  return [jobText(condition.job_class_ids, jobs), levelText(condition)].filter(Boolean).join(' ');
}
