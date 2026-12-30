import DOMPurify from 'dompurify';

export { GuildHtml, sameGuildHtml, sanitizeGuildHtml } from './guild-html';

export function guildHtml(text: string) {
  return text
    .trim()
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replace(/\r?\n/g, '<br>');
}

/** 僅將段落和換行還原為純文字，舊介紹的連結和格式不帶入編輯器。 */
export function guildText(html: string | null) {
  if (!html) return '';
  const content = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['br', 'p', 'li', 'blockquote', 'pre', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'],
    ALLOWED_ATTR: [],
    RETURN_DOM_FRAGMENT: true,
  });
  if (!content) return '';
  for (const element of content.querySelectorAll('*')) {
    if (element.localName === 'br') element.replaceWith('\n');
    else element.after('\n');
  }
  return content.textContent.trim();
}
