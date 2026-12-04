const STICKY_NAV_OFFSET = 84;

function isScrollable(element) {
  const style = window.getComputedStyle(element);
  const overflowY = style.overflowY;

  return (
    /(auto|scroll|overlay)/.test(overflowY) &&
    element.scrollHeight > element.clientHeight
  );
}

function getScrollContainer(element) {
  let ancestor = element.parentElement;

  while (ancestor && ancestor !== document.body) {
    if (isScrollable(ancestor)) {
      return ancestor;
    }
    ancestor = ancestor.parentElement;
  }

  return document.scrollingElement;
}

export function scrollToHeading(element, behavior = "smooth") {
  if (!element) {
    return false;
  }

  const container = getScrollContainer(element);

  if (!container || container === document.scrollingElement) {
    const top =
      element.getBoundingClientRect().top + window.scrollY - STICKY_NAV_OFFSET;

    window.scrollTo({
      behavior,
      left: 0,
      top: Math.max(0, top),
    });
    return true;
  }

  const containerRect = container.getBoundingClientRect();
  const top =
    container.scrollTop +
    element.getBoundingClientRect().top -
    containerRect.top -
    STICKY_NAV_OFFSET;

  container.scrollTo({
    behavior,
    left: 0,
    top: Math.max(0, top),
  });
  return true;
}
