import { createElement, useEffect, useRef, type ReactNode } from 'react';
import { Bold, Italic, List, ListOrdered, Underline } from 'lucide-react';

export const RICH_TERMS_PREFIX = 'OCS_RICH_TEXT_V1:';

const escapeText = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const isRich = (value: string) => value.startsWith(RICH_TERMS_PREFIX);

function inlineHtml(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return escapeText(node.textContent ?? '');
  if (!(node instanceof HTMLElement)) return '';
  const content = Array.from(node.childNodes).map(inlineHtml).join('');
  const tag = node.tagName.toLowerCase();
  if (tag === 'br') return '<br/>';
  if (tag === 'b' || tag === 'strong' || (tag === 'span' && node.style.fontWeight === 'bold')) return `<strong>${content}</strong>`;
  if (tag === 'i' || tag === 'em' || (tag === 'span' && node.style.fontStyle === 'italic')) return `<em>${content}</em>`;
  if (tag === 'u' || (tag === 'span' && node.style.textDecoration.includes('underline'))) return `<u>${content}</u>`;
  return content;
}

function blocksHtml(root: HTMLElement): string {
  return Array.from(root.childNodes).map(node => {
    if (node.nodeType === Node.TEXT_NODE) return `<p>${inlineHtml(node)}</p>`;
    if (!(node instanceof HTMLElement)) return '';
    const tag = node.tagName.toLowerCase();
    if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(node.children).filter(child => child.tagName.toLowerCase() === 'li').map(child => `<li>${Array.from(child.childNodes).map(inlineHtml).join('')}</li>`).join('');
      return `<${tag}>${items}</${tag}>`;
    }
    return `<p>${Array.from(node.childNodes).map(inlineHtml).join('') || '<br/>'}</p>`;
  }).join('');
}

function displayHtml(value: string): string {
  if (isRich(value)) {
    const parsed = new DOMParser().parseFromString(value.slice(RICH_TERMS_PREFIX.length), 'text/html');
    return blocksHtml(parsed.body);
  }
  return value.split(/\r?\n/).map(line => `<p>${escapeText(line) || '<br/>'}</p>`).join('');
}

function safeNode(node: Node, key: number): ReactNode {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent;
  if (!(node instanceof HTMLElement)) return null;
  const tag = node.tagName.toLowerCase();
  const allowed = ['p', 'strong', 'em', 'u', 'ul', 'ol', 'li', 'br'];
  const children = Array.from(node.childNodes).map((child, index) => safeNode(child, index));
  return allowed.includes(tag) ? createElement(tag, { key }, ...children) : createElement('span', { key }, ...children);
}

export function ContractTermsView({ value }: { value: string }) {
  if (!isRich(value)) return <div className="whitespace-pre-wrap">{value}</div>;
  const parsed = new DOMParser().parseFromString(value.slice(RICH_TERMS_PREFIX.length), 'text/html');
  return <div className="space-y-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5">{Array.from(parsed.body.childNodes).map((node, index) => safeNode(node, index))}</div>;
}

export function ContractTermsRichText({ value, onChange, disabled }: { value: string; onChange: (value: string) => void; disabled?: boolean }) {
  const editorRef = useRef<HTMLDivElement>(null);
  const currentValue = useRef('');

  useEffect(() => {
    if (!editorRef.current || currentValue.current === value) return;
    editorRef.current.innerHTML = displayHtml(value);
    currentValue.current = value;
  }, [value]);

  const update = () => {
    const editor = editorRef.current;
    if (!editor) return;
    const next = editor.textContent?.trim() ? RICH_TERMS_PREFIX + blocksHtml(editor) : '';
    currentValue.current = next;
    onChange(next);
  };

  const tools = [
    { command: 'bold', label: 'Chữ đậm', Icon: Bold },
    { command: 'italic', label: 'Chữ nghiêng', Icon: Italic },
    { command: 'underline', label: 'Gạch chân', Icon: Underline },
    { command: 'insertUnorderedList', label: 'Danh sách dấu chấm', Icon: List },
    { command: 'insertOrderedList', label: 'Danh sách đánh số', Icon: ListOrdered },
  ];

  return <div className="mt-1.5 overflow-hidden rounded-xl border border-border bg-white focus-within:border-brand-pink-focus focus-within:ring-2 focus-within:ring-brand-pink/25">
    <div role="toolbar" aria-label="Định dạng điều khoản" className="flex flex-wrap gap-1 border-b border-border bg-surface-dashboard/70 p-1.5">
      {tools.map(({ command, label, Icon }) => <button key={command} type="button" title={label} aria-label={label} disabled={disabled} onMouseDown={event => event.preventDefault()} onClick={() => { editorRef.current?.focus(); document.execCommand(command); update(); }} className="rounded-lg p-2 text-brand-ink hover:bg-brand-pink-surface focus-visible:outline-2 focus-visible:outline-brand-highlight disabled:opacity-40"><Icon size={16} aria-hidden="true" /></button>)}
    </div>
    <div ref={editorRef} role="textbox" aria-label="Điều khoản hợp đồng mặc định" aria-multiline="true" contentEditable={!disabled} suppressContentEditableWarning onInput={update} className="min-h-60 p-3.5 text-sm leading-relaxed text-ink focus:outline-none [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_p]:mb-2" />
  </div>;
}
