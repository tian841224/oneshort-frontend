import type { components } from '../../contract/openapi.gen';

type CatalogItem = components['schemas'][
  'CatalogJobClassItem' | 'CatalogMapItem' | 'CatalogRaidTargetItem'];

export function catalogName(items: readonly CatalogItem[] | undefined, id: CatalogItem['id']) {
  return items?.find((item) => item.id === id)?.name ?? String(id);
}
