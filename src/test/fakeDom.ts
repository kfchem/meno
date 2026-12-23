// Tests: a stand-in for a window's document, as much of one as React's DOM renderer asks of a page of plain
// elements - made, given attributes, text and markup, put in and taken out - so that a component is mounted, its
// effects run, and mounted again, with no DOM in the tests (vitest.config: Node). Imported before anything that
// imports react-dom, which looks for a window as it loads. Nothing is laid out: an element's computed style is
// what its `style` says.

type Listener = () => void;

export class FakeNode {
  nodeType: number;
  nodeName: string;
  tagName: string;
  namespaceURI = "http://www.w3.org/1999/xhtml";
  ownerDocument: FakeDocument;
  parentNode: FakeNode | null = null;
  childNodes: FakeNode[] = [];
  attributes: Record<string, string> = {};
  style: Record<string, string> & { setProperty?: (k: string, v: string) => void } = {};
  /** How many times markup was put into it (`innerHTML`). */
  markupPut = 0;
  private markup = "";
  nodeValue: string | null = null;
  onclick: Listener | null = null;
  constructor(doc: FakeDocument, name: string, type = 1) {
    this.ownerDocument = doc;
    this.nodeType = type;
    this.nodeName = name.toUpperCase();
    this.tagName = this.nodeName;
    this.style.setProperty = (k, v) => void (this.style[k] = v);
  }
  /** (nothing has the keyboard here: a field asked to take it does not) */
  focus() {}
  get parentElement(): FakeNode | null {
    return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
  }
  get firstChild(): FakeNode | null {
    return this.childNodes[0] ?? null;
  }
  get lastChild(): FakeNode | null {
    return this.childNodes[this.childNodes.length - 1] ?? null;
  }
  get nextSibling(): FakeNode | null {
    const at = this.parentNode ? this.parentNode.childNodes.indexOf(this) : -1;
    return at >= 0 ? (this.parentNode!.childNodes[at + 1] ?? null) : null;
  }
  get innerHTML(): string {
    return this.markup;
  }
  set innerHTML(html: string) {
    this.markup = html;
    this.markupPut++;
  }
  get className(): string {
    return this.attributes.class ?? "";
  }
  get textContent(): string {
    return this.nodeType === 3 ? (this.nodeValue ?? "") : this.childNodes.map((c) => c.textContent).join("");
  }
  set textContent(text: string) {
    this.childNodes.forEach((c) => (c.parentNode = null));
    this.childNodes = text ? [this.ownerDocument.createTextNode(text)] : [];
    this.childNodes.forEach((c) => (c.parentNode = this));
  }
  appendChild(c: FakeNode): FakeNode {
    c.parentNode?.removeChild(c);
    this.childNodes.push(c);
    c.parentNode = this;
    return c;
  }
  insertBefore(c: FakeNode, before: FakeNode | null): FakeNode {
    if (!before) return this.appendChild(c);
    c.parentNode?.removeChild(c);
    this.childNodes.splice(this.childNodes.indexOf(before), 0, c);
    c.parentNode = this;
    return c;
  }
  removeChild(c: FakeNode): FakeNode {
    this.childNodes.splice(this.childNodes.indexOf(c), 1);
    c.parentNode = null;
    return c;
  }
  setAttribute(k: string, v: unknown): void {
    this.attributes[k] = String(v);
  }
  removeAttribute(k: string): void {
    delete this.attributes[k];
  }
  getAttribute(k: string): string | null {
    return this.attributes[k] ?? null;
  }
  hasAttribute(k: string): boolean {
    return k in this.attributes;
  }
  addEventListener(): void {}
  removeEventListener(): void {}
  contains(other: FakeNode | null): boolean {
    for (let n = other; n; n = n.parentNode) if (n === this) return true;
    return false;
  }
  /** Every element under this one, in the document's order, of the tag given. */
  all(tag: string): FakeNode[] {
    const out: FakeNode[] = [];
    const walk = (n: FakeNode) =>
      n.childNodes.forEach((c) => {
        if (c.nodeName === tag.toUpperCase()) out.push(c);
        walk(c);
      });
    walk(this);
    return out;
  }
}

export class FakeDocument extends FakeNode {
  body: FakeNode;
  documentElement: FakeNode;
  activeElement: FakeNode | null = null;
  defaultView: unknown;
  constructor() {
    super(undefined as unknown as FakeDocument, "#document", 9);
    this.ownerDocument = null as unknown as FakeDocument;
    this.documentElement = new FakeNode(this, "html");
    this.body = new FakeNode(this, "body");
    this.documentElement.appendChild(this.body);
  }
  createElement(name: string): FakeNode {
    return new FakeNode(this, name);
  }
  createElementNS(_ns: string, name: string): FakeNode {
    return new FakeNode(this, name);
  }
  createTextNode(text: string): FakeNode {
    const t = new FakeNode(this, "#text", 3);
    t.nodeValue = text;
    return t;
  }
}

class FakeIFrame {}

const doc = new FakeDocument();
const win = {
  document: doc,
  HTMLIFrameElement: FakeIFrame,
  addEventListener() {},
  removeEventListener() {},
  getComputedStyle: (el: FakeNode) => ({ ...el.style, overflowY: el.style.overflowY ?? el.style["overflow-y"] ?? "visible" }),
};
doc.defaultView = win;
Object.assign(globalThis, { window: win, document: doc, getComputedStyle: win.getComputedStyle, HTMLIFrameElement: FakeIFrame });
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** A new element to mount into, in the document's body. */
export function container(): FakeNode {
  return doc.body.appendChild(doc.createElement("div"));
}
