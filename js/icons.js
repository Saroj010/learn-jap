// One icon set (Lucide, drawn once in index.html). Icons are decoration next to words,
// so screen readers skip them; doneMark() also says "done" to screen readers.
export const icon = (name) => `<svg class="i i-${name}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
export const doneMark = () => `${icon('check')}<span class="vh">✓</span>`;
