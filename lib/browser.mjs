/** Without this, Playwright's headless shell draws WebGL in software on the CPU and has no WebGPU. */
const ENABLE_GPU = '--enable-gpu';
/** Windows Chromium ignores `powerPreference`, so a two-GPU laptop records on the slower integrated GPU without this. */
const PREFER_FAST_GPU = '--force-high-performance-gpu';
/** Arguments that show a recipe chose software rendering or its own GPU setting. */
const OWN_CHOICE = /swiftshader|^--disable-gpu$|^--force-(low-power|high-performance)-gpu$/;

/**
 * Purpose: launch options for a browser that films the user's app, asking for the fast GPU.
 * Value: recipes record on the discrete GPU without per-recipe flags, and explicit GPU choices still win.
 */
export function recordingBrowser(browser) {
  const args = browser?.args ?? [];
  if (args.some(arg => OWN_CHOICE.test(arg))) return { ...browser, headless: true };
  return { ...browser, args: [...new Set([...args, ENABLE_GPU, PREFER_FAST_GPU])], headless: true };
}
