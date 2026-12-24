import type { components } from '../../contract/openapi.gen';
import { catalogName } from '../catalog';
import { vacancyCopy as copy } from './copy';

type Vacancy = components['schemas']['PartyVacancy'];
/** 職業主檔，還沒取得時為 undefined。 */
export type Jobs = components['schemas']['CatalogJobClassItem'][] | undefined;
type Level = number | null;

/** 條件相同的空位。 */
export interface VacancyGroup {
  slots: number[];
  jobs: number[];
  min: Level;
  max: Level;
}

export function groupVacancies(vacancies: Vacancy[]) {
  const groups = new Map<string, VacancyGroup>();
  for (const { slot_order, job_class_ids, min_level: min, max_level: max } of vacancies) {
    const key = JSON.stringify([[...job_class_ids].sort((a, b) => a - b), min, max]);
    const group = groups.get(key);
    if (group) group.slots.push(slot_order);
    else groups.set(key, { slots: [slot_order], jobs: job_class_ids, min, max });
  }
  return [...groups.values()];
}

export function slotText(slots: number[]) {
  const first = slots[0] ?? 0;
  const last = slots.at(-1) ?? 0;
  const continuous = slots.length > 1 && last - first === slots.length - 1;
  return copy.slots(continuous ? `${String(first)}–${String(last)}` : slots.join('、'));
}

export function jobText(ids: number[], jobs: Jobs) {
  if (!ids.length) return copy.anyJob;
  if (!jobs) return copy.unknownJob;
  const names = ids.map((id) => catalogName(jobs, id));
  const last = names.pop() ?? '';
  return names.length ? `${names.join('、')}或${last}` : last;
}

export function levelText(min: Level, max: Level) {
  if (min === null) return max === null ? copy.anyLevel : copy.atMost(max);
  if (max === null) return copy.atLeast(min);
  return copy.range(min === max ? String(min) : `${String(min)}–${String(max)}`);
}

/** 多種條件並列時，等級改用較短的寫法，例如「主教 140+」。 */
function shortText(group: VacancyGroup, jobs: Jobs) {
  const { slots, min, max } = group;
  const level =
    max === null && min !== null ? `${String(min)}+` : levelText(min, max).replace('Lv.', '');
  return [
    jobText(group.jobs, jobs),
    min === null && max === null ? '' : level,
    slots.length > 1 ? `×${String(slots.length)}` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** 房間卡的缺額摘要，至少要有一組空位。 */
export function vacancySummary(groups: VacancyGroup[], jobs: Jobs) {
  const [group] = groups;
  if (!group || groups.length > 1) return groups.map((item) => shortText(item, jobs)).join('、');
  const condition = [
    group.jobs.length ? jobText(group.jobs, jobs) : '',
    group.min === null && group.max === null ? '' : levelText(group.min, group.max),
  ]
    .filter(Boolean)
    .join(' ');
  return group.slots.length === 1 && group.jobs.length
    ? copy.missingOne(condition)
    : copy.missing(group.slots.length, condition || copy.anyone);
}
