import Bold from '@tiptap/extension-bold';
import Document from '@tiptap/extension-document';
import HardBreak from '@tiptap/extension-hard-break';
import Italic from '@tiptap/extension-italic';
import { BulletList, ListItem, ListKeymap, OrderedList } from '@tiptap/extension-list';
import Paragraph from '@tiptap/extension-paragraph';
import Strike from '@tiptap/extension-strike';
import Text from '@tiptap/extension-text';
import Underline from '@tiptap/extension-underline';
import { UndoRedo } from '@tiptap/extensions';
import { type Editor, EditorContent, useEditor, useEditorState } from '@tiptap/react';
import {
  Bold as BoldIcon,
  Italic as ItalicIcon,
  List,
  ListOrdered,
  Strikethrough,
  Underline as UnderlineIcon,
} from 'lucide-react';
import { useId, useLayoutEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { sanitizeGuildHtml } from '../../../shared/text';
import { control, Field, FieldError, hint } from '../../../shared/ui/field';
import { FormDialog } from '../../../shared/ui/form-dialog';
import { announcementCopy as copy } from '../announcement-copy';
import type { Announcement } from '../api';
import { formCopy } from '../form-copy';
import type { AnnouncementActions } from '../hooks/use-announcement-actions';
import { announcementBodyIssue, announcementTitleIssue } from '../rules';

const extensions = [
  Document,
  Paragraph,
  Text,
  HardBreak,
  Bold,
  Italic,
  Underline,
  Strike,
  BulletList,
  OrderedList,
  ListItem,
  ListKeymap,
  UndoRedo,
];

interface Props {
  item: Announcement | undefined;
  actions: AnnouncementActions;
  visible: boolean;
}

export default function AnnouncementEditor({ item, actions, visible }: Props) {
  const id = useId();
  const bodyId = id + '-body';
  const { locked } = actions;
  const [initial] = useState(() => sanitizeGuildHtml(item?.body_html ?? ''));
  const [edited, setEdited] = useState(false);
  const editor = useEditor({
    extensions,
    content: initial,
    injectCSS: false,
    // 等延遲載入的畫面掛載後再建立，避免讀取尚未顯示就被釋放的編輯器。
    immediatelyRender: false,
    editable: !locked,
    editorProps: {
      attributes: {
        id: bodyId,
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-labelledby': bodyId + '-label',
        class:
          'guild-html min-h-36 px-3 py-2.5 text-base leading-7 whitespace-pre-wrap [overflow-wrap:anywhere]',
      },
      transformPastedHTML: sanitizeGuildHtml,
      handleDOMEvents: {
        drop: (_, event) => {
          event.preventDefault();
          return true;
        },
        paste: (_, event) => {
          if (!event.clipboardData?.files.length) return false;
          event.preventDefault();
          return true;
        },
      },
    },
    onUpdate: () => {
      actions.clearError();
      setEdited(true);
    },
  });
  if (!editor) return null;
  return (
    <AnnouncementForm
      item={item}
      actions={actions}
      visible={visible}
      id={id}
      editor={editor}
      edited={edited}
    />
  );
}

function AnnouncementForm({
  item,
  actions,
  visible,
  id,
  editor,
  edited,
}: Props & { id: string; editor: Editor; edited: boolean }) {
  const bodyId = id + '-body';
  const { locked } = actions;
  const { register, control: fields } = useForm({
    defaultValues: { title: item?.title ?? '', pinned: item?.pinned ?? false },
  });
  const [title, pinned] = useWatch({ control: fields, name: ['title', 'pinned'] });
  const [touched, setTouched] = useState(false);
  const [baseline] = useState(() => editor.getHTML());
  const formats = [
    ['bold', BoldIcon, () => editor.chain().focus().toggleBold().run()],
    ['italic', ItalicIcon, () => editor.chain().focus().toggleItalic().run()],
    ['underline', UnderlineIcon, () => editor.chain().focus().toggleUnderline().run()],
    ['strike', Strikethrough, () => editor.chain().focus().toggleStrike().run()],
    ['bulletList', List, () => editor.chain().focus().toggleBulletList().run()],
    ['orderedList', ListOrdered, () => editor.chain().focus().toggleOrderedList().run()],
  ] as const;
  const { html, text, active } = useEditorState({
    editor,
    selector: ({ editor }) => ({
      html: editor.getHTML(),
      text: editor.state.doc.textContent,
      active: formats.map(([name]) => editor.isActive(name)),
    }),
  });
  const changedBody = !item || html !== baseline;
  const titleIssue = announcementTitleIssue(title);
  const bodyIssue = changedBody ? announcementBodyIssue(html, text) : undefined;
  const titleError =
    titleIssue && (touched || title) ? copy.titleIssue[titleIssue] : actions.fieldError('title');
  const bodyError =
    bodyIssue && edited ? copy.bodyIssue[bodyIssue] : actions.fieldError('body_html');
  useLayoutEffect(() => {
    if (!visible) return;
    // 延遲載入或重新顯示對話框時，編輯器可能還沒有掛載。
    function syncInput() {
      if (editor.isDestroyed) return;
      if (editor.isEditable === locked) editor.setEditable(!locked, false);
      const input = editor.view.dom;
      input.setAttribute('aria-invalid', String(!!bodyError));
      if (bodyError) input.setAttribute('aria-describedby', bodyId + '-error');
      else input.removeAttribute('aria-describedby');
    }
    editor.on('mount', syncInput);
    syncInput();
    return () => {
      editor.off('mount', syncInput);
    };
  }, [editor, bodyId, bodyError, visible, locked]);
  if (!visible) return null;
  const changed = item?.title !== title || item.pinned !== pinned || changedBody;
  const valid = !titleIssue && !bodyIssue && !titleError && !bodyError;
  function save() {
    const body = sanitizeGuildHtml(html);
    if (!item) {
      actions.submit({ operation: 'create', body: { title, body_html: body, pinned } });
      return;
    }
    actions.submit({
      operation: 'update',
      announcementId: item.id,
      body: {
        ...(title !== item.title && { title }),
        ...(changedBody && { body_html: body }),
        ...(pinned !== item.pinned && { pinned }),
      },
    });
  }

  return (
    <FormDialog
      title={item ? copy.editTitle : copy.create}
      submit={actions.verify ? formCopy.verify : item ? copy.save : copy.publish}
      sending={formCopy.sending}
      cancel={actions.verify ? formCopy.close : formCopy.cancel}
      pending={actions.pending}
      ready={actions.ready && valid && changed}
      seconds={actions.seconds}
      onSubmit={save}
      onCancel={actions.close}
      error={actions.error}
    >
      <Field id={id} label={copy.title} error={titleError}>
        <input
          type="text"
          className={control}
          disabled={locked}
          {...register('title', {
            onChange: () => {
              setTouched(true);
              actions.clearError();
            },
          })}
          {...hint(id, titleError)}
        />
      </Field>
      <div className="min-w-0">
        <p className="mb-1.5 text-sm font-bold" id={bodyId + '-label'}>
          {copy.body}
        </p>
        <div
          className={'rounded-lg border bg-nav ' + (bodyError ? 'border-danger' : 'border-divider')}
        >
          <div
            role="group"
            aria-label={copy.format}
            className="flex flex-wrap border-b border-divider p-1 max-[380px]:grid max-[380px]:grid-cols-3 max-[380px]:justify-items-center"
          >
            {formats.map(([name, Icon, toggle], index) => (
              <button
                key={name}
                type="button"
                title={copy[name]}
                aria-label={copy[name]}
                className="grid size-11 place-items-center rounded-md text-title hover:bg-secondary aria-pressed:bg-selected aria-pressed:text-accent disabled:text-muted"
                aria-pressed={active[index]}
                disabled={locked}
                onMouseDown={(event) => {
                  event.preventDefault();
                }}
                onClick={toggle}
              >
                <Icon size={17} aria-hidden="true" />
              </button>
            ))}
          </div>
          <EditorContent editor={editor} />
        </div>
        {bodyError && <FieldError id={bodyId}>{bodyError}</FieldError>}
      </div>
      <label className="-my-2 flex min-h-11 w-fit items-center gap-2 text-md font-bold">
        <input
          type="checkbox"
          className="size-4.5 accent-primary"
          disabled={locked}
          {...register('pinned')}
        />
        {copy.pinned}
      </label>
    </FormDialog>
  );
}
