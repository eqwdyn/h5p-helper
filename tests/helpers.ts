export function resetDom(html = ""): void {
  document.head.innerHTML = "";
  document.body.innerHTML = html;
  delete (window as unknown as { H5P?: unknown }).H5P;
}

export function mockRect(
  element: Element,
  left: number,
  top: number,
  width = 20,
  height = 20,
): void {
  const rect = {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON() {
      return this;
    },
  };
  element.getBoundingClientRect = () => rect as DOMRect;
}

export function textWithoutHiddenRead(element: Element): string {
  const clone = element.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll(".h5p-hidden-read, .moodle-answers-hint")
    .forEach((node) => node.remove());
  return (clone.textContent ?? "").trim();
}
