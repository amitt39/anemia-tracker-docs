export function revealInScrollContainer(container, item) {
  const viewportTop = container.getBoundingClientRect().top + container.clientTop;
  const viewportBottom = viewportTop + container.clientHeight;
  const { top, bottom } = item.getBoundingClientRect();

  if (top < viewportTop) {
    container.scrollTop += top - viewportTop;
  } else if (bottom > viewportBottom) {
    container.scrollTop += bottom - viewportBottom;
  }
}
