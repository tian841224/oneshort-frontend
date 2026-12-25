/** 捲動區內新出現的訊息可能在可視範圍外，當成 ref 使用，出現時捲到看得見的位置。 */
export function reveal(node: HTMLElement | null) {
  node?.scrollIntoView({ block: 'nearest' });
}
