/**
 * Lets the screen paint a status line before heavy synchronous work starts. Without it the bar
 * would appear only after the work, which is the silent wait it exists to prevent.
 */
export function paint(): Promise<void> {
  return new Promise((resolve) => {
    const next = () => setTimeout(resolve, 0);
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(next);
    else next();
  });
}
