import DOMPurify from 'dompurify';
import { useLayoutEffect, useRef } from 'react';
import './guild-html.css';

function guildFragment(html: string) {
  const fragment = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      'p',
      'br',
      'strong',
      'b',
      'em',
      'i',
      'u',
      's',
      'del',
      'ul',
      'ol',
      'li',
      'blockquote',
      'code',
      'pre',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'hr',
      'span',
      'a',
    ],
    ALLOWED_ATTR: ['href'],
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  });
  if (!fragment) return document.createDocumentFragment();
  for (const element of fragment.querySelectorAll('[href]:not(a)')) element.removeAttribute('href');
  for (const link of fragment.querySelectorAll('a')) {
    const href = link.getAttribute('href');
    if (!href || !/^https?:\/\//i.test(href) || !URL.canParse(href)) {
      link.replaceWith(...link.childNodes);
    } else {
      link.rel = 'nofollow noopener noreferrer';
    }
  }
  return fragment;
}

export function sanitizeGuildHtml(html: string) {
  const content = document.createElement('div');
  content.append(guildFragment(html));
  return content.innerHTML;
}

/** 後端與瀏覽器會使用不同的 HTML 實體表示引號，僅在字串不同時比對清理後的結構。 */
export function sameGuildHtml(received: string | undefined, sent: string) {
  return (
    received !== undefined &&
    (received === sent || sanitizeGuildHtml(received) === sanitizeGuildHtml(sent))
  );
}

export function GuildHtml({ html, className = '' }: { html: string; className?: string }) {
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    content.current?.replaceChildren(guildFragment(html));
  }, [html]);
  return <div ref={content} className={'guild-html ' + className} />;
}
