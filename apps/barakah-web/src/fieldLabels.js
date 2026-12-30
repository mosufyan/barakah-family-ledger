let nextId = 0;

/**
 * Link every `.field` label to the control beside it, so screen readers
 * announce the field and tapping the label focuses it.
 */
export function linkFieldLabels(root) {
  for (const label of root.querySelectorAll(".field > label:not([for])")) {
    if (label.querySelector("input, select, textarea")) continue;
    const control = label.parentElement.querySelector("input, select, textarea");
    if (!control) continue;
    control.id ||= `field-${(nextId += 1)}`;
    label.htmlFor = control.id;
  }
}
